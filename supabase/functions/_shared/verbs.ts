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

// Thrown away, not eaten (Martin, 23 Nov: finished and thrown away are two
// different things, and only food eaten counts as saved). Read in code, the
// same way as "opened": the foods named in a clause with a throwing-away word,
// plus bare foods right after it ("threw out the milk and the ham").
const BINNED = /\b(?:(?:threw|thrown|throw|throwing)(?<mid>(?:\s+(?!away\b|out\b)[\p{L}'-]+){0,3})\s+(?:away|out)|binned|tossed|chucked|in the bin|went (?:off|bad)|gone (?:off|bad)|had gone off|spoiled|spoilt|rotten|mou?ldy|ho buttato|buttato|buttata|buttati|buttate|andato a male|andata a male|andati a male|andate a male)\b/iu;
export function binnedFoods(text: string): string[] {
  const out: string[] = [];
  let inBinned = false;
  for (const raw of text.split(CLAUSE).filter((s) => s.trim())) {
    const part = raw.trim();
    const m = part.match(BINNED);
    if (m) {
      inBinned = true;
      // The food can come before ("the milk went off") or after ("threw away the milk").
      const before = part.slice(0, m.index).replace(/^(?:i|we|io|abbiamo|ho|i've|we've|just|also|had to)\s+/i, "").trim();
      const after = part.slice((m.index ?? 0) + m[0].length).trim();
      // "threw the milk away": the food sits between the two words.
      const mid = (m.groups?.mid ?? "").trim();
      for (const f of [before, mid, after]) {
        const food = f.replace(ARTICLE, "").replace(ARTICLE, "").replace(/\b(?:away|out|it|them|because.*|since.*)$/i, "").trim();
        if (food && food.split(/\s+/).length <= 5 && !/^(?:i|we|had|have|has)$/i.test(food)) out.push(food);
      }
      continue;
    }
    if (inBinned && !/\b(?:had|ate|eaten|finished|used|opened|made|cooked|bought|got|drank|mangiato|finito|aperto|cucinato|preso|bevuto)\b/i.test(part)) {
      const food = part.replace(ARTICLE, "").replace(ARTICLE, "").trim();
      if (food && food.split(/\s+/).length <= 4) { out.push(food); continue; }
    }
    inBinned = false;
  }
  return out.map((f) => f.replace(/[^\p{L}\p{N} '-]/gu, "").trim()).filter(Boolean);
}
