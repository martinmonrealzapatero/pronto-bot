// Every dish gets a cuisine from this one list (Martin, 1 Jan 2027): the cookbook and the night run (supabase/recipes/
// check.py has the same list; tests compare them), the AI's ideas, and meals people type in themselves.
export const CUISINES = ["italian", "spanish", "portuguese", "french", "greek", "turkish", "middle_eastern", "north_african", "west_african", "indian", "thai", "vietnamese",
  "chinese", "japanese", "korean", "indonesian", "filipino", "mexican", "peruvian", "caribbean", "american", "british", "irish", "german", "central_european", "scandinavian",
  "eastern_european", "georgian", "persian", "ethiopian", "brazilian", "argentinian"];
export const EVERYDAY = "everyday"; // no cuisine in particular (chicken with potatoes): labelled, but never shown as one
export const LABELS = [...CUISINES, EVERYDAY];
