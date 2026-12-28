// The first run once signed in (canvas "Tavola first run", 4 to 17b; screens 1 to 3 are in
// sign-in.tsx): Join the pilot (4C) → 8 questions (style A) → chef type (A8 v2) → without an
// invite, waiting for Martin → receipt → kitchen → first dishes and "Meet Pronto" → Report.
import { ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, usePathname } from "expo-router";
import { call, Item, supabase } from "./api";
import { useFeed } from "./feed";
import { ChefCharacter } from "./ChefCharacter";
import { clearDraft, readDraft, saveDraft } from "./signup-draft";
import { currentState, needsHomeScreen, State, usePush } from "./push";
import { web } from "./theme";
import { Btn, C, Ic, IcBox, PATH, Page, Steps, afterFirstRun, firstWin, font, setFirstWin, useFirstWin } from "./first-run";
import { readAllergies } from "./allergy-words";
import { closeLayer, openLayer } from "./back";
import { markBeenHere } from "./reset";
import { useDishes } from "./dishes";
import { FoodPic } from "./kitchen";
import { FoodSheet } from "./FoodSheet";

const NOTICE = "https://docs.google.com/document/d/1Jg6wtO-D-xuG0njaSMWndX9wRJY1cxWzh8o3rlbUszY/edit?usp=sharing";
const BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/photos`;
const dish = (k: string) => ({ uri: `${BASE}/dishes/${k}/m.jpg` });
const ing = (k: string) => ({ uri: `${BASE}/ingredients/${k}/t.jpg` });
const food = (k: string) => ({ uri: `${BASE}/foods/${k}/m.jpg` });

// ---------------------------------------------------------------- what's stored on this phone
// Name and country typed on the sign-in screen, and an invite from the link,
// kept on this phone only until the Join screen sends them.
const JOINING = "tavola-joining";
const INVITE = "tavola-invite";
export function rememberJoining(v: { name: string; country: string }) { try { localStorage.setItem(JOINING, JSON.stringify(v)); } catch { /* */ } }
function joining(): { name: string; country: string } { try { return JSON.parse(localStorage.getItem(JOINING) ?? "null") ?? { name: "", country: "" }; } catch { return { name: "", country: "" }; } }
// ?invite=K4P9 in the link (Martin's invite links), read once when the app opens.
// On an iPhone the Home Screen app can't see what Safari remembers. Its icon keeps the page's
// address when the manifest names no start page, so until Tavola is on the Home Screen the
// invite stays in the address, and the icon opens Tavola with it.
export function inviteInAddress(on: boolean) {
  try {
    const code = inviteCode();
    const u = new URL(location.href);
    if (on && code) u.searchParams.set("invite", code); else u.searchParams.delete("invite");
    if (u.toString() !== location.href) history.replaceState(history.state, "", u.toString());
    const link = document.querySelector('link[rel="manifest"]');
    const file = on && code ? "/manifest-invite.json" : "/manifest.json";
    if (link && link.getAttribute("href") !== file) link.setAttribute("href", file);
  } catch { /* */ }
}
export function captureInvite() {
  try {
    const c = (new URL(location.href).searchParams.get("invite") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length === 4) localStorage.setItem(INVITE, c);
  } catch { /* */ }
  inviteInAddress(needsHomeScreen());
}
export const inviteCode = () => { try { return localStorage.getItem(INVITE) ?? ""; } catch { return ""; } };
// ---------------------------------------------------------------- which screen
type Feed = ReturnType<typeof useFeed>;
export function onboardingStage(f: Feed, chefShown: boolean): null | "join" | "assess" | "waiting" | "kitchen" | "reveal" | "report" {
  if (f.status === "code_issued") return "join";
  if ((f.status === "form_received" || f.status === "waitlisted")) return f.assessed && !chefShown ? "waiting" : "assess";
  if (f.status === "approved" && ((!f.assessed && f.setup) || chefShown)) return "assess";
  if (f.status === "approved" && f.assessed) {
    const w = firstWin();
    const some = !!f.kitchen?.length;
    // Only someone who hasn't done the first run on any phone (the server remembers) and has no food yet.
    if (w === "" && f.tour && f.kitchen !== null && !some) return "kitchen";
    if (w === "receipt" && some) return "reveal";
    if (w === "report") return "report";
  }
  return null;
}

// Profile → "Find your chef type" (people who joined before the questions
// existed, like Martin): runs the same questions and poster, then back.
let quizOpen = false;
const quizListeners = new Set<() => void>();
const setQuiz = (v: boolean) => { quizOpen = v; quizListeners.forEach((f) => f()); };
// The chef poster and the "fill your kitchen" page right after it: kept here, not in the
// screen, so a new answer from the server can't close them.
type Chef = { key: string; name: string };
let chefNow: Chef | null = null;
let filling = false;
const setChef = (c: Chef | null) => { chefNow = c; quizListeners.forEach((f) => f()); };
const setKitchen = (v: boolean) => { filling = v; quizListeners.forEach((f) => f()); };
// It opens over the profile, which stays where it was (Martin, 28 Dec: closing it led to Home).
export const startChefQuiz = () => { setQuiz(true); openLayer(() => { chefNow = null; setQuiz(false); }); };
export const useChefQuiz = () => useQuiz();
function useQuiz() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); quizListeners.add(f); return () => { quizListeners.delete(f); }; }, []);
  return quizOpen;
}

export function Onboarding() {
  const feed = useFeed();
  const quiz = useQuiz();
  useFirstWin();
  const chef = chefNow;
  const stage = filling ? "kitchen" : quiz || chef ? "assess" : onboardingStage(feed, !!chef);
  if (stage === "join") return <Join />;
  if (stage === "assess") {
    return chef
      ? <ChefPoster chef={chef} approved={feed.status === "approved" && !quiz} onDone={() => { if (quiz) return closeLayer(); setChef(null); if (feed.status === "approved") { setKitchen(true); feed.refresh().catch(() => {}); } }} />
      : <Assessment onChef={(c) => setChef(c)} onClose={quiz ? closeLayer : undefined} />;
  }
  if (stage === "waiting") return <Waiting />;
  if (stage === "kitchen") return <FillKitchen onDone={() => { setFirstWin("receipt"); setKitchen(false); }} />;
  if (stage === "reveal") return <Reveal />;
  if (stage === "report") return <ReportIntro />;
  return null;
}
export const useOnboarding = () => {
  const feed = useFeed();
  const quiz = useQuiz();
  useFirstWin();
  const st = onboardingStage(feed, false);
  return quiz || !!chefNow || filling || st !== null;
};

// ---------------------------------------------------------------- shared pieces
function Check({ on }: { on: boolean }) {
  return <View style={[s.box, on && { backgroundColor: C.green, borderColor: C.green }]}>{on && <Text style={s.tick}>✓</Text>}</View>;
}
function Dot({ on }: { on: boolean }) {
  return <View style={[s.dot, { borderColor: on ? C.green : C.line, backgroundColor: on ? C.green : C.white }]} />;
}
function Screen({ children, white }: { children: ReactNode; white?: boolean }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: white ? C.white : C.page }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      {white ? <View style={[s.column, { flex: 1 }]}>{children}</View> : <Page>{children}</Page>}
    </ScrollView>
  );
}

// ---------------------------------------------------------------- Join the pilot (4C)
const PAIN = [["not_much", "Not much"], ["somewhat", "Somewhat"], ["a_lot", "A lot"]] as const;
function Scale({ q, value, set }: { q: string; value: string; set: (v: string) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.q}>{q}</Text>
      <View style={s.scale}>
        <View style={s.scaleLine} />
        {PAIN.map(([k, l]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: value === k }} accessibilityLabel={l} onPress={() => set(k)} style={s.scaleItem}>
            <View style={[s.scaleDot, value === k && { backgroundColor: C.green, borderColor: C.green }]}>{value === k && <Ic d={PATH.tick} px={16} tone={C.white} w={3} />}</View>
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
  // From the link, by itself. Someone who was told a code can still type it.
  const linked = inviteCode();
  const [invite, setInvite] = useState(linked);
  const [typing, setTyping] = useState(false);
  const [name, setName] = useState(who.name);
  const [waste, setWaste] = useState("");
  const [deciding, setDeciding] = useState("");
  const [consent, setConsent] = useState(false);
  // Measurement: yes or no must be picked, either one lets them in (Martin, 24 Dec).
  const [help, setHelp] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Join stays gray until everything is answered (Martin, 28 Dec); the line above it names
  // the next thing to do.
  const missing = !name.trim() ? "Type your name to go on." : !waste || !deciding ? "Answer both questions to go on."
    : !consent ? "Tick the privacy notice box to go on." : help === null ? "Pick Yes or No thanks to go on." : "";
  async function join() {
    if (missing) return;
    setBusy(true); setError("");
    try {
      const out = await call<{ status: string }>("join", {
        name: name.trim(), country: who.country, invite, consent, measurement: help === true, pain_waste: waste || null, pain_deciding: deciding || null,
      });
      markBeenHere();
      try { localStorage.removeItem(JOINING); localStorage.removeItem(INVITE); } catch { /* */ }
      // setup: true = the questions are still to do (the server says the same on the next look).
      await feed.patch({ status: out.status, assessed: false, setup: out.status === "approved", name: name.trim(), measurement: help === true });
    } catch (e: any) { setError(e?.message ?? "That didn't work. Try again."); }
    setBusy(false);
  }
  return (
    <Screen white>
      <View style={{ gap: 14, paddingTop: 52, flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" hitSlop={10} onPress={() => supabase.auth.signOut({ scope: "local" }).catch(() => {})}><Ic d={PATH.back} px={22} tone={C.forest} w={2.2} /></Pressable>
          <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: C.green }} />
          <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.muted }}>3 of 3</Text>
        </View>
        <Text style={s.h1dark}>Join the pilot</Text>
        <Text style={s.lead}>Free, until 15 February. Leave any time.</Text>
        {!who.name && (
          <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={C.faint} style={s.input} accessibilityLabel="Your name" />
        )}
        {linked ? (
          <View style={s.inviteRow}><Text style={[s.muted, { fontSize: 15 }]}>Invite code</Text><View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Text style={s.inviteCode}>{linked}</Text><Ic d={PATH.tick} px={18} w={2.6} /></View></View>
        ) : typing ? (
          <View style={[s.inviteRow, { paddingVertical: 4 }]}>
            <Text style={[s.muted, { fontSize: 15 }]}>Invite code</Text>
            <TextInput autoFocus value={invite} onChangeText={(v) => setInvite(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4))} placeholder="4 letters or numbers" placeholderTextColor={C.faint} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Invite code"
              style={[s.inviteCode, { flex: 1, textAlign: "right", height: 44 }, !invite && { fontFamily: font.body, letterSpacing: 0 }]} />
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}><Text style={s.linkText}>Have an invite code?</Text></Pressable>
        )}
        <Scale q="How much does throwing food away bother you?" value={waste} set={setWaste} />
        <Scale q="How much does deciding what to cook bother you?" value={deciding} set={setDeciding} />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => setConsent(!consent)} style={s.checkRow}>
          <Check on={consent} />
          <Text style={s.checkText}>I've read the <Text style={s.link} onPress={() => Linking.openURL(NOTICE)}>privacy notice</Text> and want to join the pilot</Text>
        </Pressable>
        <View style={s.helpCard}>
          <Text style={s.helpTitle}>It would help us out a lot</Text>
          <Text style={s.helpText}>Let Tavola note which screens you use and for how long, so we know what to fix. Never what you type, your photos or your health. Turn it off any time in Profile.</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Help improve Tavola" style={{ gap: 8, marginTop: 6 }}>
            {([[true, "Yes, I'll help (thank you!!!)"], [false, "No thanks"]] as const).map(([v, l]) => (
              <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: help === v }} aria-checked={help === v} onPress={() => setHelp(v)}
                style={[s.helpPick, help === v && { backgroundColor: C.mint, borderColor: C.mint }]}>
                <View style={[s.helpDot, help === v && { backgroundColor: C.forest, borderColor: C.forest }]}>{help === v && <Text style={[s.tick, { color: C.mint }]}>✓</Text>}</View>
                <Text style={[s.helpPickText, help === v && { color: C.forest }]}>{l}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ flexGrow: 1 }} />
        <View accessibilityLiveRegion="polite">{!!(missing || error) && <Text style={missing ? s.todo : [s.error, { textAlign: "center" }]}>{missing || error}</Text>}</View>
        <Btn label={busy ? "Joining…" : "Join the pilot"} disabled={busy || !!missing} onPress={join} style={{ marginBottom: 24 }} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------- the assessment
const TIMES = [
  { m: 15, label: "15 min", dishes: "Stir-fry · Aglio e olio · Gambas", pics: ["tomato_egg_stir_fry", "spaghetti_aglio_olio", "gambas_ajillo"] },
  { m: 30, label: "30 min", dishes: "Fajitas · Thai curry · Risotto", pics: ["fajitas", "thai_fish_green_beans_curry", "risotto_milanese"] },
  { m: 45, label: "45+ min", dishes: "Paella · Jerk chicken · Cottage pie", pics: ["paella", "jerk_chicken", "cottage_pie"] },
];
const TOOL_ICON: Record<string, string> = {
  hob: "M4 14h16v6H4zM7 14v-2a5 5 0 0 1 10 0v2M12 4v3", oven: "M3 4h18v16H3zM3 9h18M7 13h10v4H7z", microwave: "M2 5h20v14H2zM5 8h11v8H5zM19 9v1M19 13v1",
  air_fryer: "M6 4h12l2 16H4zM9 9h6M10 14h4", blender: "M8 3h8l-1 11H9zM9 14h6v3H9zM8 17h8v4H8z", grill_pan: "M3 8h15v10H3zM18 13h4M7 8v10M11 8v10M15 8v10",
  small_freezer: "M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M9 4l3 3 3-3M9 20l3-3 3 3", big_freezer: "M5 3h14v18H5zM5 10h14M8 6v2M8 13v4",
};
const DIET_ICON: Record<string, string> = {
  everything: "M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 0-3 3-3 6s1 4 3 4v8", vegetarian: "M5 19C5 10 11 5 20 4c-1 9-6 15-15 15zM5 19l8-8",
  vegan: "M12 21v-8M12 13C12 8 8 5 4 5c0 5 3 8 8 8zM12 11c0-4 3-7 8-7 0 5-3 7-8 7z", pescatarian: "M3 12c3-4 9-5 13-2l5-3-1 5 1 5-5-3c-4 3-10 2-13-2zM8 11h.01",
};
const GOAL_ICON: Record<string, string> = {
  less_thinking: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z", healthier: "M12 21c-5-3-8-7-8-11a5 5 0 0 1 8-3 5 5 0 0 1 8 3c0 4-3 8-8 11z",
  saving: "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6", less_waste: "M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3",
};
// The dark band's height on each question, as approved.
const BAND = [272, 272, 244, 262, 224, 204, 190, 290];
const TOOLS: [string, string][] = [["hob", "Stovetop"], ["oven", "Oven"], ["microwave", "Microwave"], ["air_fryer", "Air fryer"], ["blender", "Blender"], ["grill_pan", "Grill pan"], ["small_freezer", "Small freezer"], ["big_freezer", "Big freezer"]];
// Kitchen basics: the app's own food photos (foods/ and ingredients/ in storage).
const BASICS: [string, string, { uri: string }][] = [
  ["olive_oil", "Olive oil", ing("olive_oil")], ["salt_pepper", "Salt & pepper", ing("black_peppercorns")], ["garlic", "Garlic", ing("garlic")],
  ["onions", "Onions", ing("onions")], ["rice", "Rice", ing("rice")], ["pasta", "Pasta", ing("spaghetti")],
  ["lemons", "Lemons", ing("lemons")], ["eggs", "Eggs", ing("eggs")], ["flour", "Flour", ing("wheat_flour")],
  ["passata", "Passata", food("passata")], ["spices", "Spices", ing("cumin_seeds")], ["chilli_flakes", "Chilli flakes", ing("dried_chilli_flakes")],
];
const CUISINES: [string, string, string][] = [
  ["italian", "Italian", "risotto_milanese"], ["asian", "Asian", "bibimbap"],
  ["mediterranean", "Mediterranean", "paella"], ["northern_us", "Northern Europe and the US", "cottage_pie"],
  ["latin_american", "Latin American", "chicken_tinga_tacos"], ["middle_east_africa", "Middle East and Africa", "hummus_with_meat"],
];
const DIETS: [string, string][] = [["everything", "Everything"], ["vegetarian", "Vegetarian"], ["vegan", "Vegan"], ["pescatarian", "Pescatarian"]];
// Types of food, not single ones (Martin, 24 Dec): each one tells Pronto more about a taste.
const DISLIKES: [string, string][] = [["spicy", "Spicy food"], ["fish", "Fish"], ["seafood", "Seafood"], ["strong_cheese", "Strong cheeses"], ["mushrooms", "Mushrooms"], ["pulses", "Beans, lentils"]];
const GOALS: [string, string][] = [["less_thinking", "Less thinking"], ["healthier", "Eating healthier"], ["saving", "Saving money"], ["less_waste", "Wasting less food"]];
// Little text on purpose (Martin, 28 Dec): the title says it all; a line under it only when it adds something.
const META = [
  ["Who's eating", "How many people do you usually cook for?", ""],
  ["Your week", "When do you eat at home?", ""],
  ["Your time", "How long can you cook on a weeknight?", ""],
  ["Your kitchen", "What do you have in your kitchen?", ""],
  ["Your basics", "Which basics do you always have?", ""],
  ["Your tastes", "Which cuisines do you love?", ""],
  ["Your no-go list", "Foods you'd rather not see", ""],
  ["Last one", "What would make Tavola worth it for you?", "Pick up to two."],
];
const LAST = META.length;

type A = {
  people: number; share: number | null; lunches: number[]; evenings: number[]; minutes: number | null; feel: number | null; tools: string[]; basics: string[]; cuisines: string[];
  diet: string; typed: string[]; dislikes: string[]; spicy: "" | "never" | "little"; allergic: boolean; allergies: string[]; health_consent: boolean; goals: string[];
};
// Nothing is picked beforehand, except 1 person to cook for (Martin, 28 Dec): a default invites people to tap Next without
// reading, or to forget to untick it. Next stays gray until they answer; Skip is always there
// (not on allergies), and a skipped question gets the server's own fallback.
const START: A = {
  people: 1, share: null, lunches: [], evenings: [], minutes: null, feel: null, tools: [], basics: [], cuisines: [],
  diet: "", typed: [], dislikes: [], spicy: "", allergic: false, allergies: [], health_consent: false, goals: [],
};
const toggle = (list: string[] | number[], v: any, max = 99) => (list as any[]).includes(v) ? (list as any[]).filter((x) => x !== v) : [...(list as any[]), v].slice(-max);

function Assessment({ onChef, onClose }: { onChef: (c: { key: string; name: string }) => void; onClose?: () => void }) {
  const feed = useFeed();
  const [step, setStep] = useState(1);
  const [a, setA] = useState<A>(START);
  const [allergySaid, setAllergySaid] = useState(false);
  const [allergyText, setAllergyText] = useState("");
  const allergy = readAllergies(a.allergic ? allergyText : "");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Back after leaving halfway (signup-draft.ts): the same step, except that the no-go list (step 7)
  // is never skipped, because its answers aren't kept on the phone.
  const [back, setBack] = useState(false);
  const restored = useRef(false);
  useEffect(() => {
    let here = true;
    readDraft().then((d) => {
      if (here && d && d.step > 1) { setA((x) => ({ ...x, ...d.a })); setStep(Math.min(d.step, 7)); setBack(true); }
    }).finally(() => { restored.current = true; });
    return () => { here = false; };
  }, []);
  useEffect(() => { if (restored.current) saveDraft(step, a); }, [step, a]);
  const set = (p: Partial<A>) => setA({ ...a, ...p });
  const m = META[step - 1];
  // Every page opens at its top, also when the one before was scrolled.
  const page = useRef<any>(null);
  useEffect(() => { page.current?.scrollTo({ y: 0, animated: false }); }, [step]);
  const healthSet = (a.diet !== "" && a.diet !== "everything") || (a.allergic && allergy.labels.length > 0);
  // Allergies are never assumed: nothing is picked beforehand, Skip isn't offered on this step,
  // and "Yes" needs at least one food typed.
  const allergyOpen = !allergySaid || (a.allergic && (!allergy.labels.length || allergy.tooMany));
  // What's still to answer on this page ("" = nothing): shown above the gray Next.
  const todo = step === 1 ? (a.share === null ? "Pick who else eats your food." : "")
    : step === 2 ? (!a.lunches.length && !a.evenings.length ? "Tap the days you eat at home, or Skip." : "")
    : step === 3 ? (!a.minutes ? "Pick how long you can cook." : a.feel === null ? "Pick how you feel about cooking." : "")
    : step === 4 ? (!a.tools.length ? "Tap everything you have." : "")
    : step === 5 ? (!a.basics.length ? "Tap the basics you always have, or Skip." : "")
    : step === 6 ? (!a.cuisines.length ? "Pick at least one, or Skip." : "")
    : step === 7 ? (!a.diet ? "Pick your diet." : a.dislikes.includes("spicy") && !a.spicy ? "Pick how spicy is too spicy."
      : allergyOpen ? (a.allergic ? allergy.tooMany ? "That's more than 20 foods. Shorten the list, or write to us." : "Type what you're allergic to." : "Tap No or Yes for allergies.")
      : healthSet && !a.health_consent ? "Tick the box so Pronto can keep this." : "")
    : !a.goals.length ? "Pick one or two, or Skip." : "";
  const blocked = !!todo;

  async function finish() {
    setBusy(true); setError("");
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // Each typed allergy is saved with the word "allergy", so the server blocks it as one; the
      // ones among the 14 EU allergens are sent as those too.
      const typed = [...allergy.words.map((x) => `${x} allergy`), ...a.typed];
      const answers = { ...a, lunch: a.lunches.length ? "home" : "out", share: a.share ?? 0, minutes: a.minutes ?? 30, feel: a.feel ?? 1, typed, allergies: allergy.keys, tz };
      const out = await call<{ chef: { key: string; name: string }; status: string }>("assess", { answers });
      clearDraft();
      onChef(out.chef);
      await feed.patch({ assessed: true, chef: out.chef.key, status: out.status, setup: false });
    } catch (e: any) { setError(e?.message ?? "That didn't save. Try again."); }
    setBusy(false);
  }
  const next = () => { if (blocked) return; go(); };
  const go = () => { if (busy) return; setBack(false); if (step === 7) addTyped(); if (step < LAST) setStep(step + 1); else finish(); };
  const addTyped = () => { const v = draft.trim(); if (v && !a.typed.includes(v)) set({ typed: [...a.typed, v] }); setDraft(""); };

  return (
    <ScrollView ref={page} style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <View style={[s.band, { height: BAND[step - 1] }]} />
      <View style={[s.column, { flex: 1, paddingTop: 52, gap: 14 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={step === 1 && onClose ? "Close" : "Back"} disabled={step === 1 && !onClose} onPress={() => (step === 1 ? onClose?.() : setStep(step - 1))} style={{ padding: 4, opacity: step === 1 && !onClose ? 0.3 : 1 }}>
            <Ic d={PATH.back} px={22} tone={C.mint} w={2.2} />
          </Pressable>
          <View style={s.track}><View style={[s.trackFill, { width: `${Math.round((step / LAST) * 100)}%` as any }]} /></View>
          {step === 7 ? <View style={{ minWidth: 28 }} /> : <Pressable accessibilityRole="button" onPress={go} style={TAP}><Text style={{ color: C.mint, fontFamily: font.bodyBold, fontSize: 14 }}>Skip</Text></Pressable>}
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.eyebrow}>{step} of {LAST} · {m[0]}</Text>
          <Text style={s.h1}>{m[1]}</Text>
          {!!m[2] && <Text style={s.sub}>{m[2]}</Text>}
          {back && <Text accessibilityLiveRegion="polite" style={[s.sub, { color: C.mint, fontFamily: font.bodyBold }]}>{step === 7 ? "Welcome back. Please answer these again." : "Welcome back. Your answers are still here."}</Text>}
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
            <Days title="Lunch, at home or packed" days={a.lunches} set={(d) => set({ lunches: d })} />
            <View style={s.divider} />
            <Days title="Dinner" days={a.evenings} set={(d) => set({ evenings: d })} />
          </View>
        )}

        {step === 3 && (
          <View style={{ gap: 10 }}>
            {TIMES.map((t) => {
              const on = a.minutes === t.m;
              return (
                <Pressable key={t.m} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ minutes: t.m })} style={[s.card, { gap: 8, padding: 14, borderWidth: 2, borderColor: on ? C.green : C.white }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Text style={[s.timeBig, { flex: 1 }]}>{t.label}</Text>
                    <View style={{ flexDirection: "row" }}>
                      {t.pics.map((k, i) => <Image key={k} source={dish(k)} style={[s.pic, { marginLeft: i ? -12 : 0 }]} accessibilityIgnoresInvertColors />)}
                    </View>
                    <Dot on={on} />
                  </View>
                  <Text style={[s.muted, { fontSize: 13.5, borderTopWidth: 1, borderTopColor: "#EEF3F0", paddingTop: 8 }]}>{t.dishes}</Text>
                </Pressable>
              );
            })}
            <Text style={[s.q, { marginTop: 6 }]}>And how do you feel about cooking?</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {["Keep it simple", "I'm comfortable", "I love it"].map((l, i) => (
                <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: a.feel === i }} onPress={() => set({ feel: i })}
                  style={[s.chip, { flex: 1 }, a.feel === i && { backgroundColor: C.forest, borderColor: C.forest }]}>
                  <Text style={[s.chipText, a.feel === i && { color: C.white }]}>{l}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {step === 4 && (
          <View style={s.grid2}>
            {TOOLS.map(([k, l]) => {
              const on = a.tools.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set({ tools: toggle(a.tools, k) as string[] })}
                  style={[s.tool, { borderColor: on ? C.green : C.white }]}>
                  <Ic d={TOOL_ICON[k]} px={26} w={1.8} />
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
                  <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={l} onPress={() => set({ basics: toggle(a.basics, k) as string[] })}
                    style={[s.basic, { borderColor: on ? C.green : "#E3EAE6" }]}>
                    <Image source={src} style={{ width: "100%", height: 56 }} resizeMode="cover" />
                    <Text numberOfLines={1} style={[s.basicText, { backgroundColor: on ? C.soft : C.white }]}>{l}</Text>
                    {on && <View style={[s.badgeTick, { top: 5, right: 5, borderWidth: 2, borderColor: C.white }]}><Text style={s.tick}>✓</Text></View>}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 4, marginTop: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => set({ basics: BASICS.map((b) => b[0]) })} style={TAP}><Text style={s.linkText}>I have all of these</Text></Pressable>
            </View>
          </View>
        )}

        {step === 6 && (
          <View style={s.grid2}>
            {CUISINES.map(([k, l, pic]) => {
              const on = a.cuisines.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={l} onPress={() => set({ cuisines: toggle(a.cuisines, k) as string[] })}
                  style={[s.cuisine, { borderColor: on ? C.mint : "transparent" }]}>
                  <Image source={dish(pic)} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <View style={[s.shade, web({ backgroundImage: "linear-gradient(180deg, rgba(8,24,16,0) 35%, rgba(8,24,16,0.88) 100%)" })]} />
                  <View style={[s.pill, { backgroundColor: on ? C.mint : "rgba(8,24,16,0.62)" }]}><Text style={[s.pillText, { color: on ? C.forest : C.white }]}>{on ? "Love it" : "+ Add"}</Text></View>
                  <View style={{ position: "absolute", left: 12, right: 10, bottom: 10 }}>
                    <Text style={s.cuisineName}>{l}</Text>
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
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: a.diet === k }} onPress={() => set({ diet: k })}
                  style={[s.diet, { borderColor: a.diet === k ? C.green : C.line, backgroundColor: a.diet === k ? C.soft : C.white }]}>
                  <Ic d={DIET_ICON[k]} /><Text style={[s.dietText, { flex: 1 }]}>{l}</Text><Dot on={a.diet === k} />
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
            <View style={s.grid2}>
              {DISLIKES.map(([k, l]) => (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: a.dislikes.includes(k) }} onPress={() => set({ dislikes: toggle(a.dislikes, k) as string[] })} style={[s.checkRow, { flexGrow: 1, flexBasis: "45%" }]}>
                  <Check on={a.dislikes.includes(k)} /><Text style={s.checkText}>{l}</Text>
                </Pressable>
              ))}
            </View>
            {a.dislikes.includes("spicy") && (
              <View style={s.segment} accessibilityRole="radiogroup" accessibilityLabel="Spicy food">
                {([["never", "Never spicy"], ["little", "A little is fine"]] as const).map(([k, l]) => (
                  <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: a.spicy === k }} onPress={() => set({ spicy: k })} style={[s.segItem, a.spicy === k && { backgroundColor: C.forest }]}><Text style={[s.segText, a.spicy === k && { color: C.white }]}>{l}</Text></Pressable>
                ))}
              </View>
            )}
            <View style={s.divider} />
            <Text style={s.label}>Allergies or intolerances?</Text>
            <View style={s.segment}>
              {["No", "Yes"].map((l, i) => {
                const on = allergySaid && (i === 1) === a.allergic;
                return <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { setAllergySaid(true); set({ allergic: i === 1 }); }} style={[s.segItem, on && { backgroundColor: C.forest }]}><Text style={[s.segText, on && { color: C.white }]}>{l}</Text></Pressable>;
              })}
            </View>
            {a.allergic && (
              <View style={{ gap: 8 }}>
                <TextInput value={allergyText} onChangeText={setAllergyText} accessibilityLabel="What are you allergic to?" placeholder="e.g. peanuts, milk, kiwi" placeholderTextColor={C.faint} maxLength={300} multiline style={[s.input, { height: 76, paddingTop: 12, textAlignVertical: "top" }]} />
                <Text accessibilityLiveRegion="polite" style={[s.muted, allergy.labels.length > 0 && { color: C.text }]}>
                  {allergy.labels.length ? <>Pronto will leave out: <Text style={{ fontFamily: font.bodyBold }}>{allergy.labels.join(", ")}</Text></> : " "}
                </Text>
              </View>
            )}
            {healthSet && (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: a.health_consent }} onPress={() => set({ health_consent: !a.health_consent })} style={[s.checkRow, { backgroundColor: C.soft, borderRadius: 14, padding: 10 }]}>
                <Check on={a.health_consent} />
                <Text style={[s.checkText, { fontSize: 13.5 }]}>Tavola may keep my diet and allergies, encrypted, only to leave those foods out.</Text>
              </Pressable>
            )}
          </View>
        )}

        {step === 8 && (
          <View style={{ gap: 10 }}>
            {GOALS.map(([k, l]) => {
              const on = a.goals.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set({ goals: toggle(a.goals, k, 2) as string[] })}
                  style={[s.card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderWidth: 2, borderColor: on ? C.green : C.white }]}>
                  <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? C.green : "#F1F6F2" }}><Ic d={GOAL_ICON[k]} px={22} tone={on ? C.white : C.green} /></View>
                  <View style={{ flex: 1 }}><Text style={s.goal}>{l}</Text></View>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={{ flexGrow: 1, minHeight: 12 }} />
        {!!error && <Text style={s.error}>{error}</Text>}
        <View accessibilityLiveRegion="polite">{!!todo && <Text style={s.todo}>{todo}</Text>}</View>
        <Btn label={busy ? "Saving…" : step === LAST ? "See what kind of chef you are" : "Next"} disabled={busy || blocked} onPress={next} style={{ marginBottom: 24 }} />
      </View>
    </ScrollView>
  );
}

// Small words are easy to miss: 44 high to tap, without moving anything on the screen.
const TAP = { minWidth: 44, minHeight: 44, marginVertical: -13, alignItems: "flex-end", justifyContent: "center" } as const;

// One meal, its seven days: all empty until tapped.
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function Days({ title, days, set }: { title: string; days: number[]; set: (d: number[]) => void }) {
  const all = days.length === 7;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={s.q}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${all ? "clear" : "every day"}`} hitSlop={10} onPress={() => set(all ? [] : [0, 1, 2, 3, 4, 5, 6])}><Text style={s.linkText}>{all ? "Clear" : "Every day"}</Text></Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 6, justifyContent: "space-between" }}>
        {WEEK.map((d, i) => {
          const on = days.includes(i);
          return (
            <Pressable key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${title}, ${d}`}
              onPress={() => set(toggle(days, i) as number[])} style={[s.day, on ? { backgroundColor: C.forest, borderColor: C.forest } : null]}>
              <Text style={[s.dayText, on && { color: C.white }]}>{d[0]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Option({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress}
      style={[s.option, { borderColor: on ? C.green : C.line, backgroundColor: on ? C.soft : C.white }]}>
      <Text style={s.optionText}>{label}</Text><Dot on={on} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- chef type (A8 v2)
function ChefPoster({ chef, approved, onDone }: { chef: { key: string; name: string }; approved: boolean; onDone: () => void }) {
  const words = chef.name.replace(/ Chef$/, "").replace(/^The /, "").split(" ");
  const lines = ["The", ...words.flatMap((w) => (w === "Globetrotting" ? ["Globe‑", "trotting"] : w === "All-rounder" ? ["All‑", "rounder"] : [w]))];
  async function share() {
    const text = `I'm ${chef.name} on Tavola. Which one are you?`;
    try { if ((navigator as any).share) await (navigator as any).share({ text }); else await navigator.clipboard?.writeText(text); } catch { /* */ }
  }
  // Sized to the space there is, browser bars included, so the button is always in reach (Martin, 28 Dec).
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const w = Math.min(box?.w ?? 390, 520); const h = box?.h ?? 700;
  const room = h - 52 - 24 - 104; // above "You're", its line, and the buttons with their margins
  const longest = Math.max(...lines.map((l) => l.length), 4);
  const big = Math.floor(Math.min(74, (w - 48) / (longest * 0.66), (room * 0.62) / (lines.length + 1) / 0.9));
  const titleH = big * 0.9 * (lines.length + 1);
  const art = Math.round(Math.max(110, Math.min(272, room - titleH + big * 0.9)));
  return (
    <View style={{ flex: 1, backgroundColor: C.mint, overflow: "hidden" }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMin slice" style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }} aria-hidden="true">
        <path d="M40 120 C 180 60, 330 140, 300 300 S 160 460, 250 560" fill="none" stroke="#0F2A1D" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
        <circle cx="40" cy="120" r="7" fill="#FF7A59" stroke="#0F2A1D" strokeWidth="3" /><circle cx="300" cy="300" r="7" fill="#F4C86C" stroke="#0F2A1D" strokeWidth="3" /><circle cx="330" cy="150" r="7" fill="#4FA6E8" stroke="#0F2A1D" strokeWidth="3" />
      </svg>
      <View style={[s.column, { flex: 1, paddingTop: 52, paddingHorizontal: 24, opacity: box ? 1 : 0 }]}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 15, lineHeight: 20, color: C.forest }}>You're</Text>
        <View accessibilityRole="header" accessibilityLabel={chef.name} style={{ marginTop: 4 }}>
          {[...lines, "Chef"].map((l, i) => <Text key={i} numberOfLines={1} style={[s.posterLine, { fontSize: big, lineHeight: big * 0.9, letterSpacing: big * -0.035 }, i === lines.length && { color: C.green }]}>{l.toUpperCase()}</Text>)}
        </View>
        {/* Drawn once the space is measured: starting at the wrong size would cut its move. */}
        {box && <View pointerEvents="none" style={{ position: "absolute", right: 4, bottom: 98 }}><ChefCharacter chefKey={chef.key} name="Your chef character" width={Math.round(art * 220 / 240)} height={art} from={400} /></View>}
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Share with friends" onPress={share} style={s.shareBtn}><Ic d={PATH.share} px={22} tone={C.forest} /></Pressable>
          <Btn label={approved ? "Let's fill your kitchen" : "Done"} onPress={onDone} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- notifications ask (shared)
// The whole page of design 14, used while waiting for Martin and once after joining with an invite.
function NotifyAsk({ pill, title, notNow, onDone }: { pill?: string; title: string; notNow: string; onDone: () => void }) {
  const feed = useFeed();
  const { state: st, turnOn, busy, failed, sheet } = usePush(feed.status);
  const [steps, setSteps] = useState(false);
  const reasons: [string, string][] = [[PATH.clock, "Know the day before food goes off"], [PATH.pot, "Dinner ideas from what you have"], [PATH.quiet, "At most 3 a day, never at night"]];
  return (
    <Screen>
      {!!pill && <View style={s.waitPill}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#F28C38" }} /><Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.green }}>{pill}</Text></View>}
      <Text accessibilityRole="header" style={s.h1dark}>{title}</Text>
      <View style={{ paddingTop: 26, marginTop: 2 }}>
        <View style={{ position: "absolute", left: 14, right: 14, top: 0, height: 64, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.55)" }} />
        <View style={{ position: "absolute", left: 6, right: 6, top: 12, height: 70, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.8)" }} />
        <View style={[s.card, { flexDirection: "row", gap: 12, paddingVertical: 12, paddingHorizontal: 14 }]}>
          <Image source={require("../../assets/pronto-face.png")} style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: C.leaf }} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: C.text, fontFamily: font.bodyBold, fontSize: 12 }}>Tavola</Text><Text style={{ color: C.faint, fontFamily: font.body, fontSize: 12 }}>now</Text></View>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 14.5, color: C.text }}>Your spinach goes off tomorrow</Text>
            <Text style={[s.muted, { fontSize: 13.5 }]}>Spinach omelette tonight?</Text>
          </View>
        </View>
      </View>
      <View style={{ gap: 12 }}>
        {reasons.map(([d, b]) => <View key={b} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><IcBox d={d} /><Text style={{ flex: 1, fontFamily: font.bodyBold, fontSize: 15, lineHeight: 20, color: C.text }}>{b}</Text></View>)}
      </View>
      {steps && <Text style={s.todo}>On iPhone, first add Tavola to your Home Screen: Share, then Add to Home Screen.</Text>}
      {failed && <Text style={s.error}>That didn't work. Try again.</Text>}
      {sheet}
      {st === "unsupported" && <Text style={s.muted}>This browser can't show notifications. On Android, use Chrome.</Text>}
      <View style={{ flexGrow: 1 }} />
      {st === "on" ? <View accessibilityRole="text" style={s.isOn}><Ic d={PATH.tick} px={18} w={2.6} /><Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: C.green }}>Notifications are on</Text></View>
        : (st === "offer" || st === "blocked" || (st === "iphone" && !steps)) && <Btn kind="green" disabled={busy} label={busy ? "Turning on…" : "Turn on notifications"} onPress={() => (st === "iphone" ? setSteps(true) : turnOn())} />}
      <Pressable accessibilityRole="button" onPress={onDone} style={{ height: 40, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.muted }}>{st === "on" ? "Got it" : notNow}</Text></Pressable>
    </Screen>
  );
}

// 14. No invite: waiting for Martin.
function Waiting() {
  const feed = useFeed();
  const [seen, setSeen] = useState(false);
  const { state: st, turnOn, busy, failed, sheet } = usePush(`${feed.status}${seen}`);
  // Check every minute whether Martin let them in.
  useEffect(() => { const t = setInterval(() => feed.refresh().catch(() => {}), 60_000); return () => clearInterval(t); }, []);
  if (seen) return (
    <Screen>
      <View style={s.waitPill}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#F28C38" }} /><Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.green }}>Waiting for Martin, usually a few hours</Text></View>
      <Text accessibilityRole="header" style={s.h1dark}>You're on the list</Text>
      <Text style={s.lead}>Keep your next supermarket receipt. You'll need it.</Text>
      <View style={{ flexGrow: 1 }} />
      <Btn kind="green" label={feed.busy ? "Checking…" : "Check now"} disabled={!!feed.busy} onPress={() => feed.refresh().catch(() => {})} />
      {sheet}
      {failed && <Text style={[s.error, { textAlign: "center" }]}>That didn't work. Try again.</Text>}
      {st === "on" ? <View accessibilityRole="text" style={s.isOn}><Ic d={PATH.tick} px={18} w={2.6} /><Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: C.green }}>Notifications are on</Text></View>
        : (st === "offer" || st === "blocked" || st === "iphone") && <Btn kind="quiet" disabled={busy} label={busy ? "Turning on…" : "Turn on notifications"} onPress={() => (st === "iphone" ? setSeen(false) : turnOn())} />}
    </Screen>
  );
  return <NotifyAsk pill="Waiting for Martin, usually a few hours" title="Don't miss the moment you're in" notNow="Not now, I'll check back" onDone={() => setSeen(true)} />;
}

// ---------------------------------------------------------------- 15. Fill your kitchen (Martin, 23 Dec: receipt first)
function FillKitchen({ onDone }: { onDone: () => void }) {
  const feed = useFeed();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(true);
  const [st, setSt] = useState<State>("hidden");
  useEffect(() => { currentState().then(setSt).catch(() => {}); }, []);
  if (ask && st === "offer") return <NotifyAsk title="One tap so nothing goes off" notNow="Not now" onDone={() => setAsk(false)} />;
  const go = (to: string) => { onDone(); setTimeout(() => router.navigate(to as any), 50); };
  // No receipt at hand: example foods, then the Kitchen they fill (16).
  async function examples() {
    setBusy(true); setError("");
    try { await feed.exampleKitchen(); onDone(); } catch (e: any) { setError(e?.message ?? "That didn't work. Try again."); }
    setBusy(false);
  }
  return (
    <Screen>
      <Steps at={1} />
      <Text accessibilityRole="header" style={[s.h1dark, { marginTop: 6 }]}>Let's fill your kitchen</Text>
      <View style={[s.card, { borderWidth: 2, borderColor: C.green, gap: 10 }]}>
        <Text style={s.cardTitle}>One photo of a supermarket receipt</Text>
        <Btn kind="green" icon={PATH.camera} label="Snap a receipt" onPress={() => go("/receipt")} style={{ height: 52, marginTop: 4 }} />
      </View>
      <View style={{ flexGrow: 1 }} />
      {!!error && <Text style={[s.error, { textAlign: "center" }]}>{error}</Text>}
      {!open ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} onPress={() => setOpen(true)} style={s.tryPill}><Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.green }}>No receipt? Try it now</Text><Ic d={PATH.down} px={16} w={2.4} /></Pressable>
      ) : (
        <View style={[s.card, { gap: 8 }]}>
          <Text style={[s.cardTitle, { fontSize: 18 }]}>Tell Pronto a few foods you have</Text>
          <Pressable accessibilityRole="button" onPress={() => go("/pronto")} style={{ height: 40, justifyContent: "center" }}><Text style={s.linkText}>Tell Pronto what's in my fridge →</Text></Pressable>
        </View>
      )}
      <Pressable accessibilityRole="button" disabled={busy} onPress={examples} style={{ height: 40, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.muted }}>{busy ? "Filling an example kitchen…" : "See an example first"}</Text></Pressable>
    </Screen>
  );
}

// While the first receipt is read and checked, look for the foods it adds: they open the Kitchen reveal.
export function FirstFoodsWatch() {
  const feed = useFeed();
  const w = useFirstWin();
  useEffect(() => { if (w === "receipt") feed.loadKitchen().catch(() => {}); }, [w, feed.items.length]);
  return null;
}

// ---------------------------------------------------------------- 16. Your kitchen
const whenText = (d: number) => (d <= 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`);
const whenTone = (d: number) => (d <= 1 ? "#B42318" : d <= 3 ? "#8A5300" : C.green);
function Reveal() {
  const feed = useFeed();
  const d = useDishes();
  const [openId, setOpenId] = useState<string | null>(null);
  const [cooking, setCooking] = useState(false); // asked for dishes: something to learn meanwhile
  const [ready, setReady] = useState(false);
  const items: Item[] = feed.kitchen ?? [];
  const soon = items.filter((i) => i.storage !== "freezer" && i.days_left !== null && i.days_left >= 0).sort((x, y) => x.days_left! - y.days_left!);
  const strip = [...soon, ...items.filter((i) => !soon.includes(i))];
  const fits = strip.length > 6 ? 5 : 6;
  const open = items.find((i) => i.id === openId) ?? null;
  const place = (i: Item) => [i.storage === "fridge" ? "Fridge" : i.storage === "counter" ? "Counter" : i.storage === "pantry" ? "Cupboard" : "", i.units != null ? `${i.units} left` : i.packs > 1 ? `${i.packs} packs` : ""].filter(Boolean).join(" · ");
  async function cook() {
    setCooking(true); setReady(false);
    try { await d.ask({ when: "tonight", mood: "any" }); setReady(true); } catch { /* the reason shows above the button */ }
  }
  if (cooking) return <WhileCooking ready={ready} error={d.busy || d.asking ? "" : d.error || d.askError} onRetry={cook} />;
  return (
    <Screen>
      <Steps at={2} />
      {items.some((i) => i.example) && <View style={s.demoPill}><Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: "#6B3206" }}>Example kitchen, not your food</Text></View>}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 6 }}>
        <Text style={{ fontFamily: font.display, fontSize: 64, lineHeight: 60, color: C.green }}>{items.length}</Text>
        <Text accessibilityRole="header" style={[s.h1dark, { flex: 1, fontSize: 26, lineHeight: 28 }]}>{items.some((i) => i.example) ? "foods to try Tavola with" : `${items.length === 1 ? "food is" : "foods are"} now in your kitchen`}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {strip.slice(0, fits).map((i) => <View key={i.id} style={s.stripPic}><FoodPic item={i} px={48} r={12} /></View>)}
        {strip.length > fits && <View style={[s.stripPic, { width: 52, height: 52, alignItems: "center", justifyContent: "center" }]}><Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.green }}>+{strip.length - fits}</Text></View>}
      </View>
      {soon.length > 0 && (
        <View style={[s.card, { paddingVertical: 6, paddingHorizontal: 16, gap: 0 }]}>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.muted, paddingTop: 10, paddingBottom: 6 }}>Use soon</Text>
          {soon.slice(0, 4).map((i) => (
            <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.name}, ${whenText(i.days_left!)}. Set its date`} onPress={() => setOpenId(i.id)} style={s.soonRow}>
              <FoodPic item={i} px={44} r={12} />
              <View style={{ flex: 1, gap: 2 }}><Text numberOfLines={1} style={{ fontFamily: font.bodyBold, fontSize: 16, color: C.text }}>{i.name}</Text>{!!place(i) && <Text style={[s.muted, { fontSize: 13 }]}>{place(i)}</Text>}</View>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: whenTone(i.days_left!) }} />
              <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: whenTone(i.days_left!) }}>{whenText(i.days_left!)}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {!items.some((i) => i.example) && <Text style={[s.muted, { fontSize: 13, paddingHorizontal: 4 }]}>Dates are estimates. Tap a food to set the real one.</Text>}
      <View style={{ flexGrow: 1 }} />
      <Btn kind="green" label="What can I cook tonight?" onPress={cook} />
      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpenId(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} accessibilityLabel="Close" onPress={() => setOpenId(null)} />
        {open && <FoodSheet key={open.id} item={open} busy={!!feed.busy} onClose={() => setOpenId(null)}
          onDate={(day) => { feed.setDate(open, day).then(() => feed.loadKitchen()).catch(() => {}); }}
          onChange={(what) => { setOpenId(null); feed.change(open, what).then(() => feed.loadKitchen()).catch(() => {}); }}
          onCount={(n) => { feed.setCount(open, n).then(() => { if (n === 0) setOpenId(null); return feed.loadKitchen(); }).catch(() => {}); }}
          onCook={() => { setOpenId(null); cook(); }} />}
      </Modal>
    </Screen>
  );
}

// ---------------------------------------------------------------- 16b. While Pronto picks the first dishes (about 20 s)
// Three things to learn, at the person's own pace (Martin, 28 Dec). Nothing jumps: when the dishes
// are there, a notification drops in and the button lights up. It teaches what "Meet Pronto" and
// Report did, so those don't come again afterwards.
const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
function WhileCooking({ ready, error, onRetry }: { ready: boolean; error: string; onRetry: () => void }) {
  const feed = useFeed();
  const [at, setAt] = useState(0);
  const bar = useRef(new Animated.Value(0)).current;
  const drop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (error) return bar.setValue(0);
    // Usually about 20 seconds; the bar waits near the end if it takes longer.
    const a = Animated.timing(bar, { toValue: ready ? 1 : 0.92, duration: ready ? 300 : 22_000, useNativeDriver: false });
    a.start();
    if (ready) Animated.timing(drop, { toValue: 1, duration: calm() ? 0 : 420, useNativeDriver: false }).start();
    return () => a.stop();
  }, [ready, !!error]);
  const see = () => { feed.tourDone(3).catch(() => {}); setFirstWin("1"); setTimeout(() => router.navigate("/dishes"), 50); };
  const last = at === 2;
  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <Steps at={3} />
        <View style={{ gap: 8, marginTop: 6 }} accessibilityLiveRegion="polite">
          <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.green }}>{error ? "No dishes yet" : ready ? "Your dishes are ready" : "Pronto is choosing your dishes…"}</Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: "#D5E3DA", overflow: "hidden" }}><Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: C.green, width: bar.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} /></View>
        </View>
        <Text accessibilityRole="header" style={[s.h1dark, { marginTop: 10 }]}>{["Talk to Pronto like a friend", "Cook one step at a time", "Something off? Tell us"][at]}</Text>
        {at === 0 && (
          <View style={[s.card, { gap: 10 }]}>
            <Image source={require("../../assets/pronto-face.png")} style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: C.leaf }} accessibilityIgnoresInvertColors />
            {["I ate the chicken, the rice is half gone", "Something quick with eggs?", "I'm away this weekend"].map((q) => <View key={q} style={s.saying}><Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 21, color: "#0B4A30" }}>“{q}”</Text></View>)}
          </View>
        )}
        {at === 1 && (
          <View style={[s.card, { padding: 0, gap: 0, overflow: "hidden" }]}>
            <Image source={dish("risotto_milanese")} style={{ width: "100%", height: 170 }} resizeMode="cover" accessibilityIgnoresInvertColors />
            <View style={{ padding: 16, gap: 10 }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: C.muted }}>In the pan · low heat</Text>
              <Text style={s.cardTitle}>Toast the rice</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderRadius: 999, backgroundColor: C.forest, paddingVertical: 9, paddingHorizontal: 14 }}><Ic d={PATH.clock} px={18} tone={C.mint} /><Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.white }}>2:00</Text></View>
            </View>
          </View>
        )}
        {at === 2 && (
          <>
            <View style={[s.card, { paddingVertical: 6, paddingHorizontal: 16, gap: 0 }]}>
              {CASES.map(([d, l], i) => <View key={l} style={[s.soonRow, !i && { borderTopWidth: 0 }]}><IcBox d={d} /><Text style={{ flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: C.text }}>{l}</Text></View>)}
            </View>
            <Text style={s.lead}>Find <Text style={{ fontFamily: font.bodyBold }}>Report</Text> in the menu. We usually fix it overnight.</Text>
          </>
        )}
        <View style={{ flexGrow: 1 }} />
        <View style={{ flexDirection: "row", justifyContent: "center" }}>
          {[0, 1, 2].map((i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Tip ${i + 1} of 3`} accessibilityState={{ selected: at === i }} onPress={() => setAt(i)} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><View style={{ width: at === i ? 20 : 8, height: 8, borderRadius: 4, backgroundColor: at === i ? C.green : "#CBD6D0" }} /></Pressable>)}
        </View>
        {!!error && <Text style={[s.error, { textAlign: "center" }]}>{error}</Text>}
        {error ? <><Btn kind="green" label="Try again" onPress={onRetry} /><Btn kind="quiet" label="Go to my kitchen" onPress={() => setFirstWin("report", "/fridge")} /></>
          : ready ? <Btn kind="green" label="See my dishes" onPress={see} />
          : <Btn kind="green" label={last ? "Almost ready…" : "Next"} disabled={last} onPress={() => setAt(at + 1)} />}
      </Screen>
      {ready && (
        <Animated.View style={{ position: "absolute", top: 10, left: 12, right: 12, alignItems: "center", opacity: drop, transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) }] }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Your dishes are ready. Tap to see them" onPress={see} style={s.arrived}>
            <Image source={require("../../assets/pronto-face.png")} style={{ width: 42, height: 42, borderRadius: 11, backgroundColor: C.leaf }} accessibilityIgnoresInvertColors />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.text }}>Your dishes are ready</Text><Text style={{ fontFamily: font.body, fontSize: 12, color: C.muted }}>now</Text></View>
              <Text style={[s.muted, { fontSize: 13.5 }]}>Tap to see them</Text>
            </View>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- 17. First dishes: "Meet Pronto" over the real dishes screen
export function MeetPronto() {
  const w = useFirstWin();
  const path = usePathname();
  if (w !== "dishes" || path !== "/dishes") return null;
  return (
    <View style={s.sheet} accessibilityRole="alert" accessibilityLabel="Meet Pronto">
      <View style={{ width: "100%", maxWidth: 520, alignSelf: "center", gap: 12 }}>
        <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "#E3EAE6" }} />
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Image source={require("../../assets/pronto-face.png")} style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: C.leaf }} />
          <View style={{ flex: 1, gap: 2 }}><Text style={s.cardTitle}>Meet Pronto</Text><Text style={[s.muted, { fontSize: 13.5 }]}>Talk to him like a friend.</Text></View>
        </View>
        <View style={{ gap: 6 }}>
          {["I ate the chicken, the rice is half gone", "Something quick with eggs?", "I'm away this weekend"].map((t) => <View key={t} style={s.saying}><Text style={{ fontFamily: font.body, fontSize: 14, color: "#0B4A30" }}>“{t}”</Text></View>)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable accessibilityRole="button" onPress={() => setFirstWin("report", "/dishes")} style={{ flex: 1, height: 52, borderRadius: 999, borderWidth: 1.5, borderColor: "#CBD6D0", alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.text }}>Got it</Text></Pressable>
          <Btn kind="green" label="Ask Pronto something" onPress={() => setFirstWin("report", "/pronto")} style={{ flex: 1.6, height: 52, paddingHorizontal: 8 }} />
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- 17b. Report
const CASES: [string, string][] = [
  [PATH.food, "A food is wrong or missing"], [PATH.date, "A date looks off"], [PATH.pot, "A dish idea doesn't fit"], [PATH.warn, "Something isn't working"],
];
function ReportIntro() {
  const feed = useFeed();
  const done = () => { const to = afterFirstRun(); feed.tourDone(3).catch(() => {}); setFirstWin("1"); setTimeout(() => router.navigate(to as any), 50); };
  return (
    <Screen>
      <View style={[s.card, { width: 56, height: 56, borderRadius: 18, padding: 0, alignItems: "center", justifyContent: "center" }]}><Ic d={PATH.flag} px={28} /></View>
      <Text accessibilityRole="header" style={[s.h1dark, { marginTop: 6 }]}>Pronto got something wrong? Tell us</Text>
      <Text style={s.lead}>We usually fix it overnight.</Text>
      <View style={[s.card, { paddingVertical: 6, paddingHorizontal: 16, gap: 0 }]}>
        {CASES.map(([d, t]) => <View key={t} style={s.soonRow}><IcBox d={d} /><View style={{ flex: 1, gap: 2 }}><Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: C.text }}>{t}</Text></View></View>)}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: C.leaf, paddingVertical: 12, paddingHorizontal: 14 }}>
        <Ic d={PATH.menu} w={2.2} /><Text style={{ flex: 1, fontFamily: font.body, fontSize: 14, lineHeight: 20, color: "#0B4A30" }}>Find <Text style={{ fontFamily: font.bodyBold }}>Report</Text> in the menu any time.</Text>
      </View>
      <View style={{ flexGrow: 1 }} />
      <Btn kind="green" label="Got it, let's cook" onPress={done} />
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
  link: { color: C.green, textDecorationLine: "underline", fontFamily: font.bodyBold },
  linkText: { fontFamily: font.bodyBold, fontSize: 14, color: C.green },
  error: { fontFamily: font.body, fontSize: 14, color: "#B42318" },
  isOn: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  inviteRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#E3EAE6" },
  inviteCode: { fontFamily: font.bodyBold, fontSize: 16, letterSpacing: 3, color: C.text },
  scale: { flexDirection: "row", justifyContent: "space-between", position: "relative", paddingHorizontal: 4 },
  scaleLine: { position: "absolute", left: "16%", right: "16%", top: 15, height: 2, backgroundColor: C.line },
  scaleItem: { alignItems: "center", gap: 6, width: "33%" },
  scaleDot: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: "#B9C9BF", backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  scaleText: { fontFamily: font.body, fontSize: 14, color: C.muted },
  helpCard: { backgroundColor: C.forest, borderRadius: 20, padding: 18, gap: 8 },
  demoPill: { alignSelf: "flex-start", borderRadius: 999, borderWidth: 1.5, borderColor: "#F28C38", backgroundColor: "#FFF4EA", paddingHorizontal: 12, paddingVertical: 6 },
  tryPill: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: "#CBD6D0", backgroundColor: C.white },
  stripPic: { borderRadius: 14, borderWidth: 2, borderColor: C.white, backgroundColor: C.white, shadowColor: "#0B4A30", shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  soonRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, borderTopWidth: 1, borderTopColor: "#EEF3F0", paddingVertical: 6 },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 60, backgroundColor: C.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 24, shadowColor: "#0B4A30", shadowOpacity: 0.18, shadowRadius: 30, shadowOffset: { width: 0, height: -10 } },
  arrived: { width: "100%", maxWidth: 496, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.white, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14, shadowColor: "#0B4A30", shadowOpacity: 0.28, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  saying: { alignSelf: "flex-start", maxWidth: "92%", borderRadius: 16, borderBottomLeftRadius: 4, backgroundColor: C.leaf, paddingVertical: 8, paddingHorizontal: 12 },
  helpPick: { minHeight: 50, borderRadius: 14, borderWidth: 1.5, borderColor: "#4B6B59", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  helpDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.mint, alignItems: "center", justifyContent: "center" },
  todo: { fontFamily: font.bodyBold, fontSize: 14, color: C.text, textAlign: "center" },
  helpPickText: { flex: 1, fontFamily: font.bodyBold, fontSize: 15.5, color: C.white },
  helpTitle: { fontFamily: font.display, fontSize: 19, color: C.white },
  helpText: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: C.sub },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  roundText: { fontSize: 24, color: C.text, fontFamily: font.bodyBold },
  big: { fontFamily: font.display, fontSize: 52, lineHeight: 56, color: C.text },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16 },
  optionText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  day: { flex: 1, height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  dayText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  timeBig: { fontFamily: font.display, fontSize: 22, color: C.text },
  pic: { width: 44, height: 44, borderRadius: 22, borderWidth: 2.5, borderColor: C.white },
  chip: { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, backgroundColor: C.white },
  chipText: { fontFamily: font.bodyBold, fontSize: 14, color: C.text, textAlign: "center" },
  grid2: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  grid3: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  tool: { width: "48.5%", height: 64, borderRadius: 18, borderWidth: 2, backgroundColor: C.white, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 12, paddingRight: 34, shadowColor: "#0B4A30", shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  toolText: { flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  badgeTick: { position: "absolute", right: 10, top: 21, width: 22, height: 22, borderRadius: 11, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  basic: { width: "32%", borderRadius: 14, borderWidth: 2, overflow: "hidden", backgroundColor: C.white },
  basicText: { height: 28, lineHeight: 28, textAlign: "center", fontFamily: font.bodyBold, fontSize: 13, color: C.text },
  cuisine: { width: "48.5%", height: 128, borderRadius: 20, borderWidth: 3, overflow: "hidden", backgroundColor: C.forest },
  shade: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  pill: { position: "absolute", top: 9, left: 9, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontFamily: font.bodyBold, fontSize: 12 },
  cuisineName: { fontFamily: font.display, fontSize: 16, lineHeight: 18, color: C.white },
  cuisineList: { fontFamily: font.body, fontSize: 11.5, color: "#E8F2EC" },
  diet: { width: "48.5%", height: 46, borderRadius: 14, borderWidth: 1.5, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10 },
  dietText: { fontFamily: font.bodyBold, fontSize: 14, color: C.text },
  tag: { borderRadius: 999, backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 7 },
  tagText: { fontFamily: font.bodyBold, fontSize: 13, color: C.green },
  segment: { flexDirection: "row", borderRadius: 14, borderWidth: 1.5, borderColor: C.line, overflow: "hidden" },
  segItem: { flex: 1, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  segText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  goal: { fontFamily: font.bodyBold, fontSize: 16, color: C.text },
  posterLine: { fontFamily: font.display, fontSize: 64, lineHeight: 58, color: C.forest, letterSpacing: -1 },
  shareBtn: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: C.forest, alignItems: "center", justifyContent: "center" },
  waitPill: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderRadius: 999, backgroundColor: C.white, paddingHorizontal: 12, paddingVertical: 7 },
});
