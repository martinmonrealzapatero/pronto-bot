// The words of the weekly email (weekly-email.ts sends it). No imports, so the
// text can be checked on its own. Plain text, written by Pronto's code only.

export const APP_URL = "https://martinmonrealzapatero.github.io/tavola/";
export const EMAIL_SUBJECT = "Pronto: foods to use up this week";
const MAX_LINES = 12;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type UseUp = { name: string; days_left: number; from_label?: boolean };

// "today", "tomorrow", or the weekday, counted from the person's own today.
export function dayWord(daysLeft: number, todayWeekday: number): string {
  if (daysLeft <= 0) return "today";
  if (daysLeft === 1) return "tomorrow";
  return DAYS[(todayWeekday + daysLeft) % 7];
}

// todayWeekday: 0 = Sunday (the email goes out on Sunday, but any day works).
export function emailText(items: UseUp[], todayWeekday: number): string {
  const sorted = [...items].sort((a, b) => a.days_left - b.days_left || a.name.localeCompare(b.name));
  const shown = sorted.slice(0, MAX_LINES).map((i) => `• ${i.name}: ${dayWord(i.days_left, todayWeekday)}`);
  const more = sorted.length - shown.length;
  return [
    "Hi!",
    "",
    sorted.length === 1 ? "This food on your list reaches its date this week:" : "These foods on your list reach their date this week:",
    "",
    ...shown,
    ...(more > 0 ? [`• and ${more} more in the app`] : []),
    "",
    "Dates are Pronto's estimates unless you set them. The date on the pack comes first.",
    "",
    `Open Pronto for ideas that use them up: ${APP_URL}`,
    "",
    "Pronto sends this when it can't reach you with notifications, or when you asked for it every week. To stop it, open My profile, then Notifications, then Weekly email, and tap Turn off.",
    "",
    "Pronto (Project Tavola)",
  ].join("\n");
}
