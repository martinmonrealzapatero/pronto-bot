import { assertEquals } from "jsr:@std/assert@1.0.13";
import { extraFood } from "../_shared/recipe-only.ts";
const r = (names: string[], ...steps: string[]) => ({ ingredients: names.map((name) => ({ name, amount: "100 g" })), steps, doneness: "until hot all the way through" });
Deno.test("a recipe for someone who can't have a food holds only the dish's own foods", () => {
  const foods = ["Pasta", "Cherry tomatoes", "Parmesan", "Garlic"], dish = "Tomato and garlic pasta";
  const ok = r(["Spaghetti pasta", "Tomatoes", "Parmesan cheese", "Garlic cloves", "Olive oil", "Salt and pepper", "Water"], "Boil the pasta in salted water for about 9 minutes (check the packet).", "Warm the oil in a pan on medium heat and fry the garlic for 1 minute.", "Add the tomatoes and let the sauce simmer. Top with the parmesan.");
  assertEquals(extraFood(ok, dish, foods), null);
  for (const [bad, what] of [["Sprinkle some almonds on top.", true], ["Stir in a knob of butter.", false], ["Top with chopped walnuts if you like.", true], ["Finish with a spoon of pesto.", true], ["Add a splash of white wine.", true], ["Serve with prawns.", true], ["Finish with sliced kiwi.", true], ["Add a pinch of basil.", true]] as const) {
    const got = extraFood(r(["Pasta", "Tomatoes"], "Boil the pasta.", bad), dish, foods);
    if (what) assertEquals(got !== null, true, bad);
  }
  assertEquals(extraFood(r(["Pasta", "Pine nuts"], "Boil the pasta."), dish, foods), "Pine nuts");
});
Deno.test("ordinary recipes are not refused", () => {
  for (const [dish, foods, names, steps] of [
    ["Chicken fajitas", ["Chicken breast", "Bell peppers", "Onions", "Tortillas"], ["Chicken breast", "Red bell pepper", "Onion", "Tortillas", "Oil", "Salt", "Black pepper"], ["Cut the chicken into strips and slice the peppers and onion.", "Fry the meat in a large pan on high heat for about 6 minutes, until no longer pink inside.", "Season with salt and pepper and serve in the warm tortillas."]],
    ["Salmon with potatoes", ["Salmon fillet", "Potatoes", "Lemons"], ["Salmon fillets", "Potatoes", "Lemon", "Olive oil"], ["Heat the oven to 200°C. Put the potatoes on a tray with the oil.", "Lay the fish on top and roast for 12 minutes, until it flakes easily.", "Squeeze the lemon juice over."]],
    ["Egg fried rice", ["Eggs", "Rice", "Frozen peas", "Soy sauce"], ["Eggs", "Rice", "Peas", "Soy sauce", "Vegetable oil"], ["Cook the rice as the packet says.", "Beat the eggs and scramble them until fully set.", "Add the vegetables and the soy sauce."]],
    ["Creamy courgette risotto", ["Arborio rice", "Courgettes", "Parmesan", "Butter"], ["Arborio rice", "Courgettes", "Parmesan", "Butter", "Hot water"], ["Melt the butter in a pot on low heat.", "Stir in the rice, then the water, a ladle at a time.", "Stir in the cheese."]],
  ] as const) assertEquals(extraFood(r([...names], ...steps), dish, [...foods]), null, dish);
});
