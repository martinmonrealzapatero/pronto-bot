// The streak, in the spirit of Duolingo's (Martin, 18 November): a big flame
// and number, this week as a row of days where days in a row join into one
// bar, and a short celebration the first time each day the streak grows.
// Our own flame (Fluent emoji, MIT) and colours; no one else's artwork.
import { useEffect, useRef, useState } from "react";
import { Animated, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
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

const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const letter = (iso: string) => NAMES[new Date(`${iso}T12:00:00Z`).getUTCDay()].slice(0, 2);
const name = (iso: string) => NAMES[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const and = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "";
const said = (st: DayState) => st === "done" ? "updated" : st === "frozen" ? "covered by a streak freeze" : st === "away" ? "away" : st === "today" ? "today, not yet" : st === "later" ? "later" : "missed";

// The streak card (Martin, 23 Nov: it must be honest, Duolingo style). The
// last 7 days with today last, so a missed or frozen weekend shows on Monday;
// what happened on the days that didn't count, said plainly; freezes left
// as ice cubes; and, when it's at risk, what happens tonight.
export function StreakCard({ week, onUpdate }: { week: NonNullable<Week>; onUpdate?: () => void }) {
  const n = week.streak ?? 0;
  const days = week.last_days ?? week.week_days ?? [];
  const freezes = week.freezes ?? 0;
  const frozen = days.filter((d) => d.state === "frozen").map((d) => name(d.day));
  const away = days.filter((d) => d.state === "away").map((d) => name(d.day));
  const lines: string[] = [];
  if (week.risk === "reset") lines.push(`Update your kitchen today, or your streak goes back to 0: you have no streak freezes left.`);
  else if (week.risk === "freeze") lines.push("No update yesterday, so a streak freeze covered it. Update today so you don't use another one.");
  else if (!week.streak_today && n >= 1) lines.push("Not done today yet: one change to your kitchen keeps it going.");
  else if (n >= 2) lines.push(`${n} days of kitchen updates in this streak.`);
  else if (n === 1) lines.push("Good start. Update your kitchen again tomorrow to keep it going.");
  else lines.push("Add a receipt, mark a food or tell Pronto what you cooked to start your streak.");
  if (n >= 1 && frozen.length) lines.push(`${and(frozen)}: no update, so ${frozen.length === 1 ? "a streak freeze was" : "streak freezes were"} used. ${frozen.length === 1 ? "It doesn't" : "They don't"} add to your streak.`);
  if (n >= 1 && away.length) lines.push(`${and(away)}: you were away, so ${away.length === 1 ? "it doesn't" : "they don't"} count.`);
  return (
    <View style={s.card} accessibilityRole="summary" accessibilityLabel={`${n} day streak, ${freezes} streak ${freezes === 1 ? "freeze" : "freezes"} left. ${lines.join(" ")}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <Flame size={72} dim={n < 1} />
        <View>
          <Text style={s.number}>{n}</Text>
          <Text style={s.label}>day streak</Text>
        </View>
        <View style={{ marginLeft: "auto", alignItems: "flex-end" }}>
          <Text style={s.small}>STREAK FREEZES</Text>
          <View style={{ flexDirection: "row", gap: 4, marginTop: 4 }} importantForAccessibility="no">
            {[0, 1].map((k) => (
              <View key={k} style={[s.cube, k < freezes ? { backgroundColor: ICE } : { backgroundColor: "#F3E3D3" }]}>
                <Text style={{ fontSize: 15, opacity: k < freezes ? 1 : 0.3 }}>🧊</Text>
              </View>
            ))}
          </View>
          <Text style={s.freezeLeft}>{freezes === 0 ? "none left" : `${freezes} left`}</Text>
        </View>
      </View>
      {days.length === 7 && (
        <View style={s.dots} importantForAccessibility="no">
          {days.map((d) => (
            <View key={d.day} style={s.col}>
              <Text style={[s.letter, d.state === "today" && { color: color.flameText }]}>{letter(d.day)}</Text>
              <View style={[s.dot2,
                d.state === "done" && { backgroundColor: FLAME },
                d.state === "frozen" && { backgroundColor: ICE },
                d.state === "away" && { backgroundColor: "#EDEDED" },
                d.state === "today" && { backgroundColor: "#FFFFFF", borderWidth: 2.5, borderStyle: "dashed", borderColor: FLAME }]}>
                {d.state === "done" && <Text style={s.tick}>✓</Text>}
                {d.state === "frozen" && <Text style={{ fontSize: 15 }}>🧊</Text>}
                {d.state === "away" && <Text style={{ fontSize: 13, color: color.muted }}>✈︎</Text>}
                {d.state === "missed" && <Text style={{ fontSize: 14, color: "#C9A98C" }}>✕</Text>}
              </View>
            </View>
          ))}
        </View>
      )}
      <View accessibilityLabel={days.map((d) => `${name(d.day)} ${said(d.state)}`).join(", ")} style={{ marginTop: space(3), gap: space(1) }}>
        {lines.map((l, k) => (
          <T key={k} kind="small" style={{ color: k === 0 && week.risk ? color.today : "#6B4100", fontFamily: k === 0 && week.risk ? font.bodyBold : undefined }}>{l}</T>
        ))}
      </View>
      <T kind="small" style={{ color: "#6B4100", marginTop: space(2) }}>A missed day uses a streak freeze: your streak stays, but the day doesn't add to it. With no freezes left, it starts again from 0. You earn a freeze for every 7 days in a row (2 at most).</T>
      {!week.streak_today && onUpdate && (
        <Pressable accessibilityRole="button" onPress={onUpdate} style={({ pressed, focused }: any) => [s.update, pressed && { opacity: 0.85 }, ring(focused)]}>
          <Text style={s.updateText}>Update my kitchen</Text>
        </Pressable>
      )}
    </View>
  );
}

// On Home, only when the streak is at risk tonight (Martin, 23 Nov).
export function StreakRisk({ week, onUpdate }: { week: Week; onUpdate: () => void }) {
  if (!week?.risk || week.streak_today) return null;
  const n = week.streak ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens your kitchen" onPress={onUpdate}
      style={({ pressed, focused }: any) => [s.risk, pressed && { opacity: 0.85 }, ring(focused)]}>
      <Flame size={34} />
      <View style={{ flex: 1 }}>
        <Text style={s.riskTitle}>{week.risk === "reset" ? `Your ${n}-day streak ends tonight` : `Keep your ${n}-day streak`}</Text>
        <Text style={s.riskSub}>{week.risk === "reset" ? "No freezes left. One change to your kitchen keeps it." : `A freeze covered yesterday. ${week.freezes === 1 ? "1 left" : `${week.freezes} left`}: update today to keep ${week.freezes === 1 ? "it" : "them"}.`}</Text>
      </View>
      <Text style={[s.riskTitle, { fontSize: 20 }]} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

// The red bar above the tabs (Martin, 21 Dec, canvas ProfileFinalRed4). Since 26 Dec on Home
// only, and about the fridge first, the streak second: it opens the quick check, so the list
// gets better too. Shown only on a day not done yet with a streak to keep, only from 18:00 (in the
// morning "ends tonight" is pressure, not help). Not in Cook with me or the
// receipt review (their own buttons sit there), not over the receipt note or the
// cooking timer. × hides it for the rest of the day; a tap opens the Kitchen.
export function streakBarShows(week: Week, weekOn: boolean, path: string, hour: number, hidden: boolean): boolean {
  if (!week || !weekOn || hidden) return false;
  if ((week.streak ?? 0) < 1 || week.streak_today) return false;
  if (hour < 18) return false;
  return path === "/";
}
const barKey = () => `pronto-streakbar-${new Date().toLocaleDateString("en-CA")}`;
export function StreakBar({ week, weekOn, path, blocked }: { week: Week; weekOn: boolean; path: string; blocked: boolean }) {
  const [now, setNow] = useState(() => new Date());
  const [hidden, setHidden] = useState(() => { try { return !!globalThis.localStorage?.getItem(barKey()); } catch { return false; } });
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  if (blocked || !streakBarShows(week, weekOn, path, now.getHours(), hidden)) return null;
  const n = week!.streak ?? 0;
  const title = "Update your fridge for today", why = `${week!.risk === "reset" ? "Saves" : "Keeps"} your ${n}-day streak`;
  const hide = () => { try { globalThis.localStorage?.setItem(barKey(), "1"); } catch { /* fine */ } setHidden(true); };
  return (
    <View style={s.barWrap}>
      <View style={s.redBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${why}. Opens your kitchen`} onPress={() => router.navigate({ pathname: "/fridge", params: { check: String(Date.now()) } })}
          style={({ focused }: any) => [{ flex: 1, minHeight: 48, justifyContent: "center" }, ring(focused)]}>
          <Text style={s.barText}>{title}</Text>
          <Text style={[s.barText, { fontFamily: font.body, fontSize: 13 }]}>{why}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Hide for today" onPress={hide} hitSlop={6}
          style={({ focused }: any) => [s.barX, ring(focused)]}>
          <Text style={{ color: "#FFFFFF", fontSize: 18, fontFamily: font.bodyBold }} importantForAccessibility="no">×</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Once a day, when the streak has just grown: a short celebration, on Home only (Martin, 26 Dec:
// elsewhere it covered what they were doing). The rating sheet goes first.
// It waits while Pronto's "Got it … Undo" is new (Martin, 26 Dec: it covered the Undo).
let undoUntil = 0;
export const streakWaits = () => { undoUntil = Date.now() + 8000; };
export function StreakCelebration({ week, home, busy }: { week: Week; home: boolean; busy: () => boolean }) {
  const [show, setShow] = useState(false);
  const [waited, setWaited] = useState(0);
  const pop = useRef(new Animated.Value(0.6)).current;
  const n = week?.streak ?? 0;
  useEffect(() => {
    if (!week?.streak_today || n < 1 || !home || show) return;
    // A moment on Home first, so the rating sheet can come up before it.
    const ms = Math.max(undoUntil - Date.now(), busy() ? 1500 : waited ? 0 : 1500);
    if (ms > 0) { const t = setTimeout(() => setWaited((k) => k + 1), ms); return () => clearTimeout(t); }
    const key = `pronto-streak-${new Date().toISOString().slice(0, 10)}`;
    try {
      if (globalThis.localStorage?.getItem(key)) return;
      globalThis.localStorage?.setItem(key, "1");
    } catch { return; }
    setShow(true);
    Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  }, [week?.streak_today, n, waited, home]);
  if (!show || !week) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => setShow(false)}>
      <View style={s.scrim}>
        <View style={s.party}>
          <Animated.View style={{ transform: [{ scale: pop }] }}><Flame size={110} /></Animated.View>
          <Text style={[s.riskTitle, { fontSize: 24, lineHeight: 29, textAlign: "center" }]} accessibilityRole="header">Fridge updated for today</Text>
          <Text style={s.label}>{`${n}-day streak`}</Text>
          {(week.week_days?.length ?? 0) === 7 && <WeekRow days={week.week_days!} />}
          <T style={{ textAlign: "center", marginTop: space(3) }}>The better Pronto knows your fridge, the better your dinners.</T>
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
  freezeLeft: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.text, marginTop: 4 },
  cube: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  risk: { flexDirection: "row", alignItems: "center", gap: space(3), padding: space(4), borderRadius: radius.l, backgroundColor: "#FFE9DA", borderWidth: 1, borderColor: "#F6B98F" },
  barWrap: { paddingHorizontal: space(4), paddingTop: space(2), backgroundColor: color.night },
  redBar: { flexDirection: "row", alignItems: "center", minHeight: 52, borderRadius: radius.btn, backgroundColor: "#C62F22", paddingLeft: space(5), paddingRight: space(1), width: "100%", maxWidth: 520, alignSelf: "center" },
  barText: { fontFamily: font.bodyBold, fontSize: 15, color: "#FFFFFF" },
  barX: { width: 44, height: 44, borderRadius: radius.btn, alignItems: "center", justifyContent: "center" },
  riskTitle: { fontFamily: font.bodyBold, fontSize: size.s, color: color.flameText },
  riskSub: { fontFamily: font.body, fontSize: size.xs, color: "#6B4100", marginTop: 2 },
  dots: { flexDirection: "row", justifyContent: "space-between", marginTop: space(4) },
  dot2: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#FBE3CC", alignItems: "center", justifyContent: "center" },
  update: { marginTop: space(3), minHeight: 46, borderRadius: radius.btn, backgroundColor: "#B9500B", alignItems: "center", justifyContent: "center" },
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
