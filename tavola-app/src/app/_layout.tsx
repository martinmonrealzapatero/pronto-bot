import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Slot, router, usePathname } from "expo-router";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BricolageGrotesque_500Medium, BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { devMode, supabase } from "../lib/api";
import { color, font, glow, size, space } from "../lib/theme";
import SignIn from "../lib/sign-in";
import { useFeed } from "../lib/feed";
import { Avatar, T, styles, ringRound } from "../lib/ui";
import { ICONS } from "../lib/icons";
import { Tour } from "../lib/Tour";
import { StreakCelebration } from "../lib/Streak";
import { setReportFrom } from "./report";

// Redesign (Martin, 21 Nov): Home asks what you feel like eating and shows
// dishes; Kitchen holds the food (and Add a receipt); Pronto is the chat;
// Profile has the streak and settings. Report stays during the pilot (18 Nov).
const TABS = [
  { href: "/", label: "Home", say: "Home: what to eat" },
  { href: "/fridge", label: "Kitchen", say: "Your kitchen" },
  { href: "/pronto", label: "Pronto", say: "Chat with Pronto" },
  { href: "/profile", label: "Profile", say: "Your profile" },
  { href: "/report", label: "Report", say: "Report a problem" },
] as const;
// Screens reached from Home belong to the Home tab.
const HOME = ["/", "/dishes", "/dish", "/cook"];

function Icon({ href, on }: { href: string; on: boolean }) {
  if (href === "/pronto") return <View style={{ opacity: on ? 1 : 0.8 }}><Avatar size={26} /></View>;
  const pic = href === "/" ? ICONS["🍽️"] : href === "/fridge" ? ICONS["🧺"] : null;
  if (pic) return <Image source={pic} style={{ width: 24, height: 24, opacity: on ? 1 : 0.75 }} importantForAccessibility="no" />;
  return <Text style={[s.icon, { opacity: on ? 1 : 0.7 }]} importantForAccessibility="no">{href === "/report" ? "⚠️" : "👤"}</Text>;
}

function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, glow.tabBar, { paddingBottom: Math.max(insets.bottom, space(2)) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.href === "/" ? HOME.includes(path) : path.startsWith(t.href);
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.say} accessibilityState={{ selected: on }}
            onPress={() => { if (t.href === "/report") setReportFrom(path); router.navigate(t.href); }}
            style={({ focused }: any) => [s.tab, on && s.tabOn, ringRound(focused)]}>
            <Icon href={t.href} on={on} />
            <Text style={[s.tabText, on && { color: "#0B4A30", fontFamily: font.bodyBold }]}>{t.label}</Text>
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
    flexDirection: "row", borderTopWidth: 1, borderTopColor: color.edge, backgroundColor: "#FFFFFF",
    paddingTop: space(2), paddingHorizontal: space(2), justifyContent: "space-around",
  },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 52, justifyContent: "center", maxWidth: 120, borderRadius: 22, marginHorizontal: 2 },
  tabOn: { backgroundColor: color.leaf },
  icon: { fontSize: 20, lineHeight: 24 },
  tabText: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
});

// The streak celebration, anywhere in the app, but never on top of the tour.
function StreakCelebrationGate() {
  const feed = useFeed();
  return feed.tour ? null : <StreakCelebration week={feed.week} />;
}
