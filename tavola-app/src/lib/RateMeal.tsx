// Rate the last meal: the Quick sheet (Martin, 24 Dec, canvas "Tavola meal rating:
// 3 ways to ask", design 1). When Home opens at least 30 minutes after a meal the person
// cooked, a sheet asks (never a notification) how it was: 1 to 5 stars, then what they liked or what went wrong
// (optional). The server hands out each meal once, so skipping or closing means it is
// never asked again; cooking the same dish again is a new meal and a new question.
// A dish they picked but never confirmed comes on the same sheet (Martin, 27 Dec): "Did you cook
// it?" first. Yes turns the sheet into the stars, No puts the foods back.
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { call } from "./api";
import type { Dish } from "./dishes";
import { dishImages } from "./DishPicture";
import { askedThisOpen, noteAsked } from "./one-question";
import { track } from "./track";
import { ring, ringRound } from "./ui";
import { color, font, size, space, web, radius } from "./theme";

type Taste = { key: string; question: string; options: { v: string; label: string }[] };
type Meal = { id: string; dish: string; when: string; photo: string | null; uses?: Dish["uses"]; cook?: string };

const WORDS = ["", "Not for me", "Not great", "It was okay", "Really good", "Loved it"];
const AFTER = ["", "Thanks. Pronto won't suggest this one again.", "Thanks. You'll see this one less often.", "Thanks. Pronto will keep that in mind.",
  "Thanks. You'll see more dishes like this.", "Saved to your favourites. Pronto will bring it back."];
const GOOD: [string, string][] = [["tasty", "Tasty"], ["easy", "Easy"], ["quick", "Quick"], ["filling", "Filling"], ["new", "Something new"]];
const BAD: [string, string][] = [["taste", "Didn't like the taste"], ["difficult", "Too difficult"], ["long", "Took too long"], ["heavy", "Too heavy"], ["not_filling", "Not filling"]];

// Written unencoded: the web Image encodes SVG itself, and encoding it twice draws nothing.
const star = (fill: string, line: string) => ({ uri: "data:image/svg+xml;utf8," +
  `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 24 24" fill="${fill}" stroke="${line}" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.3l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>` });
const ON = star(color.mint, color.mint), OFF = star("#FFFFFF", "#8FA399");

// A meal handed out by the server waits here if Home closes before it is shown.
let waiting: Meal | null = null;
let waitingTaste: Taste | null = null;
let checkedAt = 0;
// Is the sheet up, or about to be? The streak celebration waits for it.
let sheetUp = false;
let questionUp = false; // the same without the thank-you note, which never holds up the next question
export const rateIsOpen = () => sheetUp || !!waiting || !!waitingTaste;
// The check for a question, while it runs: the kitchen reminder waits for its answer.
let asking: Promise<void> | null = null;
export const rateSettled = () => asking ?? Promise.resolve();

// ready: Home is showing and nothing else is (no loading, no tour, no other sheet).
// cooking: a dish was opened in Cook with me and never finished; then only "Did you cook it?" may come.
export function RateMeal({ ready, cooking = false, onAnswer }: { ready: boolean; cooking?: boolean; onAnswer?: (cooked: boolean) => void }) {
  const [meal, setMeal] = useState<Meal | null>(null);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState<{ text: string; meal?: Meal } | null>(null);
  // One question about their taste, only when there is no meal to ask about (Martin, 1 Jan; before, after the stars).
  const [taste, setTaste] = useState<Taste | null>(null);
  const [, setTick] = useState(0);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const readyRef = useRef(ready); readyRef.current = ready;
  const cookingRef = useRef(cooking); cookingRef.current = cooking;

  // Each time Home opens, and when the app comes back to the front on Home.
  const check = useCallback(() => {
    if (!readyRef.current || questionUp || waiting || waitingTaste || asking || askedThisOpen() || Date.now() - checkedAt < 60_000) return;
    checkedAt = Date.now();
    asking = (async () => {
      const { meal } = await call<{ meal: Meal | null }>("rate_ask", { cook: true, cooking: cookingRef.current });
      if (meal) waiting = meal;
      else if (!cookingRef.current && readyRef.current) waitingTaste = (await call<{ question: Taste | null }>("taste_ask", { open: true })).question;
      if (waiting || waitingTaste) { noteAsked(); setTick((t) => t + 1); }
    })().catch(() => {}).finally(() => { asking = null; });
  }, []);
  useFocusEffect(useCallback(() => {
    check();
    if (typeof document === "undefined") return;
    const back = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [ready]));

  // Shown only when nothing else is open: if they already asked for dishes, it waits.
  useEffect(() => {
    if (!ready || meal || taste) return;
    if (waitingTaste) { setTaste(waitingTaste); waitingTaste = null; return; }
    if (!waiting) return;
    setMeal(waiting); setStars(0); setTags([]); setError(""); waiting = null;
  });
  useEffect(() => {
    if (!thanks) return;
    const t = setTimeout(() => setThanks(null), 4500);
    return () => clearTimeout(t);
  }, [thanks]);

  const skip = () => { if (saving) return; track("feature_used", { feature: meal?.cook ? "did_you_cook" : "meal_rating", result: "skipped" }); setMeal(null); };
  const cooked = async (yes: boolean) => {
    if (!meal?.cook || saving) return;
    setSaving(true); setError("");
    try {
      const out = await call<{ meal: string | null; back: boolean }>("cook_answer", { id: meal.cook, cooked: yes });
      track("feature_used", { feature: "did_you_cook", result: yes ? "yes" : "no" });
      onAnswer?.(yes);
      if (yes && out.meal) setMeal({ ...meal, id: out.meal, cook: undefined });
      else { setThanks({ text: yes ? "Great. Pronto wrote it down." : out.back ? "Okay. Those foods are back in your kitchen." : "Okay. The foods stay in your kitchen.", meal }); setMeal(null); }
    } catch (e: any) { setError(e?.message || "That didn't save. Try again."); }
    setSaving(false);
  };
  const pick = (n: number) => { if ((n >= 4) !== (stars >= 4)) setTags([]); setStars(n); };
  const done = async () => {
    if (!meal || !stars || saving) return;
    setSaving(true); setError("");
    try {
      await call("rate", { id: meal.id, stars, tags });
      track("feature_used", { feature: "meal_rating", result: "rated" });
      setThanks({ text: AFTER[stars], meal });
      setMeal(null);
    } catch (e: any) { setError(e?.message || "That didn't save. Try again."); }
    setSaving(false);
  };

  const answer = (v: string | null) => {
    if (!taste) return;
    if (v) call("taste_answer", { key: taste.key, v }).catch(() => {});
    track("feature_used", { feature: "taste_question", result: v ? "answered" : "skipped" });
    if (v) setThanks({ text: "Got it. Your next dishes will follow your taste." });
    setTaste(null);
  };

  useEffect(() => { sheetUp = !!meal || !!taste || !!thanks; questionUp = !!meal || !!taste; return () => { sheetUp = questionUp = false; if (meal || taste) noteAsked(); }; }, [meal, taste, thanks]);

  const px = height < 640 ? 100 : 144;
  return (
    <>
      {thanks && (
        <View accessibilityLiveRegion="polite" style={[s.thanks, { top: insets.top + space(17) }, web({ boxShadow: "0 10px 30px rgba(0,0,0,0.2)" })]}>
          {thanks.meal && <Photo meal={thanks.meal} px={44} />}
          <Text style={s.thanksText}>{thanks.text}</Text>
        </View>
      )}
      <Modal visible={!!meal || !!taste} transparent animationType="slide" onRequestClose={() => (taste ? answer(null) : skip())}>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip" onPress={() => (taste ? answer(null) : skip())} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(8,24,16,0.55)" }]} />
        {taste && !meal && (
          <View accessibilityViewIsModal style={[s.sheet, { paddingTop: space(7), paddingBottom: insets.bottom + space(6) }, web({ boxShadow: "0 -10px 30px rgba(0,0,0,0.18)" })]}>
            <Pressable accessibilityRole="button" onPress={() => answer(null)} style={({ focused }: any) => [s.skip, ringRound(focused)]}><Text style={s.skipText}>Skip</Text></Pressable>
            <Text style={s.when}>One quick question</Text>
            <Text style={[s.title, { fontSize: 24, lineHeight: 28, marginBottom: space(4) }, web({ textWrap: "balance" })]} accessibilityRole="header">{taste.question}</Text>
            {taste.options.map((o) => (
              <Pressable key={o.v} accessibilityRole="button" onPress={() => answer(o.v)} style={({ pressed, focused }: any) => [s.tasteOpt, pressed && { backgroundColor: color.leaf }, ring(focused)]}>
                <Text style={s.tasteText}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {meal && (
          <View accessibilityViewIsModal style={[s.sheet, { paddingTop: px / 2 + space(3), paddingBottom: insets.bottom + space(6) }, web({ boxShadow: "0 -10px 30px rgba(0,0,0,0.18)" })]}>
            <View style={[s.photo, { top: -px / 2, width: px, height: px, borderRadius: px / 2 }, web({ boxShadow: "0 10px 26px rgba(11,74,48,0.22)" })]}>
              <Photo meal={meal} px={px - 12} />
            </View>
            <Pressable accessibilityRole="button" onPress={skip} style={({ focused }: any) => [s.skip, ringRound(focused)]}><Text style={s.skipText}>Skip</Text></Pressable>
            <Text style={s.when}>{meal.when}</Text>
            <Text style={[s.title, web({ textWrap: "balance" })]} accessibilityRole="header">{meal.cook ? `Did you cook the ${meal.dish}?` : `How was your ${meal.dish}?`}</Text>
            {meal.cook ? (
              <>
                <Text style={s.hint}>Then Pronto knows what's left in your kitchen.</Text>
                {!!error && <Text accessibilityLiveRegion="polite" style={[s.error, { marginTop: 0 }]}>{error}</Text>}
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => cooked(true)} style={({ pressed, focused }: any) => [s.done, { marginTop: space(2) }, (pressed || saving) && { opacity: 0.8 }, ring(focused)]}>
                  <Text style={s.doneText}>{saving ? "Saving…" : "Yes, I cooked it"}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => cooked(false)} style={({ pressed, focused }: any) => [s.no, (pressed || saving) && { opacity: 0.8 }, ring(focused)]}>
                  <Text style={s.noText}>No, I didn't</Text>
                </Pressable>
              </>
            ) : (
            <>
            <View style={s.stars} accessibilityRole="radiogroup" accessibilityLabel="Stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: stars === n }} accessibilityLabel={`${n} ${n === 1 ? "star" : "stars"}: ${WORDS[n]}`}
                  onPress={() => pick(n)} style={({ pressed, focused }: any) => [s.star, pressed && { transform: [{ scale: 0.9 }] }, ringRound(focused)]}>
                  <Image source={n <= stars ? ON : OFF} style={{ width: 46, height: 46 }} />
                </Pressable>
              ))}
            </View>
            {!stars ? <Text style={s.hint}>Tap a star. It helps Pronto learn your taste.</Text> : (
              <>
                <Text style={s.word}>{WORDS[stars]}</Text>
                <View style={s.line} />
                <Text style={s.ask}>{stars >= 4 ? "What did you like?" : "What went wrong?"}</Text>
                <View style={s.chips}>
                  {(stars >= 4 ? GOOD : BAD).map(([k, label]) => {
                    const on = tags.includes(k);
                    return (
                      <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setTags(on ? tags.filter((t) => t !== k) : [...tags, k])}
                        style={({ focused }: any) => [s.chip, on && s.chipOn, ringRound(focused)]}>
                        <Text style={[s.chipText, on && { color: "#FFFFFF" }]}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
                <Pressable accessibilityRole="button" disabled={saving} onPress={done} style={({ pressed, focused }: any) => [s.done, (pressed || saving) && { opacity: 0.8 }, ring(focused)]}>
                  <Text style={s.doneText}>{saving ? "Saving…" : "Done"}</Text>
                </Pressable>
              </>
            )}
            </>
            )}
          </View>
        )}
      </Modal>
    </>
  );
}

function Photo({ meal, px }: { meal: Meal; px: number }) {
  // The same picture as on the ideas screen (27 Dec), never a general one that shows another dish.
  const [failed, setFailed] = useState(0);
  const tries = dishImages(meal, "m");
  return <Image source={tries[Math.min(failed, tries.length - 1)]} onError={() => setFailed((n) => n + 1)} resizeMode="cover"
    accessibilityIgnoresInvertColors style={{ width: px, height: px, borderRadius: px / 2 }} />;
}

const DARK = "#0F2A1D";
const s = StyleSheet.create({
  sheet: { position: "absolute", bottom: 0, left: 0, right: 0, marginHorizontal: "auto", width: "100%", maxWidth: 620, backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: space(5), alignItems: "center" },
  photo: { position: "absolute", alignSelf: "center", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  skip: { position: "absolute", top: space(2.5), right: space(3), minWidth: 56, minHeight: 44, alignItems: "center", justifyContent: "center" },
  skipText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.mint },
  when: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.mint },
  title: { fontFamily: font.display, fontSize: 28, lineHeight: 31, color: DARK, textAlign: "center", marginTop: space(1), letterSpacing: -0.5 },
  stars: { flexDirection: "row", marginTop: space(4), gap: space(1) },
  star: { width: 58, height: 58, alignItems: "center", justifyContent: "center" },
  hint: { fontFamily: font.body, fontSize: size.s, color: color.muted, marginTop: space(2.5), marginBottom: space(3), textAlign: "center" },
  word: { fontFamily: font.bodyBold, fontSize: size.m, color: DARK, marginTop: space(2) },
  line: { alignSelf: "stretch", height: 1, backgroundColor: color.edge, marginVertical: space(4) },
  ask: { fontFamily: font.bodyBold, fontSize: size.s, color: DARK },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space(2), marginTop: space(3) },
  chip: { minHeight: 44, paddingHorizontal: 15, borderRadius: radius.btn, borderWidth: 1.5, borderColor: color.edgeStrong, backgroundColor: "#FFFFFF", justifyContent: "center" },
  chipOn: { backgroundColor: DARK, borderColor: DARK },
  chipText: { fontFamily: font.bodyBold, fontSize: size.s, color: DARK },
  error: { fontFamily: font.body, fontSize: size.s, color: color.danger, marginTop: space(3), textAlign: "center" },
  done: { alignSelf: "stretch", minHeight: 54, borderRadius: radius.btn, backgroundColor: color.mint, alignItems: "center", justifyContent: "center", marginTop: space(5) },
  doneText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.onMint },
  no: { alignSelf: "stretch", minHeight: 54, borderRadius: radius.btn, borderWidth: 1.5, borderColor: color.edgeStrong, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginTop: space(2.5) },
  noText: { fontFamily: font.bodyBold, fontSize: size.m, color: DARK },
  tasteOpt: { alignSelf: "stretch", minHeight: 54, borderRadius: 16, borderWidth: 1.5, borderColor: color.edgeStrong, alignItems: "center", justifyContent: "center", marginTop: space(2.5), paddingHorizontal: space(3) },
  tasteText: { fontFamily: font.bodyBold, fontSize: size.s, color: "#0F2A1D" },
  thanks: { position: "absolute", left: space(4), right: space(4), maxWidth: 588, marginHorizontal: "auto", flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#FFFFFF", borderRadius: 18, padding: space(3) },
  thanksText: { flex: 1, fontFamily: font.bodyBold, fontSize: size.s, lineHeight: 20, color: color.text },
});
