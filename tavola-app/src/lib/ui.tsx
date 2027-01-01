// Shared pieces: text, buttons, Pronto's messages, glass cards, chips.
import { ReactNode, useEffect, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, Linking, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";
import { router } from "expo-router";
import { Button as B, FeedItem } from "./api";
import { color, font, glow, radius, size, space, web } from "./theme";
import { usingKeyboard } from "./keyboard";
import { TYPING } from "./typing";

// Focus rings for keyboard users only (see keyboard.ts).
export const ring = (focused: boolean) => (focused && usingKeyboard() ? styles.focus : null);
export const ringRound = (focused: boolean) => (focused && usingKeyboard() ? styles.focusRound : null);

const face = require("../../assets/pronto-face.png");
export const prontoFull = require("../../assets/pronto.png");

export function T({ children, style, kind = "body", on = "dark" }: {
  children: ReactNode; style?: TextStyle | TextStyle[]; kind?: keyof typeof text; on?: "dark" | "cream";
}) {
  return <Text style={[text[kind], on === "cream" && { color: kind === "small" ? color.inkMuted : color.ink }, style as TextStyle]}>{children}</Text>;
}

const text = StyleSheet.create({
  body: { fontFamily: font.body, fontSize: size.m, lineHeight: 25, color: color.text },
  small: { fontFamily: font.body, fontSize: size.s, lineHeight: 21, color: color.muted },
  title: { fontFamily: font.display, fontSize: size.xl, lineHeight: 33, color: color.text, letterSpacing: -0.6 },
  hero: { fontFamily: font.display, fontSize: size.xxl, lineHeight: 44, color: color.text, letterSpacing: -1.4 },
  heading: { fontFamily: font.displayMedium, fontSize: size.l, lineHeight: 27, color: color.text, letterSpacing: -0.3 },
  number: { fontFamily: font.display, fontSize: size.giant, lineHeight: 66, color: color.text, letterSpacing: -2.5 },
});

// Pronto writes a little HTML (<b>, <i>) and line breaks; shown as styled text.
export function Rich({ value, html, on = "dark" }: { value: string; html: boolean; on?: "dark" | "cream" }) {
  // Some messages carry <b> without being marked as HTML: show them styled, never as raw tags.
  if (!html && !/<\/?[bi]>/.test(value)) return <T on={on}>{value}</T>;
  const parts: { s: string; b: boolean; i: boolean }[] = [];
  let b = false, i = false;
  for (const piece of value.split(/(<\/?[bi]>)/)) {
    if (piece === "<b>") b = true; else if (piece === "</b>") b = false;
    else if (piece === "<i>") i = true; else if (piece === "</i>") i = false;
    else if (piece) parts.push({ s: piece.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), b, i });
  }
  return (
    <T on={on}>
      {parts.map((p, n) => (
        <Text key={n} style={[p.b && { fontFamily: font.bodyBold }, p.i && { color: on === "cream" ? color.inkMuted : color.muted }]}>{p.s}</Text>
      ))}
    </T>
  );
}

type Kind = "plain" | "strong" | "quiet" | "danger";
export function Action({ label, onPress, kind = "plain", disabled, on = "dark", style, hint }: {
  label: string; onPress: () => void; kind?: Kind; disabled?: boolean; on?: "dark" | "cream"; style?: ViewStyle; hint?: string;
}) {
  const cream = on === "cream";
  return (
    <Pressable
      accessibilityRole="button" accessibilityHint={hint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, focused }: any) => [
        styles.action,
        cream ? styles.onCream : kind === "strong" ? [styles.strong, glow.mint] : kind === "quiet" ? styles.quiet : kind === "danger" ? styles.danger : styles.plain,
        pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] },
        ring(focused),
        disabled && { opacity: 0.45 },
        style,
      ]}
    >
      <Text style={[styles.actionText, cream ? { color: color.ink } : kind === "strong" ? { color: color.onMint } : kind === "danger" ? { color: color.danger } : null]}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ size: s = 36 }: { size?: number }) {
  return (
    <View style={[{ width: s, height: s, borderRadius: s / 2, backgroundColor: color.pronto, overflow: "hidden", borderWidth: 2, borderColor: "#CDEBD8" }, glow.pronto]} importantForAccessibility="no">
      <Image source={face} style={{ width: s, height: s }} accessibilityIgnoresInvertColors />
    </View>
  );
}

// What a button does when tapped: a link opens, a "nav:" button opens a
// screen of the app ("Open your fridge"), anything else goes to Pronto.
export function press(b: B, onTap: (b: B) => void) {
  if (b.url) return Linking.openURL(b.url);
  if (b.data?.startsWith("nav:")) return router.navigate(`/${b.data.slice(4)}` as any);
  onTap(b);
}

// Links and "open a screen" buttons work even while Pronto is busy.
const leaves = (b: B) => !!b.url || !!b.data?.startsWith("nav:");

// One message from Pronto: his face, then a cream speech bubble with buttons.
export function Message({ item, onTap, busy, plain }: { item: FeedItem; onTap: (b: B) => void; busy: boolean; plain?: boolean }) {
  const buttons = item.buttons.flat();
  if (plain) {
    return (
      <View style={{ gap: space(3) }}>
        <Rich value={item.text} html={item.html} />
        {buttons.length > 0 && (
          <View style={styles.buttons}>
            {buttons.map((b, n) => <Action key={n} label={b.text} disabled={busy && !leaves(b)} onPress={() => press(b, onTap)} />)}
          </View>
        )}
      </View>
    );
  }
  return (
    <View style={styles.row} accessibilityLabel="Pronto said">
      <Avatar />
      <View style={[styles.bubble, glow.cream]}>
        <Rich value={item.text} html={item.html} on="cream" />
        {/* Dish ideas: open them as photo cards (Martin, 22 Nov: the main way to show them). */}
        {buttons.some((b) => /^s:[^:]+:1$/.test(b.data ?? "")) && (
          <Pressable accessibilityRole="button" accessibilityLabel="See these dishes with photos" onPress={() => router.navigate("/dishes")}
            style={({ pressed, focused }: any) => [styles.seeDishes, pressed && { opacity: 0.85 }, ring(focused)]}>
            <Text style={styles.seeDishesText}>See the dishes  ›</Text>
          </Pressable>
        )}
        {buttons.length > 0 && (
          <View style={styles.buttons}>
            {buttons.map((b, n) => <Action key={n} on="cream" label={b.text} disabled={busy && !leaves(b)} onPress={() => press(b, onTap)} />)}
          </View>
        )}
      </View>
    </View>
  );
}

// What the person typed, shown only on this device for this visit (Pronto
// never stores it).
export function Mine({ text: t }: { text: string }) {
  return (
    <View style={[styles.row, { justifyContent: "flex-end" }]} accessibilityLabel="You said">
      <View style={styles.mine}><T style={{ color: color.onMint }}>{t}</T></View>
    </View>
  );
}

// A frosted glass panel for one thing worth a look.
export function Card({ children, label, style }: { children: ReactNode; label?: string; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[styles.card, glow.panel, style as ViewStyle]} accessibilityLabel={label}>{children}</View>;
}

// A small pill: "✦ Your fridge". Used sparingly, above a few sections only.
export function Badge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}><Text style={{ color: color.mint }}>✦ </Text>{label}</Text>
    </View>
  );
}

// A glass chip with a number: "2 use today". Real numbers only.
export function Chip({ value, label, tone = color.text, onPress, hint }: { value: string | number; label: string; tone?: string; onPress?: () => void; hint?: string }) {
  const body = (
    <View style={[styles.chip, glow.panel]}>
      <Text style={[styles.chipValue, { color: tone }]}>{value}</Text>
      <Text style={styles.chipLabel}>{label}</Text>
    </View>
  );
  if (!onPress) return <View accessible accessibilityLabel={`${value} ${label}`}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${value} ${label}`} accessibilityHint={hint} onPress={onPress}
      style={({ pressed, focused }: any) => [pressed && { opacity: 0.75 }, ringRound(focused)]}>
      {body}
    </Pressable>
  );
}

// Pronto writing an answer: three dots that move, as in a chat app, with no words and no circle
// (Martin, 28 Dec). They stand still for people who turned motion off on their phone.
export function Typing() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null, over = false;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (over || still) return;
      loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.linear, useNativeDriver: false }));
      loop.start();
    });
    return () => { over = true; loop?.stop(); };
  }, []);
  return (
    <View style={styles.typing} accessible accessibilityRole="text" accessibilityLabel="Pronto is typing" accessibilityLiveRegion="polite">
      {[0, 1, 2].map((i) => {
        const at = [0, 0.12 * i, 0.12 * i + 0.17, 0.12 * i + 0.36, 1].map((x, n) => x + n * 1e-4);
        return <Animated.View key={i} style={[styles.dot, {
          opacity: t.interpolate({ inputRange: at, outputRange: [0.4, 0.4, 1, 0.4, 0.4] }),
          transform: [{ translateY: t.interpolate({ inputRange: at, outputRange: [0, 0, -5, 0, 0] }) }],
        }]} />;
      })}
    </View>
  );
}

export function Busy({ label, on = "dark" }: { label: string; on?: "dark" | "cream" }) {
  if (label === TYPING) return <Typing />;
  return (
    <View style={styles.busy} accessibilityLiveRegion="polite">
      <ActivityIndicator color={on === "cream" ? color.ink : color.mint} />
      <T kind="small" on={on}>{label}</T>
    </View>
  );
}

export const styles = StyleSheet.create({
  action: {
    paddingVertical: space(2.5), paddingHorizontal: space(4), borderRadius: radius.pill,
    borderWidth: 1, minHeight: 44, justifyContent: "center", alignItems: "center",
  },
  plain: { borderColor: color.edgeStrong, backgroundColor: color.glass },
  strong: { borderColor: color.mint, backgroundColor: color.mint },
  quiet: { borderColor: color.edge, backgroundColor: "transparent" },
  danger: { borderColor: "rgba(255,138,115,0.45)", backgroundColor: "rgba(255,138,115,0.06)" },
  onCream: { borderColor: color.edgeStrong, backgroundColor: color.leaf },
  focus: { outlineStyle: "solid", outlineWidth: 3, outlineColor: color.mint, outlineOffset: 2 } as any,
  focusRound: { outlineStyle: "solid", outlineWidth: 3, outlineColor: color.mint, borderRadius: radius.m } as any,
  actionText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text },
  row: { flexDirection: "row", alignItems: "flex-end", gap: space(2), marginTop: space(4) },
  seeDishes: { minHeight: 48, borderRadius: radius.pill, backgroundColor: color.mint, alignItems: "center", justifyContent: "center", paddingHorizontal: space(5) },
  seeDishesText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.onMint },
  bubble: {
    flexShrink: 1, maxWidth: 480, backgroundColor: "#FFFFFF", borderRadius: 20, borderBottomLeftRadius: 6,
    paddingVertical: space(3.5), paddingHorizontal: space(4), gap: space(3),
  },
  // As in the mockup (Martin, 22 Nov): your messages solid green, Pronto's white.
  mine: {
    maxWidth: "85%", flexShrink: 1, backgroundColor: color.mint,
    borderRadius: 20, borderTopRightRadius: 6, paddingVertical: space(3), paddingHorizontal: space(4),
  },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  busy: { flexDirection: "row", alignItems: "center", gap: space(2), paddingVertical: space(3) },
  typing: { flexDirection: "row", alignItems: "center", gap: 5, height: 44, alignSelf: "flex-start" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.muted },
  card: {
    backgroundColor: color.glass, borderRadius: radius.l, borderWidth: 1, borderColor: color.edge,
    padding: space(5), gap: space(2),
  },
  badge: {
    alignSelf: "flex-start", borderRadius: radius.pill, borderWidth: 1, borderColor: color.edge, backgroundColor: color.glass,
    paddingVertical: space(1), paddingHorizontal: space(3),
  },
  badgeText: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, letterSpacing: 0.2 },
  chip: {
    borderRadius: radius.m, borderWidth: 1, borderColor: color.edge, backgroundColor: color.glass,
    paddingVertical: space(2), paddingHorizontal: space(3), minWidth: 84, ...web({}),
  },
  chipValue: { fontFamily: font.display, fontSize: size.xl, lineHeight: 30, letterSpacing: -0.8 },
  chipLabel: { fontFamily: font.body, fontSize: size.xs, lineHeight: 16, color: color.muted },
  page: { flex: 1, backgroundColor: color.night },
  column: { width: "100%", maxWidth: 620, alignSelf: "center", paddingHorizontal: space(5), paddingBottom: space(28) },
});
