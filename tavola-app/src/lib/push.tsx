// Getting Pronto's nudges (Martin, 17-18 November): web push, offered only
// after the first receipt, never on the first screen. On iPhone, notifications
// only work once Tavola is on the Home Screen (iOS 16.4 or later), so iPhone
// users first get a short guide. The notification itself says only that
// something new is waiting; no food or personal data goes through it.
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { call } from "./api";
import { hasReceipt, pushKey, useFeed } from "./feed";
import { Action, Card, T } from "./ui";
import { space } from "./theme";

export type State = "hidden" | "offer" | "on" | "blocked" | "iphone" | "unsupported";

function keyBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

const web = Platform.OS === "web" && typeof window !== "undefined";
const ua = web ? navigator.userAgent : "";
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && web && navigator.maxTouchPoints > 1);
const inSafari = isIOS && !/CriOS|FxiOS|EdgiOS|Instagram|FBAN|FBAV|GSA/.test(ua);
function standalone() {
  return web && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);
}

// iPhone in the browser: the first run asks to put Tavola on the Home Screen first.
export const needsHomeScreen = () => isIOS && !standalone();
export const onHomeScreen = () => !!standalone();

// Android/Chrome: the browser's own "Install app" prompt, kept for a button.
let installPrompt: any = null;
if (web) window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; });

const LATER = "tavola_push_later";
function snoozed() {
  try { return Date.now() - Number(localStorage.getItem(LATER) ?? 0) < 7 * 864e5; } catch { return false; }
}

export async function currentState(): Promise<State> {
  if (!web || !pushKey) return "hidden";
  const w = window as any;
  if (!("serviceWorker" in navigator) || !("PushManager" in w) || !("Notification" in w)) {
    return isIOS && !standalone() ? "iphone" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const r = await navigator.serviceWorker.getRegistration();
  const sub = r ? await r.pushManager.getSubscription() : null;
  return sub ? "on" : "offer";
}

// Turn notifications on from anywhere (the first-run screens, 23 Dec).
export async function enablePush(): Promise<State> {
  if (!pushKey) return "hidden";
  const reg = await navigator.serviceWorker.register(`${process.env.EXPO_BASE_URL ?? ""}/sw.js`);
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "blocked";
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey) });
  await call("push", { subscription: sub.toJSON() });
  return "on";
}
export { IphoneSteps };

// where: "home" (My Pronto, after the first receipt, can be put off a week)
// or "profile" (always, so people know where to find it).
export default function PushPrompt({ where = "home" }: { where?: "home" | "profile" }) {
  const [state, setState] = useState<State>("hidden");
  const [later, setLater] = useState(where === "home" && snoozed());
  const [canInstall, setCanInstall] = useState(!!installPrompt);

  // pushKey arrives with the first "me" answer, which can come after this
  // screen opens (for example when the app is opened on My profile).
  const feed = useFeed();
  useEffect(() => { currentState().then(setState).catch(() => setState("hidden")); setCanInstall(!!installPrompt); }, [feed.status, !!pushKey]);

  async function turnOn() {
    const reg = await navigator.serviceWorker.register(`${process.env.EXPO_BASE_URL ?? ""}/sw.js`);
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState("blocked");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey!) });
    await call("push", { subscription: sub.toJSON() });
    setState("on");
  }
  function notNow() {
    try { localStorage.setItem(LATER, String(Date.now())); } catch { /* private mode: just hide it */ }
    setLater(true);
  }
  async function install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    setCanInstall(false);
  }

  if (state === "hidden") return null;
  if (where === "home" && (later || !hasReceipt || state === "on" || state === "unsupported" || state === "blocked")) return null;

  if (where === "profile") {
    return (
      <View style={{ gap: space(2) }}>
        {state === "on" && <T kind="small">✅ Notifications are on on this device. Pronto sends one when your ideas are ready.</T>}
        {state === "offer" && (
          <>
            <T kind="small">Get a nudge when your meal ideas are ready. Nothing about your food is in the notification.</T>
            <View style={{ alignItems: "flex-start" }}><Action label="Turn on notifications" onPress={() => turnOn().catch(() => setState("blocked"))} /></View>
          </>
        )}
        {state === "blocked" && <T kind="small">Notifications are blocked for Tavola. To turn them on, allow notifications for this site in your phone's or browser's settings.</T>}
        {state === "iphone" && <IphoneSteps />}
        {state === "unsupported" && <T kind="small">This browser can't show notifications. On an iPhone, use Safari; on Android, use Chrome.</T>}
        {canInstall && <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Add Tavola to my Home Screen" onPress={() => install().catch(() => {})} /></View>}
      </View>
    );
  }

  return (
    <Card label="Get Pronto's nudges" style={{ gap: space(3) }}>
      <T kind="heading">🔔 Know when your ideas are ready</T>
      {state === "offer" ? (
        <>
          <T kind="small">Pronto can send you a nudge when tonight's ideas are ready, or when food needs using. Nothing about your food is shown in the notification.</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
            <Action kind="strong" label="Turn on notifications" onPress={() => turnOn().catch(() => setState("blocked"))} />
            <Action kind="quiet" label="Not now" onPress={notNow} />
          </View>
          {canInstall && <Action kind="quiet" label="Also add Tavola to my Home Screen" onPress={() => install().catch(() => {})} />}
        </>
      ) : (
        <>
          <IphoneSteps />
          <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Not now" onPress={notNow} /></View>
        </>
      )}
    </Card>
  );
}

// iPhone: notifications need Tavola on the Home Screen first.
function IphoneSteps() {
  return (
    <View style={{ gap: space(2) }}>
      <T kind="small">On iPhone, Pronto can only send notifications once Tavola is on your Home Screen. It takes 20 seconds:</T>
      {!inSafari && <T kind="small">0. Open this page in <T kind="small" style={{ fontWeight: "700" }}>Safari</T> (copy the address, paste it in Safari).</T>}
      <T kind="small">1. Tap the <T kind="small" style={{ fontWeight: "700" }}>Share</T> button (the square with an arrow, at the bottom of Safari).</T>
      <T kind="small">2. Scroll down and tap <T kind="small" style={{ fontWeight: "700" }}>Add to Home Screen</T>, then <T kind="small" style={{ fontWeight: "700" }}>Add</T>.</T>
      <T kind="small">3. Open <T kind="small" style={{ fontWeight: "700" }}>Tavola</T> from your Home Screen and sign in again. A "Turn on notifications" button will be here.</T>
    </View>
  );
}
