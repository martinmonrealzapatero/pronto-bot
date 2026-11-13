// Hidden-kitchen simulation (docs/plans/resilience-plan.md, section 6).
// Each edge case lives 28 days with a real kitchen Pronto never sees. Pronto
// learns only what the person sends or taps, through the real app API and
// Pronto's real code; its AI calls are answered by truth/stub.py.
// Measures (frozen in truth/params.json before the first run) are written to
// OUT/metrics.json and a short transcript per case.
// Env: OUT (folder), ONLY (ids, comma separated), SEED (number), DAYS.
import { sql } from "/home/claude/pronto-base/supabase/functions/_shared/db.ts";
import { handleSubmission } from "/home/claude/pronto-base/supabase/functions/tally-webhook/handler.ts";
import { handleUpdate } from "/home/claude/pronto-base/supabase/functions/telegram/handler.ts";
import { runJobs } from "/home/claude/pronto-base/supabase/functions/jobs/run.ts";
import { weeklySummary } from "/home/claude/pronto-base/supabase/functions/_shared/weekly.ts";
import { textToPng } from "/home/claude/pronto-base/supabase/functions/simulate/render.ts";
import { BY_KEY, BY_NAME, Product } from "./catalogue.ts";
import { Case, CASES, COMPLAINTS } from "./cases.ts";

const PARAMS = JSON.parse(await Deno.readTextFile("/home/claude/simenv/truth/params.json"));
// COSTSCALE (sweeps, docs/plans/sim-preregistration.md): every patience cost x0.5 or x2.
const COSTSCALE = Number(Deno.env.get("COSTSCALE") ?? 1);
for (const k of ["questionSeen", "tap", "repeatQuestion", "noIdeaFits", "someIdeasDontFit", "overCap", "dailyDecay"]) PARAMS.patience[k] *= COSTSCALE;
const OUT = Deno.env.get("OUT") ?? "/home/claude/simenv/truth/out";
const APP = Deno.env.get("APP") ?? "http://localhost:8001";
const DAYS = Number(Deno.env.get("DAYS") ?? 28);
const SEED = Number(Deno.env.get("SEED") ?? 1);
const ONLY = Deno.env.get("ONLY");
const UID_BASE = Number(Deno.env.get("UID_BASE") ?? 100); // test users 100+ (1-50 are the earlier personas)
await Deno.mkdir(`${OUT}`, { recursive: true });

// Telegram is never reached (notes to Martin are dropped).
const realFetch = globalThis.fetch;
globalThis.fetch = async (input: any, init?: any) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("https://api.telegram.org/")) {
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1, chat: { id: 0 } } }), { headers: { "content-type": "application/json" } });
  }
  return realFetch(input, init);
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Btn = { text: string; data?: string };
type Msg = { id: number; text: string; buttons: Btn[][] };
type Real = { id: number; key: string; portions: number; expires: number; bought: number; onReceipt: boolean; told: boolean };

class Sim {
  log: string[] = [];
  pid = ""; seen = 0; nextId = 1;
  real: Real[] = [];
  pendingReceipts: { day: number; items: Product[]; shopDay: number }[] = [];
  toReport: string[] = []; // names finished but not yet told (batch loggers)
  patience = PARAMS.patience.start; active = true; churnDay: number | null = null;
  m = { effort: 0, ideasMsgs: 0, ideasSeen: 0, ideaOptions: 0, ideaOptionsFit: 0, ideasNoneFit: 0, hedgedMiss: 0, cookedIdea: 0,
    questionsSeen: 0, repeatQuestions: 0, overCapDays: 0, proactive: 0, complaints: 0, repairSteps: [] as number[], activeDays: 0,
    weekly: [] as any[], missItems: {} as Record<string, number> };
  lastComplaintDay: number | null = null;
  reportedAt = new Map<string, number>(); // food name -> day the person last told Pronto about it
  r: () => number;
  constructor(public c: Case, public n: number) { this.r = rng(SEED * 1000 + n); }
  uid() { return `00000000-0000-4000-8000-${String(UID_BASE + this.n).padStart(12, "0")}`; }
  note(s: string) { this.log.push(s); }

  async call(action: string, body: Record<string, unknown> = {}): Promise<any> {
    const res = await realFetch(APP, { method: "POST", headers: { "content-type": "application/json", "x-dev-user": this.uid() }, body: JSON.stringify({ action, ...body }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 410) this.note(`  ⚠️ ${action} → ${res.status} ${out.error ?? ""}`);
    return out;
  }
  async feed(): Promise<Msg[]> { return (await this.call("feed")).feed ?? []; }
  async fresh(): Promise<Msg[]> {
    const all = await this.feed();
    const f = all.filter((m) => m.id > this.seen);
    if (all.length) this.seen = Math.max(this.seen, ...all.map((m) => m.id));
    return f;
  }
  async say(text: string, day = 0) { this.m.effort++; this.note(`  ${this.c.id}: "${text}"`); sayEffect(this, text, day); await this.call("say", { text }); }
  async tap(m: Msg, b: Btn) { this.m.effort++; this.note(`  taps [${b.text}]`); await this.call("tap", { id: m.id, data: b.data }); }
  // --- the real kitchen -------------------------------------------------
  has(key: string) { return this.real.some((x) => x.key === key && x.portions > 0); }
  hasName(name: string) {
    const p = BY_NAME[name.toLowerCase()];
    return p ? this.has(p.key) : false;
  }
  eat(key: string, portions: number, day: number): boolean {
    const x = this.real.filter((i) => i.key === key && i.portions > 0).sort((a, b) => a.expires - b.expires)[0];
    if (!x) return false;
    x.portions -= portions;
    if (x.portions <= 0) this.finished(x, day);
    return true;
  }
  finished(x: Real, _day: number) {
    x.portions = 0;
    const p = BY_KEY[x.key];
    if (p.key !== "leftover") this.toReport.push(p.en);
  }
  add(p: Product, day: number, onReceipt: boolean) {
    const noise = Math.round((this.r() - 0.5) * 2);
    this.real.push({ id: this.nextId++, key: p.key, portions: p.portions, bought: day, expires: day + p.life + noise, onReceipt, told: onReceipt });
  }
}

// What scripted sentences really mean for the real kitchen.
function sayEffect(s: Sim, text: string, day: number) {
  const freshOnly = (x: Real) => !["pantry", "drink"].includes(BY_KEY[x.key].group) && BY_KEY[x.key].storage !== "freezer";
  if (/threw everything away|fridge broke/.test(text)) for (const x of s.real) if (x.portions > 0 && freshOnly(x)) x.portions = 0;
  if (/big ragù/.test(text)) { s.eat("mince", 99, day); s.eat("onions", 1, day); s.eat("carrots", 1, day); s.add({ ...BY_KEY.leftover }, day, false); }
  if (/chicken and rice for the week/.test(text)) { s.eat("chicken", 99, day); s.eat("rice", 3, day); s.add({ ...BY_KEY.leftover }, day, false); }
}

// ---------------------------------------------------------------------------
async function signUp(s: Sim) {
  const c = s.c;
  await s.call("me");
  const [row] = await sql`select id, code from participants where auth_user_id = ${s.uid()}`;
  s.pid = row.id;
  const opt = (id: string, text: string) => ({ id, text });
  const one = (label: string, value: string) => ({ key: label, label, type: "MULTIPLE_CHOICE", value: [value], options: [opt(value, value)] });
  const fields: any[] = [
    { key: "h", label: "code", type: "HIDDEN_FIELDS", value: row.code },
    { key: "c1", label: "I am 18 or older and I want to take part.", type: "CHECKBOXES", value: ["a"], options: [opt("a", "I agree")] },
    { key: "c2", label: "I consent to Martin Monreal Zapatero collecting and using my sign-up answers", type: "CHECKBOXES", value: ["a"], options: [opt("a", "I agree")] },
    { key: "c3", label: "I understand that an AI service reads my receipts and writes the suggestions", type: "CHECKBOXES", value: ["a"], options: [opt("a", "I agree")] },
    one("Who do you cook for?", c.household > 1 ? "Me and a partner" : "Just me"), one("How many people usually eat at home?", String(c.household)),
    one("Your age range", "25–34"), { key: "s", label: "Where do you mainly shop for food?", type: "INPUT_TEXT", value: "Esselunga" },
    one("How do you usually shop?", "A mix of both"), one("How many nights a week do you cook a meal from scratch?", "4–5"),
    { key: "hw", label: "What would you most like help with?", type: "CHECKBOXES", value: ["Wasting less food"], options: [opt("Wasting less food", "Wasting less food")] },
    one("Roughly how much food did you throw away last week?", "Some"),
  ];
  await handleSubmission({ submissionId: `truth-${s.n}-${crypto.randomUUID()}`, fields });
  await handleUpdate({ update_id: Date.now() * 1000 + s.n, callback_query: { id: `tcb${s.n}${Date.now()}`, from: { id: 111, is_bot: false, first_name: "Martin" }, data: `o:a:${s.pid}`, message: { message_id: 1, chat: { id: 111, type: "private" }, date: 0, text: "Sign-up" } } });
  for (let step = 0; step < 14; step++) {
    const all = await s.feed();
    const m = all[all.length - 1];
    if (!m) break;
    const has = (re: RegExp) => m.buttons.flat().find((b) => re.test(b.text));
    const tapRe = async (re: RegExp) => { const b = has(re); if (b) await s.call("tap", { id: m.id, data: b.data }); return !!b; };
    if (/Rome time/.test(m.text)) { await tapRe(/^Yes/); continue; }
    if (/meal ideas\?/.test(m.text)) { await tapRe(c.setup.meals === "ld" ? /Lunch and dinner/ : /Dinner only/); continue; }
    if (/how long do you usually spend cooking/.test(m.text)) { await tapRe(new RegExp(c.setup.cook)); continue; }
    if (/breakfast\? Tap all/.test(m.text) && !m.text.includes("✓ ")) {
      for (const b of c.setup.breakfast) {
        const cur = (await s.feed()).find((x) => x.id === m.id)!;
        const btn = cur.buttons.flat().find((x) => new RegExp(`^(✓ )?${b}`).test(x.text));
        if (btn) await s.call("tap", { id: m.id, data: btn.data });
      }
      const cur = (await s.feed()).find((x) => x.id === m.id)!;
      const done = cur.buttons.flat().find((x) => /^Done$/.test(x.text));
      if (done) await s.call("tap", { id: m.id, data: done.data });
      continue;
    }
    if (/How many mornings/.test(m.text)) { await tapRe(new RegExp(c.setup.days ?? "Every day")); continue; }
    break;
  }
  s.seen = Math.max(0, ...(await s.feed()).map((m) => m.id));
}

// A receipt: an image of the real lines, plus the exact reading for the stub.
async function sendReceipt(s: Sim, items: Product[], day: number, shopDay = day) {
  const lines = items.map((p) => `${p.it} ${p.price.toFixed(2).replace(".", ",")}`);
  const total = items.reduce((a, p) => a + p.price, 0);
  const date = new Date(Date.now() - (DAYS - day) * 0); // dates are relative; the printed date is today's
  // The printed date is the shopping day (a late receipt shows an older date).
  const today = new Date(Date.now() - (day - shopDay) * 86400000).toISOString().slice(0, 10);
  const text = ["ESSELUNGA", "MILANO", today.split("-").reverse().join("/"), `#${s.n}-${day}-${s.r().toString(36).slice(2, 7)}`, ...lines, `TOTALE EURO ${total.toFixed(2).replace(".", ",")}`];
  const png = await textToPng(text);
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", png))).map((b) => b.toString(16).padStart(2, "0")).join("");
  const extraction = {
    is_receipt: true, health_photo: false, photo_kind: "receipt", store: "Esselunga", purchased_on: today, total_eur: Number(total.toFixed(2)),
    lines: items.map((p) => ({ raw_text: `${p.it} ${p.price.toFixed(2).replace(".", ",")}`, name: p.en, food_group: p.group, pack_count: 1, price_eur: p.price,
      discount_eur: 0, storage: p.storage, confidence: 0.95, staple_kind: p.staple ?? "", question: "", options: [] })),
  };
  await Deno.writeTextFile(`/home/claude/simenv/truth/receipts/${sha}.json`, JSON.stringify(extraction));
  let bin = ""; for (const b of png) bin += String.fromCharCode(b);
  s.m.effort++;
  s.note(`  sends a receipt (${items.length} items)`);
  await s.call("upload", { media_type: "image/png", base64: btoa(bin) });
  void date;
}

// What the person does with the messages they see when they open the app.
async function readMessages(s: Sim, day: number, msgs: Msg[]) {
  const c = s.c;
  for (const m of msgs) {
    const flat = m.buttons.flat().filter((b) => b.data);
    const kinds = new Set(flat.map((b) => (b.data ?? "").split(":")[0]));
    s.note(`  Pronto: ${m.text.replace(/\n+/g, " ⏎ ").slice(0, 220)}${flat.length ? "  " + flat.map((b) => `[${b.text}]`).join(" ") : ""}`);
    // Receipt confirmation: [Looks right], or the first option for questions about it.
    if (flat.some((b) => b.text === "Looks right")) {
      if (s.r() < (c.answer > 0 ? 0.9 : 0.3)) await s.tap(m, flat.find((b) => b.text === "Looks right")!);
      continue;
    }
    const isIdeas = kinds.has("s");
    if (isIdeas) {
      // A question riding on the ideas ("Not sure you still have…"): seen, maybe answered.
      if (kinds.has("qc") || kinds.has("sk")) {
        s.m.questionsSeen++;
        s.patience -= PARAMS.patience.questionSeen * c.sensitivity;
        const qline = m.text.split("\n").filter((l) => /not sure|still got/i.test(l)).join(" ").toLowerCase();
        const named = Object.keys(BY_NAME).find((n) => qline.includes(n));
        if (named && (s.reportedAt.get(named) ?? -99) >= day - 2) { s.m.repeatQuestions++; s.patience -= PARAMS.patience.repeatQuestion * c.sensitivity; }
        if (s.r() < c.answer) await answer(s, { ...m, buttons: m.buttons.filter((row) => row.some((b) => /^(qc|sk):/.test(b.data ?? ""))) }, flat.filter((b) => /^(qc|sk):/.test(b.data ?? "")), day);
      }
      continue; // the ideas themselves are handled at dinner
    }
    // Recipes ([Cooked] [Back]) and Undo buttons aren't questions.
    const question = flat.length > 0 && !kinds.has("ka") && !kinds.has("ku") && !kinds.has("k") && !kinds.has("bc");
    if (!question) continue;
    s.m.questionsSeen++;
    s.patience -= PARAMS.patience.questionSeen * c.sensitivity;
    // A question about a food the person told Pronto about in the last 2 days.
    const qline = (m.text.split("\n").filter((l) => /not sure|still got|still have|any left/i.test(l)).join(" ") || m.text).toLowerCase();
    const named = Object.keys(BY_NAME).find((n) => qline.includes(n));
    if (named && (s.reportedAt.get(named) ?? -99) >= day - 2) { s.m.repeatQuestions++; s.patience -= PARAMS.patience.repeatQuestion * c.sensitivity; }
    if (s.r() >= c.answer) continue;
    await answer(s, m, flat, day);
  }
}

// Answers a question truthfully about the real kitchen (or reflexively).
async function answer(s: Sim, m: Msg, flat: Btn[], day: number) {
  const c = s.c;
  const pick = (re: RegExp) => flat.find((b) => re.test(b.text));
  const qlines = m.text.split("\n").filter((l) => /not sure|still got/i.test(l));
  const text = (qlines.length ? qlines.join(" ") : m.text).toLowerCase();
  // [Something's missing] picker: tap the foods really gone, then new ideas.
  if (flat.some((b) => b.data?.startsWith("rm:g:"))) {
    for (const b of flat.filter((x) => x.data?.startsWith("rm:g:"))) {
      const name = b.text.replace(/^✕ /, "").toLowerCase();
      if (!s.hasName(name)) { await s.tap(m, b); s.reportedAt.set(name, day); }
    }
    const done = flat.find((b) => b.data?.startsWith("rm:d:"));
    if (done) await s.tap(m, done);
    return;
  }
  if (pick(/^Yes, mark it gone$/)) { await s.tap(m, pick(/^Yes, mark it gone$/)!); return; }
  if (pick(/^Quick check$/)) { await s.tap(m, pick(/^Quick check$/)!); await readMessages(s, day, await s.fresh()); return; }
  // Rows of food with have/gone choices (quick check), or one food (stock question).
  const foodRows = m.buttons.filter((row) => row.length >= 2 && row.some((b) => /gone|used up|✕/i.test(b.text)));
  if (foodRows.length) {
    for (const row of foodRows) {
      const label = row.map((b) => b.text).join(" ").toLowerCase();
      const name = Object.keys(BY_NAME).find((n) => label.includes(n) || text.includes(n));
      const present = name ? s.hasName(name) : true;
      const want = c.reflex ? row[0] : present ? row.find((b) => /have|some|still|✓|got/i.test(b.text)) ?? row[0] : row.find((b) => /gone|used up|✕/i.test(b.text));
      if (want) { await s.tap(m, want); s.patience -= PARAMS.patience.tap * c.sensitivity; if (name) s.reportedAt.set(name, day); }
    }
    return;
  }
  // Single-food stock question with [Some left] [Low] [Gone].
  if (pick(/^Gone$/) && pick(/Some left/)) {
    const name = Object.keys(BY_NAME).find((n) => text.includes(n));
    const present = name ? s.hasName(name) : true;
    const b = c.reflex ? pick(/Some left/)! : present ? pick(/Some left/)! : pick(/^Gone$/)!;
    await s.tap(m, b); s.patience -= PARAMS.patience.tap * c.sensitivity;
    if (name) s.reportedAt.set(name, day);
    return;
  }
  if (pick(/Keep going/)) { await s.tap(m, pick(/Keep going/)!); return; }
  if (pick(/^Ate out$/) && /lunch/.test(text)) { await s.tap(m, pick(/^Ate out$/)!); return; }
  if (pick(/^None$/) && pick(/^Some$/)) { await s.tap(m, pick(/^Some$/)!); return; }
  if (pick(/Skip/)) { await s.tap(m, pick(/Skip/)!); return; }
  // Anything else: the first button, as a reflex.
  if (c.reflex && flat[0]) await s.tap(m, flat[0]);
}

// Dinner: eat out, cook one of Pronto's ideas, or cook from the real kitchen.
async function dinner(s: Sim, day: number, open: boolean, ideasMsg: Msg | null) {
  const c = s.c;
  const servings = c.household;
  let fitting: number[] = [];
  let opts: { item_ids: string[] }[] = [];
  // Looks at a set of ideas: which could really be cooked tonight.
  const evaluate = async (msg: Msg) => {
    s.m.ideasSeen++;
    const sid = msg.buttons.flat().find((b) => b.data?.startsWith("s:"))!.data!.split(":")[1];
    const [row] = await sql`select options from suggestions where id = ${sid}`;
    opts = (row?.options ?? []) as any[];
    fitting = [];
    for (const [n, o] of opts.entries()) {
      const names = await sql`select name from items where id = any(${o.item_ids}::uuid[])`;
      const fit = names.every((x: any) => s.hasName(x.name));
      for (const x of names as any[]) if (!s.hasName(x.name)) s.m.missItems[x.name] = (s.m.missItems[x.name] ?? 0) + 1;
      s.m.ideaOptions++;
      if (fit) { s.m.ideaOptionsFit++; fitting.push(n); } else if (/if you still have/i.test(msg.text)) s.m.hedgedMiss++;
    }
  };
  if (ideasMsg && open) {
    await evaluate(ideasMsg);
    if (!fitting.length) {
      s.m.ideasNoneFit++;
      s.patience -= PARAMS.patience.noIdeaFits * c.sensitivity;
      if (s.r() < c.complain) {
        const lines = COMPLAINTS[c.id] ?? COMPLAINTS.default;
        s.m.complaints++; s.lastComplaintDay = day;
        const before = s.m.effort;
        await s.say(lines[Math.floor(s.r() * lines.length)], day);
        await readMessages(s, day, await s.fresh());
        // If Pronto sent new ideas after the fix, look at those instead.
        const newer = [...(await s.feed())].reverse().find((m) => m.id > ideasMsg!.id && m.buttons.flat().some((b) => b.data?.startsWith("s:")));
        if (newer) { ideasMsg = newer; await evaluate(newer); if (fitting.length) s.m.repairSteps.push(s.m.effort - before); }
      }
    } else if (fitting.length < opts.length) s.patience -= PARAMS.patience.someIdeasDontFit * c.sensitivity;
  }
  if (s.r() < c.dinner.eatOut) {
    if (open && ideasMsg && s.r() < c.report.cooked) { const b = ideasMsg.buttons.flat().find((x) => x.text === "Ate out"); if (b) await s.tap(ideasMsg, b); }
    return;
  }
  if (fitting.length && s.r() < c.dinner.followIdea) {
    const n = fitting[0];
    const b = ideasMsg!.buttons.flat().find((x) => x.text === String(n + 1));
    if (b) await s.tap(ideasMsg!, b);
    const names = await sql`select name from items where id = any(${opts[n].item_ids}::uuid[])`;
    for (const x of names) { const p = BY_NAME[(x as any).name.toLowerCase()]; if (p) s.eat(p.key, servings, day); }
    s.m.cookedIdea++;
    s.patience += PARAMS.patience.cookedIdea;
    return;
  }
  // Cooks from what is really there: the two fresh foods closest to their date.
  const fresh = s.real.filter((x) => x.portions > 0 && !["pantry", "drink"].includes(BY_KEY[x.key].group) && BY_KEY[x.key].storage !== "freezer")
    .sort((a, b) => a.expires - b.expires).slice(0, 2);
  for (const x of fresh) s.eat(x.key, servings, day);
  if (s.real.some((x) => x.key === "pasta" && x.portions > 0)) s.eat("pasta", servings, day);
}

// Tells Pronto what was finished (taps on the Fridge screen), now or in a batch.
async function reportFinished(s: Sim, day: number, force = false) {
  const c = s.c;
  if (!s.toReport.length) return;
  if (c.report.batchEvery && !force && day % c.report.batchEvery !== 0) return;
  const kitchen = ((await s.call("kitchen")).items ?? []) as any[];
  const left: string[] = [];
  for (const name of s.toReport) {
    if (s.r() >= c.report.cooked) continue; // never told
    const it = kitchen.find((i) => i.name.toLowerCase() === name.toLowerCase() && i.status !== "gone");
    if (!it) continue;
    s.m.effort++;
    await s.call("item", { id: it.id, change: "finished" });
    s.reportedAt.set(name.toLowerCase(), day);
  }
  s.toReport = left;
}

// What Pronto believes is there, against the real kitchen.
async function measure(s: Sim, day: number) {
  const kitchen = ((await s.call("kitchen")).items ?? []) as any[];
  const claimed = kitchen.filter((i) => i.status !== "gone" && !(typeof i.days_left === "number" && i.days_left < 0) && i.belief !== "probably_gone");
  const realCount: Record<string, number> = {};
  for (const x of s.real) if (x.portions > 0 && x.key !== "leftover") { const n = BY_KEY[x.key].en.toLowerCase(); realCount[n] = (realCount[n] ?? 0) + 1; }
  const claimCount: Record<string, number> = {};
  for (const i of claimed) { const n = i.name.toLowerCase(); claimCount[n] = (claimCount[n] ?? 0) + Math.max(1, i.packs ?? 1); }
  let match = 0;
  for (const n of Object.keys(claimCount)) match += Math.min(claimCount[n], realCount[n] ?? 0);
  const claimed_n = Object.values(claimCount).reduce((a, b) => a + b, 0);
  const real_n = Object.values(realCount).reduce((a, b) => a + b, 0);
  return { day, precision: claimed_n ? match / claimed_n : 1, recall: real_n ? match / real_n : 1, claimed: claimed_n, real: real_n };
}

async function dayPasses(pid: string) {
  const iv = "1440 minutes";
  await sql`update participants set created_at = created_at - ${iv}::interval, approved_at = approved_at - ${iv}::interval,
      code_expires_at = code_expires_at - ${iv}::interval, form_received_at = form_received_at - ${iv}::interval,
      last_seen_at = last_seen_at - ${iv}::interval, away_until = away_until - 1 where id = ${pid}`;
  await sql`update events set at = at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update suggestions set sent_at = sent_at - ${iv}::interval, tapped_at = tapped_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update conversation_state set expires_at = expires_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update receipts set received_at = received_at - ${iv}::interval, purchased_at = purchased_at - ${iv}::interval,
      file_ref_delete_at = file_ref_delete_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update questions set asked_at = asked_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update meal_log set logged_at = logged_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update items set frozen_at = frozen_at - ${iv}::interval, thawed_at = thawed_at - ${iv}::interval,
      opened_at = opened_at - ${iv}::interval, used_at = used_at - ${iv}::interval,
      est_use_by = est_use_by - 1, decayed_on = decayed_on - 1, created_at = created_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update app_messages set created_at = created_at - ${iv}::interval, updated_at = updated_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update app_uploads set created_at = created_at - ${iv}::interval, expires_at = expires_at - ${iv}::interval where participant_id = ${pid}`;
}

// A time zone where it is now within 30 minutes of the given time (whole-hour
// offsets), so Pronto's own clock-window checks see that time of day.
function zoneFor(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const target = h * 60 + (m || 0);
  const now = new Date();
  const utc = now.getUTCHours() * 60 + now.getUTCMinutes();
  let best = { off: 0, d: 9999 };
  for (let off = -12; off <= 14; off++) {
    const local = (((utc + off * 60) % 1440) + 1440) % 1440;
    const d = Math.min(Math.abs(local - target), 1440 - Math.abs(local - target));
    if (d < best.d) best = { off, d };
  }
  return best.off === 0 ? "Etc/GMT" : `Etc/GMT${best.off > 0 ? "-" : "+"}${Math.abs(best.off)}`;
}

async function at(s: Sim, time: string, job: () => Promise<unknown>) {
  await sql`update participants set time_zone = ${zoneFor(time)} where id = ${s.pid}`;
  try { await job(); } finally { await sql`update participants set time_zone = 'Europe/Rome' where id = ${s.pid}`; }
}

// ---------------------------------------------------------------------------
async function month(s: Sim) {
  const c = s.c;
  await signUp(s);
  let basketN = 0;
  for (let day = 1; day <= DAYS; day++) {
    const dow = (day + 4) % 7; // day 1 is a Saturday (shop day for most)
    const [row] = await sql`select status from participants where id = ${s.pid}`;
    if (!row) { s.note(`\n## Day ${day}: left`); break; }
    s.note(`\n## Day ${day}`);
    const isAway = (c.away ?? []).some((a) => day >= a.from && day <= a.to);
    let { am, pm } = c.open(day, dow);
    if (isAway || !s.active) { am = false; pm = false; }
    if (am || pm) s.m.activeDays++;

    // Morning: breakfast from the real kitchen.
    if (!isAway && s.r() < c.breakfast.p) {
      const opts = c.breakfast.options;
      let x = s.r() * opts.reduce((a, o) => a + o[0], 0);
      const choice = opts.find((o) => (x -= o[0]) < 0) ?? opts[0];
      for (const k of choice[1]) s.eat(k, 1, day);
    }
    // Snacks, flatmates, guests.
    if (c.snacks && !isAway && s.r() < c.snacks.p) s.eat(c.snacks.keys[Math.floor(s.r() * c.snacks.keys.length)], 1, day);
    if (c.flatmate && s.r() < c.flatmate) { const live = s.real.filter((x) => x.portions > 0 && BY_KEY[x.key].storage === "fridge"); const x = live[Math.floor(s.r() * live.length)]; if (x) s.finished(x, day); }
    if (c.guestsDow !== undefined && dow === c.guestsDow) for (const x of s.real.filter((x) => x.portions > 0 && BY_KEY[x.key].storage === "fridge").slice(0, 6)) s.finished(x, day);
    // Food that really went off goes in the bin.
    for (const x of s.real) if (x.portions > 0 && x.expires < day && !["pantry", "drink"].includes(BY_KEY[x.key].group) && BY_KEY[x.key].storage !== "freezer") { x.portions = 0; if (s.r() < c.report.binned) s.toReport.push(BY_KEY[x.key].en); }

    // Shopping.
    const shopDows = c.id === "E40" && day >= 14 ? [0, 1, 2, 3, 4, 5, 6] : c.shop.dows;
    if (!isAway && shopDows.includes(dow)) {
      const baskets = c.id === "E40" && day >= 14 ? [["milk", "bread"], ["salad", "tomatoes"], ["chicken"], ["yoghurt", "bananas"]] : c.shop.baskets;
      const items = baskets[basketN++ % baskets.length].map((k) => BY_KEY[k]);
      for (const p of items) s.add(p, day, true);
      for (const k of c.shop.market ?? []) if (s.r() < 0.5) s.add(BY_KEY[k], day, false);
      if (s.r() < c.shop.receipt) s.pendingReceipts.push({ day: day + (c.shop.delay ?? 0), items, shopDay: day });
    }
    // Morning use of the app: receipts due, messages, scripted words.
    if (am || pm) {
      for (const pr of s.pendingReceipts.filter((x) => x.day <= day)) await sendReceipt(s, pr.items, day, pr.shopDay);
      s.pendingReceipts = s.pendingReceipts.filter((x) => x.day > day);
      await readMessages(s, day, await s.fresh());
      for (const say of (c.says ?? []).filter((x) => x.day === day && x.when !== "pm")) { await s.say(say.text, day); await readMessages(s, day, await s.fresh()); }
      await reportFinished(s, day);
    }
    // Pronto's jobs: morning alerts, then the evening ideas.
    const before = s.seen;
    await at(s, "11:00", () => runJobs(s.pid));
    await at(s, "15:30", () => runJobs(s.pid));
    await at(s, "19:00", () => runJobs(s.pid));
    if ([7, 14, 21, 28].includes(day)) {
      const [pp] = await sql`select * from participants where id = ${s.pid}`;
      if (pp) await weeklySummary({ ...pp, time_zone: "Europe/Rome" } as any, new Date("2026-11-15T18:00:00Z"));
    }
    const fromJobs = (await s.feed()).filter((m) => m.id > before);
    s.m.proactive += fromJobs.length;
    if (fromJobs.length > 2 && (am || pm)) { s.m.overCapDays++; s.patience -= PARAMS.patience.overCap * c.sensitivity; }
    // Evening: the person reads what came, then has dinner.
    let ideas: Msg | null = null;
    if (pm) {
      for (const say of (c.says ?? []).filter((x) => x.day === day && x.when === "pm")) await s.say(say.text, day);
      const seen = await s.fresh();
      ideas = [...seen].reverse().find((m) => m.buttons.flat().some((b) => b.data?.startsWith("s:"))) ?? null;
      if (ideas) s.m.ideasMsgs++;
      await readMessages(s, day, seen);
    }
    if (!isAway) await dinner(s, day, pm, ideas);
    if (pm) await reportFinished(s, day);
    // Patience: background attrition and novelty, then churn.
    s.patience -= PARAMS.patience.dailyDecay;
    if (s.active && s.r() < PARAMS.patience.backgroundChurnPerDay) s.patience = -1;
    if (s.active && s.patience <= 0) { s.active = false; s.churnDay = day; s.note(`  — stops using the app —`); }
    if (day % 7 === 0) { const w = await measure(s, day); s.m.weekly.push(w); s.note(`  [week ${day / 7}] precision ${w.precision.toFixed(2)} recall ${w.recall.toFixed(2)} (${w.claimed} claimed, ${w.real} real)`); }
    await dayPasses(s.pid);
  }
}

const chosen = CASES.filter((c) => !ONLY || ONLY.split(",").includes(c.id));
const results: any[] = [];
await Promise.all(chosen.map(async (c, k) => {
  const s = new Sim(c, CASES.indexOf(c) + 1);
  s.note(`# ${c.id} ${c.name}`);
  try { await month(s); } catch (e) { s.note(`CRASH ${(e as Error).stack}`); }
  await Deno.writeTextFile(`${OUT}/${c.id}.md`, s.log.join("\n"));
  results.push({ id: c.id, name: c.name, group: c.group, holdout: !!c.holdout, active: s.active, churnDay: s.churnDay, patience: s.patience, ...s.m });
  console.log(`done ${c.id}`);
  void k;
}));
await Deno.writeTextFile(`${OUT}/metrics.json`, JSON.stringify(results, null, 1));
console.log("ALL DONE");
Deno.exit(0);
