import { assertEquals } from "jsr:@std/assert@1.0.13";
import { dishPhotos, type PhotoRecipe } from "../_shared/dish-photo.ts";

const book: PhotoRecipe[] = [
  { id: "aglio", title: "Spaghetti aglio, olio e peperoncino", kind: "pasta", foods: ["dry_pasta", "garlic"], photo_key: "spaghetti_aglio_olio" },
  { id: "peas", title: "Small pasta with soft peas and egg", kind: "pasta", foods: ["dry_pasta", "peas", "eggs"], photo_key: "pasta_peas_egg" },
  { id: "brodo", title: "Tortellini in brodo", kind: "filled_pasta", foods: ["filled_pasta", "stock"], photo_key: "tortellini_in_brodo" },
  { id: "pancakes", title: "Banana pancakes", kind: "pancakes", foods: ["banana", "eggs", "flour"], photo_key: "banana_pancakes" },
];
const idea = (title: string, kind: string | undefined, words: string) => ({ title, kind, words });

Deno.test("a photo only when every food it shows is in the idea", () => {
  assertEquals(dishPhotos([idea("Pasta with peas and egg", "pasta", "Fusilli ; Peas ; Eggs")], book), ["pasta_peas_egg"]);
  // No peas: the plain pasta photo, never the one with peas.
  assertEquals(dishPhotos([idea("Cheesy egg-fried fusilli", "pasta", "Fusilli ; Eggs")], book), ["spaghetti_aglio_olio"]);
});

Deno.test("broth shows: pan-fried tortellini don't get the soup photo", () => {
  assertEquals(dishPhotos([idea("Tortellini with speck", "filled_pasta", "Tortellini ; Speck")], book), [null]);
  assertEquals(dishPhotos([idea("Tortellini in broth", "filled_pasta", "Tortellini")], book), ["tortellini_in_brodo"]);
});

Deno.test("the same kind of dish only, never without a kind, never twice in one set", () => {
  assertEquals(dishPhotos([idea("Banana pancakes", "dessert", "Bananas ; Eggs")], book), [null]);
  assertEquals(dishPhotos([idea("Banana pancakes", undefined, "Bananas ; Eggs")], book), [null]);
  assertEquals(dishPhotos([idea("Fusilli with egg", "pasta", "Eggs"), idea("Penne with egg", "pasta", "Penne")], book),
    ["spaghetti_aglio_olio", null]);
});
