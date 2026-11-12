import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Slot, router, usePathname } from "expo-router";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BricolageGrotesque_500Medium, BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { devMode, supabase } from "../lib/api";
import { color, font, size, space } from "../lib/theme";
import SignIn from "../lib/sign-in";
import { useFeed } from "../lib/feed";
import { T, styles } from "../lib/ui";

// Five places, like the apps people already know: Home, Fridge, add a
// receipt in the middle, Chat with Pronto, and Profile.
const TABS = [
  { href: "/", label: "Home", icon: "🏠", say: "Home" },
  { href: "/fridge", label: "Fridge", icon: "🧊", say: "Your fridge" },
  { href: "/receipt", label: "Add", icon: "+", say: "Add a receipt" },
  { href: "/chat", label: "Chat", icon: "💬", say: "Chat with Pronto" },
  { href: "/profile", label: "Profile", icon: "👤", say: "Profile" },
] as const;

function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
        const add = t.href === "/receipt";
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.say} accessibilityState={{ selected: on }} onPress={() => router.navigate(t.href)} style={s.tab}>
            {add ? (
              <View style={[s.add, on && { backgroundColor: color.passata }]}><Text style={s.addText}>+</Text></View>
            ) : (
              <Text style={[s.icon, !on && { opacity: 0.55 }]} importantForAccessibility="no">{t.icon}</Text>
            )}
            <Text style={[s.tabText, on && { color: color.basil, fontFamily: font.bodyBold }]}>{t.label}</Text>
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

  if (!loaded || signedIn === null) return <View style={{ flex: 1, backgroundColor: color.frost }} />;
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: color.frost }}>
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
    flexDirection: "row", borderTopWidth: 1, borderTopColor: color.line, backgroundColor: color.shelf,
    paddingTop: space(2), justifyContent: "space-around",
  },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 48, justifyContent: "center" },
  icon: { fontSize: 22, lineHeight: 26 },
  add: { width: 40, height: 28, borderRadius: 10, backgroundColor: color.basil, alignItems: "center", justifyContent: "center" },
  addText: { color: color.shelf, fontFamily: font.bodyBold, fontSize: 22, lineHeight: 24 },
  tabText: { fontFamily: font.body, fontSize: size.xs + 1, color: color.stem },
});
