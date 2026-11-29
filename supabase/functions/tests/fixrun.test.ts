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
