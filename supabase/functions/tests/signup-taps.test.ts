// Sign-up buttons are big enough to hit, and a tap on the consent row ticks the box
// (tavola-app/src/lib/Onboarding.tsx). Screens can't run here, so this reads the source.
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";

const src = Deno.readTextFileSync(new URL("../../../tavola-app/src/lib/Onboarding.tsx", import.meta.url));
// The opening tag of the button that shows these words.
const button = (words: string) => {
  const at = src.indexOf(words);
  assert(at > 0, `not found: ${words}`);
  return src.slice(src.lastIndexOf("<Pressable", at), at);
};

Deno.test("sign-up: Skip, \"I have all of these\" and the allergy buttons are at least 44 high", () => {
  assertEquals(src.match(/const TAP = (\d+);/)?.[1], "44");
  assert(button(">Skip</Text>").includes("minHeight: TAP") && button(">Skip</Text>").includes("minWidth: TAP"));
  assert(button(">I have all of these</Text>").includes("minHeight: TAP"));
  const allergy = src.slice(src.indexOf("{ALLERGENS.map("), src.indexOf("</Pressable>", src.indexOf("{ALLERGENS.map(")));
  assert(allergy.includes("s.tagTap") && /tagTap: \{ minHeight: TAP/.test(src));
});

Deno.test("sign-up: the consent row holds no link, its words are unchanged, the notice has its own line", () => {
  const row = button("and want to join the pilot");
  assert(row.includes("setConsent(!consent)") && !row.includes("openURL"));
  assert(src.includes(">I've read the privacy notice and want to join the pilot</Text>"));
  assert(button(">Read the privacy notice</Text>").includes("Linking.openURL(NOTICE)"));
  assert(/noticeRow: \{ minHeight: TAP/.test(src));
});
