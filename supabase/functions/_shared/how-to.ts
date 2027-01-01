// "How can I add only foods to my kitchen?" (Martin, 1 Jan): answered in code, with a button that
// opens the box itself. No AI. Questions about adding something to a dish stay with the cook.
const ASKS = /\b(how|where|is there (?:a|any) way|can i|could i|do i|come|dove|posso|si pu[oò])\b/i;
const ADDS = /\b(add(?:ing)?|put(?:ting)?|enter|type(?: in)?|insert|log|register|include|aggiung\p{L}*|inser\p{L}*|mett\p{L}*)\b/iu;
const PLACE = /\b(?:my |the |mia? |la |il |in |into |to )?(kitchen|fridge|pantry|cupboard|freezer|app|tavola|food list|cucina|frigo\p{L}*|dispensa|lista)\b/iu;
const THINGS = /\b(foods?|items?|groceries|ingredients?|products?|things|stuff|cibi?|prodott[oi]|ingredient[ei]|aliment[oi])\b/i;
const BY_HAND = /\b(by hand|manually|by typing|without (?:a |the |any )?(?:receipt|photo)s?|no receipt|a mano|senza (?:lo )?scontrino)\b/i;
const DISH = /\b(recipe|dish|pan|pot|sauce|soup|pasta|dough|salad|stew|mixture|oven|water|ricetta|padella|pentola|sugo)\b/i;
export function asksHowToAdd(text: string): boolean {
  if (text.length > 160 || !ASKS.test(text) || !ADDS.test(text) || DISH.test(text)) return false;
  return BY_HAND.test(text) || (THINGS.test(text) && (PLACE.test(text) || /\b(how|where|come|dove)\b/i.test(text)));
}
