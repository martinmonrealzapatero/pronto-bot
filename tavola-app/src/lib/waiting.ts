// A question Pronto asked by himself ("Still want these ideas?") is shown only in the chat, and the
// chat has no tab: his face on Home gets a dot until they open it, and the chat then shows the
// question even though every visit starts empty (1 Jan). Which one was seen is kept on this phone.
// Only what it reads of a message, so the server tests can use this file on its own.
type Msg = { id: number; at: string; quiet?: boolean; waits?: string };

const KEY = "pronto-seen-question";
export function unseen<M extends Msg>(items: M[], foods: number | null, seen: number): M[] {
  return items.filter((m) => !m.quiet && m.waits && m.id > seen && !(m.waits === "shop" && (foods ?? 0) > 3));
}
// In the chat: those, and the ones they saw in the last two days but haven't answered (an answer drops "waits").
export const openQuestions = <M extends Msg>(items: M[], foods: number | null, seen: number): M[] =>
  unseen(items, foods, 0).filter((m) => m.id > seen || Date.now() - new Date(m.at).getTime() < 2 * 86_400_000);
export const seenUpTo = (): number => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
export function saw(id: number) { try { if (id > seenUpTo()) localStorage.setItem(KEY, String(id)); } catch { /* shown again next time */ } }
