// The foods someone names, matched to their fridge list. A name match in
// code first ("chicken" -> "Chicken slices"); for words that match no name
// ("cheese" -> mozzarella, parmesan), one small-model call on the numbered list.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { logError } from "./log.ts";
import { shortName } from "./fridge-view.ts";

const MATCH = `Match each food word to the numbered list of foods in someone's kitchen. Include every food on the list that IS that food: the same food under another name or language, or a kind of it (for example "cheese" matches mozzarella and parmesan, "mince" matches minced beef). Never match the ingredients of a dish ("lasagne" does not match pasta or mince), and never a different food ("steak" does not match salmon; cooked ham, prosciutto cotto, is not cured ham, prosciutto crudo). Only use numbers from the list; an empty list if nothing fits.`;
const MATCH_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: { word: { type: "string" }, items: { type: "array", items: { type: "integer" } } },
        required: ["word", "items"],
        additionalProperties: false,
      },
    },
  },
  required: ["matches"],
  additionalProperties: false,
};

export type FoundItem = {
  id: string; name: string; storage: string; food_group: string; est_use_by: Date | null; is_staple: boolean;
  shelf_life_source: string | null; status: string; pack_count: number; pack_size: string | null; est_left?: number | null;
  frozen_at: Date | null; thawed_at: Date | null;
};

// Whole-word match on the item name: "chicken" matches "Chicken wings",
// "egg" doesn't match "eggplant".
// Common Italian food words, so "latte" finds "Milk" without the model.
const ITALIAN: Record<string, string> = {
  latte: "milk", uova: "egg", uovo: "egg", pollo: "chicken", formaggio: "cheese", pane: "bread", burro: "butter",
  pesce: "fish", salmone: "salmon", tonno: "tuna", pomodori: "tomato", pomodoro: "tomato", insalata: "salad",
  prosciutto: "ham", panna: "cream", carne: "meat", macinato: "mince", macinata: "mince", spinaci: "spinach",
  zucchine: "courgette", patate: "potato", cipolla: "onion", mele: "apple", banane: "banana", riso: "rice",
};

export function nameMatches(word: string, name: string): boolean {
  const w = word.toLowerCase().trim();
  return wordMatches(w, name) || (!!ITALIAN[w] && wordMatches(ITALIAN[w], name));
}

function wordMatches(word: string, name: string): boolean {
  const stem = word.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").trim().replace(/s$/, "");
  if (!stem) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${stem}s?(?![\\p{L}\\p{N}])`, "iu").test(name);
}

// keep: which items may match (for example only what is in the freezer).
// Returns the matches per food word, and the words that matched nothing.
export async function findItems(pid: string, foods: string[], keep: (i: FoundItem) => boolean = () => true) {
  const rows = await sql`
    select id, name, storage, food_group, est_use_by, is_staple, shelf_life_source, status, pack_count, pack_size, est_left,
      frozen_at, thawed_at
    from items where participant_id = ${pid} and status <> 'gone'
    order by est_use_by nulls last`;
  const every = rows as unknown as FoundItem[];
  const all = every.filter(keep);
  const byWord = new Map<string, FoundItem[]>();
  const unmatched: string[] = [];
  for (const f of foods.slice(0, 5)) {
    const named = every.filter((i) => nameMatches(f, i.name));
    const hits = named.filter(keep);
    if (hits.length) byWord.set(f, hits);
    // The name matches, but not in the right place (for example already
    // frozen): no guessing with the model.
    else if (named.length) continue;
    else if (f.trim()) unmatched.push(f);
  }
  if (unmatched.length && all.length) {
    const { small } = await models();
    const answer = await askJson<{ matches: { word: string; items: number[] }[] }>({
      purpose: "classify",
      model: small,
      system: MATCH,
      user: `Words: ${unmatched.join(", ")}\nFoods:\n${all.map((i, n) => `${n}: ${shortName(i.name)}`).join("\n")}`,
      schema: MATCH_SCHEMA,
      effort: "low",
      maxTokens: 500,
      participantId: pid,
    }).catch((e) => {
      logError("find items", e);
      return null;
    });
    for (const f of unmatched) {
      const m = answer?.matches.find((x) => x.word.toLowerCase() === f.toLowerCase());
      const hits = [...new Set(m?.items ?? [])].map((n) => all[n]).filter(Boolean);
      if (hits.length) byWord.set(f, hits);
    }
  }
  const missing = foods.slice(0, 5).filter((f) => f.trim() && !byWord.has(f));
  const seen = new Set<string>();
  const rowsOut = [...byWord.values()].flat().filter((r) => !seen.has(r.id) && seen.add(r.id));
  return { rows: rowsOut, byWord, missing };
}
