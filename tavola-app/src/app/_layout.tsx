import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Slot, router, usePathname } from "expo-router";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BricolageGrotesque_500Medium, BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { devMode, supabase } from "../lib/api";
import { color, font, size, space } from "../lib/theme";
import SignIn from "../lib/sign-in";

const TABS = [
  { href: "/", label: "Today" },
  { href: "/kitchen", label: "Kitchen" },
  { href: "/receipt", label: "Add receipt" },
  { href: "/ask", label: "Ask" },
] as const;

function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => router.navigate(t.href)} style={s.tab}>
            <View style={[s.dot, on && { backgroundColor: color.passata }]} />
            <Text style={[s.tabText, on && { color: color.basil, fontFamily: font.bodyBold }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Root() {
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
        {signedIn ? (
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
  tab: { alignItems: "center", gap: space(1), minWidth: 72, minHeight: 44, justifyContent: "center" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "transparent" },
  tabText: { fontFamily: font.body, fontSize: size.xs + 1, color: color.stem },
});
