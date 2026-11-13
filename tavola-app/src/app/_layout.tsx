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

// Three places, like the apps people already know: Pronto (the chat is home),
// the fridge, and you. Adding a receipt lives in the chat's + button.
const TABS = [
  { href: "/", label: "Pronto", say: "Chat with Pronto" },
  { href: "/fridge", label: "Fridge", say: "Your fridge" },
  { href: "/profile", label: "You", say: "Your profile" },
] as const;

function Icon({ href, on }: { href: string; on: boolean }) {
  if (href === "/") return <View style={{ opacity: on ? 1 : 0.7 }}><Avatar size={26} /></View>;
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
        const on = t.href === "/" ? path === "/" || path === "/receipt" : path.startsWith(t.href);
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.say} accessibilityState={{ selected: on }}
            onPress={() => router.navigate(t.href)}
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
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent" },
});
