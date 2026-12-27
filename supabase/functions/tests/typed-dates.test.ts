import { assertEquals } from "jsr:@std/assert@1.0.13";
import { dateOf, meaning, takeDates } from "../_shared/typed-dates.ts";
import { saysTheyHave, typedNames } from "../_shared/typed-foods.ts";
const T = "2026-12-27";
Deno.test("a date goes with its food; after today is the expiry date, before today is asked", () => {
  for (const [said, food, iso, what] of [
    ["ham 20/12, eggs, rice", "ham", "2026-12-20", "ask"], ["ham 10/1, eggs", "ham", "2027-01-10", "expiry"], ["ham 10/1, eggs", "eggs", null, null],
    ["milk 18.12, eggs", "milk", "2026-12-18", "ask"], ["eggs and ham 20 dec", "ham", "2026-12-20", "ask"], ["eggs and ham 20 dec", "eggs", "2026-12-20", "ask"], ["eggs, rice and ham 20/12", "rice", null, null], ["eggs, rice and ham 20/12", "eggs", null, null],
    ["ham 20-12, eggs", "ham", "2026-12-20", "ask"], ["ham 20-12-26, eggs", "ham", "2026-12-20", "ask"], ["ham 05-01", "ham", "2027-01-05", "expiry"], ["ham exp 5.1", "ham", "2027-01-05", "expiry"], ["10-12 eggs, rice", "eggs", null, null],
    ["milk and yoghurt expired 20/12, eggs", "milk", "2026-12-20", "expiry"], ["milk and yoghurt expired 20/12, eggs", "eggs", null, null], ["latte e yogurt scaduti il 20/12", "latte", "2026-12-20", "expiry"], ["ham and cheese 20/12", "ham", "2026-12-20", "ask"],
    ["also got milk 25/12 and ham 24/12", "milk", "2026-12-25", "ask"], ["latte 1.5 lt, uova", "latte", null, null], ["milk 1.5%, eggs", "milk", null, null], ["chicken 4.50, rice", "chicken", null, null], ["chicken for 2 at 8.10", "chicken", null, null], ["ham 12.50€", "ham", null, null],
    ["ham use by 20/12, eggs", "ham", "2026-12-20", "expiry"], ["ham, best before 3 jan, eggs", "ham", "2027-01-03", "expiry"], ["ham bought 20/12", "ham", "2026-12-20", "bought"],
    ["I bought ham on 20/12", "ham", "2026-12-20", "bought"], ["prosciutto scade il 5/1", "prosciutto", "2027-01-05", "expiry"], ["pollo comprato il 24 dicembre", "pollo", "2026-12-24", "bought"],
    ["ham 27/12", "ham", "2026-12-27", "ask"], ["ham 20/12/2026", "ham", "2026-12-20", "ask"], ["ham 20/12/25", "ham", "2025-12-20", "ask"], ["ham 12/20", "ham", "2026-12-20", "ask"],
    ["ham (20/12), eggs", "ham", "2026-12-20", "ask"], ["yoghurt Dec 24th, eggs", "yoghurt", "2026-12-24", "ask"], ["ham 31/02", "ham", null, null], ["2-3 courgettes, 1.5 kg potatoes", "potatoes", null, null], ["1/2 onion, eggs", "onion", null, null],
  ] as const) {
    const d = dateOf(food, takeDates(said, T).dates);
    assertEquals([d?.iso ?? null, d ? meaning(d, T) : null], [iso, what], said);
  }
});
Deno.test("a longer name takes the date from the shorter one", () => {
  const { dates } = takeDates("chicken stock 18/12 and chicken", T), all = ["chicken stock", "chicken"];
  assertEquals([dateOf("chicken stock", dates, all)?.iso, dateOf("chicken", dates, all)], ["2026-12-18", null]);
});
Deno.test("the foods are read without the dates", () => {
  const list = (s: string) => (saysTheyHave(s) ? typedNames(s) : null)?.map((x) => x.toLowerCase()) ?? null;
  for (const [s, foods] of [["ham 20/12, eggs, rice", ["ham", "eggs", "rice"]], ["I have ham use by 10 jan, eggs and rice", ["ham", "eggs", "rice"]], ["eggs, milk (18.12), bread", ["eggs", "milk", "bread"]], ["I bought ham on 20/12", ["ham"]],
    ["ho prosciutto che scade il 5/1, uova e pane", ["prosciutto", "uova", "pane"]], ["ham, best before 3 jan, eggs", ["ham", "eggs"]], ["ham 20-12, eggs", ["ham", "eggs"]], ["latte 1.5 lt, uova, pane", ["latte", "uova", "pane"]], ["2-3 carrots, eggs", ["carrots", "eggs"]]] as const) assertEquals(list(s), [...foods], s);
  for (const s of ["1/2 onion, eggs", "ham opened 20/12, eggs", "rice cooked 20/12, eggs", "ham 31/02, eggs", "yoghurt 6-12, eggs", "ham 5.1, eggs", "eggs, ham 5-1", "ham 20/12, eggs, my son can't have milk"]) assertEquals(list(s), null, s);
});
