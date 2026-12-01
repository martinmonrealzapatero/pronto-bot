// Reading a food's date from a photo of its pack (Martin, 1 Dec; report
// 4686e77b). The photo goes to Claude for this one call and is never stored;
// only the date comes back, and the person checks it before it's saved
// (the app's usual Save date). Privacy notice: "Photos of a pack's date".
import { askJson, models } from "./claude.ts";

const SYSTEM = `You read the use-by or best-before date printed on a food pack in a photo.
Return the date as YYYY-MM-DD. Italian and European packs write day first (11/12/26 is 11 December 2026; "da consumarsi entro" and "da consumarsi preferibilmente entro" introduce the date). If the year is missing, use the next time that day comes after today. If you can't read a date clearly, return an empty date. Never guess.`;

// A date that makes sense for a food in a fridge or cupboard: from 60 days ago
// to 2 years ahead (the same limits as typing a date in the app).
export function sensibleDate(date: string, now = Date.now()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const t = Date.parse(`${date}T12:00:00Z`);
  if (isNaN(t)) return "";
  const days = (t - now) / 86_400_000;
  return days < -60 || days > 730 ? "" : date;
}

export async function readPackDate(pid: string, mediaType: string, base64: string, food: string): Promise<string> {
  const { small } = await models();
  const out = await askJson<{ date: string }>({
    // Counted with receipt reading: the same kind of job (reading print in a photo).
    purpose: "receipt_read", model: small, system: SYSTEM,
    user: [
      { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
      { type: "text", text: `Today is ${new Date().toISOString().slice(0, 10)}. The food: ${food}.` },
    ],
    schema: { type: "object", properties: { date: { type: "string" } }, required: ["date"], additionalProperties: false },
    effort: "medium", maxTokens: 2000, participantId: pid,
  }).catch(() => null);
  return sensibleDate(out?.date ?? "");
}
