// How-it-looks questions for loose fruit and veg (Martin, 24 Dec; canvas
// "Look check · spinach / bananas"). Loose produce has no printed date, so
// while dishes load Pronto may ask what the food looks like instead. The
// question names exactly what to look at, never a vague "is it still fresh?",
// and each answer says what it means: ok keeps Pronto's estimate, soon moves
// the food to Use soon (due tomorrow), gone means thrown away.
export type LookOption = { v: "ok" | "soon" | "gone"; label: string };
export type Look = { question: string; options: LookOption[] };

type Group = { q: [string, string]; ok: string; soon: [string, string]; gone: [string, string] };
// [singular, plural] wording; plural when the food's name ends in "s".
const G: Record<string, Group> = {
  leaves: {
    q: ["Are the leaves still green and crisp, with no yellow, wet or slimy ones?", "Are the leaves still green and crisp, with no yellow, wet or slimy ones?"],
    ok: "Yes, green and crisp",
    soon: ["A few leaves wilting: use it soon", "A few leaves wilting: use them soon"],
    gone: ["Slimy or yellow: I've thrown it away", "Slimy or yellow: I've thrown them away"],
  },
  berries: {
    q: ["Is it still firm and bright, with no mould or mushy spots?", "Are they still firm and bright, with no mould or mushy ones?"],
    ok: "Yes, firm and bright",
    soon: ["Going soft: use it soon", "A few going soft: use them soon"],
    gone: ["Mouldy or mushy: I've thrown it away", "Mouldy or mushy: I've thrown them away"],
  },
  banana: {
    q: ["Is the skin still yellow, or brown with soft spots?", "Is the skin still yellow, or brown with soft spots?"],
    ok: "Still yellow and firm",
    soon: ["Brown spots: use it soon", "Brown spots: use them soon"],
    gone: ["Mushy or black: I've thrown it away", "Mushy or black: I've thrown them away"],
  },
  ripening: {
    q: ["How does it feel when you press it gently?", "How do they feel when you press them gently?"],
    ok: "Still firm",
    soon: ["Ripe, gives a little: use it soon", "Ripe, they give a little: use them soon"],
    gone: ["Mushy, brown or mouldy: I've thrown it away", "Mushy, brown or mouldy: I've thrown them away"],
  },
  firm_fruit: {
    q: ["Is the skin still firm, with no soft, wrinkled or mouldy spots?", "Is the skin still firm, with no soft, wrinkled or mouldy spots?"],
    ok: "Yes, firm",
    soon: ["Soft or wrinkled spots: use it soon", "Soft or wrinkled spots: use them soon"],
    gone: ["Mouldy or rotten: I've thrown it away", "Mouldy or rotten: I've thrown them away"],
  },
  fruiting_veg: {
    q: ["Is it still firm and smooth, with no soft or wrinkled patches?", "Are they still firm and smooth, with no soft or wrinkled patches?"],
    ok: "Yes, firm and smooth",
    soon: ["Going soft or wrinkly: use it soon", "Going soft or wrinkly: use them soon"],
    gone: ["Slimy or mouldy: I've thrown it away", "Slimy or mouldy: I've thrown them away"],
  },
  stems: {
    q: ["Is it still firm and fresh-coloured, with no yellow, limp or slimy parts?", "Are they still firm and fresh-coloured, with no yellow, limp or slimy parts?"],
    ok: "Yes, firm and fresh-coloured",
    soon: ["Going limp or yellow: use it soon", "Going limp or yellow: use them soon"],
    gone: ["Slimy or mouldy: I've thrown it away", "Slimy or mouldy: I've thrown them away"],
  },
  roots: {
    q: ["Is it still firm, with no soft spots, sprouts or mould?", "Are they still firm, with no soft spots, sprouts or mould?"],
    ok: "Yes, firm",
    soon: ["Sprouting or a bit soft: use it soon", "Sprouting or a bit soft: use them soon"],
    gone: ["Soft, mouldy or green: I've thrown it away", "Soft, mouldy or green: I've thrown them away"],
  },
  mushroom: {
    q: ["Is it still dry and firm, with no slimy or dark patches?", "Are they still dry and firm, with no slimy or dark patches?"],
    ok: "Yes, dry and firm",
    soon: ["A few dark spots: use it soon", "A few dark spots: use them soon"],
    gone: ["Slimy: I've thrown it away", "Slimy: I've thrown them away"],
  },
};

const KEYS: Record<string, string[]> = {
  leaves: ["salad_leaves", "rocket", "spinach", "lambs_lettuce", "iceberg", "radicchio", "chard", "kale", "endive", "parsley", "basil", "herbs_rosemary"],
  berries: ["strawberries", "raspberries", "blueberries", "blackberries", "cherries", "grapes", "fig"],
  banana: ["banana"],
  ripening: ["avocado", "pear", "peach", "nectarine", "plum", "apricot", "kiwi", "mango", "persimmon"],
  firm_fruit: ["apple", "orange", "lemon", "clementine", "pineapple", "melon", "watermelon"],
  fruiting_veg: ["courgette", "cucumber", "aubergine", "bell_pepper", "tomato", "cherry_tomato"],
  stems: ["broccoli", "cauliflower", "brussels_sprouts", "cabbage", "celery", "fennel", "leek", "asparagus", "artichoke", "spring_onion", "sweetcorn", "green_beans", "peas", "broad_beans"],
  roots: ["potato", "sweet_potato", "carrot", "beetroot", "radish", "onion", "garlic", "ginger", "pumpkin"],
  mushroom: ["mushroom"],
};
const GROUP_OF = new Map<string, string>(Object.entries(KEYS).flatMap(([g, ks]) => ks.map((k) => [k, g] as [string, string])));

export const hasLook = (key: string | null | undefined) => !!key && GROUP_OF.has(key);

export function lookFor(key: string, name: string): Look | null {
  const g = G[GROUP_OF.get(key) ?? ""];
  if (!g) return null;
  const n = /s$/i.test(name.trim()) ? 1 : 0;
  return {
    question: g.q[n],
    options: [{ v: "ok", label: g.ok }, { v: "soon", label: g.soon[n] }, { v: "gone", label: g.gone[n] }],
  };
}
