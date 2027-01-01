// Home (redesign, Martin 21 Nov, in the style of the Marriott app with
// Careem's round categories): a big food photo, a question ("What do you
// feel like eating tonight?"), when and a mood, then a few dishes from the
// person's kitchen as photo cards (dishes.tsx). The photo changes each time
// the app opens (Martin, 22 Nov).
import { newId, track } from "../lib/track";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, ImageBackground, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { call, SignedOut, supabase } from "../lib/api";
import { quickStart, useFeed } from "../lib/feed";
import { canTellCooked, thanksFor } from "../lib/cooked";
import { Ask, cookSession, lastAskFor, nothingNew, useBriefError, useCook, useDishes } from "../lib/dishes";
import { moodPhoto, useOpening } from "../lib/home-photos";
import { FoodPic } from "../lib/kitchen";
import { lateNight, nextMeals } from "../lib/next-meals";
import { seenUpTo, unseen } from "../lib/waiting";
import { Avatar, Busy, T, ring, ringRound } from "../lib/ui";
import { dishImages } from "../lib/DishPicture";
import { DateAsk, waitAsks, WaitDates } from "../lib/WaitDates";
import { RateMeal } from "../lib/RateMeal";
import { useKitchenAsksUp } from "../lib/KitchenAsks";
import { color, font, radius, size, space, web } from "../lib/theme";

const QUESTION: Record<Ask["when"], string> = {
  lunch_today: "What do you feel like for lunch today?",
  tonight: "What do you feel like eating tonight?",
  lunch: "What do you fancy for lunch tomorrow?",
  tomorrow: "What should we cook tomorrow night?",
};
const IDEAS = ["Something warm", "No oven", "High protein", "Under 20 min"];

// After midnight it's still the evening for the person.
const LATE_QUESTION: Partial<Record<Ask["when"], string>> = {
  lunch_today: "What do you fancy for lunch tomorrow?",
  tonight: "What should we cook tomorrow night?",
};
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Home() {
  const feed = useFeed();
  const d = useDishes();
  const asksUp = useKitchenAsksUp();
  const insets = useSafeAreaInsets();
  const { hero: HERO, opens } = useOpening();
  const WHEN = nextMeals(feed.settings?.meals ?? quickStart?.meals);
  // What they asked last time (still there after going back from the dishes).
  const last = lastAskFor();
  const [picked, setWhen] = useState<Ask["when"] | null>(last?.when ?? null);
  // The first of the next meals, unless you picked another that's still coming.
  const when = picked && WHEN.some(([k]) => k === picked) ? picked : WHEN[0][0];
  const [mood, setMood] = useState<Ask["mood"]>(last?.mood ?? "any");
  const [text, setText] = useState(last?.text ?? "");

  // "I cooked it" under today's dish, for whoever cooked without the step-by-step mode.
  const [thanks, setThanks] = useState("");
  const cookedIt = () => {
    const foods = d.dishes?.options.find((o) => o.n === d.dishes?.chosen)?.uses.map((u) => u.name) ?? [];
    setThanks(thanksFor("cooked", foods));
    d.finish("cooked").catch(() => setThanks(""));
  };

  // Loading failed (no connection): the old welcome screen, not a spinner forever.
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    feed.refresh().catch((e) => { if (e instanceof SignedOut) supabase.auth.signOut(); else setFailed(true); });
  }, []);
  useFocusEffect(useCallback(() => {
    feed.loadKitchen().catch(() => {});
    d.load().catch(() => {});
    return () => setThanks("");
  }, []));

  // Until the server answers, last visit's "approved" lets Home show at once.
  const approved = feed.status === "approved" || (!feed.status && !!quickStart);
  const items = feed.kitchen ?? [];
  // "Use first": what goes off soonest, as small pictures under the question.
  const soon = items.filter((i) => !i.avoid && i.storage !== "freezer" && i.days_left !== null && i.days_left >= 0 && i.days_left <= 3)
    .sort((a, b) => a.days_left! - b.days_left!).slice(0, 3);
  const session = useCook();
  const asks = unseen(feed.items, feed.kitchen?.length ?? null, seenUpTo()).length > 0;
  const ready = !!d.dishes?.options?.length && d.dishes.outcome !== "cooked";
  // The photo is tonight's top idea when there is one, with its name and time
  // on a label (Martin, 24 Nov, like the Marriott app); otherwise a new photo each visit.
  // No dish chosen yet: each opening shows the next idea, so the photo is new too (Martin, 28 Dec).
  // An idea with a photo goes first; with none, a photo of a meal and no dish named on it, never an empty plate
  // (Martin, 31 Dec).
  const shown = ready ? d.dishes!.options.filter((o) => o.photo) : [];
  const top = ready ? d.dishes!.options.find((o) => o.n === d.dishes!.chosen) ?? shown[opens % (shown.length || 1)] ?? d.dishes!.options[0] ?? null : null;
  // The same photo as on the ideas screen (Martin, 26 Dec), in the clear top part of the screen: those
  // photos are square, so filling the whole screen would blow them up.
  const [ownFailed, setOwnFailed] = useState<{ title: string; n: number } | null>(null);
  const tries = top?.photo ? dishImages(top).slice(0, -1) : [];
  const own = top ? tries[ownFailed?.title === top.title ? ownFailed.n : 0] ?? null : null;
  const hero = own ?? HERO;
  const cooking = !!session && session.sid === d.dishes?.id && d.dishes?.outcome !== "cooked";
  const settled = cooking || (ready && !!d.dishes!.chosen);
  const busy = !!(d.busy || d.asking);
  const custom = mood === "custom";

  // While the dishes load, a few pack dates (Martin, 16 Dec): shown only when
  // Pronto has foods whose date is still its guess. Never holds up the dishes.
  const [wait, setWait] = useState<{ foods: DateAsk[]; ready: boolean; error: string } | null>(null);
  const path = usePathname();
  useBriefError(d.error || d.askError, path === "/" && !wait, d.quiet, !d.error && d.askTold);
  const waitOpen = useRef(false);
  // Gone to another tab before the dishes came: they aren't pulled away, a banner tells them.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const go = async () => {
    if (busy) return;
    // An empty kitchen has no dishes: straight to the screen that says how to fill it.
    // Foods typed under "My way" can fill it, so those go on.
    if (feed.kitchen !== null && items.length === 0 && !(custom && text.trim())) return router.navigate("/dishes");
    // Pilot measurement: the request, how long until results, and leaving early.
    const job = newId(); const t0 = Date.now();
    let answered = false; // an empty list answers at once: no waiting screen after that
    track("dishes_requested", { job, attempt: "first" });
    let over = false; // questions that arrive after the dishes stay away
    waitAsks().then((foods) => {
      if (!over && here.current && foods.length && !waitOpen.current) { waitOpen.current = true; setWait({ foods, ready: false, error: "" }); }
    }).catch(() => {});
    try {
      await d.ask({ when, mood, ...(custom && text.trim() ? { text: text.trim() } : {}) }).finally(() => { over = true; });
      track("dishes_results_viewed", { job, elapsed_ms: Date.now() - t0, outcome: "ready" });
      if (!here.current) return;
      // No new dishes: straight to the ideas screen, which says why. Never "Your dishes are ready".
      if (nothingNew()) { closeWait(); router.navigate("/dishes"); }
      else if (waitOpen.current) setWait((w) => (w ? { ...w, ready: true } : w));
      else router.navigate("/dishes");
    } catch (e: any) {
      over = true;
      track("dishes_results_viewed", { job, elapsed_ms: Date.now() - t0, outcome: "error" });
      // The error shows below, and on the wait screen if it's open.
      setWait((w) => (w ? { ...w, error: e?.message ?? "Something went wrong. Try again." } : w));
    }
  };
  const closeWait = () => { waitOpen.current = false; setWait(null); };

  if (!feed.status && !failed && !quickStart) {
    // Still finding out who this is: the photo and a spinner, never the
    // welcome button, so someone already in lands on Home by themselves
    // (fix run 1 Dec, report 0f109fbb: "I can only press Continue with Pronto").
    return (
      <ImageBackground source={HERO} style={{ flex: 1 }} imageStyle={s.photo} resizeMode="cover">
        <View style={[s.scrim, { paddingTop: insets.top + space(14) }]}>
          <Busy label="Opening your kitchen…" />
        </View>
      </ImageBackground>
    );
  }

  if (!approved) {
    // Before someone is in (sign-up, setup), the chat leads the way.
    return (
      <ImageBackground source={HERO} style={{ flex: 1 }} imageStyle={s.photo} resizeMode="cover">
        <View style={[s.scrim, { paddingTop: insets.top + space(14) }]}>
          <Text style={s.hello}>Welcome to Tavola</Text>
          <Text style={s.question}>Your fridge, and what to cook from it.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.navigate("/pronto")} style={({ focused }: any) => [s.go, { marginTop: space(6) }, ring(focused)]}>
            <Text style={s.goText}>Continue with Pronto</Text>
          </Pressable>
        </View>
      </ImageBackground>
    );
  }

  return (
    // The photo fills the screen and stays put; only the content scrolls, and
    // only on a phone too small to fit it (Martin, 24 Nov: no scrolling into a
    // blown-up photo).
    <View style={{ flex: 1, backgroundColor: color.night, overflow: "hidden" }}>
      <Image source={hero} onError={own ? () => setOwnFailed((f) => ({ title: top!.title, n: (f?.title === top!.title ? f.n : 0) + 1 })) : undefined} style={[s.photo, own ? { height: "58%" } : null]} resizeMode="cover" accessibilityLabel={top && own ? `A photo of ${top.title.toLowerCase()}` : "A photo of fresh food"} />
      <View style={[s.shade, web({ backgroundImage: "linear-gradient(180deg, rgba(5,28,17,0.50) 0%, rgba(5,28,17,0.05) 18%, rgba(5,28,17,0.10) 38%, rgba(5,28,17,0.80) 55%, rgba(5,28,17,0.92) 100%)" })]} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <View style={[s.top, { paddingTop: insets.top + space(4) }]}>
          <Text style={s.brand}>Tavola</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Add a receipt" onPress={() => router.navigate("/receipt")}
              style={({ pressed, focused }: any) => [s.receipt, pressed && { opacity: 0.85 }, ringRound(focused)]}>
              <Text style={s.receiptPlus} importantForAccessibility="no">+</Text><Text style={s.receiptText}>Receipt</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={asks ? "Pronto has a question for you" : "Ask Pronto"} onPress={() => router.navigate("/pronto")}
              style={({ focused }: any) => [ringRound(focused)]}><Avatar size={44} />{asks && <View style={s.asks} />}</Pressable>
          </View>
        </View>
        {/* One thing at a time up here (Martin, 28 Dec): the idea in the photo, or, with no ideas yet,
            what to use first. Once a dish is chosen its own card below says it all. */}
        {!top && soon.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Use first: ${soon.map((i) => i.name).join(", ")}. Opens your kitchen.`}
            onPress={() => router.navigate("/fridge")} style={({ focused }: any) => [s.useFirst, ringRound(focused)]}>
            {soon.map((i) => <FoodPic key={i.id} item={i} px={26} r={8} />)}
            <Text style={s.useFirstText} numberOfLines={1}>Use first: {soon.map((i) => i.name.toLowerCase()).join(", ")}</Text>
          </Pressable>
        )}

        {top && !settled && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${d.dishes?.slot === "lunch" ? "Idea for lunch" : "Tonight's idea"}: ${top.title}, ${top.minutes} minutes. Opens the dishes.`}
            onPress={() => router.navigate("/dishes")} style={({ focused }: any) => [s.dishLabel, ringRound(focused)]}>
            <Text style={s.labelKind}>{own ? (d.dishes?.slot === "lunch" ? "IDEA FOR LUNCH" : "TONIGHT'S IDEA") : "READY FOR YOU"}</Text>
            <Text style={s.labelTitle} numberOfLines={1}>{own ? top.title : d.dishes?.slot === "lunch" ? "Your lunch ideas" : "Your dinner ideas"}</Text>
            <Text style={s.labelTime}>{own ? `◷ ${top.minutes} min` : ""}{d.dishes!.options.length > 1 ? `${own ? "  ·  " : ""}See all ${d.dishes!.options.length} ideas  ›` : own ? "" : "See it  ›"}</Text>
          </Pressable>
        )}

        <View style={s.bottom}>
          <Text style={s.hello}>{greeting()}{feed.name ? `, ${feed.name}` : ""}</Text>
          <Text style={s.question} accessibilityRole="header">{(lateNight() && LATE_QUESTION[when]) || QUESTION[when]}</Text>

          {settled && !busy && (
            <Pressable accessibilityRole="button" onPress={() => (cooking ? router.navigate({ pathname: "/cook", params: { n: String(session!.n) } }) : router.navigate("/dishes"))}
              style={({ focused }: any) => [s.readyCard, ring(focused)]}>
              <View style={{ flex: 1 }}>
                <Text style={s.readyTitle}>{cooking ? `Back to cooking · step ${session!.step + 1} of ${session!.steps}` : "Your dish for today"}</Text>
                <Text style={s.readySub} numberOfLines={1}>{cooking ? session!.title : d.dishes!.options.find((o) => o.n === d.dishes!.chosen)?.title}</Text>
              </View>
              <Text style={s.readyArrow}>›</Text>
            </Pressable>
          )}
          {ready && !busy && canTellCooked(d.dishes) && (
            <Pressable accessibilityRole="button" accessibilityHint="Pronto marks these foods as used" onPress={cookedIt}
              style={({ pressed, focused }: any) => [s.cookedIt, pressed && { opacity: 0.75 }, ringRound(focused)]}>
              <Text style={s.cookedItText}>✓  I cooked it</Text>
            </Pressable>
          )}
          {!!thanks && !busy && <View style={s.readyCard} accessibilityLiveRegion="polite"><Text style={[s.readySub, { flex: 1, fontSize: size.s, lineHeight: 21 }]}>{thanks}</Text></View>}

          <View style={s.panel}>
            <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="When">
              {WHEN.map(([k, label]) => (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: when === k }} accessibilityLabel={label.replace("\n", " ")} onPress={() => setWhen(k)}
                  style={({ focused }: any) => [s.segItem, when === k && s.segOn, ring(focused)]}>
                  <Text style={[s.segText, when === k && { color: color.onMint, fontFamily: font.bodyBold }]} numberOfLines={2}>{label}</Text>
                </Pressable>
              ))}
            </View>

            <View style={s.moods} accessibilityRole="radiogroup" accessibilityLabel="Mood">
              {([["any", "Anything"], ["quick", "Quick"], ["light", "Light"], ["custom", "My way"]] as [Ask["mood"], string][]).map(([k, label]) => (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: mood === k }} accessibilityLabel={k === "custom" ? "My way: tell Pronto how you feel" : label}
                  onPress={() => setMood(k)} style={({ focused }: any) => [s.mood, ringRound(focused)]}>
                  <View style={[s.ring, mood === k && { borderColor: color.mint }]}>
                    {k === "custom"
                      ? <View style={[s.circle, { backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" }]}><Text style={{ fontSize: 24, color: color.mint }}>✎</Text></View>
                      : <Image source={moodPhoto(k as "any" | "quick" | "light", when)} style={[s.circle, { backgroundColor: color.leaf }]} />}
                  </View>
                  <Text style={[s.moodText, mood === k && { fontFamily: font.bodyBold }]}>{label}</Text>
                </Pressable>
              ))}
            </View>

            {custom && (
              <View style={{ gap: space(2) }}>
                <Text style={s.label} nativeID="feel">Tell Pronto what you feel like</Text>
                <TextInput value={text} onChangeText={setText} multiline maxLength={300} accessibilityLabelledBy="feel" accessibilityLabel="Tell Pronto what you feel like"
                  placeholder="e.g. tired, something warm, no oven, for 3 people" placeholderTextColor={color.faint} style={s.input} />
                <View style={s.ideas}>
                  {IDEAS.map((t) => (
                    <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Add: ${t}`}
                      onPress={() => setText((v) => (v.trim() ? `${v.trim()}, ${t.toLowerCase()}` : t))}
                      style={({ focused }: any) => [s.idea, ringRound(focused)]}>
                      <Text style={s.ideaText}>+ {t}</Text>
                    </Pressable>
                  ))}
                </View>
                <T kind="small" style={{ color: color.faint }}>Your words go to Pronto to choose the dish and aren't stored.</T>
              </View>
            )}

            {busy ? <Busy label={d.busy || d.asking} on="cream" /> : (
              <Pressable accessibilityRole="button" disabled={custom && !text.trim()} onPress={go}
                style={({ pressed, focused }: any) => [s.go, (custom && !text.trim()) && { opacity: 0.45 }, pressed && { opacity: 0.85 }, ring(focused)]}>
                <Text style={s.goText}>{custom ? "Make me a dish" : ready ? "Show me new dishes" : "Show me dishes"}  →</Text>
              </Pressable>
            )}
            {!busy && !!(d.error || d.askError) && <T kind="small" style={{ color: color.danger }}>{d.error || d.askError}</T>}
            {items.length === 0 && feed.kitchen !== null && (
              <Pressable accessibilityRole="button" accessibilityLabel="Your kitchen is empty. Add your first receipt" onPress={() => router.navigate("/receipt")}
                style={({ pressed, focused }: any) => [s.emptyLine, pressed && { opacity: 0.8 }, ring(focused)]}>
                <Text style={s.emptyText}>Your kitchen is empty. <Text style={{ fontFamily: font.bodyBold, color: color.mint }}>Add a receipt  ›</Text></Text>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>
      {/* How was your last meal? Never on top of the tour, loading dishes or a meal being cooked. */}
      <RateMeal ready={feed.status === "approved" && !feed.tour && !asksUp && !busy && !wait && !(cooking && session?.timers.some((t) => t.endsAt))} cooking={cooking}
        onAnswer={() => { cookSession.end(); d.load().catch(() => {}); feed.loadKitchen().catch(() => {}); }} />
      <Modal visible={!!wait} animationType="slide" onRequestClose={closeWait}>
        {wait && <WaitDates foods={wait.foods} ready={wait.ready} error={wait.error}
          onSeeDishes={() => { track("feature_used", { feature: "wait_screen", result: "dishes" }); closeWait(); router.navigate("/dishes"); }} onClose={closeWait} />}
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  receipt: { minHeight: 44, borderRadius: 22, paddingLeft: 12, paddingRight: 16, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFFFFF" },
  asks: { position: "absolute", top: -1, right: -1, width: 15, height: 15, borderRadius: 8, backgroundColor: "#F28C38", borderWidth: 2, borderColor: "#FFFFFF" },
  receiptPlus: { fontFamily: font.bodyBold, fontSize: 20, lineHeight: 24, color: "#0F2A1D" },
  receiptText: { fontFamily: font.bodyBold, fontSize: 15, color: "#0F2A1D" },
  emptyLine: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  emptyText: { fontFamily: font.body, fontSize: size.s, color: color.muted, textAlign: "center" },
  // On a phone build (no CSS gradient), a plain shade keeps the white text readable.
  // Explicit size: on the web the photo otherwise takes its own pixel size
  // (1080 × 2340) and shows only a blown-up corner (the bug Martin saw, 24 Nov).
  photo: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  dishLabel: { alignSelf: "flex-start", marginLeft: space(5), marginTop: space(4), maxWidth: "80%", backgroundColor: "rgba(255,255,255,0.94)", borderRadius: radius.m, paddingVertical: space(2), paddingHorizontal: space(3) },
  labelKind: { fontFamily: font.bodyBold, fontSize: 11, letterSpacing: 0.8, color: color.mint },
  labelTitle: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text, marginTop: 1 },
  labelTime: { fontFamily: font.body, fontSize: size.xs, color: color.muted, marginTop: 1 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: Platform.OS === "web" ? "transparent" : "rgba(5,28,17,0.45)" },
  scrim: { flex: 1, padding: space(6), backgroundColor: "rgba(5,28,17,0.55)" },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(5) },
  brand: { fontFamily: font.display, fontSize: 24, color: "#FFFFFF", letterSpacing: -0.5 },
  useFirst: {
    alignSelf: "flex-start", marginLeft: space(5), marginTop: space(3), flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "rgba(255,255,255,0.94)", borderRadius: radius.pill, paddingVertical: 6, paddingLeft: 8, paddingRight: 12, maxWidth: "90%",
  },
  useFirstText: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.mint, marginLeft: 4, flexShrink: 1 },
  bottom: { marginTop: "auto", paddingHorizontal: space(4), paddingBottom: space(6), paddingTop: space(10), gap: space(3), width: "100%", maxWidth: 620, alignSelf: "center" },
  hello: { fontFamily: font.bodyBold, fontSize: size.s, color: "rgba(255,255,255,0.9)", paddingHorizontal: space(1) },
  question: { fontFamily: font.display, fontSize: 32, lineHeight: 37, color: "#FFFFFF", letterSpacing: -0.8, paddingHorizontal: space(1), textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 12 },
  readyCard: { flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: color.leaf, borderRadius: radius.l, paddingVertical: space(3), paddingHorizontal: space(4) },
  cookedIt: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: space(4), borderRadius: radius.pill, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.7)" },
  cookedItText: { fontFamily: font.bodyBold, fontSize: size.s, color: "#FFFFFF" },
  readyTitle: { fontFamily: font.bodyBold, fontSize: size.s, color: "#0B4A30" },
  readySub: { fontFamily: font.body, fontSize: size.xs, color: "#0B4A30", marginTop: 2 },
  readyArrow: { fontFamily: font.bodyBold, fontSize: 26, color: "#0B4A30" },
  panel: { backgroundColor: "#FFFFFF", borderRadius: radius.xl, padding: space(4), gap: space(4) },
  seg: { flexDirection: "row", gap: 4, backgroundColor: "#F1F6F3", borderRadius: radius.m, padding: 4 },
  segItem: { flex: 1, minHeight: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  segOn: { backgroundColor: color.mint },
  segText: { fontFamily: font.body, fontSize: size.xs, lineHeight: 16, color: "#3E4B44", textAlign: "center" },
  moods: { flexDirection: "row", justifyContent: "space-between" },
  mood: { alignItems: "center", gap: 6, flex: 1, minHeight: 44 },
  ring: { padding: 3, borderRadius: 34, borderWidth: 2.5, borderColor: "transparent" },
  circle: { width: 56, height: 56, borderRadius: 28 },
  moodText: { fontFamily: font.body, fontSize: size.xs, color: color.text },
  label: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text },
  input: {
    minHeight: 64, borderWidth: 1.5, borderColor: color.edgeStrong, borderRadius: radius.m, padding: space(3),
    fontFamily: font.body, fontSize: size.m, color: color.text, textAlignVertical: "top",
  },
  ideas: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  idea: { minHeight: 36, paddingHorizontal: space(3), borderRadius: radius.pill, borderWidth: 1.5, borderColor: "#CDEBD8", backgroundColor: "#F1FAF4", justifyContent: "center" },
  ideaText: { fontFamily: font.bodyBold, fontSize: size.xs, color: "#0B4A30" },
  go: { minHeight: 54, borderRadius: radius.pill, backgroundColor: color.mint, alignItems: "center", justifyContent: "center", paddingHorizontal: space(5) },
  goText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.onMint },
});

