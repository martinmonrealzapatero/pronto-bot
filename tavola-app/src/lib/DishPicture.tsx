// A dish's picture: its own photo, or the closest honest dish (dish-photo.ts on the server decides).
// Without one, a set table. Never a raw ingredient (Martin, 28 Dec: raw peppers and courgettes as
// dishes "look really crap"), nor the general photo for its kind (27 Dec).
import { useState } from "react";
import { Image, ImageSourcePropType } from "react-native";
import { Dish, NO_FOOD, ownPhoto } from "./dishes";

// The pictures to try for a dish, best first; the last one is in the app itself, so there is always one.
export function dishImages(dish: { photo?: string | null }, size: "l" | "m" = "l"): ImageSourcePropType[] {
  return [ownPhoto(dish.photo, size), NO_FOOD].filter(Boolean) as ImageSourcePropType[];
}

export function DishPicture({ dish, height, round = 0 }: { dish: Dish; height: number; round?: number }) {
  const [failed, setFailed] = useState(0);
  const tries = dishImages(dish);
  return <Image source={tries[Math.min(failed, tries.length - 1)]} onError={() => setFailed((n) => n + 1)} style={{ width: "100%", height, borderRadius: round }} resizeMode="cover" accessibilityIgnoresInvertColors />;
}
