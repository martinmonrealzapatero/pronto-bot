// "Still have the bulgur?" about a food an idea rests on (Martin, 26 Dec): asked where the answer
// brings dinner closer, one at a time, and never in the way of picking a dish.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useDishes, type Dish } from "./dishes";
import { ring } from "./ui";
import { color, font, size, space } from "./theme";

export function StillHave({ dish, named, after }: { dish: Dish; named?: boolean; after?: (have: boolean) => void }) {
  const d = useDishes();
  if (!dish.ask) return null;
  const many = /[^s]s$/i.test(dish.ask.name);
  const answer = (have: boolean) => d.stillHave(dish, have).then(() => after?.(have)).catch(() => {});
  return (
    <View style={s.box} accessibilityLiveRegion="polite">
      <Text style={s.text}>
        <Text style={{ fontFamily: font.bodyBold }}>{`Still have the ${dish.ask.name}?`}</Text>
        {named ? ` ${dish.title} needs ${many ? "them" : "it"}.` : ` This dish needs ${many ? "them" : "it"}.`}
      </Text>
      {d.busy ? <Text style={s.text}>{d.busy}</Text> : (
        <View style={s.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={`No, the ${dish.ask.name} ${many ? "are" : "is"} gone. Pronto finds another dish.`} onPress={() => answer(false)}
            style={({ pressed, focused }: any) => [s.btn, pressed && { opacity: 0.8 }, ring(focused)]}><Text style={s.no}>No, another dish</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Yes, I still have the ${dish.ask.name}`} onPress={() => answer(true)}
            style={({ pressed, focused }: any) => [s.btn, s.yes, pressed && { opacity: 0.8 }, ring(focused)]}><Text style={[s.no, { color: "#FFFFFF" }]}>Yes</Text></Pressable>
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  box: { backgroundColor: color.leaf, borderRadius: 20, padding: space(4), gap: space(3) },
  text: { fontFamily: font.body, fontSize: size.s, lineHeight: 22, color: "#0B4A30" },
  row: { flexDirection: "row", gap: space(2) },
  btn: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  yes: { backgroundColor: "#0F5C36" },
  no: { fontFamily: font.bodyBold, fontSize: size.s, color: "#0B4A30" },
});
