// Three quick taste questions, one at a time, when the app opens and there is no meal to rate
// (Martin, 1 Jan 2027; before, right after rating one). Each one changes which dishes come up, in
// code only: the answers are kept encrypted (participants.tastes) and never sent to the AI.
// Pure: tested in tools/scoring/dislikes.test.ts.
import type { Pick } from "./meal-pairs.ts";
import type { Scoring, Tags } from "./scoring.ts";

export type Tastes = { repeat?: "same" | "mix" | "new"; weight?: "light" | "any" | "hearty"; meat?: "most" | "some" | "rarely"; picks?: Pick[] }; // picks: meal-pairs.ts
export const QUESTIONS: { key: "repeat" | "weight" | "meat"; title: string; question: string; options: { v: string; label: string }[] }[] = [
  { key: "repeat", title: "Old or new?", question: "Which dishes would you rather see?", options: [
    { v: "same", label: "Ones I already love" }, { v: "mix", label: "A mix of both" }, { v: "new", label: "Always something new" }] },
  { key: "weight", title: "Light or hearty?", question: "What sounds best after a long day?", options: [
    { v: "light", label: "Something light and fresh" }, { v: "any", label: "It depends on the day" }, { v: "hearty", label: "Something warm and hearty" }] },
  { key: "meat", title: "Meat and fish", question: "How often do you like meat or fish for dinner?", options: [
    { v: "most", label: "Most days" }, { v: "some", label: "A few times a week" }, { v: "rarely", label: "Rarely" }] },
];
export function validTaste(key: string, v: string): boolean {
  return !!QUESTIONS.find((q) => q.key === key)?.options.some((o) => o.v === v);
}

// Favourites or something new: how much variety, favourites and discovery count.
export function withTastes(s: Scoring, t: Tastes): Scoring {
  const w = { ...s.weights };
  if (t.repeat === "same") { w.favourite *= 1.75; w.discovery *= 0.4; w.variety *= 0.8; }
  if (t.repeat === "new") { w.discovery *= 2.2; w.variety *= 1.25; w.favourite *= 0.5; }
  return { ...s, weights: w };
}

const HEARTY = new Set(["stew", "soup", "pasta", "risotto", "gnocchi", "filled_pasta", "tray_bake", "roast", "gratin", "pie", "curry", "legumes", "meat_plate"]);
const FRESH = new Set(["salad", "bowl", "fish_plate", "wrap", "stir_fry"]);
// Points for one dish, on the 0 to 100 scale of scoring.ts. Small enough that food going off
// today still leads. Nothing when they asked for something specific.
export function quickTastePoints(t: Tastes, x: { kind?: string; tags?: Tags }): number {
  let p = 0;
  const heavy = !!(x.tags?.rich || x.tags?.fried);
  if (t.weight === "light") p += heavy ? -5 : FRESH.has(x.kind ?? "") || (x.tags?.veg ?? 0) === 2 ? 5 : 0;
  if (t.weight === "hearty") p += HEARTY.has(x.kind ?? "") || heavy ? 5 : FRESH.has(x.kind ?? "") ? -3 : 0;
  const animal = ["red", "processed", "poultry", "fish"].includes(x.tags?.protein ?? "");
  if (t.meat === "most") p += animal ? 4 : 0;
  if (t.meat === "rarely") p += animal ? -7 : 4;
  return p;
}
