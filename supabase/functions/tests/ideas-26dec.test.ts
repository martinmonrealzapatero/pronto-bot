// Martin's ideas of 26 Dec: how many eat tonight, typed foods for the list, frozen ready food.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { servingsAsked } from "../_shared/servings-asked.ts";
import { saysOld, saysTheyHave, typedNames } from "../_shared/typed-foods.ts";
import { cooksFromFrozen, frozenRecipe } from "../_shared/frozen-ready.ts";

Deno.test("how many eat, in their own words", () => {
  for (const [t, n] of [["I'm cooking for 3 tonight", 3], ["dinner for two, something warm", 2], ["we are 4", 4], ["we're five tonight", 5], ["siamo in 4", 4],
    ["per 3 persone", 3], ["for 6 people", 6], ["just for me tonight", 1], ["pasta for 3-year-olds", undefined], ["ready in 20 min", undefined], ["something for 2 days", undefined],
    ["soup for one", 1], ["roast for 30 minutes", undefined], ["under 20 min for 4", 4], ["use 3 eggs", undefined], ["for 200 euros", undefined], ["serves 4 to 6", undefined]] as const)
    assertEquals(servingsAsked(t, 2), n as number | undefined, t);
  assertEquals(servingsAsked("two friends are coming", 1), 3);
  assertEquals(servingsAsked("3 people coming over", 2), 5);
});

Deno.test("how many: the independent check's sentences", () => {
  for (const [s, n] of [["There are 3 onions to use up", undefined], ["dinner for 7:30", undefined], ["not for 4, just for 2", 2], ["It's just me and Anna", undefined], ["for 4 adults and 2 kids", 6]] as const)
    assertEquals(servingsAsked(s, 2), n as number | undefined, s);
});

Deno.test("typed foods for the list: only when every part is sure", () => {
  assertEquals(typedNames("I have eggs, some rice and a bag of spinach"), ["eggs", "rice", "spinach"]);
  assertEquals(typedNames("I have chicken and rice"), ["chicken", "rice"]);
  assertEquals(typedNames("I have eggs and rice, what can I make?"), ["eggs", "rice"]);
  for (const s of ["I have eggs and milk, allergic to milk", "I have eggs and milk but I'm lactose intolerant", "I have eggs, bread, no milk", "I've finished the milk and eggs", "I don't have eggs or rice"]) {
    assertEquals(typedNames(s), null, s); assertEquals(saysTheyHave(s), false, s);
  }
  assertEquals([saysTheyHave("I have eggs and rice, what can I make?"), saysTheyHave("eggs, rice, spinach"), saysTheyHave("something with eggs and rice"), saysTheyHave("pasta with tuna")], [true, true, false, false]);
  assertEquals([saysOld("I have raw salmon from last week"), saysOld("I have salmon and rice")], [true, false]);
});

Deno.test("frozen: only ready food bought frozen, never raw meat or what they froze", () => {
  const f = (name: string, food_group = "chilled_ready", frozen_at: unknown = null) => cooksFromFrozen({ id: "1", name, food_group, frozen_at });
  assertEquals([f("Vegetable gyoza"), f("Pizza margherita"), f("Fish fingers")], [true, true, true]);
  assertEquals([f("Chicken breast", "raw_meat"), f("Salmon fillets"), f("Lasagne", "chilled_ready", new Date()), f("Vanilla ice cream", "dairy"), f("Beef burgers"), f("Homemade lasagne"), f("Garden peas", "steam_veg")], [false, false, false, false, false, false, false]);
  assertEquals(/counter/.test(frozenRecipe("Gyoza").steps[1]) && /never on the counter/.test(frozenRecipe("Gyoza").steps[1]), true);
});
