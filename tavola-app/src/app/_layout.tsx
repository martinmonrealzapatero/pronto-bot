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

// Five places, each one word, so they fit side by side on a small phone.
const TABS = [
  { href: "/", label: "Today", say: "Today" },
  { href: "/kitchen", label: "Kitchen", say: "Kitchen" },
  { href: "/receipt", label: "Receipt", say: "Add a receipt" },
  { href: "/ask", label: "Ask", say: "Ask Pronto" },
  { href: "/settings", label: "Settings", say: "Settings" },
] as const;

function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityLabel={t.say} accessibilityState={{ selected: on }} onPress={() => router.navigate(t.href)} style={s.tab}>
            <View style={[s.dot, on && { backgroundColor: color.passata }]} />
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
  tab: { flex: 1, alignItems: "center", gap: space(1), minHeight: 44, justifyContent: "center" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "transparent" },
  tabText: { fontFamily: font.body, fontSize: size.xs + 1, color: color.stem },
});
