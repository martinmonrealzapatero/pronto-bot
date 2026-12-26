// The quick swipe (docs/plans/idea-misses-plan.md, Part D): at most six foods
// Pronto doubts most, one card at a time. Swipe right or tap "Still here",
// swipe left or tap "Gone", or skip. Every swipe has a button, so it works
// without swiping too. Answers go straight to the fridge list, with no chat
// messages.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Modal, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { Item } from "./api";
import { FoodPic } from "./kitchen";
import { Action, T } from "./ui";
import { color, font, glow, radius, size, space } from "./theme";

const ORDER: Record<string, number> = { probably_gone: 1, unsure: 2, probably: 3 };

// The foods worth asking about: past-date fresh food first, then the ones
// Pronto doubts most. One card per food name (UI round 3: oats came up twice).
export function swipeCandidates(items: Item[]): Item[] {
  const fresh = (i: Item) => i.storage !== "pantry" && i.storage !== "freezer";
  const rank = (i: Item) => (i.days_left !== null && i.days_left < 0 && i.belief !== "sure" ? (fresh(i) ? 0 : 1) : ORDER[i.belief ?? ""] ?? 9);
  const seen = new Set<string>();
  return items
    // ask_ok false: confirmed in the last day, or 2 rounds already today (server).
    .filter((i) => i.storage !== "freezer" && i.ask_ok !== false && rank(i) < 9)
    .sort((a, b) => rank(a) - rank(b) || (a.days_left ?? 0) - (b.days_left ?? 0))
    .filter((i) => { const k = i.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 6);
}

export function SwipeCheck({ foods, onAnswer, onClose }: {
  foods: Item[]; onAnswer: (item: Item, have: boolean) => Promise<unknown>; onClose: () => void;
}) {
  const [n, setN] = useState(0);
  const [gone, setGone] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const still = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((r) => { still.current = r; }).catch(() => {}); }, []);
  const food = foods[n];

  function next(have: boolean | null) {
    const f = foods[n];
    if (f && have !== null) { onAnswer(f, have).catch(() => {}); if (!have) setGone((g) => g + 1); }
    const finish = () => { x.setValue(0); setN((k) => k + 1); };
    if (still.current || have === null) return finish();
    Animated.timing(x, { toValue: have ? 400 : -400, duration: 180, useNativeDriver: false }).start(finish);
  }

  // The responder is made once: it calls the current card's handler.
  const nextRef = useRef(next); nextRef.current = next;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8,
    onPanResponderMove: (_, g) => x.setValue(g.dx),
    onPanResponderRelease: (_, g) => {
      if (g.dx > 90) nextRef.current(true);
      else if (g.dx < -90) nextRef.current(false);
      else Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
    },
  })).current;

  const tilt = x.interpolate({ inputRange: [-200, 0, 200], outputRange: ["-8deg", "0deg", "8deg"] });
  const done = n >= foods.length;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
        {done ? (
          <View style={{ alignItems: "center", gap: space(3) }}>
            <Text style={{ fontSize: 40 }} importantForAccessibility="no">✅</Text>
            <T kind="title" style={{ textAlign: "center" }}>Thanks, that's {foods.length === 1 ? "it" : `all ${foods.length}`}</T>
            <T kind="small" style={{ textAlign: "center" }}>
              {gone ? `${gone} marked as gone. ` : "All still there. "}Ideas will use what you really have.
            </T>
            <Action kind="strong" label="Done" onPress={onClose} />
          </View>
        ) : (
          <>
            <T kind="small" style={{ textAlign: "center" }}>{`${n + 1} of ${foods.length} · Still in your kitchen?`}</T>
            <Action kind="quiet" label="Close" onPress={onClose} />
            <Animated.View
              {...pan.panHandlers}
              accessible accessibilityLabel={`${food.name}. Still in your kitchen?`}
              style={[s.card, glow.panel, { transform: [{ translateX: x }, { rotate: tilt }] }]}
            >
              <FoodPic item={food} px={150} r={24} size="m" />
              <Text style={s.name} numberOfLines={2}>{food.name}</Text>
              <Text style={s.hint}>Swipe right if it's still here, left if it's gone</Text>
            </Animated.View>
            <View style={s.row}>
              <Action label="✕ Gone" onPress={() => nextRef.current(false)} style={{ flex: 1 }} />
              <Action kind="strong" label="✓ Still here" onPress={() => nextRef.current(true)} style={{ flex: 1 }} />
            </View>
            <Action kind="quiet" label="Not sure, skip" onPress={() => nextRef.current(null)} />
          </>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(18,32,26,0.45)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, padding: space(6), paddingBottom: space(10), gap: space(4), backgroundColor: color.deep, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  card: { alignSelf: "center", width: 240, minHeight: 230, borderRadius: radius.l, alignItems: "center", justifyContent: "center", gap: space(3), padding: space(5), backgroundColor: color.glassStrong },
  name: { fontFamily: font.display, fontSize: size.l, color: color.text, textAlign: "center" },
  hint: { fontFamily: font.body, fontSize: size.xs, color: color.faint, textAlign: "center" },
  row: { flexDirection: "row", gap: space(3) },
});
