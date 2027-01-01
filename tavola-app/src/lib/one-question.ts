// At most one question each time Tavola is opened (Martin, 1 Jan). The last meal comes first
// (RateMeal.tsx), then the kitchen questions still open, together (KitchenAsks.tsx), then one about their taste.
// Questions while dishes load or a receipt is read follow something they tapped and don't count.
// Back after 30 minutes counts as opening it again (Martin, 1 Jan). Closing the app fully and
// opening it sooner doesn't: the time of the last question is kept on the phone.
export const AWAY_MS = 30 * 60_000;
const KEY = "tavola-asked-at";
const recent = () => { try { const t = Number(localStorage.getItem(KEY)); return t > 0 && Math.abs(Date.now() - t) < AWAY_MS; } catch { return false; } };
let asked = recent();
export const askedThisOpen = () => asked;
export const noteAsked = () => { asked = true; try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode: this visit only */ } };
if (typeof document !== "undefined") {
  let away = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") away = Date.now();
    else if (away && Date.now() - away >= AWAY_MS) asked = false;
  });
}
