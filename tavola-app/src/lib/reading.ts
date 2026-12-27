// A receipt being read, kept for the whole app rather than one screen (fix
// run 29 Nov: someone sent a receipt, went to another tab while waiting, and
// on coming back the Add a receipt screen was blank; the answer only showed
// in the chat). No imports, so the server tests can check it too.

// since: the last chat message before the receipt was sent, so its answers
// are the ones after it. state: reading, done (its list or a question about it arrived), other
// (Pronto answered, but not with a list: it couldn't read it, or it was a label; why: its words),
// failed (no answer).
export type Reading = { since: number; state: "reading" | "done" | "other" | "failed"; why?: string } | null;

// Read: the answer has [Looks right], [Whole receipt] or [Same receipt] under it. Anything else
// must never be announced as "Your receipt is read".
type Msg = { text: string; buttons: { data?: string }[][] };
export const isReceiptRead = (feed: Msg[] | undefined): boolean =>
  !!feed?.some((m) => m.buttons.flat().some((b) => /^(r:ok|h|d):/.test(b.data ?? "")));

export function startReading(lastId: number): Reading {
  return { since: lastId, state: "reading" };
}

export function finishReading(r: Reading, ok: boolean): Reading {
  return r ? { ...r, state: ok ? "done" : "failed" } : r;
}
export function answerReading(r: Reading, feed: Msg[] | undefined): Reading {
  if (!feed?.length || isReceiptRead(feed)) return finishReading(r, true);
  return r ? { ...r, state: "other", why: feed[feed.length - 1].text.replace(/<[^>]+>/g, "") } : r;
}

// The small "Your receipt is read" note (or "Pronto wrote about your receipt") shows on every screen except the two
// where the answer is already in view, until the person opens it.
export function showReadNote(r: Reading, path: string): boolean {
  return !!r && (r.state === "done" || r.state === "other") && path !== "/receipt" && path !== "/pronto";
}
