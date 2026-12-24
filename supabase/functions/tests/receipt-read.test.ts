// A receipt that couldn't be read is never announced as read (tavola-app/src/lib/reading.ts).
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { answerReading, isReceiptRead, showReadNote, startReading } from "../../../tavola-app/src/lib/reading.ts";
import { T } from "../_shared/texts.ts";

const msg = (text: string, ...data: string[]) => ({ text, buttons: [data.map((d) => ({ data: d }))] });
Deno.test("receipt: read only when its list, or a question about it, came back", () => {
  assert(isReceiptRead([msg("Done. I found 12 items.", "r:ok:1", "r:off:1"), msg("Quick favour", "r:skip:1")]));
  assert(isReceiptRead([msg("Is this the whole receipt?", "h:whole:1", "h:half:1")]));
  assert(isReceiptRead([msg("Same receipt?", "d:same:1", "d:new:1")]));
  for (const t of [T.receiptTooLong, T.cantRead, T.serviceProblem, T.uncertain, T.notReceipt]) assert(!isReceiptRead([msg(t)]), t);
  assert(!isReceiptRead([msg("Is this date right?", "ld:y:1", "dh:1")]));
});
Deno.test("receipt: any other answer is kept with Pronto's words, and shown wherever the person is", () => {
  const r = answerReading(startReading(41), [msg(`<b>${T.receiptTooLong}</b>`)]);
  assertEquals(r, { since: 41, state: "other", why: T.receiptTooLong });
  assert(showReadNote(r, "/fridge") && !showReadNote(r, "/receipt"));
  assertEquals(answerReading(startReading(41), [msg("Done.", "r:ok:1")])?.state, "done");
});
Deno.test("receipt: the honest texts never promise another try", () => {
  for (const t of [T.receiptTooLong, T.cantRead, T.rereadFailed]) assert(!/try again soon|I'll try/i.test(t), t);
});
