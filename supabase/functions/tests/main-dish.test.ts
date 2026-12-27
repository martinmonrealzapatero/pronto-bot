// Lunch and dinner ideas are main dishes (main-dish.ts).
import { assert } from "jsr:@std/assert@1.0.13";
import { isMainDish, wantsSweetOrBreakfast } from "../_shared/main-dish.ts";

const foods = (...names: string[]) => names.map((n) => ({ name: n.replace("*", ""), food_group: n.startsWith("*") ? "drink" : "pantry" }));

Deno.test("main dish: desserts, drinks, snacks and cereal are not dinner", () => {
  assert(!isMainDish("dessert", foods("Ricotta", "Strawberries")));
  assert(!isMainDish("other", foods("*Milk", "Cocoa powder", "Hazelnut spread")));
  assert(!isMainDish("other", foods("Peanut butter", "Corn flakes", "Honey")));
  assert(!isMainDish("tacos", foods("Tortillas", "Shortbread", "*Red wine")));
  assert(!isMainDish("toast", foods("Bread", "Jam")));
  assert(!isMainDish("porridge", foods("Oats", "Banana")));
  assert(!isMainDish("pancakes", foods("Flour", "Eggs", "Milk", "Jam")));
});
Deno.test("main dish: simple and savoury food stays", () => {
  assert(isMainDish("toast", foods("Bread", "Ham")));
  assert(isMainDish("omelette", foods("Eggs", "Butter")));
  assert(isMainDish("toast", foods("Bread", "Butter"))); // plain, but nothing sweet about it
  assert(isMainDish("pancakes", foods("Flour", "Eggs", "Cabbage")));
  assert(isMainDish("salad", foods("Pears", "Walnuts", "Gorgonzola")));
  assert(isMainDish("curry", foods("Chicken thighs", "*Coconut drink")));
  assert(isMainDish("fritters", foods("Fish cakes")) && isMainDish("roast", foods("Honey mustard chicken")) && isMainDish("tray_bake", foods("Sweet potatoes")));
});
Deno.test("main dish: asking for something sweet or a breakfast food turns the rule off", () => {
  for (const t of ["something sweet", "What I want: pancakes", "a dessert with the ricotta", "breakfast for dinner"]) assert(wantsSweetOrBreakfast(t), t);
  for (const t of ["", "Something light and fresh.", "sweet potato curry", "sweet and sour chicken", "no dessert please", "nothing sweet"]) assert(!wantsSweetOrBreakfast(t), t);
  assert(wantsSweetOrBreakfast("use the bananas", foods("Bananas")) && !wantsSweetOrBreakfast("use the ham", foods("Ham")));
});
