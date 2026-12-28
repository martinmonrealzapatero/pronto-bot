// Small sign-up words are big enough to hit (Onboarding.tsx, and KitchenAsks.tsx since 28 Dec).
// Screens can't run here, so this reads the source.
import { assert } from "jsr:@std/assert@1.0.13";

const src = Deno.readTextFileSync(new URL("../../../tavola-app/src/lib/Onboarding.tsx", import.meta.url));
const asks = Deno.readTextFileSync(new URL("../../../tavola-app/src/lib/KitchenAsks.tsx", import.meta.url));
const button = (words: string, src: string) => {
  const at = src.indexOf(words);
  assert(at > 0, `not found: ${words}`);
  return src.slice(src.lastIndexOf("<Pressable", at), at);
};

Deno.test("sign-up: Skip and \"I have all of these\" are at least 44 high", () => {
  assert(/const TAP = \{[^}]*minHeight: 44/.test(src));
  assert(button(">Skip</Text>", src).includes("style={TAP}"));
  for (const words of [">I have all of these</Text>", "Skip for now", ">Not now</Text>"]) assert(/(minHeight|height): 44/.test(button(words, asks)), words);
});
