// "I cooked it": where the button shows (dish page, Home, the end of Cook with me) and what Pronto
// says after. No imports, so the server tests can check it too.
type Day = { chosen: number | null; outcome: string | null; recipe_msg: number | null; options: { n: number; recipe: unknown }[] } | null;

// Only for the dish they picked, once its recipe is there, until they've told Pronto.
export function canTellCooked(day: Day, n?: number): boolean {
  if (!day || !day.chosen || !day.recipe_msg || day.outcome === "cooked" || (n !== undefined && n !== day.chosen)) return false;
  return !!day.options.find((o) => o.n === day.chosen)?.recipe;
}

export function thanksFor(outcome: "cooked" | "later", foods: string[]): string {
  if (outcome === "later") return "No problem: the foods stay in your kitchen and the ideas are back on Home.";
  if (!foods.length) return "Nice work! Pronto's note is in the chat.";
  const l = foods.slice(0, 4).map((f) => f.toLowerCase());
  return `Nice work! The ${l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0]} ${foods.length === 1 ? "is" : "are"} marked as used in your kitchen. Pronto's note is in the chat.`;
}
