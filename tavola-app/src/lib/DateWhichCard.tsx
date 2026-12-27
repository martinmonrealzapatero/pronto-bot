// "Is 20 December the expiry date, or the day you bought it?" above the dishes, in the style of
// "Still have the bulgur?" (Martin, 27 Dec). One question at a time.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useDishes } from "./dishes";
import { ring } from "./ui";
import { color, font, size, space } from "./theme";

export function DateWhichCard() {
  const d = useDishes();
  const a = d.dateAsks[0];
  if (!a) return null;
  return (
    <View style={s.box} accessibilityLiveRegion="polite">
      <Text style={s.text}>
        <Text style={{ fontFamily: font.bodyBold }}>{`The ${a.name}: ${a.date}`}</Text>
        {"\nIs that the expiry date, or the day you bought it?"}
      </Text>
      <View style={s.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${a.date} is the expiry date of the ${a.name}`} onPress={() => d.answerDate(a, true)}
          style={({ pressed, focused }: any) => [s.btn, pressed && { opacity: 0.8 }, ring(focused)]}><Text style={s.label}>Expiry date</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`I bought the ${a.name} on ${a.date}`} onPress={() => d.answerDate(a, false)}
          style={({ pressed, focused }: any) => [s.btn, pressed && { opacity: 0.8 }, ring(focused)]}><Text style={s.label}>Purchase date</Text></Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  box: { backgroundColor: color.leaf, borderRadius: 20, padding: space(4), gap: space(3) },
  text: { fontFamily: font.body, fontSize: size.s, lineHeight: 22, color: "#0B4A30" },
  row: { flexDirection: "row", gap: space(2) },
  btn: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  label: { fontFamily: font.bodyBold, fontSize: size.s, color: "#0B4A30" },
});
