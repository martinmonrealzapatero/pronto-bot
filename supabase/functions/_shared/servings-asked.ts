// How many people eat, in their own words ("cooking for 3 tonight", "two friends are coming",
// "siamo in 4"), for the dishes they ask for now; the number in their profile stays
// (Martin, 26 Dec). Pure: tested in tests/ideas-26dec.test.ts.
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8 };
const N = `(\\d{1,2}|${Object.keys(WORDS).join("|")})`;
const num = (s: string) => /^\d/.test(s) ? Number(s) : WORDS[s];
const PEOPLE = "(?:people|persons?|of us|adults|guests|diners|persone)";
const GUESTS = "(?:friends?|guests?|people|kids|children|colleagues|flatmates|amici|ospiti)";
const NOT = "(?!\\s*(?:[-:.]\\s*\\d|-|€|%|(?:to|or|hours?|hrs?|h|mins?|minutes?|days?|nights?|weeks?|euros?|g|kg|eggs?|times|meals|dishes|ideas|giorni|ore|minuti)\\b))";
export const MAX_EATING = 12;

export function servingsAsked(text: string, usual = 1): number | undefined {
  const t = text.toLowerCase().replace(/[’]/g, "'")
    .replace(/\bnot (?:for )?\w+(?: people)?\b(?=\s*[,.;]|\s+but|\s+just)/g, " "); // "not for 4, just for 2"
  const ok = (n: number | undefined) => (n && n >= 1 && n <= MAX_EATING ? n : undefined);
  const first = (re: string) => { const m = t.match(new RegExp(re)); return m ? num(m[1]) : undefined; };
  // Guests on top of the usual number ("2 friends are coming").
  const extra = first(`\\b${N}\\s+(?:more\\s+)?${GUESTS}\\s+(?:are\\s+|is\\s+)?(?:coming|joining|over|visiting|a cena)`);
  if (extra) return ok(usual + extra);
  // "4 adults and 2 kids"
  const both = t.match(new RegExp(`\\b${N}\\s+${PEOPLE}\\s+(?:and|e|\\+|&)\\s+${N}\\s+(?:kids?|children|child|bambini|toddlers?)\\b`));
  if (both) return ok(num(both[1]) + num(both[2]));
  return ok(first(`\\b(?:for|serves?|feeds?|per)\\s+${N}\\b${NOT}`) ?? first(`\\b(?:we are|we're|we'll be|siamo(?: in)?|saremo(?: in)?)\\s+${N}\\b${NOT}`)
    ?? first(`\\b${N}\\s+${PEOPLE}\\b`) ?? (/\b(?:just|only) (?:for )?me\b(?!\s+(?:and|&|\+))|\bsolo per me\b|\bon my own\b/.test(t) ? 1 : undefined));
}
