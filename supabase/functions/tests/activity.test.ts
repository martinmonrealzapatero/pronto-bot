// Using the app counts as being here, and the night lists after midnight (Martin, 31 Dec 2026).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { isHere, silence } from "../_shared/quiet.ts";
import { nightAhead } from "../_shared/night.ts";

Deno.test("using the app counts as being here; what it does by itself doesn't", () => {
  for (const a of ["check", "dishes", "dish_open", "dish_cook", "item", "kitchen", "say", "tap", "upload", "cook_answer"]) assertEquals(isHere(a), true, a);
  assertEquals(isHere("screen", "kitchen"), true);
  assertEquals(isHere("screen", "away"), false);
  for (const a of ["", "me", "feed", "track"]) assertEquals(isHere(a), false, a);
});
Deno.test("Martin's week: asked on the 25th, back on the 28th, so not silent on the 30th", () => {
  const o = { approvedAt: null, keptGoingAt: null, askedAt: new Date("2026-12-25T17:30:00Z"), ideasSince: true }, now = new Date("2026-12-30T21:30:00Z");
  assertEquals(silence({ ...o, lastSeen: new Date("2026-12-28T01:04:00Z") }, now), "active");
  assertEquals(silence({ ...o, lastSeen: new Date("2026-12-22T12:33:00Z") }, now), "resting"); // how it went wrong
});
Deno.test("night lists: tomorrow from 22:30, today after midnight, none in the day", () => {
  assertEquals([22 * 60 + 29, 22 * 60 + 30, 1439, 0, 299, 300, 720].map(nightAhead), [null, 1, 1, 0, 0, null, null]);
});
