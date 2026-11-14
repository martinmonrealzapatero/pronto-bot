import { Image, Text, View } from "react-native";
import { Item } from "./api";
import { emoji, flavour } from "./food";
import { ICONS } from "./icons";

// The food's picture, with a small flavour badge for fruit yogurts. Falls
// back to the emoji character if a picture is missing.
export function FoodIcon({ item, px }: { item: Item; px: number }) {
  const e = emoji(item);
  const f = flavour(item);
  const pic = (c: string, n: number) => ICONS[c]
    ? <Image source={ICONS[c]} style={{ width: n, height: n }} accessibilityIgnoresInvertColors />
    : <Text style={{ fontSize: n * 0.8, lineHeight: n }}>{c}</Text>;
  return (
    <View style={{ width: px, height: px }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {pic(e, px)}
      {f && <View style={{ position: "absolute", right: -px * 0.2, bottom: -px * 0.1 }}>{pic(f, Math.round(px * 0.5))}</View>}
    </View>
  );
}

