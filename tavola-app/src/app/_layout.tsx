import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Slot, router, usePathname } from "expo-router";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BricolageGrotesque_500Medium, BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { devMode, supabase } from "../lib/api";
import { color, font, glow, size, space } from "../lib/theme";
import SignIn from "../lib/sign-in";
import { useFeed } from "../lib/feed";
import { Avatar, T, styles, ring, ringRound } from "../lib/ui";
import { Tour } from "../lib/Tour";
import { StreakCelebration } from "../lib/Streak";
import { setReportFrom } from "./report";

// Three places, each "yours" (Martin, 17 November: it should feel personal),
// and a + in the middle to add a receipt from anywhere.
const TABS = [
  { href: "/", label: "My Pronto", say: "Chat with Pronto" },
  { href: "/fridge", label: "My fridge", say: "Your fridge" },
  { href: "/receipt", label: "Add receipt", say: "Add a receipt" },
  { href: "/profile", label: "My profile", say: "Your profile" },
  // During the pilot, reporting a problem has its own tab (Martin, 18 November).
  { href: "/report", label: "Report", say: "Report a problem" },
] as const;

function Icon({ href, on }: { href: string; on: boolean }) {
  if (href === "/") return <View style={{ opacity: on ? 1 : 0.7 }}><Avatar size={26} /></View>;
  if (href === "/report") return (
    <View style={[s.plus, { backgroundColor: "rgba(242,140,56,0.18)" }]} importantForAccessibility="no"><Text style={{ fontSize: 16 }}>⚠️</Text></View>
  );
  if (href === "/receipt") return (
    <View style={s.plus} importantForAccessibility="no"><Text style={s.plusText}>+</Text></View>
  );
  return (
    <Text style={[s.icon, { opacity: on ? 1 : 0.6 }]} importantForAccessibility="no">{href === "/fridge" ? "🧊" : "👤"}</Text>
  );
}

function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, glow.tabBar, { paddingBottom: Math.max(insets.bottom, space(2)) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.say} accessibilityState={{ selected: on }}
            onPress={() => { if (t.href === "/report") setReportFrom(path); router.navigate(t.href); }}
            style={({ focused }: any) => [s.tab, ringRound(focused)]}>
            <Icon href={t.href} on={on} />
            <Text style={[s.tabText, on && { color: color.text, fontFamily: font.bodyBold }]}>{t.label}</Text>
            <View style={[s.dot, on && { backgroundColor: color.mint }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

// After "Leave and delete my data": Pronto's confirmation, on a page with
// nothing else. The sign-in on this device is closed straight away.
function Goodbye({ text }: { text: string }) {
  useEffect(() => { if (!devMode) supabase.auth.signOut({ scope: "local" }).catch(() => {}); }, []);
  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(20) }]}>
      <T kind="hero">Goodbye</T>
      <T style={{ marginTop: space(4) }}>{text}</T>
      <T kind="small" style={{ marginTop: space(6) }}>You can close this page.</T>
    </ScrollView>
  );
}

export default function Root() {
  const feed = useFeed();
  const [loaded] = useFonts({ BricolageGrotesque_500Medium, BricolageGrotesque_700Bold, AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });
  const [signedIn, setSignedIn] = useState<boolean | null>(devMode ? true : null);

  useEffect(() => {
    if (devMode) return;
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!loaded || signedIn === null) return <View style={{ flex: 1, backgroundColor: color.night }} />;
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: color.night }}>
        {feed.left ? (
          <Goodbye text={feed.left} />
        ) : signedIn ? (
          <>
            <View style={{ flex: 1 }}><Slot /></View>
            <TabBar />
            <Tour />
            <StreakCelebrationGate />
          </>
        ) : (
          <SignIn />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: "row", borderTopWidth: 1, borderTopColor: color.edge, backgroundColor: "rgba(12,19,17,0.94)",
    paddingTop: space(2), justifyContent: "space-around",
  },
  tab: { flex: 1, alignItems: "center", gap: 3, minHeight: 52, justifyContent: "center", maxWidth: 160 },
  icon: { fontSize: 22, lineHeight: 26 },
  tabText: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  plus: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" },
  plusText: { fontFamily: font.bodyBold, fontSize: 22, lineHeight: 24, color: color.ink ?? "#0b1210" },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent" },
});

// The streak celebration, anywhere in the app, but never on top of the tour.
function StreakCelebrationGate() {
  const feed = useFeed();
  return feed.tour ? null : <StreakCelebration week={feed.week} />;
}
