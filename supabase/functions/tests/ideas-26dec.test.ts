// Martin's ideas of 26 Dec: how many eat tonight, typed foods for the list, frozen ready food.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { servingsAsked } from "../_shared/servings-asked.ts";
import { hasWish, LEFTOVER, namesLimit, saysOld, saysTheyHave, tooOld, typedNames } from "../_shared/typed-foods.ts";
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
  // The second independent check (27 Dec): phones type ’, and only known words may add a food.
  for (const s of ["I have eggs, rice and milk. My son can\u2019t have milk", "I have eggs, rice, bread, sono celiaco", "I have eggs, rice. Anaphylactic to shellfish", "I have eggs, rice and peanuts make me sick",
    "I have eggs and rice, for my celiac daughter", "I have rice, eggs, nuts are dangerous for me", "I have eggs, rice, zorblax", "ho uova e riso, sono intollerante al latte", "I have eggs and rice, my wife avoids milk", "I have eggs, rice, anything safe for a nut thing"])
    assertEquals(typedNames(s), null, s);
  for (const [s, n] of [["I\u2019ve got 6 eggs and 200g rice", 2], ["I have smoked salmon, basmati rice and eggs for 4 people, something quick", 3], ["eggs, rice, frozen peas", 3], ["ho uova e riso", 2], ["I have chicken stock, basmati rice and chicken", 3], ["okra, plantain, quinoa", 3]] as const)
    assertEquals(typedNames(s)?.length, n as number, s);
  for (const s of ["I have eggs, rice, \u{1F6AB} nuts", "eggs, rice, nuts = \u2620\uFE0F"]) { assertEquals(typedNames(s), null, s); assertEquals([hasWish(s), namesLimit(s)], [true, true], s); }
  assertEquals(["eggs, ham 2 weeks, rice", "I have ham from 10 days and eggs", "uova, prosciutto scaduto ieri", "I have ham that expired last week and eggs", "eggs from the weekend"].map(tooOld), [true, true, true, true, true]);
  assertEquals(["I have eggs, ham and rice, dinner for the weekend", "eggs, ham, ideas for this week", "eggs and ham for 2 days", "uova e prosciutto, idee per la settimana"].map(tooOld), [false, false, false, false]);
  assertEquals(["eggs, ham from Monday", "prosciutto di luned\u00EC scorso", "ham 3 wks"].map(tooOld), [true, true, true]);
  assertEquals(["got milk, no nuts for my son", "milk, nuts make my son ill", "milk, my guest reacts to nuts", "latte, mia figlia evita le noci"].map(namesLimit), [true, true, true, true]);
  assertEquals(["eggs and ham, in the fridge for two weeks", "ham open for 5 days", "ham, been there for 6 days", "eggs, dinner per il weekend", "uova, cena per i prossimi giorni"].map(tooOld), [true, true, true, false, false]);
  assertEquals(["nut-free please", "niente noci per mio figlio", "skip nuts for my guest", "peanuts are dangerous for me"].map(hasWish), [true, true, true, true]);
  assertEquals(namesLimit("I\u2019ve frozen the mince, out of milk, ideas?"), false);
  for (const s of ["eggs, rice, nuts :(", "eggs, rice, !nuts"]) assertEquals(typedNames(s), null, s);
  assertEquals([LEFTOVER.test("boiled rice"), LEFTOVER.test("cooked salmon"), LEFTOVER.test("cooked ham")], [true, true, false]);
  assertEquals([namesLimit("I also got milk, my son can\u2019t have it, ideas?"), namesLimit("I froze the mince, ideas?")], [true, false]);
  assertEquals([hasWish("I have eggs, rice and spinach"), hasWish("eggs and rice, something warm"), hasWish("I have eggs and rice for 4"), hasWish("eggs, rice, my son is small")], [false, true, true, true]);
  assertEquals([tooOld("eggs from last week"), tooOld("I shopped yesterday: eggs"), LEFTOVER.test("leftover lasagne"), LEFTOVER.test("lasagne")], [true, false, true, false]);
  assertEquals([saysOld("I have raw salmon from last week"), saysOld("I have salmon and rice")], [true, false]);
});

Deno.test("frozen: only ready food bought frozen, never raw meat or what they froze", () => {
  const f = (name: string, food_group = "chilled_ready", frozen_at: unknown = null) => cooksFromFrozen({ id: "1", name, food_group, frozen_at });
  assertEquals([f("Vegetable gyoza"), f("Pizza margherita"), f("Fish fingers")], [true, true, true]);
  assertEquals([f("Chicken breast", "raw_meat"), f("Salmon fillets"), f("Lasagne", "chilled_ready", new Date()), f("Vanilla ice cream", "dairy"), f("Beef burgers"), f("Homemade lasagne"), f("Garden peas", "steam_veg")], [false, false, false, false, false, false, false]);
  assertEquals(/counter/.test(frozenRecipe("Gyoza").steps[1]) && /never on the counter/.test(frozenRecipe("Gyoza").steps[1]), true);
});
