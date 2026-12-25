// An allergy added after the ideas were made counts from that moment (25 December).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { ideaText } from "../_shared/meals.ts";
import { allergenWords, isBlocked } from "../_shared/safety.ts";

const out = (o: any, foods: string[], key: string) => isBlocked(ideaText(o, foods), allergenWords(key));

Deno.test("saved ideas: every place an idea can name a food is read", () => {
  const plain = { title: "Green rice bowl", reason: "Quick.", item_ids: [], to_buy: [] };
  assertEquals(out(plain, ["Rice ; RISO"], "crustaceans"), false);
  assertEquals(out({ ...plain, title: "Prawn rice" }, [], "crustaceans"), true);
  assertEquals(out(plain, ["Gamberi ; GAMB.SGUSC"], "crustaceans"), true);
  assertEquals(out({ ...plain, to_buy: [{ item: "Prawns", why: "" }] }, [], "crustaceans"), true);
  assertEquals(out({ ...plain, recipe: { ingredients: [{ name: "Prawns" }] } }, [], "crustaceans"), true);
});
