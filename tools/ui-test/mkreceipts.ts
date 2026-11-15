// A few receipt photos for UI personas to upload, with the stub's reading.
import { textToPng } from "/home/claude/pronto-bot/supabase/functions/simulate/render.ts";
import { CATALOGUE } from "/home/claude/simenv/truth/catalogue.ts";
const today = new Date().toISOString().slice(0, 10);
for (let k = 1; k <= 8; k++) {
  const items = [...CATALOGUE].sort(() => Math.random() - 0.5).slice(0, 5 + k);
  const lines = items.map((p) => `${p.it} ${p.price.toFixed(2).replace(".", ",")}`);
  const total = items.reduce((a, p) => a + p.price, 0);
  const text = ["ESSELUNGA", "MILANO", today.split("-").reverse().join("/"), `#UI-${k}-${Date.now() % 100000}`, ...lines, `TOTALE EURO ${total.toFixed(2).replace(".", ",")}`];
  const png = await textToPng(text);
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", png))).map((b) => b.toString(16).padStart(2, "0")).join("");
  await Deno.writeTextFile(`/home/claude/simenv/truth/receipts/${sha}.json`, JSON.stringify({
    is_receipt: true, health_photo: false, photo_kind: "receipt", store: "Esselunga", purchased_on: today, total_eur: Number(total.toFixed(2)),
    lines: items.map((p) => ({ raw_text: `${p.it} ${p.price.toFixed(2).replace(".", ",")}`, name: p.en, food_group: p.group, pack_count: 1, price_eur: p.price,
      discount_eur: 0, storage: p.storage, confidence: 0.95, staple_kind: p.staple ?? "", question: "", options: [] })),
  }));
  await Deno.writeFile(`/home/claude/uitest/receipts/receipt-${k}.png`, png);
}
console.log("ok");
