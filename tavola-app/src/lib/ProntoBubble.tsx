// Pronto's face, floating over every screen (Martin, 1 Jan): drag it where it's out of the way and it
// stays there, on the next screen and the next visit. A tap opens the chat. A red number says he has a
// question waiting. Let go, it slides to the nearest side, so it never stands on what you read.
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { quickStart, useFeed } from "./feed";
import { useFirstWin } from "./first-run";
import { seenUpTo, unseen } from "./waiting";
import { Avatar, ringRound } from "./ui";
import { font, web } from "./theme";

// TUCK: how much of him rests past the side, so he covers less.
const SIZE = 52, EDGE = 10, TUCK = 10, KEY = "pronto-bubble";
// Kept on this phone only: which side, and how far down (0 to 1, so it fits any screen).
type Spot = { right: boolean; down: number };
const START: Spot = { right: true, down: 0.36 };
let spot: Spot = (() => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? ""); return typeof v?.right === "boolean" && v.down >= 0 && v.down <= 1 ? { right: v.right, down: v.down } : START; } catch { return START; }
})();
// Not in the chat itself, nor where both hands are busy: cooking, or checking a receipt.
const HIDDEN = ["/pronto", "/cook", "/receipt"];
const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function ProntoBubble() {
  const feed = useFeed();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const win = useFirstWin();
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null);
  const [, turn] = useState(0);
  const at = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const from = useRef({ x: 0, y: 0 });
  const dragged = useRef(false);
  // Opened straight on another screen than Home: nobody has looked for his questions yet.
  useEffect(() => { if (!feed.status && quickStart) feed.refresh().catch(() => {}); }, []);
  const top = insets.top + EDGE;
  const box = useRef({ w: 0, h: 0, top });
  box.current = { w: room?.w ?? 0, h: room?.h ?? 0, top };
  const place = () => { const { w, h, top } = box.current; return { x: spot.right ? w - SIZE + TUCK : -TUCK, y: top + spot.down * Math.max(0, h - SIZE - EDGE - top) }; };
  useEffect(() => { if (room) at.setValue(place()); }, [room?.w, room?.h, top]);

  // Pointer events, the same for a finger and a mouse. Followed on the whole window while held, so a
  // quick flick doesn't lose him. A short movement is still a tap.
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const hold = (e: any) => {
    stop.current?.();
    const x0 = e.nativeEvent.clientX, y0 = e.nativeEvent.clientY, id = e.nativeEvent.pointerId;
    from.current = { x: (at.x as any)._value, y: (at.y as any)._value };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      const dx = m.clientX - x0, dy = m.clientY - y0;
      if (!dragged.current && Math.hypot(dx, dy) < 6) return;
      dragged.current = true;
      const { w, h, top } = box.current;
      at.setValue({ x: Math.min(w - SIZE, Math.max(0, from.current.x + dx)), y: Math.min(h - SIZE - EDGE, Math.max(top, from.current.y + dy)) });
    };
    const end = (m: PointerEvent) => { if (m.pointerId !== id) return; stop.current?.(); if (dragged.current) drop(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    stop.current = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); stop.current = null; };
  };
  function drop() {
    const { w, h, top } = box.current, x = (at.x as any)._value, y = (at.y as any)._value;
    spot = { right: x + SIZE / 2 > w / 2, down: Math.min(1, Math.max(0, (y - top) / Math.max(1, h - SIZE - EDGE - top))) };
    turn((n) => n + 1); // the number moves to the side that faces the screen
    try { localStorage.setItem(KEY, JSON.stringify(spot)); } catch { /* this visit only */ }
    if (calm()) at.setValue(place());
    else Animated.spring(at, { toValue: place(), friction: 7, tension: 70, useNativeDriver: false }).start();
    setTimeout(() => { dragged.current = false; }, 50); // the click that ends a drag isn't a tap
  }

  if (!(feed.status === "approved" || (!feed.status && !!quickStart)) || win === "receipt" || win === "dishes" || HIDDEN.some((p) => path.startsWith(p))) return null;
  const n = unseen(feed.items, feed.kitchen?.length ?? null, seenUpTo()).length;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} pointerEvents="box-none" onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setRoom({ w: width, h: height }); }}>
      {room && (
        <Animated.View onPointerDown={hold} style={[s.bubble, web({ touchAction: "none", userSelect: "none", cursor: "grab" } as any), { transform: at.getTranslateTransform() }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={n ? `Pronto has ${n === 1 ? "a question" : `${n} questions`} for you` : "Ask Pronto"}
            onPress={() => { if (!dragged.current) router.navigate("/pronto"); }} style={({ pressed, focused }: any) => [pressed && { opacity: 0.85 }, ringRound(focused)]}>
            {/* On a computer the browser would drag the picture itself. */}
            <View pointerEvents="none"><Avatar size={SIZE} /></View>
            {n > 0 && <View style={[s.badge, spot.right ? { left: -4 } : { right: -4 }]}><Text style={s.badgeText}>{n > 9 ? "9+" : n}</Text></View>}
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  bubble: { position: "absolute", left: 0, top: 0, width: SIZE, height: SIZE },
  badge: { position: "absolute", top: -4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: "#D92D20", borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 15, color: "#FFFFFF" },
});
