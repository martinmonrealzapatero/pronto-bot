// Pronto, floating over every screen and never part of the menu (Martin, 1 Jan). His own place is the top
// right corner, the same on every screen: beside Receipt on Home and Kitchen, where the header keeps room
// for him (prontoRoom), so he covers nothing. Drag him and he slides to the nearest side and stays there, on
// the next screen and the next visit; let go near his corner he goes home. A tap opens the chat; a red
// number says he has a question. Round and honey-coloured: the one colour that stands out on every photo.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { quickStart, useFeed } from "./feed";
import { seenUpTo, unseen } from "./waiting";
import { ringRound } from "./ui";
import { font, web } from "./theme";

const SIZE = 50, EDGE = 6, KEY = "pronto-tile";
const HOME = { right: 16, top: 13 }; // his own corner, level with the Receipt button (44 high, 16 under the top)
// Where they dragged him, kept on this phone only: which side, and how far down (0 to 1). null: his own place.
type Spot = { right: boolean; down: number } | null;
let spot: Spot = (() => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return typeof v?.right === "boolean" && v.down >= 0 && v.down <= 1 ? { right: v.right, down: v.down } : null; } catch { return null; }
})();
const watchers = new Set<() => void>();
const setSpot = (v: Spot) => { spot = v; try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* this visit only */ } watchers.forEach((f) => f()); };
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
// The room a header leaves for him at its right end, given its own side padding: none once he was dragged
// away. In a wide window the centred headers (620) end before his corner.
export function useProntoRoom(padding: number, centred = false): number {
  const { width } = useWindowDimensions();
  const home = useSyncExternalStore(watch, () => spot === null, () => true);
  const gap = centred ? Math.max(0, (width - 620) / 2) : 0;
  return home ? Math.max(0, HOME.right + SIZE + 10 - padding - gap) : 0;
}
// Not in the chat itself, nor where both hands are busy: cooking, or checking a receipt.
const BUSY = ["/pronto", "/cook", "/receipt"];
const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function ProntoBubble() {
  const feed = useFeed();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null); // the screen without the menu
  const at = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const dragged = useRef(false);
  // Opened straight on another screen than Home: nobody has looked for his questions yet.
  useEffect(() => { if (!feed.status && quickStart) feed.refresh().catch(() => {}); }, []);
  const w = room?.w ?? 0, top = insets.top + EDGE, low = Math.max(top, (room?.h ?? 0) - SIZE - EDGE);
  const place = () => (spot ? { x: spot.right ? w - SIZE - EDGE : EDGE, y: top + spot.down * (low - top) } : { x: w - SIZE - HOME.right, y: insets.top + HOME.top });
  useEffect(() => { if (room) at.setValue(place()); }, [w, low, top]);

  // Pointer events, the same for a finger and a mouse. Followed on the whole window while held, so a
  // quick flick doesn't lose him. A short movement is still a tap.
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const now = () => ({ x: (at.x as any)._value as number, y: (at.y as any)._value as number });
  const hold = (e: any) => {
    stop.current?.();
    const x0 = e.nativeEvent.clientX, y0 = e.nativeEvent.clientY, id = e.nativeEvent.pointerId, from = now();
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      const dx = m.clientX - x0, dy = m.clientY - y0;
      if (!dragged.current && Math.hypot(dx, dy) < 6) return;
      dragged.current = true;
      at.setValue({ x: Math.min(w - SIZE, Math.max(0, from.x + dx)), y: Math.min(low, Math.max(top, from.y + dy)) });
    };
    const end = (m: PointerEvent) => { if (m.pointerId !== id) return; stop.current?.(); if (dragged.current) drop(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    stop.current = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); stop.current = null; };
  };
  function drop() {
    const { x, y } = now();
    const right = x + SIZE / 2 > w / 2;
    setSpot(right && y < insets.top + HOME.top + SIZE ? null : { right, down: Math.min(1, Math.max(0, (y - top) / Math.max(1, low - top))) });
    const done = () => setTimeout(() => { dragged.current = false; }, 50); // the click that ends a drag isn't a tap
    if (calm()) { at.setValue(place()); done(); } else { Animated.spring(at, { toValue: place(), friction: 8, tension: 80, useNativeDriver: false }).start(); done(); }
  }

  const approved = feed.status === "approved" || (!feed.status && !!quickStart);
  if (!approved || BUSY.some((p) => path.startsWith(p))) return null;
  const n = unseen(feed.items, feed.kitchen?.length ?? null, seenUpTo()).length;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setRoom({ w: width, h: height }); }}>
      {room && (
        <Animated.View onPointerDown={hold} style={[s.tile, web({ touchAction: "none", userSelect: "none", cursor: "grab" } as any), { transform: at.getTranslateTransform() }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={n ? `Pronto has ${n === 1 ? "a question" : `${n} questions`} for you` : "Ask Pronto"}
            onPress={() => { if (!dragged.current) router.navigate("/pronto"); }} style={({ pressed, focused }: any) => [pressed && { opacity: 0.88 }, ringRound(focused)]}>
            {/* pointerEvents none: on a computer the browser would drag the picture itself. */}
            <View pointerEvents="none" style={[s.back, web({ backgroundImage: "linear-gradient(170deg, #FFD871 0%, #FFB938 100%)", boxShadow: "0 4px 14px rgba(5,28,17,0.28)" })]}>
              <Image source={require("../../assets/pronto-face.png")} style={s.face} accessibilityIgnoresInvertColors />
            </View>
            {n > 0 && <View pointerEvents="none" style={s.badge}><Text style={s.badgeText}>{n > 9 ? "9+" : n}</Text></View>}
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tile: { position: "absolute", left: 0, top: 0, width: SIZE, height: SIZE },
  back: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: "#FFCF62", borderWidth: 2, borderColor: "#FFFFFF", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  face: { width: 36, height: 36, marginTop: 4 },
  badge: { position: "absolute", top: -5, right: -6, minWidth: 21, height: 21, borderRadius: 11, paddingHorizontal: 5, backgroundColor: "#D92D20", borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 15, color: "#FFFFFF" },
});
