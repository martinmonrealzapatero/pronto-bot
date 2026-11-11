// Today: the one food that most needs using, then tonight's ideas.
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { call, FeedItem, Item, SignedOut, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { color, space, urgency } from "../lib/theme";
import PushPrompt from "../lib/push";

const isIdeas = (m: FeedItem) => m.buttons.flat().some((b) => b.data?.startsWith("s:"));

export default function Today() {
  const feed = useFeed();
  const [items, setItems] = useState<Item[]>([]);

  const load = useCallback(async () => {
    try {
      await feed.refresh();
      setItems((await call<{ items: Item[] }>("kitchen")).items);
    } catch (e) {
      if (e instanceof SignedOut) supabase.auth.signOut();
    }
  }, []);
  useEffect(() => void load(), [load]);

  const urgent = items
    .filter((i) => i.storage !== "freezer" && i.use_by)
    .sort((a, b) => (a.use_by! < b.use_by! ? -1 : 1))[0];
  const ideas = [...feed.items].reverse().find(isIdeas);
  const latest = feed.items.filter((m) => m !== ideas).slice(-3);
  const approved = feed.status === "approved";

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      {approved && urgent ? (
        <View accessibilityRole="header">
          <T kind="small">Use first</T>
          <T kind="hero">{urgent.name}</T>
          <T kind="heading" style={{ color: urgency(urgent.use_by).tone }}>{urgency(urgent.use_by).label}</T>
        </View>
      ) : (
        <T kind="hero">Today</T>
      )}

      {!approved && feed.status !== "" && (
        <T style={{ marginTop: space(4) }}>
          {feed.status === "form_received"
            ? "Your sign-up is with Martin. You'll see it here as soon as you're in."
            : "Start with the short sign-up below."}
        </T>
      )}

      {approved && (
        <View style={{ marginTop: space(10) }}>
          <T kind="title">Tonight</T>
          {ideas ? (
            <Message item={ideas} busy={!!feed.busy} onTap={(b) => feed.tap(ideas, b).catch(() => {})} />
          ) : (
            <View style={{ marginTop: space(3), gap: space(3) }}>
              <T kind="small">Ideas come around dinner time. You can ask for them now.</T>
              <Action kind="strong" label="Get ideas now" disabled={!!feed.busy} onPress={() => feed.say("ideas for tonight").catch(() => {})} />
            </View>
          )}
        </View>
      )}

      {feed.busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.passata, marginTop: space(3) }}>{feed.error}</T>}

      {latest.length > 0 && (
        <View style={{ marginTop: space(10) }}>
          <T kind="title">From Pronto</T>
          {latest.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).catch(() => {})} />)}
        </View>
      )}

      {approved && <PushPrompt />}
      <View style={{ marginTop: space(12) }}>
        <Action kind="quiet" label="Settings" onPress={() => router.navigate("/settings")} />
      </View>
    </ScrollView>
  );
}
