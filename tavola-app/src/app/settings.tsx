// Settings: each one asks Pronto, so the same consent steps and confirmations
// as before apply (allergies need consent; leaving deletes everything).
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { devMode, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { space } from "../lib/theme";

const ASK: [string, string][] = [
  ["Servings", "change how many people I cook for"],
  ["Cooking time", "change my cooking time"],
  ["Lunch and dinner", "which meals do I get ideas for?"],
  ["Allergies and diet", "which allergies or diet do you have saved for me?"],
  ["Pause messages", "pause messages for a while"],
  ["Privacy and my data", "how is my data used?"],
  ["Leave and delete my data", "I want to leave the pilot and delete my data"],
];

export default function Settings() {
  const feed = useFeed();
  const [since, setSince] = useState<number | null>(null);
  const answers = since === null ? [] : feed.items.filter((m) => m.id > since);

  function ask(words: string) {
    setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0);
    feed.say(words).catch(() => {});
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}>
      <T kind="hero">Settings</T>
      <View style={{ marginTop: space(6), gap: space(3) }}>
        {ASK.map(([label, words]) => <Action key={label} kind="quiet" label={label} disabled={!!feed.busy} onPress={() => ask(words)} />)}
      </View>
      {feed.busy ? <Busy label={feed.busy} /> : null}
      {answers.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).catch(() => {})} />)}
      {!devMode && (
        <View style={{ marginTop: space(10) }}>
          <Action label="Sign out" onPress={() => supabase.auth.signOut().then(() => router.navigate("/"))} />
        </View>
      )}
    </ScrollView>
  );
}
