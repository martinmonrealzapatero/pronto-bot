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
