// The first run inside the app (Martin, 21-23 Dec; canvas "Tavola first run"):
// Join the pilot (4C) → the assessment (style A, 8 questions) → your chef type
// (poster A8 v2) → fill your kitchen (receipt first) or, without an invite,
// waiting for Martin with the notifications ask.
import { ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { call } from "./api";
import { useFeed } from "./feed";
import { chefArt } from "./chef-art";
import { clearDraft, readDraft, saveDraft } from "./signup-draft";
import { currentState, enablePush, IphoneSteps, State } from "./push";
import { font } from "./theme";

const NOTICE = "https://docs.google.com/document/d/1Jg6wtO-D-xuG0njaSMWndX9wRJY1cxWzh8o3rlbUszY/edit?usp=sharing";
const BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/photos`;
const dish = (k: string) => ({ uri: `${BASE}/dishes/${k}/m.jpg` });
const ing = (k: string) => ({ uri: `${BASE}/ingredients/${k}/t.jpg` });
const food = (k: string) => ({ uri: `${BASE}/foods/${k}/m.jpg` });

const C = {
  forest: "#0F2A1D", mint: "#9FE0B8", green: "#13703F", page: "#F6F9F7", text: "#12201A", muted: "#4E5C55", faint: "#5F6C66",
  line: "#D3DED7", soft: "#E9F6EE", white: "#FFFFFF", sub: "#CFE3D6", track: "#2E4A3B",
};

// ---------------------------------------------------------------- what's stored on this phone
// Name and country typed on the sign-in screen, and an invite from the link,
// kept on this phone only until the Join screen sends them.
const JOINING = "tavola-joining";
const INVITE = "tavola-invite";
export function rememberJoining(v: { name: string; country: string }) { try { localStorage.setItem(JOINING, JSON.stringify(v)); } catch { /* */ } }
function joining(): { name: string; country: string } { try { return JSON.parse(localStorage.getItem(JOINING) ?? "null") ?? { name: "", country: "" }; } catch { return { name: "", country: "" }; } }
// ?invite=K4P9 in the link (Martin's invite links), read once when the app opens.
export function captureInvite() {
  try {
    const u = new URL(location.href);
    const c = (u.searchParams.get("invite") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length === 4) { localStorage.setItem(INVITE, c); u.searchParams.delete("invite"); history.replaceState(history.state, "", u.toString()); }
  } catch { /* */ }
}
const inviteCode = () => { try { return localStorage.getItem(INVITE) ?? ""; } catch { return ""; } };
const FIRST_WIN = "tavola-first-win";
const firstWinDone = () => { try { return localStorage.getItem(FIRST_WIN) === "1"; } catch { return true; } };
const markFirstWin = () => { try { localStorage.setItem(FIRST_WIN, "1"); } catch { /* */ } };

// ---------------------------------------------------------------- which screen
type Feed = ReturnType<typeof useFeed>;
export function onboardingStage(f: Feed, chefShown: boolean): null | "join" | "assess" | "waiting" | "kitchen" {
  if (f.status === "code_issued") return "join";
  if ((f.status === "form_received" || f.status === "waitlisted")) return f.assessed && !chefShown ? "waiting" : "assess";
  if (f.status === "approved" && ((!f.assessed && f.setup) || chefShown)) return "assess";
  if (f.status === "approved" && f.assessed && f.setup && !firstWinDone()) return "kitchen";
  return null;
}

// Profile → "Find your chef type" (people who joined before the questions
// existed, like Martin): runs the same questions and poster, then back.
let quizOpen = false;
const quizListeners = new Set<() => void>();
const setQuiz = (v: boolean) => { quizOpen = v; quizListeners.forEach((f) => f()); };
export const startChefQuiz = () => setQuiz(true);
function useQuiz() {
  const [v, setV] = useState(quizOpen);
  useEffect(() => { const f = () => setV(quizOpen); quizListeners.add(f); return () => { quizListeners.delete(f); }; }, []);
  return v;
}

export function Onboarding() {
  const feed = useFeed();
  const quiz = useQuiz();
  const [chef, setChef] = useState<{ key: string; name: string } | null>(null);
  const [kitchen, setKitchen] = useState(false);
  const stage = kitchen ? "kitchen" : quiz ? "assess" : onboardingStage(feed, !!chef);
  if (stage === "join") return <Join />;
  if (stage === "assess") {
    return chef
      ? <ChefPoster chef={chef} approved={feed.status === "approved" && !quiz} onDone={() => { setChef(null); if (quiz) setQuiz(false); else if (feed.status === "approved") setKitchen(true); }} />
      : <Assessment onChef={(c) => setChef(c)} onClose={quiz ? () => setQuiz(false) : undefined} />;
  }
  if (stage === "waiting") return <Waiting name={feed.name} />;
  if (stage === "kitchen") return <FillKitchen onDone={() => { markFirstWin(); setKitchen(false); }} />;
  return null;
}
export const useOnboarding = () => {
  const feed = useFeed();
  const quiz = useQuiz();
  const st = onboardingStage(feed, false);
  return quiz || st !== null;
};

// ---------------------------------------------------------------- shared pieces
// The smallest a button may be: anything below 44 is missed often.
const TAP = 44;
function Btn({ label, onPress, disabled, kind = "dark", style }: { label: string; onPress: () => void; disabled?: boolean; kind?: "dark" | "green" | "mint" | "quiet"; style?: any }) {
  const bg = disabled ? "#E3EAE6" : kind === "dark" ? C.forest : kind === "green" ? C.green : kind === "mint" ? C.mint : "transparent";
  const fg = disabled ? C.faint : kind === "mint" ? C.forest : kind === "quiet" ? C.green : C.white;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: pressed ? 0.85 : 1 }, kind === "quiet" && { height: 44 }, style]}>
      <Text style={[s.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}
function Check({ on }: { on: boolean }) {
  return <View style={[s.box, on && { backgroundColor: C.green, borderColor: C.green }]}>{on && <Text style={s.tick}>✓</Text>}</View>;
}
function Dot({ on }: { on: boolean }) {
  return <View style={[s.dot, { borderColor: on ? C.green : C.line, backgroundColor: on ? C.green : C.white }]} />;
}
function Screen({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: dark ? C.forest : C.page }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <View style={s.column}>{children}</View>
    </ScrollView>
  );
}

// ---------------------------------------------------------------- Join the pilot (4C)
const PAIN = [["not_much", "Not much"], ["somewhat", "Somewhat"], ["a_lot", "A lot"]] as const;
function Scale({ q, value, set, missing }: { q: string; value: string; set: (v: string) => void; missing?: boolean }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={[s.q, missing && { color: s.error.color }]}>{q}</Text>
      <View style={s.scale}>
        <View style={s.scaleLine} />
        {PAIN.map(([k, l]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: value === k }} aria-checked={value === k} accessibilityLabel={l} onPress={() => set(k)} style={s.scaleItem}>
            <View style={[s.scaleDot, value === k && { backgroundColor: C.green, borderColor: C.green }]} />
            <Text style={[s.scaleText, value === k && { color: C.text, fontFamily: font.bodyBold }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Join() {
  const feed = useFeed();
  const who = joining();
  const invite = inviteCode();
  const [name, setName] = useState(who.name);
  const [waste, setWaste] = useState("");
  const [deciding, setDeciding] = useState("");
  const [consent, setConsent] = useState(false);
  // Measurement: yes or no must be picked, either one lets them in (Martin, 24 Dec).
  const [help, setHelp] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Join can always be tapped; what's missing is said just above it, and marked (Martin, 24 Dec). Every question
  // needs an answer, and the line goes by itself once nothing is missing.
  const [tried, setTried] = useState(false);
  const open = !name.trim() || !waste || !deciding || help === null;
  const missing = open && !consent ? "Make sure to answer each question and tick the privacy notice box."
    : open ? "Make sure to answer each question." : !consent ? "Make sure to tick the privacy notice box." : "";
  async function join() {
    setTried(true);
    if (missing) return;
    setBusy(true); setError("");
    try {
      const out = await call<{ status: string }>("join", {
        name: name.trim(), country: who.country, invite, consent, measurement: help === true, pain_waste: waste || null, pain_deciding: deciding || null,
      });
      try { localStorage.removeItem(JOINING); localStorage.removeItem(INVITE); } catch { /* */ }
      await feed.patch({ status: out.status, assessed: false, name: name.trim(), measurement: help === true });
    } catch (e: any) { setError(e?.message ?? "That didn't work. Try again."); }
    setBusy(false);
  }
  return (
    <Screen>
      <View style={{ gap: 14, paddingTop: 52 }}>
        <Text style={s.h1dark}>Join the pilot</Text>
        <Text style={s.lead}>Free, and it runs until 15 February. Leave any time by telling Pronto.</Text>
        {!who.name && (
          <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={C.faint} style={s.input} accessibilityLabel="Your name" />
        )}
        {!!invite && (
          <View style={s.inviteRow}><Text style={s.muted}>Invite code</Text><Text style={s.inviteCode}>{invite} ✓</Text></View>
        )}
        <Scale q="How much does throwing food away bother you?" value={waste} set={setWaste} missing={tried && !waste} />
        <Scale q="How much does deciding what to cook bother you?" value={deciding} set={setDeciding} missing={tried && !deciding} />
        <View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} aria-checked={consent} onPress={() => setConsent(!consent)} style={[s.checkRow, { minHeight: TAP }]}>
            <Check on={consent} />
            <Text style={[s.checkText, tried && !consent && { color: s.error.color }]}>I've read the privacy notice and want to join the pilot</Text>
          </Pressable>
          {/* Its own line, so a tap anywhere on the row above ticks the box. */}
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(NOTICE)} style={s.noticeRow}>
            <Text style={[s.checkText, s.link]}>Read the privacy notice</Text>
          </Pressable>
        </View>
        <View style={s.helpCard}>
          <Text style={s.helpTitle}>It would help us out a lot</Text>
          <Text style={s.helpText}>Let Tavola note which screens you use and how long things take, so we know what to fix. Never what you type, your photos or anything about health. Turn it off any time in Profile.</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Help improve Tavola" style={{ gap: 8, marginTop: 6 }}>
            {([[true, "Yes, I'll help (thank you!!!)"], [false, "No thanks"]] as const).map(([v, l]) => (
              <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: help === v }} aria-checked={help === v} onPress={() => setHelp(v)}
                style={[s.helpPick, help === v && { backgroundColor: C.mint, borderColor: C.mint }]}>
                <Text style={[s.helpPickText, help === v && { color: C.forest }]}>{l}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {/* Above the button: under it, the line fell off the bottom of a phone screen and Join seemed dead. */}
        <View accessibilityLiveRegion="polite">{!!((tried && missing) || error) && <Text style={[s.error, { textAlign: "center" }]}>{(tried && missing) || error}</Text>}</View>
        <Btn label={busy ? "Joining…" : "Join the pilot"} disabled={busy} onPress={join} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------- the assessment
const TIMES = [
  { m: 15, label: "15 min", sub: "Quick and done", dishes: "Tomato egg stir-fry · Aglio e olio · Gambas al ajillo", pics: ["tomato_egg_stir_fry", "spaghetti_aglio_olio", "gambas_ajillo"] },
  { m: 30, label: "30 min", sub: "A proper meal", dishes: "Beef fajitas · Thai fish curry · Risotto alla milanese", pics: ["fajitas", "thai_fish_green_beans_curry", "risotto_milanese"] },
  { m: 45, label: "45+ min", sub: "I enjoy taking my time", dishes: "Paella · Jerk chicken · Cottage pie", pics: ["paella", "jerk_chicken", "cottage_pie"] },
];
const TOOLS: [string, string][] = [["hob", "Stovetop"], ["oven", "Oven"], ["microwave", "Microwave"], ["air_fryer", "Air fryer"], ["blender", "Blender"], ["grill_pan", "Grill pan"], ["small_freezer", "Small freezer"], ["big_freezer", "Big freezer"]];
// Kitchen basics: the app's own food photos (foods/ and ingredients/ in storage).
const BASICS: [string, string, { uri: string }][] = [
  ["olive_oil", "Olive oil", ing("olive_oil")], ["salt_pepper", "Salt, pepper", ing("black_peppercorns")], ["garlic", "Garlic", ing("garlic")],
  ["onions", "Onions", ing("onions")], ["rice", "Rice", ing("rice")], ["pasta", "Pasta", ing("spaghetti")],
  ["lemons", "Lemons", ing("lemons")], ["eggs", "Eggs", ing("eggs")], ["flour", "Flour", ing("wheat_flour")],
  ["passata", "Passata", food("passata")], ["spices", "Spices", ing("cumin_seeds")], ["chilli_flakes", "Chilli flakes", ing("dried_chilli_flakes")],
];
const CUISINES: [string, string, string, string][] = [
  ["italian", "Italian", "From Milan to Sicily", "risotto_milanese"], ["asian", "Asian", "Chinese, Japanese, Korean, Thai, Indian…", "bibimbap"],
  ["mediterranean", "Mediterranean", "French, Spanish, Greek, Turkish", "paella"], ["northern_us", "Northern Europe and the US", "British, German, Nordic, American", "cottage_pie"],
  ["latin_american", "Latin American", "Mexican, Peruvian, Brazilian…", "chicken_tinga_tacos"], ["middle_east_africa", "Middle East and Africa", "Lebanese, Persian, Moroccan…", "hummus_with_meat"],
];
const DIETS: [string, string][] = [["everything", "Everything"], ["vegetarian", "Vegetarian"], ["vegan", "Vegan"], ["pescatarian", "Pescatarian"]];
// Types of food, not single ones (Martin, 24 Dec): each one tells Pronto more about a taste.
const DISLIKES: [string, string][] = [["spicy", "Spicy food"], ["fish", "Fish"], ["seafood", "Seafood"], ["strong_cheese", "Strong cheeses"], ["mushrooms", "Mushrooms"], ["pulses", "Beans, lentils"]];
const ALLERGENS: [string, string][] = [["gluten", "Gluten"], ["milk", "Milk or lactose"], ["eggs", "Eggs"], ["peanuts", "Peanuts"], ["tree_nuts", "Tree nuts"], ["soy", "Soy"], ["fish", "Fish"], ["crustaceans", "Shellfish"], ["molluscs", "Molluscs"], ["sesame", "Sesame"], ["celery", "Celery"], ["mustard", "Mustard"], ["sulphites", "Sulphites"], ["lupin", "Lupin"]];
const GOALS: [string, string, string][] = [["less_thinking", "Less thinking", "Know what to cook without deciding"], ["healthier", "Eating healthier", "More veg, more balanced meals"], ["saving", "Saving money", "Use what you buy, buy less"], ["less_waste", "Wasting less food", "Nothing goes off in the fridge"]];
const META = [
  ["Who's eating", "How many people do you usually cook for?", "Portions follow this number."],
  ["Your week", "Which evenings do you usually eat at home?", "Pronto plans your food around these days."],
  ["Your time", "How long can you cook on a weeknight?", "We never suggest anything longer."],
  ["Your kitchen", "What can you cook with?", "Pronto only suggests dishes your kitchen can make."],
  ["Your basics", "Which basics do you always have?", "Pronto counts on these, and asks about the rest."],
  ["Your tastes", "Which cuisines do you love?", "Pick the ones you love. Pronto cooks mostly from these, with a surprise now and then."],
  ["Your no-go list", "Foods you'd rather not see", "Diets, allergies, or plain dislikes."],
  ["Last one", "What would make Tavola worth it for you?", "Pick up to two. Pronto puts these first."],
];
const LAST = META.length;

type A = {
  people: number; share: number; evenings: number[]; lunch: string; minutes: number; feel: number; tools: string[]; basics: string[]; cuisines: string[];
  diet: string; typed: string[]; dislikes: string[]; spicy: "never" | "little"; allergic: boolean; allergies: string[]; health_consent: boolean; goals: string[];
};
const START: A = {
  people: 1, share: 0, evenings: [0, 1, 2, 3, 4], lunch: "out", minutes: 30, feel: 1, tools: ["hob"], basics: ["olive_oil", "salt_pepper"], cuisines: [],
  diet: "everything", typed: [], dislikes: [], spicy: "never", allergic: false, allergies: [], health_consent: false, goals: [],
};
const toggle = (list: string[] | number[], v: any, max = 99) => (list as any[]).includes(v) ? (list as any[]).filter((x) => x !== v) : [...(list as any[]), v].slice(-max);

// "strawberries, kiwi and peach": one food each, short enough to be saved whole.
const otherFoods = (t: string) => t.split(/[,;\n&\/+.()]|\s(?:and|or|o|e|y)\s/i).map((x) => x.replace(/[^\p{L}\p{N} '’-]/gu, " ").replace(/ +/g, " ").replace(/^ *(?:i have an? |raw |i['’]?m allergic to (?:raw )?)/i, "").trim().slice(0, 30)).filter((x) => /\p{L}{2}/u.test(x)).slice(0, 20);

function Assessment({ onChef, onClose }: { onChef: (c: { key: string; name: string }) => void; onClose?: () => void }) {
  const feed = useFeed();
  const [step, setStep] = useState(1);
  const [a, setA] = useState<A>(START);
  const [allergySaid, setAllergySaid] = useState(false);
  const [other, setOther] = useState(false); // an allergy that isn't in the list
  const [otherText, setOtherText] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Back after leaving halfway (signup-draft.ts): the same step, except that the no-go list
  // (step 7) is never skipped, because its answers aren't kept on the phone.
  const [back, setBack] = useState(false);
  // Then diet and allergies start unanswered and must be answered: an allergy given before
  // leaving must never turn into a "No" nobody chose.
  const [again, setAgain] = useState(false);
  const restored = useRef(false);
  useEffect(() => {
    let here = true;
    readDraft().then((d) => {
      if (here && d && d.step > 1) { setA((x) => ({ ...x, ...d.a, diet: "" })); setStep(Math.min(d.step, 7)); setBack(true); setAgain(true); }
    }).finally(() => { restored.current = true; });
    return () => { here = false; };
  }, []);
  useEffect(() => { if (restored.current) saveDraft(step, a); }, [step, a]);
  const set = (p: Partial<A>) => setA({ ...a, ...p });
  const m = META[step - 1];
  const redo = again && (!a.diet || !allergySaid);
  const healthSet = (!!a.diet && a.diet !== "everything") || (a.allergic && (a.allergies.length > 0 || other));
  // Allergies are never assumed: nothing is ticked beforehand, Skip isn't offered on this step,
  // and "Yes" needs an allergy ticked, or "Something else" with the food typed.
  const allergyOpen = !allergySaid || (a.allergic && (!a.allergies.length && !other || (other && otherFoods(otherText).length === 0)));
  const blocked = step === 7 && (redo || allergyOpen || (healthSet && !a.health_consent));

  async function finish() {
    setBusy(true); setError("");
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // Each typed allergy is saved with the word "allergy", so the server blocks it as one.
      const typed = [...(a.allergic && other ? otherFoods(otherText).map((x) => `${x} allergy`) : []), ...a.typed];
      const answers = { ...a, typed, allergies: a.allergic ? a.allergies : [], tz };
      const out = await call<{ chef: { key: string; name: string }; status: string }>("assess", { answers });
      await feed.patch({ assessed: true, chef: out.chef.key, status: out.status });
      clearDraft();
      onChef(out.chef);
    } catch (e: any) { setError(e?.message ?? "That didn't save. Try again."); }
    setBusy(false);
  }
  const next = () => { if (blocked) return; setBack(false); if (step === 7) addTyped(); if (step < LAST) setStep(step + 1); else finish(); };
  const addTyped = () => { const v = draft.trim(); if (v && !a.typed.includes(v)) set({ typed: [...a.typed, v] }); setDraft(""); };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <View style={s.band} />
      <View style={[s.column, { flex: 1, paddingTop: 45, gap: 14 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={step === 1 && onClose ? "Close" : "Back"} disabled={step === 1 && !onClose} onPress={() => (step === 1 ? onClose?.() : setStep(step - 1))} style={{ minWidth: TAP, minHeight: TAP, justifyContent: "center", opacity: step === 1 && !onClose ? 0.3 : 1 }}>
            <Text style={{ color: C.mint, fontSize: 22, fontFamily: font.bodyBold }}>‹</Text>
          </Pressable>
          <View style={s.track}><View style={[s.trackFill, { width: `${Math.round((step / LAST) * 100)}%` as any }]} /></View>
          {step === 7 ? <View style={{ minWidth: TAP }} /> : <Pressable accessibilityRole="button" onPress={next} style={{ minWidth: TAP, minHeight: TAP, alignItems: "flex-end", justifyContent: "center" }}><Text style={{ color: C.mint, fontFamily: font.bodyBold, fontSize: 14 }}>Skip</Text></Pressable>}
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.eyebrow}>{step} of {LAST} · {m[0]}</Text>
          <Text style={s.h1}>{m[1]}</Text>
          <Text style={s.sub}>{m[2]}</Text>
          {(step === 7 ? redo : back) && <Text accessibilityLiveRegion="polite" style={[s.sub, { color: C.mint, fontFamily: font.bodyBold }]}>{step === 7 ? "Diet and allergies are never kept on your phone, so please answer both again." : "Welcome back. Your answers are still here."}</Text>}
        </View>

        {step === 1 && (
          <View style={s.card}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="One fewer" onPress={() => set({ people: Math.max(1, a.people - 1) })} style={[s.round, { backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line }]}><Text style={s.roundText}>−</Text></Pressable>
              <View style={{ alignItems: "center" }}>
                <Text style={s.big}>{a.people >= 6 ? "6+" : a.people}</Text>
                <Text style={s.muted}>{a.people === 1 ? "person, just me" : "people, me included"}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="One more" onPress={() => set({ people: Math.min(6, a.people + 1) })} style={[s.round, { backgroundColor: C.forest }]}><Text style={[s.roundText, { color: C.white }]}>+</Text></Pressable>
            </View>
            <View style={s.divider} />
            <Text style={s.q}>Does anyone else eat the food you buy?</Text>
            {["No, it's just mine", "Sometimes", "We share most things"].map((l, i) => (
              <Option key={l} label={l} on={a.share === i} onPress={() => set({ share: i })} />
            ))}
          </View>
        )}

        {step === 2 && (
          <View style={s.card}>
            <View style={{ flexDirection: "row", gap: 6, justifyContent: "space-between" }}>
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => {
                const on = a.evenings.includes(i);
                return (
                  <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][i]}
                    onPress={() => set({ evenings: toggle(a.evenings, i) as number[] })} style={[s.day, on ? { backgroundColor: C.forest, borderColor: C.forest } : null]}>
                    <Text style={[s.dayText, on && { color: C.white }]}>{d}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.muted}>{a.evenings.length} evening{a.evenings.length === 1 ? "" : "s"} a week</Text>
            <View style={s.divider} />
            <Text style={s.q}>And lunch on weekdays?</Text>
            {[["home", "At home"], ["take", "I take it with me"], ["out", "I eat out"]].map(([k, l]) => (
              <Option key={k} label={l} on={a.lunch === k} onPress={() => set({ lunch: k })} />
            ))}
          </View>
        )}

        {step === 3 && (
          <View style={{ gap: 10 }}>
            {TIMES.map((t) => {
              const on = a.minutes === t.m;
              return (
                <Pressable key={t.m} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => set({ minutes: t.m })} style={[s.card, { gap: 8, padding: 14, borderWidth: 2, borderColor: on ? C.green : C.white }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.timeBig}>{t.label}</Text>
                      <Text style={s.muted}>{t.sub}</Text>
                    </View>
                    <View style={{ flexDirection: "row" }}>
                      {t.pics.map((k, i) => <Image key={k} source={dish(k)} style={[s.pic, { marginLeft: i ? -12 : 0 }]} accessibilityIgnoresInvertColors />)}
                    </View>
                    <Dot on={on} />
                  </View>
                  <Text style={[s.muted, { fontSize: 12.5, borderTopWidth: 1, borderTopColor: "#EEF3F0", paddingTop: 7 }]}>{t.dishes}</Text>
                </Pressable>
              );
            })}
            <Text style={[s.q, { marginTop: 6 }]}>And how do you feel about cooking?</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {["Keep it simple", "I'm comfortable", "I love it"].map((l, i) => (
                <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: a.feel === i }} aria-checked={a.feel === i} onPress={() => set({ feel: i })}
                  style={[s.chip, { flex: 1 }, a.feel === i && { backgroundColor: C.forest, borderColor: C.forest }]}>
                  <Text style={[s.chipText, a.feel === i && { color: C.white }]}>{l}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[s.muted, { fontSize: 13 }]}>Within your time, this sets how ambitious the dishes get.</Text>
          </View>
        )}

        {step === 4 && (
          <View style={s.grid2}>
            {TOOLS.map(([k, l]) => {
              const on = a.tools.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => set({ tools: toggle(a.tools, k) as string[] })}
                  style={[s.tool, { borderColor: on ? C.green : C.white }]}>
                  <Text style={s.toolText}>{l}</Text>
                  {on && <View style={s.badgeTick}><Text style={s.tick}>✓</Text></View>}
                </Pressable>
              );
            })}
          </View>
        )}

        {step === 5 && (
          <View style={[s.card, { padding: 12 }]}>
            <View style={s.grid3}>
              {BASICS.map(([k, l, src]) => {
                const on = a.basics.includes(k);
                return (
                  <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={l} onPress={() => set({ basics: toggle(a.basics, k) as string[] })}
                    style={[s.basic, { borderColor: on ? C.green : "#E3EAE6" }]}>
                    <Image source={src} style={{ width: "100%", height: 56 }} resizeMode="cover" />
                    <Text numberOfLines={1} style={[s.basicText, { backgroundColor: on ? C.soft : C.white }]}>{l}</Text>
                    {on && <View style={[s.badgeTick, { top: 5, right: 5, borderWidth: 2, borderColor: C.white }]}><Text style={s.tick}>✓</Text></View>}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 4 }}>
              <Text style={s.muted}>{a.basics.length} of {BASICS.length} ticked</Text>
              <Pressable accessibilityRole="button" onPress={() => set({ basics: BASICS.map((b) => b[0]) })} style={{ minHeight: TAP, justifyContent: "center" }}><Text style={s.linkText}>I have all of these</Text></Pressable>
            </View>
          </View>
        )}

        {step === 6 && (
          <View style={s.grid2}>
            {CUISINES.map(([k, l, list, pic]) => {
              const on = a.cuisines.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={l} onPress={() => set({ cuisines: toggle(a.cuisines, k) as string[] })}
                  style={[s.cuisine, { borderColor: on ? C.mint : "transparent" }]}>
                  <Image source={dish(pic)} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <View style={s.shade} />
                  <View style={[s.pill, { backgroundColor: on ? C.mint : "rgba(8,24,16,0.62)" }]}><Text style={[s.pillText, { color: on ? C.forest : C.white }]}>{on ? "Love it" : "+ Add"}</Text></View>
                  <View style={{ position: "absolute", left: 12, right: 10, bottom: 10 }}>
                    <Text style={s.cuisineName}>{l}</Text>
                    <Text numberOfLines={2} style={s.cuisineList}>{list}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {step === 7 && (
          <View style={[s.card, { gap: 10 }]}>
            <Text style={s.label}>Your diet</Text>
            <View style={s.grid2}>
              {DIETS.map(([k, l]) => (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: a.diet === k }} aria-checked={a.diet === k} onPress={() => set({ diet: k })}
                  style={[s.diet, { borderColor: a.diet === k ? C.green : C.line, backgroundColor: a.diet === k ? C.soft : C.white }]}>
                  <Text style={s.dietText}>{l}</Text><Dot on={a.diet === k} />
                </Pressable>
              ))}
            </View>
            <Text style={[s.label, { marginTop: 6 }]}>Foods you don't eat</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={addTyped} placeholder="Type any food, e.g. coriander" placeholderTextColor={C.faint} style={[s.input, { flex: 1, minWidth: 0, height: 46 }]} accessibilityLabel="A food you don't eat" />
              <Btn label="Add" onPress={addTyped} disabled={!draft.trim()} style={{ height: 46, paddingHorizontal: 18 }} />
            </View>
            {a.typed.length > 0 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {a.typed.map((t) => (
                  <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Remove ${t}`} onPress={() => set({ typed: a.typed.filter((x) => x !== t) })} style={s.tag}><Text style={s.tagText}>{t}  ×</Text></Pressable>
                ))}
              </View>
            )}
            <Text style={[s.muted, { fontSize: 13 }]}>Or tick a whole type of food:</Text>
            <View style={s.grid2}>
              {DISLIKES.map(([k, l]) => (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: a.dislikes.includes(k) }} aria-checked={a.dislikes.includes(k)} onPress={() => set({ dislikes: toggle(a.dislikes, k) as string[] })} style={[s.checkRow, { flexGrow: 1, flexBasis: "45%" }]}>
                  <Check on={a.dislikes.includes(k)} /><Text style={s.checkText}>{l}</Text>
                </Pressable>
              ))}
            </View>
            {a.dislikes.includes("spicy") && (
              <View style={s.segment} accessibilityRole="radiogroup" accessibilityLabel="Spicy food">
                {([["never", "Never spicy"], ["little", "A little is fine"]] as const).map(([k, l]) => (
                  <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: a.spicy === k }} aria-checked={a.spicy === k} onPress={() => set({ spicy: k })} style={[s.segItem, a.spicy === k && { backgroundColor: C.forest }]}><Text style={[s.segText, a.spicy === k && { color: C.white }]}>{l}</Text></Pressable>
                ))}
              </View>
            )}
            <View style={s.divider} />
            <Text style={s.label}>Any allergies or intolerances?</Text>
            <View style={s.segment}>
              {["No", "Yes"].map((l, i) => {
                const on = allergySaid && (i === 1) === a.allergic;
                return <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { setAllergySaid(true); set({ allergic: i === 1 }); }} style={[s.segItem, on && { backgroundColor: C.forest }]}><Text style={[s.segText, on && { color: C.white }]}>{l}</Text></Pressable>;
              })}
            </View>
            {a.allergic && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {ALLERGENS.map(([k, l]) => {
                  const on = a.allergies.includes(k);
                  return <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => set({ allergies: toggle(a.allergies, k) as string[] })} style={[s.tag, s.tagTap, on ? { backgroundColor: C.green } : { backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line }]}><Text style={[s.tagText, on && { color: C.white }]}>{l}</Text></Pressable>;
                })}
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: other }} aria-checked={other} onPress={() => setOther(!other)} style={[s.tag, s.tagTap, other ? { backgroundColor: C.green } : { backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line }]}><Text style={[s.tagText, other && { color: C.white }]}>Something else</Text></Pressable>
              </View>
            )}
            {a.allergic && other && (
              <TextInput value={otherText} onChangeText={setOtherText} accessibilityLabel="What are you allergic to?" placeholder="e.g. strawberries, kiwi" placeholderTextColor={C.faint} maxLength={200} style={[s.input, { height: 46 }]} />
            )}
            {healthSet && (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: a.health_consent }} aria-checked={a.health_consent} onPress={() => set({ health_consent: !a.health_consent })} style={[s.checkRow, { backgroundColor: C.soft, borderRadius: 14, padding: 10 }]}>
                <Check on={a.health_consent} />
                <Text style={[s.checkText, { fontSize: 13.5 }]}>I agree that Tavola keeps my diet and allergies, encrypted, only to leave those foods out of my dishes.</Text>
              </Pressable>
            )}
          </View>
        )}

        {step === 8 && (
          <View style={{ gap: 10 }}>
            {GOALS.map(([k, l, sub]) => {
              const on = a.goals.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => set({ goals: toggle(a.goals, k, 2) as string[] })}
                  style={[s.card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderWidth: 2, borderColor: on ? C.green : C.white }]}>
                  <View style={{ flex: 1 }}><Text style={s.goal}>{l}</Text><Text style={s.muted}>{sub}</Text></View>
                  <Check on={on} />
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={{ flexGrow: 1, minHeight: 12 }} />
        {!!error && <Text style={s.error}>{error}</Text>}
        {step === 7 && allergyOpen && !redo && <Text accessibilityLiveRegion="polite" style={{ color: C.text, fontFamily: font.bodyBold, fontSize: 14, textAlign: "center" }}>{a.allergic ? other ? "Type what you're allergic to." : "Tick your allergy, or Something else." : "Tap No or Yes for allergies to go on."}</Text>}
        <Btn label={busy ? "Saving…" : step === LAST ? "See what kind of chef you are" : "Next"} disabled={busy || blocked} onPress={next} style={{ marginBottom: 24 }} />
      </View>
    </ScrollView>
  );
}

function Option({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress}
      style={[s.option, { borderColor: on ? C.green : C.line, backgroundColor: on ? C.soft : C.white }]}>
      <Text style={s.optionText}>{label}</Text><Dot on={on} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- chef type (A8 v2)
function ChefPoster({ chef, approved, onDone }: { chef: { key: string; name: string }; approved: boolean; onDone: () => void }) {
  const x = useRef(new Animated.Value(380)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const pose = useRef(new Animated.Value(0)).current;
  const words = chef.name.replace(/ Chef$/, "").replace(/^The /, "").split(" ");
  const lines = ["The", ...words.flatMap((w) => (w === "Globetrotting" ? ["Globe‑", "trotting"] : w === "All-rounder" ? ["All‑", "rounder"] : [w]))];
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { x.setValue(0); return; }
    Animated.parallel([
      Animated.timing(x, { toValue: 0, duration: 1600, easing: Easing.bezier(0.22, 0.8, 0.3, 1), useNativeDriver: false }),
      Animated.sequence([...Array(4)].map(() => Animated.sequence([
        Animated.timing(bob, { toValue: -6, duration: 200, useNativeDriver: false }),
        Animated.timing(bob, { toValue: 0, duration: 200, useNativeDriver: false }),
      ]))),
    ]).start(() => Animated.sequence([...Array(3)].map(() => Animated.sequence([
      Animated.timing(pose, { toValue: 1, duration: 250, useNativeDriver: false }),
      Animated.timing(pose, { toValue: 0, duration: 250, useNativeDriver: false }),
    ]))).start());
  }, []);
  const tilt = pose.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-5deg"] });
  async function share() {
    const text = `I'm ${chef.name} on Tavola. Which one are you?`;
    try { if ((navigator as any).share) await (navigator as any).share({ text }); else await navigator.clipboard?.writeText(text); } catch { /* */ }
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.mint, overflow: "hidden" }}>
      <View style={[s.column, { flex: 1, paddingTop: 52 }]}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.forest }}>You're</Text>
        <View accessibilityRole="header" accessibilityLabel={chef.name} style={{ marginTop: 4 }}>
          {lines.map((l, i) => <Text key={i} style={s.posterLine}>{l.toUpperCase()}</Text>)}
          <Text style={[s.posterLine, { color: C.green }]}>CHEF</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Animated.View style={{ alignSelf: "flex-end", transform: [{ translateX: x }, { translateY: bob }, { rotate: tilt }] }}>
          {/* A plain <img>: the web Image component doesn't show an SVG drawing. */}
          <img src={chefArt(chef.key)} width={220} height={240} alt="Your chef character" style={{ display: "block" }} />
        </Animated.View>
        <View style={{ flexDirection: "row", gap: 10, marginVertical: 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Share with friends" onPress={share} style={s.shareBtn}><Text style={{ fontSize: 20, color: C.forest }}>⇪</Text></Pressable>
          <Btn label={approved ? "Let's fill your kitchen" : "Done"} onPress={onDone} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- notifications ask (shared)
function NotifyAsk({ onDone, doneLabel }: { onDone: () => void; doneLabel: string }) {
  const feed = useFeed();
  const [st, setSt] = useState<State>("hidden");
  useEffect(() => { currentState().then(setSt).catch(() => setSt("hidden")); }, [feed.status]);
  const reasons: [string, string][] = [["A heads-up the day before", " a food goes off, never after."], ["Dinner ideas when you need them", ", from what you have."], ["At most 3 a day", ", never at night. Change it any time."]];
  return (
    <View style={{ gap: 14 }}>
      <View style={[s.card, { flexDirection: "row", gap: 12, padding: 14 }]}>
        <Image source={require("../../assets/pronto-face.png")} style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: C.soft }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[s.muted, { fontSize: 12 }]}><Text style={{ color: C.text, fontFamily: font.bodyBold }}>Tavola</Text> · now</Text>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 14.5, color: C.text }}>Your spinach goes off tomorrow</Text>
          <Text style={[s.muted, { fontSize: 13.5 }]}>Spinach and feta omelette tonight? 15 minutes, all from your kitchen.</Text>
        </View>
      </View>
      {reasons.map(([b, r]) => <Text key={b} style={{ fontFamily: font.body, fontSize: 15, color: C.text }}>• <Text style={{ fontFamily: font.bodyBold }}>{b}</Text>{r}</Text>)}
      {st === "iphone" && <IphoneSteps />}
      {st === "blocked" && <Text style={s.muted}>Notifications are blocked for Tavola. Allow them for this site in your phone's settings.</Text>}
      {st === "on" && <Text style={[s.muted, { color: C.green }]}>✓ Notifications are on.</Text>}
      {st === "offer" && <Btn kind="green" label="Turn on notifications" onPress={() => enablePush().then(setSt).catch(() => setSt("blocked"))} />}
      <Btn kind="quiet" label={st === "on" ? doneLabel : "Not now"} onPress={onDone} />
    </View>
  );
}

function Waiting({ name }: { name: string | null }) {
  const feed = useFeed();
  const [hidden, setHidden] = useState(false);
  // Check every minute whether Martin let them in.
  useEffect(() => { const t = setInterval(() => feed.refresh().catch(() => {}), 60_000); return () => clearInterval(t); }, []);
  return (
    <Screen>
      <View style={{ gap: 14, paddingTop: 56 }}>
        <View style={s.waitPill}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#F28C38" }} /><Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.green }}>Waiting for Martin, usually a few hours</Text></View>
        <Text style={s.h1dark}>{name ? `${name}, don't miss the moment you're in` : "Don't miss the moment you're in"}</Text>
        <Text style={s.lead}>Turn on notifications and we'll tell you straight away. Then they keep your food from going off:</Text>
        {!hidden ? <NotifyAsk onDone={() => setHidden(true)} doneLabel="Got it" /> : <Text style={s.lead}>We'll show it here as soon as you're in. Meanwhile, keep your next supermarket receipt: it's how you fill your kitchen.</Text>}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------- first win, step 1 (Martin, 23 Dec: receipt first)
function FillKitchen({ onDone }: { onDone: () => void }) {
  const feed = useFeed();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(true);
  const [st, setSt] = useState<State>("hidden");
  useEffect(() => { currentState().then(setSt).catch(() => {}); }, []);
  if (ask && st === "offer") {
    return (
      <Screen>
        <View style={{ gap: 14, paddingTop: 56 }}>
          <Text style={s.h1dark}>One tap so nothing goes off</Text>
          <Text style={s.lead}>Without notifications Tavola can't warn you in time. Turn them on and Pronto has your back:</Text>
          <NotifyAsk onDone={() => setAsk(false)} doneLabel="Next" />
        </View>
      </Screen>
    );
  }
  const go = (to: string) => { onDone(); setTimeout(() => router.navigate(to as any), 50); };
  // No receipt at hand: example foods, then the Kitchen they fill.
  async function examples() {
    setBusy(true); setError("");
    try { await feed.exampleKitchen(); go("/fridge"); } catch (e: any) { setError(e?.message ?? "That didn't work. Try again."); }
    setBusy(false);
  }
  return (
    <Screen>
      <View style={{ gap: 14, paddingTop: 56 }}>
        <Text style={s.h1dark}>Let's fill your kitchen</Text>
        <Text style={s.lead}>Tavola works from your supermarket receipts. One photo and Pronto knows what you bought, when, and how long each food keeps.</Text>
        <View style={[s.card, { borderWidth: 2, borderColor: C.green, gap: 10 }]}>
          <View style={[s.pill, { position: "relative", top: 0, left: 0, alignSelf: "flex-start", backgroundColor: C.green }]}><Text style={[s.pillText, { color: C.white }]}>The real start</Text></View>
          <Text style={s.cardTitle}>Your next supermarket receipt</Text>
          <Text style={s.muted}>Keep it next time you shop and snap it here. Have a recent one in your bag? Snap that now.</Text>
          <Btn kind="green" label="Snap a receipt" onPress={() => go("/receipt")} />
        </View>
        <View style={[s.card, { gap: 8 }]}>
          <View style={[s.pill, { position: "relative", top: 0, left: 0, alignSelf: "flex-start", backgroundColor: C.soft }]}><Text style={[s.pillText, { color: C.green }]}>No receipt? Try it now</Text></View>
          <Text style={[s.cardTitle, { fontSize: 18 }]}>Try it with an example kitchen</Text>
          <Text style={s.muted}>Everyday foods, minus anything you don't eat, so you can see what Pronto would cook. Your own foods replace them.</Text>
          <Btn kind="mint" label={busy ? "Filling your kitchen…" : "Fill it with examples"} disabled={busy} onPress={examples} />
          {!!error && <Text style={s.error}>{error}</Text>}
        </View>
        {/* Typed foods lead to a real dinner too (Martin, 27 Dec). */}
        <Btn kind="quiet" label="Or type a few foods you have →" disabled={busy} onPress={() => go("/pronto")} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------- styles
const s = StyleSheet.create({
  column: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20 },
  band: { position: "absolute", left: 0, right: 0, top: 0, height: 290, backgroundColor: C.forest, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  track: { flex: 1, height: 5, borderRadius: 3, backgroundColor: C.track },
  trackFill: { height: 5, borderRadius: 3, backgroundColor: C.mint },
  eyebrow: { fontFamily: font.bodyBold, fontSize: 13, letterSpacing: 0.8, textTransform: "uppercase", color: C.mint },
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 31, color: C.white },
  h1dark: { fontFamily: font.display, fontSize: 30, lineHeight: 33, color: C.text },
  sub: { fontFamily: font.body, fontSize: 15, lineHeight: 21, color: C.sub },
  lead: { fontFamily: font.body, fontSize: 15, lineHeight: 22, color: C.muted },
  muted: { fontFamily: font.body, fontSize: 14, lineHeight: 19, color: C.muted },
  q: { fontFamily: font.bodyBold, fontSize: 16, color: C.text },
  label: { fontFamily: font.bodyBold, fontSize: 14, color: C.text },
  card: { backgroundColor: C.white, borderRadius: 22, padding: 18, gap: 12, shadowColor: "#0B4A30", shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 8 } },
  cardTitle: { fontFamily: font.display, fontSize: 20, color: C.text },
  divider: { height: 1, backgroundColor: "#EEF3F0" },
  btn: { height: 56, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  btnText: { fontFamily: font.bodyBold, fontSize: 16 },
  input: { height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: "#CBD6D0", paddingHorizontal: 14, fontFamily: font.body, fontSize: 16, color: C.text, backgroundColor: C.white },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: "#B9C9BF", alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  tick: { color: C.white, fontSize: 13, fontFamily: font.bodyBold, lineHeight: 15 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 34 },
  checkText: { flex: 1, fontFamily: font.body, fontSize: 15, color: C.text, lineHeight: 20 },
  noticeRow: { minHeight: TAP, flexDirection: "row", alignItems: "center", paddingLeft: 32 },
  link: { color: C.green, textDecorationLine: "underline", fontFamily: font.bodyBold },
  linkText: { fontFamily: font.bodyBold, fontSize: 14, color: C.green },
  error: { fontFamily: font.body, fontSize: 14, color: "#B42318" },
  inviteRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#E3EAE6" },
  inviteCode: { fontFamily: font.bodyBold, fontSize: 16, letterSpacing: 3, color: C.text },
  scale: { flexDirection: "row", justifyContent: "space-between", position: "relative", paddingHorizontal: 4 },
  scaleLine: { position: "absolute", left: "16%", right: "16%", top: 15, height: 2, backgroundColor: C.line },
  scaleItem: { alignItems: "center", gap: 6, width: "33%" },
  scaleDot: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: "#B9C9BF", backgroundColor: C.white },
  scaleText: { fontFamily: font.body, fontSize: 14, color: C.muted },
  helpCard: { backgroundColor: C.forest, borderRadius: 20, padding: 18, gap: 8 },
  helpPick: { minHeight: 50, borderRadius: 25, borderWidth: 2, borderColor: C.mint, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  helpPickText: { fontFamily: font.bodyBold, fontSize: 15.5, color: C.white },
  helpTitle: { fontFamily: font.display, fontSize: 19, color: C.white },
  helpText: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: C.sub },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  roundText: { fontSize: 24, color: C.text, fontFamily: font.bodyBold },
  big: { fontFamily: font.display, fontSize: 52, lineHeight: 56, color: C.text },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16 },
  optionText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  day: { flex: 1, height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  dayText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  timeBig: { fontFamily: font.display, fontSize: 22, color: C.text },
  pic: { width: 44, height: 44, borderRadius: 22, borderWidth: 2.5, borderColor: C.white },
  chip: { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, backgroundColor: C.white },
  chipText: { fontFamily: font.bodyBold, fontSize: 14, color: C.text, textAlign: "center" },
  grid2: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  grid3: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  tool: { width: "48.5%", height: 64, borderRadius: 18, borderWidth: 2, backgroundColor: C.white, justifyContent: "center", paddingLeft: 16, paddingRight: 36 },
  toolText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  badgeTick: { position: "absolute", right: 10, top: 21, width: 22, height: 22, borderRadius: 11, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  basic: { width: "32%", borderRadius: 14, borderWidth: 2, overflow: "hidden", backgroundColor: C.white },
  basicText: { height: 28, lineHeight: 28, textAlign: "center", fontFamily: font.bodyBold, fontSize: 13, color: C.text },
  cuisine: { width: "48.5%", height: 128, borderRadius: 20, borderWidth: 3, overflow: "hidden", backgroundColor: C.forest },
  shade: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(8,24,16,0.35)" },
  pill: { position: "absolute", top: 9, left: 9, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontFamily: font.bodyBold, fontSize: 12 },
  cuisineName: { fontFamily: font.display, fontSize: 16, lineHeight: 18, color: C.white },
  cuisineList: { fontFamily: font.body, fontSize: 11.5, color: "#E8F2EC" },
  diet: { width: "48.5%", height: 46, borderRadius: 14, borderWidth: 1.5, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 },
  dietText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  tag: { borderRadius: 999, backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 7 },
  tagTap: { minHeight: TAP, paddingHorizontal: 14, justifyContent: "center" },
  tagText: { fontFamily: font.bodyBold, fontSize: 13, color: C.green },
  segment: { flexDirection: "row", borderRadius: 14, borderWidth: 1.5, borderColor: C.line, overflow: "hidden" },
  segItem: { flex: 1, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  segText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  goal: { fontFamily: font.bodyBold, fontSize: 16, color: C.text },
  posterLine: { fontFamily: font.display, fontSize: 64, lineHeight: 58, color: C.forest, letterSpacing: -1 },
  shareBtn: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: C.forest, alignItems: "center", justifyContent: "center" },
  waitPill: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderRadius: 999, backgroundColor: C.white, paddingHorizontal: 12, paddingVertical: 7 },
});
