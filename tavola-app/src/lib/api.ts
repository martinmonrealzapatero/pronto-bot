// The app's only connection to Pronto: the `app` function on Supabase.
// Sign-in is Supabase Auth (email + one-time code). The app never reads the
// database directly.
import { createClient } from "@supabase/supabase-js";

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
const APP_URL = process.env.EXPO_PUBLIC_APP_URL || `${URL}/functions/v1/app`;
// Local testing only (never set in the published app): the fake user to act as.
// "?as=<id>" in the address picks another test user, for checking test personas.
const DEV_DEFAULT = process.env.EXPO_PUBLIC_DEV_USER ?? "";
const DEV_USER = DEV_DEFAULT && typeof location !== "undefined"
  ? (new URLSearchParams(location.search).get("as") ?? DEV_DEFAULT)
  : DEV_DEFAULT;

export const supabase = createClient(URL || "http://localhost", KEY || "local", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export const devMode = !!DEV_USER;

export type Button = { text: string; data?: string; url?: string };
export type FeedItem = { id: number; text: string; html: boolean; at: string; buttons: Button[][]; quiet?: boolean; waits?: "question" | "shop" };
export type Item = {
  id: string; name: string; group: string; storage: string; status: string;
  use_by: string | null; packs: number; frozen: string | null;
  // Days until its date, worked out by Pronto in your time zone. Negative: the
  // date has passed. null: no countdown (pantry, freezer, "may have").
  days_left: number | null;
  from_label: boolean;
  typed?: boolean; // no receipt: the person told Pronto they have it
  // Eggs: how many are left, one by one. null for other foods (counted in packs).
  units?: number | null;
  // true: its pack date is about safety (use-by); false: only quality (best before).
  safety?: boolean;
  // In the freezer: days it keeps there (null: not known), and whether it went in today.
  freezer_days?: number | null; frozen_today?: boolean;
  // The picture picked while reading the receipt (one of the bundled icons), or null.
  icon?: string | null;
  // How sure Pronto is that it's still there: "unsure" gets a "not sure?" note,
  // "probably_gone" moves to "Check these first".
  belief?: "sure" | "probably" | "unsure" | "probably_gone";
  // Bought at a big discount, no pack date yet: shown as "Near date".
  near_date?: boolean;
  // false: the quick check must not ask about it now (confirmed in the last day, or 2 rounds today).
  ask_ok?: boolean;
  faded?: boolean; // well past its date: folded under "Probably gone"
  // A food you leave out: on the list, but never "use this first".
  avoid?: boolean;
  // An example food ("Try it with an example kitchen"), not their own.
  example?: boolean;
};
// "Your week": the same words as the Sunday summary. null when switched off.
export type DayState = "done" | "frozen" | "away" | "today" | "later" | "missed";
export type Week = {
  lines: string[]; run: string; note: string;
  used?: number; used_eur?: number; meals?: number;
  streak?: number; streak_today?: boolean; freezes?: number; week_days?: { day: string; state: DayState }[];
  // The last 7 days, today last; and whether the streak is at risk tonight (Martin, 23 Nov).
  last_days?: { day: string; state: DayState }[]; risk?: null | "reset" | "freeze";
  // Thrown away this week, kept apart from food used in time.
  binned?: number; binned_eur?: number; used_names?: string[]; binned_names?: string[];
} | null;
export type Change = "finished" | "binned" | "low" | "opened" | "froze" | "took_out" | "still_have" | "unopened" | "unfroze";

export class SignedOut extends Error {}
// The person left the pilot: everything is deleted and the account is closed.
export class Left extends Error {}

// The request never got an answer: no connection, or the phone paused the app. Safari's own words
// for it ("Load failed") used to reach the screen (Martin, 28 Dec).
export class Offline extends Error {}

// The server sleeps after about a minute without requests and takes over a second to wake (30 Dec).
// Opening the app wakes it from the page itself (publish-web.sh); after a pause, the first touch does,
// so it is awake by the time something is asked. Carries nothing about the person.
let asked = Date.now();
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", () => {
    if (Date.now() - asked < 50_000 || !remembersMe()) return;
    asked = Date.now();
    fetch(APP_URL, { mode: "no-cors", cache: "no-store" }).catch(() => {});
  }, { capture: true, passive: true });
}
function remembersMe() { try { return !!localStorage.getItem("tavola-quickstart"); } catch { return false; } }

// The server stopped halfway (out of time or memory), with no answer of its own. What was asked may still be saved.
export class Interrupted extends Error {}
// Pronto did answer, and says why not or what to do (see a doctor, the limit for today). Not a glitch.
export class Told extends Error {}

// quick: a small change to the kitchen. It is still sent if the app is closed right after the tap,
// and given up after 15 seconds, so one lost request never holds up the next ones.
export async function call<T>(action: string, body: Record<string, unknown> = {}, quick = false): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (DEV_USER) headers["x-dev-user"] = DEV_USER;
  else {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new SignedOut();
    headers.authorization = `Bearer ${data.session.access_token}`;
    headers.apikey = KEY;
  }
  asked = Date.now();
  const stop = quick ? new AbortController() : null;
  const timer = stop ? setTimeout(() => stop.abort(), 15_000) : undefined;
  const res = await fetch(APP_URL, { method: "POST", headers, body: JSON.stringify({ action, ...body }), ...(stop ? { keepalive: true, signal: stop.signal } : {}) })
    .catch(() => { throw new Offline("The connection dropped. Check it and try again."); })
    .finally(() => clearTimeout(timer));
  if (res.status === 401) throw new SignedOut();
  if (res.status === 410) throw new Left();
  const out = await res.json().catch(() => ({}));
  if (res.status >= 500 && !out.error) throw new Interrupted("Pronto didn't answer. Try again in a moment.");
  if (!res.ok && res.status < 500 && out.error) throw new Told(out.error);
  if (!res.ok) throw new Error(out.error ?? "Pronto didn't answer. Check your connection and try again.");
  return out as T;
}

// Report tab: one screenshot or recording, sent as the raw file (up to 50 MB).
export async function uploadReportFile(q: { report: string; n: number; of: number }, file: Blob, type: string): Promise<void> {
  const headers: Record<string, string> = { "content-type": type };
  if (DEV_USER) headers["x-dev-user"] = DEV_USER;
  else {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new SignedOut();
    headers.authorization = `Bearer ${data.session.access_token}`;
    headers.apikey = KEY;
  }
  const qs = new URLSearchParams({ action: "report_file", report: q.report, n: String(q.n), of: String(q.of) });
  const res = await fetch(`${APP_URL}?${qs}`, { method: "POST", headers, body: file });
  if (res.status === 401) throw new SignedOut();
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? "It didn't send.");
}
