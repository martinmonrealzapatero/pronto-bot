import { ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextStyle, View } from "react-native";
import { router } from "expo-router";
import { Button as B, FeedItem } from "./api";
import { color, font, size, space } from "./theme";

export function T({ children, style, kind = "body" }: { children: ReactNode; style?: TextStyle | TextStyle[]; kind?: keyof typeof text }) {
  return <Text style={[text[kind], style as TextStyle]}>{children}</Text>;
}

const text = StyleSheet.create({
  body: { fontFamily: font.body, fontSize: size.m, lineHeight: 25, color: color.basil },
  small: { fontFamily: font.body, fontSize: size.s, lineHeight: 21, color: color.stem },
  title: { fontFamily: font.display, fontSize: size.xl, lineHeight: 34, color: color.basil, letterSpacing: -0.4 },
  hero: { fontFamily: font.display, fontSize: size.xxl, lineHeight: 44, color: color.basil, letterSpacing: -1 },
  heading: { fontFamily: font.displayMedium, fontSize: size.l, lineHeight: 27, color: color.basil },
});

// Pronto writes a little HTML (<b>, <i>) and line breaks; shown as styled text.
export function Rich({ value, html }: { value: string; html: boolean }) {
  if (!html) return <T>{value}</T>;
  const parts: { s: string; b: boolean; i: boolean }[] = [];
  let b = false, i = false;
  for (const piece of value.split(/(<\/?[bi]>)/)) {
    if (piece === "<b>") b = true; else if (piece === "</b>") b = false;
    else if (piece === "<i>") i = true; else if (piece === "</i>") i = false;
    else if (piece) parts.push({ s: piece.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), b, i });
  }
  return (
    <T>
      {parts.map((p, n) => (
        <Text key={n} style={[p.b && { fontFamily: font.bodyBold }, p.i && { color: color.stem }]}>{p.s}</Text>
      ))}
    </T>
  );
}

export function Action({ label, onPress, kind = "plain", disabled }: { label: string; onPress: () => void; kind?: "plain" | "strong" | "quiet"; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, focused }: any) => [
        styles.action,
        kind === "strong" && styles.strong,
        kind === "quiet" && styles.quiet,
        pressed && { opacity: 0.7 },
        focused && styles.focus,
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text style={[styles.actionText, kind === "strong" && { color: color.shelf }]}>{label}</Text>
    </Pressable>
  );
}

// One message from Pronto, with its buttons. A link button opens the link;
// a "nav:" button opens a screen of the app (e.g. "Open your fridge").
export function Message({ item, onTap, busy }: { item: FeedItem; onTap: (b: B) => void; busy: boolean }) {
  return (
    <View style={styles.message}>
      <Rich value={item.text} html={item.html} />
      {item.buttons.length > 0 && (
        <View style={styles.buttons}>
          {item.buttons.flat().map((b, n) => (
            <Action key={n} label={b.text} disabled={busy} onPress={() => (b.url ? Linking.openURL(b.url) : b.data?.startsWith("nav:") ? router.navigate(`/${b.data.slice(4)}` as any) : onTap(b))} />
          ))}
        </View>
      )}
    </View>
  );
}

// A quiet raised panel for one thing worth a look (your week, a first step).
export function Card({ children, label }: { children: ReactNode; label?: string }) {
  return <View style={styles.card} accessibilityLabel={label}>{children}</View>;
}

export function Busy({ label }: { label: string }) {
  return (
    <View style={styles.busy} accessibilityLiveRegion="polite">
      <ActivityIndicator color={color.basil} />
      <T kind="small">{label}</T>
    </View>
  );
}

export const styles = StyleSheet.create({
  action: {
    paddingVertical: space(2.5), paddingHorizontal: space(4), borderRadius: 999,
    borderWidth: 1.5, borderColor: color.basil, backgroundColor: color.shelf, minHeight: 44, justifyContent: "center",
  },
  strong: { backgroundColor: color.basil },
  quiet: { borderColor: color.line },
  focus: { outlineStyle: "solid", outlineWidth: 3, outlineColor: color.ice } as any,
  actionText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.basil },
  message: { paddingVertical: space(4), borderBottomWidth: 1, borderBottomColor: color.line, gap: space(3) },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  busy: { flexDirection: "row", alignItems: "center", gap: space(2), paddingVertical: space(3) },
  card: {
    backgroundColor: color.shelf, borderRadius: 16, borderWidth: 1, borderColor: color.line,
    padding: space(5), gap: space(2),
  },
  page: { flex: 1, backgroundColor: color.frost },
  column: { width: "100%", maxWidth: 560, alignSelf: "center", paddingHorizontal: space(5), paddingBottom: space(28) },
});
