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
Give each item once, with its plain English name and its Italian name (an empty string if the same).
If the text is not about food, or you cannot tell what to avoid, set understood to false and return an empty list.`;

const SCHEMA = {
  type: "object",
  properties: {
    understood: { type: "boolean" },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: { english: { type: "string" }, italian: { type: "string" } },
        required: ["english", "italian"],
        additionalProperties: false,
      },
    },
  },
  required: ["understood", "ingredients"],
  additionalProperties: false,
};

// Splits "kiwi and stone fruit, mango" into ["kiwi", "stone fruit", "mango"].
export function typedPhrases(text: string): string[] {
  return text
    .toLowerCase()
    .split(/,|;|\/|\n|\band\b|\be\b|\bo\b|\bor\b/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length <= 40);
}

export async function addExclusions(participantId: string, kind: Kind, typed: string): Promise<Result> {
  let result: Result = "failed";
  let found: string[] = [];
  let english: string[] = [];
  try {
    const { main } = await models();
    const answer = await askJson<{ understood: boolean; ingredients: { english: string; italian: string }[] }>({
      purpose: "exclusions",
      model: main,
      system: SYSTEM,
      user: `Question: ${KIND_LABEL[kind]}\nText: ${typed}`,
      schema: SCHEMA,
      effort: "medium",
      maxTokens: 4000,
      participantId,
    });
    if (answer?.understood && answer.ingredients.length > 0) {
      result = "ok";
      found = answer.ingredients
        .flatMap((i) => [i.english, i.italian])
        .filter((s): s is string => !!s && s.trim().length > 0)
        .map((s) => s.toLowerCase().trim());
      english = answer.ingredients.map((i) => i.english.toLowerCase().trim()).filter((s) => s.length > 0);
    } else {
      result = "unclear";
    }
  } catch (e) {
    logError(`exclusions ${kind}`, e);
  }

  // Two lists per question: everything to match (English, Italian and the
  // typed phrases) and a shorter English-only list to show Martin.
  const stored = await readStored(participantId);
  const typedList = typedPhrases(typed);
  stored.match[kind] = [...new Set([...stored.match[kind], ...typedList, ...found])];
  stored.shown[kind] = [...new Set([...stored.shown[kind], ...typedList, ...english])];
  await sql`
    update signups set exclusions_other = ${await encrypt(JSON.stringify(stored))}
    where participant_id = ${participantId}`;
  return result;
}

async function readStored(participantId: string): Promise<{ match: Lists; shown: Lists }> {
  const [row] = await sql`select exclusions_other from signups where participant_id = ${participantId}`;
  const s = JSON.parse((await decrypt(row?.exclusions_other)) ?? "{}");
  // Earlier format (29 October, first tests): one list per question, no shown list.
  if (Array.isArray(s.allergy) || Array.isArray(s.diet)) {
    const old = { allergy: s.allergy ?? [], diet: s.diet ?? [] };
    return { match: old, shown: { allergy: [...old.allergy], diet: [...old.diet] } };
  }
  return {
    match: { allergy: s.match?.allergy ?? [], diet: s.match?.diet ?? [] },
    shown: { allergy: s.shown?.allergy ?? [], diet: s.shown?.diet ?? [] },
  };
}

// What the filter matches against, per question.
export async function exclusionsByKind(participantId: string): Promise<Lists> {
  return (await readStored(participantId)).match;
}

// The English-only list shown in Martin's approval message.
export async function shownByKind(participantId: string): Promise<Lists> {
  return (await readStored(participantId)).shown;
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
