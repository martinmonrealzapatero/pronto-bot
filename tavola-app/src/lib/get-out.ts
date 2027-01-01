// "Also get out: olive oil (about 1½ tbsp), salt, pepper" on the dish page (Martin, 1 Jan 2027).
// Read from the steps, so it names only what this recipe uses. Never counted under "You have":
// that number is the foods of theirs being used up.
// Pure: tests in tools/recipes/get-out.test.ts.
type R = { ingredients: { name: string; amount?: string }[]; steps: string[] };

// Salt, pepper, oil and water written as ingredients: they belong in the line, not among the foods.
const BASIC = /^(?:(?:sea|table|fine|coarse|cooking|olive|extra virgin|extra-virgin|vegetable|ground|black|white|cold|warm|hot|boiling) )*(?:salt|pepper|oil|water)(?: and (?:black )?pepper)?$/i;
export const isBasic = (name: string) => BASIC.test(name.trim());

// Oils with their own flavour are foods of the dish, listed by name.
const OTHER_OIL = /\b(?:sesame|chill?i|garlic|truffle|coconut|sunflower|rapeseed|peanut|seed) oil\b/gi;
const OIL_AMOUNT = /(\d+(?:\.\d+)?|\d*[¼½¾]) ?(tsp|tbsp|teaspoons?|tablespoons?) (?:of )?(?:(?:very|hot|extra[- ]virgin|olive|vegetable|cooking) )*oil\b/gi;
const PART: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75 };
const num = (s: string) => { const last = PART[s.slice(-1)]; return last ? Number(s.slice(0, -1) || 0) + last : Number(s); };
const shown = (n: number) => { const w = Math.floor(n); return `${w || ""}${n > w ? "½" : ""}`; };

// Up to the next half spoon, so nobody runs short.
function oilAmount(text: string): string {
  let tsp = 0;
  for (const m of text.matchAll(OIL_AMOUNT)) tsp += num(m[1]) * (/^t(bsp|ablespoon)/i.test(m[2]) ? 3 : 1);
  if (!tsp) return "";
  const big = tsp >= 3, n = Math.ceil((big ? tsp / 3 : tsp) * 2 - 0.01) / 2;
  return ` (about ${shown(n)} ${big ? "tbsp" : "tsp"})`;
}

// ticked: the basics they said they always have, or null when that isn't known yet.
export function getOut(r: R, foods: string[], ticked: string[] | null): { out: string[]; check: string[] } {
  const listed = r.ingredients.filter((i) => isBasic(i.name));
  const text = r.steps.join(" ").replace(OTHER_OIL, " ");
  const named = [...r.ingredients.filter((i) => !isBasic(i.name)).map((i) => i.name), ...foods];
  const has = (re: RegExp) => foods.some((f) => re.test(f)); // theirs, from a receipt: already among the foods
  const bell = named.some((n) => /pepper/i.test(n) && !/black|white|ground|corn/i.test(n));
  const oil = (/\boil(?:ed)?\b/i.test(text) || listed.some((i) => /oil$/i.test(i.name))) && !has(/\bolive oil\b/i);
  const season = /\bseason(?! with)\b/i.test(text);
  const salt = (/\bsalt(?:ed)?\b/i.test(text) || season || listed.some((i) => /salt/i.test(i.name))) && !has(/^(?:\w+ )?salt$/i);
  // "Pepper" is the vegetable when the dish has one.
  const pepper = (/\bsalt(?:,| and| &|, and)? (?:freshly )?(?:ground )?(?:black )?pepper\b|\b(?:black|ground) pepper\b/i.test(text) || season
    || listed.some((i) => /pepper/i.test(i.name)) || (!bell && /\bpepper\b/i.test(text))) && !named.some((n) => /black pepper|peppercorn/i.test(n));
  const out: string[] = [], check: string[] = [];
  const add = (key: string, label: string) => (ticked && !ticked.includes(key) ? check : out).push(label);
  if (oil) add("olive_oil", `olive oil${oilAmount(text)}`);
  if (salt) add("salt_pepper", "salt");
  if (pepper) add("salt_pepper", "pepper");
  return { out, check };
}
