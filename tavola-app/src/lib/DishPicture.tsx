// A dish's picture: a bundled photo for its kind of dish, or else its own
// food picture, big, on green (dishes.ts says which).
import { Image, Text, View } from "react-native";
import { Dish, photoFor } from "./dishes";
import { ICONS } from "./icons";
import { color, web } from "./theme";

export function DishPicture({ dish, height, round = 0 }: { dish: Dish; height: number; round?: number }) {
  const photo = photoFor(dish.title);
  if (photo) return <Image source={photo} style={{ width: "100%", height, borderRadius: round }} resizeMode="cover" accessibilityIgnoresInvertColors />;
  // No photo for this kind of dish: its own picture, big, on green.
  const pic = ICONS[dish.emoji];
  return (
    <View style={[{ width: "100%", height, borderRadius: round, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
      web({ backgroundImage: "radial-gradient(70% 90% at 50% 40%, #FFFFFF 0%, #E4F4EA 70%)" })]}>
      {pic ? <Image source={pic} style={{ width: height * 0.55, height: height * 0.55 }} /> : <Text style={{ fontSize: height * 0.4 }}>{dish.emoji}</Text>}
    </View>
  );
}

