// One memory for all questions about a food (asked-lately.ts).
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { type Answer, type AskedFood, quietDays, quietFoods } from "../_shared/asked-lately.ts";

const DAY = 86_400_000, NOW = Date.UTC(2027, 0, 20, 18);
const day = (ago: number) => new Date(NOW - ago * DAY).toISOString().slice(0, 10);
const food = (id: string, name: string, group: string, o: Partial<AskedFood> = {}): AskedFood => ({ id, name, group, createdAt: NOW - 15 * DAY, useBy: day(-5), ...o });
const said = (id: string, name: string, ago: number): Answer => ({ id, name, at: NOW - ago * DAY, day: day(ago) });
const quiet = (f: AskedFood, a: Answer[]) => quietFoods([f], a, day(0), NOW).has(f.id);

Deno.test("asked lately: 3 days for foods that go fast, 7 for the rest, raw meat and fish 1 as before", () => {
  const cases: [string, Partial<AskedFood>, number][] = [["leafy", {}, 3], ["bread", {}, 3], ["chilled_ready", {}, 3], ["cured_meat", {}, 3],
    ["fruit_veg_hardy", {}, 7], ["dairy", {}, 7], ["pantry", {}, 7], ["raw_meat", {}, 1], ["chilled_ready", { rawFish: true }, 1]];
  for (const [group, o, days] of cases) {
    const f = food("a", "Food", group, o);
    assertEquals(quietDays(f), days, group);
    assert(quiet(f, [said("a", "Food", days - 0.1)]) && !quiet(f, [said("a", "Food", days + 0.1)]), group);
  }
  assert(!quiet(food("a", "Food", "dairy"), []));
});
Deno.test("asked lately: two packs of one food aren't asked twice, a new pack is a new food", () => {
  assert(quiet(food("b", "lettuce", "leafy"), [said("a", "Lettuce", 2)]));
  // Bought after they said the last one was gone: its own date still matters.
  assert(!quiet(food("b", "Lettuce", "leafy", { createdAt: NOW - DAY }), [said("a", "Lettuce", 2)]));
});
Deno.test("asked lately: asked once more when its date has passed since the answer", () => {
  const f = food("a", "Yoghurt", "dairy", { useBy: day(1) });
  assert(!quiet(f, [said("a", "Yoghurt", 3)]));
  // They answered again after its date: quiet again.
  assert(quiet(f, [said("a", "Yoghurt", 3), said("a", "Yoghurt", 0.5)]));
  // Never twice within a day.
  assert(quiet(f, [said("a", "Yoghurt", 0.9)]));
});
