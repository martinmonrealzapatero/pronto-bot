// Pilot measurement (18 Dec 2026): how the app is used, never what people
// type or photograph. Nothing is sent unless the person said yes in the app
// (feed "measurement" = true); until then every call here does nothing.
// The server checks each event against a fixed list (supabase/functions/_shared/track.ts).
import { call } from "./api";

type Props = Record<string, string | number | boolean | null | undefined>;
type Row = { event: string; at: string; v: string; r: string; seq: number; props: Props };

// null until the server says (events wait on the phone, sent once it's yes, dropped if no).
let on: boolean | null = null;
let queue: Row[] = [];
let screen = "home";
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

const VISIT_KEY = "tavola-visit";
const IDLE_MS = 30 * 60_000; // a visit ends after 30 minutes away
const uuid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(16)}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, "0")}`);
export const newId = uuid;

// The current visit, kept on this phone so a quick switch away doesn't start a new one.
let visit = "";
let lastActive = 0;
function currentVisit(): string {
  const now = Date.now();
  if (!visit) {
    try { const v = JSON.parse(localStorage.getItem(VISIT_KEY) ?? "null"); if (v && now - v.at < IDLE_MS) { visit = v.id; lastActive = v.at; seq = v.seq ?? 0; } } catch { /* */ }
  }
  if (!visit || now - lastActive > IDLE_MS) {
    visit = uuid(); seq = 0; lastActive = now;
    push("visit_started", { entry: document.visibilityState === "visible" ? "launch" : "resume" });
  }
  return visit;
}
function remember() { try { localStorage.setItem(VISIT_KEY, JSON.stringify({ id: visit, at: lastActive, seq })); } catch { /* */ } }

function push(event: string, props: Props = {}) {
  queue.push({ event, at: new Date().toISOString(), v: visit, r: screen, seq: seq++, props });
  if (queue.length > 200) queue = queue.slice(-200);
}

export function flush() {
  if (on !== true || !queue.length) return;
  const batch = queue.splice(0, 50);
  call("track", { events: batch }).catch(() => { queue = [...batch, ...queue].slice(-200); });
}
function soon() { if (!timer) timer = setTimeout(() => { timer = null; flush(); }, 5000); }

// Record one event, with the current visit and screen.
export function track(event: string, props: Props = {}) {
  if (on === false || typeof document === "undefined") return;
  currentVisit();
  lastActive = Date.now();
  push(event, props);
  remember();
  soon();
}

// Active time: from showing or the last tap, until hidden or 60 s without a tap.
let sliceStart = 0;
let lastTouch = 0;
function closeSlice(reason: string) {
  if (!sliceStart) return;
  const end = Math.min(Date.now(), lastTouch + 60_000);
  const ms = Math.max(0, end - sliceStart);
  sliceStart = 0;
  if (ms > 0) track("visit_checkpointed", { active_ms: Math.min(ms, 3_600_000), reason });
}
function touched() {
  const now = Date.now();
  if (sliceStart && now - lastTouch > 60_000) closeSlice("idle");
  if (!sliceStart) sliceStart = now;
  lastTouch = now;
}

let listening = false;
const CHOICE_KEY = "tavola-measurement";
export function setMeasurement(yes: boolean | null | undefined) {
  on = yes === true ? true : false;
  // Remembered on this phone, so a visit that starts on Kitchen knows at once.
  try { localStorage.setItem(CHOICE_KEY, on ? "yes" : "no"); } catch { /* */ }
  if (!on) { queue = []; return; }
  if (!listening && typeof document !== "undefined") {
    listening = true;
    addEventListener("pagehide", () => { closeSlice("pagehide"); flush(); });
    document.addEventListener("pointerdown", touched, { passive: true });
    document.addEventListener("keydown", touched, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") { closeSlice("hidden"); flush(); }
      else touched();
    });
    touched();
  }
  flush();
}

// The screen now open (its name only). Ends the active slice of the one before.
export function screenView(name: string) {
  if (on === false) { screen = name; return; }
  if (name === screen && visit) return;
  closeSlice("route");
  screen = name;
  track("screen_viewed");
  touched();
}

// Last visit's answer, until the server confirms it.
try { const c = globalThis.localStorage?.getItem(CHOICE_KEY); if (c === "yes") setMeasurement(true); else if (c === "no") on = false; } catch { /* */ }
