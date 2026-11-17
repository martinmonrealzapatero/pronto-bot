// What the person said about each food, read in code (Martin's real test,
// 17 Nov: "had the wings, opened the rocket, and opened the cherry tomatoes"
// took all three off). The model may sort the message; these words decide.
// Only an "opened" phrase is pulled out: the food stays, marked opened.

const OPENED = /\b(?:opened|open(?:ed)? up|started|cracked open|ho aperto|aperto|aperta|aperti|aperte|iniziato|iniziata)\b/i;
const ARTICLE = /^(?:the|a|an|my|some|our|un|una|uno|il|lo|la|le|i|gli|l'|del|della|dei|delle)\s+/i;
const CLAUSE = /\s*(?:,|;|\.|!|\band then\b|\bthen\b|\band\b|\be\b|\bpoi\b)\s*/i;

// The foods named right after an "opened" word, and the message without them.
export function openedFoods(text: string): { opened: string[]; rest: string } {
  const opened: string[] = [];
  const kept: string[] = [];
  // Split into clauses; a clause that starts with (or contains) "opened" names opened foods
  // until the next clause that has a verb of its own.
  const parts = text.split(CLAUSE).filter((s) => s.trim());
  let inOpened = false;
  for (const raw of parts) {
    const part = raw.trim();
    const m = part.match(OPENED);
    if (m) {
      inOpened = true;
      const food = part.slice((m.index ?? 0) + m[0].length).trim().replace(ARTICLE, "").replace(ARTICLE, "");
      const before = part.slice(0, m.index).trim();
      if (before && !/^(?:i|we|io|abbiamo|ho|have|i've|we've|just|also|anche|ieri|yesterday)$/i.test(before.replace(/\s+/g, " ").split(" ").pop() ?? "")) kept.push(before);
      if (food) opened.push(food);
      continue;
    }
    // "opened the rocket and the tomatoes": a bare food right after an opened clause is opened too.
    if (inOpened && !/\b(?:had|ate|eaten|finished|used|threw|thrown|made|cooked|bought|got|drank|mangiato|finito|buttato|cucinato|preso|bevuto|is|are|was|were|è|sono)\b/i.test(part)) {
      const food = part.replace(ARTICLE, "").replace(ARTICLE, "").trim();
      if (food && food.split(/\s+/).length <= 4) { opened.push(food); continue; }
    }
    inOpened = false;
    kept.push(part);
  }
  return { opened: opened.map((f) => f.replace(/[^\p{L}\p{N} '-]/gu, "").trim()).filter(Boolean), rest: kept.join(", ") };
}

// True when a food name (from the list or the model) matches one of the opened phrases.
export function isOpened(name: string, opened: string[]): boolean {
  const words = name.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2);
  return opened.some((o) => {
    const ow = o.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2);
    return ow.some((w) => words.some((x) => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5))));
  });
}
