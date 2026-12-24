// The lunch and dinner notification (Martin, 24 Dec 2026: as engaging as possible, a wide
// variety of styles, short). Written by code from the dish picked in the cookbook, no AI.
// Always true: "you have everything" only when nothing is missing, "if you still have" when
// Pronto isn't sure. Never the diet, allergies or health. A style never comes back within
// the last 6. Title up to 40 characters, text up to 90. Pure: tools/scoring/meal-push.test.ts.
export type PushDish = {
  title: string; minutes: number; moods: string[]; kind: string;
  foods: string[]; // the foods of theirs it uses, soonest to go off first, lower case
  everything: boolean; // nothing at all is missing
  stars?: number; // how they rated it, if they did
  unsure?: string; // a food Pronto isn't sure is still there
};
export type MealPushIn = { slot: "lunch" | "dinner"; dish: PushDish | null; today: string[]; recent: string[]; seed: string };
export type Styled = { style: string; title: string; body: string };

type V = { d: string; m: number; f: string; f2: string; t: string; dinner: boolean; has: string; is: string; them: string };
type Style = { key: string; group: "today" | "loved" | "mood" | "any"; when?: (i: MealPushIn, x: PushDish) => boolean; make: (v: V, x: PushDish) => [string, string] };
const mood = (...m: string[]) => (_: MealPushIn, x: PushDish) => x.moods.some((k) => m.includes(k));
const dinner = (i: MealPushIn) => i.slot === "dinner";

const STYLES: Style[] = [
  // Something needs using today: t = that food.
  { key: "plans", group: "today", make: (v) => [`Your ${v.t} ${v.has} plans today 😏`, `${v.d}. Ready in ${v.m} min.`] },
  { key: "lastcall", group: "today", make: (v) => [`Last call for the ${v.t} ⏰`, `${v.d}, ${v.m} min.`] },
  { key: "rescue", group: "today", make: (v) => [`Save the ${v.t} 🦸`, `${v.d} does it in ${v.m} min.`] },
  { key: "nowornever", group: "today", make: (v) => [`${cap(v.t)}: now or never`, `${v.d}. Best used today.`] },
  { key: "destiny", group: "today", make: (v) => [`The ${v.t} found ${v.them} calling`, `${v.d}, ready in ${v.m} min.`] },
  // A dish they gave 4 or 5 stars.
  { key: "again", group: "loved", make: (v, x) => ["Remember this one? 💚", `${v.d}. You gave it ${x.stars} stars.`] },
  { key: "encore", group: "loved", make: (v) => ["Encore! 👏", `${v.d} is back by popular demand.`] },
  { key: "greatest", group: "loved", make: (v) => ["From your greatest hits 🎶", `${v.d}, ${v.m} min.`] },
  // What kind of dish it is.
  { key: "cosy", group: "mood", when: (i, x) => dinner(i) && mood("cosy", "comfort")(i, x), make: (v) => ["It's a cosy kind of night 🕯️", `${v.d}, ${v.m} min.`] },
  { key: "hug", group: "mood", when: (i, x) => ["soup", "stew", "curry", "risotto", "legumes", "porridge", "bowl"].includes(x.kind) && mood("cosy", "comfort", "hearty", "warm")(i, x), make: (v) => ["A hug in a bowl? 🤗", `${v.d}, ready in ${v.m} min.`] },
  { key: "fresh", group: "mood", when: mood("fresh", "light", "zesty"), make: (v) => ["Something fresh? 🌿", `${v.d}, ${v.m} min.`] },
  { key: "heat", group: "mood", when: mood("spicy"), make: (v) => ["Feeling a little heat? 🌶️", `${v.d}, ${v.m} min.`] },
  { key: "crunch", group: "mood", when: mood("crunchy"), make: (v) => ["Hear that crunch? 😋", `${v.d}, ${v.m} min.`] },
  { key: "creamy", group: "mood", when: mood("creamy"), make: (v) => ["Creamy. That's the message. 🤤", `${v.d}, ${v.m} min.`] },
  { key: "flash", group: "mood", when: (_, x) => x.minutes <= 15, make: (v) => [`${v.m} minutes. That's it. ⏱️`, `${v.d}, start to finish.`] },
  { key: "delivery", group: "mood", when: (_, x) => x.minutes <= 20, make: (v) => ["Quicker than ordering in 🛵", `${v.d}, ${v.m} min.`] },
  { key: "noshop", group: "mood", when: (_, x) => x.everything, make: (v) => ["No shopping needed 🛒", `You have it all for ${lc(v.d)}.`] },
  { key: "gotitall", group: "mood", when: (_, x) => x.everything, make: (v) => [`${v.d}${v.dinner ? " tonight" : " today"}?`, `You already have everything. ${v.m} min.`] },
  // Any dish.
  { key: "ask", group: "any", make: (v) => [`${v.d}${v.dinner ? " tonight" : " for lunch"}?`, `${v.m} min, with your ${v.f}${v.f2 ? ` and ${v.f2}` : ""}.`] },
  { key: "decided", group: "any", make: (v) => [`${v.dinner ? "Dinner" : "Lunch"}: decided 😌`, `${v.d}, ${v.m} min.`] },
  { key: "special", group: "any", make: (v) => ["Today's special 🍽️", `${v.d}. Chef: you.`] },
  { key: "vote", group: "any", make: (v) => ["Pronto has cast its vote 🗳️", `${v.d}. You get the final say.`] },
  { key: "fridge", group: "any", make: (v) => ["Your fridge had an idea 💡", `${v.d}, with your ${v.f}.`] },
  { key: "picture", group: "any", make: (v) => ["Picture this 🤤", `${v.d}, ${v.m} minutes from now.`] },
  { key: "nothink", group: "any", make: (v) => ["Don't think. Just cook. 🧑‍🍳", `${v.d}, ${v.m} min.`] },
  { key: "secret", group: "any", make: (v) => ["Psst… hungry? 👀", `${v.d}. ${v.m} min and it's yours.`] },
  { key: "match", group: "any", when: (_, x) => x.foods.length >= 2, make: (v) => ["It's a match 💘", `Your ${v.f} + ${v.f2} = ${lc(v.d)}.`] },
  { key: "upgrade", group: "any", make: (v) => [`Your ${v.f}, upgraded ✨`, `${v.d}, ${v.m} min.`] },
  { key: "whatif", group: "any", make: (v) => ["What if…", `…${v.dinner ? "tonight" : "lunch"} was ${lc(v.d)}? ${v.m} min.`] },
];
// Pronto isn't sure a food it needs is still there.
const UNSURE: Style[] = [
  { key: "ifstill", group: "any", make: (v, x) => [`${v.d}?`, `If you still have the ${x.unsure}. ${v.m} min.`] },
  { key: "ifstill2", group: "any", make: (v, x) => [`Still got the ${x.unsure}? 👀`, `Then it's ${lc(v.d)}. ${v.m} min.`] },
  { key: "ifstill3", group: "any", make: (v, x) => ["One small question 🙋", `Still have the ${x.unsure}? Then: ${lc(v.d)}.`] },
];
// No cookbook dish fits: the food that needs using, or a plain question.
const NUDGE_FOOD: Style[] = [
  { key: "hoping", group: "today", make: (v) => [`Your ${v.t} ${v.is} hoping for today`, "Tap and Pronto finds a dish."] },
  { key: "anyplans", group: "today", make: (v) => [`Any plans for the ${v.t}? 👀`, "Best used today. Pronto has ideas."] },
  { key: "ticking", group: "today", make: (v) => [`Tick tock, ${v.t} ⏰`, "Best used today. Tap for ideas."] },
];
const NUDGE: Style[] = [
  { key: "feellike", group: "any", make: (v) => [`What are you in the mood for?`, `Tell Pronto and ${v.dinner ? "dinner" : "lunch"} is sorted.`] },
  { key: "hungry", group: "any", make: () => ["Hungry yet? 👀", "Pronto is ready when you are."] },
  { key: "yourcall", group: "any", make: (v) => [`${v.dinner ? "Dinner" : "Lunch"}: your call`, "Quick, light or surprise me?"] },
];

// Words that stay capital inside a sentence.
const PROPER = /^(Thai|Yu|Khai|Greek|Spanish|Turkish|Italian|French|Caribbean|Ethiopian|Mexican|Korean|Japanese|Chinese|Vietnamese|Indian|South|North|Moroccan|Persian|Georgian|Lebanese|German|Irish|British|Swedish|Danish|Hungarian|Polish|Peruvian|Brazilian|Argentinian|Portuguese|Indonesian|Filipino|Middle|West|Tuscan|Roman|Sicilian|Milanese|American|Cajun|Swiss|Austrian|Scottish|Welsh|Russian|Ukrainian|Catalan|Basque|Tex|Hainanese|Cantonese|Massaman|Caesar|Waldorf|Provençal|Ligurian|Neapolitan|Belgian|Norwegian|Finnish|Dutch|Cuban|Jamaican|Senegalese|Ghanaian|Nigerian|Tunisian|Egyptian|Syrian|Palestinian|Israeli|Afghan)\b/;
export const lc = (s: string) => PROPER.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (s: string) => /[^s]s$/.test(s.split(/ (?:in|with|of) /)[0]);

// A dish name that reads at a glance: no brackets, one name when it has two, and no long
// "with …" tail, but never cut down to a single bare word ("Tofu").
export function dishName(title: string, max = 44): string {
  let t = title.replace(/\s*\([^)]*\)/g, "").trim();
  if (t.length > 26 && t.includes(", ")) {
    const [a, ...rest] = t.split(/,\s+/);
    const b = rest.join(", ");
    // "Larb gai, warm minced chicken salad": the plain words say more to most people.
    if (b.split(" ").length >= 3) t = cap(b);
    else if (a.split(" ").length >= 2) t = a;
  }
  const cut = t.replace(/\s+with\s+.*$/, "");
  if (t.length > max && cut.split(" ").length >= 2) t = cut;
  return t;
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export function mealPush(i: MealPushIn): Styled {
  const x = i.dish;
  const food = i.today.find((t) => !x || x.foods.includes(t)) ?? "";
  const v: V = {
    d: x ? dishName(x.title) : "", m: x?.minutes ?? 0, f: x?.foods[0] ?? "", f2: x?.foods[1] ?? "", t: food, dinner: i.slot === "dinner",
    has: "", is: "", them: "",
  };
  const make = (list: Style[]) => list.flatMap((s) => {
    if (s.group === "today" && !food || s.group === "loved" && (x?.stars ?? 0) < 4) return [];
    if (x && s.when && !s.when(i, x)) return [];
    const named = s.group === "today" ? food : v.f;
    const many = plural(named);
    const [title, body] = s.make({ ...v, has: many ? "have" : "has", is: many ? "are" : "is", them: many ? "their" : "its" }, x as PushDish);
    // Too long for a lock screen, or it names a food there isn't: not this one.
    if ([...title].length > 40 || [...body].length > 90 || /your (?:[.,]| and|\s*$|\+)/i.test(`${title} ${body}`)) return [];
    return [{ style: s.key, group: s.group, title, body }];
  });
  let pool = !x ? (food ? make(NUDGE_FOOD) : make(NUDGE)) : x.unsure ? make(UNSURE) : make(STYLES);
  if (!pool.length) pool = x ? make(STYLES) : make(NUDGE);
  const fresh = pool.filter((p) => !i.recent.includes(p.style));
  const from = fresh.length ? fresh : pool.filter((p) => p.style !== i.recent[0]).length ? pool.filter((p) => p.style !== i.recent[0]) : pool;
  // What's special about today counts more than a general line.
  const weight = { today: 5, loved: 5, mood: 2, any: 1 };
  const bag = from.flatMap((p) => Array(weight[p.group]).fill(p) as typeof from);
  const p = bag[hash(i.seed) % bag.length];
  return { style: p.style, title: p.title, body: p.body };
}
