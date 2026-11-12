// Today: the one thing to do next, then tonight's ideas.
// What "next" is depends on where the person is: sign up, add a first
// receipt, check foods whose date has passed, or cook the food that most
// needs using. One thing at the top, never a list of chores.
import { useCallback, useEffect } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { FeedItem, SignedOut, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Busy, Card, Message, T, styles } from "../lib/ui";
import { color, font, space, urgency } from "../lib/theme";
import PushPrompt from "../lib/push";

const isIdeas = (m: FeedItem) => m.buttons.flat().some((b) => b.data?.startsWith("s:"));

// Before the person is in: where they are, in one plain sentence.
const WAITING: Record<string, string> = {
  code_issued: "Start with the short sign-up below. It takes about 4 minutes.",
  form_received: "Your sign-up is with Martin. You'll see it here as soon as you're in.",
  waitlisted: "The pilot is full right now. Your answer about the waiting list is below.",
  declined: "Martin couldn't take you into the pilot this time.",
};

export default function Today() {
  const feed = useFeed();

  const load = useCallback(async () => {
    try {
      await feed.refresh();
      await feed.loadKitchen();
    } catch (e) {
      if (e instanceof SignedOut) supabase.auth.signOut();
    }
  }, []);
  useEffect(() => void load(), [load]);

  const approved = feed.status === "approved";
  const paused = feed.status === "paused";
  const items = feed.kitchen ?? [];
  const dated = items.filter((i) => i.days_left !== null);
  const past = dated.filter((i) => i.days_left! < 0);
  // "Use first" only for something that really is soon: within 3 days.
  const urgent = dated.filter((i) => i.days_left! >= 0 && i.days_left! <= 3).sort((a, b) => a.days_left! - b.days_left!)[0];
  const ideas = [...feed.items].reverse().find(isIdeas);
  const recent = feed.items.filter((m) => m !== ideas).slice(-3);
  // The setup taps after approval (time zone, meals, cooking time, breakfast)
  // come first: ideas can't be scheduled without them, and until they're done
  // anything typed is read as an answer to them. If the question is no longer
  // in the feed, one button brings it back.
  const setupAsked = recent.some((m) => m.buttons.flat().some((b) => /^(tz:|m:|c:|b:|bd:)/.test(b.data ?? "")));
  const setup = approved && feed.setup;
  // During setup only the current question is shown, not the ones already answered.
  const latest = setup ? recent.slice(-1) : recent;
  // Approved, set up, the kitchen has loaded, and nothing is in it yet.
  const firstReceipt = approved && !setup && feed.kitchen !== null && items.length === 0;
  const week = feed.week;

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      {approved && urgent ? (
        <View accessibilityRole="header">
          <T kind="small">Use first</T>
          <T kind="hero">{urgent.name}</T>
          <T kind="heading" style={{ color: urgency(urgent.days_left).tone }}>{urgency(urgent.days_left).label}</T>
        </View>
      ) : (
        <T kind="hero">{paused ? "Paused" : "Today"}</T>
      )}

      {!!WAITING[feed.status] && <T style={{ marginTop: space(4) }}>{WAITING[feed.status]}</T>}
      {approved && items.length > 0 && !urgent && past.length === 0 && (
        <T kind="small" style={{ marginTop: space(2) }}>Nothing on your list needs using in the next 3 days.</T>
      )}

      {paused && (
        <View style={{ marginTop: space(4), gap: space(4), alignItems: "flex-start" }}>
          <T>Pronto isn't sending you anything. Your kitchen list is kept as it was.</T>
          <Action kind="strong" label="Start again" disabled={!!feed.busy} onPress={() => feed.resume().then(load).catch(() => {})} />
        </View>
      )}

      {setup && !setupAsked && (
        <View style={{ marginTop: space(6) }}>
          <Card>
            <T kind="heading">A few quick questions first</T>
            <T>A few taps, so your ideas come at the right time and fit how long you like to cook. If Pronto asks for a few words, type them in Ask.</T>
            <View style={{ marginTop: space(2), alignItems: "flex-start" }}>
              <Action kind="strong" label="Continue" disabled={!!feed.busy} onPress={() => feed.continueSetup().catch(() => {})} />
            </View>
          </Card>
        </View>
      )}

      {firstReceipt && (
        <View style={{ marginTop: space(6) }}>
          <Card>
            <T kind="heading">Add your first receipt</T>
            <T>Take a photo of your latest supermarket receipt. Pronto reads it, builds your kitchen list, and suggests what to cook from it.</T>
            <View style={{ marginTop: space(2), alignItems: "flex-start" }}>
              <Action kind="strong" label="Add a receipt" onPress={() => router.navigate("/receipt")} />
            </View>
          </Card>
        </View>
      )}

      {approved && past.length > 0 && (
        <View style={{ marginTop: space(6) }}>
          <Card>
            <T kind="heading">{past.length === 1 ? "1 food to check" : `${past.length} foods to check`}</T>
            <T>
              {past.length === 1 ? "Its date on your list has passed." : "Their dates on your list have passed."} Tell Pronto what
              happened to {past.length === 1 ? "it" : "them"}, so tonight's ideas use what you really have.
            </T>
            <View style={{ marginTop: space(2), alignItems: "flex-start" }}>
              <Action label="Check in Kitchen" onPress={() => router.navigate("/kitchen")} />
            </View>
          </Card>
        </View>
      )}

      {approved && !firstReceipt && !setup && (
        <View style={{ marginTop: space(10) }}>
          <T kind="title">Tonight</T>
          {ideas ? (
            <Message item={ideas} busy={!!feed.busy} onTap={(b) => feed.tap(ideas, b).catch(() => {})} />
          ) : (
            <View style={{ marginTop: space(3), gap: space(3), alignItems: "flex-start" }}>
              <T kind="small">Ideas come around dinner time. You can ask for them now.</T>
              <Action kind="strong" label="Get ideas now" disabled={!!feed.busy} onPress={() => feed.say("ideas").catch(() => {})} />
            </View>
          )}
        </View>
      )}

      {feed.busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.passata, marginTop: space(3) }}>{feed.error}</T>}

      {latest.length > 0 && (
        <View style={{ marginTop: space(10) }}>
          <T kind="title">{setup && setupAsked ? "A few quick questions" : "From Pronto"}</T>
          {latest.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).then(load).catch(() => {})} />)}
        </View>
      )}

      {approved && week && (week.lines.length > 0 || !!week.run) && (
        <View style={{ marginTop: space(10) }}>
          <Card label="Your week">
            <T kind="small">Your week</T>
            {week.lines.map((l) => <T key={l}>{l}</T>)}
            {!!week.run && <T style={{ fontFamily: font.bodyBold, color: color.herb }}>{week.run}</T>}
            <T kind="small">{week.note} You can hide this in Settings.</T>
          </Card>
        </View>
      )}

      {approved && <PushPrompt />}
    </ScrollView>
  );
}
