// Cook with me (redesign, 21 Nov): the chosen recipe one step per screen,
// big text for a kitchen, a timer when a step gives minutes, and at the end
// the finished dish with "I cooked it" (Pronto marks the foods as used, the
// same button as under the recipe in the chat) or "Not today".
import { track } from "../lib/track";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cookSession, StepCard, stepMinutes, timeLeft, useCook, useDishes } from "../lib/dishes";
import { photoFor as foodPhoto } from "../lib/kitchen";
import { stopSound, unlockSound } from "../lib/CookBar";
import { DishPicture } from "../lib/DishPicture";
import { Action, Busy, T, ring } from "../lib/ui";
import { color, font, radius, size, space } from "../lib/theme";

// The step's timer lives in the cooking session (dishes.ts), so it keeps
// running if you leave this screen, and CookBar rings when it's done.
function Timer({ step, minutes, note }: { step: number; minutes: number; note: string }) {
  const session = useCook();
  const t = session?.timer?.step === step ? session.timer : null;
  const total = minutes * 60;
  const left = t ? timeLeft(t) : total;
  const running = !!t?.endsAt && left > 0;
  const mm = Math.floor(left / 60), ss = left % 60;
  const start = () => { unlockSound(); cookSession.setTimer({ step, note, total, left, endsAt: Date.now() + left * 1000 }); };
  const pause = () => cookSession.setTimer({ step, note, total, left, endsAt: null });
  return (
    <View style={s.timer}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.timerNote}>{left === 0 ? "TIME'S UP: CHECK IT" : "TIMER"}</Text>
        <Text style={s.timerValue} accessibilityRole="timer">{`${mm}:${ss < 10 ? "0" : ""}${ss}`}</Text>
        <Text style={s.timerSub}>{running ? "Running · you can leave this screen" : "Rings when it's done, while Tavola is open"}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Reset timer" onPress={() => { stopSound(); cookSession.setTimer(null); }}
          style={({ focused }: any) => [s.timerBtn, { backgroundColor: "transparent", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.5)" }, ring(focused)]}>
          <Text style={{ color: "#FFFFFF", fontSize: 18 }}>↺</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => (left === 0 ? (stopSound(), cookSession.setTimer(null)) : running ? pause() : start())}
          style={({ focused }: any) => [s.timerBtn, { paddingHorizontal: space(5), width: undefined }, ring(focused)]}>
          <Text style={s.timerBtnText}>{left === 0 ? "Stop" : running ? "Pause" : "Start"}</Text>
        </Pressable>
      </View>
    </View>
  );
}


// Where a part of a step happens, said plainly (A3 · 2, Martin 21 Dec).
const PLACE: Record<string, string> = {
  pan: "In the pan", pot: "In a pot", oven: "In the oven", tray: "On the tray", bowl: "In a bowl",
  board: "On the board", grill: "On the grill", blender: "In the blender", plate: "On the plate",
};
const HEAT: Record<string, string> = { low: "low heat", medium: "medium heat", high: "high heat" };
function placeTag(place: string, heat: string): string {
  const a = PLACE[place] ?? "";
  const b = place === "oven" ? "" : HEAT[heat] ?? "";
  return [a, b].filter(Boolean).join(" · ");
}

// The foods that go in at this step, as round photos on the sheet's edge.
function Uses({ names }: { names: string[] }) {
  const pics = names.map((n) => ({ n, src: foodPhoto({ name: n, group: "" } as any, "t") })).filter((x) => x.src);
  if (!pics.length) return null;
  return (
    <View style={s.uses} accessibilityLabel={`Goes in now: ${names.join(", ")}`}>
      {pics.slice(0, 3).map((x, i) => (
        <Image key={x.n} source={x.src!} style={[s.use, i > 0 && { marginLeft: -14 }]} resizeMode="cover" accessibilityIgnoresInvertColors />
      ))}
    </View>
  );
}

function Parts({ card }: { card: StepCard }) {
  return (
    <View style={{ gap: space(4) }}>
      {card.parts.map((p, i) => {
        const tag = placeTag(p.place, p.heat);
        return (
          <View key={i} style={{ gap: space(1.5) }}>
            {!!tag && <View style={s.tag}><Text style={s.tagText}>{tag}</Text></View>}
            <Text style={s.partText}>{p.text}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function Cook() {
  const d = useDishes();
  const insets = useSafeAreaInsets();
  const { n } = useLocalSearchParams<{ n: string }>();
  const session = useCook();
  const [done, setDone] = useState<"" | "asking" | "cooked" | "later">("");
  useEffect(() => { if (!d.loaded) d.load().catch(() => {}); }, []);
  const dish = d.dishes?.options.find((o) => String(o.n) === String(n));
  const recipe = dish?.recipe;
  // Opening Cook with me starts (or resumes) today's cooking session.
  useEffect(() => {
    if (dish && recipe && d.dishes) cookSession.start(d.dishes.id, dish.n, dish.title, Math.min(recipe.steps.length, 8));
  }, [dish?.n, !!recipe]);

  if (!dish || !recipe) {
    return (
      <View style={[s.page, { paddingTop: insets.top + space(10), paddingHorizontal: space(5), gap: space(4) }]}>
        {d.busy ? <Busy label={d.busy} on="cream" /> : <T>Choose a dish first, then start cooking.</T>}
        <Action kind="strong" label="Back to Home" onPress={() => router.navigate("/")} />
      </View>
    );
  }

  const steps = recipe.steps.slice(0, 8);
  // Pick up where you left off (Martin, 22 Nov).
  const mine = !!session && session.sid === d.dishes!.id && session.n === dish.n;
  const step = mine ? Math.min(session!.step, steps.length - 1) : 0;
  const setStep = (x: number) => { cookSession.start(d.dishes!.id, dish.n, dish.title, steps.length); cookSession.step(x); };
  const last = steps.length - 1;
  const mins = stepMinutes(steps[step] ?? "");

  if (done) {
    return (
      <ScrollView style={s.page} contentContainerStyle={{ paddingBottom: space(10) }}>
        <DishPicture dish={dish} height={380} others={d.dishes?.options.map((x) => x.title)} />
        <View style={s.finish}>
          <Text style={s.h1} accessibilityRole="header">Enjoy your meal!</Text>
          {done === "asking" && (
            <View style={{ gap: space(3) }}>
              <T>How did it go?</T>
              {d.busy ? <Busy label={d.busy} on="cream" /> : (
                <>
                  <Action kind="strong" label="I cooked it" hint="Pronto marks these foods as used"
                    onPress={() => d.cooked()?.then(() => { track("cook_completed", { outcome: "cooked" }); cookSession.end(); setDone("cooked"); }).catch(() => {})} />
                  <Action label="Not today" hint="Keeps the foods in your kitchen" onPress={() => d.notToday()?.then(() => { track("cook_completed", { outcome: "later" }); cookSession.end(); setDone("later"); }).catch(() => {})} />
                </>
              )}
              {!!d.error && <T style={{ color: color.danger }}>{d.error}</T>}
            </View>
          )}
          {done !== "asking" && (
            <View style={{ gap: space(3) }}>
              <View style={s.ok}><Text style={s.okText}>{done === "cooked"
                ? `Nice work! The ${dish.uses.slice(0, 4).map((u) => u.name.toLowerCase()).join(", ")} ${dish.uses.length === 1 ? "is" : "are"} marked as used in your kitchen. Pronto's note is in the chat.`
                : "No problem: the foods stay in your kitchen and the ideas are back on Home."}</Text></View>
              <Action kind="strong" label="Back to Home" onPress={() => { setDone(""); router.navigate("/"); }} />
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  const card: StepCard | undefined = recipe.cards?.[step];
  const amounts = (names: string[]) => names.map((n) => recipe.ingredients.find((x) => x.name === n)).filter(Boolean) as { name: string; amount: string }[];
  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(6) }}>
        <View style={{ height: 270 }}>
          <DishPicture dish={dish} height={270} others={d.dishes?.options.map((x) => x.title)} />
          <View style={s.shade} pointerEvents="none" />
          <View style={[s.head, { paddingTop: insets.top + space(3) }]}>
            <View style={s.headRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Stop cooking" onPress={() => router.navigate({ pathname: "/dish", params: { n: String(dish.n) } })}
                style={({ focused }: any) => [s.close, ring(focused)]}><Text style={{ fontSize: 18, color: "#FFFFFF" }}>✕</Text></Pressable>
              <Text style={s.headTitle} numberOfLines={1}>{dish.title}</Text>
              <Text style={s.of}>{`${step + 1} of ${steps.length}`}</Text>
            </View>
            <View style={s.bars} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: steps.length, now: step + 1 }}>
              {steps.map((_, i) => <View key={i} style={[s.barSeg, i <= step && { backgroundColor: "#FFFFFF" }]} />)}
            </View>
          </View>
        </View>
        <View style={s.sheet}>
          {card && <Uses names={card.uses} />}
          <View style={[s.body, card && card.uses.length > 0 && { paddingTop: space(12) }]}>
            <Text style={s.stepLabel}>{`STEP ${step + 1}`}</Text>
            {card ? (
              <>
                <Text style={s.stepTitle} accessibilityRole="header">{card.title}</Text>
                {card.uses.length > 0 && <Text style={s.usesText}>{amounts(card.uses).map((x) => `${x.amount} ${x.name.toLowerCase()}`).join(" · ")}</Text>}
                <Parts card={card} />
              </>
            ) : (
              <Text style={s.stepText} accessibilityRole="header">{steps[step]}</Text>
            )}
            {step === 0 && recipe.ingredients.length > 0 && (
              <View style={s.ingredients}>
                <Text style={s.small}>You'll need</Text>
                {recipe.ingredients.map((i) => <T key={i.name} kind="small">{`${i.name} · ${i.amount}`}</T>)}
              </View>
            )}
            {mins !== null && <Timer step={step} minutes={mins} note={steps[step]} />}
            {step === last && !!recipe.doneness && (
              <View style={s.tip}><Text style={s.tipText}>{`✓ ${recipe.doneness}`}</Text></View>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={s.nav}>
        <Pressable accessibilityRole="button" disabled={step === 0} onPress={() => setStep(step - 1)}
          style={({ focused }: any) => [s.prev, step === 0 && { opacity: 0.4 }, ring(focused)]}><Text style={s.prevText}>Back</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => (step === last ? setDone("asking") : setStep(step + 1))}
          style={({ pressed, focused }: any) => [s.next, pressed && { opacity: 0.85 }, ring(focused)]}>
          <Text style={s.nextText}>{step === last ? "Finish" : "Next step  →"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#FFFFFF" },
  shade: { position: "absolute", left: 0, right: 0, top: 0, height: 150, backgroundColor: "rgba(5,28,17,0.35)" },
  sheet: { marginTop: -26, backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  uses: { position: "absolute", left: space(5), top: -42, flexDirection: "row", zIndex: 2 },
  use: { width: 84, height: 84, borderRadius: 42, borderWidth: 4, borderColor: "#FFFFFF", backgroundColor: "#F1F6F3" },
  usesText: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, marginTop: -space(2) },
  stepTitle: { fontFamily: font.display, fontSize: 28, lineHeight: 33, color: color.text, letterSpacing: -0.3, marginTop: -space(2) },
  tag: { alignSelf: "flex-start", backgroundColor: "#E4F4EA", borderRadius: 13, paddingHorizontal: space(2.5), paddingVertical: 4 },
  tagText: { fontFamily: font.bodyBold, fontSize: 12, color: "#0B4A30", letterSpacing: 0.3 },
  partText: { fontFamily: font.body, fontSize: 17, lineHeight: 25, color: "#2C3832" },
  head: { position: "absolute", left: 0, right: 0, top: 0, paddingHorizontal: space(4), gap: space(3), width: "100%", maxWidth: 620, alignSelf: "center" },
  headRow: { flexDirection: "row", alignItems: "center", gap: space(2) },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
  headTitle: { flex: 1, textAlign: "center", fontFamily: font.bodyBold, fontSize: size.s, color: "#FFFFFF" },
  headSub: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  of: { minWidth: 44, textAlign: "right", fontFamily: font.bodyBold, fontSize: size.s, color: "#FFFFFF" },
  bars: { flexDirection: "row", gap: 6 },
  barSeg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.4)" },
  body: { padding: space(5), gap: space(4), width: "100%", maxWidth: 620, alignSelf: "center" },
  stepLabel: { fontFamily: font.bodyBold, fontSize: size.xs, letterSpacing: 1, color: color.mint },
  stepText: { fontFamily: font.display, fontSize: 24, lineHeight: 32, color: color.text, letterSpacing: -0.3 },
  ingredients: { backgroundColor: "#F1F6F3", borderRadius: radius.m, padding: space(4), gap: 4 },
  small: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text, marginBottom: 2 },
  timer: { backgroundColor: "#0B4A30", borderRadius: radius.l, paddingVertical: space(4), paddingHorizontal: space(5), flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  timerNote: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.6, color: "#CDE6D8" },
  timerSub: { fontFamily: font.body, fontSize: 12, color: "#CDE6D8" },
  timerValue: { fontFamily: font.display, fontSize: 40, color: "#FFFFFF", letterSpacing: 1 },
  timerBtn: { height: 48, width: 48, borderRadius: 24, backgroundColor: "#A8E6C1", alignItems: "center", justifyContent: "center" },
  timerBtnText: { fontFamily: font.bodyBold, fontSize: size.m, color: "#0B3B25" },
  tip: { backgroundColor: "#FFF2DA", borderRadius: radius.m, padding: space(4) },
  tipText: { fontFamily: font.body, fontSize: size.s, lineHeight: 22, color: "#6B4100" },
  nav: { flexDirection: "row", gap: space(3), padding: space(4), borderTopWidth: 1, borderTopColor: color.edge, width: "100%", maxWidth: 620, alignSelf: "center" },
  prev: { flex: 1, minHeight: 56, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.edgeStrong, alignItems: "center", justifyContent: "center" },
  prevText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  next: { flex: 2, minHeight: 56, borderRadius: radius.pill, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" },
  nextText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.onMint },
  finish: { marginTop: -22, backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space(5), gap: space(4), width: "100%", maxWidth: 620, alignSelf: "center" },
  h1: { fontFamily: font.display, fontSize: size.xl, color: color.text },
  ok: { backgroundColor: color.leaf, borderRadius: radius.m, padding: space(4) },
  okText: { fontFamily: font.body, fontSize: size.m, lineHeight: 24, color: "#0B4A30" },
});
