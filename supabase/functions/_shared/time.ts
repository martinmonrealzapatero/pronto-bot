// Time in a person's own time zone.
import { askJson, models } from "./claude.ts";
import { logError } from "./log.ts";

// A typed place ("London", "new york", "Madrid") to a time zone name.
// Code first; the small model only if the code can't tell.
export async function zoneForPlace(pid: string, place: string): Promise<string | null> {
  const zones: string[] = (Intl as any).supportedValuesOf?.("timeZone") ?? [];
  const wanted = place.toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  const byCode = zones.find((z) => z.toLowerCase().split("/").pop() === wanted);
  if (byCode) return byCode;
  const { small } = await models();
  const answer = await askJson<{ time_zone: string }>({
    purpose: "classify",
    model: small,
    system: "Give the IANA time zone name for the place the user names, for example Europe/Rome. If you cannot tell, answer an empty string.",
    user: place,
    schema: {
      type: "object",
      properties: { time_zone: { type: "string" } },
      required: ["time_zone"],
      additionalProperties: false,
    },
    effort: "low",
    maxTokens: 1000,
    participantId: pid,
  }).catch((e) => {
    logError("time zone", e);
    return null;
  });
  return answer && zones.includes(answer.time_zone) ? answer.time_zone : null;
}

// Minutes since midnight, for example 17:30 is 1050.
export function localMinutes(timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  const m = Number(parts.find((p) => p.type === "minute")?.value);
  return h * 60 + m;
}

// Nothing scheduled is sent between 21:30 and 10:00 (scripts: quiet hours).
export function inQuietHours(timeZone: string): boolean {
  const minutes = localMinutes(timeZone);
  return minutes >= 21 * 60 + 30 || minutes < 10 * 60;
}
