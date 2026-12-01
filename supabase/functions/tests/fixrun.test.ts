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
