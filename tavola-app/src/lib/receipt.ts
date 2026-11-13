// Adding a receipt: a photo (camera or library) or a PDF. Shared by the
// chat's + button and the Add receipt screen. The file is kept encrypted for
// at most 48 hours on Pronto's side, then deleted.
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";

async function readBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return await new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = fail;
    r.readAsDataURL(blob);
  });
}

export type Picked = { type: string; base64: string } | null;

export async function pickPhoto(camera: boolean): Promise<Picked> {
  const pick = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const r = await pick({ mediaTypes: ["images"], quality: 0.7, base64: true });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  return { type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? (await readBase64(a.uri)) };
}

export async function pickPdf(): Promise<Picked> {
  const r = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  return { type: "application/pdf", base64: await readBase64(r.assets[0].uri) };
}
