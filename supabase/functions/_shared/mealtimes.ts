// When people eat (Martin, 1 Jan 2027): asked once, while their second receipt is read, so the
// meal notification comes in time to cook. Weekdays and weekends apart. Friday's lunch is a
// weekday lunch; Friday's dinner belongs to the weekend and Sunday's to the week (school or work
// the next day). The screen only says "Weekdays" and "Weekends".
// Pure: tested in tests/mealtimes.test.ts.
export type Meal = "lunch" | "dinner";
export type Part = "weekdays" | "weekends";
export type Times = Partial<Record<Meal, Partial<Record<Part, string>>>>; // "20:30" or "varies"
export type Rows = Record<Meal, Part[]>;
type Saved = { lunches?: unknown; evenings?: unknown } | null | undefined;

export const MEALS: Meal[] = ["lunch", "dinner"];
export const PARTS: Part[] = ["weekdays", "weekends"];
const RANGE: Record<Meal, [number, number]> = { lunch: [11 * 60, 16 * 60], dinner: [18 * 60, 23 * 60] };
// Without a time: as before, lunch ideas from 11:30 and dinner ideas from 18:30.
export const USUAL: Record<Meal, number> = { lunch: 11 * 60 + 30, dinner: 18 * 60 + 30 };
// Time to see it and choose, before the cooking starts.
export const AHEAD = 30;
// Notifications go out from 10:00 to 21:30 and the job runs every 15 minutes.
const EARLIEST = 10 * 60, LATEST = 21 * 60;

// Which meals Pronto helps with, from the days they eat at home.
export function slotsFor(lunches: number[], evenings: number[]): "lunch_only" | "lunch_and_dinner" | "dinner_only" {
  return !lunches.length ? "dinner_only" : evenings.length ? "lunch_and_dinner" : "lunch_only";
}
export const eats = (slots: string | null | undefined, meal: Meal) => (meal === "lunch" ? slots === "lunch_only" || slots === "lunch_and_dinner" : !!slots && slots !== "lunch_only");

// Monday = 0. The days they have this meal at home; every day when they never said which.
export function daysOf(meal: Meal, slots: string | null | undefined, a: Saved): number[] {
  if (!eats(slots, meal)) return [];
  const said = meal === "lunch" ? a?.lunches : a?.evenings;
  return Array.isArray(said) && said.length ? said.map(Number) : [0, 1, 2, 3, 4, 5, 6];
}
export const partOf = (meal: Meal, day: number): Part => ((meal === "lunch" ? day >= 5 : day === 4 || day === 5) ? "weekends" : "weekdays");
// What the question asks: only the meals, and the part of the week, they have at home.
export function rowsOf(slots: string | null | undefined, a: Saved): Rows {
  const parts = (meal: Meal) => PARTS.filter((p) => daysOf(meal, slots, a).some((d) => partOf(meal, d) === p));
  return { lunch: parts("lunch"), dinner: parts("dinner") };
}

const minutes = (v: unknown) => { const m = /^(\d{2}):(\d{2})$/.exec(String(v)); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
// Only half hours inside the meal's range, or "varies"; anything else is dropped.
export function cleanTimes(v: unknown): Times {
  const out: Times = {};
  for (const meal of MEALS) for (const part of PARTS) {
    const t = (v as any)?.[meal]?.[part];
    const m = minutes(t), [lo, hi] = RANGE[meal];
    if (t === "varies" || (m >= lo && m <= hi && m % 30 === 0)) (out[meal] ??= {})[part] = t;
  }
  return out;
}
export const mergeTimes = (old: unknown, now: Times): Times => {
  const was = cleanTimes(old);
  return Object.fromEntries(MEALS.filter((m) => was[m] || now[m]).map((m) => [m, { ...was[m], ...now[m] }]));
};

// From when today's idea for this meal may go out, in minutes after midnight (it has one hour), or
// null on a day they don't have it at home.
export function sendFrom(meal: Meal, day: number, slots: string | null | undefined, a: (Saved & { times?: unknown }) | null | undefined, cook: number | null | undefined): number | null {
  if (!daysOf(meal, slots, a).includes(day)) return null;
  const t = minutes(cleanTimes(a?.times)[meal]?.[partOf(meal, day)]);
  return Number.isNaN(t) ? USUAL[meal] : Math.min(LATEST, Math.max(EARLIEST, t - (cook ?? 30) - AHEAD));
}
export const weekday = (isoDay: string) => (new Date(`${isoDay}T12:00:00Z`).getUTCDay() + 6) % 7;
