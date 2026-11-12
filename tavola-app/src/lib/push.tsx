// "Tell me when ideas are ready": web push, only after the person taps the
// button (browsers require that). The notification itself says only that
// something new is waiting; no food or personal data goes through it.
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { call } from "./api";
import { pushKey } from "./feed";
import { Action, T } from "./ui";
import { space } from "./theme";

function keyBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export default function PushPrompt() {
  const [state, setState] = useState<"hidden" | "offer" | "on" | "blocked" | "install">("hidden");

  useEffect(() => {
    if (Platform.OS !== "web" || !pushKey) return;
    const w = window as any;
    if (!("serviceWorker" in navigator) || !("PushManager" in w)) {
      // iPhone: notifications work only once Tavola is on the home screen.
      return setState(/iPhone|iPad/.test(navigator.userAgent) ? "install" : "hidden");
    }
    if (Notification.permission === "denied") return setState("blocked");
    navigator.serviceWorker.getRegistration().then(async (r) => {
      const sub = r ? await r.pushManager.getSubscription() : null;
      setState(sub ? "on" : "offer");
    });
  }, []);

  async function turnOn() {
    const reg = await navigator.serviceWorker.register(`${process.env.EXPO_BASE_URL ?? ""}/sw.js`);
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState("blocked");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey!) });
    await call("push", { subscription: sub.toJSON() });
    setState("on");
  }

  if (state === "hidden" || state === "on") return null;
  return (
    <View style={{ marginTop: space(10), gap: space(3) }}>
      {state === "offer" && (
        <>
          <T kind="small">Want a nudge when tonight's ideas are ready?</T>
          <Action label="Turn on notifications" onPress={() => turnOn().catch(() => setState("blocked"))} />
        </>
      )}
      {state === "blocked" && <T kind="small">Notifications are off for Tavola. You can turn them on in your browser's settings.</T>}
      {state === "install" && <T kind="small">To get a nudge when ideas are ready, add Tavola to your home screen: tap Share, then "Add to Home Screen".</T>}
    </View>
  );
}
