// Dinner only: tonight stays on offer until 23:00 (tavola-app/src/lib/next-meals.ts).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { nextMeals } from "../../../tavola-app/src/lib/next-meals.ts";

const at = (h: number, m: number) => new Date(2027, 0, 15, h, m);
const keys = (meals: string, h: number, m: number) => nextMeals(meals, at(h, m)).map(([k]) => k);
Deno.test("dinner only: tonight comes first until 23:00, then tomorrow night", () => {
  for (const [h, m] of [[18, 0], [20, 59], [21, 0], [21, 1], [22, 59]]) assertEquals(keys("dinner_only", h, m), ["tonight", "tomorrow"], `${h}:${m}`);
  for (const [h, m] of [[23, 0], [23, 1], [23, 59]]) assertEquals(keys("dinner_only", h, m), ["tomorrow"], `${h}:${m}`);
  // After midnight tonight's dinner is, to the person, tomorrow night's (unchanged).
  assertEquals(nextMeals("dinner_only", at(0, 18)), [["tonight", "Tomorrow\nnight"]]);
});
Deno.test("lunch and dinner: unchanged", () => {
  assertEquals(keys("lunch_and_dinner", 16, 29), ["lunch_today", "tonight", "lunch"]);
  assertEquals(keys("lunch_and_dinner", 22, 0), ["tonight", "lunch", "tomorrow"]);
});
Deno.test("lunch only: today until 16:30, and tomorrow", () => {
  assertEquals(keys("lunch_only", 12, 0), ["lunch_today", "lunch"]);
  assertEquals(keys("lunch_only", 16, 30), ["lunch"]);
  assertEquals(nextMeals("lunch_only", at(0, 18)), [["lunch_today", "Lunch\ntomorrow"]]);
});
