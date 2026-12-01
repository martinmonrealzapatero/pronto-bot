// Tests added by the nightly fix run (tools/fixrun/PLAYBOOK.md), one per
// report fixed. Report ids only, no report text.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { finishReading, showReadNote, startReading } from "../../../tavola-app/src/lib/reading.ts";

// a0cb67e0 (29 Nov): a receipt's reading was lost when the person changed tab.
Deno.test("fixrun a0cb67e0: a receipt reading survives a tab change and is announced", () => {
  const r = startReading(41);
  // Still reading: no note anywhere; the Add a receipt screen shows it going.
  assertEquals(showReadNote(r, "/fridge"), false);
  const done = finishReading(r, true);
  // Its answers are the chat messages after 41, wherever the person went meanwhile.
  assertEquals(done, { since: 41, state: "done" });
  assertEquals(showReadNote(done, "/fridge"), true);
  assertEquals(showReadNote(done, "/"), true);
  // Not where the answer is already in view.
  assertEquals(showReadNote(done, "/receipt"), false);
  assertEquals(showReadNote(done, "/pronto"), false);
  // A failed reading shows its error on the receipt screen, no "read" note.
  assertEquals(showReadNote(finishReading(r, false), "/fridge"), false);
  assertEquals(showReadNote(null, "/fridge"), false);
});

// a5f11244, ed3a0b3a (30 Nov): typed messages all got "Sorry, I didn't quite
// get that": every quick Claude call was turned down (400) since 19 Nov.
import { apiErrorLine, retryWithoutEffort, withoutEffort } from "../_shared/api-retry.ts";
Deno.test("fixrun a5f11244: a turned-down quick call is tried again without effort", () => {
  const params = { model: "m", max_tokens: 1000, output_config: { effort: "low", format: { type: "json_schema" } } };
  const bad = { status: 400, error: { error: { type: "invalid_request_error", message: "effort: not allowed here" } } };
  assertEquals(retryWithoutEffort(bad, params), true);
  // Not for a refused key, no credit or a server problem.
  assertEquals(retryWithoutEffort({ status: 401 }, params), false);
  assertEquals(retryWithoutEffort({ status: 500 }, params), false);
  // Not twice: the retry has no effort left to drop.
  const again = withoutEffort(params);
  assertEquals(again.output_config, { format: { type: "json_schema" } });
  assertEquals(again.max_tokens, 1000);
  assertEquals(retryWithoutEffort(bad, again), false);
  // The log line carries the API's words only.
  assertEquals(apiErrorLine(bad), "400 invalid_request_error effort: not allowed here");
});

// 5c941d62 (30 Nov): a fresh pasta on a 30% discount was set to 1 day while the
// same pasta at full price got 6. Martin, 1 Dec: keep the normal estimate (the
// app tags it "Near date"), fresh pasta at most 3 days.
import { discountedDays } from "../_shared/shelf-life.ts";
Deno.test("fixrun 5c941d62: a discount keeps the estimate, fresh pasta capped at 3 days", () => {
  assertEquals(discountedDays("fresh_pasta", 6), 3);
  assertEquals(discountedDays("fresh_pasta", 2), 2);
  assertEquals(discountedDays("dairy", 9), 9);
  assertEquals(discountedDays("raw_meat", 4), 4);
});

// Martin, 1 Dec (screen recording): three ideas all showed the same pasta photo.
import { kindsFor } from "../../../tavola-app/src/lib/dish-kind.ts";
Deno.test("fixrun dish photos: the dish named first wins, and no two ideas share a photo", () => {
  assertEquals(kindsFor([
    "Pan-fried beef strips with cherry tomatoes and pasta",
    "Beef burger with fried egg, rocket and a little pasta",
    "Speck and egg pasta frittata",
  ]), ["pasta", "eggs", "veg"]);
  assertEquals(kindsFor([
    "Beef burger with fried egg, rocket and a little pasta",
    "Minced beef and tomato soup with small pasta",
    "Speck and egg pasta frittata",
  ]), ["eggs", "greens", "pasta"]);
  // Three pasta dishes still get three different photos.
  const three = kindsFor(["Penne arrabbiata", "Spaghetti carbonara", "Fusilli with pesto"]);
  assertEquals(new Set(three).size, 3);
});

// Martin, 1 Dec: "I want something filling, but ideally not pasta. I've had
// too much pasta today" gave three pasta dishes.
import { mentionsRefused, refusedFoods } from "../_shared/refusals.ts";
Deno.test("fixrun no pasta: foods they say no to are found, and ideas naming them are caught", () => {
  const r = refusedFoods("I want something filling, but ideally not pasta. I've had too much pasta today.");
  assertEquals(r, ["pasta"]);
  assertEquals(mentionsRefused("Beef burger with fried egg, rocket and a little pasta", r), true);
  assertEquals(mentionsRefused("Speck and egg frittata", r), false);
  assertEquals(mentionsRefused("Radicchio speck mezzelune", r), true);
  assertEquals(refusedFoods("no rice and without cheese please"), ["rice", "cheese"]);
  assertEquals(refusedFoods("senza carne"), ["meat"]);
  // Not foods: nothing refused.
  assertEquals(refusedFoods("no oven, not too spicy, ready in 20 min"), []);
  assertEquals(refusedFoods("something warm with pasta"), []);
});

// 4686e77b (30 Nov): read a food's date from a photo of the pack. Whatever
// the model returns, only a sensible date gets through.
import { sensibleDate } from "../_shared/pack-date.ts";
Deno.test("fixrun 4686e77b: a date read from a pack photo must make sense", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  assertEquals(sensibleDate("2026-12-11", now), "2026-12-11");
  assertEquals(sensibleDate("11/12/26", now), "");
  assertEquals(sensibleDate("2031-01-01", now), "");
  assertEquals(sensibleDate("2026-02-30", now), "");
  assertEquals(sensibleDate("", now), "");
});
