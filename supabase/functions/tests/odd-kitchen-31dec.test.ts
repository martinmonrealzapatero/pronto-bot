// Martin's test kitchen of odd foods (31 Dec 2026): what went wrong, kept from coming back.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { foodKeys } from "../_shared/base-recipes.ts";
import { blockedByAny, blockedByDislike, dislikeWords } from "../_shared/dislikes.ts";
import { isBlocked } from "../_shared/safety.ts";

Deno.test("coconut milk isn't milk, liver isn't veal slices, and the odd foods are known", () => {
  const key = (n: string, g = "pantry") => foodKeys(n, g)[0];
  assertEquals([key("Coconut milk"), key("Fresh whole milk", "dairy"), key("Veal liver", "raw_meat"), key("Veal cutlets", "raw_meat")], ["coconut_milk", "milk", "liver", "veal"]);
  assertEquals([key("Smoked herring", "chilled_ready"), key("Kimchi", "chilled_ready"), key("Persimmons"), key("Cooked chestnuts"), key("Pineapple"), key("Fennel sausage", "raw_meat")], ["herring", "kimchi", "persimmon", "chestnuts", "pineapple", "sausage"]);
  assertEquals([key("Chestnut mushrooms"), key("Veal kidneys", "raw_meat")], ["mushroom", undefined]);
  assertEquals([key("Kidney beans"), key("Red kidney beans"), key("Liver pâté", "chilled_ready"), key("Tomato paste")], ["beans", "beans", undefined, "tomato_paste"]);
});
Deno.test("the faster check of dislikes gives the same answers", () => {
  const words = dislikeWords("type:spicy, type:pulses, olives, red peppers, corn, strawberries, coconut");
  const texts = ["Chickpea and Pepper Skillet", "Pasta with olive oil and black pepper", "Green beans with garlic", "Olives", "Strawberry toast", "Two strawberries", "Kimchi rice", "Coconut milk curry", "Peperoni rossi", "Season with salt and pepper", "Pop corn", "Corned beef", "Plain rice"];
  for (const t of texts) {
    assertEquals(blockedByAny(t, words), words.some((w) => blockedByDislike(t, w)), t);
    assertEquals(isBlocked(t, words), words.some((w) => blockedByDislike(t, w)), t);
  }
  assertEquals(texts.filter((t) => isBlocked(t, dislikeWords("red peppers"))), ["Chickpea and Pepper Skillet", "Peperoni rossi"]);
});
