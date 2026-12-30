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

// Any other change shown at once (30 Dec): a new date, how many are left, "still have it"; change
// null: the foods leave the list, with no words about it. rev: goes up when it is changed while waiting.
export type Patch<F extends Food = Food> = {
  key: number; ids: string[]; change: ((f: F) => F) | null; rev: number;
  sent: boolean; undone: false; held: false;
};
export type Step<F extends Food = Food> = Op<F> | Patch<F>;
export const isOp = <F extends Food>(o: Step<F>): o is Op<F> => "food" in o;

// The same rule as the server (kitchen.ts): "Finished" on several packs takes one.
export const onePack = (f: Food, what: Gone) => what === "finished" && f.packs > 1;

export function shown<F extends Food>(list: F[], ops: Step<F>[]): F[] {
  let out = list;
  for (const o of ops) {
    if (!isOp(o)) {
      const change = o.change;
      if (!o.sent) out = change ? out.map((f) => (o.ids.includes(f.id) ? change(f) : f)) : out.filter((f) => !o.ids.includes(f.id));
      continue;
    }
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

// What a food looks like after a change the app can work out by itself, as the server will send it
// a moment later (kitchen() in app/index.ts).
type Dated = Food & { group: string; storage: string; status: string; use_by: string | null; days_left: number | null; from_label: boolean; near_date?: boolean; faded?: boolean; belief?: string; ask_ok?: boolean; units?: number | null };
export const withDate = <F extends Dated>(f: F, date: string, days: number): F =>
  ({ ...f, use_by: date, days_left: f.days_left === null && ["pantry", "drink"].includes(f.group) ? null : days, from_label: true, near_date: false, faded: days < 0 ? f.faded : false });
export const withCount = <F extends Dated>(f: F, n: number): F =>
  (f.units != null ? { ...f, units: n, status: f.status === "full" ? "partly" : f.status } : { ...f, packs: n });
export const stillThere = <F extends Dated>(f: F): F => ({ ...f, belief: "sure", ask_ok: false, faded: false });

// Changes that didn't get through: what happened and where the food is now.
// name: the food of a change without its own words (a date, a count, "still have it").
export type Failed<F extends Food = Food> = { op?: Op<F>; name?: string; offline: boolean };
export function failText(all: Failed[]): string {
  if (!all.length) return "";
  const why = all.some((f) => f.offline) ? "No connection" : "That didn't save";
  const names = [...new Set(all.filter((f) => !f.op).map((f) => (f.name ?? "").toLowerCase()))];
  const other = names.length ? `${why}, so the change to the ${names.length > 2 ? `${names[0]} and ${names.length - 1} more foods` : names.join(" and ")} wasn't saved.` : "";
  return [goneText(all.filter((f): f is { op: Op; offline: boolean } => !!f.op), why), other].filter(Boolean).join(" ");
}
function goneText(failed: { op: Op; offline: boolean }[], why: string): string {
  if (!failed.length) return "";
  const undo = failed.filter((f) => f.op.undone);
  const names = [...new Set((undo.length === failed.length ? undo : failed.filter((f) => !f.op.undone)).map((f) => low(f.op)))];
  const list = names.length > 2 ? `${names[0]} and ${names.length - 1} more foods` : names.join(" and ");
  if (undo.length === failed.length) return `${why}, so the ${list} couldn't be brought back.`;
  return `${why}, so the ${list} ${names.length > 1 ? "are" : "is"} still in your kitchen.`;
}
