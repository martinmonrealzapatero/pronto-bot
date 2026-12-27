// How long a food has left, in one short headline (Martin, 26 Dec): days up to
// 13, then weeks, then months from about two months. The exact date is always
// shown next to it, so rounding never hides anything.
const n = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;
const span = (d: number) => (d < 14 ? n(d, "day") : d < 61 ? n(Math.floor(d / 7), "week") : n(Math.round(d / 30.4), "month"));

export const timeLeft = (days: number) => (days <= 0 ? "Use today" : days >= 61 ? (days >= 720 ? "2 years" : span(days)) : `${span(days)} left`);
export const timePast = (days: number) => `${span(Math.max(1, days))} past`;

// Whole days from today (on this phone) to a date, YYYY-MM-DD. Negative: it has passed.
export function daysTo(iso: string, now = new Date()): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
}
