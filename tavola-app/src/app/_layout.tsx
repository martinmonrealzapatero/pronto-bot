import { useEffect, useState } from "react";
import "../lib/arrival"; // first: it reads the address before it is cleaned
import { screenView, track } from "../lib/track";
import { setReportFrom } from "./report";
import { CookBar } from "../lib/CookBar";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Slot, router, usePathname } from "expo-router";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BricolageGrotesque_500Medium, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { call, devMode, supabase } from "../lib/api";
import { color, font, glow, size, space, radius } from "../lib/theme";
import SignIn from "../lib/sign-in";
import { hasLeft, useFeed } from "../lib/feed";
import { markBeenHere, startOver } from "../lib/reset";
import { Avatar, T, styles, ringRound } from "../lib/ui";
import { Tour } from "../lib/Tour";
import { KitchenAsks, openMealtimes } from "../lib/KitchenAsks";
import { FirstFoodsWatch, FirstKitchenBar, MeetPronto, Onboarding, captureInvite, useChefQuiz, useOnboarding } from "../lib/Onboarding";
import { useFirstWin } from "../lib/first-run";
import { noteScreen } from "../lib/back";
import { StreakBar, StreakCelebration } from "../lib/Streak";
import { rateIsOpen } from "../lib/RateMeal";
import { clearUntold, useCook, useDishes, useDishNews, useUntold, timeLeft } from "../lib/dishes";
import { showReadNote } from "../lib/reading";
import { DateAsk, WaitDates } from "../lib/WaitDates";
import { ProntoBubble } from "../lib/ProntoBubble";

// Redesign (Martin, 21 Nov): Home asks what you feel like eating and shows
// dishes; Kitchen holds the food (and Add a receipt); Pronto is the chat;
// Profile has the streak and settings. Martin, 22 Nov: the bar as in the
// mockup, a floating white pill with line icons, no emoji. Report is the
// tab again (Martin, 22 Nov: important for the pilot). Pronto has no tab since
// 28 Dec (Martin): he is help, not the way in. He opens from his face, which
// floats over every screen (ProntoBubble.tsx, 1 Jan), and from Profile, Help and feedback.
const TABS = [
  { href: "/", label: "Home", say: "Home: what to eat", icon: require("../../assets/tabs/home.png") },
  { href: "/fridge", label: "Kitchen", say: "Your kitchen", icon: require("../../assets/tabs/kitchen.png") },
  { href: "/profile", label: "Profile", say: "Your profile", icon: require("../../assets/tabs/profile.png") },
  { href: "/report", label: "Report", say: "Report a problem (during the pilot)", icon: require("../../assets/tabs/alert.png") },
] as const;
// Screens reached from a tab belong to it.
const HOME = ["/", "/dishes", "/dish", "/cook"];

function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingBottom: Math.max(insets.bottom, space(3)) }]}>
      <View style={[s.bar, glow.tabBar]} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = t.href === "/" ? HOME.includes(path) : path.startsWith(t.href);
          const tint = on ? "#0B4A30" : color.muted;
          return (
            <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.say} accessibilityState={{ selected: on }}
              onPress={() => { if (t.href === "/report") setReportFrom(path); router.navigate(t.href); }}
              style={({ focused }: any) => [s.tab, on && s.tabOn, ringRound(focused)]}>
              <Image source={t.icon} style={{ width: 22, height: 22, tintColor: tint }} importantForAccessibility="no" />
              <Text style={[s.tabText, { color: tint }, on && { fontFamily: font.bodyBold }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// After "Leave and delete my data": Pronto's confirmation, on a page with
// nothing else. The sign-in on this device is closed straight away.
function Goodbye({ text }: { text: string }) {
  useEffect(() => {
    if (!devMode) supabase.auth.signOut({ scope: "local" }).catch(() => {});
    // Opened again later (an iPhone keeps the app where it was): the start, as for anyone new.
    let away = false;
    const seen = () => { if (document.visibilityState === "hidden") away = true; else if (away) startOver(true); };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, []);
  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(20) }]}>
      <T kind="hero">Goodbye</T>
      <T style={{ marginTop: space(4) }}>{text}</T>
      <Pressable accessibilityRole="button" onPress={() => startOver(true)} style={({ focused }: any) => [{ marginTop: space(8), alignSelf: "flex-start", minHeight: 48, borderRadius: radius.btn, backgroundColor: color.mint, justifyContent: "center", paddingHorizontal: space(6) }, ringRound(focused)]}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" }}>Join again</Text>
      </Pressable>
    </ScrollView>
  );
}

export default function Root() {
  const feed = useFeed();
  const [loaded] = useFonts({ BricolageGrotesque_500Medium, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold, AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });
  const [signedIn, setSignedIn] = useState<boolean | null>(devMode ? true : null);
  // First run (23 Dec): join, assessment, chef type, fill your kitchen, or waiting for Martin.
  const onboarding = useOnboarding();
  // The chef questions opened from the profile lie over the app instead of replacing it.
  const quiz = useChefQuiz();
  // The last steps of the first run (Meet Pronto, Report) take the place of the old tour.
  const win = useFirstWin();
  useEffect(() => { captureInvite(); }, []);
  useEffect(() => { if (feed.status === "approved") markBeenHere(); }, [feed.status]);

  useEffect(() => {
    if (devMode) return;
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    // Signed out, or another account on this page: start from a clean page, so nothing of the
    // previous person stays on screen or in memory. After leaving, the goodbye page comes first.
    let who: string | null = null;
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      const now = session?.user.id ?? null;
      if (who && now !== who && !hasLeft()) return startOver(false);
      who = now ?? who;
      setSignedIn(!!session);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!loaded || signedIn === null) return <View style={{ flex: 1, backgroundColor: color.night }} />;
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: color.night }}>
        {feed.left ? (
          <Goodbye text={feed.left} />
        ) : signedIn && onboarding && !quiz ? (
          <Onboarding />
        ) : signedIn ? (
          <>
            <View style={{ flex: 1 }}><Slot /><ProntoBubble /></View>
            <DishNote />
            <CookedNote />
            <ReadNote />
            <ReceiptAsks />
            <KitchenAsks />
            <FirstKitchenBar />
            <CookBar />
            <StreakBarGate />
            <TabBar />
            {(win === "" || win === "1") && <Tour />}
            <FirstFoodsWatch />
            <MeetPronto />
            <StreakCelebrationGate />
            <Presence />
            {quiz && <View style={[StyleSheet.absoluteFill, { zIndex: 100, backgroundColor: color.night }]}><Onboarding /></View>}
          </>
        ) : (
          <SignIn />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: color.night, paddingTop: space(2), paddingHorizontal: space(4) },
  bar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-around", backgroundColor: "#FFFFFF",
    borderRadius: radius.l, minHeight: 68, paddingHorizontal: 6, width: "100%", maxWidth: 520, alignSelf: "center",
  },
  tab: { alignItems: "center", gap: 2, minHeight: 52, width: 58, flexShrink: 1, justifyContent: "center", borderRadius: radius.m, paddingHorizontal: space(1) },
  tabOn: { backgroundColor: color.leaf },
  tabText: { fontFamily: font.body, fontSize: 12 },
  note: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2), backgroundColor: color.leaf,
    borderRadius: radius.btn, minHeight: 48, paddingHorizontal: space(4), width: "100%", maxWidth: 520, alignSelf: "center",
  },
  top: { position: "absolute", left: 0, right: 0, zIndex: 50, paddingHorizontal: space(3) },
  topCard: { flexDirection: "row", alignItems: "center", backgroundColor: color.mint, borderRadius: radius.m, minHeight: 56, width: "100%", maxWidth: 520, alignSelf: "center" },
  topMain: { flex: 1, minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2), paddingLeft: space(5), borderRadius: radius.m },
  topText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF", flexShrink: 1 },
  topGo: { fontFamily: font.bodyBold, fontSize: 15, color: "#FFFFFF" },
  topClose: { width: 48, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: radius.m },
  topX: { fontFamily: font.body, fontSize: 24, lineHeight: 28, color: "#FFFFFF" },
  noteText: { fontFamily: font.body, fontSize: 15, color: "#0B4A30" },
});

// "Your dishes are ready", at the top of whatever screen they went to meanwhile (Martin, 28 Dec).
// Tapping it opens the dishes; seeing the dishes any other way clears it too.
const DISH_NOTE = {
  ready: ["Your dishes are ready", "See them  →"], none: ["No new dishes this time", "See why  →"], failed: ["Your dishes didn't come through", "Try again  →"],
} as const;
function DishNote() {
  const feed = useFeed();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const [news, seen] = useDishNews();
  // Home says itself what went wrong; the ideas screen shows the dishes.
  const shown = path === "/dishes" || (path === "/" && news === "failed");
  useEffect(() => { if (news && shown) seen(); }, [news, shown]);
  if (!news || shown || feed.tour) return null;
  const [text, go] = DISH_NOTE[news];
  return (
    <View style={[s.top, { top: insets.top + space(2) }]} pointerEvents="box-none" accessibilityLiveRegion="polite">
      <View style={[s.topCard, glow.tabBar]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${text}. ${go.replace(/\W+$/, "")}`}
          onPress={() => { track("feature_used", { feature: "dishes_banner", result: news }); seen(); router.navigate(news === "failed" ? "/" : "/dishes"); }}
          style={({ focused }: any) => [s.topMain, ringRound(focused)]}>
          <Text style={s.topText} numberOfLines={1}>{text}</Text>
          <Text style={s.topGo}>{go}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={seen} style={({ focused }: any) => [s.topClose, ringRound(focused)]}>
          <Text style={s.topX}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

// "I cooked it" shows as done at once (30 Dec); if it then didn't get through, this says so on
// whatever screen they are. The dish and cooking pages say it themselves, with the buttons back.
function CookedNote() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const d = useDishes();
  const untold = useUntold();
  const itself = path === "/cook" || path === "/dish";
  if (!untold || itself) return null;
  const again = () => { d.finish(untold.outcome, d.dishes?.options.find((o) => o.n === untold.n)).catch(() => {}); };
  return (
    <View style={[s.top, { top: insets.top + space(2) }]} pointerEvents="box-none" accessibilityLiveRegion="polite">
      <View style={[s.topCard, glow.tabBar]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Your meal wasn't saved. Try again" onPress={again} style={({ focused }: any) => [s.topMain, ringRound(focused)]}>
          <Text style={s.topText} numberOfLines={1}>Your meal wasn't saved</Text>
          <Text style={s.topGo}>Try again  →</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={clearUntold} style={({ focused }: any) => [s.topClose, ringRound(focused)]}>
          <Text style={s.topX}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

// "Your receipt is read": shown on any tab once Pronto has read a receipt the
// person sent and then left (fix run 29 Nov). Tapping it shows the answer.
// Opening the chat counts as seeing it, since the answer is there too.
function ReadNote() {
  const feed = useFeed();
  const path = usePathname();
  const read = feed.reading?.state === "done";
  const done = read || feed.reading?.state === "other";
  useEffect(() => { if (done && path === "/pronto") feed.readingSeen(); }, [done, path]);
  if (!showReadNote(feed.reading, path)) return null;
  return (
    <View style={s.wrap}>
      <Pressable accessibilityRole="button" accessibilityLabel={read ? "Your receipt is read. See the list" : "Pronto wrote about your receipt. See it"}
        onPress={() => router.navigate("/receipt")}
        style={({ focused }: any) => [s.note, ringRound(focused)]}>
        <Text style={s.noteText}>{read ? "Your receipt is read." : "Pronto wrote about your receipt."}</Text>
        <Text style={[s.noteText, { fontFamily: font.bodyBold }]}>{read ? "See the list →" : "See it →"}</Text>
      </Pressable>
    </View>
  );
}

// While a receipt is read (Martin, 24 Dec): a few quick questions about the food already in
// the kitchen, or about taste when there is nothing to ask, on the same screen as the one
// shown while dishes load. Never holds up the receipt; nothing to ask, nothing shown.
// Since 1 Jan 2027: once, their mealtimes instead (KitchenAsks.tsx), and with nothing to ask about the
// kitchen, two comparisons of dishes.
function ReceiptAsks() {
  const feed = useFeed();
  const path = usePathname();
  const state = feed.reading?.state;
  const [foods, setFoods] = useState<DateAsk[] | null>(null);
  useEffect(() => {
    // Their first receipt: the three kitchen questions instead (KitchenAsks.tsx).
    if (state !== "reading" || feed.tour || (feed.asks?.left.length && !feed.asks.later)) return;
    let here = true;
    call<{ foods: DateAsk[]; times?: boolean }>("receipt_asks", { pairs: true, times: true }).then((r) => {
      if (!here) return;
      if (r.times) { openMealtimes("receipt"); feed.kitchenAsks({ times_shown: true }).catch(() => {}); } else if (r.foods?.length) setFoods(r.foods);
    }).catch(() => {});
    return () => { here = false; };
  }, [state === "reading"]);
  if (!foods) return null;
  const close = () => { setFoods(null); feed.loadKitchen().catch(() => {}); };
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <WaitDates job="receipt" foods={foods} ready={state === "done"} error={state === "failed" ? "That receipt didn't go through. Go back to try again." : ""}
        note={state === "other" ? feed.reading?.why : undefined}
        onSeeDishes={() => { close(); if (path !== "/receipt" && path !== "/pronto") router.navigate("/receipt"); }} onClose={close} />
    </Modal>
  );
}

// The red streak bar above the tabs (Martin, 21 Dec), never stacked on the
// receipt note, a running cooking timer or the tour.
function StreakBarGate() {
  const feed = useFeed();
  const path = usePathname();
  const cook = useCook();
  const timer = !!cook?.timers.some((t) => t.endsAt);
  const blocked = feed.tour || showReadNote(feed.reading, path) || timer;
  return <StreakBar week={feed.week} weekOn={feed.weekOn} path={path} blocked={!!blocked} />;
}

// The streak celebration, anywhere in the app, but never on top of the tour.
function StreakCelebrationGate() {
  const feed = useFeed();
  const path = usePathname();
  return feed.tour ? null : <StreakCelebration week={feed.week} home={path === "/"} busy={rateIsOpen} />;
}

// Notifications (Martin, 17 Dec): opening the app clears Tavola's notifications
// from the phone, and the server learns which screen is open (its name only)
// so a reply or a read receipt doesn't notify someone already looking at it.
function screenName(path: string) {
  const n = path.replace(/^\//, "").split("/")[0];
  return /^[a-z]{1,20}$/.test(n) ? n : "home";
}
function clearNotifications() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.getRegistration().then((r) => r?.active?.postMessage("clear")).catch(() => {});
}
function Presence() {
  const path = usePathname();
  useEffect(() => { noteScreen(path); }, [path]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    screenView(screenName(path));
    // Opened from a notification (sw.js adds ?n=<kind>): counted once, then removed from the address.
    try {
      const u = new URL(location.href); const k = u.searchParams.get("n");
      if (k && /^[a-z]{1,10}$/.test(k)) { const w = u.searchParams.get("s"); track("message_opened", { kind: k, ...(w && /^[a-z0-9]{1,20}$/.test(w) ? { style: w } : {}) }); u.searchParams.delete("n"); u.searchParams.delete("s"); history.replaceState(history.state, "", u.toString()); }
    } catch { /* */ }
    const onShow = () => { if (document.visibilityState === "visible") { clearNotifications(); call("screen", { name: screenName(path) }).catch(() => {}); } };
    const onHide = () => { if (document.visibilityState === "hidden") call("screen", { name: "away" }).catch(() => {}); };
    onShow();
    document.addEventListener("visibilitychange", onShow);
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onShow); document.removeEventListener("visibilitychange", onHide); };
  }, [path]);
  return null;
}
