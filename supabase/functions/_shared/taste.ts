// What Pronto learns from the stars and describers a person gives a meal they cooked
// (Martin, 24 Dec 2026). Pure functions, no imports: tested in tools/scoring/taste.test.ts.
// The stars say how much they liked it; the describers say why, and decide what is learned:
// "too difficult" makes Pronto suggest easier dishes, not less of that cuisine.
// Points are added to an idea's total in scoring.ts. They are capped so that food going off
// today still leads. Allergies, diet, refusals and the time limit never depend on this.

export const GOOD = ["tasty", "easy", "quick", "filling", "new"] as const;
export const BAD = ["taste", "difficult", "long", "heavy", "not_filling"] as const;
export type Tag = (typeof GOOD)[number] | (typeof BAD)[number];

export type Rated = {
  title: string; stars: number; tags: string[]; daysAgo: number;
  kind?: string; cuisine?: string; base?: string; protein?: string; rich?: boolean; fried?: boolean;
};
export type Idea = {
  title: string; base?: string; kind?: string; cuisine?: string; minutes: number;
  difficulty?: string; tags?: { veg: number; protein: string; carb: string; fried: boolean; rich: boolean };
};
export type Taste = {
  rated: Rated[]; // the latest rating of each dish
  cuisines: Map<string, number>; // about -2 (dislikes) to 2 (loves)
  easier: number; quicker: number; lighter: number; fuller: number; newer: number; // 0 to 1
};

// Only describers that go with the stars given are kept: good ones for 4 and 5, the others for 1 to 3.
export function cleanTags(stars: number, tags: unknown): Tag[] {
  const allowed: readonly string[] = stars >= 4 ? GOOD : BAD;
  return [...new Set((Array.isArray(tags) ? tags : []).map(String))].filter((t) => allowed.includes(t)) as Tag[];
}

const SMALL = new Set(["with", "and", "the", "style", "con", "alla", "in", "on", "of", "a", "al", "e", "di", "quick", "easy", "simple", "homemade"]);
const words = (t: string) => new Set(t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/)
  .filter((w) => w && !SMALL.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w)));

// The same dish under a slightly different name ("Thai fish curry", "Thai-style fish curry"),
// or built on the same cookbook recipe.
export function sameDish(a: { title: string; base?: string }, b: { title: string; base?: string }): boolean {
  if (a.base && b.base && a.base === b.base) return true;
  const x = words(a.title), y = words(b.title);
  if (!x.size || !y.size) return false;
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both) >= 0.75;
}

// How alike two dishes are, 0 to 1: the cuisine counts most, then the kind of dish, the main
// protein, and whether both are rich or fried. A neighbouring cuisine (Thai and Vietnamese)
// or kind (curry and stew) counts half.
const CUISINES = [
  ["thai", "vietnamese", "indonesian", "filipino"], ["chinese", "japanese", "korean"],
  ["middle_eastern", "turkish", "persian", "georgian", "north_african", "greek"], ["italian", "spanish", "portuguese", "greek", "french"],
  ["mexican", "argentinian", "brazilian", "peruvian", "caribbean"], ["british", "irish", "american"],
  ["german", "scandinavian", "central_european", "eastern_european"], ["west_african", "ethiopian"],
];
const KINDS = [
  ["pasta", "filled_pasta", "gnocchi", "noodles"], ["curry", "stew", "legumes", "soup"], ["rice", "risotto", "bowl"], ["eggs", "omelette"],
  ["sandwich", "toast", "flatbread", "wrap", "tacos", "quesadilla", "burger", "pizza"], ["tray_bake", "roast", "gratin", "pie", "tart"], ["salad", "bowl"],
];
const near = (a: string | undefined, b: string | undefined, groups: string[][]) =>
  !a || !b || a === "other" || b === "other" ? 0 : a === b ? 1 : groups.some((g) => g.includes(a) && g.includes(b)) ? 0.5 : 0;
export function alike(r: Rated, x: Idea): number {
  const protein = x.tags?.protein;
  return 0.4 * near(r.cuisine, x.cuisine, CUISINES) + 0.3 * near(r.kind, x.kind, KINDS)
    + (protein && protein !== "none" && r.protein === protein ? 0.2 : 0)
    + (x.tags && r.rich !== undefined && !!(r.rich || r.fried) === (x.tags.rich || x.tags.fried) ? 0.1 : 0);
}

// What they think of dishes like this one, about -2 to 2, from every meal rated that is at
// least a third alike. The closer the dish and the more ratings agree, the surer it is.
export function likes(t: Taste, x: Idea): number {
  let v = 0, n = 0;
  for (const r of t.rated) {
    if (sameDish(r, x)) continue;
    const a = alike(r, x);
    if (a < 0.3) continue;
    v += a * fade(r.daysAgo) * flavour(r); n += a * fade(r.daysAgo);
  }
  return v / (n + 1);
}

// Tastes change: a rating counts half after 60 days.
const fade = (days: number) => Math.pow(0.5, Math.max(0, days) / 60);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// What one rating says about the flavour of dishes like it, -2 to 2.
export function flavour(r: Rated): number {
  if (r.stars >= 4) return r.stars - 3;
  if (r.tags.includes("taste")) return r.stars === 3 ? -0.5 : r.stars - 3;
  if (r.tags.length) return 0; // the reason was something else: effort, time or how heavy it was
  return r.stars === 3 ? 0 : (r.stars - 3) / 2; // no reason given: half as sure
}

export function learn(all: Rated[]): Taste {
  const byAge = [...all].filter((r) => r.stars >= 1 && r.stars <= 5).sort((a, b) => a.daysAgo - b.daysAgo);
  const mean = (key: "cuisine") => {
    const sum = new Map<string, { v: number; n: number }>();
    for (const r of byAge) {
      const k = r[key];
      if (!k || k === "other") continue;
      const s = sum.get(k) ?? { v: 0, n: 0 };
      sum.set(k, { v: s.v + flavour(r) * fade(r.daysAgo), n: s.n + fade(r.daysAgo) });
    }
    // Held back until there is some evidence: one rating moves it a third of the way.
    return new Map([...sum].map(([k, s]) => [k, s.v / (s.n + 2)]));
  };
  // How often they said it lately, minus the times they said the opposite. Two clear votes = 1.
  const pull = (tag: string, against?: string) => clamp(byAge.reduce((t, r) =>
    t + fade(r.daysAgo) * ((r.tags.includes(tag) ? 1 : 0) - (against && r.tags.includes(against) ? 0.5 : 0)), 0) / 2, 0, 1);
  const rated: Rated[] = [];
  for (const r of byAge) if (!rated.some((x) => sameDish(x, r))) rated.push(r);
  return {
    rated, cuisines: mean("cuisine"),
    easier: pull("difficult", "easy"), quicker: pull("long"), lighter: pull("heavy"), fuller: pull("not_filling"), newer: pull("new"),
  };
}

export const ratingOf = (t: Taste, x: { title: string; base?: string }) => t.rated.find((r) => sameDish(r, x));
// 1 star: never suggested again. A hard rule, before scoring.
export const isOut = (t: Taste, x: { title: string; base?: string }) => ratingOf(t, x)?.stars === 1;
// 4 or 5 stars, and not eaten in the last week: may come back.
export const comesBack = (t: Taste, x: { title: string; base?: string }) => {
  const r = ratingOf(t, x);
  return !!r && r.stars >= 4 && r.daysAgo >= 7;
};

// Do their words ask for a certain kind of dish, or for what they already like? Then what they
// asked beats variety (Martin, 24 Dec: variety is the default, the person's input overrides it).
// Cuisines and foods are read elsewhere (cuisinesAsked, asksFor). "Something warm" isn't specific.
const DISH = /\b(pastas?|spaghetti|lasagn[ae]|noodles?|ramen|gnocchi|ravioli|tortellini|curry|curries|stews?|soups?|zupp[ae]|minestrone|risott[oi]|omelett?es?|frittat[ae]|sandwich(es)?|toasts?|wraps?|tacos?|quesadillas?|burgers?|pizzas?|salads?|insalat[ae]|stir[- ]?fr(y|ies)|bowls?|pies?|skewers|dumplings|meatballs|polpette|pancakes)\b/i;
const AGAIN = /\b(favou?rites?|preferit[oaie]|again|same as|the usual|di nuovo|come l'altra volta)\b/i;
export const asksForDish = (request: string) => {
  const t = request.replace(/^what i want:\s*/i, "");
  // "Not pasta", "no soup", "something other than pizza" ask for something different.
  const wanted = t.replace(/\b(no|not|without|senza|non|other than|instead of|anything but|tired of|sick of)\s+(\w+\s+){0,2}?[\w-]+/gi, " ");
  return DISH.test(wanted) || AGAIN.test(wanted);
};

// The points one idea gains or loses, on the same 0 to 100 scale as scoring.ts.
// eaten: what they ate in the last days. Liking a cuisine adds less each time they have had it
// this week, so ratings never turn every day into the same food (Martin, 24 Dec: keep variety).
export type Eaten = { kind?: string; cuisine?: string; daysAgo: number; eaten: boolean };
export function tastePoints(t: Taste, x: Idea, limit: number, eaten: Eaten[] = []): number {
  if (!t.rated.length) return 0;
  let p = 0;
  // The dish itself.
  const own = ratingOf(t, x);
  if (own) {
    if (own.stars >= 4) p += own.daysAgo >= 7 ? (own.stars === 5 ? 10 : 6) : 0; // loved, but not every other day
    else if (own.stars === 2) p -= 15;
  }
  // Dishes like it: at most 8 up or 6 down, so a taste steers and never decides alone.
  const like = clamp(4.5 * likes(t, x), -6, 8);
  const lately = eaten.filter((m) => m.eaten && m.daysAgo < 7 && (m.cuisine && m.cuisine === x.cuisine || m.kind && m.kind === x.kind)).length;
  p += like > 0 ? like / (1 + lately) : like;
  // Effort and time.
  if (x.difficulty === "hard") p -= 8 * t.easier;
  else if (x.difficulty === "medium") p -= 3 * t.easier;
  else if (x.difficulty === "easy") p += 2 * t.easier;
  const share = x.minutes / Math.max(1, limit);
  if (share > 0.6) p -= 6 * t.quicker * Math.min(1, (share - 0.6) / 0.4);
  // How heavy or filling.
  if (x.tags) {
    if (x.tags.rich || x.tags.fried) p -= 6 * t.lighter;
    if (x.tags.protein === "none" || x.tags.carb === "none") p -= 6 * t.fuller;
  }
  if (!own) p += 2 * t.newer;
  return Math.round(clamp(p, -20, 14) * 10) / 10;
}

// Short lines for the model that writes the ideas, so its ideas already lean the right way.
// Dish names and facts about dishes only; it is told never to mention them.
// varied: false when they asked for something specific.
export function tasteLines(t: Taste, varied = true): string {
  if (!t.rated.length) return "";
  const names = (rs: Rated[], n: number) => rs.slice(0, n).map((r) => r.title).join(", ");
  const top = (m: Map<string, number>, good: boolean) => [...m].filter(([, v]) => (good ? v >= 0.5 : v <= -0.5))
    .sort((a, b) => (good ? b[1] - a[1] : a[1] - b[1])).slice(0, 3).map(([k]) => k.replace(/_/g, " ")).join(", ");
  const no = names(t.rated.filter((r) => r.stars === 1), 12), less = names(t.rated.filter((r) => r.stars === 2), 6);
  const lines = [
    no && `Never suggest these dishes or close versions of them: ${no}.`,
    less && `They didn't enjoy these much, so avoid them unless little else fits: ${less}.`,
    top(t.cuisines, true) && `Cuisines they enjoyed: ${top(t.cuisines, true)}.`,
    top(t.cuisines, false) && `Cuisines they enjoyed less: ${top(t.cuisines, false)}.`,
    varied && top(t.cuisines, true) && "Still keep it varied: at most half of the meals from those cuisines, the others from different ones.",
    t.easier >= 0.4 && "Recent dishes were too difficult for them: keep most meals to a few simple steps.",
    t.quicker >= 0.4 && "Recent dishes took them too long: favour meals well under the time limit.",
    t.lighter >= 0.4 && "Recent dishes were too heavy for them: favour less rich, less fried meals.",
    t.fuller >= 0.4 && "Recent dishes didn't fill them up: favour meals with a protein and a carb.",
  ].filter(Boolean);
  return lines.length ? `From how they rated past meals (never mention this to them; the request comes first): ${lines.join(" ")}` : "";
}
