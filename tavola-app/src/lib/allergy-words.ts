// What someone typed in the allergy box, as the app understood it (Martin, 28 Dec: a text box,
// no buttons). Shown under the box, so a typo or a misunderstanding is seen before it matters.
// The keys are the 14 EU allergens the server blocks with its full lists (safety.ts); the words
// themselves are saved too, so a food that isn't one of the 14 is blocked by its own name.
const KNOWN: [RegExp, string[], string][] = [
  [/\bpeanuts?\b|\bground ?nuts?\b|\barachidi\b|\bcacahuetes?\b|\bman[ií]\b/, ["peanuts"], "Peanuts"],
  [/\b(?:walnuts?|hazelnuts?|chestnuts?|(?:cashew|pine|brazil|macadamia|pecan) nuts?)\b|\bnoc[ei]\b|\bnocciol\w*|\bmandorl\w*|\balmonds?\b|\balmendras?\b|\bavellanas?\b|\bcashews?\b|\banacardi?\w*|\bpistac\w*|\bpecans?\b/, ["tree_nuts"], "All tree nuts"],
  [/\b(?:tree )?nuts?\b|\bfrutta secca\b|\bfrutta a guscio\b|\bfrutos secos\b|\bnueces\b/, ["tree_nuts", "peanuts"], "All nuts and peanuts"],
  [/\bgluten\w*\b|\bglutine\b|\bwheat\b|\bfrumento\b|\btrigo\b|\bco?eliac\w*|\bcel[ií]ac\w*/, ["gluten"], "Gluten"],
  [/\blactose\b|\blattosio\b|\blactosa\b|\bdairy\b|\blatticini\b|\bl[aá]cteos\b|\bmilk\b|\blatte\b|\bleche\b|\bcheeses?\b|\bformaggi\w*|\bqueso\b|\bbutter\b/, ["milk"], "Milk and dairy"],
  [/\beggs?\b|\buov[ao]\b|\bhuevos?\b/, ["eggs"], "Eggs"],
  [/\bsesame\b|\bsesamo\b|\bs[eé]samo\b/, ["sesame"], "Sesame"],
  [/\bsoya?\b|\bsoia\b|\bsoja\b/, ["soy"], "Soy"],
  [/\bshellfish\b|\bcrustaceans?\b|\bcrostacei\b|\bcrust[aá]ceos\b|\bseafood\b|\bmariscos?\b|\bfrutti di mare\b|\bmollus[ck]s?\b|\bmolluschi\b|\bmoluscos\b/, ["crustaceans", "molluscs"], "All shellfish"],
  [/\bprawns?\b|\bshrimps?\b|\bgamber\w*|\bgambas?\b|\bcrabs?\b|\blobsters?\b/, ["crustaceans"], "Prawns, crab and lobster"],
  [/\bmussels?\b|\bclams?\b|\boysters?\b|\bsquid\b|\boctopus\b|\bcozze\b|\bvongole\b/, ["molluscs"], "Mussels, clams and squid"],
  [/\bfish\b|\bpesce\b|\bpescado\b/, ["fish"], "Fish"],
  [/\bcelery\b|\bsedano\b|\bapio\b/, ["celery"], "Celery"], [/\bmustard\b|\bsenape\b|\bmostaza\b/, ["mustard"], "Mustard"],
  [/\bsul(?:ph|f)it\w*|\bsolfiti\b/, ["sulphites"], "Sulphites"], [/\blupins?\b|\blupini\b/, ["lupin"], "Lupin"],
];
// Spellings to forgive ("penuts", "lactos", "glutten").
const SPELL = ["peanut", "peanuts", "walnut", "walnuts", "hazelnut", "hazelnuts", "almond", "almonds", "cashew", "cashews", "pistachio", "pistachios", "gluten", "wheat", "coeliac", "lactose", "dairy", "sesame", "shellfish", "crustaceans", "seafood", "molluscs", "prawns", "shrimp", "mussels", "celery", "mustard", "sulphites", "glutine", "lattosio", "arachidi", "cacahuetes", "crostacei"];
function apart(a: string, b: string): number {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const corrected = (w: string) => (w.length < 5 ? null : SPELL.find((k) => k[0] === w[0] && apart(w, k) <= (w.length >= 8 ? 2 : 1)) ?? null);

// Words that name no food by themselves.
const NOT_FOOD = /^(?:all?[eé]rg\w*|intoll?eran\w*|disease|severe\w*|serious\w*|mild\w*|strong\w*|very|really|slightly|products?|free|raw|cooked|fresh|dried|and|or|the|any|all|every|most|some|kind|kinds|type|types|of|to|from|in|with|my|me|am|im|i['’]?m|i|have|an?|la|el|los|las|le|il|gli|al|alla|alle|agli|ai|di|de|del|fruits?|fruta|frutta|seeds?|oil|juice|sauce|red|green|white|black|yellow|sweet|also|mainly|only|please|foods?|mum|mom|son|daughter|partner|has|had|got|not|eat|can['’]?t|cannot)$/i;
const NONE = /^(?:none|no|nope|nothing|nada|niente|nessuna?|n a)$/i;
const MOST = 20; // how many the server keeps
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

// "peanuts, kiwi and peach", with or without the commas. keys: among the 14. words: every other
// food, whole ("passion fruit") and word by word, so "strawberries kiwi" keeps out both. When in
// doubt this leaves out too much, never too little.
export function readAllergies(text: string): { words: string[]; keys: string[]; labels: string[]; tooMany: boolean } {
  const keys = new Set<string>(); const labels = new Set<string>(); const words = new Set<string>();
  const parts = text.toLowerCase().split(/[,;\n&\/+.()]|\s(?:and|or|o|e|y)\s/i).map((x) => x.replace(/[^\p{L}\p{N} '’-]/gu, " ").replace(/ +/g, " ").trim()).filter((x) => /\p{L}{2}/u.test(x) && !NONE.test(x));
  for (const part of parts) {
    const fixed = part.split(" ").map((w) => (KNOWN.some(([re]) => re.test(w)) ? w : corrected(w) ?? w)).join(" ");
    let rest = fixed;
    for (const [re, ks, l] of KNOWN) if (re.test(fixed)) { ks.forEach((k) => keys.add(k)); labels.add(l); rest = rest.replace(new RegExp(re.source, "g"), "|"); }
    const known = rest !== fixed;
    for (const piece of rest.split("|")) {
      const w = piece.trim().split(" ").filter(Boolean);
      const food = w.filter((x) => !NOT_FOOD.test(x) && x.length > 1);
      if (!food.length) { if (!known && w.length) { const x = w.filter((y) => /^(?:fruits?|fruta|frutta|seeds?|oil)$/.test(y)); if (x.length) { words.add(x.join(" ")); labels.add(cap(x.join(" "))); } } continue; }
      while (w.length && NOT_FOOD.test(w[0]) && w.length > food.length) w.shift();
      const whole = w.join(" ").replace(/ (?:all?[eé]rg\w*|intoll?eran\w*)$/i, "");
      if (whole.length <= 30) words.add(whole);
      food.forEach((x) => words.add(x.slice(0, 30)));
      labels.add(cap(whole));
    }
  }
  if (labels.has("All nuts and peanuts")) { labels.delete("All tree nuts"); labels.delete("Peanuts"); }
  return { words: [...words], keys: [...keys], labels: [...labels], tooMany: words.size > MOST };
}
