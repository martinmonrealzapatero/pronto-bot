// How Pronto orders meal ideas (design: docs/plans/meal-scoring-design.md, Martin 2 Dec 2026).
// Hard rules (safety, allergies, whitelist, refusals, the request, the time limit) decide which
// ideas are allowed at all; they live elsewhere and run first. This file only scores and picks
// among allowed ideas: total = sum over factors of weight × need/10 × fit/10.
// Pure functions, no imports: tested with Node (tools/scoring/scoring.test.ts).
// New factors: add a weight, a need and a fit; nothing else changes.

export type Protein = "plant" | "fish" | "poultry" | "egg" | "dairy" | "red" | "processed" | "none";
export type Carb = "whole" | "refined" | "potato" | "none";
export type Tags = { veg: 0 | 1 | 2; protein: Protein; carb: Carb; fried: boolean; rich: boolean };
export type Factor = "use" | "health" | "variety" | "cuisine" | "discovery" | "favourite" | "effort";
export type Scoring = {
  weights: Record<Factor, number>;
  urgency: number[]; // urgency by days left: index 0 = expires today
  healthTarget: number; // share of the week's meals that are balanced
  balancedAt: number; // balance score that counts as balanced
  candidates: number; // ideas asked of the model (4 = no extra cost; 8 = option B, needs Martin's yes)
  healthFloor: number; // need for balance (0-10) in a week that already meets the target
  balancedMin: number; // of the ideas shown, how many are balanced dishes, where any fit
  cookbook: number; // points for an idea built on a tested cookbook recipe (Martin, 21 Dec: cookbook first)
  photo: number; // points for an idea with a photo of that very dish (Martin, 27 Dec: the picture must be the dish)
};

// Weights: first set 2 Dec, reviewed 24 Dec when the onboarding answers joined (cuisines they love is
// new). Tested in tools/scoring/robust.ts. settings.scoring can override any field.
export const DEFAULT_SCORING: Scoring = {
  weights: { use: 31, health: 25, variety: 12, cuisine: 12, discovery: 5, favourite: 8, effort: 7 },
  urgency: [10, 8, 6, 4, 2, 2],
  healthTarget: 0.7, // Martin, 2 Dec: 70% of the week's meals balanced
  balancedAt: 7,
  candidates: 6, // option B with 6 ideas: Martin approved, 2 Dec (about +$0.003 a request)
  healthFloor: 6, // was 2: health almost never changed the dishes in a normal week (tested 24 Dec)
  balancedMin: 1,
  cookbook: 10, // a tested recipe with its own photo wins over a similar own idea (Martin, 24 Dec; was 15)
  photo: 25, // enough to beat most differences between ideas; the time limit and "expires today" still come first
};

export function scoringFrom(stored: unknown): Scoring {
  const s = (stored && typeof stored === "object" ? stored : {}) as Partial<Scoring>;
  const w = { ...DEFAULT_SCORING.weights, ...(s.weights ?? {}) };
  return { ...DEFAULT_SCORING, ...s, weights: w };
}

// What they answered at the start (onboarding), as far as it changes the dishes.
export type Answers = { cuisines?: string[]; feel?: number; goals?: string[] };
// The cuisine tiles of onboarding, as the cuisines recipes and ideas are tagged with.
export const CUISINE_GROUPS: Record<string, string[]> = {
  italian: ["italian"],
  asian: ["thai", "vietnamese", "chinese", "japanese", "korean", "indonesian", "filipino", "indian", "malaysian", "asian"],
  mediterranean: ["french", "spanish", "greek", "turkish", "portuguese", "mediterranean"],
  northern_us: ["british", "irish", "american", "german", "scandinavian", "central_european", "eastern_european", "austrian"],
  latin_american: ["mexican", "peruvian", "brazilian", "argentinian", "caribbean", "latin_american"],
  middle_east_africa: ["middle_eastern", "lebanese", "persian", "north_african", "moroccan", "ethiopian", "west_african", "georgian"],
};
export const lovedCuisines = (groups: string[] = []) => groups.flatMap((g) => CUISINE_GROUPS[g] ?? []);

// "What would make Tavola worth it" (up to two). Healthier works through a promise about the 3 dishes
// shown, because a bigger weight alone hardly changes them (tested 24 Dec).
export function withGoals(s: Scoring, goals: string[] = []): Scoring {
  const w = { ...s.weights };
  let { healthTarget, balancedMin } = s;
  if (goals.includes("healthier")) { healthTarget = Math.max(healthTarget, 0.85); balancedMin = Math.max(balancedMin, 2); }
  if (goals.includes("less_waste") || goals.includes("saving")) w.use *= 1.15;
  if (goals.includes("less_thinking")) w.effort *= 1.5;
  return { ...s, weights: w, healthTarget, balancedMin };
}

// Balance score 0-10 (CREA 2018 guidelines; Harvard Healthy Eating Plate). Never negative.
export function balanceScore(t: Tags): number {
  const veg = [0, 2, 4][t.veg] ?? 0;
  const protein = { plant: 2, fish: 2, poultry: 2, egg: 2, dairy: 1, red: 1, processed: 0, none: 0 }[t.protein] ?? 0;
  const carb = t.carb === "whole" ? 2 : 1;
  return veg + protein + carb + (t.fried ? 0 : 1) + (t.rich ? 0 : 1);
}

export function urgencyFor(daysLeft: number | null, s: Scoring = DEFAULT_SCORING): number {
  if (daysLeft === null || daysLeft < 0) return 0;
  return s.urgency[daysLeft] ?? 0;
}

// Quick is relative to their usual time (Martin, 2 Dec): half of it, rounded to 5 minutes,
// between 10 and 20, never above the usual time. 15 → 10, 30 → 15, 45 → 20, 60 → 20.
export function quickMinutes(usual: number): number {
  const half = Math.round(usual / 2 / 5) * 5;
  return Math.min(usual, Math.max(10, Math.min(20, half)));
}

// Quick with too few dishes inside the limit (Martin, 31 Dec): the fastest ready ones, never slower than
// their usual time. Shortest first; `best` picks among dishes that take equally long.
export function fastest<T extends { minutes: number }>(cands: T[], n: number, usual: number, best: (same: T[], k: number) => T[]): T[] {
  const out: T[] = [];
  for (const m of [...new Set(cands.map((c) => c.minutes))].sort((a, b) => a - b)) {
    if (m > usual || out.length >= n) break;
    out.push(...best(cands.filter((c) => c.minutes === m), n - out.length).slice(0, n - out.length));
  }
  return out;
}
// A dish never says it takes less time than its longest step ("rice about 12 minutes" in a dish of 10): then that
// step decides, rounded up to 5 minutes for the work around it.
export function realMinutes(stated: number, steps: string[]): number {
  const times = steps.flatMap((t) => [...t.matchAll(/(\d+)(?:\s*(?:-|–|to)\s*(\d+))? minutes?/g)].map((m) => Number(m[2] ?? m[1])));
  const longest = Math.max(0, ...times);
  return longest >= stated ? Math.ceil((longest + 1) / 5) * 5 : stated;
}

// The time limit, a hard rule: typed time, else Quick, else their usual time (default 30).
export function timeLimit(o: { typed?: number; quick?: boolean; usual?: number | null }): number {
  const usual = o.usual ?? 30;
  if (o.typed) return o.typed;
  if (o.quick) return quickMinutes(usual);
  return usual;
}

export type PastMeal = { kind?: string; cuisine?: string; main?: string; balanced?: boolean; protein?: string; daysAgo: number; eaten: boolean };
export type Context = {
  urgentDays: (number | null)[]; // days left of every food on the list (null = no date)
  week: PastMeal[]; // last 14 days: eaten (cooked or picked) and shown ideas
  mood: "anything" | "quick" | "light" | "custom";
  typedRequest: boolean;
  weekend: boolean;
  lazy: boolean;
  favourites: string[]; // lower-case titles
  cooked: string[]; // lower-case titles cooked in the past, not refused
  limit: number; // minutes
  loved?: string[]; // cuisines they love (onboarding)
  ratings?: number; // meals rated so far: real ratings slowly replace the onboarding answer
  feel?: number; // about cooking: 0 keep it simple, 1 comfortable, 2 love it
  taste?: (x: Candidate) => number; // points from how they rated past meals (taste.ts)
  specific?: boolean; // they asked for a cuisine, a kind of dish, a food or their favourites: that beats variety
  familiar?: (x: Candidate) => boolean; // it is pushed up because they liked dishes like it (taste.ts)
};
export type Candidate = {
  title: string; minutes: number; kind: string; cuisine: string; main: string; tags: Tags;
  foodsDays: (number | null)[]; // days left of the foods it uses
  hard?: boolean; // a "hard" dish
  difficulty?: string; // easy, medium or hard, when it is built on a cookbook recipe
  base?: string; // the cookbook recipe it is built on, if any
  pictured?: boolean; // a photo of that very dish exists (dish-photo.ts)
};

export function needs(c: Context, s: Scoring = DEFAULT_SCORING): Record<Factor, number> {
  const use = Math.max(0, ...c.urgentDays.map((d) => urgencyFor(d, s)));
  const eaten = c.week.filter((m) => m.eaten && m.daysAgo < 7 && m.balanced !== undefined);
  const share = eaten.length ? eaten.filter((m) => m.balanced).length / eaten.length : s.healthTarget;
  const gap = Math.max(0, s.healthTarget - share);
  let health = s.healthFloor + (10 - s.healthFloor) * Math.min(1, gap / 0.4);
  if (c.typedRequest || c.mood === "quick" || c.mood === "light") health /= 2;
  const week7 = c.week.filter((m) => m.daysAgo < 7);
  const counts = (key: "kind" | "main") => {
    const n = new Map<string, number>();
    week7.forEach((m) => m[key] && n.set(m[key]!, (n.get(m[key]!) ?? 0) + 1));
    return Math.max(0, ...n.values());
  };
  const variety = Math.max(counts("kind"), counts("main")) >= 3 ? 8 : 6;
  const discovery = c.mood === "anything" ? 6 : c.typedRequest ? 2 : 4;
  const favourite = 4;
  // Keep it simple: easy dishes count more. Love it: less.
  const effort = c.lazy ? 8 : Math.max(1, (c.weekend ? 3 : 5) + (c.feel === 0 ? 3 : c.feel === 2 ? -2 : 0));
  const cuisine = c.loved?.length && !c.specific ? 100 / (10 + (c.ratings ?? 0)) : 0;
  return { use, health: round1(health), variety, cuisine: round1(cuisine), discovery, favourite, effort };
}

export function fits(x: Candidate, c: Context, s: Scoring = DEFAULT_SCORING): Record<Factor, number> {
  const u = x.foodsDays.map((d) => urgencyFor(d, s)).sort((a, b) => b - a);
  const use = Math.min(10, (u[0] ?? 0) + 0.5 * u.slice(1).reduce((a, b) => a + b, 0));
  const health = Math.max(0, Math.min(10, balanceScore(x.tags) - weekProtein(x, c)));
  const week7 = c.week.filter((m) => m.daysAgo < 7);
  let variety = 10;
  if (week7.some((m) => m.kind && m.kind === x.kind)) variety -= 4;
  if (week7.filter((m) => m.cuisine && m.cuisine === x.cuisine).length >= 2) variety -= 3;
  if (c.week.some((m) => m.eaten && m.daysAgo < 2 && m.main && m.main === x.main)) variety -= 3;
  // A cuisine they love, a little less each time they had it this week, so it never fills every day.
  const had = c.week.filter((m) => m.eaten && m.daysAgo < 7 && m.cuisine === x.cuisine).length;
  const cuisine = c.loved?.includes(x.cuisine) ? round1(10 / (1 + 0.5 * had)) : 0;
  const seen = (days: number) => c.week.some((m) => m.daysAgo < days && m.cuisine === x.cuisine);
  let discovery = !seen(14) ? 10 : !seen(7) ? 5 : 0;
  const t = x.title.toLowerCase();
  if (discovery < 10 && !c.cooked.includes(t)) discovery = Math.min(10, discovery + 3);
  const favourite = c.favourites.includes(t) ? 10 : c.cooked.includes(t) ? 5 : 0;
  const share = x.minutes / Math.max(1, c.limit);
  let effort = share <= 0.6 ? 10 : 10 - 4 * Math.min(1, (share - 0.6) / 0.4);
  if (x.hard || x.difficulty === "hard") effort -= 3;
  if (c.feel === 0 && x.difficulty === "medium") effort -= 3;
  return { use, health, variety: Math.max(0, variety), cuisine, discovery, favourite, effort: round1(Math.max(0, effort)) };
}

// The week as a whole. Italian guidelines (CREA 2018, weekly table for 2,000 kcal) put red meat at
// about once a week, processed meat at most once, fish twice, pulses (tofu too) three times. So red
// or processed meat again this week loses points, and the first fish or pulses of the week gain
// one. Never shown to people.
export function weekProtein(x: Candidate, c: Context): number {
  const eaten = c.week.filter((m) => m.eaten && m.daysAgo < 7 && m.protein);
  const n = eaten.filter((m) => m.protein === x.tags.protein).length;
  if (x.tags.protein === "red") return n >= 2 ? 3 : n === 1 ? 1 : 0;
  if (x.tags.protein === "processed") return n >= 1 ? 3 : 0;
  return (x.tags.protein === "fish" || x.tags.protein === "plant") && eaten.length > 0 && n === 0 ? -1 : 0;
}

export function total(n: Record<Factor, number>, f: Record<Factor, number>, s: Scoring = DEFAULT_SCORING): number {
  let t = 0;
  for (const k of Object.keys(s.weights) as Factor[]) t += s.weights[k] * (n[k] ?? 0) / 10 * (f[k] ?? 0) / 10;
  return round1(t);
}

// Picks the ideas to show: within the time limit (hard rule), best total first, no two of the
// same kind, and when a food expires today at least 2 of the shown ideas use it where any can.
export function choose<T extends Candidate>(cands: T[], c: Context, show = 3, s: Scoring = DEFAULT_SCORING):
  { picked: (T & { score: number; usesToday: boolean })[]; dropped: { title: string; why: string }[] } {
  const n = needs(c, s);
  const dropped: { title: string; why: string }[] = [];
  const allowed = cands.filter((x) => {
    if (x.minutes > c.limit) { dropped.push({ title: x.title, why: `over the ${c.limit} min limit` }); return false; }
    return true;
  });
  const scored = allowed.map((x) => ({ ...x, score: total(n, fits(x, c, s), s) + (x.base ? s.cookbook ?? 0 : 0) + (x.pictured ? s.photo ?? 0 : 0) + (c.taste?.(x) ?? 0), usesToday: x.foodsDays.some((d) => d === 0) }))
    .sort((a, b) => b.score - a.score);
  const todayInKitchen = c.urgentDays.some((d) => d === 0);
  const picked: typeof scored = [];
  const kinds = new Set<string>();
  const take = (x: (typeof scored)[number]) => { picked.push(x); kinds.add(x.kind); };
  if (todayInKitchen) {
    for (const x of scored) {
      if (picked.length >= Math.min(2, show)) break;
      if (x.usesToday && !kinds.has(x.kind)) take(x);
    }
  }
  for (const x of scored) {
    if (picked.length >= show) break;
    if (!picked.includes(x) && !kinds.has(x.kind)) take(x);
  }
  // If distinct kinds ran out, fill with the best remaining.
  for (const x of scored) {
    if (picked.length >= show) break;
    if (!picked.includes(x)) take(x);
  }
  // Variety (Martin, 24 Dec): what they like never fills the whole screen. When every idea shown
  // is there because of their taste, or all share a cuisine, one makes room for the best idea
  // that is different. Variety is
  // the default: when they ask for something specific, that wins. Never at the cost of the
  // 2 ideas that use a food expiring today.
  if (c.familiar && !c.specific && picked.length >= 3) {
    const same = picked.every((x) => x.cuisine && x.cuisine === picked[0].cuisine);
    if (same || picked.every((x) => c.familiar!(x))) {
      const needToday = todayInKitchen ? 2 : 0;
      const out = [...picked].sort((a, b) => a.score - b.score)
        .find((x) => !x.usesToday || picked.filter((y) => y.usesToday).length > needToday);
      const fresh = (x: (typeof scored)[number]) => !picked.includes(x) && (same ? x.cuisine !== picked[0].cuisine : !c.familiar!(x));
      const other = out && (scored.find((x) => fresh(x) && !picked.some((y) => y !== out && y.kind === x.kind)) ?? scored.find(fresh));
      if (out && other) picked[picked.indexOf(out)] = other;
    }
  }
  // Balance (Martin, 24 Dec): at least one of the ideas shown is a balanced dish, two for people who
  // want to eat healthier, where any candidate is. The swap keeps the 2 ideas that use a food
  // expiring today. A typed request already limits the candidates; there only "healthier" swaps.
  if (!c.typedRequest || s.balancedMin > DEFAULT_SCORING.balancedMin) {
    const good = (x: (typeof scored)[number]) => balanceScore(x.tags) >= s.balancedAt;
    for (let k = 0; k < s.balancedMin && picked.filter(good).length < Math.min(s.balancedMin, picked.length); k++) {
      const today = picked.filter((x) => x.usesToday).length;
      const need = todayInKitchen ? Math.min(2, today) : 0;
      let swap: [number, (typeof scored)[number]] | null = null;
      for (const y of scored) {
        if (picked.includes(y) || !good(y)) continue;
        const out = picked.map((x, i) => ({ x, i })).filter(({ x }) => !good(x) && today - Number(x.usesToday) + Number(y.usesToday) >= need
          && !picked.some((z) => z !== x && z.kind === y.kind)).sort((a, b) => a.x.score - b.x.score)[0];
        if (out) { swap = [out.i, y]; break; }
      }
      if (!swap) break;
      picked[swap[0]] = swap[1];
    }
  }
  picked.sort((a, b) => Number(b.usesToday) - Number(a.usesToday) || b.score - a.score);
  return { picked, dropped };
}

function round1(x: number) { return Math.round(x * 10) / 10; }
