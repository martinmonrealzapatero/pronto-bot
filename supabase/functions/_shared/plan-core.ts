// The use-up plan (Martin, 18 November): Pronto plans ahead so nothing in the
// fridge goes off, instead of only looking at tonight.
// Pure code, no imports, no AI: plan.ts loads the foods and the home-meal
// rate, this file does the planning, so it can be tested on its own.
//
// How it works:
// 1. "Main foods" are the ones a meal is built around and that don't keep:
//    fresh meat and fish, fresh pasta, ready meals and soups due within a week.
//    A pack is one meal; two when it holds 3 or more portions.
// 2. Home meals ahead: one a day for dinner (two with lunch), thinned by how
//    often the person really eats at home (learned from their logs).
// 3. Earliest date first: each main food takes the first free meal before its
//    date. If something can't fit, the plan says to freeze a food that freezes
//    well (meat, fish, fresh pasta, bread), the latest-dated first, until the
//    rest fits. Anything still left over is "at risk".
// 4. Tonight's ideas may use any main food whose swap into tonight keeps the
//    whole plan working (so whichever idea is picked, the week still works).
// 5. Sides (veg, leaves, opened sauces) due within 3 days go with the meals
//    before their dates, up to 3 a meal. Fruit and veg that keep (avocado,
//    peppers…) join as sides once they're due within 2 days (Martin, 22 Nov:
//    a ripe avocado belongs in tonight's plan).

export type PlanItem = {
  id: string; name: string; food_group: string; est_use_by: Date | string | null;
  portions: number | null; is_staple?: boolean;
};
export type Plan = {
  meals: { day: number; main: PlanItem[]; sides: PlanItem[] }[]; // day 0 = tonight
  tonight: PlanItem[];       // main foods any of tonight's ideas may be built around
  tonightSides: PlanItem[];  // sides that should go tonight or tomorrow
  freeze: PlanItem[];        // freeze today: no meal before their dates, and the date is close
  freezeLater: PlanItem[];   // no meal before their dates either, but there's time to decide
  atRisk: PlanItem[];        // won't fit and don't freeze well
};

const HORIZON = 7;
const SAUCE = /\b(pesto|passata|sauce|sugo|salsa|hummus|dip|dressing|panna|cream|mayo|ketchup|pur[eé]e)\b/i;
const FREEZABLE = new Set(["raw_meat", "fresh_pasta", "bread"]);

export function daysUntil(d: Date | string | null, today: string): number | null {
  if (!d) return null;
  const iso = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

export function isMain(i: PlanItem): boolean {
  if (i.is_staple) return false;
  if (i.food_group === "raw_meat" || i.food_group === "fresh_pasta") return true;
  return i.food_group === "chilled_ready" && !SAUCE.test(i.name);
}
export function isSide(i: PlanItem): boolean {
  if (i.is_staple) return false;
  return ["steam_veg", "leafy"].includes(i.food_group) || (i.food_group === "chilled_ready" && SAUCE.test(i.name));
}

// Meal days ahead, from tonight: perDay meals a day (1 dinner, 2 with lunch),
// keeping `rate` of them (0.5-1: how often they really eat at home).
export function mealDays(perDay: number, rate: number, horizon = HORIZON): number[] {
  const days: number[] = [];
  let n = 0;
  for (let d = 0; d <= horizon; d++) {
    // Tonight is dinner only; lunch counts from tomorrow.
    const here = d === 0 ? 1 : perDay;
    for (let k = 0; k < here; k++, n++) {
      if (Math.floor((n + 1) * rate) > Math.floor(n * rate) || n === 0) days.push(d);
    }
  }
  return days;
}

export function makePlan(items: PlanItem[], today: string, servings: number, days: number[]): Plan {
  type Unit = { item: PlanItem; due: number };
  const dueOf = (i: PlanItem) => daysUntil(i.est_use_by, today);
  const mains = items.filter((i) => isMain(i) && (dueOf(i) ?? 99) >= 0 && (dueOf(i) ?? 99) <= HORIZON);
  const units = (list: PlanItem[]): Unit[] =>
    list.flatMap((i) => {
      const meals = (i.portions ?? 0) >= 3 * Math.max(1, servings) ? 2 : 1;
      return Array.from({ length: meals }, () => ({ item: i, due: dueOf(i)! }));
    }).sort((a, b) => a.due - b.due || a.item.name.localeCompare(b.item.name));

  // Earliest date first into the first free meal day before the date.
  const place = (us: Unit[]) => {
    const taken: (Unit | null)[] = days.map(() => null);
    const over: Unit[] = [];
    for (const u of us) {
      const k = taken.findIndex((t, n) => !t && days[n] <= u.due);
      if (k < 0) over.push(u); else taken[k] = u;
    }
    return { taken, over };
  };

  const freeze: PlanItem[] = [];
  let left = mains;
  let r = place(units(left));
  while (r.over.length) {
    // Freeze the food that freezes well with the latest date among those
    // competing for the meals before the first overflow's date.
    const limit = r.over[0].due;
    const competing = [...r.taken.filter((t): t is Unit => !!t && t.due <= limit + 2), ...r.over]
      .map((u) => u.item).filter((i) => FREEZABLE.has(i.food_group) && !freeze.includes(i));
    if (!competing.length) break;
    // Meat and fish freeze best; then the latest date (it has longest to wait).
    const score = (i: PlanItem) => (i.food_group === "raw_meat" ? 100 : 0) + (dueOf(i) ?? 0);
    const pick = competing.reduce((a, b) => (score(b) > score(a) ? b : a));
    freeze.push(pick);
    left = left.filter((i) => i !== pick);
    r = place(units(left));
  }
  const atRisk = [...new Set(r.over.map((u) => u.item))];

  const meals: Plan["meals"] = [];
  r.taken.forEach((u, n) => {
    if (!u) return;
    const m = meals.find((x) => x.day === days[n]);
    if (m) { if (!m.main.includes(u.item)) m.main.push(u.item); } else meals.push({ day: days[n], main: [u.item], sides: [] });
  });

  // Tonight: what's planned, plus any main food that could swap in.
  const tonight: PlanItem[] = [];
  const t0 = r.taken.findIndex((u, n) => u && days[n] === 0);
  const t0Unit = t0 >= 0 ? r.taken[t0] : null;
  if (t0Unit) tonight.push(t0Unit.item);
  r.taken.forEach((u, n) => {
    if (!u || n === t0 || tonight.includes(u.item)) return;
    // Swapping is fine if tonight's food can wait until that day.
    if (!t0Unit || t0Unit.due >= days[n]) tonight.push(u.item);
  });
  // Without a plan for tonight (nothing due), any free day keeps the rest working.
  const sides = items.filter((i) => (isSide(i) && (dueOf(i) ?? 99) >= 0 && (dueOf(i) ?? 99) <= 3)
      || (!i.is_staple && i.food_group === "fruit_veg_hardy" && (dueOf(i) ?? 99) >= 0 && (dueOf(i) ?? 99) <= 2))
    .sort((a, b) => (dueOf(a) ?? 0) - (dueOf(b) ?? 0));
  for (const s of sides) {
    const m = meals.find((x) => x.day <= (dueOf(s) ?? 0) && x.sides.length < 3);
    if (m) m.sides.push(s);
  }
  meals.sort((a, b) => a.day - b.day);
  return {
    meals,
    tonight: tonight.slice(0, 4),
    tonightSides: sides.filter((s) => (dueOf(s) ?? 9) <= 1),
    freeze: freeze.filter((i) => (dueOf(i) ?? 9) <= 2),
    freezeLater: freeze.filter((i) => (dueOf(i) ?? 9) > 2),
    atRisk: atRisk.filter((i) => !freeze.includes(i)),
  };
}
