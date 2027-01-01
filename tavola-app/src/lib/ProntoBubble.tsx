// Pronto's tile (Martin, 1 Jan). By default he sits beside the menu, where he covers nothing on any
// screen. Drag him out and he floats: he slides to the nearest side and stays there, on the next
// screen and the next visit. Dropped back on the menu, he sits beside it again. A tap opens the chat;
// a red number says he has a question waiting.
import { useEffect, useRef, useState } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { quickStart, useFeed } from "./feed";
import { seenUpTo, unseen } from "./waiting";
import { ringRound } from "./ui";
import { color, font, radius, web } from "./theme";

export const SIZE = 56;
const EDGE = 8, KEY = "pronto-tile";
// Kept on this phone only. null: beside the menu. Otherwise which side, and how far down (0 to 1).
type Spot = { right: boolean; down: number } | null;
let spot: Spot = (() => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return typeof v?.right === "boolean" && v.down >= 0 && v.down <= 1 ? { right: v.right, down: v.down } : null; } catch { return null; }
})();
let dock: { x: number; y: number } | null = null; // his place beside the menu, in the window
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function useTile() {
  const [, tick] = useState(0);
  useEffect(() => { const l = () => tick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
}
const isIn = (status: string) => status === "approved" || (!status && !!quickStart);
// Floating, he isn't shown in the chat, nor where both hands are busy: cooking, or checking a receipt.
const BUSY = ["/pronto", "/cook", "/receipt"];
const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
export const useDocked = () => { useTile(); return !spot; };

// The room the menu leaves for him (TabBar in _layout.tsx).
export function ProntoDock() {
  const feed = useFeed();
  useTile();
  const room = useRef<any>(null);
  const measure = () => room.current?.measureInWindow?.((x: number, y: number) => { if (x || y) { dock = { x, y }; emit(); } });
  useEffect(() => { if (typeof window === "undefined") return; window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, []);
  if (!isIn(feed.status)) return null;
  return <View ref={room} onLayout={measure} style={spot ? { width: 0 } : { width: SIZE, height: SIZE, marginLeft: 10 }} />;
}

export function ProntoBubble() {
  const feed = useFeed();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  useTile();
  const [w, setW] = useState(0);
  const at = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const dragged = useRef(false);
  // Opened straight on another screen than Home: nobody has looked for his questions yet.
  useEffect(() => { if (!feed.status && quickStart) feed.refresh().catch(() => {}); }, []);
  const top = insets.top + EDGE;
  const low = () => Math.max(top, (dock?.y ?? 0) - SIZE - 20); // the lowest he floats: above the menu
  const place = () => (spot ? { x: spot.right ? w - SIZE - EDGE : EDGE, y: top + spot.down * (low() - top) } : dock ?? { x: 0, y: 0 });
  const settled = place();
  useEffect(() => { if (w && dock && !dragged.current) at.setValue(place()); }, [w, settled.x, settled.y]);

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
      at.setValue({ x: Math.min(w - SIZE, Math.max(0, from.x + dx)), y: Math.min(dock?.y ?? 0, Math.max(top, from.y + dy)) });
    };
    const end = (m: PointerEvent) => { if (m.pointerId !== id) return; stop.current?.(); if (dragged.current) drop(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    stop.current = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); stop.current = null; };
  };
  function drop() {
    const { x, y } = now(), floor = low();
    // Let go over the menu: back beside it.
    spot = dock && y > floor + 24 ? null : { right: x + SIZE / 2 > w / 2, down: Math.min(1, Math.max(0, (y - top) / Math.max(1, floor - top))) };
    try { if (spot) localStorage.setItem(KEY, JSON.stringify(spot)); else localStorage.removeItem(KEY); } catch { /* this visit only */ }
    emit();
    // The menu makes room first, so he goes to where his place is now.
    setTimeout(() => {
      if (calm()) { at.setValue(place()); dragged.current = false; return; }
      Animated.spring(at, { toValue: place(), friction: 8, tension: 80, useNativeDriver: false }).start(() => { dragged.current = false; });
    }, 40); // the click that ends a drag isn't a tap
  }

  const here = path.startsWith("/pronto");
  const hidden = !isIn(feed.status) || !dock || !w || (!!spot && BUSY.some((p) => path.startsWith(p)));
  const n = here ? 0 : unseen(feed.items, feed.kitchen?.length ?? null, seenUpTo()).length;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 40 }]} pointerEvents="box-none" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {!hidden && (
        <Animated.View onPointerDown={hold} style={[s.tile, web({ touchAction: "none", userSelect: "none", cursor: "grab" } as any), { transform: at.getTranslateTransform() }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={n ? `Pronto has ${n === 1 ? "a question" : `${n} questions`} for you` : "Ask Pronto"}
            onPress={() => { if (!dragged.current) router.navigate("/pronto"); }} style={({ pressed, focused }: any) => [pressed && { opacity: 0.88 }, ringRound(focused)]}>
            {/* pointerEvents none: on a computer the browser would drag the picture itself. */}
            <View pointerEvents="none" style={[s.back, here && { borderColor: color.ink }, web({ backgroundImage: "linear-gradient(160deg, #1E8A54 0%, #0F5C36 100%)", boxShadow: "0 6px 16px rgba(5,28,17,0.32)" })]}>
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
  back: { width: SIZE, height: SIZE, borderRadius: radius.m, backgroundColor: color.mint, borderWidth: 2, borderColor: "#FFFFFF", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  face: { width: 40, height: 40 },
  badge: { position: "absolute", top: -7, right: -7, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: "#D92D20", borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 15, color: "#FFFFFF" },
});
