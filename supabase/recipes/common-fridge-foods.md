# The common fridge foods (Tavola, step 2a)

Built 2 Dec 2026 by Claude (project lead). There is no public ranked list of the foods people keep at home, so this one combines household surveys, purchase data and food-waste studies, weighted towards Italy and Europe and kept chain-agnostic. Foods marked **J** are Claude's judgement rather than survey data.

The recipe base uses these names (the `key`) for its key foods, so most kitchens can make most recipes. The machine copy is `supabase/recipes/foods.json` in pronto-bot.

Pilot receipts were not used: on 2 Dec only 1 real participant has receipts (the pilot starts after the holidays), so even a count would describe one person. Re-check after the first pilot weeks with aggregate counts only.

## Produce (46)

| Food | Key | Sources |
|---|---|---|
| Onion | `onion` | WW, UKW, SIM |
| Garlic | `garlic` | WW, SIM |
| Potato | `potato` | WW, UKW, SIM, REAL |
| Carrot | `carrot` | YG, UKW, SIM |
| Tomato | `tomato` | WW, UKW, SIM |
| Cherry tomatoes | `cherry_tomato` | SIM, REAL |
| Courgette | `courgette` | SIM |
| Bell pepper | `bell_pepper` | SIM |
| Aubergine | `aubergine` | **J** |
| Mushrooms | `mushroom` | UKW |
| Salad leaves | `salad_leaves` | WW, UKW, SIM |
| Rocket | `rocket` | REAL, **J** |
| Spinach | `spinach` | SIM, REAL |
| Broccoli | `broccoli` | **J** |
| Cauliflower | `cauliflower` | **J** |
| Cucumber | `cucumber` | UKW |
| Celery | `celery` | **J** |
| Leek | `leek` | **J** |
| Green beans | `green_beans` | SIM |
| Peas | `peas` | SIM, REAL |
| Fennel | `fennel` | **J** |
| Pumpkin | `pumpkin` | **J** |
| Cabbage | `cabbage` | **J** |
| Lemon | `lemon` | SIM |
| Apples | `apple` | UKW, SIM, REAL |
| Bananas | `banana` | UKW, SIM, REAL |
| Oranges | `orange` | UKW, REAL |
| Strawberries | `strawberries` | UKW |
| Avocado | `avocado` | IS, REAL |
| Kiwi | `kiwi` | SIM, REAL |
| Persimmon | `persimmon` | X |
| Pineapple | `pineapple` | X |
| Cooked chestnuts | `chestnuts` | X |
| Kimchi | `kimchi` | X |
| Basil | `basil` | SIM |
| Parsley | `parsley` | **J** |
| Asparagus | `asparagus` | X |
| Artichokes | `artichoke` | X |
| Radicchio | `radicchio` | X |
| Chard | `chard` | X |
| Brussels sprouts | `brussels_sprouts` | X |
| Beetroot | `beetroot` | X |
| Sweetcorn | `sweetcorn` | X |
| Endive (Belgian endive, escarole) | `endive` | X |
| Kale (cavolo nero) | `kale` | X |
| Radishes | `radish` | X |

## Dairy and eggs (19)

| Food | Key | Sources |
|---|---|---|
| Eggs | `eggs` | IS, YG, UKW, SIM, REAL |
| Milk | `milk` | UKW, SIM |
| Butter | `butter` | YG, SIM |
| Plain yogurt | `yogurt` | IS, SIM |
| Greek yogurt | `greek_yogurt` | SIM, REAL |
| Mozzarella | `mozzarella` | GR, SIM |
| Parmesan / Grana | `parmesan` | GR, SIM, REAL |
| Pecorino | `pecorino` | SIM |
| Ricotta | `ricotta` | IS, **J** |
| Mascarpone | `mascarpone` | SIM |
| Cream | `cream` | UKW, SIM |
| Soft cheese (stracchino, crescenza) | `soft_cheese` | IS, **J** |
| Gorgonzola | `gorgonzola` | **J** |
| Sliced or hard cheese (cheddar, emmental) | `hard_cheese` | GR, UKW, SIM |
| Feta | `feta` | **J** |
| Brie / camembert | `brie` | GR, SIM |
| Scamorza / provola | `scamorza` | X |
| Cottage cheese | `cottage_cheese` | X |
| Primo sale | `primo_sale` | X |

## Meat and fish (30)

| Food | Key | Sources |
|---|---|---|
| Chicken breast | `chicken_breast` | IS, UKW, SIM |
| Chicken thighs or legs | `chicken_thighs` | SIM |
| Minced beef | `minced_beef` | GR, SIM, REAL |
| Beef steak or slices | `beef_steak` | GR, SIM |
| Beef burger | `burger` | REAL, **J** |
| Pork loin or chops | `pork_loin` | SIM |
| Sausages | `sausage` | SIM |
| Turkey slices | `turkey` | IS, **J** |
| Salmon fillet | `salmon` | IS, SIM |
| White fish (cod, hake, sea bream) | `white_fish` | IS, **J** |
| Prawns | `prawns` | SIM, REAL |
| Tinned tuna | `tuna_tin` | SIM |
| Mussels | `mussels` | X |
| Clams | `clams` | X |
| Squid | `squid` | X |
| Octopus | `octopus` | X |
| Cuttlefish | `cuttlefish` | X |
| Swordfish | `swordfish` | X |
| Fresh tuna steak | `tuna_steak` | X |
| Fresh anchovies | `anchovies` | X |
| Smoked herring | `herring` | X |
| Surimi (crab sticks) | `surimi` | X |
| Whole chicken | `whole_chicken` | X |
| Veal slices | `veal` | X |
| Liver | `liver` | X |
| Lamb chops or pieces | `lamb` | X |
| Rabbit pieces | `rabbit` | X |
| Pork ribs | `pork_ribs` | X |
| Ready-made raw meatballs | `meatballs` | X |
| Mixed meat skewers | `meat_skewers` | X |

## Deli (14)

| Food | Key | Sources |
|---|---|---|
| Cooked ham | `ham` | GR, UKW, SIM |
| Prosciutto crudo | `prosciutto` | SIM, REAL |
| Salami | `salami` | GR |
| Pancetta / guanciale / bacon | `pancetta` | SIM |
| Speck | `speck` | **J** |
| Bresaola | `bresaola` | **J** |
| Mortadella | `mortadella` | **J** |
| Hummus | `hummus` | GR |
| Olives | `olives` | GR |
| Smoked salmon | `smoked_salmon` | **J** |
| Frankfurters (wurstel) | `frankfurter` | X |
| Tofu | `tofu` | X |
| Tempeh | `tempeh` | X |
| Seitan | `seitan` | X |

## Fresh pasta and bread (8)

| Food | Key | Sources |
|---|---|---|
| Fresh egg pasta (tagliatelle, lasagne sheets) | `fresh_pasta` | SIM |
| Filled pasta (tortellini, ravioli) | `filled_pasta` | SIM, REAL |
| Gnocchi | `gnocchi` | **J** |
| Bread | `bread` | WW, IS, UKW, SIM |
| Sliced bread | `sliced_bread` | SIM, REAL |
| Piadina / wraps | `flatbread` | REAL |
| Puff or shortcrust pastry | `pastry` | **J** |
| Pizza dough | `pizza_dough` | **J** |

## Staples kept cold or in the cupboard (23)

| Food | Key | Sources |
|---|---|---|
| Tomato passata | `passata` | SIM, REAL |
| Chopped / tinned tomatoes | `chopped_tomatoes` | SIM |
| Dry pasta | `dry_pasta` | SIM, REAL |
| Rice | `rice` | SIM |
| Pesto | `pesto` | SIM, REAL |
| Chickpeas | `chickpeas` | SIM |
| Beans (cannellini, borlotti) | `beans` | **J** |
| Lentils | `lentils` | **J** |
| Couscous | `couscous` | SIM |
| Coconut milk | `coconut_milk` | X |
| Flour | `flour` | **J** |
| Sugar | `sugar` | **J** |
| Soy sauce | `soy_sauce` | SIM |
| Mayonnaise | `mayonnaise` | **J** |
| Mustard | `mustard` | **J** |
| Jam | `jam` | YG |
| Honey | `honey` | **J** |
| Stock cube | `stock` | **J** |
| Tomato paste | `tomato_paste` | **J** |
| Vinegar | `vinegar` | **J** |
| White wine (for cooking) | `white_wine` | SIM |
| Oats | `oats` | **J** |
| Breadcrumbs | `breadcrumbs` | **J** |

## Sources

- **WW**: Waste Watcher International, "Il caso Italia 2026" (Ipsos-Doxa, 2,000 people, Jan 2026): most-wasted foods are fresh fruit, fresh vegetables, fresh bread, salad, then onions, garlic and tubers.
- **IS**: Ismea and the Ismea-NIQ observatory, household purchases 2025: volumes rising for eggs, fresh cheeses, bread, fresh vegetables, fresh fish, poultry, hard cheeses and yogurt; tropical fruit (avocado) growing.
- **GR**: Sharp Europe fridge survey of 4,000+ people in the UK, France, Germany and Spain (reported by The Grocer): ham, cheeses (cheddar, gouda, camembert, brie, parmigiano), raw beef, salami, hummus, olives, mozzarella.
- **YG**: YouGov UK fridge poll (1,711 adults): butter, eggs, carrots and jam are commonly kept in the fridge.
- **UKW**: UK household waste poll (2,000 adults): bread, salad leaves, bananas, milk, lettuce, strawberries, cucumber, potatoes, tomatoes, eggs, carrots, mushrooms, ham, apples, cheese, onions, chicken, oranges, cream are the foods most often thrown away, so they are in most fridges.
- **SIM**: Repo test kitchens (supabase/functions/tests/sim/specs.json): 96 realistic Milan grocery items.
- **REAL**: Repo real kitchen (supabase/functions/tests/real/snapshot.json): one real pilot-style kitchen, 40 foods.
- **X**: Added 24 Dec 2026 (Martin): foods people cook that the expiry table knew and no recipe could use.
- **J**: Claude's judgement (not survey data): a common Italian or European household food the surveys above don't list by name.

Links: Waste Watcher press release https://www.sprecozero.it/wp-content/uploads/2026/02/IL-CASO-ITALIA-2026-Waste-Watcher-3feb.pdf ; Ismea 2025 (via QuiFinanza) https://quifinanza.it/lifestyle/food-economy/consumo-prodotti-freschi-novembre-2025/938803/ ; Sharp survey (The Grocer) https://www.thegrocer.co.uk/comment-and-opinion/chilling-news/348162.article ; YouGov https://yougov.com/en-gb/articles/3835-whats-your-fridge ; UK waste poll https://www.edinburghnews.scotsman.com/read-this/british-homes-are-most-likely-to-bin-bread-salad-leaves-and-bananas-according-to-study-3857021
