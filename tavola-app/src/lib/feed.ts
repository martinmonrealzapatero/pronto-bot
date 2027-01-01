// Pronto's messages and the person's state, shared by every screen: one copy,
// kept in memory while the app is open.
import { clearDraft } from "./signup-draft";
import { useCallback, useEffect, useState } from "react";
import { Button, call, Change, FeedItem, Item, Left, Offline, Week } from "./api";
import { backText, doneText, Failed, failText, Gone, isOp, onePack, Op, Patch, shown, Step, stillThere, wasDone, withCount, withDate } from "./instant";
import { daysTo } from "./time-left";
import { answerReading, finishReading, Reading, startReading } from "./reading";
import { setMeasurement } from "./track";
import { TYPING } from "./typing";

let shared: FeedItem[] = [];
// What the person typed this visit, shown in the chat on this device only.
// Pronto never stores it; it is gone when the app is closed.
export type MineItem = { after: number; text: string; key: number };
let mine: MineItem[] = [];
// Answers on their way, whichever screen asked: the chat shows its dots for a question sent from Profile too.
let typing = 0;
let status = "";
// Remembered on this phone from the last visit, so Home shows straight away
// while the server answers (17 Dec: Home waited about 13 seconds). Only
// "approved" and which meals: nothing about the person's food or account.
const KEEP = "tavola-quickstart";
function remembered(): { status: string; meals: string } | null {
  try { const v = JSON.parse(localStorage.getItem(KEEP) ?? "null"); return v?.status === "approved" ? v : null; } catch { return null; }
}
function remember(st: string, meals?: string) {
  try { if (st === "approved") localStorage.setItem(KEEP, JSON.stringify({ status: st, meals: meals ?? "dinner_only" })); else localStorage.removeItem(KEEP); } catch { /* private mode */ }
}
export const quickStart = remembered();
let week: Week = null;
let weekOn = true;
// The weekly email switch (null: not offered in the pilot yet).
export type EmailPref = { mode: "auto" | "on" | "off"; address: string | null } | null;
let email: EmailPref = null;
let setup = false;
let awayUntil: string | null = null;
let awayFrom: string | null = null;
export type Settings = { servings: number; cook_minutes: number; meals: string };
let settings: Settings | null = null;
let tour = false;
let tourOver = false; // finished in this visit: an answer sent before that was saved must not bring it back
// In-app sign-up (23 Dec): first name, assessment done, chef type, Martin's own account.
let name: string | null = null;
let assessed = true;
let chef: string | null = null;
let owner = false;
// The three questions asked while the first receipt is read (28 Dec, KitchenAsks.tsx).
// rows: what the mealtimes question asks (only the meals, and the part of the week, they have at home).
export type Part = "weekdays" | "weekends";
export type Times = { lunch?: Partial<Record<Part, string>>; dinner?: Partial<Record<Part, string>> };
export type Asks = { left: string[]; later: string | null; rows: { lunch: Part[]; dinner: Part[] }; answers: { evenings: number[]; lunches: number[]; tools: string[]; basics: string[]; times: Times } } | null;
let asks: Asks = null;
// Notifications, "Show details" (17 Dec).
let pushDetails: boolean | null = null;
// Pilot measurement (18 Dec): true, false or null (not asked yet).
let measurement: boolean | null = null;
let items: Item[] | null = null;
// Set when the person has left: Pronto's last words, shown once on a plain page.
let left = "";
export const hasLeft = () => !!left;
// A receipt being read (reading.ts): kept here so leaving the screen loses nothing.
let reading: Reading = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const GOODBYE = "You've left the pilot and everything we held about you has been deleted. Thank you for trying Pronto.";

function merge(feed: FeedItem[]) {
  const byId = new Map(shared.map((m) => [m.id, m]));
  for (const m of feed) byId.set(m.id, m);
  shared = [...byId.values()].sort((a, b) => a.id - b.id);
}

// Pronto works these out (opened, froze…): the Kitchen doesn't show a loading line for them, which
// pushed the whole list down and up again (30 Dec); the buttons rest until the answer is there.
export const UPDATING = "Updating your kitchen…";

// ---------- instant kitchen changes (instant.ts) ----------
// Changes to the kitchen go to the server one at a time, in the order they were tapped, so each
// answer's list already holds the ones before it.
let line: Promise<unknown> = Promise.resolve();
let waiting = 0, turns = 0;
export function inLine<T>(job: () => Promise<T>): Promise<T> {
  waiting++; turns++;
  const p = line.then(job).finally(() => { waiting--; });
  line = p.catch(() => {});
  return p;
}
// Anything that counts on the kitchen being right (dish ideas, a receipt, a message) waits for this.
export const kitchenSaved = () => line;

let ops: Step<Item>[] = [];
let opKey = 0;
let note: { text: string; op: Op<Item> | null } | null = null; // op: it can still be undone
let failed: (Failed<Item> & { again?: () => void })[] = [];
// Kept between renders: the same list until something changes.
let seen: Item[] | null = null, seenFrom: Item[] | null = null, seenOps = "";
function onScreen(): Item[] | null {
  const sig = ops.map((o) => `${o.key}${+o.sent}${+o.undone}${+o.held}${isOp(o) ? "" : `r${o.rev}`}`).join();
  if (items !== seenFrom || sig !== seenOps) { seen = items && shown(items, ops); seenFrom = items; seenOps = sig; }
  return seen;
}
// A list asked for while a change was on its way may be older than that change: it is left out,
// and a fresh one is asked for once the changes are in.
let rereading = false;
function takeItems(list: Item[], at: number | null) {
  if (at === null || at === turns || items === null) { items = list; return; }
  if (rereading) return;
  rereading = true;
  inLine(() => call<Reply>("kitchen", {}, true)).then((r) => take(r, null), () => {}).finally(() => { rereading = false; });
}
const now = () => (waiting ? -1 : turns);

async function sendGone(op: Op<Item>) {
  const drop = () => { ops = ops.filter((o) => o !== op); };
  if (op.undone) { drop(); emit(); return; } // undone before it was sent: nothing to do
  const before = items?.find((i) => i.id === op.food.id)?.packs;
  try {
    const out = await call<Reply>("item", { id: op.food.id, change: op.what }, true);
    for (const m of out.feed ?? []) for (const b of m.buttons.flat()) if (b.data?.startsWith(`ku:${op.food.id}:`)) op.tap = { id: m.id, data: b.data };
    op.sent = true;
    take(out, null);
  } catch (e) {
    if (e instanceof Left) { drop(); left = left || GOODBYE; emit(); return; }
    // The answer got lost, or it was already gone (another phone): the list says which.
    const r = await call<Reply>("kitchen", {}, true).catch(() => null);
    if (r?.items && wasDone(op, before, r.items)) op.sent = true;
    else { drop(); if (!op.undone) { failed = [...failed, { op, offline: e instanceof Offline }]; if (note?.op === op) note = null; } }
    if (r) take(r, null); else emit();
  }
}
async function takeBack(op: Op<Item>) {
  if (!op.sent) return; // it never reached the server
  let r: Reply | null = null;
  try {
    if (op.tap) await call("tap", op.tap, true);
    else if (op.pack) await call("set_count", { id: op.food.id, count: (items?.find((i) => i.id === op.food.id)?.packs ?? 0) + 1, unit: "packs" }, true);
    else await call("bring_back", { id: op.food.id }, true);
  } catch { /* the list below says whether it worked */ }
  const before = items?.find((i) => i.id === op.food.id)?.packs ?? 0;
  r = await call<Reply>("kitchen", {}, true).catch(() => null);
  const f = r?.items?.find((i) => i.id === op.food.id);
  ops = ops.filter((o) => o !== op);
  if (!f || (op.pack && f.packs <= before)) { op.tap = undefined; failed = [...failed, { op, offline: !r }]; if (note?.text === backText(op)) note = null; }
  if (r) take(r, null); else emit();
}
// A food finished or thrown away: gone from the screen now, saved right behind it.
// slide: how long its row takes to slide away first.
function goneNow(food: Item, what: Gone, slide = 0) {
  const list = onScreen() ?? [];
  const op: Op<Item> = { key: ++opKey, food, at: Math.max(0, list.findIndex((i) => i.id === food.id)), what, pack: onePack(food, what), sent: false, undone: false, held: slide > 0 };
  if (op.held) setTimeout(() => { op.held = false; emit(); }, slide);
  ops = [...ops.filter((o) => !o.sent || o.undone), op];
  note = { text: doneText(op), op };
  failed = failed.filter((f) => f.op?.food.id !== food.id);
  emit();
  inLine(() => sendGone(op));
}
function undoNow() {
  const op = note?.op;
  if (!op || op.undone) return;
  op.undone = true;
  if (!ops.includes(op)) ops = [...ops, op];
  note = { text: backText(op), op: null };
  emit();
  inLine(() => takeBack(op));
}
function tryAgain() {
  const again = failed; failed = [];
  for (const { op, again: redo } of again) {
    if (!op) redo?.();
    else if (op.undone) { ops = [...ops, op]; note = { text: backText(op), op: null }; emit(); inLine(() => takeBack(op)); }
    else goneNow(op.food, op.what);
  }
}

// Any other change the app can work out itself: shown now, sent in turn. When the answer comes, its
// list takes over. landed: how a fresh list shows it was done after all, if only the answer got lost.
async function soon(patch: Patch<Item>, send: () => Promise<Reply>, name: string, landed: (list: Item[]) => boolean, again: () => void): Promise<boolean> {
  failed = failed.filter((f) => f.op || f.name !== name);
  ops = [...ops, patch];
  emit();
  return inLine(async () => {
    const drop = () => { ops = ops.filter((o) => o !== patch); };
    try {
      const out = await send();
      drop(); take(out, null);
      return true;
    } catch (e) {
      if (e instanceof Left) { drop(); left = left || GOODBYE; emit(); return false; }
      const r = await call<Reply>("kitchen", {}, true).catch(() => null);
      const ok = !!r?.items && landed(r.items);
      drop();
      if (!ok) failed = [...failed, { name, offline: e instanceof Offline, again }];
      if (r) take(r, null); else emit();
      return ok;
    }
  });
}
const patchOf = (ids: string[], change: Patch<Item>["change"]): Patch<Item> => ({ key: ++opKey, ids, change, rev: 0, sent: false, undone: false, held: false });
const has = (id: string, test: (i: Item) => boolean = () => true) => (list: Item[]) => list.some((i) => i.id === id && test(i));

function dateNow(item: Item, date: string) {
  return soon(patchOf([item.id], (f) => withDate(f, date, daysTo(date))), () => call("set_date", { id: item.id, date }, true),
    item.name, has(item.id, (i) => i.use_by === date), () => { dateNow(item, date); });
}
// − and +: every tap counts on screen; taps made while one is on its way go together in the next.
let counting: { id: string; n: number; patch: Patch<Item> } | null = null;
function countNow(item: Item, n: number): Promise<boolean> {
  const change = (f: Item) => withCount(f, n);
  if (counting?.id === item.id && ops[ops.length - 1] === counting.patch) {
    counting.n = n; counting.patch.change = change; counting.patch.rev++; emit();
    return Promise.resolve(true);
  }
  const mine = { id: item.id, n, patch: patchOf([item.id], change) };
  counting = mine;
  const pieces = item.units != null;
  return soon(mine.patch, () => { if (counting === mine) counting = null; return call("set_count", { id: item.id, count: mine.n, unit: pieces ? "pieces" : "packs" }, true); },
    item.name, has(item.id, (i) => (pieces ? i.units : i.packs) === mine.n), () => { countNow(item, mine.n); });
}
const wasSure = (i: Item) => (i.belief ?? "sure") === "sure"; // then a fresh list can't tell whether it was saved
// "Still have it" on a food: Pronto's own words about it (its date may have passed) follow in the feed.
function haveNow(item: Item) {
  return soon(patchOf([item.id], stillThere), () => call("item", { id: item.id, change: "still_have" }, true),
    item.name, wasSure(item) ? () => false : has(item.id, (i) => i.belief === "sure"), () => { haveNow(item); });
}
// The quick check, and "Probably gone": still here, or gone.
function checkNow(item: Item, have: boolean) {
  return soon(patchOf([item.id], have ? stillThere : null), () => call("swipe", { id: item.id, have }, true),
    item.name, have ? (wasSure(item) ? () => false : has(item.id, (i) => i.belief === "sure")) : (list) => !has(item.id)(list), () => { checkNow(item, have); });
}
function allGoneNow(foods: Item[]) {
  const ids = foods.map((f) => f.id);
  return soon(patchOf(ids, null), () => call("clear_faded", { ids }, true),
    foods.length > 1 ? `${foods.length} foods` : foods[0]?.name ?? "", (list) => !list.some((i) => ids.includes(i.id)), () => { allGoneNow(foods); });
}
// "Bring back": off Recently gone and said at once; the food joins the list with the answer, which
// is the only one to know its date and place.
async function bringBackNow(f: { id: string; name: string }): Promise<boolean> {
  note = { text: `OK, the ${f.name.toLowerCase()} is back on your list.`, op: null };
  const mine = note;
  const ok = await soon(patchOf([], null), () => call("bring_back", { id: f.id }, true), f.name, has(f.id), () => { bringBackNow(f); });
  if (!ok && note === mine) { note = null; emit(); }
  return ok;
}

type Reply = { asks?: Asks; name?: string | null; assessed?: boolean; chef?: string | null; owner?: boolean; measurement?: boolean | null; push_details?: boolean; tour?: boolean; feed?: FeedItem[]; status?: string; left?: string; items?: Item[]; week?: Week; week_on?: boolean; email?: EmailPref; setup?: boolean; away_until?: string | null; away_from?: string | null; settings?: Settings };

// An answer from the server, into the shared copy. at: when it was asked for (takeItems); null: in line.
function take(out: Reply, at: number | null) {
 if (out.feed) merge(out.feed);
 if (out.status) status = out.status;
 if (out.items) takeItems(out.items, at);
 if (out.week !== undefined) week = out.week;
 if (out.week_on !== undefined) weekOn = out.week_on;
 if (out.email !== undefined) email = out.email;
 if (out.setup !== undefined) setup = out.setup;
 if (out.away_until !== undefined) awayUntil = out.away_until;
 if (out.away_until !== undefined) awayFrom = out.away_from ?? null;
 if (out.settings) settings = out.settings;
 if (out.status) remember(out.status, out.settings?.meals ?? settings?.meals);
 if (typeof out.tour === "boolean") tour = out.tour && !tourOver;
 if (out.name !== undefined) name = out.name;
 if (typeof out.assessed === "boolean") assessed = out.assessed;
 if (out.chef !== undefined) chef = out.chef;
 if (out.asks !== undefined) asks = out.asks;
 if (typeof out.owner === "boolean") owner = out.owner;
 if (typeof out.push_details === "boolean") pushDetails = out.push_details;
 if (out.measurement !== undefined) { measurement = out.measurement; setMeasurement(measurement); }
 if (out.status === "left") { left = out.left || GOODBYE; clearDraft(); }
  emit();
}

export function useFeed() {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  // line: a change to the kitchen, sent in turn with the others.
  const run = useCallback(async (label: string, fn: () => Promise<Reply>, line = false) => {
    const at = line ? null : now();
    setBusy(label);
    setError("");
    if (label === TYPING) { typing++; emit(); }
    try {
      const out = await (line ? inLine(fn) : fn());
      take(out, at);
    } catch (e: any) {
      if (e instanceof Left) {
        left = left || GOODBYE;
        emit();
        return;
      }
      setError(e?.message ?? "Something went wrong. Try again.");
      throw e;
    } finally {
      setBusy("");
      if (label === TYPING) { typing--; emit(); }
    }
  }, []);

  return {
    items: shared,
    mine,
    status,
    week,
    weekOn,
    email,
    setup,
    awayUntil,
    awayFrom,
    settings,
    tour,
    name,
    assessed,
    chef,
    owner,
    asks,
    pushDetails,
    measurement,
    kitchen: onScreen(),
    // The list as the server has it: for what is worked out there (the plan, Recently gone).
    kitchenOnServer: items,
    // Finished or thrown away, at once (instant.ts); its line with Undo, and what didn't get through.
    gone: goneNow, undoGone: undoNow, note, failed: failText(failed), tryAgain,
    clearNote: () => { if (note) { note = null; emit(); } },
    clearFailed: () => { if (failed.length) { failed = []; emit(); } },
    left,
    reading,
    busy,
    typing: typing > 0,
    error,
    refresh: () => run("Checking for news…", async () => {
      const out = await call<Reply & { push_key: string | null; has_receipt?: boolean }>("me");
      pushKey = out.push_key;
      hasReceipt = !!out.has_receipt;
      return out;
    }),
    // After joining or the assessment: the new status and chef type, without a full reload.
    patch: (r: Reply) => run("", async () => r),
    loadKitchen: () => run("", () => call<Reply>("kitchen")),
    dateNow, countNow, haveNow, checkNow, allGoneNow, bringBackNow, // shown at once, saved behind (instant.ts)
    // Everyday foods to try Tavola with, without a receipt; clear = take them away again.
    exampleKitchen: (clear = false) => run(clear ? "" : "Filling your kitchen…", () => call<Reply>("example_kitchen", { clear })),
    // where: the screen that shows the answer, when it isn't the chat (then no notification about it).
    say: (text: string, show = true, where?: "fridge") => {
      if (show) {
        mine = [...mine, { after: shared.length ? shared[shared.length - 1].id : 0, text, key: Date.now() }];
        emit();
      }
      return run(TYPING, () => kitchenSaved().then(() => call("say", { text, ...(where ? { where } : {}) })));
    },
    tap: (item: FeedItem, b: Button) => run(TYPING, () => call("tap", { id: item.id, data: b.data })),
    // The reading goes on if the person changes tab; the answer waits for them.
    upload: async (media_type: string, base64: string) => {
      reading = startReading(shared.length ? shared[shared.length - 1].id : 0);
      emit();
      try {
        let answer: FeedItem[] | undefined;
        await run("Reading your receipt… this takes about a minute.", async () => { await kitchenSaved(); const out = await call<Reply>("upload", { media_type, base64 }); answer = out.feed; return out; });
        reading = answerReading(reading, answer);
        return reading?.state === "done";
      } catch (e) {
        reading = finishReading(reading, false);
        throw e;
      } finally {
        emit();
      }
    },
    // The person has seen the answer (or sends a new receipt): the note goes.
    readingSeen: () => { if (reading && reading.state !== "reading") { reading = null; emit(); } },
    // One of the three kitchen questions answered, or the reminder shown.
    kitchenAsks: (body: Record<string, unknown>) => run("", () => call<Reply>("kitchen_asks", body)),
    // A Kitchen change by tap: done at once, no waiting for an answer to be written.
    change: (item: Item, change: Change) => run(UPDATING, () => call("item", { id: item.id, change }, true), true),
    resume: () => run("Starting again…", () => call("resume")),
    continueSetup: () => run(TYPING, () => call("setup")),
    // Going away: the last day away (YYYY-MM-DD), or "back". Then the state again.
    away: (until: string, from?: string) => run("Saving…", async () => {
      const out = await call<Reply>("away", { until, ...(from ? { from } : {}) });
      if (out.feed) merge(out.feed);
      return { ...(await call<Reply>("me")), feed: out.feed };
    }),
    setMeasurement: (on: boolean) => run("Saving…", async () => { await call("measurement", { on }); measurement = on; setMeasurement(on); return {} as Reply; }),
    setPushDetails: (on: boolean) => run("Saving…", () => call("prefs", { push_details: on })),
    setWeek: (on: boolean) => run("Saving…", () => call("prefs", { week: on })),
    setEmail: (mode: "auto" | "on" | "off") => run("Saving…", () => call("prefs", { email: mode })),
    // Servings, cooking time, which meals: saved straight away, no chat.
    // The first-use tour: finished or skipped (step reached), or shown again.
    tourDone: (step: number) => { tourOver = true; tour = false; emit(); return run("", () => call("tour", { step })); },
    tourAgain: () => { tourOver = false; return run("", () => call("tour", { again: true })); },
    setSettings: (change: Partial<Settings>) => run("Saving…", () => call("settings", change)),
    // The Fridge card: a quick check, or marking old fresh food as gone. The
    // question arrives in the chat, where it is answered.
    quickCheck: () => run(TYPING, () => call("check")),
    clearOld: () => run("One moment…", () => call("clear_old")),
    // Keep a food on the counter or in the fridge; remembered for next time.
    move: (item: Item, to: "counter" | "fridge") => run("Moving…", () => call("move", { id: item.id, to }, true), true),
    // Take back a quick-check answer (Martin, 15 Dec): the food goes back as it was.
    swipeUndo: (item: Item) => run("", () => call("swipe_undo", { id: item.id }, true), true),
  };
}

export let pushKey: string | null = null;
export let hasReceipt = false;
