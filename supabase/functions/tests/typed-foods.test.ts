// Dinner from foods someone types while their list is empty (typed-foods.ts, typed-dinner.ts).
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { countFoods, namesFoods, withoutAvoided } from "../_shared/typed-foods.ts";
import { safeDinners, typedReply } from "../_shared/typed-dinner.ts";
import { allergenWords, dietWords, isBlocked } from "../_shared/safety.ts";
import { cutText, T } from "../_shared/texts.ts";

const milk = allergenWords("milk");
const soup = { title: "Creamy rice", foods: ["rice", "milk"], how: "Simmer the rice in the milk for 20 minutes." };
const fried = { title: "Egg fried rice", foods: ["eggs", "rice"], how: "Boil the rice for 12 minutes. Fry it with the eggs until they are set, about 4 minutes." };

Deno.test("typed foods: allergic to milk, types \"milk, eggs, rice\", gets nothing with milk", () => {
  // The AI never sees the milk.
  assertEquals(withoutAvoided("milk, eggs, rice", milk), { text: "eggs, rice", leftOut: true });
  for (const t of ["I have milk, eggs and rice", "milk eggs rice", "Milk + eggs + rice", "ho latte, uova e riso", "eggs rice and some whole milk", "MILK\nEGGS\nRICE"]) {
    const out = withoutAvoided(t, milk);
    assert(out.leftOut && out.text && !isBlocked(out.text, milk), `${t} → ${out.text}`);
    assert(countFoods(out.text) >= 1, `${t} → ${out.text}`);
  }
  // And if it suggests milk all the same, that dinner is dropped, wherever the milk is named.
  assertEquals(safeDinners([soup, fried], milk), [fried]);
  assertEquals(safeDinners([{ ...fried, foods: ["eggs", "rice", "butter"] }], milk), []);
  assertEquals(safeDinners([{ ...fried, how: "Fry the eggs, then add grated parmesan." }], milk), []);
  const said = typedReply(safeDinners([soup, fried], milk), true);
  assert(!isBlocked(said, milk), said);
  assert(said.includes("Egg fried rice") && said.includes(T.typedLeftOut) && said.includes(T.cookThrough));
});

Deno.test("typed foods: part of an avoided food's name never becomes another food", () => {
  assertEquals(withoutAvoided("peanut butter, bread", allergenWords("peanuts")).text, "bread");
  assertEquals(withoutAvoided("almond milk and oats", allergenWords("tree_nuts")).text, "oats");
  assertEquals(withoutAvoided("chicken, rice", dietWords("vegan")).text, "rice");
  assertEquals(withoutAvoided("milk", milk), { text: "", leftOut: true });
  assertEquals(withoutAvoided("something without milk", milk).text, "");
  // Nothing avoided: their words as they are.
  assertEquals(withoutAvoided("eggs, rice, potatoes", []), { text: "eggs, rice, potatoes", leftOut: false });
});

Deno.test("typed foods: raw or undercooked dinners are dropped", () => {
  for (const how of ["Fry the eggs until the yolk is runny.", "Soft-boiled eggs over rice.", "Slice the raw salmon and serve it on rice.", "Cook the steak medium-rare."]) {
    assertEquals(safeDinners([{ title: "Bowl", foods: ["rice"], how }], []), [], how);
  }
  assertEquals(typedReply([], false), T.typedNothing);
});

Deno.test("typed foods: only words that name foods start a dinner", () => {
  assert(namesFoods("eggs rice potatoes") && namesFoods("i have okra") && namesFoods("okra, plantain, yam"));
  // The app's own button, and wishes without foods, keep the usual line.
  assert(!namesFoods("What can I cook tonight?") && !namesFoods("something warm and quick"));
  assertEquals(countFoods("eggs rice potatoes"), 3);
});

Deno.test("cutText never halves an emoji", () => {
  assertEquals(cutText("ab🍝cd", 3), "ab🍝");
});
