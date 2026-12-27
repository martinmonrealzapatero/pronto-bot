// The third independent check (27 Dec): typed lists that used to go wrong.
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { mustStay } from "../_shared/limits.ts";
import { isBlocked } from "../_shared/safety.ts";
import { daysPast, LEFTOVER, notFresh, partAbout, saidLimits, saysDate, saysPackDate, saysTheyHave, tooOld, typedNames } from "../_shared/typed-foods.ts";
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

Deno.test("third check: clear cases of cooked and opened food in code, and everyday products left alone", () => {
  for (const [s, food] of [["I also have rice I made yesterday", "rice"], ["also rice from last night", "rice"], ["leftovers: rice and beans", "beans"], ["anche riso fatto ieri", "riso"], ["ho anche del riso cotto", "riso"], ["also defrosted mince", "mince"]] as const) assertEquals(notFresh(s, food), "cooked", s);
  for (const [s, food] of [["I also have opened oat milk", "oat milk"], ["also opened pasta sauce", "pasta sauce"], ["also the rest of a tin of tuna", "tuna"], ["also an open jar of pesto", "pesto"], ["also half a tin of coconut milk", "coconut milk"]] as const) assertEquals(notFresh(s, food), "opened", s);
  for (const [s, food] of [["also got prosciutto cotto", "prosciutto cotto"], ["also got baked beans", "baked beans"], ["also got panna cotta", "panna cotta"], ["also half a dozen eggs", "eggs"], ["also got roast chicken crisps", "roast chicken crisps"],
    ["also got half a kilo of tomatoes", "tomatoes"], ["mezzo litro di latte", "latte"], ["also bought milk, the shop was still open", "milk"], ["also got crispy fried onions", "fried onions"], ["an opened bag of rice", "rice"]] as const) assertEquals([notFresh(s, food), saysDate(s), tooOld(s)], [null, false, false], s);
  for (const s of ["also got 2-3 courgettes", "also got 1.5 kg potatoes", "1 margarine", "milk and bread on saturday"]) assertEquals(saysDate(s), false, s);
  assertEquals([daysPast("rice cooked on Monday", 0), daysPast("rice cooked on Friday", 0), daysPast("riso cotto venerd\u00ec", 3), daysPast("rice I made yesterday", 0)], [true, false, true, false]);
  assertEquals([saysPackDate("ham, use by 10 jan"), saysPackDate("chicken for friday"), saysDate("ham 20/12")], [true, false, true]);
  for (const s of ["I have tomatoes, potatoes - soup?", "chicken, rice, eggs, veggie only", "I have rice and eggs. chicken for dinner", "chicken cube, rice, eggs", "eggs, rice, prawns from friday"]) assertEquals(typedNames(s), null, s);
  for (const [s, n] of [["half a dozen eggs, rice", 2], ["prosciutto cotto, uova, pane", 3], ["baked beans, eggs, bread", 3], ["2-3 carrots, eggs, rice", 3]] as const) assertEquals(typedNames(s)?.length, n as number, s);
});

Deno.test("what someone at the table can't have is kept in code, from the sentence itself", () => {
  const out = (s: string, food: string) => isBlocked(food, saidLimits(s));
  for (const [s, food] of [["chicken, peanuts, noodles, kid has nut allergy", "Peanuts"], ["no nuts, my guest is allergic", "Walnuts"], ["I have milk but my son can't have it", "Milk"], ["dinner, my wife is dairy intolerant", "Butter"],
    ["eggs make my son itchy", "Eggs"], ["vegetarian please, my friend is coming", "Chicken breast"], ["mia moglie \u00e8 vegana", "Eggs"], ["mio figlio \u00e8 allergico alle uova", "Uova"], ["my guest is coeliac", "Spaghetti"],
    ["eggs and rice, my son is allergic to kiwi", "Kiwi"], ["my friend can\u2019t have shellfish", "Prawns"], ["walnuts make my guest itchy", "Walnuts"], ["rice, tuna, daughter is allergic to fish", "Tinned tuna"], ["i noci fanno male a mio figlio", "Noci"], ["milk upsets my stomach", "Milk"], ["nuts make me sick", "Walnuts"], ["my girlfriend doesn't eat meat", "Chicken breast"], ["la mia ragazza non mangia carne", "Pollo"]] as const) assert(out(s, food), `${s} / ${food}`);
  for (const [s, food] of [["chicken, peanuts, noodles, kid has nut allergy", "Chicken"], ["use dairy first", "Milk"], ["something with cheese", "Cheese"], ["I have eggs, rice and spinach", "Eggs"], ["nobody is allergic to nuts", "Walnuts"], ["not too heavy, something with eggs", "Eggs"],
    ["no onions please", "Eggs"], ["I can't do much tonight, maybe eggs", "Rice"], ["no cheese tonight", "Milk"], ["eggs and rice, my son is allergic to kiwi", "Eggs"], ["something quick, I'm tired", "Chicken"], ["upset stomach, something with rice please", "Rice"], ["my stomach hurts, just plain pasta tonight", "Pasta"], ["feeling ill, chicken soup please", "Chicken"], ["my kid is ill, can you do chicken soup", "Chicken"], ["I feel a bit sick, something plain with rice", "Rice"]] as const) assert(!out(s, food), `${s} / ${food}`);
});

Deno.test("old goes for the food it is said about", () => {
  assertEquals([tooOld(partAbout("I also got a new milk, the old one is finished", "milk")), tooOld(partAbout("also got eggs, and ham from last week", "eggs")), tooOld(partAbout("also got eggs, and ham from last week", "ham")), tooOld(partAbout("also milk, the old one from last week", "milk"))], [false, false, true, true]);
  assertEquals(notFresh("also the pasta we had for dinner yesterday", "pasta"), "cooked");
  for (const f of ["cooked beetroot", "cooked prawns"]) assertEquals(LEFTOVER.test(f), false, f);
  for (const [s, n] of [["eggs, corn, mayo, bread", 4], ["eggs, rice pls", 2]] as const) assertEquals(typedNames(s)?.length, n as number, s);
});
