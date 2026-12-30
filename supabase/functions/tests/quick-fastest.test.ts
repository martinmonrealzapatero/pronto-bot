// Quick with nothing fast enough: the fastest ready dishes, their real time and a short line (Martin, 31 Dec 2026).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { fastest, quickMinutes, realMinutes } from "../_shared/scoring.ts";
import { T } from "../_shared/texts.ts";

const d = (title: string, minutes: number) => ({ title, minutes });
const first = <X>(l: X[], k: number) => l.slice(0, k);
Deno.test("fastest: shortest first, never over their usual time, best of equals first", () => {
  const l = [d("roast", 45), d("pasta", 15), d("soup", 25), d("eggs", 12), d("salad", 15)];
  assertEquals(fastest(l, 3, 30, first).map((x) => x.title), ["eggs", "pasta", "salad"]);
  assertEquals(fastest(l, 2, 30, (same, k) => [...same].reverse().slice(0, k)).map((x) => x.title), ["eggs", "salad"]);
  assertEquals(fastest(l, 5, 30, first).map((x) => x.minutes), [12, 15, 15, 25]);
  assertEquals(fastest([d("roast", 45)], 3, 30, first), []);
});
Deno.test("real time: never less than the longest step", () => {
  assertEquals(realMinutes(10, ["Cook the rice about 12 minutes.", "Fry 2 minutes."]), 15);
  assertEquals(realMinutes(15, ["Chill for 30 minutes."]), 35);
  assertEquals(realMinutes(15, ["Cook the pasta about 10 minutes."]), 15);
  assertEquals(realMinutes(10, ["Simmer 8 to 12 minutes."]), 15);
  assertEquals(realMinutes(5, ["Mix."]), 5);
});
Deno.test("the line above the dishes says what is true, or nothing", () => {
  assertEquals(quickMinutes(15), 10);
  assertEquals(T.quickNote(10, [15, 15]), "Nothing in 10 minutes with what you have. The fastest take 15 minutes.");
  assertEquals(T.quickNote(10, [15]), "Nothing in 10 minutes with what you have. The fastest takes 15 minutes.");
  assertEquals(T.quickNote(15, [20, 15, 30]), "Only 1 dish fits 15 minutes with what you have. The next fastest take 20 to 30 minutes.");
  assertEquals(T.quickNote(15, [10, 15, 20]), "Only 2 dishes fit 15 minutes with what you have. The next fastest takes 20 minutes.");
  assertEquals(T.quickNote(15, [10, 15, 15]), null);
  assertEquals(T.quickNote(15, []), null);
  // After "3 new ideas" the fast ones were already on screen.
  assertEquals(T.quickNote(15, [20, 30], true), "No more dishes in 15 minutes with what you have. The next fastest take 20 to 30 minutes.");
  assertEquals(T.quickNote(15, [15, 20], true), "Only 1 more dish fits 15 minutes with what you have. The next fastest takes 20 minutes.");
});
