// Pronto as help (1 Jan): his own questions wait behind a dot, and food is added without the chat.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { openQuestions, unseen } from "../../../tavola-app/src/lib/waiting.ts";
import { ASKS, pushPayload, weekPush } from "../_shared/push-text.ts";
import { typedNames } from "../_shared/typed-foods.ts";

const m = (id: number, extra: Record<string, unknown> = {}, hours = 1) => ({ id, text: "", html: false, buttons: [], at: new Date(Date.now() - hours * 3600e3).toISOString(), ...extra }) as any;

Deno.test("a question Pronto asks opens the chat; other notifications don't", () => {
  assertEquals(pushPayload(ASKS, "Still want these ideas?", true).url, "/pronto");
  assertEquals(pushPayload({ kind: "other" }, "x y z.", true).url, "/");
  assertEquals(weekPush({ used: 1, meals: 1 }).url, "/profile");
});

Deno.test("the dot: only unseen questions, and not about a nearly empty kitchen that has food again", () => {
  const items = [m(1), m(2, { waits: "question" }), m(3, { waits: "shop" }), m(4, { waits: "question", quiet: true })];
  assertEquals(unseen(items, 0, 0).map((x) => x.id), [2, 3]);
  assertEquals(unseen(items, 12, 0).map((x) => x.id), [2]);
  assertEquals(unseen(items, 0, 3), []);
  // Seen but not answered: still in the chat for two days, no dot.
  assertEquals(openQuestions(items, 0, 3).map((x) => x.id), [2, 3]);
  assertEquals(openQuestions([m(2, { waits: "question" }, 72)], 0, 3), []);
  assertEquals(openQuestions([m(2, { waits: "question" }, 72)], 0, 0).length, 1);
});

Deno.test("foods typed in the Kitchen are read without the AI, or left to the chat's reading", () => {
  for (const [said, want] of [["eggs, rice, tomatoes", "eggs|rice|tomatoes"], ["rice", "rice"], ["peanut butter", ""], ["eggs and spinach", "eggs|spinach"]] as const)
    assertEquals((typedNames(`I also have ${said}`) ?? []).join("|").toLowerCase(), want);
});
