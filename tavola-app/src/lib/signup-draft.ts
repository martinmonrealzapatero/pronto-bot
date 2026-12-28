// Leaving sign-up halfway no longer loses the answers (Martin, 26 Dec): the step and the everyday
// answers wait on this phone, for this account only, for 14 days or until sign-up is done.
// Never kept here: diet, allergies, foods they don't eat and the consent. Those are asked again.
import { supabase } from "./api";

export const PRIVATE = ["diet", "typed", "dislikes", "spicy", "allergic", "allergies", "health_consent"];
const DAYS = 14;
// signup5: the five questions of 28 Dec (a draft of the older eight would open on the wrong one).
type Saved = { step: number; a: Record<string, unknown>; at: number };

async function key() {
  const id = await supabase.auth.getSession().then((s) => s.data.session?.user.id).catch(() => null);
  return `tavola_signup5_${id ?? "me"}`;
}
export function withoutPrivate(a: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(a).filter(([k]) => !PRIVATE.includes(k)));
}
export async function saveDraft(step: number, a: Record<string, unknown>) {
  try { globalThis.localStorage?.setItem(await key(), JSON.stringify({ step, a: withoutPrivate(a), at: Date.now() } satisfies Saved)); } catch { /* no storage */ }
}
export async function readDraft(): Promise<Saved | null> {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(await key()) ?? "null") as Saved | null;
    if (v && !(Date.now() - v.at < DAYS * 86400000)) { await clearDraft(); return null; }
    if (!v || !Number.isInteger(v.step)) return null;
    return { ...v, a: withoutPrivate(v.a ?? {}) };
  } catch { return null; }
}
export async function clearDraft() {
  try { globalThis.localStorage?.removeItem(await key()); } catch { /* no storage */ }
}
