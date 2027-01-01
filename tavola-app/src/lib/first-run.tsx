// Shared pieces of the first run (canvas "Tavola first run", row "Final first run, in order"):
// its colours, button, line icons, and where someone is in the last steps
// (receipt → kitchen → first dishes with "Meet Pronto" → Report).
import { ReactNode, useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { font as base, radius, web } from "./theme";

export const C = {
  forest: "#0F2A1D", mint: "#9FE0B8", green: "#13703F", page: "#F6F9F7", text: "#12201A", muted: "#4E5C55", faint: "#5F6C66",
  line: "#D3DED7", soft: "#E9F6EE", white: "#FFFFFF", sub: "#CFE3D6", track: "#2E4A3B", leaf: "#E4F4EA",
};
export const font = { ...base, display: "BricolageGrotesque_800ExtraBold" };
export const wash = web({ backgroundImage: "linear-gradient(180deg, #DDF1E4 0%, #EEF7F1 55%, #F6F9F7 100%)" });

// Line icons as in the approved screens (24 x 24 paths), drawn here so nothing is fetched.
export const PATH = {
  tick: "M20 6 9 17l-5-5", back: "m15 6-6 6 6 6", down: "m6 9 6 6 6-6", bell: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", lock: "M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4",
  share: "M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1", add: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8v8M8 12h8",
  phone: "M9 2h6a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM11 18h2",
  clock: "M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l2 2M9 2h6", pot: "M3 11h18M5 11a7 7 0 0 0 14 0M12 4v3", quiet: "M12 3v3M5 21h14M7 21V10l5-4 5 4v11",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z", flag: "M5 21V4M5 4h11l-2 4 2 4H5", menu: "M4 6h16M4 12h16M4 18h16",
  food: "M7 7h10l-1 14H8zM9 7V4h6v3", date: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4", warn: "M12 4 2 20h20zM12 10v5M12 17.5v.01",
} as const;
export function Ic({ d, px = 20, tone = C.green, w = 2 }: { d: string; px?: number; tone?: string; w?: number }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${tone}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  return <Image source={{ uri: `data:image/svg+xml,${encodeURIComponent(svg)}` }} style={{ width: px, height: px }} accessibilityIgnoresInvertColors importantForAccessibility="no" />;
}
export function IcBox({ d, dark, px = 36 }: { d: string; dark?: boolean; px?: number }) {
  return <View style={{ width: px, height: px, borderRadius: px / 3, backgroundColor: dark ? "#183A29" : C.leaf, alignItems: "center", justifyContent: "center" }}><Ic d={d} px={px * 0.56} tone={dark ? C.mint : C.green} /></View>;
}

export function Btn({ label, onPress, disabled, kind = "dark", icon, style }: { label: string; onPress: () => void; disabled?: boolean; kind?: "dark" | "green" | "mint" | "quiet"; icon?: string; style?: any }) {
  const bg = disabled ? "#E3EAE6" : kind === "dark" ? C.forest : kind === "green" ? C.green : kind === "mint" ? C.mint : "transparent";
  const fg = disabled ? C.faint : kind === "mint" ? C.forest : kind === "quiet" ? C.green : C.white;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: pressed ? 0.85 : 1 }, kind === "quiet" && { height: 44 }, style]}>
      {!!icon && <Ic d={icon} tone={fg} />}
      <Text style={[s.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

// "1 · Receipt  2 · Kitchen  3 · Dishes"
export function Steps({ at }: { at: 1 | 2 | 3 }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Step ${at} of 3`}>
      {["Receipt", "Kitchen", "Dishes"].map((l, i) => (
        <View key={l} style={{ flex: 1, gap: 6 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: i < at ? C.green : "#CBD6D0" }} />
          <Text style={{ fontFamily: i + 1 === at ? font.bodyBold : font.body, fontSize: 12, color: i < at ? C.green : C.faint }}>{i + 1} · {l}</Text>
        </View>
      ))}
    </View>
  );
}
export function Page({ children, washed = true }: { children: ReactNode; washed?: boolean }) {
  return <>{washed && <View style={[s.wash, wash]} />}<View style={s.column}>{children}</View></>;
}

// ---------------------------------------------------------------- the last steps
// "": not started; receipt: adding food; kitchen: the real Kitchen, "What can I cook tonight?" under it;
// dishes: first dishes asked for, "Meet Pronto" opens over them; report: how to tell us; 1: done.
// Kept on this phone only.
export type Win = "" | "receipt" | "kitchen" | "dishes" | "report" | "1";
const KEY = "tavola-first-win";
let after = "/dishes"; // where "Got it, let's cook" leads
const read = (): Win => { try { const v = localStorage.getItem(KEY) ?? ""; return (["receipt", "kitchen", "dishes", "report", "1"].includes(v) ? v : "") as Win; } catch { return "1"; } };
const listeners = new Set<() => void>();
export const firstWin = read;
export function setFirstWin(v: Win, next?: string) {
  if (next) after = next;
  try { localStorage.setItem(KEY, v); } catch { /* */ }
  listeners.forEach((f) => f());
}
export const afterFirstRun = () => after;
export function useFirstWin(): Win {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return read();
}

const s = StyleSheet.create({
  btn: { height: 56, borderRadius: radius.btn, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  btnText: { fontFamily: base.bodyBold, fontSize: 16 },
  wash: { position: "absolute", left: 0, right: 0, top: 0, height: 320, backgroundColor: C.page },
  column: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20, paddingTop: 56, paddingBottom: 24, gap: 14, flex: 1 },
});
