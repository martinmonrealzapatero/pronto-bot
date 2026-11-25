// Today's dishes for Home, the dish page and Cook with me (redesign, 21 Nov).
// One shared copy while the app is open, like feed.ts. Choosing a dish or
// saying it was cooked taps the same buttons as in the chat, so Pronto
// records it exactly as before (planned, cooked, ingredients used).
import { useEffect, useState } from "react";
import { call, FeedItem } from "./api";
import { useFeed } from "./feed";

export type Recipe = { ingredients: { name: string; amount: string }[]; steps: string[]; doneness: string };
export type Dish = {
  n: number; title: string; emoji: string; minutes: number; note: string;
  uses: { name: string; icon: string | null }[];
  to_buy: { item: string; why: string }[];
  recipe: Recipe | null;
};
export type Dishes = {
  id: string; slot: "lunch" | "dinner"; servings: number; outcome: string | null; chosen: number | null;
  ideas_msg: number | null; recipe_msg: number | null; options: Dish[];
} | null;
export type Ask = { when: "lunch_today" | "tonight" | "lunch" | "tomorrow"; mood: "any" | "quick" | "light" | "custom"; text?: string };

let current: Dishes = null;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function useDishes() {
  const feed = useFeed();
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  const load = async (ask?: Ask) => {
    setError("");
    setBusy(ask ? "Pronto is choosing dishes from your kitchen… about 20 seconds." : "");
    try {
      const out = await call<{ dishes: Dishes; feed?: FeedItem[] }>("dishes", ask ? { ask } : {});
      current = out.dishes;
      loaded = true;
      emit();
      if (ask) feed.refresh().catch(() => {});
      return out.dishes;
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong. Try again.");
      throw e;
    } finally {
      setBusy("");
    }
  };

  // Taps a button on Pronto's message for these dishes (same as in the chat).
  const tap = async (msgId: number | null, data: string) => {
    if (!msgId) throw new Error("Those ideas have expired. Ask for new ones on Home.");
    const item = feed.items.find((m) => m.id === msgId) ?? ({ id: msgId, text: "", html: false, at: "", buttons: [] } as FeedItem);
    await feed.tap(item, { text: "", data });
    await load();
  };

  return {
    dishes: current,
    loaded,
    busy: busy || "",
    error,
    load,
    ask: (a: Ask) => load(a),
    // Choosing a dish: Pronto plans it and writes its recipe (kept with the idea).
    choose: (d: Dish) => current && (current.chosen === d.n && d.recipe ? Promise.resolve() : (setBusy("Writing the recipe…"), tap(current.ideas_msg, `s:${current.id}:${d.n}`).finally(() => setBusy("")))),
    cooked: () => current && tap(current.recipe_msg, `k:${current.id}:cooked`),
    notToday: () => current && tap(current.recipe_msg, `k:${current.id}:back`),
  };
}

// A photo for a dish, by what kind of dish it is. Bundled with the app at
// phone sharpness (1080 px), so nothing is fetched from anyone
// (assets/dishes/SOURCE.md). Every dish gets a real photo, never a drawing
// (Martin, 22 Nov); a kind with no photo of its own gets fresh ingredients.
/* eslint-disable @typescript-eslint/no-require-imports */
const P = {
  pasta: require("../../assets/dishes/pasta.jpg"), bowl: require("../../assets/dishes/bowl.jpg"),
  eggs: require("../../assets/dishes/eggs.jpg"), salad: require("../../assets/dishes/salad.jpg"),
  pizza: require("../../assets/dishes/pizza.jpg"), toast: require("../../assets/dishes/toast.jpg"),
  sweet: require("../../assets/dishes/sweet.jpg"), veg: require("../../assets/dishes/veg.jpg"),
  peppers: require("../../assets/dishes/peppers.jpg"), greens: require("../../assets/dishes/greens.jpg"),
};
const PHOTOS: [RegExp, number][] = [
  [/pasta|spaghetti|penne|fusilli|linguine|tagliatelle|trofie|rigatoni|orecchiette|lasagn|gnocchi|tortellini|ravioli|carbonara|bolognese|noodle|meatball/i, P.pasta],
  [/egg|omelet|frittata|shakshuka|scrambl/i, P.eggs],
  [/bowl|chickpea|couscous|quinoa|grain|buddha|poke|hummus|falafel|lentil|avocado/i, P.bowl],
  [/salad|caprese|slaw/i, P.salad],
  [/pizza|piadin|flatbread|focaccia|wrap|quesadilla|taco|tortilla/i, P.pizza],
  [/toast|pancake|porridge|oat|yog(h)?urt|granola|french toast|crostin|bruschett/i, P.toast],
  [/cake|tiramis|dessert|crumble|pudding|brownie|cookie|fruit/i, P.sweet],
  [/pepper|stir.?fr|fajita|paprika/i, P.peppers],
  [/spinach|greens|kale|broccoli|courgette|zucchini|pesto|soup|minestrone|green/i, P.greens],
];
// The tall Home photo for a dish (Martin, 24 Nov: the photo should be what
// you could cook tonight, labelled with the dish and its time).
const TALL: Record<string, number> = {
  pasta: require("../../assets/dishes/hero-pasta.jpg"), eggs: require("../../assets/dishes/hero-eggs.jpg"),
  bowl: require("../../assets/dishes/hero-bowl.jpg"), salad: require("../../assets/dishes/hero-salad.jpg"),
  pizza: require("../../assets/dishes/hero-pizza.jpg"), toast: require("../../assets/dishes/hero-toast.jpg"),
  greens: require("../../assets/dishes/hero-spinach.jpg"), veg: require("../../assets/dishes/hero-veg.jpg"),
};
export function tallPhotoFor(title: string): number {
  const kind = (Object.keys(P) as (keyof typeof P)[]).find((k) => P[k] === photoFor(title)) ?? "veg";
  return TALL[kind] ?? TALL.veg;
}
export function photoFor(title: string): number {
  for (const [re, src] of PHOTOS) if (re.test(title)) return src;
  return P.veg;
}

// Home's big photo: a different one each time the app opens (Martin, 22 Nov),
// each cropped so the food sits in the clear top part, above the greeting (24 Nov).
const HEROES = [
  require("../../assets/dishes/hero-bowl.jpg"), require("../../assets/dishes/hero-pasta.jpg"),
  require("../../assets/dishes/hero-eggs.jpg"), require("../../assets/dishes/hero-salad.jpg"),
  require("../../assets/dishes/hero-pizza.jpg"), require("../../assets/dishes/hero-veg.jpg"),
  require("../../assets/dishes/hero-spinach.jpg"),
  require("../../assets/dishes/hero-toast.jpg"),
];
const pick = (() => {
  // Never the same photo twice in a row (remembered on this phone only).
  let last = -1;
  try { last = Number(globalThis.localStorage?.getItem("tavola_hero") ?? -1); } catch { /* no storage */ }
  let n = Math.floor(Math.random() * HEROES.length);
  if (n === last) n = (n + 1) % HEROES.length;
  try { globalThis.localStorage?.setItem("tavola_hero", String(n)); } catch { /* no storage */ }
  return n;
})();
export const HERO = HEROES[pick];
export const INGREDIENTS = P.veg;
export const MOOD = { any: P.bowl, quick: P.eggs, light: P.salad };

// A recipe step's minutes, for the timer in Cook with me ("about 8 minutes",
// "8–10 min"). The lower number, so the person checks early. null: no timer.
export function stepMinutes(step: string): number | null {
  const m = step.match(/(\d+)\s*(?:[–-]\s*\d+\s*)?(?:min|minute)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 180 ? n : null;
}

// Cook with me keeps going when you leave it (Martin, 22 Nov): which dish and
// step you're on and the timer, kept for the day on this phone. The timer
// runs on the clock (endsAt), so it keeps counting while you're elsewhere,
// and the alarm (CookBar in the layout) rings wherever you are in the app.
export type CookTimer = { total: number; endsAt: number | null; left: number };
export type CookSession = { sid: string; n: number; title: string; step: number; steps: number; timer: (CookTimer & { step: number; note: string }) | null; rang: boolean };
let cook: CookSession | null = (() => {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem("tavola_cook") ?? "null");
    return v && v.day === new Date().toDateString() ? v.s : null;
  } catch { return null; }
})();
const cookListeners = new Set<() => void>();
function saveCook(next: CookSession | null) {
  cook = next;
  try { globalThis.localStorage?.setItem("tavola_cook", JSON.stringify({ day: new Date().toDateString(), s: next })); } catch { /* no storage */ }
  cookListeners.forEach((l) => l());
}
export const cookSession = {
  get: () => cook,
  start: (sid: string, n: number, title: string, steps: number) => {
    if (cook && cook.sid === sid && cook.n === n) return;
    saveCook({ sid, n, title, step: 0, steps, timer: null, rang: false });
  },
  step: (step: number) => cook && saveCook({ ...cook, step }),
  setTimer: (t: CookSession["timer"]) => cook && saveCook({ ...cook, timer: t, rang: false }),
  rang: () => cook && saveCook({ ...cook, rang: true }),
  end: () => saveCook(null),
};
export function timeLeft(t: CookTimer | null): number {
  if (!t) return 0;
  return t.endsAt ? Math.max(0, Math.round((t.endsAt - Date.now()) / 1000)) : t.left;
}
export function useCook() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((x) => x + 1);
    cookListeners.add(l);
    const iv = setInterval(l, 1000); // the clock face
    return () => { cookListeners.delete(l); clearInterval(iv); };
  }, []);
  return cook;
}
