// Swipe a food to the left, as in WhatsApp (Martin, 26 Dec): two choices show, Threw it away
// and Finished, and nothing happens until one is tapped, however far the swipe goes. Undo
// always follows. The food's own page has the same choices, for anyone who doesn't swipe.
import { ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { Item } from "./api";
import { track } from "./track";
import { ring } from "./ui";
import { color, font, web } from "./theme";

export type Gone = "finished" | "binned";
const ONE = 88, OPEN = ONE * 2; // px per choice
const HINT = "tavola_swipe_hint";
let closeOther: (() => void) | null = null; // one row open at a time

function Bin() { // drawn, so it looks the same on every phone
  const w = { backgroundColor: "#FFFFFF" };
  return (
    <View style={{ width: 20, height: 20, alignItems: "center" }} importantForAccessibility="no">
      <View style={[w, { width: 7, height: 2, borderRadius: 1 }]} />
      <View style={[w, { width: 18, height: 2, borderRadius: 1, marginTop: 1 }]} />
      <View style={{ width: 14, height: 13, marginTop: 1.5, borderWidth: 2, borderTopWidth: 0, borderColor: "#FFFFFF", borderBottomLeftRadius: 3, borderBottomRightRadius: 3, flexDirection: "row", justifyContent: "center", gap: 2, paddingTop: 1 }}>
        <View style={[w, { width: 1.5, height: 7 }]} /><View style={[w, { width: 1.5, height: 7 }]} />
      </View>
    </View>
  );
}

export function SwipeRow({ item, onGone, children, tint, hint = false, corner = 0 }: {
  item: Item; onGone: (what: Gone) => Promise<unknown> | void; children: ReactNode;
  tint: string; hint?: boolean; corner?: number;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const at = useRef(0), width = useRef(0), busy = useRef(false);
  const [open, setOpen] = useState(false);
  const several = item.units == null && item.packs > 1;
  const live = useRef(onGone); live.current = onGone;

  const close = useRef(() => to(0)).current;
  function to(v: number, then?: () => void) {
    at.current = v; setOpen(v === -OPEN);
    if (v === -OPEN) { if (closeOther !== close) closeOther?.(); closeOther = close; } else if (closeOther === close) closeOther = null;
    Animated.timing(x, { toValue: v, duration: 180, useNativeDriver: false }).start(() => then?.());
  }
  function act(what: Gone) {
    if (busy.current) return;
    busy.current = true;
    track("feature_used", { feature: "kitchen_swipe", result: what });
    to(-(width.current || 400), async () => {
      // Still here afterwards (one pack of several, or no connection): the row comes back.
      try { await live.current(what); } finally { busy.current = false; to(0); }
    });
  }
  const pan = useRef(PanResponder.create({
    // Only a clearly sideways move, so scrolling never opens a row.
    onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8 && (g.dx < 0 || at.current < 0),
    onPanResponderMove: (_, g) => {
      x.setValue(Math.max(-OPEN, Math.min(0, at.current + g.dx)));
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, g) => {
      const v = at.current + g.dx;
      to(-v > OPEN / 2 || (g.vx < -0.4 && g.dx < -24) ? -OPEN : 0);
    },
    onPanResponderTerminate: () => to(0),
  })).current;

  // Shown once ever, on the first food of an opened section: the row slides a little and back.
  useEffect(() => {
    if (!hint) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    try { if (globalThis.localStorage?.getItem(HINT)) return; } catch { return; }
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((still) => {
      if (still) return;
      t = setTimeout(() => {
        try { globalThis.localStorage?.setItem(HINT, "1"); } catch { return; }
        if (at.current === 0) Animated.sequence([
          Animated.timing(x, { toValue: -64, duration: 320, useNativeDriver: false }), Animated.delay(450),
          Animated.timing(x, { toValue: 0, duration: 260, useNativeDriver: false })]).start();
      }, 700);
    });
    return () => clearTimeout(t);
  }, [hint]);
  useEffect(() => () => { if (closeOther === close) closeOther = null; }, []);

  const choice = (what: Gone) => {
    const label = what === "finished" ? (several ? "Finished one" : "Finished") : several ? "Threw all away" : "Threw it away";
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${item.name}`} onPress={() => act(what)}
        {...({ tabIndex: open ? 0 : -1 } as any)}
        style={({ pressed, focused }: any) => [s.choice, { backgroundColor: what === "finished" ? "#0F5C36" : color.danger }, pressed && { opacity: 0.85 }, ring(focused)]}>
        {what === "finished" ? <Text style={s.tick} importantForAccessibility="no">✓</Text> : <Bin />}
        <Text style={s.word} numberOfLines={1}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View onLayout={(e) => { width.current = e.nativeEvent.layout.width; }} style={{ overflow: "hidden", borderRadius: corner }} {...pan.panHandlers}>
      <Animated.View aria-hidden={!open} style={[s.behind, { width: Animated.multiply(x, -1) }]}>
        {choice("binned")}{choice("finished")}
      </Animated.View>
      <Animated.View style={[{ transform: [{ translateX: x }], backgroundColor: tint, borderRadius: corner }, web({ touchAction: "pan-y", userSelect: "none" })]}>
        {children}
        {/* While open, a tap on the food closes the row instead of opening its page. */}
        {open && <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => to(0)} style={StyleSheet.absoluteFill} />}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  behind: { position: "absolute", top: 0, bottom: 0, right: 0, flexDirection: "row", justifyContent: "flex-end", overflow: "hidden" },
  choice: { width: ONE, alignItems: "center", justifyContent: "center", gap: 5, overflow: "hidden" },
  tick: { fontFamily: font.bodyBold, fontSize: 18, lineHeight: 20, color: "#FFFFFF" },
  word: { fontFamily: font.bodyBold, fontSize: 11.5, color: "#FFFFFF" },
});
