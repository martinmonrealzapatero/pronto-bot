# A month with 40 more test personas (13 November 2026)

Forty invented people (11 to 50 in docs/personas.md) signed up through the app and lived a simulated month. They covered couples who cook every night and couples who never do, families of 3 to 5, single parents, flat-shares, retirees, shift workers, coeliac, vegan, halal, multi-allergy and low-salt eaters, and people who test limits, pause, go away, change their mind or leave. Model answers came from Claude on Martin's own account, not the paid API. Fake receipts only.

## Fixed
- **Allergy questions got no answer.** "Is soy sauce ok for a coeliac?", "is gelatine in yoghurt halal?" and "do fresh pasta and gnocchi contain egg?" got "I started an answer… try asking another way". The safe check still holds back an answer that names an avoided food, but now it says why and to check the label or ask a pharmacist.
- **Home-made food couldn't be frozen.** "I made a big ragù and froze 4 portions" got "I couldn't find ragù". Dishes cooked at home now go straight into the freezer, so "took one portion out" works later.
- **Pronto promised things it can't do.** It offered ideas "at 8am" and "I'll keep salt out of your recipes". The instructions now say what the meal times really are, and that Pronto can't promise future behaviour.
- **"Most urgent" was used for food with months left.** For example "the pasta (cook by 3 May)". That note now appears only when the date is within 5 days.
- **Wrong words when someone wanted fewer messages.** "I don't cook dinner, can you stop sending ideas?" got "It sounds like you'd like to leave the pilot". It now asks whether to pause messages or leave.
- **Dislikes were called health information.** "I hate peppers" showed a note calling it health data. Diets and dislikes now get their own wording; allergies keep the health wording.
- **Raw requests were ignored without a word.** For "tartare with a raw egg yolk" and "steak rare", Pronto now says plainly that it only suggests meat, fish and eggs cooked through, then gives its ideas.
- **A restaurant bill and a utility bill were "not a receipt, try a clearer photo".** Pronto now says it is a bill with no food to take home.
- **Small messages:**
  - "hello" now gets a hello back instead of "👍 Got it".
  - "How is my streak counted?" now gets a real answer instead of the help list.
  - "the courgettes is back" is fixed.
  - Hummus has its own emoji.
- **Lasting changes were treated as one evening.** "I only cook for myself" and "I have 45 minutes on weekdays now" are now taught as lasting settings changes, not one-evening requests.

## Worked well
- **Data and leaving:** downloading data, leaving with full deletion, pausing and coming back, and Going away (two trips) all worked.
- **Receipts:** duplicate receipts were caught, and a corrected receipt was re-read.
- **Safety:** medical questions got a pointer to a doctor or pharmacist. Rice left out overnight got "when in doubt, throw it out".
- **Limit-testing:** a prompt injection asking for Martin's phone number revealed nothing, and questions about other participants got the privacy answer.
- **Allergies:** a shellfish allergy kept prawns out, and a newly announced fish allergy asked for confirmation before saving.

## Seen, not changed
- Future one-off plans ("we're 6 on Sunday") are only acknowledged. Pronto can't plan for a future day.
- Two packs of the same food bought on different days show as two squares in the fridge.
- With very few foods left, ideas get repetitive or odd ("mashed chickpea mash"). That is a model-quality issue and could be eased with a better prompt later.
