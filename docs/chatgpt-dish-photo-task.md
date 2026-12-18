# Task: find dish photos for the Tavola app

Attach `Tavola dish photos to find.csv` with this message.

---

You are a careful photo researcher for Tavola, a cooking app. Find one real photo for each dish in the attached CSV, from the top down. The list is in priority order: dishes near the top are shown most often.

**How to work**
- Work in batches of 25, in number order. After each batch, save the files and update the inventory, then carry on with the next batch without waiting for me.
- Search Unsplash first, then Pixabay. Download the original size through the site's normal download button.
- Start with the dish name. If nothing fits, search the kind of dish plus its two main foods (for example "lentil soup carrot").
- Skip a dish after 3 searches with no good photo, and mark it `none`. A missing photo is fine. A wrong photo is not.

**A photo passes only if all of these are true**
1. It shows one finished, cooked dish, plated or in its pan, that a person would recognise as this dish.
2. The foods in the last CSV column are visible, or clearly part of it. No main food is visible that isn't in the dish (no meat in a vegetarian dish, no prawns in a chicken dish).
3. No raw or pink meat or fish, and no runny egg yolks.
4. No people's faces, text, logos, packaging or watermarks.
5. It is a real photograph. Reject anything that looks AI-generated, or is labelled as AI-generated.
6. Sharp focus on the food, bright natural light, and the food near the centre, so a square crop still works.
7. The shortest side is at least 800 px. Never enlarge, stretch or pad a photo.
8. The licence is free to use with no credit needed: the Unsplash licence, the Pixabay licence or CC0. No Unsplash+ photos, and nothing that needs a credit.
9. You haven't used it for another dish. One photo, one dish.

**Files**
- Folder: `Tavola dish photos`.
- File name: `photo_key` from the CSV, two underscores, then the site's own file name. Example: `chicken_rice_carrot_broth__john-doe-abc123-unsplash.jpg`.

**Inventory: `Tavola dish photos inventory.csv`**, one row for every dish you looked for:
`number, photo_key, status (found / none), file name, source site, photo page link, photographer, licence, width, height, what the photo shows, doubts`

**Check at the end of every batch**
- Open each photo again and compare it with its dish, point by point against the 9 rules. Remove any that fail and mark the dish `none`.
- Confirm that every file in the folder has a row, every `found` row has a file, and no photo is used twice.
- Report one line: how many found, how many none, and the numbers of any you're unsure about.
