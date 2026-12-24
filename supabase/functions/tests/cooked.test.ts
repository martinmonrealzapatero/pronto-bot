// "I cooked it" on Home, the dish page and at the end of Cook with me (tavola-app/src/lib/cooked.ts).
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { canTellCooked, thanksFor } from "../../../tavola-app/src/lib/cooked.ts";

const day = { chosen: 2, outcome: "planned", recipe_msg: 7, options: [{ n: 1, recipe: null }, { n: 2, recipe: { steps: [] } }] };
Deno.test("I cooked it: only for the dish they picked, with its recipe, until they've said so", () => {
  assert(canTellCooked(day) && canTellCooked(day, 2));
  assert(!canTellCooked(day, 1)); // another idea's page
  assert(!canTellCooked({ ...day, outcome: "cooked" }));
  assert(!canTellCooked({ ...day, chosen: null }));
  assert(!canTellCooked({ ...day, recipe_msg: null })); // Pronto's message is gone: the button couldn't work
  assert(!canTellCooked({ ...day, options: [{ n: 2, recipe: null }] }));
  assert(!canTellCooked(null));
});
Deno.test("I cooked it: the same thank-you everywhere", () => {
  assertEquals(thanksFor("cooked", ["Eggs", "Rice"]), "Nice work! The eggs and rice are marked as used in your kitchen. Pronto's note is in the chat.");
  assertEquals(thanksFor("cooked", ["Rice"]), "Nice work! The rice is marked as used in your kitchen. Pronto's note is in the chat.");
  assert(thanksFor("later", ["Rice"]).startsWith("No problem"));
});
