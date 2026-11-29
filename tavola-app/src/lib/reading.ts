// A receipt being read, kept for the whole app rather than one screen (fix
// run 29 Nov: someone sent a receipt, went to another tab while waiting, and
// on coming back the Add a receipt screen was blank; the answer only showed
// in the chat). No imports, so the server tests can check it too.

// since: the last chat message before the receipt was sent, so its answers
// are the ones after it. state: reading, done (answer arrived), failed.
export type Reading = { since: number; state: "reading" | "done" | "failed" } | null;

export function startReading(lastId: number): Reading {
  return { since: lastId, state: "reading" };
}

export function finishReading(r: Reading, ok: boolean): Reading {
  return r ? { ...r, state: ok ? "done" : "failed" } : r;
}

// The small "Your receipt is read" note shows on every screen except the two
// where the answer is already in view, until the person opens it.
export function showReadNote(r: Reading, path: string): boolean {
  return !!r && r.state === "done" && path !== "/receipt" && path !== "/pronto";
}
