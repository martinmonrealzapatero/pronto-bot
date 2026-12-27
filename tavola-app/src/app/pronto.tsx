// The chat with Pronto (its own tab since the redesign, 21 Nov; Home is now
// the dishes). Pronto's face is his mascot, a smiling fridge in a chef's hat.
// As in the mockup (22 Nov): Pronto at the top, the conversation on light
// green (Pronto in white, you in green), and any one thing to do next as a
// card in it. At the bottom: + for a receipt, a box to type, and Send.
import { newId, track } from "../lib/track";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, TextInputInstance, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { FeedItem, SignedOut, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { pickPdf, pickPhoto } from "../lib/receipt";
import { Action, Avatar, Busy, Card, Message, Mine, T, prontoFull, styles, ring, ringRound } from "../lib/ui";
import { color, font, glow, radius, size, space, urgency } from "../lib/theme";
import PushPrompt from "../lib/push";

// Before the person is in: where they are, in one plain sentence.
const WAITING: Record<string, string> = {
  code_issued: "First, a short sign-up. It takes about 4 minutes, and Martin approves each person.",
  form_received: "Your sign-up is with Martin. You'll see it here as soon as you're in.",
  waitlisted: "The pilot is full right now. Your answer about the waiting list is below.",
  declined: "Martin couldn't take you into the pilot this time.",
};

// Ways to start, from what's in the kitchen (Martin, 29 Nov).
const ADD = "Add a receipt";
function startersFor(kitchen: { name: string; days_left: number | null; storage: string; avoid?: boolean }[] | null): string[] {
  const soon = (kitchen ?? []).filter((i) => !i.avoid && i.storage !== "freezer" && i.days_left !== null && i.days_left >= 0 && i.days_left <= 2)
    .sort((a, b) => (a.days_left ?? 9) - (b.days_left ?? 9))[0];
  return ["What can I cook tonight?", ...(soon ? [`Use my ${soon.name.toLowerCase()}`] : []), ADD, "What's in my fridge?"];
}

// Every visit starts with an empty chat (Martin, 29 Nov: old messages
// overwhelm). The one exception, so nothing gets lost: back within 5 minutes,
// the same conversation stays. Older messages are only in History (the clock
// in the header). Browser storage is only a convenience here: without it,
// every visit starts fresh.
const KEEP_MS = 5 * 60 * 1000;
function sessionStart(): string {
  const now = new Date();
  try {
    const store = globalThis.localStorage;
    const last = Number(store?.getItem("pronto-last-seen") ?? 0);
    const kept = store?.getItem("pronto-session-start");
    const start = kept && last && now.getTime() - last < KEEP_MS ? kept : now.toISOString();
    store?.setItem("pronto-session-start", start);
    store?.setItem("pronto-last-seen", String(now.getTime()));
    return start;
  } catch {
    return now.toISOString();
  }
}
function touch() {
  try { globalThis.localStorage?.setItem("pronto-last-seen", String(Date.now())); } catch { /* fine */ }
}

export default function Chat() {
  const feed = useFeed();
  // A fresh chat on every visit; History (header clock) holds the rest.
  const [since] = useState(sessionStart);
  const [history, setHistory] = useState(false);
  const chatItems = feed.items.filter((m) => !m.quiet && m.at >= since);
  const older = feed.items.filter((m) => !m.quiet && m.at < since);
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  // From a food's details ("Ask Pronto about this"): the message starts with
  // that food, so Pronto knows what it's about; they finish it and tap Send.
  const { about } = useLocalSearchParams<{ about?: string }>();
  const input = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!about) return;
    setText(`About the ${about}: `);
    setTimeout(() => input.current?.focus(), 300);
    router.setParams({ about: undefined });
  }, [about]);
  const scroll = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    try {
      await feed.refresh();
      await feed.loadKitchen();
    } catch (e) {
      if (e instanceof SignedOut) supabase.auth.signOut();
    }
  }, []);
  useEffect(() => void load(), [load]);
  // New messages: show the start of the first new one, not the bottom of the
  // last (UI round 1: the idea itself scrolled off the top, only its buttons showed).
  const tops = useRef(new Map<string, number>());
  const lastSeen = useRef<number | null>(null);
  const count = chatItems.length + feed.mine.length;
  useEffect(() => {
    setTimeout(() => {
      const prev = lastSeen.current;
      const firstNew = prev === null ? null : chatItems.find((m) => m.id > prev);
      const y = firstNew ? tops.current.get(`p${firstNew.id}`) : undefined;
      if (y !== undefined && prev !== null) scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
      else scroll.current?.scrollToEnd({ animated: true });
      if (chatItems.length) lastSeen.current = chatItems[chatItems.length - 1].id;
    }, 120);
  }, [count, feed.busy]);

  const approved = feed.status === "approved";
  const paused = feed.status === "paused";
  const setup = approved && feed.setup;
  // [Continue] is only for coming back to an unfinished setup later (its
  // question may have scrolled away or expired). While you're answering, the
  // questions themselves are the next step, so the card stays out of the way.
  const [started, setStarted] = useState(false);
  const last = chatItems[chatItems.length - 1];
  const justNow = !!last && Date.now() - new Date(last.at).getTime() < 30 * 60 * 1000;
  const setupAsked = started || justNow || chatItems.slice(-3).some((m) => m.buttons.flat().some((b) => /^(tz:|m:|c:|b:|bd:)/.test(b.data ?? "")));
  const firstReceipt = approved && !setup && feed.kitchen !== null && (feed.kitchen ?? []).length === 0;
  const busy = !!feed.busy;
  const starters = startersFor(feed.kitchen);

  function send(t = text) {
    const v = t.trim();
    if (!v || busy) return;
    setText("");
    touch();
    feed.say(v).then(() => feed.loadKitchen()).catch(() => setText(v));
  }
  async function add(how: "camera" | "photo" | "pdf") {
    // Open the picker first, inside the tap: some browsers block a picker
    // opened after the sheet has closed (UI round 1: "nothing happened").
    const picking = how === "pdf" ? pickPdf() : pickPhoto(how === "camera");
    setAdding(false);
    const file = await picking;
    if (file) {
      const job = newId(); const t0 = Date.now();
      track("receipt_submitted", { job, attempt: "first" });
      await feed.upload(file.type, file.base64).then((read) => { track("receipt_result_viewed", { job, elapsed_ms: Date.now() - t0, outcome: read ? "ready" : "error" }); return feed.loadKitchen(); })
        .catch(() => track("receipt_result_viewed", { job, elapsed_ms: Date.now() - t0, outcome: "error" }));
    }
  }

  // The conversation: Pronto's messages, with what you typed this visit in between.
  const recent = chatItems.slice(-30);
  const thread: ({ kind: "pronto"; m: FeedItem } | { kind: "mine"; text: string; key: number })[] = [];
  for (const m of recent) {
    for (const x of feed.mine.filter((x) => x.after < m.id && !thread.some((t) => t.kind === "mine" && t.key === x.key))) {
      thread.push({ kind: "mine", text: x.text, key: x.key });
    }
    thread.push({ kind: "pronto", m });
  }
  for (const x of feed.mine) if (!thread.some((t) => t.kind === "mine" && t.key === x.key)) thread.push({ kind: "mine", text: x.text, key: x.key });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.night }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, backgroundColor: "#F1F6F3" }}>
        {/* Who you're talking to (mockup, Martin 22 Nov: no number chips here). */}
        <View style={s.header}>
          <View style={[styles.column, s.headerRow]}>
            <Avatar size={52} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>Pronto</Text>
              <T kind="small">Your kitchen helper</T>
            </View>
            {older.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="History" accessibilityHint="Earlier conversations with Pronto"
                onPress={() => setHistory(true)} hitSlop={6}
                style={({ pressed, focused }: any) => [s.historyBtn, pressed && { opacity: 0.7 }, ringRound(focused)]}>
                <Text style={s.historyIcon} importantForAccessibility="no">◷</Text>
                <Text style={s.historyText}>History</Text>
              </Pressable>
            )}
          </View>
        </View>

        <ScrollView ref={scroll} style={{ flex: 1 }} onScroll={touch} scrollEventThrottle={2000} contentContainerStyle={[styles.column, { paddingTop: space(2), paddingBottom: space(6) }]}>
          {chatItems.length === 0 && !busy && (
            <View style={s.hello}>
              <Image source={prontoFull} style={s.mascot} accessibilityLabel="Pronto, a smiling fridge in a chef's hat" />
              <T kind="title" style={{ textAlign: "center" }}>{older.length > 0 ? "Hi again!" : "Hi, I'm Pronto."}</T>
              <T style={{ textAlign: "center", color: color.muted }}>{older.length > 0
                ? "Ask what to cook, tell me what you ate or opened, or add a receipt with +."
                : "I read your supermarket receipts, keep your fridge list, and suggest what to cook from what you already have."}</T>
            </View>
          )}

          {!!WAITING[feed.status] && (
            <Card style={{ marginTop: space(4) }}><T>{WAITING[feed.status]}</T></Card>
          )}

          {thread.map((t) => t.kind === "pronto"
            ? <View key={`p${t.m.id}`} onLayout={(e) => tops.current.set(`p${t.m.id}`, e.nativeEvent.layout.y)}>
                <Message item={t.m} busy={busy} onTap={(b) => feed.tap(t.m, b).then(() => feed.loadKitchen()).catch(() => {})} />
              </View>
            : <Mine key={`m${t.key}`} text={t.text} />)}

          {paused && (
            <Card style={{ marginTop: space(6) }}>
              <T kind="heading">Paused</T>
              <T>Pronto isn't sending you anything. Your fridge list is kept as it was.</T>
              <View style={{ alignItems: "flex-start", marginTop: space(2) }}>
                <Action kind="strong" label="Start again" disabled={busy} onPress={() => feed.resume().then(load).catch(() => {})} />
              </View>
            </Card>
          )}

          {setup && !setupAsked && (
            <Card style={{ marginTop: space(6) }}>
              <T kind="heading">A few quick questions first</T>
              <T>A few taps, so your ideas come at the right time and fit how long you like to cook.</T>
              <View style={{ alignItems: "flex-start", marginTop: space(2) }}>
                <Action kind="strong" label="Continue" disabled={busy} onPress={() => { setStarted(true); feed.continueSetup().catch(() => setStarted(false)); }} />
              </View>
            </Card>
          )}

          {firstReceipt && (
            <Card style={{ marginTop: space(6) }}>
              <T kind="heading">Add your first receipt</T>
              <T>A photo of your latest supermarket receipt, or the PDF. I'll fill your fridge from it and suggest what to cook.</T>
              <View style={{ alignItems: "flex-start", marginTop: space(2) }}>
                <Action kind="strong" label="Add a receipt" onPress={() => setAdding(true)} />
              </View>
            </Card>
          )}

          {busy && (
            <View style={[s.typing]}>
              <Avatar size={28} />
              <View style={[s.typingBubble, glow.cream]}><Busy label={feed.busy} on="cream" /></View>
            </View>
          )}
          {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}

          {/* Ways to start, only before you've said anything this visit: once
              you're talking they'd push Pronto's answers off the screen. */}
          {approved && !busy && !setup && feed.mine.length === 0 && (
            <View style={s.starters}>
              {starters.map((q) => (
                <Pressable key={q} accessibilityRole="button" onPress={() => q === ADD ? setAdding(true) : send(q)} style={({ pressed, focused }: any) => [s.starter, pressed && { backgroundColor: color.leaf }, ring(focused)]}>
                  <Text style={s.starterText}>{q}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {approved && <View style={{ marginTop: space(6) }}><PushPrompt /></View>}
        </ScrollView>

        <View style={s.compose}>
          <View style={[s.pill, glow.cream]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Add a receipt" disabled={busy}
              onPress={() => setAdding(true)} style={({ pressed, focused }: any) => [s.round, pressed && { opacity: 0.7 }, ring(focused)]}>
              <Text style={s.plus}>+</Text>
            </Pressable>
            <TextInput
              ref={input} style={s.input} value={text} onChangeText={setText} placeholder="Message Pronto"
              placeholderTextColor={color.faint} onSubmitEditing={() => send()} returnKeyType="send"
              accessibilityLabel="Message to Pronto" maxLength={2000}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!text.trim() || busy}
              onPress={() => send()} style={({ pressed, focused }: any) => [s.round, s.send, glow.mint, (!text.trim() || busy) && { opacity: 0.4 }, pressed && { opacity: 0.7 }, ring(focused)]}>
              <Text style={[s.plus, { color: color.onMint }]}>↑</Text>
            </Pressable>
          </View>
          <T kind="small" style={[styles.column, s.note]}>Tip: tap 🎤 on your keyboard and just say it. Your messages aren't stored.</T>
        </View>
      </View>

      <Modal visible={history} transparent animationType="slide" onRequestClose={() => setHistory(false)}>
        <Pressable style={s.scrim} onPress={() => setHistory(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, s.historySheet, glow.panel]} accessibilityViewIsModal>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T kind="heading" style={{ flex: 1 }}>History</T>
            <Action kind="quiet" label="Close" onPress={() => setHistory(false)} />
          </View>
          <T kind="small">Your earlier conversations with Pronto, from the last 7 days.</T>
          <ScrollView style={{ marginTop: space(2) }} contentContainerStyle={{ paddingBottom: space(4) }}>
            {byDay(older).map(([d, ms]) => (
              <View key={d}>
                <Text style={s.dayHead}>{d}</Text>
                {ms.map((m) => <Message key={m.id} item={m} busy={busy} onTap={(b) => feed.tap(m, b).then(() => feed.loadKitchen()).catch(() => {})} />)}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <Pressable style={s.scrim} onPress={() => setAdding(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
          <T kind="heading">Add a receipt</T>
          <T kind="small">The whole receipt, flat and close up, or the PDF from the supermarket's app. Card digits and loyalty numbers are removed from what's kept.</T>
          <View style={{ gap: space(3), marginTop: space(4) }}>
            <Action kind="strong" label="Take a photo" onPress={() => add("camera")} />
            <Action label="Choose a photo" onPress={() => add("photo")} />
            <Action label="Choose a PDF" onPress={() => add("pdf")} />
            <Action kind="quiet" label="Cancel" onPress={() => setAdding(false)} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// Earlier messages grouped by day, newest day first.
function byDay(ms: FeedItem[]): [string, FeedItem[]][] {
  const out = new Map<string, FeedItem[]>();
  const today = new Date().toDateString(), yest = new Date(Date.now() - 86_400_000).toDateString();
  for (const m of ms) {
    const d = new Date(m.at);
    const k = d.toDateString() === today ? "Today" : d.toDateString() === yest ? "Yesterday"
      : new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" }).format(d);
    out.set(k, [...(out.get(k) ?? []), m]);
  }
  return [...out.entries()].reverse();
}

const s = StyleSheet.create({
  historyBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: space(3), borderRadius: 22, backgroundColor: "#F1F6F3" },
  historyIcon: { fontSize: 17, color: color.text },
  historyText: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.text },
  historySheet: { maxHeight: "85%" as any },
  dayHead: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, textTransform: "uppercase", letterSpacing: 0.6, marginTop: space(4), marginBottom: space(1) },
  header: { paddingTop: space(12), paddingBottom: space(3), borderBottomWidth: 1, borderBottomColor: color.edge, backgroundColor: "#FFFFFF" },
  headerRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingBottom: 0 },
  name: { fontFamily: font.display, fontSize: size.l, lineHeight: 26, color: color.text, letterSpacing: -0.4 },
  chips: { gap: space(2), paddingHorizontal: space(5), paddingTop: space(3) },
  hello: { alignItems: "center", gap: space(3), paddingTop: space(6), paddingBottom: space(2) },
  mascot: { width: 168, height: 168 },
  typing: { flexDirection: "row", alignItems: "flex-end", gap: space(2), marginTop: space(4) },
  typingBubble: { backgroundColor: color.cream, borderRadius: radius.l, borderBottomLeftRadius: 6, paddingHorizontal: space(4) },
  starters: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(6) },
  // The message box as one floating white pill (mockup, Martin 22 Nov).
  compose: { paddingTop: space(2), paddingHorizontal: space(3) },
  pill: { flexDirection: "row", alignItems: "center", gap: space(1), backgroundColor: "#FFFFFF", borderRadius: 30, minHeight: 58, paddingHorizontal: 6, width: "100%", maxWidth: 620, alignSelf: "center" },
  starter: { minHeight: 42, paddingHorizontal: space(4), borderRadius: 21, borderWidth: 1.5, borderColor: color.mint, backgroundColor: "#FFFFFF", justifyContent: "center" },
  starterText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.mint },
  composeRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingBottom: 0 },
  round: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
    backgroundColor: "#F1F6F3",
  },
  send: { backgroundColor: color.mint, borderColor: color.mint },
  plus: { fontFamily: font.bodyBold, fontSize: 22, lineHeight: 24, color: color.text },
  input: {
    flex: 1, fontFamily: font.body, fontSize: size.m, color: color.text, minHeight: 44,
    paddingHorizontal: space(2), backgroundColor: "transparent", minWidth: 0,
  },
  note: { paddingBottom: 0, marginTop: space(1.5), fontSize: size.xs, color: color.faint, textAlign: "center" },
  scrim: { flex: 1, backgroundColor: "rgba(18,32,26,0.45)" },
  sheet: {
    backgroundColor: color.deep, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: color.edge,
    padding: space(6), paddingBottom: space(10), gap: space(2), width: "100%", maxWidth: 620, alignSelf: "center",
  },
});
