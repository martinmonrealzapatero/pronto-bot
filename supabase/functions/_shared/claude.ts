// Claude calls. Every call is logged in llm_calls with tokens and cost,
// never with its content. Model names come from the settings table.
import Anthropic from "npm:@anthropic-ai/sdk@0.134.0";
import { sql } from "./db.ts";
import { apiErrorLine, retryWithoutEffort, withoutEffort } from "./api-retry.ts";

const client = new Anthropic({ apiKey: (Deno.env.get("ANTHROPIC_API_KEY") ?? "").trim() });

// US dollars per million tokens: input, output, cache read. Check before
// launch against Anthropic's pricing page; unknown models cost 0 here.
const PRICES: Record<string, [number, number, number]> = {
  "claude-sonnet-5-5": [2, 10, 0.2],
  "claude-haiku-5-5": [0.1, 0.5, 0.01],
  "claude-opus-5-5": [4, 20, 0.2],
};

// Local simulation only (docs/simulation-harness.md). Never set on Supabase:
// when set, requests are written to a queue folder and answered by the test
// harness instead of the API.
const SIM_DIR = Deno.env.get("LLM_SIM_DIR") ?? "";

async function simulated(opts: {
  purpose: string; model: string; system: string; user: string | unknown[];
  schema: Record<string, unknown>; effort: string; maxTokens: number; role?: string;
}) {
  const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  await Deno.mkdir(`${SIM_DIR}/req`, { recursive: true });
  await Deno.mkdir(`${SIM_DIR}/res`, { recursive: true });
  // Attachments (receipt photos, PDFs) become files the answering agent can open.
  let user = opts.user;
  if (Array.isArray(user)) {
    user = await Promise.all(user.map(async (b: any, i: number) => {
      if ((b.type === "image" || b.type === "document") && b.source?.type === "base64") {
        const ext = b.type === "document" ? "pdf" : (b.source.media_type ?? "image/jpeg").split("/")[1];
        const path = `${SIM_DIR}/req/${id}-${i}.${ext}`;
        await Deno.writeFile(path, Uint8Array.from(atob(b.source.data), (c) => c.charCodeAt(0)));
        return { type: b.type, file: path };
      }
      return b;
    }));
  }
  const req = { id, role: opts.role ?? "pronto", purpose: opts.purpose, model: opts.model, effort: opts.effort,
    max_tokens: opts.maxTokens, system: opts.system, user, schema: opts.schema };
  await Deno.writeTextFile(`${SIM_DIR}/req/${id}.tmp`, JSON.stringify(req));
  await Deno.rename(`${SIM_DIR}/req/${id}.tmp`, `${SIM_DIR}/req/${id}.json`);
  const deadline = Date.now() + 30 * 60_000;
  while (Date.now() < deadline) {
    try {
      const a = JSON.parse(await Deno.readTextFile(`${SIM_DIR}/res/${id}.json`));
      const inTok = Math.ceil(JSON.stringify(req).length / 4);
      const outTok = Math.ceil((a.text ?? "").length / 4);
      // The API cuts off answers longer than max_tokens; so does the harness.
      const cut = outTok > opts.maxTokens;
      return {
        model: opts.model,
        usage: { input_tokens: inTok, output_tokens: outTok, cache_read_input_tokens: 0, simulated: true },
        stop_reason: a.refusal ? "refusal" : cut ? "max_tokens" : "end_turn",
        content: [{ type: "text", text: a.text ?? "" }],
      };
    } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error("simulated call timed out");
}

export type Purpose = "receipt_read" | "daily_ideas" | "free_text" | "weekly" | "classify" | "exclusions";

export async function models() {
  const [s] = await sql`select main_model, small_model from settings`;
  return { main: s.main_model as string, small: s.small_model as string };
}

// Sends one request and returns the parsed JSON answer, or null if the
// model declined or the answer could not be read.
export async function askJson<T>(opts: {
  purpose: Purpose;
  model: string;
  system: string;
  user: string | unknown[]; // plain text, or content blocks (images, PDFs and text)
  schema: Record<string, unknown>;
  effort: "low" | "medium" | "high";
  maxTokens: number;
  participantId: string | null;
  onCut?: () => void; // the answer was longer than maxTokens, so asking the same again won't help
  role?: "pronto" | "harness"; // harness = the simulator's own helpers (test planner, judge, simulated person)
}): Promise<T | null> {
  const isSonnet = opts.model.startsWith("claude-sonnet");
  const params = {
    model: opts.model,
    max_tokens: opts.maxTokens,
    system: opts.system,
    messages: [{ role: "user" as const, content: opts.user }],
    output_config: { effort: opts.effort, format: { type: "json_schema", schema: opts.schema } },
  };
  // On Sonnet, a declined request is retried server-side on a fallback model.
  const send = (p: typeof params) => isSonnet
    ? client.beta.messages.create({
        ...p,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      } as any)
    : client.messages.create(p as any);
  let res: any;
  try {
    res = SIM_DIR ? await simulated(opts) : await send(params);
  } catch (e) {
    console.error(`[claude ${opts.purpose}] ${apiErrorLine(e)}`);
    // A badly formed request: once more without "effort" (api-retry.ts).
    if (SIM_DIR || !retryWithoutEffort(e, params)) {
      await warnOwner(e);
      throw e;
    }
    try {
      res = await send(withoutEffort(params));
    } catch (e2) {
      console.error(`[claude ${opts.purpose}, retry] ${apiErrorLine(e2)}`);
      await warnOwner(e2);
      throw e2;
    }
  }

  await logCall(opts.purpose, res.model ?? opts.model, res.usage, opts.participantId);
  // Spending warnings straight away, not only at the next background run.
  await import("./owner.ts").then((o) => o.checkSpending()).catch(() => {});

  if (res.stop_reason === "max_tokens") opts.onCut?.();
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") return null;
  const text = (res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

// Tells Martin when Claude refuses for lack of credit or a wrong key.
async function warnOwner(e: unknown) {
  const err = e as { status?: number; error?: any; message?: string };
  const detail = `${err?.error?.error?.message ?? ""} ${err?.message ?? ""}`;
  const { alertOwner } = await import("./owner.ts");
  const { T } = await import("./texts.ts");
  if (/credit balance/i.test(detail)) await alertOwner("credit", T.ownerCredit);
  else if (/usage limit|spend(ing)? limit/i.test(detail)) await alertOwner("limit", T.ownerLimit);
  else if (err?.status === 401 || err?.status === 403) await alertOwner("api_key", T.ownerKeyRefused);
}

async function logCall(purpose: Purpose, model: string, usage: any, participantId: string | null) {
  const input = usage?.input_tokens ?? 0;
  const output = usage?.output_tokens ?? 0;
  const cached = usage?.cache_read_input_tokens ?? 0;
  const [pIn, pOut, pCache] = PRICES[model] ?? [0, 0, 0];
  const cost = (input * pIn + output * pOut + cached * pCache) / 1_000_000;
  await sql`
    insert into llm_calls (purpose, model, input_tokens, output_tokens, cached_tokens, cost_usd, participant_id)
    values (${purpose}, ${model}, ${input}, ${output}, ${cached}, ${cost}, ${participantId})`;
}
