// Chat: talk to Pronto in your own words. What you type is read for the answer and not stored.
// What you type is read for this answer and not stored.
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, ScrollViewInstance, StyleSheet, TextInput, View } from "react-native";
import { useFeed } from "../lib/feed";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { color, font, size, space } from "../lib/theme";

const STARTERS = ["What's expiring soon?", "Ideas for 4 on Saturday", "Can I refreeze the mince?", "I'm away until Sunday"];

export default function Chat() {
  const feed = useFeed();
  const [text, setText] = useState("");
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => { if (!feed.items.length) feed.refresh().catch(() => {}); }, []);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, [feed.items.length, feed.busy]);

  function send(t = text) {
    const v = t.trim();
    if (!v || feed.busy) return;
    setText("");
    feed.say(v).catch(() => setText(v));
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scroll} style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14), paddingBottom: space(8) }]}>
        <T kind="hero">Chat</T>
        <T kind="small" style={{ marginTop: space(2) }}>What you type is read for this answer and not stored.</T>
        {feed.items.slice(-20).map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).catch(() => {})} />)}
        {feed.busy ? <Busy label={feed.busy} /> : null}
        {!!feed.error && <T style={{ color: color.passata }}>{feed.error}</T>}
        {!feed.busy && (
          <View style={s.starters}>
            {STARTERS.map((q) => <Action key={q} kind="quiet" label={q} onPress={() => send(q)} />)}
          </View>
        )}
      </ScrollView>
      <View style={s.compose}>
        <TextInput
          style={s.input} value={text} onChangeText={setText} placeholder="Message Pronto"
          placeholderTextColor={color.stem} onSubmitEditing={() => send()} returnKeyType="send" multiline={false}
          accessibilityLabel="Message to Pronto" maxLength={2000}
        />
        <Action kind="strong" label="Send" disabled={!text.trim() || !!feed.busy} onPress={() => send()} />
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  starters: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(6) },
  compose: {
    flexDirection: "row", gap: space(2), padding: space(3), borderTopWidth: 1, borderTopColor: color.line,
    backgroundColor: color.shelf, alignItems: "center",
  },
  input: {
    flex: 1, fontFamily: font.body, fontSize: size.m, color: color.basil, minHeight: 44,
    paddingHorizontal: space(3), borderRadius: 12, backgroundColor: color.frost,
  },
});
