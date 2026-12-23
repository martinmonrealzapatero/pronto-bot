// Sign in with an email address and a one-time code (Supabase Auth).
// The same screen starts sign-up: a new account is then sent Pronto's
// welcome with the sign-up form, as /start did on Telegram.
import { useState } from "react";
import { Image, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { supabase } from "./api";
import { Action, Badge, T, prontoFull, styles } from "./ui";
import { color, font, glow, radius, size, space } from "./theme";
import { rememberJoining } from "./Onboarding";

// Where people are from (Martin, 23 Dec: some dishes from home). Typed to search.
const COUNTRIES = ["Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan", "Bahrain", "Bangladesh", "Belarus", "Belgium", "Bolivia", "Bosnia and Herzegovina", "Brazil", "Bulgaria", "Cambodia", "Cameroon", "Canada", "Chile", "China", "Colombia", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czechia", "Denmark", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Estonia", "Ethiopia", "Finland", "France", "Georgia", "Germany", "Ghana", "Greece", "Guatemala", "Honduras", "Hong Kong", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Ivory Coast", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kosovo", "Kuwait", "Latvia", "Lebanon", "Libya", "Lithuania", "Luxembourg", "Malaysia", "Malta", "Mexico", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Palestine", "Panama", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia", "San Marino", "Saudi Arabia", "Senegal", "Serbia", "Singapore", "Slovakia", "Slovenia", "South Africa", "South Korea", "Spain", "Sri Lanka", "Sweden", "Switzerland", "Syria", "Taiwan", "Thailand", "Tunisia", "Turkey", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Venezuela", "Vietnam", "Yemen"];

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // New here (default): first name and country too (Martin, 23 Dec). Kept on
  // this phone until the Join screen sends them.
  const [isNew, setIsNew] = useState(true);
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [picked, setPicked] = useState(false);
  const matches = country.trim().length >= 1 && !picked
    ? [...COUNTRIES.filter((c) => c.toLowerCase().startsWith(country.trim().toLowerCase())), "Somewhere else"].slice(0, 5) : [];
  const emailOk = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim());
  const ready = emailOk && (!isNew || (name.trim().length > 0 && picked));

  async function sendCode() {
    if (!ready) return;
    if (isNew) rememberJoining({ name: name.trim(), country: country.trim() });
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
            {isNew && (
              <>
                <T kind="small">Your first name</T>
                <TextInput style={s.input} value={name} onChangeText={setName} autoComplete="given-name" placeholder="e.g. Giulia"
                  placeholderTextColor={color.faint} accessibilityLabel="Your first name" maxLength={40} />
                <T kind="small">Where you're from (so some of your dishes come from home)</T>
                <TextInput style={s.input} value={country} onChangeText={(v) => { setCountry(v); setPicked(false); }} placeholder="Start typing your country"
                  placeholderTextColor={color.faint} accessibilityLabel="Where you're from" />
                {matches.map((c) => (
                  <Action key={c} kind="quiet" label={c} onPress={() => { setCountry(c); setPicked(true); }} style={{ alignItems: "flex-start" }} />
                ))}
              </>
            )}
            <T kind="small">Your email address. We'll send you a code to sign in.</T>
            <TextInput
              style={s.input} value={email} onChangeText={setEmail} autoComplete="email" inputMode="email"
              autoCapitalize="none" placeholder="name@example.com" placeholderTextColor={color.faint}
              accessibilityLabel="Email address" onSubmitEditing={sendCode}
            />
            <Action kind="strong" label={busy ? "Sending…" : "Send me a code"} disabled={busy || !ready} onPress={sendCode} />
            <Action kind="quiet" label={isNew ? "Already joined? Sign in with just your email" : "New here? Join the pilot"} onPress={() => setIsNew(!isNew)} />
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
        Project Tavola is a small pilot run by Martin. With an invite link you're in straight away; otherwise Martin lets you in, usually within a few hours.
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
