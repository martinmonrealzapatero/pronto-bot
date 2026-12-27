// A dish's picture: the closest honest photo from the cookbook (dish-photo.ts on the server).
// When none is close enough, a photo of a food that is really in the dish (Martin, 26 Dec: "tuna
// and taralli bites" showed radishes), never raw meat, fish or eggs. The general photo for its
// kind is not used any more (27 Dec: any pasta got spaghetti with meatballs): the last resort is a set table without food. others: the titles shown with it, so each gets its own photo.
import { useState } from "react";
import { Image, ImageSourcePropType } from "react-native";
import type { Item } from "./api";
import { Dish, NO_FOOD, ownPhoto } from "./dishes";
import { preciseFor } from "./kitchen";

const RAW = /chicken|beef|pork|veal|lamb|turkey|rabbit|mince|burger|sausage|steak|meat|fish|prawn|salmon|cod|hake|squid|\beggs?\b/i;
// Foods that say little about the dish: a pile of lemons is no picture of lemon chicken (Martin, 27 Dec).
const PLAIN = /lemon|lime\b|onion|shallot|garlic|\brice\b|pasta|spaghetti|penne|fusilli|noodle|flour|butter|\boil\b|stock|milk|yog|parmesan|grana|pecorino|salt|pepper(corn|$)|sugar|honey|vinegar|mustard/i;
function foodPhoto(dish: Shown, others: string[]): ImageSourcePropType | null {
  const safe = (dish.uses ?? []).filter((u) => !RAW.test(u.name));
  // Tinned fish close up isn't appetising: only when there is nothing else to show.
  const nice = safe.filter((u) => !/tuna|anchov|sardine|mackerel/i.test(u.name));
  const main = nice.filter((u) => !PLAIN.test(u.name) || /bell|sweet pepper|filled|ravioli|tortell/i.test(u.name));
  const foods = main.length ? main : nice.length ? nice : safe;
  // The food its name says first, then the next one for a second dish beside it.
  const at = (n: string) => { const i = dish.title.toLowerCase().indexOf(n.toLowerCase().split(" ")[0].slice(0, 5)); return i < 0 ? 999 : i; };
  const pics = [...foods].sort((a, b) => at(a.name) - at(b.name))
    .map((u) => preciseFor({ name: u.name, group: u.group ?? "", icon: u.icon } as Item, "m")).filter(Boolean) as ImageSourcePropType[];
  return pics.length ? pics[Math.max(0, others.indexOf(dish.title)) % pics.length] : null;
}

// The pictures to try for a dish, best first; the last one is in the app itself, so there is always one.
type Shown = Pick<Dish, "title" | "photo" | "uses">;
export function dishImages(dish: Shown, others: string[] = [dish.title], size: "l" | "m" = "l"): ImageSourcePropType[] {
  return [ownPhoto(dish.photo, size), foodPhoto(dish, others), NO_FOOD].filter(Boolean) as ImageSourcePropType[];
}

export function DishPicture({ dish, height, round = 0, others }: { dish: Dish; height: number; round?: number; others?: string[] }) {
  const [failed, setFailed] = useState(0);
  const tries = dishImages(dish, others);
  return <Image source={tries[Math.min(failed, tries.length - 1)]} onError={() => setFailed((n) => n + 1)} style={{ width: "100%", height, borderRadius: round }} resizeMode="cover" accessibilityIgnoresInvertColors />;
}
