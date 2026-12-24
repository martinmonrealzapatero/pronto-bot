// While Pronto cooks up dish ideas (Martin, 15-16 Dec, canvas "A4 · Tap a day,
// then Save"): up to 3 foods whose use-by date is still Pronto's guess, one at a
// time, to get the real date from the pack. Optional, never holds up the
// dishes: when they're ready the loading line turns into a button. Answers are
// saved for next time (Pronto doesn't wait for them) and count for the streak.
import { track } from "./track";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { call, Item } from "./api";
import { Calendar } from "./Calendar";
import { photoFor, SECTION } from "./kitchen";
import { spot } from "./food";
import { ring, ringRound } from "./ui";
import { color, font, space, web } from "./theme";

// kind "look" (Martin, 24 Dec, canvas "Look check"): loose fruit and veg have
// no printed date, so Pronto asks how they look: a question that names what to
// look at, and three answers (ok keeps the estimate, soon = Use soon, gone =
// thrown away).
export type LookOption = { v: "ok" | "soon" | "gone"; label: string };
export type DateAsk = { id: string; name: string; group: string; icon: string | null; use_by: string;
  kind?: "date" | "look"; question?: string; options?: LookOption[] };

export function WaitDates({ foods, ready, error, onSeeDishes, onClose }: {
  foods: DateAsk[]; ready: boolean; error: string; onSeeDishes: () => void; onClose: () => void;
}) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [look, setLook] = useState<LookOption["v"] | null>(null);
  const [saved, setSaved] = useState(0);
  const [skipped, setSkipped] = useState(false);
  // An honest progress line: about 20 seconds, never shown as done before it is.
  const t0 = useRef(Date.now());
  const [pct, setPct] = useState(3);
  useEffect(() => {
    const id = setInterval(() => setPct(Math.min(95, Math.round(((Date.now() - t0.current) / 20_000) * 100))), 500);
    return () => clearInterval(id);
  }, []);
  const done = skipped || i >= foods.length;
  const cur = foods[Math.min(i, foods.length - 1)];
  // Pilot measurement: each date question seen, and Skip all.
  useEffect(() => { if (!done && cur) track("kitchen_prompt_viewed", { channel: "wait_screen", topic: cur.kind === "look" ? "look" : "date", item: cur.id }); }, [cur?.id, done]);
  const asItem = { ...(cur as any), storage: "fridge", status: "full", packs: 1, units: null, days_left: null } as Item;
  const pic = cur ? photoFor(asItem, "m") ?? SECTION[spot(asItem)]?.hero ?? null : null;
  const isLook = cur?.kind === "look" && !!cur.options?.length;
  const anyLook = foods.some((f) => f.kind === "look");
  const next = () => { setPicked(null); setLook(null); setI((n) => n + 1); };
  const saveLook = () => {
    if (!look || !cur) return;
    if (look === "gone") call("item", { id: cur.id, change: "binned" }).catch(() => {});
    else call("look_answer", { id: cur.id, v: look }).catch(() => {});
    setSaved((n) => n + 1); next();
  };
  const save = () => {
    if (!picked || !cur) return;
    call("set_date", { id: cur.id, date: picked }).catch(() => {});
    setSaved((n) => n + 1); next();
  };
  const noHave = () => { if (cur) call("swipe", { id: cur.id, have: false, where: "wait" }).catch(() => {}); next(); };
  const noDate = () => { if (cur) call("date_skip", { id: cur.id }).catch(() => {}); next(); };

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {ready ? (
          <Pressable accessibilityRole="button" onPress={onSeeDishes} style={({ focused }: any) => [s.ready, web({ boxShadow: "0 8px 20px rgba(15,92,54,0.25)" }), ringRound(focused)]}>
            <Text style={s.readyText}>Your dishes are ready</Text>
            <View style={s.readyArrow}><Text style={s.readyArrowText}>→</Text></View>
          </Pressable>
        ) : error ? (
          <View style={{ gap: space(2) }}>
            <Text style={[s.loadText, { color: color.danger }]}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center" }, ring(focused)]}>
              <Text style={s.link}>Back</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: space(2.5) }} accessibilityLiveRegion="polite">
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={s.loadText}>{`Pronto is cooking up ideas · ${pct}%`}</Text>
              {!done && (
                <Pressable accessibilityRole="button" onPress={() => { foods.slice(i).forEach((f) => track("kitchen_prompt_skipped", { channel: "wait_screen", topic: f.kind === "look" ? "look" : "date", item: f.id, mode: "skip_all" })); setSkipped(true); }} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center" }, ring(focused)]}>
                  <Text style={s.skip}>Skip all</Text>
                </Pressable>
              )}
            </View>
            <View style={s.bar} importantForAccessibility="no"><View style={[s.barFill, { width: `${pct}%` }]} /></View>
          </View>
        )}

        <View style={{ gap: space(1.5) }}>
          <Text style={s.h1} accessibilityRole="header">While Pronto cooks,</Text>
          <Text style={s.lead}>{anyLook
            ? `help it plan better: check ${foods.length === 1 ? "1 food" : `${foods.length} foods`}.`
            : `help it plan better: check the dates on ${foods.length === 1 ? "1 pack" : `${foods.length} packs`}.`}</Text>
        </View>

        {!done && cur ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={s.tag}><Text style={s.tagText}>{isLook ? "◉  How it looks" : "▦  Expiry dates"}</Text></View>
              <View style={{ flexDirection: "row", gap: 5 }} importantForAccessibility="no">
                {foods.map((f, n) => <View key={f.id} style={[s.dot, n === i && s.dotOn, n < i && s.dotDone]} />)}
              </View>
            </View>
            <View style={s.card}>
              {pic && <Image source={pic} style={s.fillImg} resizeMode="cover" accessibilityIgnoresInvertColors />}
              <View style={[StyleSheet.absoluteFill, web({ backgroundImage: "linear-gradient(rgba(0,0,0,0) 25%, rgba(6,32,19,0.85))" }) as any]} />
              <Text style={s.count}>{`${i + 1} of ${foods.length}`}</Text>
              <View style={{ padding: space(4) }}>
                <Text style={s.food}>{cur.name}</Text>
                <Text style={s.foodSub}>{isLook ? (/s$/i.test(cur.name.trim()) ? "Bought loose, so there is no date on them" : "Bought loose, so there is no date on it") : "Tap the use-by date on its pack below"}</Text>
              </View>
            </View>
            {isLook ? (
              <>
                <Text nativeID="lookq" style={s.question}>{cur.question}</Text>
                <View accessibilityRole="radiogroup" aria-labelledby="lookq" style={{ gap: space(2) }}>
                  {cur.options!.map((o) => {
                    const on = look === o.v;
                    return (
                      <Pressable key={o.v} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setLook(o.v)}
                        style={({ focused }: any) => [s.opt, on && s.optOn, ring(focused)]}>
                        <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
                        <Text style={s.optText}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: !look }} disabled={!look} onPress={saveLook}
                  style={({ focused }: any) => [s.save, !look && s.saveOff, ringRound(focused)]}>
                  <Text style={[s.saveText, !look && { color: "#9AA69F" }]}>Save</Text>
                </Pressable>
                <View style={{ flexDirection: "row", justifyContent: "center" }}>
                  <Pressable accessibilityRole="button" onPress={noHave} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>I don't have it</Text></Pressable>
                </View>
              </>
            ) : (
              <>
                <Calendar key={cur.id} marked={cur.use_by} markStyle="dashed" selected={picked} onPick={setPicked} />
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: !picked }} disabled={!picked} onPress={save}
                  style={({ focused }: any) => [s.save, !picked && s.saveOff, ringRound(focused)]}>
                  <Text style={[s.saveText, !picked && { color: "#9AA69F" }]}>Save</Text>
                </Pressable>
                <View style={{ flexDirection: "row", justifyContent: "center", gap: space(2) }}>
                  <Pressable accessibilityRole="button" onPress={noHave} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>I don't have it</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={noDate} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>No date on it</Text></Pressable>
                </View>
              </>
            )}
          </>
        ) : (
          <View style={s.doneCard} accessibilityLiveRegion="polite">
            <View style={s.doneTick}><Text style={s.doneTickText}>✓</Text></View>
            <Text style={s.doneTitle}>{saved === 0 ? "No problem" : anyLook ? (saved === 1 ? "1 food checked" : `${saved} foods checked`) : saved === 1 ? "1 date saved" : `${saved} dates saved`}</Text>
            <Text style={s.doneLine}>{saved === 0 ? "Pronto keeps its guesses for now." : anyLook ? "Pronto plans with what you told it from now on. It counts for your streak." : "Pronto plans with the real dates from now on. It counts for your streak."}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  fillImg: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  page: { flex: 1, backgroundColor: "#FFFFFF" },
  body: { paddingTop: space(14), paddingHorizontal: space(5), paddingBottom: space(8), gap: space(3.5), width: "100%", maxWidth: 560, alignSelf: "center" },
  loadText: { fontFamily: font.bodyBold, fontSize: 13, color: "#0B4A30" },
  skip: { fontFamily: font.bodyBold, fontSize: 13, color: "#56645C" },
  link: { fontFamily: font.bodyBold, fontSize: 14, color: color.mint },
  bar: { height: 6, borderRadius: 3, backgroundColor: "#E4F4EA", overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: color.mint },
  ready: { height: 52, borderRadius: 26, backgroundColor: color.mint, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: space(4.5), paddingRight: 6 },
  readyText: { fontFamily: font.bodyBold, fontSize: 15, color: "#FFFFFF" },
  readyArrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  readyArrowText: { fontFamily: font.bodyBold, fontSize: 18, color: "#0F5C36" },
  h1: { fontFamily: font.display, fontSize: 26, color: color.text, letterSpacing: -0.5 },
  lead: { fontFamily: font.body, fontSize: 15, color: "#3E4B44" },
  tag: { height: 30, borderRadius: 15, paddingHorizontal: space(3), backgroundColor: "#E4F4EA", justifyContent: "center" },
  tagText: { fontFamily: font.bodyBold, fontSize: 13, color: "#0B4A30" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D5DED9" },
  dotOn: { width: 18, backgroundColor: "#5FA77A" },
  dotDone: { backgroundColor: color.mint },
  card: { height: 112, borderRadius: 24, overflow: "hidden", backgroundColor: "#12201A", justifyContent: "flex-end" },
  count: { position: "absolute", top: 12, right: 12, paddingHorizontal: 10, height: 28, lineHeight: 28, borderRadius: 14, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.92)", fontFamily: font.bodyBold, fontSize: 12, color: "#0B4A30" },
  food: { fontFamily: font.display, fontSize: 22, color: "#FFFFFF" },
  foodSub: { fontFamily: font.body, fontSize: 13, color: "#DCEFE3" },
  save: { height: 56, borderRadius: 28, backgroundColor: "#0F5C36", alignItems: "center", justifyContent: "center" },
  saveOff: { backgroundColor: "#E4EAE6" },
  saveText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" },
  question: { fontFamily: font.bodyBold, fontSize: 17, lineHeight: 23, color: color.text },
  opt: { minHeight: 56, borderRadius: 18, paddingVertical: space(2.5), paddingHorizontal: space(3.5), flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: "#DCE4DF" },
  optOn: { backgroundColor: "#E4F4EA", borderWidth: 2, borderColor: "#13703F" },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: "#9AA69F", alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: "#13703F" },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#13703F" },
  optText: { flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  small: { minHeight: 44, justifyContent: "center", paddingHorizontal: space(3) },
  smallText: { fontFamily: font.bodyBold, fontSize: 13, color: "#3E4B44" },
  doneCard: { borderRadius: 26, backgroundColor: "#E4F4EA", padding: space(5), alignItems: "center", gap: space(2) },
  doneTick: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#0F5C36", alignItems: "center", justifyContent: "center" },
  doneTickText: { color: "#FFFFFF", fontFamily: font.bodyBold, fontSize: 26 },
  doneTitle: { fontFamily: font.display, fontSize: 20, color: "#0B4A30" },
  doneLine: { fontFamily: font.body, fontSize: 14, color: "#2E5A44", textAlign: "center" },
});
