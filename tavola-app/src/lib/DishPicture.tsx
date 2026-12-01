// A dish's picture: always a real photo for its kind of dish (dishes.ts).
// others: the titles of the ideas shown with it, so each gets its own photo.
import { Image } from "react-native";
import { Dish, photoFor } from "./dishes";

export function DishPicture({ dish, height, round = 0, others }: { dish: Dish; height: number; round?: number; others?: string[] }) {
  return <Image source={photoFor(dish.title, others)} style={{ width: "100%", height, borderRadius: round }} resizeMode="cover" accessibilityIgnoresInvertColors />;
}
