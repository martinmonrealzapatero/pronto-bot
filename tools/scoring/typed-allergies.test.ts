// Allergies typed as food at sign-up are kept out of dishes as strictly as ticked ones.
import { allergenWords, isBlocked, typedAllergies, withoutAllergyWords } from "../../supabase/functions/_shared/safety.ts";
import { dislikeWords } from "../../supabase/functions/_shared/dislikes.ts";
const words = (saved: string) => [...dislikeWords(withoutAllergyWords(saved)), ...typedAllergies(saved).flatMap(allergenWords)].map((w) => w.toLowerCase().trim());
const no = (saved: string, dish: string) => { if (!isBlocked(dish, words(saved))) throw new Error(`${saved}: "${dish}" should be blocked`); };
const yes = (saved: string, dish: string) => { if (isBlocked(dish, words(saved))) throw new Error(`${saved}: "${dish}" should be fine`); };
Deno.test("typed fruit, one or many", () => {
  for (const s of ["strawberries", "strawberry", "strawberry allergy", "allergic to strawberries", "I'm allergic to strawberries"]) { no(s, "Strawberries"); no(s, "Strawberry risotto"); no(s, "Fragole"); yes(s, "Apple pancakes"); }
  no("cherries", "Cherries"); no("cherry", "Black cherries with ricotta"); no("blueberries", "Yogurt with blueberries"); no("kiwi", "Kiwis"); no("peaches", "Peaches"); no("peach", "Grilled peaches"); no("tomatoes", "Tomato soup"); no("anchovies", "Anchovies on toast"); no("curry", "Curries");
});
Deno.test("typed allergy names", () => {
  no("nuts", "Spinach salad with walnuts"); no("nut allergy", "Hazelnut spread toast"); no("nuts", "Peanut noodles"); no("gluten", "Toasted bread"); no("coeliac", "Spaghetti al pomodoro"); no("lactose", "Milk rice"); no("lactose intolerance", "Mozzarella salad");
  no("shellfish", "Prawn tacos"); no("egg allergy", "Hazelnut spread crêpes"); no("allergic to milk", "Butter pasta"); no("sesame", "Tahini bowl"); no("coriander, nuts", "Pesto with pine nuts"); no("i am allergic to fish and nuts", "Salmon with rice");
});
Deno.test("a dislike stays a dislike", () => {
  yes("milk", "Mozzarella salad"); yes("soy sauce", "Tofu with rice"); yes("coriander", "Bread with ham"); no("coriander", "Coriander rice"); yes("celery", "Tomato soup"); yes("strawberries", "Fried rice with egg"); yes("pine nuts", "Almond cake");
});
Deno.test("the box for another allergy: every food is saved with the word allergy", () => {
  no("coriander, milk allergy", "Mozzarella salad"); no("eggs allergy", "Mayonnaise sandwich"); no("strawberries allergy", "Strawberries with cream"); no("kiwi allergy, peach allergy", "Grilled peaches"); no("wheat allergy", "Spaghetti");
  no("walnuts allergy", "Walnut pasta"); no("prawns allergy", "Crab cakes"); no("mango allergy", "Mango rice"); yes("mango allergy", "Tomato pasta"); no("allergic to eggs, milk and nuts", "Mozzarella salad"); no("allergic to eggs, milk and nuts", "Walnut bread");
});
Deno.test("other ways to say it", () => {
  for (const x of ["gluten free", "celiachia", "celíaco", "intollerante al glutine", "coeliac disease"]) no(x, "Spaghetti al pomodoro");
  for (const x of ["dairy products", "latticini", "lácteos", "alergia a la leche", "allergia al latte"]) no(x, "Mozzarella salad");
  for (const x of ["nuts (severe)", "frutos secos", "allergia alle noci", "alergia a las almendras", "allergia alle mandorle"]) no(x, "Walnut and almond cake");
  for (const x of ["severe strawberry allergy", "allergia alle fragole", "alergia a las fresas", "alergic to strawberries", "alérgica a las fresas"]) no(x, "Strawberry risotto");
  no("crostacei", "Prawn tacos"); no("molluscs", "Mussels in tomato sauce"); no("alergia a los huevos", "Potato omelette");
});
Deno.test("fruit and more in Italian and Spanish", () => {
  no("maní allergy", "Peanut noodles"); no("groundnuts allergy", "Peanut noodles"); no("cerezas allergy", "Cherries"); no("pesche allergy", "Grilled peaches"); no("melocotón allergy", "Peach salad"); no("manzana allergy", "Apple cake"); no("tomate allergy", "Tomato pasta"); no("ajo allergy", "Garlic bread"); no("plátano allergy", "Banana pancakes");
  yes("peaches", "Pesce al forno"); yes("apples", "Potato soup"); yes("garlic", "Tomato pasta"); no("aglio", "Spaghetti aglio e olio"); yes("ajo allergy", "Tomato salad"); yes("tomatoes", "Rice with egg"); yes("apples", "Pineapple rice");
});
