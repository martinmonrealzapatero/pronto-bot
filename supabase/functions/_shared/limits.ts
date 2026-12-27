// Does a sentence name something someone can't or won't eat ("my guest is allergic to peanuts")?
// Then no food in it is read as one they ask for. Pure: tested in tests/logic.test.ts.
const flat = (s: string) => s.replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'"); // phones type ’ for '
// Signs that mean no: 🚫 ⛔ ❌ ☠ 💀 ⚠ ✖ 🤢 🤮 🙅 ("🚫 nuts"). A friendly 🍤 means nothing.
const SIGNS = /[\u{1F6AB}\u26D4\u274C\u2620\u{1F480}\u26A0\u2716\u{1F922}\u{1F92E}\u{1F645}]|(?:^|\s)!\s*\p{L}/u;
const WORDS = new RegExp("(?<!\\p{L})(?:" + [
  "allerg\\p{L}*", "anaphyla\\p{L}*", "anafila\\p{L}*", "intoll?eran\\p{L}*", "co?eliac\\p{L}*", "celiac\\p{L}*", "celiach\\p{L}*",
  "(?:is|are|'s|è) (?:a )?(?:vegan|vegetarian|veggie)", "itch\\p{L}*", "poison\\p{L}*", "(?:can|do|does)(?:'|no)?(?:n't|t| not) do", "halal", "kosher", "pregnan\\p{L}*", "incinta", "avoid\\p{L}*", "evit\\p{L}*",
  "sick", "ill", "unwell", "reacts?", "reaction", "never", "not(?! (?:sure|too|very|much|so|spicy|heavy)\\b)", "nothing with", "no (?!more\\b|idea|time|problem|rush|matter|oven|cooking|fuss)\\p{L}+", "zero",
  "(?:can|could|should|must|may)(?:'|no)?(?:n't|t| not) (?:have|eat|stand|be|contain|touch|include)", "(?:couldn|shouldn|mustn|wouldn|isn|aren)'?t",
  "(?:don|doesn|won|didn)'?t (?:eat|like|have|want|use|tolerate|add|put|include|do)", "hates?", "dislikes?", "without", "leave out", "leave \\p{L}+ out", "leave the \\p{L}+ out",
  "keep(?:s|ing)? (?:the |my |any )?\\p{L}+ (?:out|away|off)", "keep(?:s|ing)? (?:away|off|clear)", "stay(?:s|ing)? away", "off limits", "off-limits", "skip", "except", "minus", "remove", "swap out", "instead of", "rather than",
  "dangerous", "harmful", "bad for", "kills?", "rash", "hives", "swell\\p{L}*", "(?!feel |am |be |is |are )\\p{L}+[- ]free", "free (?:of|from)",
  "tolerate", "sin", "al[eé]rgic\\p{L}*", "senza", "niente", "tranne", "eccetto", "pericolos\\p{L}*", "(?:fa|fanno) male", "non (?:pu[oò]|posso|possono|mangi\\p{L}*|toller\\p{L}*|voglio|vuole|usare|mettere)", "togli\\p{L}*",
].join("|") + ")(?!\\p{L})", "iu");
export const namesLimit = (said: string): boolean => SIGNS.test(said) || WORDS.test(flat(said));
// "Vegetarian please" in Tweak: a wish, but one that must also hold for the next ideas.
const DIET = /(?<!\p{L})(?:vegan\p{L}*|vegetarian\p{L}*|veggie|veggo|pescatarian\p{L}*|plant[- ]based|muslim|jewish|lactose|gluten|dairy|off (?:the )?\p{L}+|upsets?|dies?)(?!\p{L})/iu;
export const mustStay = (said: string): boolean => namesLimit(said) || DIET.test(flat(said));
