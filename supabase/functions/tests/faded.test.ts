import { assertEquals } from "jsr:@std/assert@1.0.13";
import { isFaded } from "../_shared/faded.ts";
Deno.test("food well past its date folds away, and only that", () => {
  const f = (food_group: string, days_left: number | null, storage = "fridge", ago?: number) => isFaded({ food_group, storage, days_left, checked_at: ago === undefined ? null : new Date(Date.now() - ago * 86400000) });
  assertEquals([f("leafy", -2), f("raw_meat", -3), f("dairy", -5), f("chilled_ready", -10), f("eggs", -14), f("bread", -5, "pantry")], [true, true, true, true, true, true]);
  assertEquals([f("leafy", -1), f("raw_meat", -2), f("dairy", -4), f("chilled_ready", -9), f("eggs", -13), f("dairy", 0), f("dairy", null)], [false, false, false, false, false, false, false]);
  assertEquals([f("raw_meat", -30, "freezer"), f("pantry", -90, "pantry"), f("drink", -90)], [false, false, false]);
  assertEquals([f("dairy", -8, "fridge", 6), f("dairy", -8, "fridge", 8)], [false, true]); // "Still have it" holds for a week
});
