// Does a sentence name something someone can't or won't eat ("my guest is allergic to peanuts")?
// Then no food in it is read as one they ask for. Pure: tested in tests/logic.test.ts.
const flat = (s: string) => s.replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'"); // phones type ’ for '
const SIGNS = /[^\p{L}\p{M}\p{N}\s,;:.!?&+/'"()%€–-]|(?:^|\s)!\s*\p{L}|[:;]-?[(/]|(?:^|\s)-\p{L}/u;
// Something someone can't or won't eat, named in the sentence: it always goes along with the wish.
export const namesLimit = (said: string): boolean => SIGNS.test(flat(said)) ||
  /\b(allerg\w*|anaphyla\w*|anafila\w*|intoll?eran\w*|co?eliac\w*|celiac\w*|celiach\w*|vegan\w*|vegetarian\w*|halal|kosher|pregnan\w*|incinta|avoid\w*|evit\w*|sick|ill|react\w*|never|not|no (?!more\b|idea)\p{L}+|can(?:'|no)?t (?:have|eat|stand)|(?:don|doesn|won)'?t (?:eat|like|have)|hates?|dislikes?|without|senza|leave out|skip|except|minus|dangerous|harmful|rash|hives|swell\w*|pericolos\w*|niente|\p{L}+-free|non (?:pu[oò]|posso|mangia\w*))/iu.test(flat(said));
