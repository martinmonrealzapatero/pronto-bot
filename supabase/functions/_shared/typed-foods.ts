// Foods someone types while their list has nothing to cook with ("milk, eggs, rice").
// Sign-up promises "See what Pronto cooks from them", so Pronto cooks from those words.
// Everything here is code, no AI: what the person avoids (allergies, diet, dislikes) is taken
// out of their words BEFORE they go to the AI, and typed-dinner.ts checks what comes back.
// Pure: tested in tests/typed-foods.test.ts. Nothing typed is stored.
import { FOOD_KEYS } from "./food-keys.ts";
import { type Blocklist, isBlocked } from "./safety.ts";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Longest first, so "cherry tomatoes" is never read as "tomatoes".
const FOOD = new RegExp(
  `(?<!\\p{L})(?:${[...new Set(FOOD_KEYS.flatMap((f) => f.terms))].sort((a, b) => b.length - a.length).map(esc).join("|")})(?:e?s)?(?!\\p{L})`, "giu");
const SPLIT = /[,;:\n.!?&+/]+|\s(?:and|or|plus|with|also|e|con|anche)\s/i;
// Words before a food that aren't part of its name ("I have eggs", "some rice").
const FILLER = new Set(("a an the my our some any few of i i've ive we we've have has got there is are only just still left with without no " +
  "from in fridge home make cook need use using using bit bag pack packs tin can cans jar half ho abbiamo un una dei delle del").split(" "));

const foodsIn = (text: string) => [...text.matchAll(FOOD)].map((m) => ({ at: m.index!, end: m.index! + m[0].length }));

// How many foods Pronto knows are named in the text.
export const countFoods = (text: string): number => foodsIn(text).length;

// "I have", or a list: worth reading as foods even when Pronto knows none of them ("okra, plantain").
export const namesFoods = (text: string): boolean =>
  countFoods(text) > 0 || text.split(",").length >= 3 || /\b(i(?:'ve| have) got|i have|we have|i've|ho (?:solo|del|della|dei|delle))\b/i.test(text);

// Their words without anything they avoid. A part of the sentence that names an avoided food goes
// whole; only other foods in it that stand on their own are kept ("milk eggs rice" → "eggs, rice",
// but "peanut butter" never becomes "butter"). leftOut: something was taken out.
export function withoutAvoided(text: string, avoid: Blocklist): { text: string; leftOut: boolean } {
  const kept: string[] = [];
  let leftOut = false;
  for (const part of text.split(SPLIT).map((x) => x.trim()).filter(Boolean)) {
    if (!isBlocked(part, avoid)) { kept.push(part); continue; }
    leftOut = true;
    let from = 0;
    for (const f of foodsIn(part)) {
      // Words just before it belong to its name, unless they are filler or another food.
      const before = part.slice(from, f.at).split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase().replace(/[^\p{L}']/gu, "")));
      const name = [...before, part.slice(f.at, f.end)].join(" ");
      if (!isBlocked(name, avoid)) kept.push(name);
      from = f.end;
    }
  }
  // Once more on the whole, in case two parts read as an avoided food together.
  const out = kept.join(", ");
  return isBlocked(out, avoid) ? { text: "", leftOut: true } : { text: out, leftOut };
}

// The foods in their words, one by one, for their list ("I have eggs and some rice" → eggs, rice).
// They must say they have them, or give a plain list: a wish ("something with eggs") adds nothing.
// Null when any part can't be read for sure: an allergy, "no milk", "finished the eggs", or words
// that are no food Pronto knows. Then nothing is added and the whole sentence is answered instead.
const SAYS_HAVE = /\b(i(?:'ve| have) got|i(?: only| just| still| also)? have|we(?: only| just| still| also)? have|i've|there(?:'s| is| are)|ho (?:solo|ancora|anche|del|della|dei|delle|un|una)|abbiamo)\b/i;
const UNSURE = /\b(allerg\w*|intoleran\w*|c?o?eliac|vegan\w*|vegetarian\w*|halal|kosher|can(?:'|no)?t|can not|don'?t|do not|doesn'?t|didn'?t|won'?t|isn'?t|aren'?t|haven'?t|no|not|never|without|free|finished|finish|gone|ate|eaten|ran|run|used|threw|thrown|binned|except|but|used to|senza|non|niente|finit\w*|buy|bought|need|want)\b/i;
const TALK = /\b(what|which|how|can|could|would|should|make|cook|dinner|lunch|tonight|today|ideas?|suggest|recipe|help|please|thanks|thank you|hi|hello|hey|ciao|cosa|cucin\w*|stasera|something|anything|feel|fancy|craving|qualcosa|with|con)\b/i;
export const saysTheyHave = (text: string): boolean => !UNSURE.test(text) && (SAYS_HAVE.test(text) || (countFoods(text) >= 2 && !TALK.test(text)));
export function typedNames(text: string): string[] | null {
  if (UNSURE.test(text)) return null;
  const words = (s: string) => s.split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase().replace(/[^\p{L}']/gu, "")) && !/^\d+$/.test(w));
  const out: string[] = [];
  for (const part of text.split(SPLIT).map((x) => x.trim()).filter(Boolean)) {
    const found = foodsIn(part);
    if (!found.length) {
      // A question around the list is fine; one to three other words are a food ("okra", "smoked tofu").
      const rest = words(part);
      if (!rest.length || TALK.test(part)) continue;
      if (rest.length > 3) return null;
      out.push(rest.join(" "));
      continue;
    }
    let from = 0;
    for (const f of found) {
      const before = words(part.slice(from, f.at));
      if (before.length > 3) return null;
      out.push([...before, part.slice(f.at, f.end)].join(" ").trim());
      from = f.end;
    }
    if (words(part.slice(from)).length > 3) return null;
  }
  const seen = new Set<string>();
  const names = out.filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
  return names.length && names.length <= 15 ? names : null;
}
// "The salmon from last week": older than a food bought today, so its date can't be guessed.
export const saysOld = (text: string): boolean =>
  /\b(last (?:week|month|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|days? ago|weeks? ago|yesterday|old|a while|for (?:days|a week)|expired|since|ieri|settimana scorsa|giorni fa|vecchi[oaie])\b/i.test(text);

const NEEDS_COOKING = /\b(eggs?|uova|chicken|pollo|turkey|tacchino|beef|manzo|mince\w*|macinat\w*|pork|maiale|lamb|agnello|veal|vitello|rabbit|sausages?|salsicc\w*|burgers?|steaks?|meat|carne|fish|pesce|salmon\w*|tuna|tonno|cod|merluzzo|prawns?|shrimps?|gamber\w*|squid|calamar\w*|mussels?|cozze|clams?|vongole)\b/i;
export const needsCooking = (text: string): boolean => NEEDS_COOKING.test(text);
