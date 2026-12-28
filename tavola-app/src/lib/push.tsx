// Getting Pronto's nudges (Martin, 17-18 November): web push, offered only
// after the first receipt, never on the first screen. On iPhone, notifications
// only work once Tavola is on the Home Screen (iOS 16.4 or later), so iPhone
// users first get a short guide. The notification itself says only that
// something new is waiting; no food or personal data goes through it.
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import { call } from "./api";
import { hasReceipt, pushKey, useFeed } from "./feed";
import { Action, Card, T } from "./ui";
import { font, space } from "./theme";
import { Btn, C } from "./first-run";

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
  if (permission !== "granted") return permission === "denied" ? "blocked" : "offer";
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey) });
  await call("push", { subscription: sub.toJSON() });
  return "on";
}
export { IphoneSteps };

// The button stays until notifications are really on, then turns into a check (Martin, 28 Dec).
// A phone shows its own question once; after "Don't Allow" no app can bring it back, so each
// tap opens our pop-up with the way there instead. Coming back from Settings looks again.
export function usePush(again?: unknown) {
  const [state, setState] = useState<State>("hidden");
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const look = () => { currentState().then((s) => { setState(s); if (s !== "blocked") setHelp(false); }).catch(() => setState("hidden")); };
    look();
    if (!web) return;
    const back = () => { if (document.visibilityState === "visible") look(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [again, !!pushKey]);
  async function turnOn() {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { const s = await enablePush(); setState(s); setHelp(s === "blocked"); }
    catch { setFailed(true); }
    setBusy(false);
  }
  return { state, turnOn, busy, failed, sheet: <BlockedSheet open={help} onClose={() => setHelp(false)} /> };
}

function BlockedSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const steps = isIOS ? ["Open your iPhone's Settings", "Tap Notifications, then Tavola", "Turn on Allow Notifications"]
    : /Android/.test(ua) ? ["Open your phone's Settings", "Tap Notifications, then Tavola or Chrome", "Allow notifications"]
    : ["Click the icon left of the web address", "Allow notifications"];
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(15,42,29,0.55)" }} />
        <View style={{ width: "100%", maxWidth: 380, alignSelf: "center", backgroundColor: C.white, borderRadius: 24, padding: 22, gap: 14 }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.bodyBold, fontSize: 20, lineHeight: 26, color: C.text }}>Notifications are blocked</Text>
          {steps.map((t, i) => (
            <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.leaf, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: C.green }}>{i + 1}</Text></View>
              <Text style={{ flex: 1, fontFamily: font.body, fontSize: 16, lineHeight: 21, color: C.text }}>{t}</Text>
            </View>
          ))}
          <Btn kind="green" label="OK" onPress={onClose} style={{ marginTop: 4 }} />
        </View>
      </View>
    </Modal>
  );
}

// where: "home" (My Pronto, after the first receipt, can be put off a week)
// or "profile" (always, so people know where to find it).
export default function PushPrompt({ where = "home" }: { where?: "home" | "profile" }) {
  const [later, setLater] = useState(where === "home" && snoozed());
  const [canInstall, setCanInstall] = useState(!!installPrompt);

  // pushKey arrives with the first "me" answer, which can come after this
  // screen opens (for example when the app is opened on My profile).
  const feed = useFeed();
  const { state, turnOn, busy, failed, sheet } = usePush(feed.status);
  const [asked, setAsked] = useState(false); // tapped here: show the check instead of vanishing
  useEffect(() => { setCanInstall(!!installPrompt); }, [feed.status, !!pushKey]);
  const label = busy ? "Turning on…" : "Turn on notifications";
  const sorry = failed && <T kind="small">That didn't work. Try again.</T>;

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
  if (where === "home" && (later || !hasReceipt || (state === "on" && !asked) || state === "unsupported")) return null;

  if (where === "profile") {
    return (
      <View style={{ gap: space(2) }}>
        {state === "on" && <T kind="small">✓ Notifications are on</T>}
        {sheet}
        {(state === "offer" || state === "blocked") && (
          <>
            <T kind="small">Get a nudge when your meal ideas are ready. Nothing about your food is in the notification.</T>
            <View style={{ alignItems: "flex-start" }}><Action label={label} disabled={busy} onPress={turnOn} /></View>
            {sorry}
          </>
        )}
        {state === "iphone" && <IphoneSteps />}
        {state === "unsupported" && <T kind="small">This browser can't show notifications. On an iPhone, use Safari; on Android, use Chrome.</T>}
        {canInstall && <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Add Tavola to my Home Screen" onPress={() => install().catch(() => {})} /></View>}
      </View>
    );
  }

  return (
    <Card label="Get Pronto's nudges" style={{ gap: space(3) }}>
      <T kind="heading">🔔 Know when your ideas are ready</T>
      {sheet}
      {state === "on" ? <T kind="small">✓ Notifications are on</T> : state === "offer" || state === "blocked" ? (
        <>
          <T kind="small">Pronto can send you a nudge when tonight's ideas are ready, or when food needs using. Nothing about your food is shown in the notification.</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
            <Action kind="strong" label={label} disabled={busy} onPress={() => { setAsked(true); turnOn(); }} />
            <Action kind="quiet" label="Not now" onPress={notNow} />
          </View>
          {sorry}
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
