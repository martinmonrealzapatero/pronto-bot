// Food photos are fetched before they are needed (Martin, 1 Jan 2027): the small ones when the
// app has the kitchen, the large ones when Kitchen opens, soonest to expire first. The browser
// keeps them, so a tapped food shows its photo at once. A photo that fails is simply fetched
// again when its food is opened.
import type { Item } from "./api";
import { largePhoto, photoFor } from "./kitchen";

const asked = new Set<string>();
let waiting: string[] = [];
let busy = 0;
const AT_ONCE = 3; // the rest of the app needs the connection too

function next() {
  while (busy < AT_ONCE && waiting.length) {
    const uri = waiting.shift()!;
    busy++;
    const img = new window.Image();
    const done = () => { busy--; next(); };
    img.onload = done;
    img.onerror = () => { asked.delete(uri); done(); };
    img.src = uri;
  }
}
function add(uris: (string | null | undefined)[], first: boolean) {
  if (typeof window === "undefined" || typeof window.Image !== "function") return;
  const fresh = [...new Set(uris)].filter((u): u is string => !!u && /^https?:/.test(u) && !asked.has(u));
  fresh.forEach((u) => asked.add(u));
  waiting = first ? [...fresh, ...waiting] : [...waiting, ...fresh];
  next();
}
const uri = (p: unknown) => (p as { uri?: string } | null)?.uri;
// What goes off soonest first; food without a date, then frozen food, last.
const order = (i: Item) => (i.storage === "freezer" ? 9999 : i.days_left ?? 999);
const sorted = (items: Item[]) => items.slice().sort((a, b) => order(a) - order(b));

export function preloadSmall(items: Item[] | null | undefined) {
  if (items?.length) add(sorted(items).flatMap((i) => [uri(photoFor(i)), uri(largePhoto(i).small)]), true);
}
export function preloadLarge(items: Item[] | null | undefined) {
  // A phone set to save data gets the large photo only when a food is opened.
  if (!items?.length || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  add(sorted(items).map((i) => largePhoto(i).large), false);
}
