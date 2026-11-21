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
export type Ask = { when: "tonight" | "lunch" | "tomorrow"; mood: "any" | "quick" | "light" | "custom"; text?: string };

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

// A photo for a dish, by what kind of dish it is. Bundled with the app, so
// nothing is fetched from anyone (assets/dishes/SOURCE.md). null: no good
// match, and the dish shows its own picture on green instead.
/* eslint-disable @typescript-eslint/no-require-imports */
const PHOTOS: [RegExp, number][] = [
  [/pasta|spaghetti|penne|fusilli|linguine|tagliatelle|trofie|rigatoni|orecchiette|lasagn|gnocchi|tortellini|ravioli|carbonara|bolognese|noodle/i, require("../../assets/dishes/pasta.jpg")],
  [/bowl|chickpea|couscous|quinoa|grain|buddha|poke|hummus|falafel|lentil/i, require("../../assets/dishes/bowl.jpg")],
  [/egg|omelet|frittata|shakshuka|scrambl/i, require("../../assets/dishes/eggs.jpg")],
  [/salad|caprese|slaw/i, require("../../assets/dishes/salad.jpg")],
  [/pizza|piadin|flatbread|focaccia|wrap|quesadilla|taco|tortilla/i, require("../../assets/dishes/pizza.jpg")],
  [/toast|pancake|porridge|oat|yog(h)?urt|granola|french toast|crostin|bruschett/i, require("../../assets/dishes/toast.jpg")],
  [/cake|tiramis|dessert|crumble|pudding|brownie|cookie/i, require("../../assets/dishes/sweet.jpg")],
];
export const HERO = require("../../assets/dishes/hero.jpg");
export const INGREDIENTS = require("../../assets/dishes/veg.jpg");
export const MOOD = {
  any: require("../../assets/dishes/bowl.jpg"),
  quick: require("../../assets/dishes/eggs.jpg"),
  light: require("../../assets/dishes/salad.jpg"),
};

export function photoFor(title: string): number | null {
  for (const [re, src] of PHOTOS) if (re.test(title)) return src;
  return null;
}

// A recipe step's minutes, for the timer in Cook with me ("about 8 minutes",
// "8–10 min"). The lower number, so the person checks early. null: no timer.
export function stepMinutes(step: string): number | null {
  const m = step.match(/(\d+)\s*(?:[–-]\s*\d+\s*)?(?:min|minute)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 180 ? n : null;
}
