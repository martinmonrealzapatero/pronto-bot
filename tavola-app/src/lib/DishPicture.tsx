// A dish's picture: always a real photo for its kind of dish (dishes.ts).
import { Image } from "react-native";
import { Dish, photoFor } from "./dishes";

export function DishPicture({ dish, height, round = 0 }: { dish: Dish; height: number; round?: number }) {
  return <Image source={photoFor(dish.title)} style={{ width: "100%", height, borderRadius: round }} resizeMode="cover" accessibilityIgnoresInvertColors />;
}
