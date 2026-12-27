// "Probably gone" (Martin, 26 Dec): fresh food well past its date folds away by itself, so the
// list stays close to the real fridge without asking. Nothing is deleted: it waits under one line
// in Kitchen, and one tap brings it back. Pronto never cooks with food past its date either way.
// Days past the date, from the simulation of 25 Dec (how often it was really gone by then):
// leafy 71%, raw meat and fish 80%, others about 65 to 90%; eggs and ready meals last longer.
// To be fitted on real answers in the pilot. Pure: tested in tests/faded.test.ts.
const AFTER: Record<string, number> = { leafy: 2, raw_meat: 3, eggs: 14, chilled_ready: 10 };
const OTHERS = 5;
export const TRUSTED_DAYS = 7; // after "Still have it", or any other word about it, it stays this long

export function isFaded(i: { food_group: string; storage: string; days_left: number | null; checked_at?: string | Date | null }, now = Date.now()): boolean {
  if (i.storage === "freezer" || ["pantry", "drink"].includes(i.food_group) || i.days_left === null) return false;
  if (i.checked_at && now - new Date(i.checked_at).getTime() < TRUSTED_DAYS * 86400000) return false;
  return -i.days_left >= (AFTER[i.food_group] ?? OTHERS);
}
