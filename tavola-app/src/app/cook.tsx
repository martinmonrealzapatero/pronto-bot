// Cook with me (redesign, 21 Nov): the chosen recipe one step per screen,
// big text for a kitchen, a timer when a step gives minutes, and at the end
// the finished dish with "I cooked it" (Pronto marks the foods as used, the
// same button as under the recipe in the chat) or "Not today".
import { track } from "../lib/track";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cookSession, StepCard, timeLeft, timerDone, useCook, useDishes } from "../lib/dishes";
import { photoFor as foodPhoto } from "../lib/kitchen";
import { stopSound, unlockSound } from "../lib/CookBar";
import { Chain, Numbered, stepParts, stepTimes } from "../lib/step-times";
import { DishPicture } from "../lib/DishPicture";
import { Action, Busy, T, ring } from "../lib/ui";
import { color, font, radius, size, space } from "../lib/theme";

// The step's timers live in the cooking session (dishes.ts), so they keep
// running if you leave this screen, and CookBar rings when one is done.
// A step with several times ("1 minute, then 5, then the last 30 seconds")
// shows them all in order (Martin, 28 Dec). The next one never starts by
// itself: there's usually something to put in the pan first.
const clock = (n: number) => `${Math.floor(n / 60)}:${n % 60 < 10 ? "0" : ""}${n % 60}`;
function Timer({ step, id, chain, place, numbered }: { step: number; id: number; chain: Chain; place: string; numbered: boolean }) {
  const session = useCook();
  const key = `${step}.${id}`;
  const { phases } = chain;
  const at = session?.at[key] ?? 0;
  const over = at >= phases.length;
  const many = phases.length > 1;
  const t = session?.timers.find((x) => x.key === key);
  const now = phases[Math.min(at, phases.length - 1)];
  const next = phases[at + 1];
  const left = t ? timeLeft(t) : over ? 0 : now.seconds;
  const done = !!t && timerDone(t);
  const running = !!t?.endsAt && !done;
  const run = (phase: number, from: number) => {
    unlockSound();
    cookSession.setTimer({ key, step, phase, label: phases[phase].label, total: phases[phase].seconds, left: from, endsAt: Date.now() + from * 1000 });
  };
  const pause = () => cookSession.setTimer({ ...t!, left, endsAt: null });
  const press = () => {
    if (done) { stopSound(); return next ? run(at + 1, next.seconds) : cookSession.setPhase(key, phases.length); }
    return running ? pause() : run(at, left);
  };
  const button = done ? (next ? "Start next" : "Stop") : running ? "Pause" : t ? "Resume" : "Start";
  const sub = over ? "All done here" : done ? (next ? `Next: ${next.label} · ${clock(next.seconds)}` : "Check it's ready")
    : running ? "Running · you can leave this screen" : "Rings when it's done, while Tavola is open";
  return (
    <View style={s.timer}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.timerNote}>{[done ? "TIME'S UP: CHECK IT" : numbered ? `TIMER FOR ${now.part}` : "TIMER", place.toUpperCase()].filter(Boolean).join(" · ")}</Text>
          <Text style={s.timerValue} accessibilityRole="timer">{clock(left)}</Text>
        </View>
        {(!!t || at > 0) && !done && (
          <Pressable accessibilityRole="button" accessibilityLabel={t ? "Reset this timer" : "Back to the first timer"} onPress={() => cookSession.setPhase(key, t ? at : 0)}
            style={({ focused }: any) => [s.timerBtn, { width: 48, backgroundColor: "transparent", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.5)" }, ring(focused)]}>
            <Text style={{ color: "#FFFFFF", fontSize: 18 }}>↺</Text>
          </Pressable>
        )}
        {!over && (
          <Pressable accessibilityRole="button" onPress={press} style={({ focused }: any) => [s.timerBtn, { paddingHorizontal: space(5) }, ring(focused)]}>
            <Text style={s.timerBtnText}>{button}</Text>
          </Pressable>
        )}
      </View>
      {many && (
        <View style={s.phases}>
          {phases.map((p, i) => {
            const past = i < at, cur = i === at;
            return (
              // Tap one to go straight to it, e.g. when the oil is already hot.
              <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: cur }} accessibilityLabel={`${p.label}, ${clock(p.seconds)}${past ? ", done" : ""}`}
                disabled={cur} onPress={() => { if (done) stopSound(); cookSession.setPhase(key, i); }}
                style={({ focused }: any) => [s.phase, cur && { backgroundColor: "rgba(255,255,255,0.14)" }, ring(focused)]}>
                <Text style={[s.phaseN, (past || cur) && { backgroundColor: "#A8E6C1", color: "#0B3B25", borderColor: "#A8E6C1" }]}>{past ? "✓" : p.part}</Text>
                <Text style={[s.phaseText, cur && { fontFamily: font.bodyBold, color: "#FFFFFF" }]}>{p.label}</Text>
                <Text style={[s.phaseText, { flex: 0 }, cur && { fontFamily: font.bodyBold, color: "#FFFFFF" }]}>{clock(p.seconds)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text style={s.timerSub}>{sub}</Text>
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

function Parts({ parts }: { parts: Numbered[] }) {
  const many = parts.reduce((k, p) => k + p.lines.length, 0) > 1;
  return (
    <View style={{ gap: space(5) }}>
      {parts.map((p, i) => {
        const tag = placeTag(p.place, p.heat);
        return (
          <View key={i} style={{ gap: space(3) }}>
            {!!tag && <View style={s.tag}><Text style={s.tagText}>{tag}</Text></View>}
            {p.lines.map((l) => (
              <View key={l.n} style={s.line}>
                {many && <Text style={s.lineN}>{l.n}</Text>}
                <Text style={s.partText}>{l.text}</Text>
              </View>
            ))}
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
  const parts = stepParts(steps[step] ?? "", card?.parts);
  const lines = parts.reduce((k, p) => k + p.lines.length, 0);
  const chains = stepTimes(steps[step] ?? "", card?.title, card?.parts);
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
                <Parts parts={parts} />
              </>
            ) : (
              <Parts parts={parts} />
            )}
            {step === 0 && recipe.ingredients.length > 0 && (
              <View style={s.ingredients}>
                <Text style={s.small}>You'll need</Text>
                {recipe.ingredients.map((i) => <T key={i.name} kind="small">{`${i.name} · ${i.amount}`}</T>)}
              </View>
            )}
            {chains.map((c, i) => <Timer key={`${step}.${i}`} step={step} id={i} chain={c} numbered={lines > 1} place={chains.length > 1 ? PLACE[c.place] ?? "" : ""} />)}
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
  line: { flexDirection: "row", gap: space(3), alignItems: "flex-start" },
  lineN: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#E4F4EA", color: "#0B4A30", textAlign: "center", lineHeight: 26, fontFamily: font.bodyBold, fontSize: size.xs, overflow: "hidden" },
  partText: { flex: 1, fontFamily: font.body, fontSize: 17, lineHeight: 25, color: "#2C3832" },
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
  ingredients: { backgroundColor: "#F1F6F3", borderRadius: radius.m, padding: space(4), gap: 4 },
  small: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text, marginBottom: 2 },
  timer: { backgroundColor: "#0B4A30", borderRadius: radius.l, paddingVertical: space(4), paddingHorizontal: space(5), gap: space(3) },
  phases: { gap: 2, marginHorizontal: -space(2) },
  phase: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 44, borderRadius: 12, paddingHorizontal: space(2), paddingVertical: 6 },
  phaseN: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.5)", color: "#CDE6D8", textAlign: "center", lineHeight: 21, fontFamily: font.bodyBold, fontSize: 12, overflow: "hidden" },
  phaseText: { flex: 1, fontFamily: font.body, fontSize: size.s, lineHeight: 20, color: "#CDE6D8" },
  timerNote: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.6, color: "#CDE6D8" },
  timerSub: { fontFamily: font.body, fontSize: 12, color: "#CDE6D8" },
  timerValue: { fontFamily: font.display, fontSize: 40, color: "#FFFFFF", letterSpacing: 1 },
  timerBtn: { height: 48, minWidth: 48, borderRadius: 24, backgroundColor: "#A8E6C1", alignItems: "center", justifyContent: "center" },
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
