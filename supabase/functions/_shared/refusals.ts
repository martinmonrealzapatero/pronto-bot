// Foods the person says they don't want in a request ("ideally not pasta,
// I've had too much pasta today", "no rice", "without cheese", "senza
// carne"). Martin, 1 Dec: he asked for "not pasta" and got three dishes
// with pasta. Worse, the word "pasta" in his request made Pronto think he
// had asked FOR his pasta, so every idea had to use it. Now, in code:
//  - a food said with "no", "not", "without", "too much" and the like is
//    never treated as asked for, and is left out of the foods sent to Claude;
//  - any idea that still names it (even "a little pasta" on the side) is dropped.

// Words that stand for a whole kind of food.
const KIND_WORDS: Record<string, RegExp> = {
  pasta: /pasta|spaghetti|penne|fusilli|linguine|tagliatelle|trofie|rigatoni|orecchiette|lasagn|gnocchi|tortell|ravioli|mezzelun|farfalle|maccheroni|paccheri|noodle/i,
  rice: /\brice\b|risott|riso\b|basmati|arborio/i,
  meat: /beef|pork|chicken|turkey|lamb|veal|mince|sausage|ham\b|bacon|speck|salami|prosciutto|manzo|maiale|pollo|tacchino|salsiccia|meat|burger/i,
  fish: /fish|salmon|tuna|cod|prawn|shrimp|seafood|pesce|salmone|tonno|gamber/i,
  cheese: /cheese|mozzarella|parmesan|parmigiano|grana|ricotta|gorgonzola|pecorino|burrata|stracchino|formaggio/i,
  eggs: /\beggs?\b|uov[ao]|omelet|frittata/i,
  bread: /bread|toast|piadin|focaccia|pane\b|sandwich/i,
};
const SAME: Record<string, string> = {
  carne: "meat", pesce: "fish", riso: "rice", formaggio: "cheese", uova: "eggs", uovo: "eggs", pane: "bread",
  carbs: "pasta", noodles: "pasta", egg: "eggs",
};

// "not pasta", "no more rice", "without cheese", "too much pasta", "senza carne".
const NEGATION = /\b(?:no|not|never|without|except|avoid|skip|nothing with|no more|not more|anything but|too much|enough|senza|niente|non)\s+(?:any\s+|more\s+|the\s+|a\s+|of\s+)?([\p{L}-]+)/giu;

export function refusedFoods(request: string): string[] {
  const out = new Set<string>();
  for (const m of (request ?? "").matchAll(NEGATION)) {
    const w = m[1].toLowerCase();
    if (["sure", "too", "very", "much", "really", "so", "that", "too-much", "spicy", "heavy", "oven", "cooking", "time"].includes(w)) continue;
    out.add(SAME[w] ?? w.replace(/(?<=..)s$/, ""));
  }
  return [...out];
}

// Does this text (a food's name, or an idea's title) contain a refused food?
export function mentionsRefused(text: string, refused: string[]): boolean {
  const t = text.toLowerCase();
  return refused.some((r) => (KIND_WORDS[r] ?? new RegExp(`\\b${r.replace(/[^\p{L}-]/gu, "")}`, "iu")).test(t));
}
