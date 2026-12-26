// Ready food that was bought frozen (gyoza, pizza, lasagne), as the last resort for lunch or
// dinner when nothing fresh or in the cupboard fits (Martin, 26 Dec: fresh food first).
// No AI: the pack says how to cook it, so Pronto never invents a time or a way to defrost.
// Raw meat and fish, and anything they froze themselves, keep the defrosting rules instead.
// Pure: tested in tests/ideas-26dec.test.ts.
export type Frozen = { id: string; name: string; food_group: string; frozen_at: unknown };
const RAW = /\b(raw|crud[oaie]|chicken|pollo|turkey|tacchino|mince\w*|macinat\w*|burgers?|hamburger|steaks?|sausages?|salsicc\w*|bacon|pork|maiale|beef|manzo|lamb|agnello|veal|fillets?|filett\w*|salmon\w*|cod|merluzzo|tuna|prawns?|shrimps?|gamber\w*|squid|calamar\w*|mussels?|cozze|clams?|vongole)\b/i;
// Coated or filled food is sold to be cooked from frozen, whatever is inside.
const OWN = /\b(home[- ]?made|leftovers?|left over|my|mum'?s|fatt[oaie] in casa|avanz\w*)\b/i;
const MADE = /\b(pizza|gyoza|dumplings?|spring rolls?|fish fingers?|bastoncini|nuggets?|croquettes?|crocchette|lasagn\w*|cannelloni|ravioli|tortellini|filled pasta|paella|risotto|stir[- ]?fry|curry|soup|minestrone|pie|quiche|arancini|falafel|samosas?|burritos?|ready meals?|parmigiana)\b/i;
export const cooksFromFrozen = (f: Frozen): boolean =>
  !f.frozen_at && !OWN.test(f.name) && f.food_group !== "raw_meat" && ["chilled_ready", "fresh_pasta", "bread", "pantry"].includes(f.food_group) && MADE.test(f.name)
  && (!RAW.test(f.name) || /\b(pizza|gyoza|dumplings?|fish fingers?|bastoncini|nuggets?|spring rolls?|lasagn\w*|curry|paella|pie)\b/i.test(f.name));
// Only to place it among other dishes; the page says the pack decides.
export const roughMinutes = (name: string): number =>
  /lasagn|cannelloni|parmigiana|pie|quiche/i.test(name) ? 45 : /gyoza|dumpling|ravioli|tortellini|stir/i.test(name) ? 10 : 20;
export const frozenRecipe = (name: string) => ({
  ingredients: [{ name, amount: "as many portions as you need" }],
  steps: ["Read the cooking instructions on the pack: the time and the heat are there.", "Cook it straight from the freezer if the pack says so. If it says to defrost first, do that in the fridge, never on the counter.",
    "Before you eat, check that it is steaming hot all the way through."],
  doneness: "Steaming hot all the way through, also in the middle.",
});
