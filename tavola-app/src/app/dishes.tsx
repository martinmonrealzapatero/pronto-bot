// Today's dishes as photo cards, like a hotel list (redesign, 21 Nov): photo,
// name, minutes, which foods of yours it uses, Pronto's one-line reason, and
// "See dish". Not a tab: reached from Home.
import { useEffect } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDishes } from "../lib/dishes";
import { DishPicture } from "../lib/DishPicture";
import { Action, Busy, T, ring } from "../lib/ui";
import { color, font, radius, size, space, web } from "../lib/theme";

export default function Dishes() {
  const d = useDishes();
  const insets = useSafeAreaInsets();
  useEffect(() => { if (!d.loaded) d.load().catch(() => {}); }, []);
  const list = d.dishes?.options ?? [];
  const when = d.dishes?.slot === "lunch" ? "Lunch" : "Dinner";

  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <View style={[s.head, { paddingTop: insets.top + space(3) }]}>
        <View style={s.search}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.navigate("/")} style={({ focused }: any) => [s.icon, ring(focused)]}>
            <Text style={s.iconText}>←</Text>
          </Pressable>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={s.searchTitle}>{when} · for {d.dishes?.servings ?? 1}</Text>
            <Text style={s.searchSub}>From your kitchen</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Ask for different dishes" onPress={() => router.navigate("/")} style={({ focused }: any) => [s.icon, ring(focused)]}>
            <Text style={s.iconText}>✎</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={[s.column, { paddingBottom: space(10) }]}>
        {!!d.busy && <Busy label={d.busy} on="cream" />}
        {!!d.error && <T style={{ color: color.danger }}>{d.error}</T>}
        {d.loaded && !list.length && !d.busy && (
          <View style={{ gap: space(4), paddingTop: space(8), alignItems: "center" }}>
            <T style={{ textAlign: "center" }}>No ideas yet today. Tell Pronto what you feel like on Home.</T>
            <Action kind="strong" label="Back to Home" onPress={() => router.navigate("/")} />
          </View>
        )}
        {list.length > 0 && <T kind="small" style={{ textAlign: "center", marginVertical: space(3) }}>{`${list.length} ${list.length === 1 ? "dish" : "dishes"} from your kitchen`}</T>}
        <View style={{ gap: space(5) }}>
          {list.map((o) => {
            const chosen = d.dishes?.chosen === o.n;
            return (
              <View key={o.n} style={[s.card, web({ boxShadow: "0 6px 22px rgba(11,74,48,0.09)" })]}>
                <View>
                  <DishPicture dish={o} height={196} others={list.map((x) => x.title)} />
                  {/* No "Uses your …" label on the photo (Martin, 25 Nov: keep it clean). */}
                  {chosen && <View style={s.pick}><Text style={[s.tagText, { color: color.onMint }]}>Your pick</Text></View>}
                  {/* "Use today" badge: same colours as Kitchen's Today row (option A, Martin 2 Dec). */}
                  {o.use_today && (
                    <View style={s.today} accessibilityLabel="Uses a food that expires today">
                      <View style={s.todayDot} /><Text style={s.todayText}>Use today</Text>
                    </View>
                  )}
                </View>
                <View style={s.body}>
                  <Text style={s.title} accessibilityRole="header">{o.title}</Text>
                  <Text style={s.meta}>{`⏱ ${o.minutes} min${o.to_buy.length ? ` · ${o.to_buy.length} to buy` : " · nothing to buy"}`}</Text>
                  {(() => {
                    const m = o.use_today ? o.note.match(/^(Uses your .+?, which expires today\.)\s*(.*)$/s) : null;
                    return m
                      ? <T kind="small"><Text style={s.todayNote}>{m[1]}</Text>{m[2] ? ` ${m[2]}` : ""}</T>
                      : <T kind="small">{o.note}</T>;
                  })()}
                  <View style={{ alignItems: "flex-end", marginTop: space(2) }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`See ${o.title}`}
                      onPress={() => router.navigate({ pathname: "/dish", params: { n: String(o.n) } })}
                      style={({ pressed, focused }: any) => [s.see, pressed && { opacity: 0.85 }, ring(focused)]}>
                      <Text style={s.seeText}>See dish</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
        {list.length > 0 && (
          <View style={{ marginTop: space(6) }}>
            <Action label="Not feeling these? Ask Pronto" onPress={() => router.navigate("/pronto")} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  today: { position: "absolute", top: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFDCCD", paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
  todayDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D9480F" },
  todayText: { color: "#B42F12", fontWeight: "700", fontSize: 13 },
  todayNote: { color: "#B42F12", fontWeight: "600" },
  head: { backgroundColor: "#FFFFFF", paddingHorizontal: space(4), paddingBottom: space(3), borderBottomWidth: 1, borderBottomColor: color.edge },
  search: { flexDirection: "row", alignItems: "center", minHeight: 58, borderWidth: 1.5, borderColor: color.edgeStrong, borderRadius: 29, paddingHorizontal: 6, width: "100%", maxWidth: 620, alignSelf: "center" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22 },
  iconText: { fontSize: 22, color: color.text },
  searchTitle: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  searchSub: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  column: { width: "100%", maxWidth: 620, alignSelf: "center", paddingHorizontal: space(4), paddingTop: space(2) },
  card: { backgroundColor: "#FFFFFF", borderRadius: radius.l, overflow: "hidden", borderWidth: 1, borderColor: color.edge },
  tag: { position: "absolute", left: space(3), bottom: space(3), maxWidth: "85%", backgroundColor: "#FFFFFF", borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: space(3) },
  pick: { position: "absolute", left: space(3), top: space(3), backgroundColor: color.mint, borderRadius: 999, paddingVertical: 6, paddingHorizontal: space(3) },
  tagText: { fontFamily: font.bodyBold, fontSize: size.xs, color: "#0B4A30" },
  body: { padding: space(4), gap: space(2) },
  title: { fontFamily: font.display, fontSize: size.l, lineHeight: 26, color: color.text, letterSpacing: -0.3 },
  meta: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.mint },
  see: { minHeight: 46, paddingHorizontal: space(6), borderRadius: radius.pill, backgroundColor: color.mint, justifyContent: "center" },
  seeText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.onMint },
});
