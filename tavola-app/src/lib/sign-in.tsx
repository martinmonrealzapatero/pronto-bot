// The first screens for someone who isn't signed in (canvas "Tavola first run", 1 to 3):
// Welcome → Add to Home Screen (iPhone, in the browser) → name, country, email and code.
import { ReactNode, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { supabase } from "./api";
import { web } from "./theme";
import { Btn, C, Ic, IcBox, PATH, font } from "./first-run";
import { inviteCode, inviteInAddress, rememberJoining } from "./Onboarding";
import { needsHomeScreen, onHomeScreen } from "./push";

// Where people are from (Martin, 23 Dec: some dishes from home).
const COUNTRIES = ["Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan", "Bahrain", "Bangladesh", "Belarus", "Belgium", "Bolivia", "Bosnia and Herzegovina", "Brazil", "Bulgaria", "Cambodia", "Cameroon", "Canada", "Chile", "China", "Colombia", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czechia", "Denmark", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Estonia", "Ethiopia", "Finland", "France", "Georgia", "Germany", "Ghana", "Greece", "Guatemala", "Honduras", "Hong Kong", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Ivory Coast", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kosovo", "Kuwait", "Latvia", "Lebanon", "Libya", "Lithuania", "Luxembourg", "Malaysia", "Malta", "Mexico", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Palestine", "Panama", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia", "San Marino", "Saudi Arabia", "Senegal", "Serbia", "Singapore", "Slovakia", "Slovenia", "South Africa", "South Korea", "Spain", "Sri Lanka", "Sweden", "Switzerland", "Syria", "Taiwan", "Thailand", "Tunisia", "Turkey", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Venezuela", "Vietnam", "Yemen"];

// Someone who has signed in on this phone before goes straight to "Welcome back"; opened from the
// Home Screen icon, they have already seen Welcome, so the next step is signing in.
const BEEN = "tavola-been-here";
const beenHere = () => { try { return localStorage.getItem(BEEN) === "1"; } catch { return false; } };

export default function SignIn() {
  const [step, setStep] = useState<"welcome" | "install" | "email">(beenHere() || onHomeScreen() ? "email" : "welcome");
  if (step === "welcome") return <Welcome onNext={() => setStep(needsHomeScreen() ? "install" : "email")} />;
  if (step === "install") return <Install onNext={() => { inviteInAddress(false); setStep("email"); }} />;
  return <Email />;
}

// ---------------------------------------------------------------- 1. Welcome
function Welcome({ onNext }: { onNext: () => void }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.forest }} contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
      <Image source={require("../../assets/dishes/welcome.jpg")} style={s.photo} resizeMode="cover" accessibilityIgnoresInvertColors />
      <View style={[s.photoShade, web({ backgroundImage: "linear-gradient(180deg, rgba(15,42,29,0.85) 0%, rgba(15,42,29,0) 24%, rgba(15,42,29,0.75) 75%, #0F2A1D 100%)" })]} />
      <View style={[s.column, { flex: 1, paddingHorizontal: 24, paddingBottom: 28 }]}>
        <Text style={s.brand}>Tavola</Text>
        <View style={{ flexGrow: 1, minHeight: 130 }} />
        {!!inviteCode() && (
          <View style={s.invited}><Ic d={PATH.tick} px={14} tone={C.forest} w={2.4} /><Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.forest }}>Martin invited you</Text></View>
        )}
        <Text accessibilityRole="header" style={s.hero}>Dinner,{"\n"}decided.</Text>
        <Text style={{ fontFamily: font.body, fontSize: 17, lineHeight: 25, color: C.sub, marginTop: 14 }}>Snap your receipt. See what to cook.</Text>
        <Btn kind="mint" label="Get started" onPress={onNext} style={{ marginTop: 28 }} />
        <Text style={{ fontFamily: font.body, fontSize: 13, color: "#A9C4B4", textAlign: "center", marginTop: 12 }}>About 3 minutes to set up</Text>
      </View>
    </ScrollView>
  );
}

// ---------------------------------------------------------------- 2. Add to Home Screen
const WHY: [string, string][] = [
  [PATH.bell, "Reminders before food goes off"],
  [PATH.full, "Opens like a real app"],
  [PATH.lock, "Sign in only once"],
];
function Install({ onNext }: { onNext: () => void }) {
  const [done, setDone] = useState(false);
  const B = ({ children }: { children: ReactNode }) => <Text style={{ fontFamily: font.bodyBold }}>{children}</Text>;
  const how: [ReactNode, string][] = [
    // Newer Safari hides Share in a menu: ⋯ (iOS 26) or the lines next to the address (iOS 27).
    [<>Tap <B>Share</B>{"\n"}<Text style={{ fontSize: 13.5, color: C.muted }}>Hidden? Look in the ⋯ or ☰ menu.</Text></>, PATH.share],
    [<>Tap <B>Add to Home Screen</B></>, PATH.add],
    [<>Open <B>Tavola</B> from your Home Screen</>, PATH.phone],
  ];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ backgroundColor: C.forest, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingBottom: 44 }}>
        <View style={[s.column, { gap: 14 }]}>
          <Head n={1} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Image source={{ uri: "/icons/icon-192.png" }} style={{ width: 68, height: 68, borderRadius: 15, borderWidth: 1.5, borderColor: "rgba(159,224,184,0.45)" }} accessibilityLabel="Tavola app icon" />
            <Text accessibilityRole="header" style={[s.title, { flex: 1, fontSize: 28, lineHeight: 31 }]}>Put Tavola on your Home Screen</Text>
          </View>
          {WHY.map(([d, t]) => (
            <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <IcBox d={d} dark />
              <Text style={{ flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: "#F3F7F1" }}>{t}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={[s.column, { flex: 1, paddingTop: 0, marginTop: -28, gap: 10, paddingBottom: 24 }]}>
        {how.map(([t, d], i) => (
          <View key={i} style={[s.card, { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16 }, done && i === 2 && { borderWidth: 2, borderColor: C.green }]}>
            <View style={s.num}><Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: "#F3F7F1" }}>{i + 1}</Text></View>
            <Text style={{ flex: 1, fontFamily: font.body, fontSize: 15, lineHeight: 20, color: C.text }}>{t}</Text>
            <Ic d={d} px={26} />
          </View>
        ))}
        <View style={{ flexGrow: 1, minHeight: 10 }} />
        <View accessibilityLiveRegion="polite">{done && <Text style={{ fontFamily: font.bodyBold, fontSize: 15, lineHeight: 21, color: C.text, textAlign: "center" }}>Now open Tavola from your Home Screen.</Text>}</View>
        {!done && <Btn label="Done, it's on my Home Screen" onPress={() => setDone(true)} />}
        <Btn kind="quiet" label="Stay in the browser for now" onPress={onNext} />
      </View>
    </ScrollView>
  );
}

function Head({ n }: { n: 1 | 2 }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={s.eyebrow}>Step {n} of 3</Text>
      <View style={{ flexDirection: "row", gap: 5 }}>{[1, 2, 3].map((i) => <View key={i} style={{ width: i === n ? 21 : 6, height: 6, borderRadius: 3, backgroundColor: i <= n ? C.mint : "#3C5A4A" }} />)}</View>
    </View>
  );
}

// ---------------------------------------------------------------- 3. Name, country, email, code
// The live project sends 8 digits (its dashboard setting; supabase/config.toml says 6 and isn't used there).
// A shorter code can still be sent with "Sign in", in case that setting changes.
const DIGITS = 8;
const SHORTEST = 6;
function Email() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Name and country stay on this phone until the Join screen sends them.
  const [isNew, setIsNew] = useState(!beenHere());
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const box = useRef<any>(null);
  const emailOk = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim());
  const ready = emailOk && (!isNew || (name.trim().length > 0 && !!country));

  async function sendCode() {
    if (!ready || busy) return;
    if (isNew) rememberJoining({ name: name.trim(), country });
    setBusy(true); setError("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    // A wrong address is the person's to fix; anything else is on our side (e.g. the mail server).
    if (error) return setError(error.status && error.status < 500 && /email/i.test(error.message)
      ? "That email address didn't work. Check it and try again."
      : "We couldn't send the email just now. Please try again in a few minutes.");
    setSent(true);
  }
  async function checkCode(token: string) {
    if (busy) return;
    setBusy(true); setError("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    setBusy(false);
    if (error) { setCode(""); return setError("That code didn't match or has expired. Check the latest email."); }
    try { localStorage.setItem(BEEN, "1"); } catch { /* */ }
  }
  const type = (v: string) => { const c = v.replace(/\D/g, "").slice(0, DIGITS); setCode(c); if (c.length === DIGITS) checkCode(c); };
  // An email can't copy anything by itself, so the app takes the copied code in one tap (Martin, 28 Dec).
  const canPaste = typeof navigator !== "undefined" && !!navigator.clipboard?.readText;
  async function paste() {
    let c = "";
    try { c = (await navigator.clipboard.readText()).replace(/\D/g, ""); } catch { box.current?.focus(); return; }
    if (c.length < SHORTEST || c.length > DIGITS) return setError("Copy the code from the email first.");
    setError(""); setCode(c); checkCode(c);
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: sent ? 220 : 200, backgroundColor: C.forest, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 }} />
      <View style={[s.column, { gap: 14, paddingBottom: 24 }]}>
        <Head n={2} />
        <Text accessibilityRole="header" style={s.title}>{sent ? "Check your inbox" : isNew ? "Nice to meet you" : "Welcome back"}</Text>
        {sent && <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 22, color: C.sub }}>Your code is on its way to {email.trim()}</Text>}
        <View style={[s.card, { gap: 12, padding: 18, marginTop: 4 }]}>
          {!sent ? (
            <>
              {isNew && (
                <>
                  <Field label="Your name"><TextInput style={s.input} value={name} onChangeText={setName} autoComplete="name" placeholder="e.g. Giulia" placeholderTextColor={C.faint} accessibilityLabel="Your name" maxLength={60} /></Field>
                  <Field label="Where you're from">
                    <CountryBox value={country} onPick={setCountry} />
                  </Field>
                </>
              )}
              <Field label="Your email"><TextInput style={s.input} value={email} onChangeText={setEmail} autoComplete="email" inputMode="email" autoCapitalize="none" placeholder="name@example.com" placeholderTextColor={C.faint} accessibilityLabel="Your email" onSubmitEditing={sendCode} /></Field>
              <Btn label={busy ? "Sending…" : "Send me a code"} disabled={busy || !ready} onPress={sendCode} />
              <Pressable accessibilityRole="button" onPress={() => setIsNew(!isNew)} style={{ minHeight: 34, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.green, textAlign: "center" }}>{isNew ? "Already joined? Sign in with just your email" : "New here? Join the pilot"}</Text></Pressable>
            </>
          ) : (
            <>
              {/* Six boxes on show, one real field over them, so the code can be pasted or filled in by the phone. */}
              <View>
                <View style={{ flexDirection: "row", gap: 5 }}>
                  {[...Array(DIGITS).keys()].map((i) => <View key={i} style={[s.digit, i === code.length && { borderColor: C.forest }]}><Text style={{ fontFamily: font.display, fontSize: 24, color: C.text }}>{code[i] ?? ""}</Text></View>)}
                </View>
                <TextInput ref={box} autoFocus value={code} onChangeText={type} inputMode="numeric" autoComplete="one-time-code" maxLength={12} accessibilityLabel="Sign-in code"
                  style={[StyleSheet.absoluteFill, { opacity: 0.011, fontSize: 16 } as any]} />
              </View>
              {busy || code.length >= SHORTEST ? <Btn label={busy ? "Checking…" : "Sign in"} disabled={busy} onPress={() => checkCode(code)} />
                : canPaste && <Btn kind="green" label="Paste code" onPress={paste} />}
              <Btn kind="quiet" label="Send a new code" disabled={busy} onPress={() => { setCode(""); sendCode(); }} style={{ height: 34, backgroundColor: "transparent" }} />
              <Btn kind="quiet" label="Use a different email" onPress={() => { setSent(false); setCode(""); setError(""); }} style={{ height: 34 }} />
            </>
          )}
          {!!error && <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.body, fontSize: 14, lineHeight: 20, color: "#B42318" }}>{error}</Text>}
        </View>
      </View>
    </ScrollView>
  );
}
// Type a few letters, tap your country (Martin, 28 Dec: nicer than a long list).
const ALSO: Record<string, string> = { uk: "United Kingdom", england: "United Kingdom", scotland: "United Kingdom", wales: "United Kingdom", "great britain": "United Kingdom", usa: "United States", us: "United States", america: "United States", holland: "Netherlands", uae: "United Arab Emirates", dubai: "United Arab Emirates", "czech republic": "Czechia", korea: "South Korea", italia: "Italy", "españa": "Spain", deutschland: "Germany" };
const plain = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
function CountryBox({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  const [text, setText] = useState(value);
  const q = plain(text);
  const found = !q || value ? [] : [...new Set([
    ...Object.entries(ALSO).filter(([k]) => plain(k).startsWith(q)).map(([, c]) => c).filter(() => q.length > 1),
    ...COUNTRIES.filter((c) => plain(c).startsWith(q)), ...COUNTRIES.filter((c) => plain(c).includes(` ${q}`)),
  ])].slice(0, 4);
  const pick = (c: string) => { setText(c); onPick(c); };
  const type = (v: string) => { setText(v); const exact = COUNTRIES.find((c) => plain(c) === plain(v)); onPick(exact ?? ""); };
  return (
    <View style={{ gap: 6 }}>
      <View>
        <TextInput style={[s.input, { paddingRight: 40 }]} value={text} onChangeText={type} placeholder="Type your country" placeholderTextColor={C.faint} autoCorrect={false} autoComplete="off" accessibilityLabel="Where you're from" onSubmitEditing={() => { if (found.length) pick(found[0]); }} />
        {!!value && <View pointerEvents="none" style={{ position: "absolute", right: 14, top: 16 }}><Ic d={PATH.tick} px={18} w={2.6} /></View>}
      </View>
      {!!q && !value && (
        <View style={{ borderRadius: 14, borderWidth: 1.5, borderColor: "#CBD6D0", overflow: "hidden" }}>
          {[...found, ...(found.length < 3 ? ["Somewhere else"] : [])].map((c, i) => (
            <Pressable key={c} accessibilityRole="button" onPress={() => pick(c)} style={({ pressed }) => ({ minHeight: 46, justifyContent: "center", paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: "#EEF3F0", backgroundColor: pressed ? C.leaf : C.white })}>
              <Text style={{ fontFamily: font.body, fontSize: 16, color: c === "Somewhere else" ? C.muted : C.text }}>{c}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.muted }}>{label}</Text>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  column: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20, paddingTop: 52 },
  photo: { position: "absolute", left: 0, right: 0, top: 0, width: "100%", height: 520 },
  photoShade: { position: "absolute", left: 0, right: 0, top: 0, height: 524 },
  brand: { fontFamily: font.display, fontSize: 24, color: C.white },
  invited: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.mint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 14 },
  hero: { fontFamily: font.display, fontSize: 44, lineHeight: 46, color: C.white, letterSpacing: -0.5 },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 33, color: C.white },
  eyebrow: { fontFamily: font.bodyBold, fontSize: 13, letterSpacing: 0.9, textTransform: "uppercase", color: C.mint },
  card: { backgroundColor: C.white, borderRadius: 22, shadowColor: "#0B4A30", shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 6 } },
  num: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.forest, alignItems: "center", justifyContent: "center" },
  input: { height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: "#CBD6D0", paddingHorizontal: 14, fontFamily: font.body, fontSize: 16, color: C.text, backgroundColor: C.white },
  digit: { flex: 1, height: 54, borderRadius: 12, borderWidth: 1.5, borderColor: "#CBD6D0", alignItems: "center", justifyContent: "center" },
});
