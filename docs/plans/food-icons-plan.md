# Plan: the right picture for every food (not started)

Asked by Martin on 14 Nov 2026, from a phone screenshot of the Fridge tab.
To do when there is usage again. Nothing here has been built yet.

## What is wrong now

Seen in the screenshot:

- Mango and yellow kiwi show a carrot. Unknown fruit falls back to the vegetable icon.
- Every Greek yogurt (apple, blueberry, forest fruit, raspberry) shows the same empty bowl.
- Vegetable soup and grilled artichokes show a bento box.
- Piadina and protein bread show a loaf. Passable, but piadina has its own emoji (🫓).
- Long names are cut short ("Basil lemon …", "Red Delicious …").

The cause is in `tavola-app/src/lib/food.ts`. It matches only a few keywords, and
anything unmatched gets its food group's icon. Fruit sits in the same group as
vegetables (`fruit_veg_hardy`), so a mango gets a carrot.

## Step 1: fix the emoji (small, no privacy impact)

1. Rewrite the matcher as one ordered table, most specific first, in English and
   Italian (mango/mango 🥭, kiwi 🥝, clementine/mandarino 🍊, apple/mela 🍎,
   blueberry/mirtillo 🫐, strawberry/fragola 🍓, lemon/limone 🍋, banana 🍌,
   pear/pera 🍐, grapes/uva 🍇, melon 🍈, cherries 🍒, peach/pesca 🍑, avocado 🥑,
   cherry tomato/pomodorini 🍅, soup/zuppa/minestrone 🍲, piadina 🫓,
   yogurt/yoghurt 🥛 or a fruit emoji for fruit yogurts, artichoke/carciofi 🥬 or 🫒
   for jars, pesto 🌿, basil/basilico 🌿, cheese/grana/parmigiano 🧀, and so on).
2. A flavour beats the product only where it reads better. "Blueberry Greek
   yogurt" should show the yogurt with a small blueberry, not just a blueberry.
   Option: a main emoji plus a small corner badge for the flavour.
3. Split the fallback into fruit and vegetables. Unknown fruit gets a neutral
   fruit icon, never a carrot. The last resort is a plain plate 🍽️, not a wrong food.
4. Test: run every product name in the fake receipts and the persona bank
   through the matcher and list the ones that still fall back. Goal: none of
   the common foods do.
5. Long names: allow two lines and shorten from the brand side, so "Red
   Delicious apples" keeps "apples".

## Step 2: real pictures instead of emoji (needs Martin's decision first)

Emoji look different on every phone. Pictures would look better. The options,
honestly:

- **A. A free icon set bundled with the app** (for example Microsoft Fluent
  Emoji, MIT licence, or Google Noto, Apache licence). Consistent on every
  phone, nothing sent to anyone, no legal issue. Recommended.
- **B. Product photos from Open Food Facts** (open licence). These need a
  barcode, and receipts don't have barcodes, so matching by name would often
  be wrong. Fetching them live would also tell a third party what each person
  bought. That would change the privacy notice, so ask first.
- **C. Photos from the Esselunga app.** Not recommended without Esselunga's
  written permission. The photos belong to them, there is no public way to get
  them, and copying them from their app likely breaks their terms. If Martin
  wants this, the step is to ask Esselunga, not to copy them.

**Decided (Martin, 14 Nov 2026): option A.** Bundle a free icon set with the
app. Prefer Microsoft Fluent Emoji (MIT licence, 3D style). Check that its
licence covers our use and add the licence note to the repository. Only the
icons we use go into the app, to keep it small. Step 1's food matcher then
picks an icon file instead of an emoji character.

## How Martin can check it

Open the Fridge tab with the test account. Every fruit shows its own fruit,
yogurts look like yogurts, and no food shows a picture of a different food.
