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
import { Action, T } from "./ui";
import { color, font, glow, radius, size, space } from "./theme";

// tab: which of the four tabs the arrow points at (0 My Pronto, 1 My fridge, 2 Add receipt, 3 My profile, 4 Report).
const STEPS = [
  { tab: 2, go: "/", title: "1 · Add a receipt", text: "Tap + and take a photo of your supermarket receipt. Pronto fills your fridge for you." },
  { tab: 1, go: "/fridge", title: "2 · My fridge", text: "See what you have. \"Use first\" is at the top. Tap any food to change its date, count or mark it finished." },
  { tab: 0, go: "/", title: "3 · Talk to Pronto", text: "Type or say what you ate, opened or threw away, or ask what to cook tonight." },
];
const TAB_BAR = 64;

export function Tour() {
  const feed = useFeed();
  const insets = useSafeAreaInsets();
  const [n, setN] = useState(0);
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
        <View style={[s.arrow, { left: `${(step.tab + 0.5) * 20}%` }]} />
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
  row: { flexDirection: "row", alignItems: "center", marginTop: space(4), gap: space(3) },
  arrow: {
    position: "absolute", bottom: -10, marginLeft: -10, width: 20, height: 20, transform: [{ rotate: "45deg" }],
    backgroundColor: color.deep, borderRightWidth: 1, borderBottomWidth: 1, borderColor: color.edgeStrong,
  },
});
