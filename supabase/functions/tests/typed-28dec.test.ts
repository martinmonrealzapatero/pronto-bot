// The third independent check (27 Dec): typed lists that used to go wrong.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { LEFTOVER, saysTheyHave, tooOld, typedNames } from "../_shared/typed-foods.ts";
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
