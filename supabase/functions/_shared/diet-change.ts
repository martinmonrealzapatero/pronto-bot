// Changing allergies or diet in chat ("I'm allergic to kiwi", "I eat fish
// again", "what allergies do you have for me?"). The main model reads the
// message only (never the saved list, the name or the code) and says what to
// add or remove; code matches it to the saved list, shows the change, and
// saves nothing until the person taps a button. Someone who didn't give
// allergy or diet consent at sign-up gives it with that tap, recorded with
// its time. The pending change waits encrypted, for 2 hours at most.
import { Buffer } from "node:buffer";
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { decrypt, encrypt } from "./crypto.ts";
import { escapeHtml, Keyboard, sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { clearState, setState } from "./receipt-flow.ts";
import { Entry, Ingredient, INGREDIENT, Kind, readEntries, saveEntries, toEntries } from "./exclusions.ts";
import { ALLERGEN_KEYS, ALLERGEN_LABEL, allergenKey, DIET_KEYS } from "./safety.ts";
import { T } from "./texts.ts";

const SYSTEM = `Someone using a meal-suggestion app tells us about their food allergies, intolerances or diet. Read their message and say what changes.
- add: each thing they now want left out of their meals. kind is "allergy" for allergies and intolerances, "diet" for a dietary pattern or foods avoided by choice or religion.
  group: if it is exactly one of these allergen groups, its key: ${ALLERGEN_KEYS.join(", ")}; or exactly one of these diets: ${DIET_KEYS.join(", ")}. Otherwise an empty string.
  label: a short plain English name for it (for example "kiwi", "vegetarian").
  ingredients: only when group is empty, the food itself and the ingredients made from it, or the members of a group they named (for example "stone fruit": peach, apricot, plum, cherry, nectarine), each with its English and Italian name (an empty string if the same) and named set to the label. Never add cross-reactions or "often related" foods: that is a medical judgement and not your job.
- remove: each thing they no longer need left out, with group and label as above.
- remove_all: true only if they want all their allergy and diet information removed or deleted.
- show_only: true if they only ask what is saved.
- understood: false if you cannot tell what they want.`;

const ITEM = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["allergy", "diet"] },
    group: { type: "string", enum: [...ALLERGEN_KEYS, ...DIET_KEYS, ""] },
    label: { type: "string" },
    ingredients: { type: "array", items: INGREDIENT },
  },
  required: ["kind", "group", "label", "ingredients"],
  additionalProperties: false,
};

const SCHEMA = {
  type: "object",
  properties: {
    understood: { type: "boolean" },
    show_only: { type: "boolean" },
    remove_all: { type: "boolean" },
    add: { type: "array", items: ITEM },
    remove: { type: "array", items: ITEM },
  },
  required: ["understood", "show_only", "remove_all", "add", "remove"],
  additionalProperties: false,
};

type Item = { kind: Kind; group: string; label: string; ingredients: Ingredient[] };
type Parsed = { understood: boolean; show_only: boolean; remove_all: boolean; add: Item[]; remove: Item[] };

// What is saved, as one list: ticked or added allergen groups, diets, and
// the other foods named.
type Saved = {
  consent: Record<Kind, boolean>;
  allergens: string[]; // as stored: form text ("Peanuts") or a key ("peanuts")
  diets: string[];
  entries: Entry[];
};

async function readSaved(pid: string): Promise<Saved | null> {
  const [s] = await sql`
    select consent_allergy, allergies, consent_diet, diet_pattern from signups where participant_id = ${pid}`;
  if (!s) return null;
  return {
    consent: { allergy: s.consent_allergy, diet: s.consent_diet },
    allergens: s.consent_allergy ? JSON.parse((await decrypt(s.allergies)) ?? "[]") : [],
    diets: s.consent_diet ? JSON.parse((await decrypt(s.diet_pattern)) ?? "[]") : [],
    entries: await readEntries(pid),
  };
}

const allergenName = (t: string) => ALLERGEN_LABEL[allergenKey(t) ?? ""] ?? t.toLowerCase();

export function savedLines(s: Saved): string[] {
  const allergy = [...s.allergens.map(allergenName), ...s.entries.filter((e) => e.kind === "allergy").map((e) => e.label)];
  const diet = [...s.diets.map((d) => d.toLowerCase()), ...s.entries.filter((e) => e.kind === "diet").map((e) => e.label)];
  const lines: string[] = [];
  if (allergy.length) lines.push(T.dietAllergyLine(escapeHtml(allergy.join(", "))));
  if (diet.length) lines.push(T.dietDietLine(escapeHtml(diet.join(", "))));
  return lines;
}

// Which saved things a "remove" points at: the same group, or a label that
// contains the word (or the other way round).
export function matchRemovals(s: Saved, remove: Item[]) {
  const allergens = new Set<string>();
  const diets = new Set<string>();
  const entries = new Set<number>();
  const missing: string[] = [];
  const same = (a: string, b: string) => {
    const x = a.toLowerCase().trim();
    const y = b.toLowerCase().trim();
    return !!x && !!y && (x.includes(y) || y.includes(x));
  };
  for (const r of remove) {
    let found = false;
    for (const a of s.allergens) {
      if ((r.group && allergenKey(a) === r.group) || same(allergenName(a), r.label)) allergens.add(a), found = true;
    }
    for (const d of s.diets) if ((r.group && d.toLowerCase() === r.group) || same(d, r.label)) diets.add(d), found = true;
    s.entries.forEach((e, n) => {
      if (same(e.label, r.label) || e.shown.some((w) => same(w, r.label))) entries.add(n), found = true;
    });
    if (!found) missing.push(r.label);
  }
  return { allergens: [...allergens], diets: [...diets], entries: [...entries], missing };
}

type Pending = {
  add: Item[];
  remove: { allergens: string[]; diets: string[]; entries: number[] };
  removeAll: boolean;
  consent: Kind[]; // kinds the tap gives consent for
};

async function savePending(pid: string, pending: Pending) {
  const box = await encrypt(JSON.stringify(pending));
  await setState(pid, `diet_confirm:${Buffer.from(box!).toString("base64")}`);
}

async function readPending(pid: string): Promise<Pending | null> {
  const [st] = await sql`
    select waiting_for from conversation_state where participant_id = ${pid} and expires_at > now()`;
  if (!st?.waiting_for?.startsWith("diet_confirm:")) return null;
  const plain = await decrypt(Buffer.from(st.waiting_for.slice("diet_confirm:".length), "base64")).catch(() => null);
  return plain ? JSON.parse(plain) : null;
}

function confirmButtons(consent: boolean, removeAll = false): Keyboard {
  const ok = removeAll ? T.dietRemoveAll : consent ? T.dietAgree : T.dietSave;
  return [[{ text: ok, callback_data: "al:ok" }, { text: T.dietCancel, callback_data: "al:no" }]];
}

// A message the router sorted as an allergy or diet change.
export async function dietChange(pid: string, chatId: number, text: string) {
  const saved = await readSaved(pid);
  if (!saved) return sendMessage(chatId, T.unrelated);
  const { main } = await models();
  const parsed = await askJson<Parsed>({
    purpose: "exclusions",
    model: main,
    system: SYSTEM,
    user: text,
    schema: SCHEMA,
    effort: "medium",
    maxTokens: 4000,
    participantId: pid,
  }).catch((e) => {
    logError("diet change", e);
    return null;
  });
  if (!parsed) return sendMessage(chatId, T.dietFailed);
  await logEvent(pid, "diet_change_asked", {
    adds: parsed.add.length, removes: parsed.remove.length, remove_all: parsed.remove_all, show: parsed.show_only,
  });

  const lines = savedLines(saved);
  if (parsed.show_only || !parsed.understood || (!parsed.add.length && !parsed.remove.length && !parsed.remove_all)) {
    const intro = parsed.understood ? "" : `${T.dietUnclear}\n\n`;
    const list = lines.length ? `${T.dietListTitle}\n${lines.join("\n")}` : T.dietNone;
    return sendMessage(chatId, `${intro}${list}\n\n${T.dietHowTo}`, undefined, true);
  }

  if (parsed.remove_all) {
    if (!lines.length) return sendMessage(chatId, T.dietNone);
    await savePending(pid, { add: [], remove: { allergens: [], diets: [], entries: [] }, removeAll: true, consent: [] });
    return sendMessage(chatId, `${T.dietRemoveAllAsk}\n\n${lines.join("\n")}`, confirmButtons(false, true), true);
  }

  const removal = matchRemovals(saved, parsed.remove);
  const add = parsed.add.filter((a) => a.label.trim()).slice(0, 10);
  const consent = [...new Set(add.map((a) => a.kind))].filter((k) => !saved.consent[k]);
  const removedNames = [
    ...removal.allergens.map(allergenName), ...removal.diets.map((d) => d.toLowerCase()),
    ...removal.entries.map((n) => saved.entries[n].label),
  ];
  const parts: string[] = [];
  if (add.length) parts.push(T.dietConfirmAdd(escapeHtml(add.map((a) => a.label.toLowerCase()).join(", "))));
  if (removedNames.length) parts.push(T.dietConfirmRemove(escapeHtml(removedNames.join(", "))));
  if (removal.missing.length) parts.push(T.dietNotOnList(escapeHtml(removal.missing.join(", "))));
  if (!add.length && !removedNames.length) return sendMessage(chatId, parts.join("\n"), undefined, true);
  if (consent.length) parts.push("", T.dietConsent);
  await savePending(pid, {
    add, remove: { allergens: removal.allergens, diets: removal.diets, entries: removal.entries }, removeAll: false, consent,
  });
  return sendMessage(chatId, parts.join("\n"), confirmButtons(consent.length > 0), true);
}

// [Save] / [I agree, save it] / [Remove all] or [Cancel].
export async function dietConfirm(pid: string, choice: string): Promise<string> {
  const pending = await readPending(pid);
  if (!pending) return T.dietExpired;
  await clearState(pid);
  if (choice !== "ok") {
    await logEvent(pid, "diet_change_cancelled");
    return T.dietCancelled;
  }

  if (pending.removeAll) {
    // Withdrawing consent: the answers and the ingredient list are deleted.
    await sql`
      update signups set consent_allergy = false, allergies = null, allergies_other = null,
        consent_diet = false, diet_pattern = null, diet_other = null, exclusions_other = null
      where participant_id = ${pid}`;
    await logEvent(pid, "diet_withdrawn");
    return T.dietRemovedAll;
  }

  const saved = await readSaved(pid);
  if (!saved) return T.dietExpired;
  const consent = { ...saved.consent };
  for (const k of pending.consent) {
    consent[k] = true;
    await logEvent(pid, "consent_given", { kind: k, via: "chat" });
  }
  let allergens = saved.allergens.filter((a) => !pending.remove.allergens.includes(a));
  let diets = saved.diets.filter((d) => !pending.remove.diets.includes(d));
  const removedKinds = new Set(pending.remove.entries.map((n) => saved.entries[n]?.kind).filter(Boolean));
  let entries = saved.entries.filter((_, n) => !pending.remove.entries.includes(n));
  for (const a of pending.add) {
    if (ALLERGEN_KEYS.includes(a.group)) {
      if (!allergens.some((x) => allergenKey(x) === a.group)) allergens = [...allergens, a.group];
    } else if (DIET_KEYS.includes(a.group)) {
      if (!diets.some((x) => x.toLowerCase() === a.group)) diets = [...diets, a.group];
    } else {
      entries = [...entries, ...toEntries(a.kind, a.ingredients, [a.label])];
    }
  }
  await sql`
    update signups set
      consent_allergy = ${consent.allergy},
      allergies = ${consent.allergy && allergens.length ? await encrypt(JSON.stringify(allergens)) : null},
      consent_diet = ${consent.diet},
      diet_pattern = ${consent.diet && diets.length ? await encrypt(JSON.stringify(diets)) : null}
    where participant_id = ${pid}`;
  // A removed "Other" food is also dropped from the typed sign-up answer, so
  // it can't come back.
  if (removedKinds.has("allergy")) await sql`update signups set allergies_other = null where participant_id = ${pid}`;
  if (removedKinds.has("diet")) await sql`update signups set diet_other = null where participant_id = ${pid}`;
  await saveEntries(pid, entries.filter((e) => consent[e.kind]));
  await logEvent(pid, "diet_change_saved", {
    added: pending.add.length,
    removed: pending.remove.allergens.length + pending.remove.diets.length + pending.remove.entries.length,
    consent: pending.consent.length > 0,
  });
  const after = await readSaved(pid);
  const lines = after ? savedLines(after) : [];
  return `${T.dietSaved}\n\n${lines.length ? `${T.dietListTitle}\n${lines.join("\n")}` : T.dietNone}`;
}
