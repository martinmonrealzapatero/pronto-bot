// Dates people type next to a food ("ham 20/12"). Martin, 27 Dec: a date still to come is the expiry
// date; one that has passed can also be the day they bought it, so Pronto asks (date-ask.ts).
// Pure: tested in tests/typed-dates.test.ts. Day first, as in Italy; without a year, the nearest one.
// segment: the part the date stood in; shared: foods joined to it by "and" ("milk and yoghurt 20/12").
export type TypedDate = { iso: string; kind: "expiry" | "bought" | null; segment: string; shared: string };

const MONTHS = ["jan|january|gen|gennaio", "feb|february|febbraio", "mar|march|marzo", "apr|april|aprile", "may|mag|maggio", "jun|june|giu|giugno", "jul|july|lug|luglio",
  "aug|august|ago|agosto", "sep|sept|september|set|settembre", "oct|october|ott|ottobre", "nov|november|novembre", "dec|december|dic|dicembre"];
const NAMES = MONTHS.join("|");
const D = "(\\d{1,2})(?:st|nd|rd|th)?";
// What makes a number an amount, a price or a time.
const UNIT = "\\s*(?:%|€|(?:kg|kilos?|l|lt|lit\\p{L}*|ml|cl|dl|g|gr|grams?|chil\\p{L}*|lbs?|oz|pounds?|euros?|am|pm)(?!\\p{L}))";
const YEAR = "(?:[\\s,/.-]{1,2}(20\\d\\d|2\\d))?(?!\\d)";
const DATE = new RegExp([
  `(?<![\\d.,/])(\\d{1,2})[/](\\d{1,2})(?:/(20\\d\\d|\\d\\d))?(?![\\d/])`,
  `(?<![\\d.,/-]|€ ?|(?<!\\p{L})(?:at|alle|ore) )(\\d{1,2})([.-])(\\d{1,2})(?:[.-](20\\d\\d|\\d\\d))?(?![\\d.-]|${UNIT})`,
  `(?<!\\d)${D}\\s+(?:of\\s+)?(${NAMES})(?!\\p{L})\\.?${YEAR}`,
  `(?<!\\p{L})(${NAMES})\\.?\\s+${D}(?!\\p{L}|\\s*(?:x|g|kg|ml|packs?|pieces?)(?!\\p{L}))${YEAR}`,
].join("|"), "giu");

const EXPIRY = /(?<!\p{L})(?:use[- ]?by|best[- ]before|best by|bbe?|exp|expir\p{L}*|goes off|go off|going off|good (?:until|till|to)|until|till|scad\p{L}*|entro)(?!\p{L})/iu;
const BOUGHT = /(?<!\p{L})(?:bought|purchased|comprat[oaie]|acquistat[oaie]|purchase date)(?!\p{L})/iu;
// Words that only lead up to a date: they go with it.
const LEAD = /(?:(?<!\p{L})(?:(?:that|which|it|they|e|che)\s+)?(?:use[- ]?by|best[- ]before|best by|bbe?|exp|expir\p{L}*|goes off|go off|going off|good (?:until|till|to)|until|till|scad\p{L}*|entro|bought|purchased|comprat[oaie]|acquistat[oaie]|purchase|end|date|dated|data|from|on|by|is|the|of|il|dal|del|lo)[\s:.]*|[\s(:–-]+)+$/iu;

const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 86400000;
export const daysUntil = (iso: string, today: string): number => Math.round(day(iso) - day(today));

function read(d: number, m: number, y: number | null, today: string): string | null {
  const at = (yy: number) => {
    const t = new Date(Date.UTC(yy, m - 1, d, 12));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
  };
  if (m < 1 || m > 12 || d < 1) return null;
  if (y !== null) { const iso = at(y < 100 ? 2000 + y : y); return iso && Math.abs(daysUntil(iso, today)) < 1500 ? iso : null; }
  const now = Number(today.slice(0, 4));
  return [now - 1, now, now + 1].map(at).filter((x): x is string => !!x)
    .sort((a, b) => Math.abs(daysUntil(a, today)) - Math.abs(daysUntil(b, today)))[0] ?? null;
}

// The sentence without its dates, and which part each date stood in.
export function takeDates(said: string, today: string): { text: string; dates: TypedDate[] } {
  const dates: TypedDate[] = [];
  let last = "", bought = false;
  const dated = new Set<number>();
  // Parts end at a comma, a new line or "and"; a date without a food of its own goes with the part before it.
  const parts = said.replace(/(^|[\s,;])(1\/[234]|[23]\/4|2\/3)(?=\s+(?!best|use|exp|scad)\p{L})/giu, "$1half").split(/([,;\n]+|\s+(?:and|e|ed|plus|&|\+)\s+)/i);
  const out = parts.map((part, i) => {
    if (i % 2) return part;
    let text = part, found = false;
    for (const m of [...part.matchAll(DATE)].reverse()) {
      const g = m.slice(1), n = (k: number) => Number(g[k]);
      const month = (w: string) => MONTHS.findIndex((x) => x.split("|").includes(w.toLowerCase())) + 1;
      const [d, mo, y] = g[0] !== undefined ? [n(0), n(1), g[2]] : g[3] !== undefined ? [n(3), n(5), g[6]] : g[7] !== undefined ? [n(7), month(g[8]), g[9]] : [n(11), month(g[10]), g[12]];
      // "18.12" and "20-12" are dates; "1.5" and "2-3 carrots" are amounts, unless a word says otherwise.
      if (g[3] !== undefined && g[6] === undefined) {
        const two = /^\d\d$/.test(g[3]) && /^\d\d$/.test(g[5]), told = LEAD.test(part.slice(0, m.index)) && /\p{L}/u.test(part.slice(0, m.index).match(LEAD)![0]);
        const amount = g[4] === "-" && d <= mo && /^\s*\p{L}/u.test(part.slice(m.index! + m[0].length));
        if (amount || !(two || told || (g[4] === "-" && (d > mo && d > 6)))) continue;
      }
      const year = y === undefined ? null : Number(y);
      // 12/20 can only be written month first.
      const iso = read(d, mo, year, today) ?? (g[0] !== undefined && mo > 12 ? read(mo, d, year, today) : null);
      if (!iso) continue;
      const before = text.slice(0, m.index), lead = before.match(LEAD)?.[0] ?? "";
      const rest = text.slice(m.index! + m[0].length).replace(/^\s*\)/, "");
      const about = `${before} ${rest}`;
      const kind = EXPIRY.test(about) ? "expiry" as const : BOUGHT.test(about) ? "bought" as const : null;
      if (kind === "bought") bought = true;
      text = `${before.slice(0, before.length - lead.length)} ${rest.replace(/^\s*(?:\(?(?:expiry|expiration|use by|best before|purchase|scadenza)(?: date)?\)?)/i, "")}`;
      const own = /\p{L}{3,}/u.test(text.replace(/\b(?:the|and|also|have|got|it|which|that|expires?)\b/gi, ""));
      // Joined by "and", without a date of their own.
      let shared = "";
      for (let k = own ? i - 1 : -1; k > 0 && !/[,;\n]/.test(parts[k]) && !dated.has(k - 1); k -= 2) shared += ` ${parts[k - 1]}`;
      dates.unshift({ iso, kind, segment: own ? text.trim() : last, shared });
      dated.add(i);
      found = true;
    }
    if (/\p{L}{3,}/u.test(text)) last = text.trim();
    return found ? text : part;
  });
  if (!dates.length) return { text: out.join(""), dates };
  let text = out.join("").replace(/[ \t]{2,}/g, " ").replace(/\s+([,;.!?])/g, "$1").replace(/([,;])(?:\s*[,;])+/g, "$1").trim();
  // "I bought ham on 20/12": they have it.
  if (bought) text = text.replace(/\b(i|we)(?:'ve| have)? (?:bought|purchased)\b/gi, "$1 have").replace(/\bho comprato\b/gi, "ho");
  return { text, dates };
}

// The date that goes with this food, if they typed one.
// others: every food in the sentence, so "chicken stock 18/12 and chicken" dates only the stock.
export function dateOf(name: string, dates: TypedDate[], others: string[] = []): TypedDate | null {
  const wordsOf = (x: string) => x.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2).map((w) => w.replace(/(es|s)$/, ""));
  const words = wordsOf(name);
  const has = (part: string, ws: string[]) => ws.some((w) => part.toLowerCase().includes(w));
  const longer = others.filter((o) => o.toLowerCase() !== name.toLowerCase() && wordsOf(o).length > words.length && words.every((w) => wordsOf(o).includes(w)));
  return dates.find((d) => has(d.segment, words) && !longer.some((o) => wordsOf(o).every((w) => d.segment.toLowerCase().includes(w))))
    // Dry food keeps for months: "rice and ham 20/12" is about the ham.
    ?? (KEEPS.test(name.trim()) ? null : dates.find((d) => has(d.shared, words)) ?? null);
}
const KEEPS = /(?:^|\s)(rice|pasta|spaghetti|penne|fusilli|flour|sugar|salt|oats?|lentils?|noodles?|couscous|quinoa|bulgur|riso|farina|zucchero|sale)$/i;
// What to do with it: the expiry date, the day it was bought, or ask which.
export const meaning = (d: Pick<TypedDate, "iso" | "kind">, today: string): "expiry" | "bought" | "ask" =>
  d.iso > today ? "expiry" : d.kind ?? "ask";
