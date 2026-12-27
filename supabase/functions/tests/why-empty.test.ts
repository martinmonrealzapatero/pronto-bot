// No dishes: the ideas screen says why (why-empty.ts, texts.ts).
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { whyEmpty } from "../../../tavola-app/src/lib/why-empty.ts";
import { T } from "../_shared/texts.ts";

const old = { id: "a", options: [1, 2, 3] };
Deno.test("no dishes: the reason from Pronto's last message, without its markup", () => {
  assertEquals(whyEmpty(null, null, [{ text: "First." }, { text: "<b>Fish &amp; rice</b> is frozen." }]), "Fish & rice is frozen.");
  assertEquals(whyEmpty(null, null, []), "No new ideas this time.");
  // The same dishes as before the ask: nothing new, and it is said.
  assertEquals(whyEmpty(old, old, [{ text: T.fridgeEmpty }]), T.fridgeEmpty);
  // New dishes, or two more next to the notification's dish: no reason to give.
  assertEquals(whyEmpty(old, { id: "b", options: [1, 2, 3] }, [{ text: "x" }]), null);
  assertEquals(whyEmpty({ id: "a", options: [1] }, old, []), null);
  assertEquals(whyEmpty(null, old, []), null);
});

Deno.test("nothing ready: frozen and past-date foods by name, never \"empty\"", () => {
  const both = T.nothingReady(["gyoza"], ["onions", "cauliflower", "cucumbers", "leeks"]);
  assert(both.includes("in the freezer: gyoza") && both.includes("onions, cauliflower, cucumbers and 1 more"), both);
  assert(!/empty/i.test(both) && !/undefined/.test(both));
  assert(!T.nothingReady([], ["onions"]).includes("freezer"));
  assert(!T.nothingReady(["peas", "gyoza"], []).includes("date"));
  assertEquals(T.nothingReady([], []), "Nothing on your list is ready to cook now. Check your kitchen, or add a receipt.");
});
