// Add a receipt (reached from links; the chat's + button does the same).
// A photo or a PDF: Pronto reads it and asks you to check the list. The file
// is kept encrypted for at most 48 hours, then deleted.
import { newId, track } from "../lib/track";
import { useEffect, useState } from "react";
import { cameFrom, placeName } from "../lib/back";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useFeed } from "../lib/feed";
import { pickPdf, pickPhoto, Picked } from "../lib/receipt";
import { Action, Badge, Busy, Message, T, styles } from "../lib/ui";
import { color, space } from "../lib/theme";

export default function Receipt() {
  const feed = useFeed();
  const [from] = useState(() => cameFrom(["/receipt", "/dish", "/cook"]));
  // The reading is shared by the whole app (reading.ts), so coming back here
  // shows it still going, or its answer.
  const reading = feed.reading;
  const waiting = reading?.state === "reading";

  async function send(get: () => Promise<Picked>) {
    const file = await get();
    if (!file) return;
    const job = newId(); const t0 = Date.now();
    track("receipt_submitted", { job, attempt: "first" });
    await feed.upload(file.type, file.base64)
      .then((read) => track("receipt_result_viewed", { job, elapsed_ms: Date.now() - t0, outcome: read ? "ready" : "error" }))
      .catch(() => track("receipt_result_viewed", { job, elapsed_ms: Date.now() - t0, outcome: "error" }));
  }
  const answers = !reading ? [] : feed.items.filter((m) => m.id > reading.since);
  // Once its answer is on this screen, the "Your receipt is read" note is done with.
  useEffect(() => () => feed.readingSeen(), []);

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}>
      <Badge label="New receipt" />
      <T kind="hero" style={{ marginTop: space(3) }}>Add a receipt</T>
      <T style={{ marginTop: space(3), color: color.muted }}>
        A photo of the whole receipt, close up and flat, or the PDF from the supermarket's app. You don't need to hide anything: card digits and loyalty numbers are removed from what's kept.
      </T>
      <View style={{ marginTop: space(8), gap: space(3) }}>
        <Action kind="strong" label="Take a photo" disabled={!!feed.busy || waiting} onPress={() => send(() => pickPhoto(true))} />
        <Action label="Choose a photo" disabled={!!feed.busy || waiting} onPress={() => send(() => pickPhoto(false))} />
        <Action label="Choose a PDF" disabled={!!feed.busy || waiting} onPress={() => send(pickPdf)} />
      </View>
      {feed.busy ? <Busy label={feed.busy} /> : waiting ? <Busy label="Reading your receipt… this takes about a minute." /> : null}
      {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}
      <View style={{ marginTop: space(4) }}>
        {answers.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).catch(() => {})} />)}
      </View>
      {answers.length > 0 && (
        <View style={{ marginTop: space(6), alignItems: "flex-start" }}>
          <Action kind="quiet" label={placeName(from)} onPress={() => router.navigate(from as any)} />
        </View>
      )}
    </ScrollView>
  );
}
