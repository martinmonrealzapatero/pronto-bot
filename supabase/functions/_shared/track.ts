// Pilot measurement (18 Dec 2026, the measurement plan in
// pronto/analytics-chatgpt-prompt.md and its .docx): what the app sends
// about use, checked here against a fixed list before anything is stored.
// Only actions, never content: no typed text, no photos, nothing about health,
// allergies or diet. Stored only for people who said yes (analytics_consent).

// Every event the app may send, and the properties each may carry.
export const TRACKED: Record<string, string[]> = {
  visit_started: ["entry"],
  screen_viewed: [],
  visit_checkpointed: ["active_ms", "reason"],
  feature_used: ["feature", "result", "step"],
  kitchen_prompt_viewed: ["channel", "topic", "item", "prompt"],
  kitchen_prompt_skipped: ["channel", "topic", "item", "prompt", "mode"],
  kitchen_prompt_left: ["channel", "prompt", "reason"],
  dishes_requested: ["job", "attempt"],
  wait_displayed: ["job", "kind"],
  dishes_results_viewed: ["job", "elapsed_ms", "outcome"],
  dishes_wait_exited: ["job", "elapsed_ms", "reason"],
  receipt_submitted: ["job", "attempt"],
  receipt_result_viewed: ["job", "elapsed_ms", "outcome"],
  dish_opened: ["dish", "source"],
  ideas_more: ["mode", "chips", "typed"], // "3 new ideas" or "Tweak" (21 Dec): how many chips, never the text
  cook_started: ["run", "steps"],
  cook_step_viewed: ["run", "step", "direction"],
  timer_started: ["run", "step", "duration_s"],
  timer_stopped: ["run", "step", "mode"],
  timer_finished: ["run", "step"],
  cook_completed: ["run", "outcome"],
  message_opened: ["kind", "style"],
};

// Allowed values: short lowercase words, ids, numbers and true/false.
const WORD = /^[a-z0-9_]{1,30}$/;
const ID = /^[0-9a-f-]{8,36}$/;
const SCREEN = /^[a-z]{1,20}$/;

export type Tracked = { event: string; at: string; props: Record<string, string | number | boolean> };

// One event from the app, cleaned, or null if anything about it is off.
export function cleanEvent(e: any, now = Date.now()): Tracked | null {
  if (!e || typeof e !== "object") return null;
  const allowed = TRACKED[String(e.event)];
  if (!allowed) return null;
  const t = Date.parse(String(e.at ?? ""));
  // Not from the future, not older than a day (the phone keeps a day at most).
  if (!Number.isFinite(t) || t > now + 5 * 60_000 || t < now - 24 * 3600_000) return null;
  const props: Tracked["props"] = { v1: true };
  if (typeof e.v === "string" && ID.test(e.v)) props.visit = e.v;
  if (typeof e.r === "string" && SCREEN.test(e.r)) props.screen = e.r;
  if (Number.isInteger(e.seq) && e.seq >= 0 && e.seq < 1e7) props.seq = e.seq;
  for (const k of allowed) {
    const v = e.props?.[k];
    if (v === undefined || v === null) continue;
    if (typeof v === "boolean") props[k] = v;
    else if (typeof v === "number" && Number.isFinite(v) && v >= -1e7 && v <= 1e8) props[k] = Math.round(v);
    else if (typeof v === "string" && (WORD.test(v) || ID.test(v))) props[k] = v;
  }
  return { event: String(e.event), at: new Date(t).toISOString(), props };
}
