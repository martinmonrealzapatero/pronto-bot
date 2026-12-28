// Pronto's messages and the person's state, shared by every screen: one copy,
// kept in memory while the app is open.
import { clearDraft } from "./signup-draft";
import { useCallback, useEffect, useState } from "react";
import { Button, call, Change, FeedItem, Item, Left, Week } from "./api";
import { answerReading, finishReading, Reading, startReading } from "./reading";
import { setMeasurement } from "./track";

let shared: FeedItem[] = [];
// What the person typed this visit, shown in the chat on this device only.
// Pronto never stores it; it is gone when the app is closed.
export type MineItem = { after: number; text: string; key: number };
let mine: MineItem[] = [];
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
export type Asks = { left: string[]; later: string | null; answers: { evenings: number[]; lunches: number[]; tools: string[]; basics: string[] } } | null;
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

type Reply = { asks?: Asks; name?: string | null; assessed?: boolean; chef?: string | null; owner?: boolean; measurement?: boolean | null; push_details?: boolean; tour?: boolean; feed?: FeedItem[]; status?: string; left?: string; items?: Item[]; week?: Week; week_on?: boolean; email?: EmailPref; setup?: boolean; away_until?: string | null; away_from?: string | null; settings?: Settings };

export function useFeed() {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  const run = useCallback(async (label: string, fn: () => Promise<Reply>) => {
    setBusy(label);
    setError("");
    try {
      const out = await fn();
      if (out.feed) merge(out.feed);
      if (out.status) status = out.status;
      if (out.items) items = out.items;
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
    kitchen: items,
    left,
    reading,
    busy,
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
    // Everyday foods to try Tavola with, without a receipt; clear = take them away again.
    exampleKitchen: (clear = false) => run(clear ? "" : "Filling your kitchen…", () => call<Reply>("example_kitchen", { clear })),
    say: (text: string, show = true) => {
      if (show) {
        mine = [...mine, { after: shared.length ? shared[shared.length - 1].id : 0, text, key: Date.now() }];
        emit();
      }
      return run("Pronto is thinking…", () => call("say", { text }));
    },
    tap: (item: FeedItem, b: Button) => run("Pronto is thinking…", () => call("tap", { id: item.id, data: b.data })),
    // The reading goes on if the person changes tab; the answer waits for them.
    upload: async (media_type: string, base64: string) => {
      reading = startReading(shared.length ? shared[shared.length - 1].id : 0);
      emit();
      try {
        let answer: FeedItem[] | undefined;
        await run("Reading your receipt… this takes about a minute.", async () => { const out = await call<Reply>("upload", { media_type, base64 }); answer = out.feed; return out; });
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
    change: (item: Item, change: Change) => run("Updating your kitchen…", () => call("item", { id: item.id, change })),
    resume: () => run("Starting again…", () => call("resume")),
    continueSetup: () => run("One moment…", () => call("setup")),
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
    quickCheck: () => run("One moment…", () => call("check")),
    clearFaded: (ids: string[]) => run("One moment…", () => call("clear_faded", { ids })),
    clearOld: () => run("One moment…", () => call("clear_old")),
    // The quick swipe: one food still here or gone, straight to the list, no chat message.
    // The person's own use-by date for one food (YYYY-MM-DD).
    // How many are left (eggs one by one, other foods in packs). 0 = finished.
    setCount: (item: Item, count: number) => run("Saving…", () => call("set_count", { id: item.id, count, unit: item.units != null ? "pieces" : "packs" })),
    // Keep a food on the counter or in the fridge; remembered for next time.
    move: (item: Item, to: "counter" | "fridge") => run("Moving…", () => call("move", { id: item.id, to })),
    setDate: (item: Item, date: string) => run("Saving…", () => call("set_date", { id: item.id, date })),
    swipe: (item: Item, have: boolean, where?: "wait") => run("", () => call("swipe", { id: item.id, have, where })),
    // Take back a quick-check answer (Martin, 15 Dec): the food goes back as it was.
    swipeUndo: (item: Item) => run("", () => call("swipe_undo", { id: item.id })),
    bringBack: (id: string) => run("", () => call("bring_back", { id })),
  };
}

export let pushKey: string | null = null;
export let hasReceipt = false;
