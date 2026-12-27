import { assertEquals } from "jsr:@std/assert@1.0.13";
import { dishPhotos, type PhotoRecipe } from "../_shared/dish-photo.ts";
import { PHOTO_SEEN } from "../_shared/photo-seen.ts";

const book: PhotoRecipe[] = [
  { id: "aglio", title: "Spaghetti aglio, olio e peperoncino", kind: "pasta", foods: ["dry_pasta", "garlic"], photo_key: "spaghetti_aglio_olio" },
  { id: "peas", title: "Small pasta with soft peas and egg", kind: "pasta", foods: ["dry_pasta", "peas", "eggs"], photo_key: "pasta_peas_egg" },
  { id: "brodo", title: "Tortellini in brodo", kind: "filled_pasta", foods: ["filled_pasta", "stock"], photo_key: "tortellini_in_brodo" },
  { id: "pancakes", title: "Banana pancakes", kind: "pancakes", foods: ["banana", "eggs", "flour"], photo_key: "banana_pancakes" },
];
const idea = (title: string, kind: string | undefined, words: string) => ({ title, kind, words });

// Since 26 Dec photos are matched on what they show (photo-seen.ts); the full set of checks is in
// tools/scoring/dish-photo.test.ts, against the real cookbook.
Deno.test("never a meat, fish or egg that isn't in the idea", () => {
  const animal = ["eggs", "prawns", "salmon", "tuna_tin", "chicken_breast", "minced_beef", "beef_steak", "sausage", "ham", "pancetta", "anchovies"];
  for (const [t, k, w] of [["Fusilli with peas", "pasta", "Fusilli ; Peas"], ["Mushroom fried rice", "rice", "Rice ; Mushrooms"], ["Bean burger", "burger", "Burger buns ; Beans"], ["Courgette curry", "curry", "Courgettes ; Chopped tomatoes"]]) {
    const [p] = dishPhotos([idea(t, k, w)], book);
    assertEquals(p ? PHOTO_SEEN[p].see.filter((f) => animal.includes(f)) : [], [], t);
  }
});

Deno.test("broth shows: pan-fried tortellini don't get the soup photo", () => {
  assertEquals(PHOTO_SEEN[dishPhotos([idea("Tortellini with speck", "filled_pasta", "Tortellini ; Speck")], book)[0] ?? ""]?.form, "filled");
  assertEquals(dishPhotos([idea("Tortellini in broth", "filled_pasta", "Tortellini")], book), ["tortellini_in_brodo"]);
});

Deno.test("a cookbook dish gets its own photo, and no photo is used twice in one set", () => {
  assertEquals(dishPhotos([idea("Banana pancakes", "pancakes", "Bananas ; Eggs ; Flour")], book), ["banana_pancakes"]);
  const set = dishPhotos([idea("Fusilli with pesto", "pasta", "Fusilli ; Pesto"), idea("Penne with pesto", "pasta", "Penne ; Pesto"), idea("Short pasta with pesto", "pasta", "Fusilli ; Pesto")], book).filter(Boolean);
  assertEquals(new Set(set).size, set.length);
});
