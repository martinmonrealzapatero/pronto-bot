// A dish's picture: its own photo when the server matched a cookbook dish
// (dish-photo.ts), otherwise a real photo for its kind of dish (dishes.ts).
// others: the titles of the ideas shown with it, so each gets its own photo.
import { useState } from "react";
import { Image } from "react-native";
import { Dish, ownPhoto, photoFor } from "./dishes";

export function DishPicture({ dish, height, round = 0, others }: { dish: Dish; height: number; round?: number; others?: string[] }) {
  const [failed, setFailed] = useState(false);
  const own = failed ? null : ownPhoto(dish.photo);
  return <Image source={own ?? photoFor(dish.title, others)} onError={() => setFailed(true)} style={{ width: "100%", height, borderRadius: round }} resizeMode="cover" accessibilityIgnoresInvertColors />;
}
