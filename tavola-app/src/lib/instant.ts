// Instant kitchen changes (Martin, 30 Dec): the screen shows the result at once, and the
// change is saved behind it. This file is the logic only (no imports), so the server tests can
// check it; feed.ts does the sending.
//
// What is on screen = the last list from the server + the changes it doesn't have yet.
export type Gone = "finished" | "binned";
type Food = { id: string; name: string; packs: number };

// One food finished or thrown away.
// sent: the server has done it, so its list already shows it. undone: Undo was tapped.
// held: its row is still sliding away. pack: one pack of several, the food itself stays.
export type Op<F extends Food = Food> = {
  key: number; food: F; at: number; what: Gone; pack: boolean;
  sent: boolean; undone: boolean; held: boolean;
  tap?: { id: number; data: string }; // the server's own Undo for it
};

// The same rule as the server (kitchen.ts): "Finished" on several packs takes one.
export const onePack = (f: Food, what: Gone) => what === "finished" && f.packs > 1;

export function shown<F extends Food>(list: F[], ops: Op<F>[]): F[] {
  let out = list;
  for (const o of ops) {
    if (!o.sent && !o.undone && !o.held) {
      out = o.pack ? out.map((f) => (f.id === o.food.id ? { ...f, packs: Math.max(1, f.packs - 1) } : f)) : out.filter((f) => f.id !== o.food.id);
    } else if (o.sent && o.undone) { // done on the server, being taken back
      if (o.pack) out = out.map((f) => (f.id === o.food.id ? { ...f, packs: f.packs + 1 } : f));
      else if (!out.some((f) => f.id === o.food.id)) out = [...out.slice(0, o.at), o.food, ...out.slice(o.at)];
    }
  }
  return out;
}

// No answer came back: did the server do it anyway? Told by a fresh list.
export function wasDone(o: Op, before: number | undefined, now: Food[]): boolean {
  const f = now.find((x) => x.id === o.food.id);
  return o.pack ? !f || (before !== undefined && f.packs < before) : !f;
}

const low = (o: Op) => o.food.name.toLowerCase();
// The same words as the server's own answer (texts.ts), shown without waiting for it.
export function doneText(o: Op): string {
  if (o.pack) return `Got it, one pack of ${low(o)} finished. ${o.food.packs - 1} left.`;
  return o.what === "binned" ? `Got it: ${low(o)} thrown away. I keep that apart from food you used in time.` : `Got it: ${low(o)} finished.`;
}
export const backText = (o: Op) => `OK, the ${low(o)} is back on your list.`;

// Changes that didn't get through: what happened and where the food is now.
export function failText(failed: { op: Op; offline: boolean }[]): string {
  if (!failed.length) return "";
  const why = failed.some((f) => f.offline) ? "No connection" : "That didn't save";
  const undo = failed.filter((f) => f.op.undone);
  const names = [...new Set((undo.length === failed.length ? undo : failed.filter((f) => !f.op.undone)).map((f) => low(f.op)))];
  const list = names.length > 2 ? `${names[0]} and ${names.length - 1} more foods` : names.join(" and ");
  if (undo.length === failed.length) return `${why}, so the ${list} couldn't be brought back.`;
  return `${why}, so the ${list} ${names.length > 1 ? "are" : "is"} still in your kitchen.`;
}
