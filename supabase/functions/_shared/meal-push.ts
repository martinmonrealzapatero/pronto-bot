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
  swap?: { have: string; for: string }; // their food standing in for the recipe's (26 Dec)
  need?: string; // the one food they'd have to buy (26 Dec)
};
// With no dish to name (Martin, 26 Dec: a low kitchen only got general lines): what is true about them.
export type Fallback = {
  pair: string[]; // one or two foods of theirs that go together (starter-pick.ts)
  unsure: boolean; // Pronto isn't sure those are still there
  loved?: string; // a dish they saved or gave 4 or 5 stars
  lastReceipt?: string; // "29 November", when it's time to ask about shopping
};
export type MealPushIn = { slot: "lunch" | "dinner"; dish: PushDish | null; today: string[]; recent: string[]; seed: string; fallback?: Fallback };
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
// One of their foods stands in for the recipe's own.
const SWAP: Style[] = [
  { key: "yourway", group: "any", make: (v, x) => [`${v.d}, your way ✨`, `With your ${x.swap!.have} instead of ${x.swap!.for}. ${v.m} min.`] },
  { key: "plottwist", group: "any", make: (v, x) => ["A small plot twist 🎬", `${v.d}, with your ${x.swap!.have} playing the ${x.swap!.for}.`] },
  { key: "noproblem", group: "any", make: (v, x) => [`No ${x.swap!.for}? No problem 😌`, `Your ${x.swap!.have} can do the job: ${lc(v.d)}, ${v.m} min.`] },
];
// One food to buy. Never "all you need": small things like garlic aren't counted.
const NEED: Style[] = [
  { key: "ontheway", group: "any", make: (v, x) => ["Passing a shop today? 🛒", `Grab ${x.need} and ${v.dinner ? "dinner" : "lunch"} is ${lc(v.d)}.`] },
  { key: "plusone", group: "any", make: (v, x) => [`Your ${v.f} + ${x.need} = 😋`, `${v.d}, ${v.m} min.`] },
  { key: "missingpiece", group: "any", make: (v, x) => ["The missing piece 🧩", `Add ${x.need} to your ${v.f}: ${lc(v.d)}.`] },
];
// No dish at all. a and b are foods of theirs.
type F = { a: string; b: string; many: boolean; loved: string; date: string; meal: string };
const LOW: { key: string; on: "pair" | "one" | "loved" | "shop"; ask?: boolean; make: (f: F) => [string, string] }[] = [
  { key: "pairmove", on: "pair", make: (f) => [`${cap(f.a)} + ${f.b}: your move ♟️`, `Tap for ${f.meal} ideas with both.`] },
  { key: "pairchef", on: "pair", make: (f) => [`${cap(f.a)} and ${f.b} walk into a pan… 🍳`, `Tap to see what they make for ${f.meal}.`] },
  { key: "pairteam", on: "pair", make: (f) => [`${cap(f.meal)} is in the cupboard 🚪`, `Your ${f.a} and ${f.b} make a good team. Tap for dishes.`] },
  { key: "pairbeat", on: "pair", make: (f) => [`Two things and a pan 🍳`, `Your ${f.a} and ${f.b} are a good start. Tap for ${f.meal} ideas.`] },
  { key: "pairstill", on: "pair", ask: true, make: (f) => [`Still got the ${f.a} and ${f.b}? 👀`, `Tap for ${f.meal} ideas with both.`] },
  { key: "pairif", on: "pair", ask: true, make: (f) => [`${cap(f.meal)} from what's left? 🍳`, `If the ${f.a} and ${f.b} are still there, tap for dishes.`] },
  { key: "pairroll", on: "pair", ask: true, make: (f) => ["Quick roll call 🙋", `${cap(f.a)}? ${cap(f.b)}? If they're here, so is ${f.meal}.`] },
  { key: "onewaiting", on: "one", make: (f) => [`Your ${f.a} ${f.many ? "are" : "is"} on standby 🫡`, `Tap to see what ${f.many ? "they" : "it"} could be for ${f.meal}.`] },
  { key: "onestar", on: "one", make: (f) => [`Tonight's star: ${f.a} ⭐`.replace("Tonight's", f.meal === "lunch" ? "Lunch's" : "Tonight's"), "Tap for the supporting cast."] },
  { key: "oneenough", on: "one", make: (f) => ["One food is a start 🌱", `Tap to see where your ${f.a} can go.`] },
  { key: "onestill", on: "one", ask: true, make: (f) => [`Still got the ${f.a}? 👀`, `Tap to see what ${f.many ? "they" : "it"} could be for ${f.meal}.`] },
  { key: "oneif", on: "one", ask: true, make: (f) => [`${cap(f.meal)} idea, one condition ☝️`, `The ${f.a} ${f.many ? "have" : "has"} to still be there. ${f.many ? "Are they" : "Is it"}?`] },
  { key: "oneroll", on: "one", ask: true, make: (f) => ["Quick roll call 🙋", `${cap(f.a)}, still here? Then tap for ${f.meal} ideas.`] },
  { key: "missed", on: "loved", make: (f) => [`Missing your ${f.loved}? 💚`, "It's one of your favourites. Worth a spot on the next shopping list."] },
  { key: "comeback", on: "loved", make: (f) => ["A favourite is due a comeback 🎤", `${cap(f.loved)}. One for your next shop?`] },
  { key: "shopped", on: "shop", make: (f) => ["Been shopping lately? 🛒", `Your last receipt here is from ${f.date}. Add a new one for new dishes.`] },
  { key: "outofdate", on: "shop", make: (f) => ["Pronto's fridge list is getting old 🕰️", `Last receipt: ${f.date}. Snap the latest and dinner ideas are back.`.replace("dinner", f.meal)] },
];
// The styles that ask about shopping, so they come back only every few days.
export const SHOP_STYLES = LOW.filter((s) => s.on === "shop").map((s) => s.key);

// No cookbook dish fits, and a food needs using today.
const NUDGE_FOOD: Style[] = [
  { key: "hoping", group: "today", make: (v) => [`Your ${v.t} ${v.is} hoping for today`, "Tap and Pronto finds a dish."] },
  { key: "anyplans", group: "today", make: (v) => [`Any plans for the ${v.t}? 👀`, "Best used today. Pronto has ideas."] },
  { key: "ticking", group: "today", make: (v) => [`Tick tock, ${v.t} ⏰`, "Best used today. Tap for ideas."] },
];

// The styles that name foods of theirs: tapping one opens dishes with those foods.
export const FOOD_STYLES = [...LOW.filter((s) => s.on === "pair" || s.on === "one"), ...NUDGE_FOOD].map((s) => s.key);

// Words that stay capital inside a sentence.
const PROPER = /^(Thai|Yu|Khai|Greek|Spanish|Turkish|Italian|French|Caribbean|Ethiopian|Mexican|Korean|Japanese|Chinese|Vietnamese|Indian|South|North|Moroccan|Persian|Georgian|Lebanese|German|Irish|British|Swedish|Danish|Hungarian|Polish|Peruvian|Brazilian|Argentinian|Portuguese|Indonesian|Filipino|Middle|West|Tuscan|Roman|Sicilian|Milanese|American|Cajun|Swiss|Austrian|Scottish|Welsh|Russian|Ukrainian|Catalan|Basque|Tex|Hainanese|Cantonese|Massaman|Caesar|Waldorf|Provençal|Ligurian|Neapolitan|Belgian|Norwegian|Finnish|Dutch|Cuban|Jamaican|Senegalese|Ghanaian|Nigerian|Tunisian|Egyptian|Syrian|Palestinian|Israeli|Afghan)\b/;
export const lc = (s: string) => PROPER.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// Diet words go (never on a lock screen, and they used to turn the whole line into the general one).
// A food as people say it: "Grated Grana Padano" → "Grana Padano", "Tuna in water" → "tuna".
export function foodWord(name: string): string {
  const t = name.replace(/\s+in\s+(?:water|brine|(?:olive |sunflower |extra virgin olive )?oil|its own juice)\b.*$/i, "").replace(/\b(?:(?:gluten|lactose|dairy|milk|sugar)[- ]free|senza (?:glutine|lattosio)|vegan|vegetarian|halal|kosher)\b\s*/gi, "").replace(/^(?:grated|sliced|diced|chopped|tinned|canned)\s+/i, "").toLowerCase()
    .replace(/\bgrana padano\b/, "Grana Padano").replace(/\b(greek|genovese|parma|brussels|italian|french|spanish|english)\b/g, (w) => cap(w)).replace(/\bparmigiano reggiano\b/, "Parmigiano Reggiano");
  return t.trim() || name.toLowerCase();
}
const plural = (s: string) => /(?:[^s]s|fusilli|spaghetti|penne|rigatoni|ravioli|tortellini|gnocchi|noodles)$/.test(s.split(/ (?:in|with|of) /)[0]);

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

// null: nothing true and particular to say, so nothing is sent (Martin, 29 Nov: no filler).
export function mealPush(i: MealPushIn): Styled | null {
  const x = i.dish;
  const food = i.today.find((t) => !x || x.foods.includes(t)) ?? "";
  const v: V = {
    d: x ? dishName(x.title) : "", m: x?.minutes ?? 0, f: x?.foods[0] ?? "", f2: x?.foods[1] ?? "", t: food, dinner: i.slot === "dinner",
    has: "", is: "", them: "",
  };
  type Line = Styled & { group: Style["group"] };
  const fits = (title: string, body: string) => [...title].length <= 40 && [...body].length <= 90;
  const make = (list: Style[]): Line[] => list.flatMap((s) => {
    if (s.group === "today" && !food || s.group === "loved" && (x?.stars ?? 0) < 4) return [];
    if (x && s.when && !s.when(i, x)) return [];
    const named = s.group === "today" ? food : v.f;
    const many = plural(named);
    const [title, body] = s.make({ ...v, has: many ? "have" : "has", is: many ? "are" : "is", them: many ? "their" : "its" }, x as PushDish);
    // Too long for a lock screen, or it names a food there isn't: not this one.
    if (!fits(title, body) || /your (?:[.,]| and|\s*$|\+)/i.test(`${title} ${body}`)) return [];
    return [{ style: s.key, group: s.group, title, body }];
  });
  // A low kitchen: shopping first when it's due, else their foods or a dish they love.
  const low = (): Line[] => {
    const fb = i.fallback;
    if (!fb) return [];
    const [a = "", b = ""] = fb.pair;
    const f: F = { a, b, many: plural(a), loved: fb.loved ? lc(dishName(fb.loved, 24)) : "", date: fb.lastReceipt ?? "", meal: i.slot };
    const on = (k: string) => k === "pair" ? !!(a && b) : k === "one" ? !!a && !b : k === "loved" ? !!f.loved : !!f.date;
    const lines = LOW.filter((s) => on(s.on) && (s.on !== "pair" && s.on !== "one" || !!s.ask === fb.unsure)).flatMap((s) => {
      const [title, body] = s.make(f);
      return fits(title, body) ? [{ style: s.key, group: "any" as const, title, body, shop: s.on === "shop" }] : [];
    });
    const shop = lines.filter((l) => l.shop);
    if (shop.length) return shop;
    // A favourite now and then, and never the line of last time: then nothing goes out.
    const lovedLately = LOW.some((s) => s.on === "loved" && i.recent.includes(s.key));
    return lines.filter((l) => l.style !== i.recent[0] && !(lovedLately && LOW.some((s) => s.on === "loved" && s.key === l.style)));
  };
  const dishLines = () => {
    if (!x) return [];
    if (x.need) return make(NEED);
    const l = x.unsure ? make(UNSURE) : x.swap ? make(SWAP) : make(STYLES);
    return l.length || x.swap ? l : x.unsure ? [] : make(STYLES);
  };
  const pool = x ? dishLines() : food ? make(NUDGE_FOOD) : low();
  if (!pool.length) return null;
  const fresh = pool.filter((p) => !i.recent.includes(p.style));
  const from = fresh.length ? fresh : pool.filter((p) => p.style !== i.recent[0]).length ? pool.filter((p) => p.style !== i.recent[0]) : pool;
  // What's special about today counts more than a general line.
  const weight = { today: 5, loved: 5, mood: 2, any: 1 };
  const bag = from.flatMap((p) => Array(weight[p.group]).fill(p) as typeof from);
  const p = bag[hash(i.seed) % bag.length];
  return { style: p.style, title: p.title, body: p.body };
}
