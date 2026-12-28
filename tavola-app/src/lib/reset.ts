// What this phone remembers about whoever used Tavola here, taken away when they sign out or
// leave (Martin, 28 Dec: after deleting an account, a new one was still treated as the old one).
// An invite always stays: joining removes it, and leaving frees its code, so it still works.
const KEPT = ["tavola-been-here", "tavola-invite", "tavola-joining"]; // a plain sign-out keeps these
export function forgetPhone(everything: boolean) {
  try {
    for (const k of Object.keys(localStorage)) if (everything ? /^(tavola|sb-)/.test(k) && k !== "tavola-invite" : k.startsWith("tavola") && !KEPT.includes(k)) localStorage.removeItem(k);
    if (everything) for (const k of Object.keys(sessionStorage)) if (k.startsWith("tavola") && k !== "tavola-reloaded") sessionStorage.removeItem(k);
  } catch { /* no storage */ }
}
// A fresh page: also empties what the app held in memory about the previous person.
export function startOver(everything: boolean) {
  forgetPhone(everything);
  if (typeof location !== "undefined") location.replace("/");
}
const BEEN = "tavola-been-here";
export const beenHere = () => { try { return localStorage.getItem(BEEN) === "1"; } catch { return false; } };
export const markBeenHere = () => { try { localStorage.setItem(BEEN, "1"); } catch { /* */ } };
