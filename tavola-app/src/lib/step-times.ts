// The times inside a recipe step, in order (Martin, 28 Dec: a step with 1
// minute, then 5-6 minutes, then "the last 30 seconds" only had the 1-minute
// timer). Read in code from the step's own words, so kept recipes work too.
// Tests: tools/recipes/step-times.test.ts
export type Phase = { label: string; seconds: number };
export type Chain = { place: string; phases: Phase[] };
type Part = { place: string; text: string };

const TIME = /(\d+(?:[.,]\d+)?\s*½?|½)(?:\s*(?:–|-|to|or)\s*(\d+(?:[.,]\d+)?))?\s*-?\s*(?:more\s+|extra\s+|further\s+)?(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi;
const VERB = /^(?:add|bake|blanch|blend|blitz|boil|braise|bring|brown|char|chill|cook|cool|cover|crack|crisp|deglaze|drain|drop|fill|finish|flip|fold|fry|gently|grill|heat|keep|knead|leave|let|lay|marinate|melt|microwave|mix|pan-fry|place|poach|pour|press|put|reduce|reheat|rest|return|roast|roll|sauté|saute|sear|set|simmer|sizzle|slide|soak|soften|spread|stand|steam|steep|stew|stir|stir-fry|sweat|tip|toast|toss|turn|uncover|warm|whisk|wilt)\b/i;

const num = (s: string) => (/½/.test(s) ? 0.5 : 0) + (parseFloat(s.replace(",", ".")) || 0);
const unit = (u: string) => (/^h/i.test(u) ? 3600 : /^m/i.test(u) ? 60 : 1);

// "Heat half the oil in a pan on medium heat for" -> "Heat half the oil"
function labelOf(before: string): string {
  const t = before.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim()
    .replace(/(?:[\s,:]*\b(?:for|about|around|roughly|approximately|another|a further|the first|the last|the final|just|only|at least|usually|then|and))+$/i, "");
  // The shortest ending that starts with something to do.
  let best = "";
  for (const m of [0, ...[...t.matchAll(/(?:,|\bthen\b|:)\s*(?:and\s+)?(?:then\s+)?/gi)].map((x) => x.index! + x[0].length)]) {
    const rest = t.slice(m).trim();
    if (VERB.test(rest)) best = rest;
  }
  best = best.replace(/^gently\s+/i, "").replace(/\s+gently$/i, "").replace(/(?<!^stir)\s+(?:in|on|over|under|with|until|into|(?<!^leave\s)to|from|at|so|while|without|as|stirring|turning|covered)\b.*$/i, "").replace(/[\s,]+$/, "");
  if (best.length > 44) best = best.slice(0, 44).replace(/\s+\S*$/, "").replace(/\s+(?:and|the|a|of|or)$/i, "");
  return best.length < 4 ? "" : best[0].toUpperCase() + best.slice(1);
}

function phasesOf(text: string, title: string): Phase[] {
  const out: (Phase & { max: number })[] = [];
  for (const sentence of text.split(/(?<=[.!?;])\s+/)) {
    let from = 0, hour = false;
    for (const m of sentence.matchAll(TIME)) {
      const before = sentence.slice(from, m.index), after = sentence.slice(m.index! + m[0].length);
      const u = unit(m[3]);
      const low = Math.round(num(m[1]) * u), high = Math.max(low, Math.round((m[2] ? num(m[2]) : 0) * u));
      const prev = out[out.length - 1];
      const joined = from > 0;
      from = m.index! + m[0].length;
      // "30 seconds to 1 minute" is one time; so is "1 hour 30 minutes".
      if (joined && prev && /^\s*(?:to|or|–|-)\s*$/.test(before)) { prev.max = Math.max(prev.max, high); continue; }
      if (joined && prev && hour && /^\s*(?:and)?\s*$/.test(before)) { prev.seconds += low; prev.max += high; hour = false; continue; }
      hour = u === 3600;
      // Not something to wait for: "stirring every 2 minutes", "after 5 minutes".
      if (/\b(?:every|after|within|under|than|before|up to)\s+(?:about\s+)?$/i.test(before)) continue;
      if (out.length && /^\s*(?:in total|altogether|before)\b/i.test(after)) continue;
      if (low < 10 || low > 3 * 3600) continue;
      const label = labelOf(before) || (/\blast\b|\bfinal\b/i.test(before) ? "Last bit" : title);
      // "Cook 5-6 minutes ... the garlic for the last 30 seconds" happens inside the 5-6 minutes.
      if (prev && /\b(?:last|final)\s+(?:about\s+)?$/i.test(before) && prev.max > low) prev.seconds = Math.min(prev.seconds, prev.max - low);
      if (/^\s*(?:per|a|each|on each|on both|on either|for each)\s+sides?\b/i.test(after)) {
        out.push({ label: `${label}: first side`, seconds: low, max: high }, { label: "Turn it: other side", seconds: low, max: high });
      } else out.push({ label, seconds: low, max: high });
    }
  }
  return out.slice(0, 6).map(({ label, seconds }) => ({ label, seconds }));
}

// One chain per place: the sauce in the pan and the pasta in the pot run at the same time.
export function stepTimes(text: string, title = "", parts: Part[] = []): Chain[] {
  const places: Part[] = [];
  for (const p of parts.length ? parts : [{ place: "", text }]) {
    const same = places.find((x) => x.place === p.place);
    if (same) same.text += ` ${p.text}`; else places.push({ ...p });
  }
  return places.map((p) => ({ place: p.place, phases: phasesOf(p.text, title || "Timer") })).filter((c) => c.phases.length);
}

// The short line for "How it goes": the step's title, or its first few words (older recipes).
export function stepSummary(step: string, title?: string): string {
  if (title?.trim()) return title.trim();
  const first = step.replace(/\([^)]*\)/g, "").split(/[.;!?]|,\s|\s(?:for|until|on|over|so|while|about)\s/)[0].replace(/\s+/g, " ").trim();
  return first.length <= 48 ? first : `${first.slice(0, 48).replace(/\s+\S*$/, "").replace(/\s+(?:and|the|a|of|or|in|with|to)$/i, "")}…`;
}
