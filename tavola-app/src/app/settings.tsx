// Settings. Most choices ask Pronto in plain words, so the same consent steps
// and confirmations apply as anywhere else (allergies need consent; leaving
// deletes everything). The "Your week" switch is done directly.
import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { devMode, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Busy, T, styles } from "../lib/ui";
import { color, space } from "../lib/theme";

// Each row is something to ask Pronto. The answer (and any follow-up
// question) appears in Ask, where there is a box to type in.
const GROUPS: [string, [string, string][]][] = [
  ["Your meals", [
    ["Servings", "change how many people I cook for"],
    ["Cooking time", "change my cooking time"],
    ["Lunch and dinner", "which meals do I get ideas for?"],
    ["Allergies and diet", "which allergies or diet do you have saved for me?"],
  ]],
  ["Messages", [
    ["Pause messages", "pause messages for a while"],
  ]],
  ["Help", [
    ["What Pronto can do", "help"],
    ["Report a problem to Martin", "report"],
    ["Privacy and my data", "how is my data used?"],
  ]],
  ["Leaving", [
    ["Leave and delete my data", "I want to leave the pilot and delete my data"],
  ]],
];

export default function Settings() {
  const feed = useFeed();
  useEffect(() => { if (!feed.status) feed.refresh().catch(() => {}); }, []);

  const ask = (words: string) => feed.say(words).then(() => router.navigate("/ask")).catch(() => {});

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}>
      <T kind="hero">Settings</T>
      <T kind="small" style={{ marginTop: space(2) }}>Tap one and Pronto answers in Ask.</T>
      {feed.busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.passata, marginTop: space(3) }}>{feed.error}</T>}

      {GROUPS.map(([title, rows]) => (
        <View key={title} style={{ marginTop: space(8), gap: space(3) }}>
          <T kind="heading">{title}</T>
          {rows.map(([label, words]) => <Action key={label} kind="quiet" label={label} disabled={!!feed.busy} onPress={() => ask(words)} />)}
          {title === "Leaving" && !devMode && <Action label="Sign out" onPress={() => supabase.auth.signOut().then(() => router.navigate("/"))} />}
        </View>
      ))}

      <View style={{ marginTop: space(8), gap: space(3) }}>
        <T kind="heading">Your week</T>
        <T kind="small">
          {feed.weekOn
            ? "On. Today shows what you cooked and used this week, and Pronto adds a short summary on Sunday evening."
            : "Off. No weekly numbers on Today and no Sunday summary."}
        </T>
        <Action
          kind="quiet" label={feed.weekOn ? "Turn off Your week" : "Turn on Your week"} disabled={!!feed.busy}
          onPress={() => feed.setWeek(!feed.weekOn).catch(() => {})}
        />
      </View>
    </ScrollView>
  );
}
