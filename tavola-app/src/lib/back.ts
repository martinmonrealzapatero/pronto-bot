// Back always leads to where the person came from (Martin, 28 Dec).
// 1. Layers: something opened on top of a screen without its own address (a section of the
//    profile, the chef questions). Each adds a step to the browser's history, so the on-screen
//    Back and the phone's back swipe do the same: close it, and stay on the screen under it.
let layers: (() => void)[] = [];
const canHistory = typeof window !== "undefined" && typeof window.history?.pushState === "function";
if (canHistory) window.addEventListener("popstate", () => { layers.pop()?.(); });
export function openLayer(close: () => void) {
  if (canHistory) window.history.pushState(window.history.state, "", window.location.href);
  layers.push(close);
}
// Closes the top one, as Back does.
export function closeLayer() {
  if (!layers.length) return;
  if (canHistory) window.history.back(); else layers.pop()!();
}
// The screen under it went away (another tab was tapped): nothing left to close.
export function forgetLayers() { layers = []; }

// 2. Screens reached from more than one place (dishes, a receipt, a report).
let trail: string[] = [];
export function noteScreen(path: string) { if (trail[trail.length - 1] !== path) trail = [...trail, path].slice(-20); }
// The last screen before these ones, or Home.
export function cameFrom(these: string[]): string { return [...trail].reverse().find((p) => !these.includes(p)) ?? "/"; }
export const placeName = (path: string) => (path.startsWith("/fridge") ? "Back to my kitchen" : path.startsWith("/pronto") ? "Back to the chat" : path.startsWith("/profile") || path.startsWith("/people") ? "Back to my profile" : path === "/" ? "Back to Home" : "Back");
