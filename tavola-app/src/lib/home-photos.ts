// Home's photos (Martin, 28 Dec). The big one is new every time Tavola is opened, also when the
// phone kept the app in memory: before, that showed the same photo for hours. The round ones for
// Anything, Quick and Light belong to the meal that is picked, a new set for every lunch and dinner.
import { useSyncExternalStore } from "react";
import type { ImageSourcePropType } from "react-native";
import type { Ask } from "./dishes";
import { dayNumber } from "./tile-photos";

// Each cropped so the food sits in the clear top part, above the greeting (24 Nov).
const HEROES: ImageSourcePropType[] = [
  require("../../assets/dishes/hero-bowl.jpg"), require("../../assets/dishes/hero-pasta.jpg"),
  require("../../assets/dishes/hero-eggs.jpg"), require("../../assets/dishes/hero-salad.jpg"),
  require("../../assets/dishes/hero-pizza.jpg"), require("../../assets/dishes/hero-veg.jpg"),
  require("../../assets/dishes/hero-spinach.jpg"), require("../../assets/dishes/hero-toast.jpg"),
  require("../../assets/dishes/hero-peppers.jpg"),
];

// The next photo: any that wasn't among the last few, so none comes back soon.
export function nextHero(seen: number[], count: number, random = Math.random): number {
  const recent = seen.slice(-Math.max(1, count - 3));
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.includes(i));
  return free[Math.floor(random() * free.length)];
}

// Remembered on this phone only: the last photos and how many times the app was opened.
type Seen = { last: number[]; opens: number };
function read(): Seen {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem("tavola_heroes") ?? "null");
    if (v && Array.isArray(v.last) && Number.isInteger(v.opens)) return v;
  } catch { /* no storage */ }
  return { last: [], opens: 0 };
}
let now = { hero: 0, opens: 0 };
function turn() {
  const seen = read();
  const n = nextHero(seen.last, HEROES.length);
  now = { hero: n, opens: seen.opens + 1 };
  try { globalThis.localStorage?.setItem("tavola_heroes", JSON.stringify({ last: [...seen.last, n].slice(-HEROES.length), opens: now.opens })); } catch { /* no storage */ }
}
turn();

const listeners = new Set<() => void>();
// Changed while the app goes out of sight, so the new photo is already there when it comes back.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { turn(); listeners.forEach((l) => l()); }
  });
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useOpening(): { hero: ImageSourcePropType; opens: number } {
  const v = useSyncExternalStore(subscribe, () => now, () => now);
  return { hero: HEROES[v.hero], opens: v.opens };
}

// 14 per mood: lunch and dinner for a week. Vegetarian dishes, so they suit everyone
// (assets/moods/SOURCE.md).
const MOODS: Record<"any" | "quick" | "light", ImageSourcePropType[]> = {
  any: [
    require("../../assets/moods/any-01.jpg"), require("../../assets/moods/any-02.jpg"), require("../../assets/moods/any-03.jpg"),
    require("../../assets/moods/any-04.jpg"), require("../../assets/moods/any-05.jpg"), require("../../assets/moods/any-06.jpg"),
    require("../../assets/moods/any-07.jpg"), require("../../assets/moods/any-08.jpg"), require("../../assets/moods/any-09.jpg"),
    require("../../assets/moods/any-10.jpg"), require("../../assets/moods/any-11.jpg"), require("../../assets/moods/any-12.jpg"),
    require("../../assets/moods/any-13.jpg"), require("../../assets/moods/any-14.jpg"),
  ],
  quick: [
    require("../../assets/moods/quick-01.jpg"), require("../../assets/moods/quick-02.jpg"), require("../../assets/moods/quick-03.jpg"),
    require("../../assets/moods/quick-04.jpg"), require("../../assets/moods/quick-05.jpg"), require("../../assets/moods/quick-06.jpg"),
    require("../../assets/moods/quick-07.jpg"), require("../../assets/moods/quick-08.jpg"), require("../../assets/moods/quick-09.jpg"),
    require("../../assets/moods/quick-10.jpg"), require("../../assets/moods/quick-11.jpg"), require("../../assets/moods/quick-12.jpg"),
    require("../../assets/moods/quick-13.jpg"), require("../../assets/moods/quick-14.jpg"),
  ],
  light: [
    require("../../assets/moods/light-01.jpg"), require("../../assets/moods/light-02.jpg"), require("../../assets/moods/light-03.jpg"),
    require("../../assets/moods/light-04.jpg"), require("../../assets/moods/light-05.jpg"), require("../../assets/moods/light-06.jpg"),
    require("../../assets/moods/light-07.jpg"), require("../../assets/moods/light-08.jpg"), require("../../assets/moods/light-09.jpg"),
    require("../../assets/moods/light-10.jpg"), require("../../assets/moods/light-11.jpg"), require("../../assets/moods/light-12.jpg"),
    require("../../assets/moods/light-13.jpg"), require("../../assets/moods/light-14.jpg"),
  ],
};
export const MOOD_PHOTOS = 14;

// Which set goes with a meal. The step of one a week lets someone who only cooks dinner see all
// 14, not the same 7.
export function mealIndex(when: Ask["when"], at = new Date()): number {
  const day = dayNumber(at) + (when === "lunch" || when === "tomorrow" ? 1 : 0);
  const dinner = when === "tonight" || when === "tomorrow" ? 1 : 0;
  return (day * 2 + dinner + Math.floor(day / 7)) % MOOD_PHOTOS;
}
export const moodPhoto = (mood: "any" | "quick" | "light", when: Ask["when"]) => MOODS[mood][mealIndex(when)];
