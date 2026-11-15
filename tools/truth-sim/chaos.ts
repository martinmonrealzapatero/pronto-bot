// Hidden-kitchen simulation (docs/plans/resilience-plan.md, section 6).
// Each edge case lives 28 days with a real kitchen Pronto never sees. Pronto
// learns only what the person sends or taps, through the real app API and
// Pronto's real code; its AI calls are answered by truth/stub.py.
// Measures (frozen in truth/params.json before the first run) are written to
// OUT/metrics.json and a short transcript per case.
// Env: OUT (folder), ONLY (ids, comma separated), SEED (number), DAYS.
import { sql } from "/home/claude/pronto-bot/supabase/functions/_shared/db.ts";
import { handleSubmission } from "/home/claude/pronto-bot/supabase/functions/tally-webhook/handler.ts";
import { handleUpdate } from "/home/claude/pronto-bot/supabase/functions/telegram/handler.ts";
import { runJobs } from "/home/claude/pronto-bot/supabase/functions/jobs/run.ts";
import { weeklySummary } from "/home/claude/pronto-bot/supabase/functions/_shared/weekly.ts";
import { beliefs } from "/home/claude/pronto-bot/supabase/functions/_shared/belief.ts";
import { textToPng } from "/home/claude/pronto-bot/supabase/functions/simulate/render.ts";
import { BY_KEY, BY_NAME, Product } from "./catalogue.ts";
import { Case, COMPLAINTS } from "./cases.ts";
import { PEOPLE, Person } from "./people.ts";
const BANK = JSON.parse(await Deno.readTextFile("/home/claude/simenv/truth/bank.json")) as { kind: string; text: string }[];
COMPLAINTS.default = BANK.filter((b) => b.kind === "complaint").map((b) => b.text);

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
  fails: any[] = [];
  badStreak = 0; lastBadDay = -9;
  // A bad experience: may end it for impatient people (quitFirst, rage).
  bad(day: number, why: string) {
    const p = (this as any).person as Person | undefined;
    this.fails.push({ day, type: why });
    this.badStreak = this.lastBadDay >= day - 2 ? this.badStreak + 1 : 1;
    this.lastBadDay = day;
    if (!p || !this.active) return;
    if (p.quitFirst && this.r() < p.quitFirst) this.quit(day, `first strike: ${why}`);
    else if (this.badStreak >= 2 && this.r() < p.rage) this.quit(day, `two in a row: ${why}`);
  }
  quit(day: number, why: string) { this.active = false; this.churnDay = day; this.fails.push({ day, type: "quit", detail: why }); this.note(`  — quits (${why}) —`); }
  log: string[] = [];
  pid = ""; seen = 0; nextId = 1;
  real: Real[] = [];
  pendingReceipts: { day: number; items: Product[]; shopDay: number }[] = [];
  toReport: string[] = []; // names finished but not yet told (batch loggers)
  patience = PARAMS.patience.start; active = true; churnDay: number | null = null;
  m = { effort: 0, ideasMsgs: 0, ideasSeen: 0, ideaOptions: 0, ideaOptionsFit: 0, ideasNoneFit: 0, hedgedMiss: 0, cookedIdea: 0,
    questionsSeen: 0, repeatQuestions: 0, overCapDays: 0, proactive: 0, complaints: 0, repairSteps: [] as number[], activeDays: 0,
    weekly: [] as any[], missItems: {} as Record<string, number>, missDetail: [] as any[], swaps: 0, binned: 0, calib: [] as any[], calibAll: [] as any[], cum: [] as any[] };
  how = "other"; // what the person is doing while food is used (diagnostics only)
  goneLog = new Map<string, { day: number; how: string; told: boolean }>();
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
    this.goneLog.set(p.en.toLowerCase(), { day: _day, how: this.how, told: false });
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
      if (kinds.has("qc") || kinds.has("sk") || kinds.has("ic")) {
        s.m.questionsSeen++;
        s.patience -= PARAMS.patience.questionSeen * c.sensitivity;
        const qline = m.text.split("\n").filter((l) => /not sure|still got/i.test(l)).join(" ").toLowerCase();
        const named = Object.keys(BY_NAME).find((n) => qline.includes(n));
        if (named && (s.reportedAt.get(named) ?? -99) >= day - 2) { s.m.repeatQuestions++; s.patience -= PARAMS.patience.repeatQuestion * c.sensitivity; }
        if (s.r() < c.answer) await answer(s, { ...m, buttons: m.buttons.filter((row) => row.some((b) => /^(qc|sk|ic):/.test(b.data ?? ""))) }, flat.filter((b) => /^(qc|sk|ic):/.test(b.data ?? "")), day);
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
  // A careless tap: any button at all.
  if (flat.length && s.r() < ((c as any).wrongTap ?? 0)) { const b = flat[Math.floor(s.r() * flat.length)]; await s.tap(m, b); (s as any).fails.push({ day, type: "wrong_tap", detail: b.text }); return; }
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
    // Calibration: Pronto's "still there?" chance for every food in these ideas, against the real kitchen.
    try {
      const b = await beliefs(s.pid);
      const ids = [...new Set(opts.flatMap((o: any) => o.item_ids as string[]))];
      for (const id of ids) {
        const x = b.get(id); if (!x) continue;
        const it = x.item as any;
        const age = (Date.now() - new Date(it.created_at).getTime()) / 864e5;
        const toUse = it.est_use_by ? (new Date(it.est_use_by).getTime() - Date.now()) / 864e5 : null;
        const chk = it.checked_at ? (Date.now() - new Date(it.checked_at).getTime()) / 864e5 : null;
        const g = s.goneLog.get(String(it.name).toLowerCase());
        s.m.calib.push({ day, p: +x.p.toFixed(3), belief: x.belief, group: it.food_group, status: it.status, staple: it.is_staple,
          age: +age.toFixed(1), toUse: toUse === null ? null : +toUse.toFixed(1), chk: chk === null ? null : +chk.toFixed(1),
          present: s.hasName(it.name), how: s.hasName(it.name) ? null : (g?.how ?? "never_had"), urgent: opts.some((o: any) => o.uses_urgent && o.item_ids.includes(id)) });
      }
    } catch (_) { /* diagnostics only */ }
    for (const [n, o] of opts.entries()) {
      const names = await sql`select name from items where id = any(${o.item_ids}::uuid[])`;
      const fit = names.every((x: any) => s.hasName(x.name));
      for (const x of names as any[]) if (!s.hasName(x.name)) {
        s.m.missItems[x.name] = (s.m.missItems[x.name] ?? 0) + 1;
        const g = s.goneLog.get(x.name.toLowerCase());
        const [it] = await sql`select food_group, status, storage, is_staple, checked_at, created_at from items where id = any(${o.item_ids}::uuid[]) and name = ${x.name} limit 1`;
        s.m.missDetail.push({ day, name: x.name, group: it?.food_group, status: it?.status, staple: it?.is_staple,
          pronto_age: it ? Math.round((Date.now() - new Date(it.created_at).getTime()) / 864e5) : null,
          how: g ? g.how : "never_had", gone_days: g ? day - g.day : null, told: g?.told ?? false, hedged: /if you still have/i.test(msg.text) });
      }
      s.m.ideaOptions++;
      if (fit) { s.m.ideaOptionsFit++; fitting.push(n); } else if (/if you still have/i.test(msg.text)) s.m.hedgedMiss++;
    }
  };
  if (ideasMsg && open) {
    await evaluate(ideasMsg);
    if (!fitting.length) {
      s.m.ideasNoneFit++;
      (s as any).bad?.(day, "no_idea_fits");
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
    s.how = "cooked_idea";
    for (const x of names) { const p = BY_NAME[(x as any).name.toLowerCase()]; if (p) s.eat(p.key, servings, day); }
    s.how = "other";
    s.m.cookedIdea++;
    s.patience += PARAMS.patience.cookedIdea;
    return;
  }
  // Cooks from what is really there: the two fresh foods closest to their date.
  const fresh = s.real.filter((x) => x.portions > 0 && !["pantry", "drink"].includes(BY_KEY[x.key].group) && BY_KEY[x.key].storage !== "freezer")
    .sort((a, b) => a.expires - b.expires).slice(0, 2);
  s.how = "own_dinner";
  for (const x of fresh) s.eat(x.key, servings, day);
  if (s.real.some((x) => x.key === "pasta" && x.portions > 0)) s.eat("pasta", servings, day);
  s.how = "other";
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
    const g = s.goneLog.get(name.toLowerCase()); if (g) g.told = true;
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
  // Calibration over every food on the list (not only those in ideas).
  try {
    const b = await beliefs(s.pid);
    for (const [, x] of b) {
      const it = x.item as any; if (it.storage === "freezer") continue;
      const age = (Date.now() - new Date(it.created_at).getTime()) / 864e5;
      const chk = it.checked_at ? (Date.now() - new Date(it.checked_at).getTime()) / 864e5 : null;
      s.m.calibAll.push({ day, p: +x.p.toFixed(3), belief: x.belief, group: it.food_group, status: it.status, staple: it.is_staple,
        age: +age.toFixed(1), chk: chk === null ? null : +chk.toFixed(1), present: s.hasName(it.name) });
    }
  } catch (_) { /* diagnostics only */ }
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
  await sql`update questions set asked_at = asked_at - ${iv}::interval, answered_at = answered_at - ${iv}::interval where participant_id = ${pid}`;
  // Added 14 Nov (round 4): these were not moved back, so a food confirmed
  // once looked "just checked" for the rest of the month.
  await sql`update items set checked_at = checked_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update habits set updated_at = updated_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update consumption_estimates set updated_at = updated_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update buy_suggestions set week_start = week_start - 1 where participant_id = ${pid}`;
  await sql`update pronto_replies set sent_at = sent_at - ${iv}::interval where participant_id = ${pid}`;
  await sql`update shopping_list_items set added_at = added_at - ${iv}::interval where participant_id = ${pid}`;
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
// Round 3: random people. Every choice is drawn each day from their tendencies.
const pick = <T>(s: Sim, xs: T[]) => xs[Math.floor(s.r() * xs.length)];
const between = (s: Sim, [a, b]: [number, number]) => a + s.r() * (b - a);
const ibetween = (s: Sim, r: [number, number]) => Math.round(between(s, r));
function weighted(s: Sim, w: Record<string, number>): string {
  const keys = Object.keys(w); let x = s.r() * keys.reduce((a, k) => a + w[k], 0);
  for (const k of keys) { x -= w[k]; if (x < 0) return k; }
  return keys[keys.length - 1];
}
const MOOD_OPEN: Record<string, number> = { calm: 1, busy: 0.55, stressed: 0.45, annoyed: 0.75 };
const MOOD_OUT: Record<string, number> = { calm: 1, busy: 1.6, stressed: 1.8, annoyed: 1.3 };

async function chaosMonth(s: Sim, p: Person) {
  (s as any).person = p;
  const c = s.c as any;
  c.household = ibetween(s, p.household);
  s.patience = between(s, p.patience);
  c.sensitivity = between(s, p.sensitivity);
  c.setup = { meals: "d", cook: pick(s, ["Under 15", "15–30", "30–45"]), breakfast: pick(s, [["Yoghurt or skyr", "Fruit"], ["Bread or toast"], ["Just coffee"], ["Eggs", "Bread or toast"]]), days: pick(s, ["Every day", "4 to 6", "1 to 3"]) };
  await signUp(s);
  let mood = "calm", nextShop = ibetween(s, [1, 3]), lapseUntil = 0, illUntil = 0, tripUntil = 0, veggieUntil = 0;
  const catalogue = Object.keys(BY_KEY).filter((k) => k !== "leftover");
  for (let day = 1; day <= DAYS; day++) {
    const [row] = await sql`select status from participants where id = ${s.pid}`;
    if (!row) { s.note(`\n## Day ${day}: left`); break; }
    s.note(`\n## Day ${day} (${mood})`);
    // Mood drifts at random; a bad experience yesterday pulls towards "annoyed".
    const annoyedPull = s.lastBadDay >= day - 1 ? 0.5 : 0;
    mood = s.r() < annoyedPull ? "annoyed" : s.r() < 0.35 ? weighted(s, { calm: 4, busy: 3, stressed: 1.5, annoyed: 0.5 }) : mood;
    // Life happens.
    const ev = p.events;
    if (s.r() < ev.ill && day > illUntil) { illUntil = day + ibetween(s, [3, 7]); s.note("  (falls ill)"); }
    if (s.r() < ev.trip && day > tripUntil) { tripUntil = day + ibetween(s, [3, 10]); s.note("  (goes away without telling Pronto)"); }
    if (s.r() < p.lapse && day > lapseUntil) lapseUntil = day + ibetween(s, p.lapseLen);
    if (s.r() < ev.diet) veggieUntil = day + ibetween(s, [3, 7]);
    const away = day <= tripUntil;
    const ill = day <= illUntil;
    let pending: string | null = null;
    if (s.r() < ev.broke) { for (const x of s.real) if (x.portions > 0 && BY_KEY[x.key].storage !== "freezer" && BY_KEY[x.key].group !== "pantry") { x.portions = 0; s.goneLog.set(BY_KEY[x.key].en.toLowerCase(), { day, how: "fridge_broke", told: false }); } pending = pick(s, BANK.filter((b) => b.kind === "clear").map((b) => b.text)); s.note("  (fridge breaks)"); }
    if (s.r() < ev.move) { for (const x of s.real) { x.portions = 0; s.goneLog.set(BY_KEY[x.key].en.toLowerCase(), { day, how: "moved", told: false }); } pending = "moved house, fridge is empty"; s.note("  (moves house)"); }
    if (s.r() < ev.guests && !away) { s.how = "guests"; for (const x of s.real.filter((x) => x.portions > 0 && BY_KEY[x.key].storage === "fridge").slice(0, ibetween(s, [3, 7]))) s.finished(x, day); s.note("  (guests)"); s.how = "other"; }
    if (ev.flatmate && s.r() < ev.flatmate) { const live = s.real.filter((x) => x.portions > 0 && BY_KEY[x.key].storage === "fridge"); const x = live.length ? pick(s, live) : null; if (x) { s.how = "flatmate"; s.finished(x, day); s.how = "other"; } }
    // Breakfast and snacks, at random.
    s.how = "breakfast";
    if (!away && !ill && s.r() < p.breakfast.p) for (const k of pick(s, p.breakfast.options)) s.eat(k, 1, day);
    s.how = "snack";
    if (!away && s.r() < p.snack) { const k = pick(s, [...p.likes, ...p.likes, ...catalogue]); s.eat(k, 1, day); }
    s.how = "other";
    // Food that really went off goes in the bin.
    for (const x of s.real) if (x.portions > 0 && x.expires < day && !["pantry", "drink"].includes(BY_KEY[x.key].group) && BY_KEY[x.key].storage !== "freezer") { x.portions = 0; s.m.binned++; s.toReport.push(BY_KEY[x.key].en); s.goneLog.set(BY_KEY[x.key].en.toLowerCase(), { day, how: "binned", told: false }); }
    // Shopping on random days, random baskets.
    if (!away && !ill && day >= nextShop) {
      nextShop = day + ibetween(s, p.shopEvery);
      const n = ibetween(s, p.basket);
      const items: Product[] = [];
      for (let i = 0; i < n; i++) items.push(BY_KEY[pick(s, [...p.likes, ...p.likes, ...p.likes, ...catalogue])]);
      for (const x of items) s.add(x, day, true);
      if (s.r() < p.receipt) s.pendingReceipts.push({ day: day + ibetween(s, p.delay), items, shopDay: day });
    }
    // Opens the app? Depends on mood, patience, lapses, illness.
    const opens = s.active && !away && day > lapseUntil && s.r() < p.open * MOOD_OPEN[mood] * (ill ? 0.4 : 1);
    const evening = opens && s.r() < 0.7;
    if (opens) {
      s.m.activeDays++;
      for (const pr of s.pendingReceipts.filter((x) => x.day <= day)) await sendReceipt(s, pr.items, day, pr.shopDay);
      s.pendingReceipts = s.pendingReceipts.filter((x) => x.day > day);
      c.answer = Math.min(1, p.answer * (mood === "calm" ? 1.2 : mood === "annoyed" ? 0.5 : 0.8));
      c.reflex = p.reflex; c.wrongTap = p.wrongTap;
      await readMessages(s, day, await s.fresh());
      if (pending) { await say(s, pending, day); pending = null; }
      // Says something, now and then: what, drawn from their habits and the moment.
      if (s.r() < p.talk * (mood === "annoyed" ? 2 : 1)) await randomSay(s, p, day, mood);
      // Tells Pronto about finished food, at random.
      c.report = { cooked: p.report * (mood === "calm" ? 1.2 : 0.7), breakfast: 0, binned: p.report };
      await reportFinished(s, day, true);
    }
    // Pronto's jobs (only what they send counts as proactive, not replies to the person).
    const before = Math.max(0, s.seen, ...(await s.feed()).map((m) => m.id));
    await at(s, "11:00", () => runJobs(s.pid));
    await at(s, "15:30", () => runJobs(s.pid));
    await at(s, "19:00", () => runJobs(s.pid));
    if (day % 7 === 0) {
      const [pp] = await sql`select * from participants where id = ${s.pid}`;
      if (pp) await weeklySummary({ ...pp, time_zone: "Europe/Rome" } as any, new Date("2026-11-15T18:00:00Z"));
    }
    const fromJobs = (await s.feed()).filter((m) => m.id > before);
    s.m.proactive += fromJobs.length;
    if (fromJobs.length > 2 && opens) { s.note(`  (from Pronto today: ${fromJobs.map((m) => m.text.slice(0, 40).replace(/\n/g, " ")).join(" | ")})`); s.m.overCapDays++; s.patience -= PARAMS.patience.overCap * c.sensitivity; if (fromJobs.length > 3) s.bad(day, "too_many_messages"); }
    // Evening: reads, then dinner, drawn at random.
    let ideas: Msg | null = null;
    if (evening) {
      const seen = await s.fresh();
      ideas = [...seen].reverse().find((m) => m.buttons.flat().some((b) => b.data?.startsWith("s:"))) ?? null;
      if (ideas) s.m.ideasMsgs++;
      await readMessages(s, day, seen);
      // Answers can bring new ideas (an ingredient ✕ swaps them): dinner uses the newest.
      const later = await s.fresh();
      const swap = [...later].reverse().find((m) => m.buttons.flat().some((b) => b.data?.startsWith("s:")));
      if (swap) { ideas = swap; s.m.swaps++; for (const m of later) s.note(`  Pronto: ${m.text.replace(/\n+/g, " ⏎ ").slice(0, 160)}`); }
    }
    const w = { ...p.dinner };
    w.out *= MOOD_OUT[mood]; w.delivery *= MOOD_OUT[mood]; if (ill) { w.idea = 0; w.own *= 0.3; w.skip += 0.5; }
    const notCooking = w.out + w.delivery + w.skip, cooking = w.idea + w.own;
    c.dinner = { eatOut: notCooking / (notCooking + cooking), followIdea: day <= veggieUntil ? 0 : w.idea / Math.max(0.01, cooking) };
    c.complain = mood === "annoyed" ? 0.8 : mood === "stressed" ? 0.5 : 0.25;
    if (!away) await dinner(s, day, evening, ideas);
    // Patience: novelty fades, and life outside the app.
    s.patience -= PARAMS.patience.dailyDecay;
    if (s.active && s.r() < PARAMS.patience.backgroundChurnPerDay) s.quit(day, "life");
    if (s.active && s.patience <= 0) s.quit(day, "patience ran out");
    if (day % 30 === 0) s.m.cum.push({ day, retained: s.active ? 1 : 0, misses: Object.values(s.m.missItems).reduce((a: number, b: number) => a + b, 0),
      noneFit: s.m.ideasNoneFit, questions: s.m.questionsSeen, binned: s.m.binned });
    if (day % 7 === 0) { const wk = await measure(s, day); s.m.weekly.push(wk); s.note(`  [week ${day / 7}] precision ${wk.precision.toFixed(2)} recall ${wk.recall.toFixed(2)}`); }
    await dayPasses(s.pid);
  }
}

const NOT_UNDERSTOOD = /didn't quite get that|I can help with receipts, tonight's ideas|not sure what you mean|Which food is it\?/i;
async function say(s: Sim, text: string, day: number) {
  await s.say(text, day);
  const reply = (await s.fresh());
  const last = reply[reply.length - 1];
  if (!reply.length || (last && NOT_UNDERSTOOD.test(last.text))) s.bad(day, `not understood: ${text}`);
  if (reply.length) { s.note(`  Pronto: ${last.text.replace(/\n+/g, " ⏎ ").slice(0, 200)}`); await readMessages(s, day, reply.slice(0, -1).concat(last)); }
}

async function randomSay(s: Sim, p: Person, day: number, mood: string) {
  const w = { ...p.kinds };
  // Complaints only make sense right after ideas that missed.
  if (!(s.lastBadDay >= day - 1)) w.complaint = (w.complaint ?? 0) * 0.1;
  if (mood === "annoyed") { w.complaint = (w.complaint ?? 0) * 2; w.threat = (w.threat ?? 0) * 2; }
  const kind = weighted(s, w);
  const pool = BANK.filter((b) => b.kind === kind);
  if (!pool.length) return;
  let text = pick(s, pool).text;
  if (text.includes("{food}")) {
    const kitchen = ((await s.call("kitchen")).items ?? []) as any[];
    let food: string | null = null;
    if (kind === "not_have_food") food = kitchen.map((i) => i.name).find((n: string) => !s.hasName(n)) ?? null;
    else if (s.toReport.length) food = s.toReport.shift()!;
    if (!food) return;
    text = text.replace("{food}", food.toLowerCase());
    s.reportedAt.set(food.toLowerCase(), day);
  }
  await say(s, text, day);
}

const chosen = PEOPLE.filter((p) => !ONLY || ONLY.split(",").includes(p.id));
const results: any[] = [];
await Promise.all(chosen.map(async (p) => {
  const blank: any = { id: p.id, name: p.name, report: { cooked: 0, breakfast: 0, binned: 0 }, dinner: { eatOut: 0, followIdea: 0 }, answer: 0, complain: 0, sensitivity: 1, household: 1, setup: {}, open: () => ({ am: false, pm: false }), shop: { dows: [], baskets: [], receipt: 0 }, breakfast: { p: 0, options: [] } };
  const s = new Sim(blank as Case, PEOPLE.indexOf(p) + 1);
  s.note(`# ${p.id} ${p.name}`);
  try { await chaosMonth(s, p); } catch (e) { s.note(`CRASH ${(e as Error).stack}`); s.fails.push({ type: "crash", detail: String(e) }); }
  await Deno.writeTextFile(`${OUT}/${p.id}.md`, s.log.join("\n"));
  results.push({ id: p.id, name: p.name, group: p.group, holdout: !!p.holdout, active: s.active, churnDay: s.churnDay, patience: s.patience, fails: s.fails, ...s.m });
  console.log(`done ${p.id}`);
}));
await Deno.writeTextFile(`${OUT}/metrics.json`, JSON.stringify(results, null, 1));
console.log("ALL DONE");
Deno.exit(0);
