// The streak, in the spirit of Duolingo's (Martin, 18 November): a big flame
// and number, this week as a row of days where days in a row join into one
// bar, and a short celebration the first time each day the streak grows.
// Our own flame (Fluent emoji, MIT) and colours; no one else's artwork.
import { useEffect, useRef, useState } from "react";
import { Animated, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { DayState, Week } from "./api";
import { ICONS } from "./icons";
import { Action, T, ring } from "./ui";
import { color, font, radius, size, space } from "./theme";

const FLAME = "#F28C38";
const ICE = "#9ED8F5";
const LETTERS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function Flame({ size: px, dim }: { size: number; dim?: boolean }) {
  return <Image source={ICONS["🔥"]} style={{ width: px, height: px, opacity: dim ? 0.35 : 1 }} accessibilityIgnoresInvertColors importantForAccessibility="no" />;
}

// Mon to Sun. A run of done days is one rounded bar with a tick per day.
export function WeekRow({ days }: { days: { day: string; state: DayState }[] }) {
  return (
    <View style={s.week} accessibilityLabel={days.map((d, i) => `${LETTERS[i]} ${d.state === "done" ? "done" : d.state === "frozen" ? "covered by a streak freeze" : d.state === "away" ? "away" : d.state === "today" ? "today, not yet" : d.state === "later" ? "later" : "missed"}`).join(", ")}>
      {days.map((d, i) => {
        const on = d.state === "done";
        const prev = i > 0 && days[i - 1].state === "done", next = i < 6 && days[i + 1].state === "done";
        return (
          <View key={d.day} style={s.col}>
            <Text style={[s.letter, d.state === "today" || (on && d.day === days.find((x) => x.state === "today")?.day) ? { color: color.flameText } : null]}>{LETTERS[i]}</Text>
            <View style={s.cell}>
              {on && <View style={[s.bar, { left: prev ? 0 : 6, right: next ? 0 : 6, borderTopLeftRadius: prev ? 0 : 18, borderBottomLeftRadius: prev ? 0 : 18, borderTopRightRadius: next ? 0 : 18, borderBottomRightRadius: next ? 0 : 18 }]} />}
              {!on && d.state !== "frozen" && <View style={[s.dot, d.state === "today" && { borderWidth: 2, borderColor: FLAME }, d.state === "away" && { opacity: 0.4 }]} />}
              {d.state === "frozen" && <View style={[s.dot, { backgroundColor: ICE, alignItems: "center", justifyContent: "center" }]}><Text style={{ fontSize: 15 }}>🧊</Text></View>}
              {on && <Text style={s.tick}>✓</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// The streak card, as in the mockup (Martin, 22 Nov): flame and number,
// freezes on the right, this week as separate dots, one line of encouragement
// and, if today isn't done yet, a button to do it.
export function StreakCard({ week, onUpdate }: { week: NonNullable<Week>; onUpdate?: () => void }) {
  const n = week.streak ?? 0;
  const days = week.week_days ?? [];
  const freezes = week.freezes ?? 0;
  return (
    <View style={s.card} accessibilityRole="summary" accessibilityLabel={`${n} day streak, ${freezes} of 2 streak freezes. A day counts when you change your kitchen.`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <Flame size={72} dim={n < 1} />
        <View>
          <Text style={s.number}>{n}</Text>
          <Text style={s.label}>day streak</Text>
        </View>
        <View style={{ marginLeft: "auto", alignItems: "flex-end" }}>
          <Text style={s.small}>STREAK FREEZES</Text>
          <Text style={s.freezeCount}>{`${freezes} of 2`}</Text>
        </View>
      </View>
      {days.length === 7 && (
        <View style={s.dots} accessibilityLabel={days.map((d, i) => `${LETTERS[i]} ${d.state === "done" ? "done" : d.state === "frozen" ? "covered by a streak freeze" : d.state === "away" ? "away" : d.state === "today" ? "today, not yet" : d.state === "later" ? "later" : "missed"}`).join(", ")}>
          {days.map((d, i) => (
            <View key={d.day} style={s.col}>
              <Text style={[s.letter, d.state === "today" && { color: color.flameText }]}>{LETTERS[i]}</Text>
              <View style={[s.dot2,
                d.state === "done" && { backgroundColor: FLAME },
                d.state === "frozen" && { backgroundColor: ICE },
                d.state === "today" && { backgroundColor: "#FFFFFF", borderWidth: 2.5, borderStyle: "dashed", borderColor: FLAME },
                d.state === "away" && { opacity: 0.4 }]}>
                {(d.state === "done" || d.state === "frozen") && <Text style={s.tick}>✓</Text>}
              </View>
            </View>
          ))}
        </View>
      )}
      <T kind="small" style={{ marginTop: space(3), color: "#6B4100" }}>
        {!week.streak_today && n >= 1 ? "Not done today yet: one change to your kitchen keeps it alive."
          : n >= 2 ? `You kept your kitchen up to date ${n} days in a row.` : n === 1 ? "Good start. Update your kitchen again tomorrow to keep it going."
          : "Add a receipt, answer a question or mark a food today to start your streak."}
      </T>
      <T kind="small" style={{ color: "#6B4100" }}>{freezes > 0 ? "A missed day uses a streak freeze, so it won't break your streak. " : ""}You earn a streak freeze for every 7 days in a row.</T>
      {!week.streak_today && onUpdate && (
        <Pressable accessibilityRole="button" onPress={onUpdate} style={({ pressed, focused }: any) => [s.update, pressed && { opacity: 0.85 }, ring(focused)]}>
          <Text style={s.updateText}>Update my kitchen</Text>
        </Pressable>
      )}
    </View>
  );
}

// Once a day, when the streak has just grown: a short celebration.
export function StreakCelebration({ week }: { week: Week }) {
  const [show, setShow] = useState(false);
  const pop = useRef(new Animated.Value(0.6)).current;
  const n = week?.streak ?? 0;
  useEffect(() => {
    if (!week?.streak_today || n < 1) return;
    const key = `pronto-streak-${new Date().toISOString().slice(0, 10)}`;
    try {
      if (globalThis.localStorage?.getItem(key)) return;
      globalThis.localStorage?.setItem(key, "1");
    } catch { return; }
    setShow(true);
    Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  }, [week?.streak_today, n]);
  if (!show || !week) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => setShow(false)}>
      <View style={s.scrim}>
        <View style={s.party}>
          <Animated.View style={{ transform: [{ scale: pop }] }}><Flame size={110} /></Animated.View>
          <Text style={[s.number, { fontSize: 64 }]}>{n}</Text>
          <Text style={s.label}>day streak</Text>
          {(week.week_days?.length ?? 0) === 7 && <WeekRow days={week.week_days!} />}
          <T style={{ textAlign: "center", marginTop: space(3) }}>{n === 1 ? "Your streak has started. See you tomorrow!" : `${n} days in a row keeping your fridge up to date.`}</T>
          <View style={{ alignSelf: "stretch", marginTop: space(5) }}>
            <Action kind="strong" label="Keep going" onPress={() => setShow(false)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  small: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.6, color: "#6B4100" },
  freezeCount: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  dots: { flexDirection: "row", justifyContent: "space-between", marginTop: space(4) },
  dot2: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#FBE3CC", alignItems: "center", justifyContent: "center" },
  update: { marginTop: space(3), minHeight: 46, borderRadius: 23, backgroundColor: "#B9500B", alignItems: "center", justifyContent: "center" },
  updateText: { fontFamily: font.bodyBold, fontSize: size.s, color: "#FFFFFF" },
  card: { backgroundColor: color.flameTint, borderRadius: radius.xl, padding: space(5) },
  number: { fontFamily: font.display, fontSize: 60, lineHeight: 62, color: color.flameText, letterSpacing: -2 },
  label: { fontFamily: font.bodyBold, fontSize: size.l, color: color.text, marginTop: -2 },
  week: { flexDirection: "row", alignSelf: "stretch", marginTop: space(4) },
  col: { flex: 1, alignItems: "center" },
  letter: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, marginBottom: space(1) },
  cell: { height: 36, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", top: 0, bottom: 0, backgroundColor: FLAME },
  dot: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#FBE3CC" },
  tick: { color: "#FFFFFF", fontFamily: font.bodyBold, fontSize: 18 },
  freezes: { flexDirection: "row", alignItems: "center", gap: space(2), marginTop: space(4) },
  freeze: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  scrim: { flex: 1, backgroundColor: "rgba(18,32,26,0.45)", alignItems: "center", justifyContent: "center", padding: space(5) },
  party: { width: "100%", maxWidth: 420, backgroundColor: color.deep, borderRadius: radius.l, borderWidth: 1, borderColor: color.edgeStrong, padding: space(6), alignItems: "center" },
});
