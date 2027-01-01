// Today's dishes, design 5.8 "Forest band" (Martin approved, 21 Dec): a dark green
// band, the "use it up" dish as the big photo, the fastest and something new beside
// it, then "3 new ideas" and "Tweak". Each idea's job comes from the server
// (dish-roles.ts). Not a tab: reached from Home.
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useProntoRoom } from "../lib/ProntoBubble";
import { Dish, lastAskFor, nothingNew, wordsKept, takeCookWith, useBriefError, useDishes } from "../lib/dishes";
import { useFeed } from "../lib/feed";
import { DateWhichCard } from "../lib/DateWhichCard";
import { takeArrival } from "../lib/arrival";
import { DateAsk, waitAsks, WaitDates } from "../lib/WaitDates";
import { DishPicture } from "../lib/DishPicture";
import { StillHave } from "../lib/StillHave";
import { track } from "../lib/track";
import { cameFrom } from "../lib/back";
import { Action, Busy, T, ring } from "../lib/ui";
import { color, font, size, space, web, radius } from "../lib/theme";

const BAND = "#0F2A1D";
const LEAF = "#9FE0B8";
const SHADE = "linear-gradient(180deg, rgba(8,24,16,0) 40%, rgba(8,24,16,0.9) 100%)";

// The quick choices under Tweak; the keys are the server's (app/index.ts TWEAKS).
const CHIPS: [string, string][] = [["quicker", "Quicker"], ["lighter", "Lighter"], ["filling", "More filling"], ["warm", "Something warm"], ["different", "Surprise me"]];

// Next to a dish that is what they tapped: one that isn't quite, said on the photo (Martin, 1 Jan).
const OFF: Record<string, string> = { light: "Not as light", filling: "Also ready", warm: "Also ready" };
const badge = (o: Dish) =>
  o.role === "use" && o.role_food ? `Use up your ${o.role_food}` : o.role === "fast" ? "Fastest" : o.role === "new" ? (o.why ? null : "Something new") : o.role === "surprise" ? "Surprise" : o.role === "long" ? OFF[o.role_food ?? ""] ?? "A bit longer" : null;
const goesOff = (o: Dish) =>
  o.why ? o.why : o.role !== "use" || !o.role_food ? null
    : `Your ${o.role_food} goes off ${o.role_days === 0 ? "today" : o.role_days === 1 ? "tomorrow" : `in ${o.role_days} days`}.`;
const line = (o: Dish) => [o.english, `${o.minutes} min`].filter(Boolean).join(" · ");

export default function Dishes() {
  const own = useDishes();
  // Choosing dishes goes on wherever you are in the app, so this screen shows it too.
  const d = { ...own, busy: own.busy || own.asking, error: own.error || (own.asking ? "" : own.askError) };
  const feed = useFeed();
  // Nothing to cook from: say so, with the two ways to fill the kitchen.
  const bare = feed.kitchen !== null && feed.kitchen.length === 0;
  const insets = useSafeAreaInsets(), prontoRoom = useProntoRoom(space(4), true);
  const [tweak, setTweak] = useState(false);
  const [chips, setChips] = useState<string[]>([]);
  const [words, setWords] = useState("");
  // From the notification: its dish shows at once, and Pronto makes two more now, not before
  // (Martin, 24 Dec: no AI cost for a notification nobody opens).
  const starter = !!d.dishes?.starter || d.completing;
  // The saved copy may be from before the notification: look again, then ask.
  const [fresh, setFresh] = useState(false);
  // Opened from a notification that named their foods (Martin, 26 Dec): straight to dishes with those.
  const [retry, setRetry] = useState(false);
  // The same waiting screen as asking on Home: questions to pass the time, never holding up the dishes.
  const [wait, setWait] = useState<{ about: string[]; foods: DateAsk[]; ready: boolean; error: string } | null>(null);
  const closeWait = () => setWait(null);
  const fromFoods = (first = false) => {
    setRetry(false);
    let over = false;
    const about = d.nudgeFoods() ?? [];
    if (first) waitAsks().then((foods) => { if (!over && foods.length) setWait({ about, foods, ready: false, error: "" }); }).catch(() => {});
    return d.openNudge().then(() => { over = true; setWait((w) => (w ? { ...w, ready: true } : w)); },
      (e: any) => { over = true; setRetry(true); setWait((w) => (w ? { ...w, error: e?.message ?? "Something went wrong. Try again." } : w)); });
  };
  useFocusEffect(useCallback(() => {
    // The app builds this screen twice while it starts: only the one on show may ask.
    let here = true;
    if (!feed.kitchen) feed.loadKitchen().catch(() => {});
    d.load().then(() => { if (here && (takeCookWith() || (takeArrival() === "ideas" && d.nudgeFoods()?.length))) return fromFoods(true); })
      .catch(() => {}).finally(() => { if (here) setFresh(true); });
    return () => { here = false; setFresh(false); };
  }, []));
  useEffect(() => { if (fresh && d.dishes?.starter && !d.completing && !d.completeError) d.complete(); }, [fresh, d.dishes?.starter]);
  const list = d.dishes?.options ?? [];
  const order = (d.dishes?.order ?? list.map((o) => o.n)).map((n) => list.find((o) => o.n === n)).filter(Boolean) as Dish[];
  const [hero, ...rest] = order.length ? order : list;
  // With "Try again" under it, or no dishes to show instead, it stays until it's dealt with.
  const path = usePathname();
  useBriefError(d.error, path === "/dishes" && !wait && !retry && !!list.length, own.quiet, !own.error && own.askTold);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(new Date());
  const when = d.dishes?.slot === "lunch" ? "Lunch" : "Dinner";
  const open = (o: Dish) => router.navigate({ pathname: "/dish", params: { n: String(o.n) } });

  // A new round for the same meal: the ideas on screen are never shown again.
  const more = (mode: "new" | "tweak") => {
    const last = lastAskFor();
    const wish = wordsKept() || (last?.mood === "custom" ? (last.text ?? "").trim() : "");
    const ask = { when: last?.when ?? (d.dishes?.slot === "lunch" ? "lunch_today" : "tonight"), mood: mode === "new" && (last?.mood === "quick" || last?.mood === "light") ? last.mood : "any", more: true, // Quick stays quick (31 Dec)
      // What they wrote on Home, or anything to leave out named in Tweak, still counts ("no nuts, my
      // guest is allergic"), with the new words after it (27 Dec).
      ...(mode === "tweak" ? { chips } : {}), text: [wish, mode === "tweak" ? words.trim() : ""].filter(Boolean).join(". ") } as const;
    track("ideas_more", { mode, chips: mode === "tweak" ? chips.length : 0, typed: mode === "tweak" && !!words.trim() });
    setTweak(false); setChips([]); setWords("");
    // Questions while they are made, as on Home (Martin, 31 Dec). Never holding up the dishes.
    let over = false;
    waitAsks().then((foods) => { if (!over && foods.length) setWait({ about: [], foods, ready: false, error: "" }); }).catch(() => {});
    d.ask(ask as any).then(() => { over = true; if (nothingNew()) closeWait(); else setWait((w) => (w ? { ...w, ready: true } : w)); },
      (e: any) => { over = true; setWait((w) => (w ? { ...w, error: e?.message ?? "Something went wrong. Try again." } : w)); });
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <Modal visible={!!wait} animationType="slide" onRequestClose={closeWait}>
        {wait && <WaitDates about={wait.about} foods={wait.foods} ready={wait.ready} error={wait.error} onSeeDishes={closeWait} onClose={closeWait} />}
      </Modal>
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }}>
        <View style={[s.band, { height: insets.top + 300 }]} />
        <View style={[s.column, { paddingTop: insets.top + space(3) }]}>
          <View style={[s.top, { paddingRight: prontoRoom }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.navigate(cameFrom(["/dishes", "/dish", "/cook", "/receipt"]) as any)} style={({ focused }: any) => [s.back, ring(focused)]}>
              <Text style={s.backText}>←</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={s.kicker}>{`${when}, ${day}`}</Text>
              <Text style={s.h1} accessibilityRole="header">Pick your mood</Text>
            </View>
          </View>

          {!!d.busy && <View style={s.note}><Busy label={d.busy} on="cream" /></View>}
          {!!d.error && <View style={[s.note, { gap: space(4) }]}><T style={{ color: color.danger }}>{d.error}</T>{retry && !d.busy && <Action kind="strong" label="Try again" onPress={() => fromFoods()} />}</View>}
          {!!d.tip && !d.busy && <View style={s.note}><T kind="small">{d.tip}</T></View>}
          {d.loaded && !d.busy && !!d.dateAsks.length && <View style={{ marginBottom: space(3) }}><DateWhichCard /></View>}
          {d.loaded && fresh && !list.length && !d.busy && !(retry && d.error) && !d.dateAsks.length && (
            <View style={[s.note, { gap: space(4), alignItems: "center" }]}>
              {d.emptyWhy || bare || !feed.kitchen?.length ? (
                <>
                  <T style={{ textAlign: "center" }}>{d.emptyWhy ?? (bare ? "Your kitchen is empty, so there's nothing to cook from yet." : "No ideas yet today.")}</T>
                  <View style={{ alignSelf: "stretch", gap: space(3) }}>
                    <Action kind="strong" label="Add a receipt" onPress={() => router.navigate("/receipt")} />
                    <Action label="Type what I have" onPress={() => router.navigate({ pathname: "/fridge", params: { add: "1" } })} />
                    {bare && <Action kind="plain" label="No receipt? Try an example kitchen" disabled={!!feed.busy} onPress={() => { feed.exampleKitchen().then(() => router.navigate("/")).catch(() => {}); }} />}
                    {!!feed.kitchen?.length && <Action label="Check my kitchen" onPress={() => router.navigate("/fridge")} />}
                  </View>
                </>
              ) : (
                <>
                  <T style={{ textAlign: "center" }}>No ideas yet today. Tell Pronto what you feel like on Home.</T>
                  <Action kind="strong" label="Back to Home" onPress={() => router.navigate("/")} />
                </>
              )}
            </View>
          )}
          {/* Asked for new ones and none came: the ones from before stay, with the reason. */}
          {!!list.length && !!d.emptyWhy && !d.busy && <View style={s.note}><T kind="small">{d.emptyWhy}</T></View>}

          {!!hero && !d.busy && (
            <View style={{ gap: space(3) }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${badge(hero) ? `${badge(hero)}. ` : ""}${hero.title}, ${line(hero)}. ${goesOff(hero) ?? ""} Opens the dish.`}
                onPress={() => open(hero)} style={({ focused }: any) => [s.big, web({ boxShadow: "0 16px 36px rgba(11,74,48,0.28)" }), ring(focused)]}>
                <DishPicture dish={hero} height={330} />
                <View style={[StyleSheet.absoluteFill, web({ backgroundImage: SHADE })]} />
                {d.dishes?.chosen === hero.n ? <Tag text="Your pick" strong /> : badge(hero) && <Tag text={badge(hero)!} dot={hero.role === "use"} leaf={hero.role === "surprise"} />}
                <View style={s.words}>
                  <Text style={s.bigTitle}>{hero.title}</Text>
                  <Text style={s.sub}>{line(hero)}</Text>
                  {!!goesOff(hero) && <Text style={s.why}>{goesOff(hero)}</Text>}
                </View>
              </Pressable>

              <View style={s.pair}>
                {rest.map((o) => (
                  <Pressable key={o.n} accessibilityRole="button" accessibilityLabel={`${badge(o) ? `${badge(o)}. ` : ""}${o.title}, ${line(o)}. ${o.why ? `${o.why} ` : ""}Opens the dish.`}
                    onPress={() => open(o)} style={({ focused }: any) => [s.small, web({ boxShadow: "0 6px 22px rgba(11,74,48,0.12)" }), ring(focused)]}>
                    <DishPicture dish={o} height={236} />
                    <View style={[StyleSheet.absoluteFill, web({ backgroundImage: SHADE })]} />
                    {d.dishes?.chosen === o.n ? <Tag text="Your pick" strong small /> : badge(o) && <Tag text={badge(o)!} small leaf={o.role === "new" || o.role === "surprise"} />}
                    <View style={[s.words, { left: space(3), right: space(3), bottom: space(3) }]}>
                      <Text style={s.smallTitle} numberOfLines={2}>{o.title}</Text>
                      <Text style={s.smallSub} numberOfLines={o.why ? 1 : 2}>{line(o)}</Text>
                      {!!o.why && <Text style={[s.smallSub, { fontFamily: font.bodyBold, color: "#FFFFFF" }]} numberOfLines={3}>{o.why}</Text>}
                    </View>
                  </Pressable>
                ))}
              </View>

              {/* One question at a time, about the first dish that has one. */}
              {!d.dishes?.chosen && !starter && (() => { const q = [hero, ...rest].find((o) => o.ask); return q ? <StillHave key={q.ask!.id} dish={q} named /> : null; })()}

              {starter && (
                <View style={s.pair} accessibilityLiveRegion="polite">
                  {d.completeError ? (
                    <View style={[s.wait, { gap: space(2) }]}>
                      <Text style={s.waitText}>{d.completeError}</Text>
                      <Pressable accessibilityRole="button" onPress={d.complete} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center" }, ring(focused)]}>
                        <Text style={[s.waitText, { color: color.mint, fontFamily: font.bodyBold }]}>Try again</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <><View style={s.wait}><Busy label="Two more on the way…" on="cream" /></View><View style={s.wait} importantForAccessibility="no" /></>
                  )}
                </View>
              )}

              {!starter && <View style={s.buttons}>
                <Pressable accessibilityRole="button" accessibilityLabel="3 new ideas" onPress={() => more("new")}
                  style={({ pressed, focused }: any) => [s.btn, s.btnDark, pressed && { opacity: 0.85 }, ring(focused)]}>
                  <Text style={[s.btnText, { color: "#F3F7F1" }]}>3 new ideas</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Tweak the ideas" onPress={() => setTweak(true)}
                  style={({ pressed, focused }: any) => [s.btn, s.btnLine, pressed && { opacity: 0.85 }, ring(focused)]}>
                  <Text style={[s.btnText, { color: BAND }]}>⚙︎  Tweak</Text>
                </Pressable>
              </View>}
            </View>
          )}
        </View>
      </ScrollView>

      {tweak && (
        <View style={StyleSheet.absoluteFill}>
          <Pressable accessibilityLabel="Close" onPress={() => setTweak(false)} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(8,24,16,0.45)" }]} />
          <View style={[s.sheet, { paddingBottom: insets.bottom + space(5) }]} accessibilityViewIsModal>
            <View style={s.grip} />
            <Text style={s.sheetTitle} accessibilityRole="header">Tweak the ideas</Text>
            <T kind="small">What would you change?</T>
            <View style={s.chips}>
              {CHIPS.map(([k, label]) => {
                const on = chips.includes(k);
                return (
                  <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }}
                    onPress={() => setChips(on ? chips.filter((c) => c !== k) : [...chips, k])}
                    style={({ focused }: any) => [s.chip, on && s.chipOn, ring(focused)]}>
                    <Text style={[s.chipText, on && { color: "#F3F7F1" }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.label} nativeID="tweak-words">Anything else?</Text>
            <TextInput value={words} onChangeText={setWords} maxLength={300} accessibilityLabelledBy="tweak-words"
              placeholder="e.g. something with the rice, no soup" placeholderTextColor={color.faint} style={s.input} />
            <View style={s.buttons}>
              <Pressable accessibilityRole="button" onPress={() => setTweak(false)} style={({ focused }: any) => [s.btn, s.btnGrey, ring(focused)]}>
                <Text style={[s.btnText, { color: color.text }]}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={!chips.length && !words.trim()} onPress={() => more("tweak")}
                style={({ focused }: any) => [s.btn, s.btnDark, { flex: 1.6 }, !chips.length && !words.trim() && { opacity: 0.5 }, ring(focused)]}>
                <Text style={[s.btnText, { color: "#F3F7F1" }]}>3 new ideas</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function Tag({ text, dot, leaf, small, strong }: { text: string; dot?: boolean; leaf?: boolean; small?: boolean; strong?: boolean }) {
  return (
    <View style={[s.tag, small && { top: space(3), left: space(3), paddingVertical: 5, paddingHorizontal: 10 },
      leaf && { backgroundColor: LEAF }, strong && { backgroundColor: color.mint }]}>
      {dot && <View style={s.dot} />}
      <Text style={[s.tagText, small && { fontSize: 12 }, dot && { color: color.danger }, strong && { color: color.onMint }]}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, top: 0, backgroundColor: BAND, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  column: { width: "100%", maxWidth: 620, alignSelf: "center", paddingHorizontal: space(4), gap: space(4) },
  top: { flexDirection: "row", alignItems: "center", gap: space(2) },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  backText: { fontSize: 22, color: "#F3F7F1" },
  kicker: { fontFamily: font.bodyBold, fontSize: size.xs, letterSpacing: 0.8, textTransform: "uppercase", color: LEAF },
  h1: { fontFamily: font.display, fontSize: 30, lineHeight: 34, color: "#F3F7F1", letterSpacing: -0.5 },
  note: { backgroundColor: "#FFFFFF", borderRadius: 20, padding: space(4) },
  big: { height: 330, borderRadius: 26, overflow: "hidden" },
  pair: { flexDirection: "row", gap: space(3) },
  small: { flex: 1, height: 236, borderRadius: 22, overflow: "hidden" },
  wait: { flex: 1, height: 236, borderRadius: 22, backgroundColor: "#E4F4EA", alignItems: "center", justifyContent: "center", padding: space(3) },
  waitText: { fontFamily: font.body, fontSize: size.s, color: BAND, textAlign: "center" },
  words: { position: "absolute", left: space(4), right: space(4), bottom: space(4), gap: 2 },
  bigTitle: { fontFamily: font.display, fontSize: 28, lineHeight: 32, color: "#FFFFFF" },
  sub: { fontFamily: font.body, fontSize: size.s, color: "#E4F4EA" },
  why: { fontFamily: font.bodyBold, fontSize: size.s, color: "#FFFFFF" },
  smallTitle: { fontFamily: font.bodyBold, fontSize: 18, lineHeight: 22, color: "#FFFFFF" },
  smallSub: { fontFamily: font.body, fontSize: size.xs, color: "#E4F4EA" },
  tag: { position: "absolute", top: space(4), left: space(4), flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFFFFF", borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  tagText: { fontFamily: font.bodyBold, fontSize: size.xs, color: BAND },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.danger },
  buttons: { flexDirection: "row", gap: space(3) },
  btn: { flex: 1, minHeight: 52, borderRadius: radius.btn, alignItems: "center", justifyContent: "center" },
  btnDark: { backgroundColor: BAND },
  btnLine: { backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: BAND },
  btnGrey: { backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: color.edgeStrong },
  btnText: { fontFamily: font.bodyBold, fontSize: size.s },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: space(5), paddingTop: space(3), gap: space(3), maxWidth: 620, alignSelf: "center", width: "100%" },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: color.edgeStrong },
  sheetTitle: { fontFamily: font.display, fontSize: 22, color: BAND },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.btn, borderWidth: 1.5, borderColor: color.edgeStrong, justifyContent: "center", backgroundColor: "#FFFFFF" },
  chipOn: { backgroundColor: BAND, borderColor: BAND },
  chipText: { fontFamily: font.bodyBold, fontSize: size.s, color: BAND },
  label: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: color.edgeStrong, paddingHorizontal: 14, fontFamily: font.body, fontSize: size.s, color: color.text },
});
