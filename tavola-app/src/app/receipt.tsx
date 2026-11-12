// Add receipt: a photo or a PDF. Pronto reads it and asks you to check the list.
// The file is kept encrypted for at most 48 hours, then deleted.
import { useState } from "react";
import { ScrollView, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { useFeed } from "../lib/feed";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { color, space } from "../lib/theme";

async function readBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return await new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = fail;
    r.readAsDataURL(blob);
  });
}

export default function Receipt() {
  const feed = useFeed();
  const [since, setSince] = useState<number | null>(null);

  async function send(uri: string, type: string, base64?: string | null) {
    setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0);
    await feed.upload(type, base64 ?? (await readBase64(uri))).catch(() => {});
  }
  async function photo(camera: boolean) {
    const pick = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await pick({ mediaTypes: ["images"], quality: 0.7, base64: true });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    await send(a.uri, a.mimeType ?? "image/jpeg", a.base64);
  }
  async function pdf() {
    const r = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
    if (r.canceled || !r.assets[0]) return;
    await send(r.assets[0].uri, "application/pdf");
  }

  const answers = since === null ? [] : feed.items.filter((m) => m.id > since);

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}>
      <T kind="hero">Add a receipt</T>
      <T style={{ marginTop: space(3) }}>
        A photo of the whole receipt, close up and flat, or the PDF from the supermarket's app. You don't need to hide anything: card digits and loyalty numbers are removed from what's kept.
      </T>
      <View style={{ marginTop: space(8), gap: space(3) }}>
        <Action kind="strong" label="Take a photo" disabled={!!feed.busy} onPress={() => photo(true)} />
        <Action label="Choose a photo" disabled={!!feed.busy} onPress={() => photo(false)} />
        <Action label="Choose a PDF" disabled={!!feed.busy} onPress={pdf} />
      </View>
      <T kind="small" style={{ marginTop: space(4) }}>
        If Pronto asks for a photo of a label, add it here in the same way.
      </T>
      {feed.busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.passata, marginTop: space(3) }}>{feed.error}</T>}
      <View style={{ marginTop: space(6) }}>
        {answers.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).catch(() => {})} />)}
      </View>
    </ScrollView>
  );
}
