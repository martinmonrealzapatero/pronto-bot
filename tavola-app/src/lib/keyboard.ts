// Show focus rings only to people using a keyboard (Tab), not after a tap or
// click, like the browser's :focus-visible. Web only; on phones it's off.
import { Platform } from "react-native";

let keyboard = false;
if (Platform.OS === "web" && typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => { if (e.key === "Tab") keyboard = true; }, true);
  window.addEventListener("pointerdown", () => { keyboard = false; }, true);
}
export const usingKeyboard = () => keyboard;
