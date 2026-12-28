// Which questions to ask while a receipt is read (Martin, 24 Dec 2026), about foods already in
// the kitchen. Three questions at most in all: two about the fridge and one date when there are
// both (before 26 Dec up to 5). Two or three was tested on 26 Dec with simulated people: with
// three, fewer dishes needed a food that was gone (32% against 45%).
// Pure: tested in tools/scoring/receipt-asks.test.ts.
export type AskItem = { id: string; name: string; storage: string; days_left: number | null; belief?: string; ask_ok?: boolean;
  group: string; icon: string | null; use_by: string | null };
export const MAX_DATES = 3, MAX_HAVE = 3, EACH_WHEN_BOTH = 2;

// The foods Pronto doubts most, as the Kitchen quick check orders them (SwipeCheck.tsx).
const ORDER: Record<string, number> = { probably_gone: 1, unsure: 2, probably: 3 };
export function doubtful<T extends AskItem>(items: T[], askedToday: Set<string>): T[] {
  const rank = (i: T) => (i.days_left !== null && i.days_left < 0 && i.belief !== "sure" ? (i.storage !== "pantry" ? 0 : 1) : ORDER[i.belief ?? ""] ?? 9);
  const seen = new Set<string>();
  return items.filter((i) => i.storage !== "freezer" && i.ask_ok !== false && !askedToday.has(i.id) && rank(i) < 9)
    .sort((a, b) => rank(a) - rank(b) || (a.days_left ?? 0) - (b.days_left ?? 0))
    .filter((i) => { const k = i.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Once a week, one food picked by chance, also one Pronto feels sure about (Martin, 26 Dec).
// Only this can show how right the list is: the other questions go to foods Pronto doubts, so a
// food it is wrongly sure about would never come up. Fresh food only; it takes a question's place.
export const RANDOM_EVERY_DAYS = 7;
export function randomFood<T extends AskItem>(items: T[], askedToday: Set<string>, r = Math.random()): T | null {
  const all = items.filter((i) => i.storage !== "freezer" && !["pantry", "drink"].includes(i.group) && i.ask_ok !== false && !askedToday.has(i.id));
  return all[Math.floor(r * all.length)] ?? null;
}

// While dishes load there is always something worth asking (Martin, 28 Dec: the wait showed only a
// spinner, because every doubtful food had been asked lately). Fresh food Pronto feels sure about,
// soonest to go off first, then the cupboard. A food asked in the last days still stays out: being
// asked the same thing again made people quit (simulation, 26 Dec).
export function fillers<T extends AskItem>(items: T[], leaveAlone: Set<string>, n: number): T[] {
  const cupboard = (i: T) => (["pantry", "drink"].includes(i.group) || i.storage === "pantry" ? 1 : 0);
  const seen = new Set<string>();
  return items.filter((i) => i.storage !== "freezer" && !leaveAlone.has(i.id))
    .sort((a, b) => cupboard(a) - cupboard(b) || (a.days_left ?? 99) - (b.days_left ?? 99))
    .filter((i) => { const k = i.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, Math.max(0, n));
}

export function receiptAsks<T extends AskItem, D extends { id: string }>(items: T[], dates: D[], askedToday: Set<string>, random: T | null = null): { have: T[]; date: D[] } {
  const doubt = [...(random ? [random] : []), ...doubtful(items, askedToday).filter((i) => i.name.toLowerCase() !== random?.name.toLowerCase())];
  // Never two questions about one food: first whether it's still there.
  const two = doubt.slice(0, EACH_WHEN_BOTH);
  const others = dates.filter((d) => !two.some((i) => i.id === d.id));
  if (two.length && others.length) return { have: two, date: others.slice(0, 3 - two.length) };
  return two.length ? { have: doubt.slice(0, MAX_HAVE), date: [] } : { have: [], date: dates.slice(0, MAX_DATES) };
}
