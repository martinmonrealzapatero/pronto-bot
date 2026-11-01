// Turns a typed "Other" allergy or diet answer into a list of ingredients
// to exclude. Only the typed words and which question they answer are sent
// to Claude: no name, code, ticked options or other answers. Each typed
// phrase is also kept as a backup, in case the model misses it or the call
// fails. The lists are stored encrypted, one per question.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { decrypt, encrypt } from "./crypto.ts";
import { logError } from "./log.ts";

export type Kind = "allergy" | "diet";
export type Result = "ok" | "unclear" | "failed";
type Lists = Record<Kind, string[]>;

export const KIND_LABEL: Record<Kind, string> = {
  allergy: "allergy or intolerance",
  diet: "dietary pattern",
};

const SYSTEM = `You help a meal-suggestion app leave out foods a person has told us to avoid.
The input says which question the person answered (an allergy or intolerance, or a dietary pattern) and the short text they wrote.
List only what the person named:
- the food itself and the ingredients made from it (for example "kiwi": kiwi, kiwi juice, kiwi purée);
- if they named a group, its members (for example "stone fruit": peach, apricot, plum, cherry, nectarine; "shellfish": shrimp, prawn, crab, lobster);
- for a dietary pattern, the ingredients that pattern excludes (for example "no pork": pork, ham, bacon, prosciutto, guanciale, pancetta, salami, lard).
Never add foods the person did not name, such as cross-reactions or foods that are "often related". That is a medical judgement and not your job.
Give each item once, with its plain English name and its Italian name (an empty string if the same), and in named the short thing the person named that it comes from (for example "kiwi" or "stone fruit").
If they name only part of a broad group without saying which ("some fruits make my mouth itch", "certain nuts"), set vague_group to that group in plural ("fruits", "nuts"), understood to false and return an empty list. Otherwise vague_group is an empty string.
If the text is not about food, or you cannot tell what to avoid, set understood to false and return an empty list.`;

export const INGREDIENT = {
  type: "object",
  properties: { named: { type: "string" }, english: { type: "string" }, italian: { type: "string" } },
  required: ["named", "english", "italian"],
  additionalProperties: false,
};

const SCHEMA = {
  type: "object",
  properties: {
    understood: { type: "boolean" },
    vague_group: { type: "string" },
    ingredients: { type: "array", items: INGREDIENT },
  },
  required: ["understood", "vague_group", "ingredients"],
  additionalProperties: false,
};

export type Ingredient = { named: string; english: string; italian: string };

// One thing the person named ("kiwi", "stone fruit"), with every word the
// filter matches for it and the English names shown to people. Kept per
// thing, so it can be removed on its own later.
export type Entry = { kind: Kind; label: string; shown: string[]; words: string[] };

// Splits "kiwi and stone fruit, mango" into ["kiwi", "stone fruit", "mango"].
export function typedPhrases(text: string): string[] {
  return text
    .toLowerCase()
    .split(/,|;|\/|\n|\band\b|\be\b|\bo\b|\bor\b/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length <= 40);
}

// Groups the model's ingredients by what the person named. Each typed
// phrase is kept as a word too, in case the model missed it.
export function toEntries(kind: Kind, ingredients: Ingredient[], phrases: string[]): Entry[] {
  const clean = (x: string) => x.toLowerCase().trim();
  const entries: Entry[] = [];
  const entryFor = (label: string) => {
    let e = entries.find((x) => x.label === label);
    if (!e) entries.push(e = { kind, label, shown: [], words: [] });
    return e;
  };
  for (const ph of phrases) entryFor(clean(ph)).words.push(clean(ph));
  for (const i of ingredients) {
    const named = clean(i.named || i.english);
    if (!named) continue;
    // Attach to the typed phrase it came from when they overlap.
    const label = entries.find((e) => e.label.includes(named) || named.includes(e.label))?.label ?? named;
    const e = entryFor(label);
    for (const w of [i.english, i.italian].map(clean).filter(Boolean)) if (!e.words.includes(w)) e.words.push(w);
    const en = clean(i.english);
    if (en && !e.shown.includes(en)) e.shown.push(en);
  }
  for (const e of entries) if (!e.shown.length) e.shown.push(e.label);
  return entries;
}

// With ask: an answer naming only part of a group ("some fruits") saves
// nothing and returns "vague", with the group in ask.group, so Pronto can ask
// which ones (Martin, 2 November: no health reply for this at setup).
export async function addExclusions(
  participantId: string, kind: Kind, typed: string, ask?: { group?: string },
): Promise<Result | "vague"> {
  let result: Result = "failed";
  let ingredients: Ingredient[] = [];
  try {
    const { main } = await models();
    const answer = await askJson<{ understood: boolean; vague_group: string; ingredients: Ingredient[] }>({
      purpose: "exclusions",
      model: main,
      system: SYSTEM,
      user: `Question: ${KIND_LABEL[kind]}\nText: ${typed}`,
      schema: SCHEMA,
      effort: "medium",
      maxTokens: 4000,
      participantId,
    });
    const group = (answer?.vague_group ?? "").toLowerCase().replace(/[^\p{L} ]/gu, "").trim().slice(0, 30);
    if (ask && group && !answer?.ingredients.length) {
      ask.group = group;
      return "vague";
    }
    if (answer?.understood && answer.ingredients.length > 0) {
      result = "ok";
      ingredients = answer.ingredients;
    } else {
      result = "unclear";
    }
  } catch (e) {
    logError(`exclusions ${kind}`, e);
  }
  await saveEntries(participantId, [...(await readEntries(participantId)), ...toEntries(kind, ingredients, typedPhrases(typed))]);
  return result;
}

// Merges entries with the same kind and label.
function merge(entries: Entry[]): Entry[] {
  const out: Entry[] = [];
  for (const e of entries) {
    const m = out.find((x) => x.kind === e.kind && x.label === e.label);
    if (!m) out.push({ ...e, shown: [...new Set(e.shown)], words: [...new Set(e.words)] });
    else {
      m.shown = [...new Set([...m.shown, ...e.shown])];
      m.words = [...new Set([...m.words, ...e.words])];
    }
  }
  return out;
}

export async function saveEntries(participantId: string, entries: Entry[]) {
  const merged = merge(entries);
  await sql`
    update signups set exclusions_other = ${merged.length ? await encrypt(JSON.stringify({ entries: merged })) : null}
    where participant_id = ${participantId}`;
}

export async function readEntries(participantId: string): Promise<Entry[]> {
  const [row] = await sql`select exclusions_other from signups where participant_id = ${participantId}`;
  const s = JSON.parse((await decrypt(row?.exclusions_other)) ?? "{}");
  if (Array.isArray(s.entries)) return s.entries;
  // Earlier formats (29–31 October, test accounts only): one entry per
  // question, so it can still be removed as a whole.
  const old: Entry[] = [];
  for (const kind of ["allergy", "diet"] as Kind[]) {
    const match: string[] = s.match?.[kind] ?? s[kind] ?? [];
    const shown: string[] = s.shown?.[kind] ?? match;
    if (match.length) old.push({ kind, label: shown.slice(0, 3).join(", "), shown, words: match });
  }
  return old;
}

// What the filter matches against, per question.
export async function exclusionsByKind(participantId: string): Promise<Lists> {
  const entries = await readEntries(participantId);
  const by = (k: Kind) => [...new Set(entries.filter((e) => e.kind === k).flatMap((e) => e.words))];
  return { allergy: by("allergy"), diet: by("diet") };
}

// The English-only list shown in Martin's approval message.
export async function shownByKind(participantId: string): Promise<Lists> {
  const entries = await readEntries(participantId);
  const by = (k: Kind) => [...new Set(entries.filter((e) => e.kind === k).flatMap((e) => e.shown))];
  return { allergy: by("allergy"), diet: by("diet") };
}

// Everything the filter must avoid, from both questions.
export async function exclusionsList(participantId: string): Promise<string[]> {
  const lists = await exclusionsByKind(participantId);
  return [...new Set([...lists.allergy, ...lists.diet])];
}

// The typed "Other" answers as saved at sign-up (decrypted in memory only).
export async function typedAnswers(participantId: string): Promise<Partial<Record<Kind, string>>> {
  const [row] = await sql`
    select consent_allergy, allergies_other, consent_diet, diet_other
    from signups where participant_id = ${participantId}`;
  if (!row) return {};
  const out: Partial<Record<Kind, string>> = {};
  const allergy = row.consent_allergy ? await decrypt(row.allergies_other) : null;
  const diet = row.consent_diet ? await decrypt(row.diet_other) : null;
  if (allergy) out.allergy = allergy;
  if (diet) out.diet = diet;
  return out;
}
