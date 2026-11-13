// Sign in with an email address and a one-time code (Supabase Auth).
// The same screen starts sign-up: a new account is then sent Pronto's
// welcome with the sign-up form, as /start did on Telegram.
import { useState } from "react";
import { Image, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { supabase } from "./api";
import { Action, Badge, T, prontoFull, styles } from "./ui";
import { color, font, glow, radius, size, space } from "./theme";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode() {
    setBusy(true); setError("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    // A wrong address is the person's to fix; anything else is on our side (e.g. the mail server).
    if (error) return setError(error.status && error.status < 500 && /email/i.test(error.message)
      ? "That email address didn't work. Check it and try again."
      : "We couldn't send the email just now. Please try again in a few minutes.");
    setSent(true);
  }
  async function checkCode() {
    setBusy(true); setError("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setError("That code didn't match or has expired. Check the latest email, or send a new code.");
  }

  return (
    <ScrollView style={[styles.page, glow.kitchen]} contentContainerStyle={[styles.column, { paddingTop: space(14) }]} keyboardShouldPersistTaps="handled">
      <View style={s.halo}>
        <Image source={prontoFull} style={s.mascot} accessibilityLabel="Pronto, a smiling fridge in a chef's hat" />
      </View>
      <Badge label="Project Tavola pilot" />
      <T kind="hero" style={{ marginTop: space(3) }}>Meet Pronto.</T>
      <T style={{ marginTop: space(3), maxWidth: 420 }}>
        Your fridge, from your receipts, and what to cook from it tonight.
      </T>
      <View style={{ marginTop: space(10), gap: space(3) }}>
        {!sent ? (
          <>
            <T kind="small">Your email address. We'll send you a code to sign in.</T>
            <TextInput
              style={s.input} value={email} onChangeText={setEmail} autoComplete="email" inputMode="email"
              autoCapitalize="none" placeholder="name@example.com" placeholderTextColor={color.faint}
              accessibilityLabel="Email address" onSubmitEditing={sendCode}
            />
            <Action kind="strong" label={busy ? "Sending…" : "Send code"} disabled={busy || !email.includes("@")} onPress={sendCode} />
          </>
        ) : (
          <>
            <T kind="small">We sent a code to {email.trim()}. It can take a minute to arrive.</T>
            <TextInput
              style={[s.input, s.code]} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ""))} inputMode="numeric"
              autoComplete="one-time-code" maxLength={8} placeholder="Code" placeholderTextColor={color.faint}
              accessibilityLabel="Sign-in code" onSubmitEditing={checkCode}
            />
            <Action kind="strong" label={busy ? "Checking…" : "Sign in"} disabled={busy || code.length < 6} onPress={checkCode} />
            <Action kind="quiet" label="Use a different email" onPress={() => { setSent(false); setCode(""); }} />
          </>
        )}
        {!!error && <T style={{ color: color.danger }}>{error}</T>}
      </View>
      <T kind="small" style={{ marginTop: space(12) }}>
        Project Tavola is a small pilot run by Martin. Joining asks for a short sign-up and Martin's approval.
      </T>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  halo: { alignSelf: "center", marginBottom: space(6), borderRadius: 999, ...glow.mint },
  mascot: { width: 180, height: 180 },
  input: {
    borderWidth: 1, borderColor: color.edgeStrong, borderRadius: radius.m, paddingHorizontal: space(4), paddingVertical: space(3),
    fontFamily: font.body, fontSize: size.m, color: color.text, backgroundColor: color.glass, minHeight: 50,
  },
  code: { fontFamily: font.display, fontSize: size.l, letterSpacing: 6 },
});
