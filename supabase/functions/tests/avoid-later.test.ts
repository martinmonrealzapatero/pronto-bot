// An allergy added after the ideas were made counts from that moment (25 December).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { ideaText } from "../_shared/meals.ts";
import { allergenWords, isBlocked } from "../_shared/safety.ts";
import { stored } from "../_shared/stored.ts";

const out = (o: any, foods: string[], key: string) => isBlocked(ideaText(o, foods), allergenWords(key));

Deno.test("saved ideas: every place an idea can name a food is read", () => {
  const plain = { title: "Green rice bowl", reason: "Quick.", item_ids: [], to_buy: [] };
  assertEquals(out(plain, ["Rice ; RISO"], "crustaceans"), false);
  assertEquals(out({ ...plain, title: "Prawn rice" }, [], "crustaceans"), true);
  assertEquals(out(plain, ["Gamberi ; GAMB.SGUSC"], "crustaceans"), true);
  assertEquals(out({ ...plain, to_buy: [{ item: "Prawns", why: "" }] }, [], "crustaceans"), true);
  assertEquals(out({ ...plain, recipe: { ingredients: [{ name: "Prawns" }] } }, [], "crustaceans"), true);
});

Deno.test("saved ideas: the kept recipe's steps and the cookbook dish behind an idea count too", () => {
  const o: any = { title: "Rice bowl", reason: "", recipe: { ingredients: [], steps: ["Fry the rice in butter."], doneness: "" } };
  assertEquals(out(o, [], "milk"), true);
  assertEquals(out({ ...o, recipe: { steps: ["Boil the rice."], cards: [{ title: "Add the cheese" }] } }, [], "milk"), true);
  const base: any = { id: "x", title: "Cabbage salad", foods: [], extras: [], steps: [], allergens: ["peanuts"], moods: [] };
  const idea: any = { title: "Cabbage salad" };
  assertEquals(isBlocked(ideaText(idea, [], base), allergenWords("peanuts")), true);
  assertEquals(isBlocked(ideaText(idea, []), allergenWords("peanuts")), false);
});

Deno.test("answers saved as text inside the JSON are still read", () => {
  assertEquals(stored('{"cuisines":["asian"]}').cuisines, ["asian"]);
  assertEquals(stored({ cuisines: ["asian"] }).cuisines, ["asian"]);
  assertEquals([stored(null), stored("not json")], [null, null]);
});
