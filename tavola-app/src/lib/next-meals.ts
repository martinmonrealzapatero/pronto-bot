// Which meals Home offers, by the clock and the person's settings. Pure, so the server tests
// can check it too.
export type When = "lunch_today" | "tonight" | "lunch" | "tomorrow";

// Dinner only: until when Home still offers tonight, in minutes after midnight. 21:00 at first
// (25 Nov); 23:00 since 24 Dec, because people do eat late. To go back: 21 * 60.
export const TONIGHT_UNTIL = 23 * 60;

export const lateNight = (now = new Date()) => now.getHours() < 5;

// The next meals you cook, from your settings (Martin, 25 Nov): with lunch
// and dinner, before 16:30 that's lunch today, tonight and lunch tomorrow;
// from 16:30, tonight, lunch tomorrow and dinner tomorrow. Dinner only: tonight
// and tomorrow night (from TONIGHT_UNTIL, only tomorrow night). Lunch only (1 Jan 2027): today
// until 16:30, and tomorrow.
export function nextMeals(meals: string | undefined, now = new Date()): [When, string][] {
  const m = now.getHours() * 60 + now.getMinutes();
  if (meals === "lunch_only") {
    if (lateNight(now)) return [["lunch_today", "Lunch\ntomorrow"]];
    return m < 16 * 60 + 30 ? [["lunch_today", "Lunch\ntoday"], ["lunch", "Lunch\ntomorrow"]] : [["lunch", "Lunch\ntomorrow"]];
  }
  // After midnight (until 5:00) today's meals are, to the person, tomorrow's
  // (Martin, 17 Dec: "lunch today" at 00:18 felt wrong). Same meals, honest names.
  if (lateNight(now)) {
    return meals === "dinner_only" ? [["tonight", "Tomorrow\nnight"]] : [["lunch_today", "Lunch\ntomorrow"], ["tonight", "Dinner\ntomorrow"]];
  }
  if (meals === "dinner_only") return m >= TONIGHT_UNTIL ? [["tomorrow", "Tomorrow\nnight"]] : [["tonight", "Tonight"], ["tomorrow", "Tomorrow\nnight"]];
  if (m < 16 * 60 + 30) return [["lunch_today", "Lunch\ntoday"], ["tonight", "Tonight"], ["lunch", "Lunch\ntomorrow"]];
  return [["tonight", "Tonight"], ["lunch", "Lunch\ntomorrow"], ["tomorrow", "Dinner\ntomorrow"]];
}
