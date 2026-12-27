// The allergy text box at sign-up (28 Dec), from what is typed to what the server blocks.
import { readAllergies } from "../../tavola-app/src/lib/allergy-words.ts";
import { allergenWords, isBlocked, typedAllergies, withoutAllergyWords } from "../../supabase/functions/_shared/safety.ts";
import { dislikeWords } from "../../supabase/functions/_shared/dislikes.ts";
const list = (typed: string) => {
  const r = readAllergies(typed); const saved = r.words.map((x) => `${x} allergy`).join(", ");
  return [...r.keys.flatMap(allergenWords), ...dislikeWords(withoutAllergyWords(saved)), ...typedAllergies(saved).flatMap(allergenWords)].map((w) => w.toLowerCase().trim());
};
const no = (typed: string, ...dishes: string[]) => dishes.forEach((d) => { if (!isBlocked(d, list(typed))) throw new Error(`${typed}: "${d}" should be blocked`); });
const yes = (typed: string, ...dishes: string[]) => dishes.forEach((d) => { if (isBlocked(d, list(typed))) throw new Error(`${typed}: "${d}" should be fine`); });
Deno.test("typed allergies are blocked, commas or not", () => {
  no("peanuts, milk and kiwi", "Peanut noodles", "Mozzarella salad", "Kiwis"); no("peanuts milk kiwi", "Peanut noodles", "Mozzarella salad", "Kiwis"); no("strawberries kiwi mango", "Strawberry risotto", "Kiwis", "Mango rice");
  no("walnuts eggs", "Walnut pasta", "Potato omelette"); no("I'm allergic to strawberries and eggs", "Strawberries with cream", "Potato omelette"); no("severe peach allergy", "Grilled peaches");
  no("lactose intolerant", "Mozzarella salad"); no("celiaca", "Spaghetti al pomodoro"); no("gambas y huevos", "Prawn tacos", "Potato omelette"); no("shellfish", "Prawn tacos", "Mussels in tomato sauce"); no("passion fruit", "Passion fruit tart");
  no("strawberries kiwi mango peaches tomatoes pineapple", "Strawberry risotto", "Tomato soup", "Grilled peaches");
});
Deno.test("typos of the common ones", () => { no("penuts", "Peanut noodles"); no("glutten", "Spaghetti al pomodoro"); no("shelfish", "Prawn tacos"); no("lactosse", "Mozzarella salad"); no("almods", "Almond cake"); no("musterd", "Chicken with mustard"); });
Deno.test("other food stays", () => { yes("kiwi", "Apple pancakes", "Tomato pasta"); yes("strawberries", "Fried rice with egg"); no("celery", "Tomato soup"); yes("celery", "Apple pancakes"); yes("melon, lemon", "Rice with egg"); });
Deno.test("nothing typed, or 'none'", () => { for (const x of ["", " ", "none", "No", ","]) if (readAllergies(x).labels.length) throw new Error(x); });
