// The cooking timer outside Cook with me (Martin, 22 Nov): a small bar above
// the tabs while a timer runs (tap it to go back to the step), and an alarm
// when the time is up, wherever you are in the app: a ring, a buzz on phones
// that can, and a notification if notifications are on.
// Limit, said plainly in the app: a web app can't ring once the phone is
// locked or the app is closed; the notification part needs push (see the
// to-do doc).
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { cookSession, timeLeft, timerDone, useCook } from "./dishes";
import { ring } from "./ui";
import { color, font, radius, size, space } from "./theme";

let audio: AudioContext | null = null;
// Browsers only allow sound after a tap: call this from the Start button.
export function unlockSound() {
  try {
    const AC = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext;
    if (!AC) return;
    audio = audio ?? new AC();
    audio!.resume?.();
  } catch { /* no sound on this device */ }
}
let stopAt = 0;
function beepFor(seconds: number) {
  if (!audio) return;
  stopAt = audio.currentTime + seconds;
  for (let t = 0; t < seconds; t += 1) {
    for (const k of [0, 0.25]) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "sine"; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audio.currentTime + t + k);
      g.gain.exponentialRampToValueAtTime(0.4, audio.currentTime + t + k + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + k + 0.18);
      o.connect(g); g.connect(audio.destination);
      o.start(audio.currentTime + t + k); o.stop(audio.currentTime + t + k + 0.2);
    }
  }
}
export function stopSound() {
  try { audio?.suspend(); setTimeout(() => audio?.resume(), 50); } catch { /* fine */ }
  stopAt = 0;
}

export function CookBar() {
  const s = useCook();
  const path = usePathname();
  // One that's up comes first, then the next to ring. Its own step shows it already.
  const here = path.startsWith("/cook") ? s?.step : -1;
  const shown = (s?.timers ?? []).filter((x) => x.endsAt && x.step !== here).sort((a, b) => timeLeft(a) - timeLeft(b));
  const t = shown[0];
  const done = !!t && timerDone(t);
  const due = (s?.timers ?? []).filter((x) => timerDone(x) && !x.rang).map((x) => x.key).join(" ");
  const fired = useRef("");

  useEffect(() => {
    if (!due || fired.current === due) { if (!due) fired.current = ""; return; }
    fired.current = due;
    const up = s!.timers.filter((x) => due.split(" ").includes(x.key));
    up.forEach((x) => cookSession.rang(x.key));
    beepFor(10);
    try { (globalThis.navigator as any)?.vibrate?.([500, 200, 500, 200, 500]); } catch { /* fine */ }
    try {
      if ((globalThis as any).Notification?.permission === "granted") {
        navigator.serviceWorker?.ready.then((r) => r.showNotification(`Time's up: ${up[0].label}`, { body: `${s!.title}: step ${up[0].step + 1}. Check it now.`, tag: "tavola-timer" }));
      }
    } catch { /* fine */ }
  }, [due]);

  if (!s || !t) return null;
  const left = timeLeft(t);
  const mm = Math.floor(left / 60), ss = left % 60;
  return (
    <View style={st.wrap}>
      <Pressable accessibilityRole="button" accessibilityLabel={done ? "Time's up. Back to cooking" : `Timer ${mm} minutes ${ss} seconds. Back to cooking`}
        onPress={() => { if (done) stopSound(); cookSession.step(t.step); router.navigate({ pathname: "/cook", params: { n: String(s.n) } }); }}
        style={({ focused }: any) => [st.bar, done && { backgroundColor: "#B9500B" }, ring(focused)]}>
        <Text style={st.time}>{done ? "Time's up" : `${mm}:${ss < 10 ? "0" : ""}${ss}`}</Text>
        <Text style={st.what} numberOfLines={1}>{`${t.label}${shown.length > 1 ? `  (+${shown.length - 1} more)` : ""}`}</Text>
        <Text style={st.go}>{done ? "Check it ›" : "Back ›"}</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: space(4), paddingTop: space(2), backgroundColor: color.night },
  bar: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 52, borderRadius: radius.pill, backgroundColor: "#0B4A30", paddingHorizontal: space(5), width: "100%", maxWidth: 520, alignSelf: "center" },
  time: { fontFamily: font.display, fontSize: size.l, color: "#FFFFFF" },
  what: { flex: 1, fontFamily: font.body, fontSize: size.xs, color: "#CDEBD8" },
  go: { fontFamily: font.bodyBold, fontSize: size.s, color: "#FFFFFF" },
});
