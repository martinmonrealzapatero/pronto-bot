# Cook with me: step list and 100 step photos (Martin, 24 Nov 2026)

## Decided
- Steps as a list of boxes. The current step pops out (bigger, bright green, timer inside); done steps fade with a ✓; later steps smaller and lighter. Mockup shown in chat 24 Nov.
- Only "Next step" moves on, even when a timer ends.
- Background: the dish's photo behind the title, fading into the list.
- Step photos: option 2, a bundled library of **100** free photos of common cooking actions (Pexels/Unsplash licence). Pronto picks one per step while writing the recipe (no extra AI call); no good match = no photo. The current step shows it wide, others small or none.
- Timer with the phone locked: the server sends a push notification with sound when the timer ends (needs notifications on and Tavola on the Home Screen); in-app alarm sound when open.
- Open: with or without the ingredients on each step (Martin decides from the mockup).

## How to get the 100 photos
The workspace can't reach Pexels or Unsplash, but GitHub Actions can. Plan:
1. Pick 100 Unsplash photo ids, one per category below (search unsplash.com/s/photos/<words>; licence: Unsplash License, free, no attribution needed; skip Unsplash+).
2. A one-off workflow downloads each, crops to 4:3, resizes to 1200 px, commits to tavola-app/assets/steps/<key>.jpg with SOURCE.md (id, photographer).
3. Claude reviews a contact sheet and swaps bad matches.
4. Step keys go into the recipe prompt as a fixed list; the model returns `photo` per step; code checks it's in the list.

## The 100 categories (key: what it shows)
Prep: chop-onion, dice-onion, slice-onion, mince-garlic, chop-herbs, slice-tomatoes, dice-tomatoes, chop-peppers, slice-courgette, slice-aubergine, chop-carrots, peel-potatoes, dice-potatoes, slice-mushrooms, chop-broccoli, wash-salad, tear-lettuce, grate-cheese, grate-zest, squeeze-lemon, crack-eggs, whisk-eggs, beat-batter, cut-chicken, slice-meat, season-meat, marinate, pat-fish-dry, measure-flour, knead-dough, roll-dough, shred-cabbage, slice-avocado, mash-avocado, chop-nuts, open-tin, drain-tin, rinse-beans, rinse-rice, cut-bread
Hob: heat-oil-pan, melt-butter, soften-onion, fry-garlic, brown-mince, sear-steak, sear-chicken, pan-fry-fish, stir-fry-veg, saute-mushrooms, fry-egg, scramble-eggs, make-omelette, cook-pancake, toast-spices, deglaze-pan, add-tomato-sauce, simmer-sauce, simmer-stew, simmer-soup, blend-soup, stir-risotto, add-stock, boil-water, salt-water, cook-pasta, drain-pasta, toss-pasta-sauce, cook-rice, steam-veg, boil-eggs, poach-egg, cook-lentils, cook-couscous, reduce-sauce, make-white-sauce, wilt-spinach, caramelise, fry-bacon, cook-gnocchi
Oven and finishing: preheat-oven, line-tray, roast-veg, roast-chicken, bake-fish, bake-pasta, grill-cheese-top, toast-bread, rest-meat, slice-pizza, plate-pasta, plate-salad, drizzle-oil, sprinkle-cheese, garnish-herbs, season-taste, dress-salad, serve-soup, wrap-tortilla, assemble-sandwich
