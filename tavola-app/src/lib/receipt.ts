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

// On the web, open a plain file input inside the tap itself. The library
// picker awaits before opening, and browsers then block it (UI rounds 1 and 3:
// "Choose a photo" closed the sheet and nothing happened).
function webPick(accept: string, capture: boolean): Promise<Picked> {
  return new Promise((done) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    if (capture) input.setAttribute("capture", "environment");
    input.style.display = "none";
    input.onchange = () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return done(null);
      const r = new FileReader();
      r.onload = () => done({ type: f.type || "image/jpeg", base64: String(r.result).split(",")[1] ?? "" });
      r.onerror = () => done(null);
      r.readAsDataURL(f);
    };
    input.addEventListener("cancel", () => { input.remove(); done(null); });
    document.body.appendChild(input);
    input.click();
  });
}

export async function pickPhoto(camera: boolean): Promise<Picked> {
  if (typeof document !== "undefined") return webPick("image/*", camera);
  const pick = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const r = await pick({ mediaTypes: ["images"], quality: 0.7, base64: true });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  return { type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? (await readBase64(a.uri)) };
}

export async function pickPdf(): Promise<Picked> {
  if (typeof document !== "undefined") return webPick("application/pdf", false);
  const r = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  return { type: "application/pdf", base64: await readBase64(r.assets[0].uri) };
}

// Report tab (Martin, 29 Nov): several screenshots and screen recordings at
// once. Kept as the file itself (no base64), so a 50 MB video stays light.
export type Attachment = { type: string; blob: Blob; bytes: number; uri: string; video: boolean };

const VIDEO_EXT: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
function mediaType(type: string, name: string): string {
  if (type && type !== "application/octet-stream") return type;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return VIDEO_EXT[ext] ?? (ext === "png" ? "image/png" : "image/jpeg");
}

export async function pickMedia(): Promise<Attachment[]> {
  if (typeof document !== "undefined") {
    return new Promise((done) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*,video/*";
      input.multiple = true;
      input.style.display = "none";
      input.onchange = () => {
        const files = Array.from(input.files ?? []);
        input.remove();
        done(files.map((f) => {
          const type = mediaType(f.type, f.name);
          return { type, blob: f, bytes: f.size, uri: URL.createObjectURL(f), video: type.startsWith("video/") };
        }));
      };
      input.addEventListener("cancel", () => { input.remove(); done([]); });
      document.body.appendChild(input);
      input.click();
    });
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], allowsMultipleSelection: true, quality: 0.7 });
  if (r.canceled) return [];
  const out: Attachment[] = [];
  for (const a of r.assets) {
    const type = mediaType(a.mimeType ?? "", a.fileName ?? a.uri);
    const blob = await (await fetch(a.uri)).blob();
    out.push({ type, blob, bytes: a.fileSize ?? blob.size, uri: a.uri, video: type.startsWith("video/") });
  }
  return out;
}

// A photo of a pack's date (Martin, 1 Dec): taken with the camera, made
// smaller on the phone first (at most 1600 px, JPEG) so it sends fast and
// fits what the reader accepts. Only the date is kept; the photo isn't.
export async function pickDatePhoto(): Promise<Picked> {
  const p = await pickPhoto(true);
  if (!p || typeof document === "undefined") return p;
  return await new Promise((done) => {
    const img = new (globalThis as any).Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      done({ type: "image/jpeg", base64: c.toDataURL("image/jpeg", 0.85).split(",")[1] ?? "" });
    };
    img.onerror = () => done(p);
    img.src = `data:${p.type};base64,${p.base64}`;
  });
}
