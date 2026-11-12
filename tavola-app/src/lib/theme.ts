// Tavola's look: cold like an open fridge, with colour only where it means
// something (how soon a food must be used).
export const color = {
  frost: "#F3F6F5", // background
  shelf: "#FFFFFF", // raised surfaces
  basil: "#1C2B27", // text
  stem: "#5B6B66", // secondary text
  line: "#DCE3E1", // dividers
  passata: "#C2341F", // use today (4.9:1 on frost)
  amber: "#8F5B00", // use soon (5.6:1 on frost)
  herb: "#2F7D5B", // fine (4.6:1 on frost)
  ice: "#2C6488", // frozen (5.9:1 on frost)
};

export const font = {
  display: "BricolageGrotesque_700Bold",
  displayMedium: "BricolageGrotesque_500Medium",
  body: "AtkinsonHyperlegible_400Regular",
  bodyBold: "AtkinsonHyperlegible_700Bold",
};

// Type scale (about 1.25 steps), body at 17 for comfortable reading on a phone.
export const size = { xs: 13, s: 15, m: 17, l: 21, xl: 28, xxl: 40 };

export const space = (n: number) => n * 4;

// How soon a food must be used, in words and colour. The days come from
// Pronto (the person's own time zone), never from this device's clock.
// A date that has passed is said as that, never as "today".
export function urgency(days: number | null): { label: string; tone: string } {
  if (days === null || days === undefined) return { label: "", tone: color.stem };
  if (days < 0) return { label: "past its date", tone: color.passata };
  if (days === 0) return { label: "today", tone: color.passata };
  if (days === 1) return { label: "by tomorrow", tone: color.passata };
  if (days <= 3) return { label: `in ${days} days`, tone: color.amber };
  return { label: `in ${days} days`, tone: color.herb };
}
