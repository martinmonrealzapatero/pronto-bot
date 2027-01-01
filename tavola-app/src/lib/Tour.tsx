// The first-use tour (Martin, 17 November): three short steps that point at
// the real buttons in the tab bar, with Skip. Shown once per person (saved on
// their account); "Show the tour again" in My profile replays it. The card sits
// just above the tab bar and its arrow is placed by percent, so it lines up
// on any screen width.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFeed } from "./feed";
import { useDocked } from "./ProntoBubble";
import { Action, T } from "./ui";
import { color, font, glow, radius, size, space } from "./theme";

// tab: which tab the arrow points at (0 Home, 1 Kitchen, 2 Profile, 3 Report).
const STEPS = [
  { tab: 1, go: "/fridge", title: "1 · Add a receipt", text: "In Kitchen, tap this button at the top right and take a photo of your supermarket receipt. Pronto fills your kitchen for you.", pill: true },
  { tab: 0, go: "/", title: "2 · What to eat", text: "On Home, say when and how you feel. Pronto shows dishes from your food, with the recipe and a step-by-step mode." },
  { tab: 0, go: "/", title: "3 · Stuck? Ask Pronto", text: "Tap him, beside the menu, whenever you have a question. You can drag him anywhere you like." },
];
const TAB_BAR = 84; // the floating bar and its margin

export function Tour() {
  const feed = useFeed();
  const insets = useSafeAreaInsets();
  const [n, setN] = useState(0);
  const docked = useDocked();
  if (!feed.tour) return null;
  const step = STEPS[n];
  const finish = (reached: number) => { feed.tourDone(reached).catch(() => {}); setN(0); };
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
      <View style={s.dim} pointerEvents="none" />
      <View style={[s.card, glow.panel, { bottom: TAB_BAR + insets.bottom + space(3) }]}
        accessibilityRole="alert" accessibilityLabel={`${step.title}. ${step.text}`}>
        <Text style={s.title}>{step.title}</Text>
        <T style={{ marginTop: space(2) }}>{step.text}</T>
        {/* The real button's look, so it's easy to spot (Martin, 30 Nov). */}
        {"pill" in step && step.pill && (
          <View style={s.pillRow} importantForAccessibility="no-hide-descendants">
            <View style={s.pill}><Text style={s.pillText}>+  Receipt</Text></View>
            <Text style={s.pillWhere}>top right of Kitchen</Text>
          </View>
        )}
        <View style={s.row}>
          <Action kind="quiet" label="Skip" onPress={() => finish(n)} />
          <View style={{ flex: 1 }} />
          <Action kind="strong" label={n === STEPS.length - 1 ? "Got it" : "Next"}
            onPress={() => {
              if (n === STEPS.length - 1) { router.navigate("/"); return finish(STEPS.length); }
              router.navigate(STEPS[n + 1].go as any);
              setN(n + 1);
            }} />
        </View>
        {/* The menu gives up a fifth of the width to Pronto while he sits beside it. */}
        {(n < STEPS.length - 1 || docked) && <View style={[s.arrow, { left: n === STEPS.length - 1 ? "92%" : `${(step.tab + 0.5) * (docked ? 20.4 : 25)}%` }]} />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.45)" },
  card: {
    position: "absolute", left: space(4), right: space(4), maxWidth: 520, alignSelf: "center",
    backgroundColor: color.deep, borderRadius: radius.l, borderWidth: 1, borderColor: color.edgeStrong, padding: space(5),
  },
  title: { fontFamily: font.bodyBold, fontSize: size.l, color: color.text },
  pillRow: { flexDirection: "row", alignItems: "center", gap: space(3), marginTop: space(3) },
  pill: { height: 40, borderRadius: radius.btn, paddingHorizontal: space(4), justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: color.text },
  pillText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text },
  pillWhere: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  row: { flexDirection: "row", alignItems: "center", marginTop: space(4), gap: space(3) },
  arrow: {
    position: "absolute", bottom: -10, marginLeft: -10, width: 20, height: 20, transform: [{ rotate: "45deg" }],
    backgroundColor: color.deep, borderRightWidth: 1, borderBottomWidth: 1, borderColor: color.edgeStrong,
  },
});
