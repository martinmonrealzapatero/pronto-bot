// The third independent check (27 Dec): typed lists that used to go wrong.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { mustStay } from "../_shared/limits.ts";
import { LEFTOVER, notFresh, saysTheyHave, tooOld, typedNames } from "../_shared/typed-foods.ts";
const list = (s: string) => (saysTheyHave(s) ? typedNames(s) : null)?.map((x) => x.toLowerCase()) ?? null;
Deno.test("food that isn't fresh never fills the list, wherever the word stands", () => {
  for (const s of ["rice cooked last week, eggs, peas", "I have eggs and rice cooked yesterday", "pasta cooked yesterday, ham, peas", "beans cooked 3 days ago, rice", "I've rice left from yesterday, eggs", "half a tin of tuna, rice",
    "opened passata, pasta", "eggs, leftover chicken", "I have defrosted prawns and rice", "ham from last week, eggs", "I have old bread and eggs", "riso di ieri, uova"]) assertEquals(list(s), null, s);
  assertEquals([tooOld("rice cooked last week, eggs, peas"), tooOld("beans cooked 3 days ago, rice"), LEFTOVER.test("rice cooked yesterday, eggs")], [true, true, true]);
});
Deno.test("a food in a wish isn't a food they have", () => {
  for (const s of ["I have rice, easy chicken dinner please", "I have eggs, rice, something with chicken please", "eggs, rice, less milk", "I have eggs, fancy salmon tonight", "I have rice, chicken recipe ideas"]) assertEquals(list(s), null, s);
});
Deno.test("foods without commas stay apart, or nothing is guessed", () => {
  assertEquals(list("chicken rice broccoli"), ["chicken", "rice", "broccoli"]);
  assertEquals(list("eggs milk bread"), ["eggs", "milk", "bread"]);
  for (const s of ["chicken rice", "coconut milk rice eggs", "I have chicken pizza"]) { const l = list(s); if (l && l.length === 1 && s === "chicken rice") throw new Error(s); if (l?.includes("milk")) throw new Error(`${s}: ${l}`); }
  assertEquals(list("chicken stock, rice"), ["chicken stock", "rice"]);
});
Deno.test("what visitors type", () => {
  const E = ["eggs", "rice", "spinach"];
  for (const s of ["I have eggs, rice and spinach", "eggs, rice, spinach", "Hi! I have eggs, rice and spinach", "I have eggs, rice and spinach, what can I make?", "I have eggs rice and spinach what can I cook tonight", "- eggs\n- rice\n- spinach", "• eggs\n• rice\n• spinach",
    "eggs, rice, spinach \u{1F60A}", "at home I have eggs, rice, spinach", "I’ve got eggs, rice and some spinach", "eggs, rice, spinach. Dinner for 2 please", "I only have eggs, rice and spinach", "eggs + rice + spinach", "eggs\nrice\nspinach", "we have eggs, rice, spinach, salt and pepper"]) assertEquals(list(s), E, s);
});
Deno.test("a sign that means no is still no plain list", () => {
  for (const s of ["eggs, rice, \u{1F6AB} nuts", "eggs\nrice\n- nuts", "eggs, rice -nuts", "milk, \u{1F922}"]) assertEquals(list(s), null, s);
});

Deno.test("second check: dates, wishes and changed foods never pass as fresh foods they have", () => {
  for (const s of ["ham 20/12, eggs, rice", "milk 18.12, eggs", "eggs, ham from Friday", "I have flour, cheese and potatoes. Pizza?", "I have potatoes, carrots, make soup",
    "I have tomatoes, garlic and basil. Pasta?", "I have rice. chicken?", "I have rice or pasta", "eggs, rice, homemade soup"]) assertEquals(typedNames(s), null, s);
  for (const [s, food, want] of [["I also have rice I cooked last week", "rice", "cooked"], ["I also have half a tin of tuna", "tuna", "opened"], ["I also have tuna, open since Monday", "tuna", "opened"],
    ["I also have rice and leftover chicken", "rice", null], ["I also have rice and leftover chicken", "chicken", "cooked"], ["half a bag of rice", "rice", null], ["I have an open pack of pasta", "pasta", null],
    ["also got tinned tuna and eggs", "tinned tuna", null], ["ho anche riso cotto ieri", "riso", "cooked"], ["cooked ham and eggs", "ham", null]] as const) assertEquals(notFresh(s, food), want, `${s} / ${food}`);
  for (const [s, n] of [["I have eggs and rice for dinner tonight", 2], ["Ive got eggs n rice", 2], ["ho solo pasta e uova", 2], ["in frigo ho uova, prosciutto e mozzarella", 3], ["eggs, rice, garlic, chilli", 4],
    ["ho uova, zucchine e pasta, cosa cucino?", 3], ["eggs, potatoes, onions - ideas?", 3], ["sweet potatoes, chickpeas, spinach, coconut milk", 4]] as const) assertEquals(typedNames(s)?.length, n as number, s);
  assertEquals([mustStay("vegetarian please"), mustStay("walnuts make my guest itchy"), mustStay("my son can't do dairy"), mustStay("something quicker"), mustStay("more spicy")], [true, true, true, false, false]);
});
