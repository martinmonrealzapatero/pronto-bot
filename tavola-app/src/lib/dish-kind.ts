// Which photo kind a dish gets, from its name (no pictures here, so tests can
// load it). Fix run 1 Dec (Martin): "all the options have the same photo of
// pasta". Two causes, both fixed:
//  - the first kind in the list won, so "Beef burger with fried egg and a
//    little pasta" was pasta; now the kind named earliest in the title wins
//    (the dish itself usually comes first, the sides after);
//  - the three ideas could share a photo; now each gets its own, taking its
//    next-best kind, then a kind no other idea has.
export type Kind = "pasta" | "eggs" | "bowl" | "salad" | "pizza" | "toast" | "sweet" | "peppers" | "greens" | "veg";
export const KINDS: [RegExp, Kind][] = [
  [/pasta|spaghetti|penne|fusilli|linguine|tagliatelle|trofie|rigatoni|orecchiette|lasagn|gnocchi|tortell|ravioli|mezzelun|carbonara|bolognese|noodle|meatball/i, "pasta"],
  [/\beggs?\b|omelet|frittata|shakshuka|scrambl/i, "eggs"],
  [/bowl|chickpea|couscous|quinoa|grain|buddha|poke|hummus|falafel|lentil|avocado|rice|risotto|curry|dal\b|bibimbap/i, "bowl"],
  [/salad|caprese|slaw/i, "salad"],
  [/pizza|piadin|flatbread|focaccia|wrap|quesadilla|taco|tortilla|burrito/i, "pizza"],
  [/toast|pancake|porridge|\boats?\b|yog(h)?urt|granola|crostin|bruschett|sandwich/i, "toast"],
  [/cheesecake|(?:chocolate|carrot|apple|lemon|sponge|fruit|banana|yog(?:h)?urt) cake|tiramis|dessert|crumble|pudding|brownie|cookie|fruit/i, "sweet"],
  [/pepper|stir.?fr|fajita|paprika|kebab|skewer/i, "peppers"],
  [/spinach|greens|kale|broccoli|courgette|zucchini|pesto|soup|minestrone|green|stew/i, "greens"],
];
const ALL: Kind[] = ["veg", "bowl", "greens", "peppers", "salad", "eggs", "pizza", "toast", "pasta", "sweet"];

// The kinds a title mentions, earliest in the title first.
export function kindsOf(title: string): Kind[] {
  const hits: [number, Kind][] = [];
  for (const [re, k] of KINDS) {
    const m = title.match(re);
    if (m && m.index !== undefined) hits.push([m.index, k]);
  }
  return hits.sort((a, b) => a[0] - b[0]).map(([, k]) => k);
}

// One kind per dish, all different while there are kinds left.
export function kindsFor(titles: string[]): Kind[] {
  const used = new Set<Kind>();
  return titles.map((t) => {
    const k = [...kindsOf(t), ...ALL].find((c) => !used.has(c)) ?? kindsOf(t)[0] ?? "veg";
    used.add(k);
    return k;
  });
}
