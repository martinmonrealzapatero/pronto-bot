// Report a problem (Martin, 18 November: its own tab during the pilot). What
// happened, what you expected, and an optional screenshot. It goes to Martin
// on Telegram so he can fix it, and is kept 30 days (without the screenshot)
// for the nightly fix run.
import { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { call } from "../lib/api";
import { pickPhoto, Picked } from "../lib/receipt";
import { Action, Busy, Card, T, styles } from "../lib/ui";
import { color, font, radius, size, space } from "../lib/theme";

// The screen they were on before opening this tab (set by the tab bar).
export let reportFrom = "";
export function setReportFrom(path: string) { reportFrom = path; }

export default function Report() {
  const [what, setWhat] = useState("");
  const [expected, setExpected] = useState("");
  const [shot, setShot] = useState<Picked>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const send = async () => {
    setState("sending");
    try {
      await call("report", { what, expected, screen: reportFrom || "unknown", ...(shot ? { media_type: shot.type, base64: shot.base64 } : {}) });
      setState("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "It didn't send. Try again.");
      setState("error");
    }
  };

  if (state === "sent") {
    return (
      <ScrollView contentContainerStyle={[styles.column, { paddingTop: space(14) }]}>
        <T kind="hero">Thank you!</T>
        <T style={{ marginTop: space(3) }}>We have your report. We work on reports overnight, and if it's fixed, Pronto will tell you the next morning.</T>
        <View style={{ marginTop: space(6), gap: space(3) }}>
          <Action kind="strong" label="Back to Pronto" onPress={() => { setWhat(""); setExpected(""); setShot(null); setState("idle"); router.navigate("/pronto"); }} />
          <Action kind="quiet" label="Report something else" onPress={() => { setWhat(""); setExpected(""); setShot(null); setState("idle"); }} />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.column, { paddingTop: space(14), paddingBottom: space(28) }]} keyboardShouldPersistTaps="handled">
      <T kind="hero">Report a problem</T>
      <View style={{ alignSelf: "flex-start", marginTop: space(2), backgroundColor: color.leaf, borderRadius: 999, paddingVertical: 6, paddingHorizontal: space(3) }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: size.xs, color: "#0B4A30" }}>Only during the pilot</Text>
      </View>
      <T kind="small" style={{ marginTop: space(2) }}>This tab is here while we test Tavola together, so we can fix things fast. Something wrong, confusing or broken? Tell us here. Martin gets it, and we keep what you write for 30 days so we can fix it. Please don't include private details, in the text or the screenshot.</T>

      <Card style={{ marginTop: space(5), gap: space(2) }}>
        <T kind="heading">What went wrong?</T>
        <TextInput value={what} onChangeText={setWhat} multiline placeholder="For example: I said I opened the rocket and it disappeared from my fridge"
          placeholderTextColor={color.muted} accessibilityLabel="What went wrong" style={s.box} maxLength={1000} />
        <T kind="heading" style={{ marginTop: space(3) }}>What did you expect? <T kind="small">(optional)</T></T>
        <TextInput value={expected} onChangeText={setExpected} multiline placeholder="For example: the rocket should stay, marked as opened"
          placeholderTextColor={color.muted} accessibilityLabel="What did you expect" style={[s.box, { minHeight: 70 }]} maxLength={600} />
        <T kind="heading" style={{ marginTop: space(3) }}>Screenshot <T kind="small">(optional, helps a lot)</T></T>
        {shot ? (
          <View style={{ gap: space(2) }}>
            <Image source={{ uri: `data:${shot.type};base64,${shot.base64}` }} style={s.preview} accessibilityLabel="Your screenshot" resizeMode="contain" />
            <Action kind="quiet" label="Remove screenshot" onPress={() => setShot(null)} />
          </View>
        ) : (
          <Action kind="plain" label="📷 Add a screenshot" hint="Choose a picture from your phone"
            onPress={() => pickPhoto(false).then((p) => p && setShot(p)).catch(() => {})} />
        )}
      </Card>

      {state === "error" && <T style={{ color: color.danger, marginTop: space(3) }}>{error}</T>}
      {state === "sending" ? <Busy label="Sending to Martin…" /> : (
        <View style={{ marginTop: space(5) }}>
          <Action kind="strong" label="Send to Martin" disabled={what.trim().length < 3} onPress={send} />
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  box: {
    minHeight: 110, borderRadius: radius.m, borderWidth: 1, borderColor: color.edgeStrong, backgroundColor: color.glass,
    padding: space(3), color: color.text, fontFamily: font.body, fontSize: size.m, textAlignVertical: "top",
  },
  preview: { width: "100%", height: 260, borderRadius: radius.m, backgroundColor: color.glass },
});
