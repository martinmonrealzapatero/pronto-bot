// At most one question each time Tavola is opened (Martin, 1 Jan). The last meal comes first
// (RateMeal.tsx), then a question about their taste or the kitchen reminder (KitchenAsks.tsx).
// Questions while dishes load or a receipt is read follow something they tapped and don't count.
// An iPhone keeps the app where it was: back after five minutes counts as opening it again.
let asked = false;
export const askedThisOpen = () => asked;
export const noteAsked = () => { asked = true; };
if (typeof document !== "undefined") {
  let away = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") away = Date.now();
    else if (away && Date.now() - away > 5 * 60_000) asked = false;
  });
}
