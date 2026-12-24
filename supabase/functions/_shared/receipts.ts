// Receipts (step 3). Claude reads the image or PDF; everything that can be
// done in code is done in code: masking card and loyalty numbers, the total
// check, printed sizes, shelf-life defaults and the "use first" list.
// The image is held in memory only and never stored; only the Telegram file
// reference is kept, until the person confirms or 48 hours pass.
import { Buffer } from "node:buffer";
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { downloadFile, escapeHtml } from "./telegram.ts";
import { logError } from "./log.ts";
import { T } from "./texts.ts";
import { onDate } from "./fridge-view.ts";
import { discountedDays, estimateDays, FALLBACK_DAYS, myDatesFor, nearDateDiscount, personalDays } from "./shelf-life.ts";
import { SHELF_CATEGORIES, SHELF_KEYS, SOLD_AS } from "./shelf-table.ts";
import { categoryDays, categoryRule, findRow, rowDays } from "./shelf-match.ts";

export const FOOD_GROUPS = [
  "raw_meat", "cured_meat", "fresh_pasta", "chilled_ready", "steam_veg", "leafy",
  "fruit_veg_hardy", "dairy", "eggs", "bread", "pantry", "drink",
];
const STAPLE_KINDS = [
  "yoghurt_or_skyr", "bread_or_toast", "eggs", "cereal_or_oats", "fruit",
  "cured_meat", "cheese", "milk", "spreads", "",
];
const STORAGE = ["fridge", "freezer", "pantry", "counter"];
// The app's bundled food pictures (tavola-app/src/lib/icons.ts).
export const ICON_KEYS = ["🥨", "🍿", "🛍️", "🍘", "🥑", "🥓", "🍌", "🧺", "🫘", "🍺", "🫑", "🧃", "🫐", "🥣", "🍞", "🥦", "🧈", "🥫", "🥕", "🧀", "🍒", "🍫", "🥥", "🍚", "🍪", "🥐", "🥒", "🥩", "💧", "🌽", "🥚", "🍆", "🐟", "🫓", "🍽️", "🧄", "🥛", "🍇", "🌿", "🍯", "☕", "🌶️", "🍨", "🎃", "🥝", "🥬", "🍋", "🥭", "🍈", "🍄", "🫒", "🧅", "🦪", "🫛", "🍑", "🥜", "🍐", "🍍", "🍕", "🍲", "🥔", "🍗", "🍎", "🧂", "🌱", "🌾", "🍰", "🦐", "🍝", "🦑", "🍓", "🥙", "🍊", "🍵", "🍅", "🍉", "🍷"];

// Shelf life: see shelf-life.ts (one strategy for every food). SHELF_DAYS is
// the cautious fallback when the reading gives no estimate.
export const SHELF_DAYS: Record<string, number> = FALLBACK_DAYS;
const USE_FIRST_DAYS = 2;
// Foods that go off within days or weeks (not tins, dry goods or drinks).
const FRESH_GROUPS = FOOD_GROUPS.filter((g) => !["pantry", "drink"].includes(g));

// Foods that always go in the fridge, whatever the reading says.
const ALWAYS_CHILLED = ["raw_meat", "cured_meat", "fresh_pasta", "chilled_ready", "steam_veg", "leafy", "dairy"];

// Where an item is kept. If in doubt, the fridge (Martin, November 2026): a
// chilled food, a place we don't know, or an item the reading wasn't sure
// about never ends up in the pantry. The freezer is kept as read.
// Fresh fish, meat and produce go in the freezer only when the receipt says
// frozen (Martin, 17 November: discounted shrimp tails and an avocado were
// put in the freezer).
export function frozenOnlyIfSaid(l: { storage: string; food_group: string; raw_text: string; name: string }): string {
  if (l.storage !== "freezer") return l.storage;
  if (/surg|congel|frozen|gelat|ice cream/i.test(`${l.raw_text} ${l.name}`)) return "freezer";
  return ["raw_meat", "fruit_veg_hardy", "leafy", "chilled_ready", "dairy", "bread", "fresh_pasta", "cured_meat"].includes(l.food_group) ? "fridge" : "freezer";
}

export function storageFor(foodGroup: string, storage: string, confidence: number): string {
  if (storage === "freezer") return "freezer";
  if (!STORAGE.includes(storage) || ALWAYS_CHILLED.includes(foodGroup) || confidence < 0.8) return "fridge";
  return storage;
}
const HIGH_RISK = ["raw_meat", "fresh_pasta"];

export type Line = {
  raw_text: string;
  name: string;
  food_group: string; // one of FOOD_GROUPS, or "non_food"
  pack_count: number;
  price_eur: number;
  discount_eur: number;
  storage: string;
  keeps_days?: number; // how long this product usually keeps unopened, from purchase
  shelf_key?: string; // the food in the shelf-life table (shelf-table.ts), or "none"
  sold_as?: string; // how it is sold (loose, deli_counter, vacuum_packed...)
  shelf_category?: string; // when shelf_key is "none": the kind of food (shelf-table.ts categories)
  icon?: string; // one of ICON_KEYS
  confidence: number;
  staple_kind: string;
  question: string;
  options: { label: string; food_group: string }[];
};
export type Extraction = {
  is_receipt: boolean;
  health_photo?: boolean;
  photo_kind?: string; // "receipt", "other_bill", "food_label", "health" or "other"
  store: string;
  purchased_on: string;
  total_eur: number;
  lines: Line[];
};

const SYSTEM = `You read supermarket receipts for a fridge-tracking assistant. The input is one receipt, usually Italian, as a photo, two photos of its halves, or a PDF.
Return JSON only, following the schema.
Rules:
- Ignore personal data such as loyalty card numbers and payment details, and never copy them into your answer.
- Return every line that has a price, including non-food lines such as bags (food_group "non_food"). Drop loyalty-point lines that have no price. Never invent a food for a line you can't read or that names no product (for example a blank or cut-off line): give it food_group "non_food" and name "Unreadable line".
- Attach each discount line to the item above it, as discount_eur (a positive number). Merge repeated items into one line with pack_count, and price_eur as the sum of their prices.
- raw_text is the line as printed. name is a short, plain English name without the brand or store name, at most 4 words (for example "Pumpkin ravioli", "Minced beef", "Coconut skyr"). Never invent sizes or weights.
- Assign one food_group and a storage place, where most people in Italy keep it. Anything sold in the chilled aisle goes in the fridge (for example piadina, wraps, fresh pasta, skyr, yoghurt, cheese, ham, chilled fish and meat), and so do berries, grapes, cherries, salad and most fresh vegetables. Fruit that keeps fine at room temperature (apples, pears, citrus, kiwis, bananas, avocados, stone fruit), potatoes, onions, garlic and bakery loaves go on the counter. Use pantry for dry, tinned, jarred or bottled goods that keep closed at room temperature. Use freezer only when the line says the product is frozen (SURGELATO, SURG., CONGELATO, FROZEN) or it is sold only frozen (ice cream, frozen vegetables); fresh fish, meat and fruit are never freezer otherwise.
- Always fill icon, keeps_days, shelf_key, sold_as and shelf_category for every food line.
- shelf_key: the entry in the schema's list that is this food (for example "ZUCCHINE AL KG" is courgette, "PETTO POLLO" is chicken_breast, "MACINATO" is minced_beef, "GRANA PADANO" is parmesan, "MISTICANZA" is salad_leaves). The list also has ready meals, soups, cooked vegetables, desserts, cheeses, seafood, plant foods, drinks, sweets, frozen foods and jars. Use "none" only when no entry is this food; a dish that only contains an entry (for example a chicken sandwich) is "none".
- shelf_category: when shelf_key is "none", the kind of food it is (for example a chicken sandwich or a poke bowl is chilled_ready_meals, a mango smoothie is chilled_juice, a quince jelly is jarred_sauces, ricotta and spinach ravioli from the counter is fresh_pasta); "none" only when no category fits. When shelf_key is an entry, also give its category or "none".
- keeps_days: your best estimate, for this exact product as sold in an Italian supermarket, of the days it keeps from purchase unopened where it will be kept; be precise rather than cautious, the app applies the safety limits.
- sold_as: loose (weighed or sold by the piece: AL KG, SFUSO, a weight with a price per kg), deli_counter (sliced or cut for you at the counter: BANCO, TAGLIO, AFFETTATO AL MOMENTO), vacuum_packed (SOTTOVUOTO), long_life (tins, jars, dry goods, UHT and other sealed food that keeps at room temperature), prepacked_ready_to_eat (washed bagged salad, cut fruit or veg, grated cheese, ready to eat), prepacked_whole (any other pack).
- icon: the one picture from the list in the schema that best shows what this food is (taralli or crackers 🥨, crisps and snacks 🍿, nuts 🥜, biscuits 🍪, rice cakes 🍘). If none fits, 🛍️. Never a picture of a different food.
- keeps_days: how many days this exact product usually keeps unopened after purchase, kept where you said, judged from how it is sold (vacuum-packed or whole cured meat keeps weeks; sliced at the counter a few days; packaged sliced or protein bread keeps about 3 weeks and packaged piadina about a month (Martin's real packs, bought 17 Nov: protein bread to 8 Dec, piadina to 19 Dec); fresh filled pasta keeps weeks; bakery loaves a few days; raw meat and fish a few days). Use the short end of the usual range.
- staple_kind: if the item is a typical breakfast or snack food, say which (for example skyr or yoghurt is yoghurt_or_skyr, milk is milk); otherwise an empty string.
- total_eur is the total printed on the receipt (TOTALE). If no total line is printed (for example the top half of a long receipt), total_eur is 0. Never add up the lines yourself. purchased_on is the purchase date printed on the receipt (usually near the top or bottom, for example 22/10/2026), written as YYYY-MM-DD, or an empty string only if no date is printed.
- Read prices digit by digit; the sum of line prices minus discounts should equal the total. If it does not, look again at unclear prices before answering.
- Set confidence below 0.8 when an item's meaning is a guess.
- Only when an item is ambiguous and the answer changes how long it keeps (for example couscous: a dry packet or a chilled ready dish), add a short question and 2 options, each with the food_group it would mean. Otherwise leave question empty and options empty. At most one item per receipt.
- If the image is not a supermarket receipt, set is_receipt to false. Set health_photo to true if it shows a person's skin, body, an injury, a symptom or medicine; otherwise false.
- photo_kind says what the image shows: "receipt" (a shop receipt for food or groceries to take home); "other_bill" (a restaurant, bar or takeaway bill, a utility bill, or a receipt with no food to take home; is_receipt is then false); "food_label" (a food pack or label with a use-by or best-before date, such as "da consumarsi entro" or "scadenza"); "health" (skin, body, an injury, a symptom or medicine); or "other".
- Do not give medical or nutrition advice.`;

const SCHEMA = {
  type: "object",
  properties: {
    is_receipt: { type: "boolean" },
    health_photo: { type: "boolean" },
    photo_kind: { type: "string", enum: ["receipt", "other_bill", "food_label", "health", "other"] },
    store: { type: "string" },
    purchased_on: { type: "string" },
    total_eur: { type: "number" },
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          raw_text: { type: "string" },
          name: { type: "string" },
          food_group: { type: "string", enum: [...FOOD_GROUPS, "non_food"] },
          pack_count: { type: "integer" },
          price_eur: { type: "number" },
          discount_eur: { type: "number" },
          storage: { type: "string", enum: STORAGE },
          keeps_days: { type: "integer" },
          shelf_key: { type: "string", enum: [...SHELF_KEYS, "none"] },
          sold_as: { type: "string", enum: SOLD_AS },
          shelf_category: { type: "string", enum: [...SHELF_CATEGORIES, "none"] },
          icon: { type: "string", enum: ICON_KEYS },
          confidence: { type: "number" },
          staple_kind: { type: "string", enum: STAPLE_KINDS },
          question: { type: "string" },
          options: {
            type: "array",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                food_group: { type: "string", enum: FOOD_GROUPS },
              },
              required: ["label", "food_group"],
              additionalProperties: false,
            },
          },
        },
        required: [
          "raw_text", "name", "food_group", "pack_count", "price_eur", "discount_eur",
          "storage", "confidence", "staple_kind", "question", "options",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["is_receipt", "health_photo", "photo_kind", "store", "purchased_on", "total_eur", "lines"],
  additionalProperties: false,
};

// ---------------------------------------------------------------------------
// Code checks

// Masks anything that looks like a card or loyalty number: masked card
// patterns (****1234) and runs of 8 or more digits. Sizes such as 700 or
// 500 g, prices and dates are kept.
export function mask(s: string): string {
  return s
    .replace(/[*xX•]{2,}[\s-]*\d{2,6}/g, "[masked]")
    .replace(/\d[\d\s-]{6,}\d/g, (m) => (m.replace(/\D/g, "").length >= 8 ? "[masked]" : m));
}

// A size printed in the item text, for example GR700, 150G, 1,5KG, 500ML, X6.
export function printedSize(raw: string): string | null {
  const unit = (u: string) => u.toLowerCase().replace("gr", "g").replace("lt", "l");
  const amount = (n: string) => n.replace(",", ".");
  // A multipack: 4X125G is 500 g.
  const multi = raw.match(/\b(\d{1,2})\s*X\s*(\d+(?:[.,]\d+)?)\s*(KG|GR|G|ML|CL|LT|L)\b/i);
  if (multi) return `${Math.round(Number(multi[1]) * Number(amount(multi[2])) * 100) / 100} ${unit(multi[3])}`;
  // Number then unit: 150G, 650 G, 1,5L.
  const after = raw.match(/(\d+(?:[.,]\d+)?)\s*(KG|GR|G|ML|CL|LT|L)\b/i);
  if (after) return `${amount(after[1])} ${unit(after[2])}`;
  // Unit then number, as Italian receipts often print it: GR700, KG1.
  const before = raw.match(/\b(KG|GR|ML|CL|LT)\s?(\d+(?:[.,]\d+)?)\b/i);
  if (before) return `${amount(before[2])} ${unit(before[1])}`;
  // A count before the name: "10 UOVA", "6 EGGS".
  const lead = raw.match(/^\s*(\d{1,2})\s+(UOVA|UOVO|EGGS?)\b/i);
  if (lead) return `x${lead[1]}`;
  // Pack count, also stuck to the name: X6, UOVAX6.
  const count = raw.match(/(?:^|[\sA-Z])X\s?(\d{1,2})\b/i);
  if (count) return `x${count[1]}`;
  return null;
}

export function reconcile(lines: Line[], total: number) {
  const linesTotal = round2(lines.reduce((s, l) => s + (l.price_eur || 0), 0));
  const discounts = round2(lines.reduce((s, l) => s + (l.discount_eur || 0), 0));
  const nonFood = round2(lines.filter((l) => l.food_group === "non_food").reduce((s, l) => s + l.price_eur, 0));
  // Positive: the lines add up to more than the printed total.
  const difference = round2(linesTotal - discounts - total);
  const ok = Math.abs(difference) <= 0.02;
  return { linesTotal, discounts, nonFood, difference, ok };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Accepts 2026-10-22, and Italian-style 22/10/2026, 22-10-26 or 22.10.2026.
export function validDate(s: string): string | null {
  const t = (s ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return isNaN(Date.parse(t)) ? null : t;
  const m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  const iso = `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isNaN(Date.parse(iso)) ? null : iso;
}

// Key for the shared product dictionary: store plus normalised receipt text.
export function dictionaryKey(store: string, raw: string) {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return `${norm(store)}|${norm(raw)}`;
}

// ---------------------------------------------------------------------------
// Reading

// kind: "photo" is a normal Telegram photo (shrunk by Telegram); "file" is
// anything sent as a file (a PDF, or an image at its own resolution).
export type FileRef = { fileId: string; mime: string; kind: "photo" | "file" };

// Stored as "kind;mime;fileId" entries joined by commas (two photos are allowed).
export function encodeRefs(refs: FileRef[]) {
  return refs.map((r) => `${r.kind};${r.mime};${r.fileId}`).join(",");
}
export function decodeRefs(s: string | null): FileRef[] {
  if (!s) return [];
  return s.split(",").map((e) => {
    const parts = e.split(";");
    // Earlier format (30 October tests): "mime;fileId".
    if (parts.length === 2) return { kind: "photo", mime: parts[0], fileId: parts[1] } as FileRef;
    return { kind: parts[0] === "file" ? "file" : "photo", mime: parts[1], fileId: parts[2] };
  });
}

// The real type of a file, from its first bytes: a label from the phone can
// be wrong (a PNG sent as a "JPEG", a PDF named .jpg). Falls back to the label.
export function sniffType(bytes: Uint8Array, label: string): string {
  const b = bytes;
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return label;
}

// Returns null if a file is no longer available from Telegram.
async function contentBlocks(refs: FileRef[]): Promise<unknown[] | null> {
  const blocks: unknown[] = [];
  for (const r of refs) {
    const bytes = await downloadFile(r.fileId);
    if (!bytes) return null;
    const data = Buffer.from(bytes).toString("base64");
    const type = sniffType(bytes, r.mime);
    blocks.push(
      type === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
        : { type: "image", source: { type: "base64", media_type: type, data } },
    );
  }
  return blocks;
}

export type ReadResult =
  | { kind: "gone" }
  | { kind: "failed" }
  | { kind: "too_long" } // the answer didn't fit: the same request would fail again
  | { kind: "ok"; extraction: Extraction };

// Reads the receipt. With a correction, Claude also gets the previous list
// and the person's words (used for this one call only, never saved).
export async function readReceipt(
  participantId: string,
  refs: FileRef[],
  correction?: { previous: Line[]; text: string },
): Promise<ReadResult> {
  const blocks = await contentBlocks(refs);
  if (!blocks) return { kind: "gone" };
  const { main } = await models();
  const [s] = await sql`select receipt_effort from settings`;
  const instruction = correction
    ? `Read this receipt again. Your previous reading was:\n${JSON.stringify(correction.previous)}\nThe person says something is wrong: "${correction.text}"\nFix what they point out, check it against the image, and return the full corrected reading.`
    : refs.length > 1
    ? "Read this receipt. The photos show its two halves, top first; lines in the overlap appear once."
    : "Read this receipt.";
  // No second pass for a long receipt: one full answer (16,000 tokens) already takes about as long
  // as the server allows for a request (150 seconds), so two more would not fit.
  let cut = false;
  const extraction = await askJson<Extraction>({
    purpose: "receipt_read",
    model: main,
    system: SYSTEM,
    user: [...blocks, { type: "text", text: instruction }],
    schema: SCHEMA,
    effort: s.receipt_effort,
    maxTokens: 16000,
    participantId,
    onCut: () => { cut = true; },
  }).catch((e) => {
    logError("receipt read", e);
    return null;
  });
  if (!extraction) return { kind: cut ? "too_long" : "failed" };

  // If the lines don't add up, one short follow-up asks Claude to find the
  // misread price, using the same image. Rare, so it costs little.
  if (extraction.is_receipt && !correction) {
    const check = reconcile(extraction.lines, extraction.total_eur);
    if (!check.ok) await recheckPrices(participantId, blocks, extraction, check.difference);
  }
  return { kind: "ok", extraction };
}

async function recheckPrices(participantId: string, blocks: unknown[], x: Extraction, difference: number) {
  const { main } = await models();
  const list = x.lines
    .map((l, i) => `${i}: ${l.raw_text} | ${l.price_eur.toFixed(2)} | discount ${(l.discount_eur || 0).toFixed(2)}`)
    .join("\n");
  const direction = difference > 0 ? "more than" : "less than";
  const answer = await askJson<{ corrections: { index: number; price_eur: number; discount_eur: number }[] }>({
    purpose: "receipt_read",
    model: main,
    system: "You double-check prices read from a supermarket receipt image. Only report values you can clearly see.",
    user: [
      ...blocks,
      {
        type: "text",
        text:
          `These lines were read from the receipt (index: text | price | discount):\n${list}\n\n` +
          `Printed total: €${x.total_eur.toFixed(2)}. The lines minus discounts come to €${Math.abs(difference).toFixed(2)} ${direction} the printed total, ` +
          `so a price or discount was probably misread (often a single digit). Look closely at each line in the image and return only the lines whose printed price or discount differs from this list, with the values as printed. Return an empty list if every value matches.`,
      },
    ],
    schema: {
      type: "object",
      properties: {
        corrections: {
          type: "array",
          items: {
            type: "object",
            properties: {
              index: { type: "integer" },
              price_eur: { type: "number" },
              discount_eur: { type: "number" },
            },
            required: ["index", "price_eur", "discount_eur"],
            additionalProperties: false,
          },
        },
      },
      required: ["corrections"],
      additionalProperties: false,
    },
    effort: "medium",
    maxTokens: 4000,
    participantId,
  }).catch((e) => {
    logError("receipt recheck", e);
    return null;
  });
  if (!answer?.corrections?.length) return;

  // Keep the corrections only if they bring the total closer to the printed one.
  const fixed = x.lines.map((l) => ({ ...l }));
  for (const c of answer.corrections) {
    if (!fixed[c.index] || c.price_eur < 0 || c.discount_eur < 0) continue;
    fixed[c.index].price_eur = c.price_eur;
    fixed[c.index].discount_eur = c.discount_eur;
  }
  if (Math.abs(reconcile(fixed, x.total_eur).difference) < Math.abs(difference)) x.lines = fixed;
}

// ---------------------------------------------------------------------------
// Saving

export type Saved = {
  foodCount: number;
  names?: string[];
  store: string;
  total: number;
  totalOk: boolean; // adds up within 2 cents
  totalAcceptable: boolean; // within the small-difference limit in settings
  difference: number;
  lowConfidence: number;
  useFirst: string[];
  discounted?: string[];
  // An old receipt: fresh items whose date, counted from the purchase date, has passed.
  pastDate?: { on: string; names: string[] };
  hasFresh: boolean;
  hasPantry: boolean;
  highRiskNeedingLabel: boolean;
  oneTap: { itemId: string; question: string; options: { label: string; food_group: string }[]; key: string } | null;
};

// Replaces the receipt's items with this reading and returns what the
// confirmation message needs.
export async function saveReading(participantId: string, receiptId: string, x: Extraction): Promise<Saved> {
  const lines = x.lines.filter((l) => l.price_eur > 0 || l.food_group !== "non_food");
  const check = reconcile(lines, x.total_eur);
  const [settings] = await sql`select total_tolerance_eur from settings`;
  const acceptable = Math.abs(check.difference) <= Math.max(0.02, Number(settings.total_tolerance_eur));
  const purchased = validDate(x.purchased_on) ?? new Date().toISOString().slice(0, 10);
  const store = mask(x.store || "").trim() || "your shop";

  const [h] = await sql`select breakfast_items from habits where participant_id = ${participantId}`;
  const breakfast: string[] = h?.breakfast_items ?? [];

  // A food line priced 0 with no discount is not something bought (a blank or
  // misread line): never a food on the list (panel: "Leftovers" at €0).
  const food = lines.filter((l) => FOOD_GROUPS.includes(l.food_group) && !(Number(l.price_eur) <= 0 && !(Number(l.discount_eur) > 0)));
  const keys = food.map((l) => dictionaryKey(store, l.raw_text));
  const known = keys.length
    ? new Set((await sql`select key from product_dictionary where key = any(${keys})`).map((r) => r.key))
    : new Set<string>();

  const mine = await myDatesFor(participantId, food.map((l) => l.raw_text ?? ""));
  // Where this person keeps foods they moved before (latest choice per name).
  const habits = new Map<string, string>();
  for (const r of await sql`
    select distinct on (lower(name)) lower(name) as name, storage from items
    where participant_id = ${participantId} and storage_by_person order by lower(name), created_at desc`) habits.set(r.name, r.storage);
  await sql`delete from items where receipt_id = ${receiptId}`;
  const extractedText = lines
    .map((l) => `${mask(l.raw_text)}  ${l.price_eur.toFixed(2)}${l.discount_eur ? `  -${l.discount_eur.toFixed(2)}` : ""}`)
    .join("\n");

  await sql`
    update receipts set
      store = ${store}, purchased_at = ${purchased}, purchase_date_printed = ${validDate(x.purchased_on) !== null},
      total_eur = ${x.total_eur},
      lines_total_eur = ${check.linesTotal}, discounts_eur = ${check.discounts}, non_food_eur = ${check.nonFood},
      total_check = ${check.ok}, status = ${acceptable ? "read" : "tentative"},
      extracted_text = ${extractedText}
    where id = ${receiptId}`;

  const placeFor = (l: Line, confidence: number): string => {
    const kept = habits.get(mask(l.name).toLowerCase());
    return kept && ["fruit_veg_hardy", "bread", "eggs"].includes(l.food_group) ? kept : storageFor(l.food_group, frozenOnlyIfSaid(l), confidence);
  };
  const useFirst: string[] = [];
  const discounted: string[] = [];
  const daysFor: number[] = [];
  let oneTap: Saved["oneTap"] = null;
  let lowConfidence = 0;
  for (const [i, l] of food.entries()) {
    const raw = mask(l.raw_text);
    const size = printedSize(l.raw_text);
    const staple = l.staple_kind && breakfast.includes(l.staple_kind) ? l.staple_kind : null;
    // One strategy for every food (shelf-life.ts): the reading's estimate for
    // this product, safety limits by risk, a big discount means "near its date",
    // and many people's corrections, applied slowly.
    // The Italian shelf-life table first (shelf-match.ts, Martin 21 Dec); the
    // reading's own estimate only when the table has no row for this food here.
    const place = placeFor(l, Math.max(0, Math.min(1, l.confidence ?? 0.5)));
    const row = l.food_group === "non_food" ? null : findRow(l.shelf_key ?? "none", l.sold_as ?? "", place, l.raw_text ?? "");
    const cat = row ? null : categoryRule(l.shelf_category, l.sold_as ?? "", place);
    let days = (row ? rowDays(row) : null) ?? (cat ? categoryDays(cat, l.keeps_days) : null) ?? estimateDays(l.food_group, l.keeps_days);
    const tableDays = days;
    days = personalDays(l.food_group, days, mine.get((l.raw_text ?? "").toUpperCase()) ?? []);
    if (nearDateDiscount(l.food_group, l.price_eur, l.discount_eur || 0)) {
      days = discountedDays(l.food_group, days);
      discounted.push(mask(l.name));
    }
    daysFor[i] = days;
    const useBy = addDays(purchased, days);
    const confidence = Math.max(0, Math.min(1, l.confidence ?? 0.5));
    if (confidence < 0.8) lowConfidence++;
    const [item] = await sql`
      insert into items (
        receipt_id, participant_id, raw_text, name, food_group, pack_count, pack_size, size_source,
        storage, est_use_by, shelf_life_source, price_eur, discount_eur, status, stock_basis,
        is_staple, staple_kind, confidence, icon, shelf_row, est_days, shelf_cat
      ) values (
        ${receiptId}, ${participantId}, ${raw}, ${mask(l.name)}, ${l.food_group}, ${Math.max(1, l.pack_count || 1)},
        ${size}, ${size ? "printed" : "unknown"},
        ${place}, ${useBy}, 'category_default',
        ${l.price_eur}, ${l.discount_eur || 0}, 'full', 'known',
        ${!!staple}, ${l.staple_kind || null}, ${confidence}, ${l.icon && ICON_KEYS.includes(l.icon) ? l.icon : null},
        ${row ? row[0] : null}, ${tableDays}, ${l.shelf_category && l.shelf_category !== "none" ? l.shelf_category : null}
      ) returning id`;
    // Staples are never "use first"; their stock is only ever "may have".
    if (!staple && FRESH_GROUPS.includes(l.food_group) && days <= USE_FIRST_DAYS) useFirst.push(mask(l.name));
    if (!oneTap && l.question && l.options?.length >= 2 && !known.has(keys[i])) {
      oneTap = { itemId: item.id, question: l.question, options: l.options.slice(0, 3), key: keys[i] };
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const past = food.filter((l, i) => FRESH_GROUPS.includes(l.food_group) && addDays(purchased, daysFor[i] ?? 3) < todayIso);
  return {
    pastDate: past.length ? { on: purchased, names: [...new Set(past.map((l) => mask(l.name)))] } : undefined,
    foodCount: food.reduce((s, l) => s + Math.max(1, l.pack_count || 1), 0),
    names: food.map((l) => l.name),
    store,
    total: x.total_eur,
    totalOk: check.ok,
    totalAcceptable: acceptable,
    difference: check.difference,
    lowConfidence,
    useFirst,
    discounted,
    hasFresh: food.some((l) => ["fresh_pasta", "chilled_ready", "steam_veg", "fruit_veg_hardy", "dairy"].includes(l.food_group)),
    hasPantry: food.some((l) => ["pantry", "drink"].includes(l.food_group)),
    highRiskNeedingLabel: food.some((l, i) => HIGH_RISK.includes(l.food_group) && !known.has(keys[i])),
    oneTap,
  };
}

// The confirmation message (scripts section 2), in Telegram HTML.
export function confirmationText(s: Saved): string {
  const parts = [`Done. I found ${s.foodCount} items from ${escapeHtml(s.store)} (€${s.total.toFixed(2)}).`];
  // The foods themselves, so "Looks right" can actually be checked (UI round 3).
  if (s.names?.length) parts.push(`\n${s.names.slice(0, 15).map(escapeHtml).join(", ")}${s.names.length > 15 ? ` and ${s.names.length - 15} more` : ""}.\n`);
  if (s.useFirst.length) parts.push(`<b>Use first:</b> ${s.useFirst.map(escapeHtml).join(", ")}.`);
  // Discounted fresh food is often near its date (Martin, 17 November).
  if (s.discounted?.length) parts.push(`${s.discounted.map(escapeHtml).join(", ")} ${s.discounted.length === 1 ? "was" : "were"} on a big discount, which can mean near ${s.discounted.length === 1 ? "its" : "their"} date: check the pack, and if it says otherwise, tap the food in your Kitchen and Edit date.`);
  // Honest about what was bought: no food named that may not be on this receipt (11 November).
  if (s.hasFresh) parts.push(s.useFirst.length ? "Your other fresh foods are fine for several days." : "Your fresh foods are fine for several days.");
  if (s.hasPantry) parts.push("<b>Pantry</b> items are noted too.");
  if (s.pastDate) parts.push(`\n\n${T.oldReceipt(onDate(new Date(`${s.pastDate.on}T12:00:00Z`), "Europe/Rome"), s.pastDate.names.slice(0, 5).map(escapeHtml).join(", "))}`);
  return parts.join(" ");
}

// Which fields changed between two readings, for the review queue. Never the person's words.
export function changedFields(before: Line[], after: Line[]): string {
  const counts: Record<string, number> = {};
  const byRaw = new Map(before.map((l) => [l.raw_text, l]));
  for (const a of after) {
    const b = byRaw.get(a.raw_text);
    if (!b) {
      counts.added = (counts.added ?? 0) + 1;
      continue;
    }
    for (const f of ["name", "food_group", "pack_count", "price_eur", "discount_eur", "storage"] as const) {
      if (a[f] !== b[f]) counts[f] = (counts[f] ?? 0) + 1;
    }
    byRaw.delete(a.raw_text);
  }
  if (byRaw.size) counts.removed = byRaw.size;
  const list = Object.entries(counts).map(([f, n]) => `${f} ×${n}`);
  return list.length ? `fields changed: ${list.join(", ")}` : "no fields changed";
}

// Reads use-by dates from a label photo for the high-risk items on a receipt.
export async function readLabelDates(
  participantId: string,
  fileRef: FileRef,
  items: { id: string; name: string; label?: string }[],
): Promise<{ isReceipt: boolean; dates: { id: string; use_by: string }[] } | null> {
  const blocks = await contentBlocks([fileRef]);
  if (!blocks) return null;
  const { main } = await models();
  const answer = await askJson<{ is_receipt: boolean; dates: { index: number; use_by: string }[] }>({
    purpose: "receipt_read",
    model: main,
    system:
      "You read use-by dates (da consumarsi entro, scadenza) from photos of food labels. Match each label to one item in the list by its index, using the product name on the label (often Italian: 'polpa trita' or 'macinato' is minced meat, 'petto di pollo' chicken breast) and the item names and receipt lines; if the list has only one item, a single date on the photo belongs to it. Only give dates you can clearly read, as YYYY-MM-DD. If no year is printed (\"06/11\"), use the year that puts the date closest to today. Skip anything unclear. If the photo is a supermarket receipt rather than food labels, set is_receipt to true and return no dates.",
    user: [
      ...blocks,
      { type: "text", text: `Today is ${new Date().toISOString().slice(0, 10)}.\nItems:\n${items.map((it, i) => `${i}: ${it.label ?? it.name}`).join("\n")}` },
    ],
    schema: {
      type: "object",
      properties: {
        is_receipt: { type: "boolean" },
        dates: {
          type: "array",
          items: {
            type: "object",
            properties: { index: { type: "integer" }, use_by: { type: "string" } },
            required: ["index", "use_by"],
            additionalProperties: false,
          },
        },
      },
      required: ["is_receipt", "dates"],
      additionalProperties: false,
    },
    effort: "medium",
    maxTokens: 4000,
    participantId,
  }).catch((e) => {
    logError("label read", e);
    return null;
  });
  if (!answer) return null;
  return {
    isReceipt: answer.is_receipt,
    dates: answer.dates
      .filter((d) => items[d.index] && validDate(d.use_by))
      .map((d) => ({ id: items[d.index].id, use_by: validDate(d.use_by)! })),
  };
}
