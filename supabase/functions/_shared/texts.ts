// Every message Pronto sends in sign-up, from docs/scripts.md.
// Change wording here, not in the handlers.

export const FORM_URL = "https://tally.so/r/Eqk4l4";
export const FORM_VERSION = "v0.4";

export const T = {
  welcome:
    "Hi, I'm Pronto, part of Project Tavola, a small food experiment run by Martin. To join, please fill in this short sign-up (about 4 minutes). It includes the privacy notice and your consent.",
  openForm: "Open the sign-up form",
  alreadySignedUp: "You're already signed up.",
  formReceived:
    "Thanks, I got your sign-up. Martin approves each one to keep the group small, and I'll message you as soon as you're in.",
  notMe: "That wasn't me",
  nudge: "Just a reminder: your Project Tavola sign-up is still open. It takes about 4 minutes.",
  declined:
    "Thanks for your interest in Project Tavola. I can't take you into the pilot right now, so I've deleted your sign-up answers. You're welcome to try again later.",
  full: "The pilot is full right now. Want to be on the waiting list?",
  onWaitlist: "You're on the waiting list. I'll message you if a place opens.",
  yes: "Yes",
  no: "No",

  tzQuestion: "Are you on Rome time?",
  tzElsewhere: "Somewhere else",
  tzCity: "Which city are you in? I'll use its time zone.",
  mealsQuestion: "When would you like meal ideas?",
  dinnerOnly: "Dinner only",
  lunchAndDinner: "Lunch and dinner",
  cookQuestion: "On a normal weekday, how long do you usually spend cooking?",
  cookOptions: [
    ["Under 15 min", 15],
    ["15–30 min", 30],
    ["30–45 min", 45],
    ["More than 45 min", 60],
  ] as [string, number][],
  breakfastQuestion: "What do you usually have for breakfast? Tap all that apply.",
  breakfastOptions: [
    ["Yoghurt or skyr", "yoghurt_or_skyr"],
    ["Bread or toast", "bread_or_toast"],
    ["Eggs", "eggs"],
    ["Cereal or oats", "cereal_or_oats"],
    ["Fruit", "fruit"],
    ["Just coffee", "coffee_only"],
    ["Something else", "other"],
    ["Nothing", "none"],
  ] as [string, string][],
  done: "Done",
  breakfastDays: "How many mornings a week?",
  breakfastDaysOptions: [
    ["1 to 3", "1_to_3"],
    ["4 to 6", "4_to_6"],
    ["Every day", "every_day"],
  ] as [string, string][],
  breakfastOther: "What else do you have? A few words is fine.",
  exclusionsFollowUp: "To keep your meal ideas safe, which foods should I always leave out? A few words is fine.",

  youreIn:
    "You're in! 🎉 Send me a photo or PDF of your latest supermarket receipt whenever you're ready. No need to hide anything: I remove card digits and loyalty numbers from what I keep. You can still cover them if you'd rather.",
  // Sent together with "You're in!", so sign-up ends with one message.
  photoTip: "📸 Tip: close up, flat, in good light. Long receipts work best as a file.",
  buttonsHint: "👇 Use the buttons below for meal ideas, your fridge, help, or to report a problem to Martin.",
  unrelated: "I can help with receipts, tonight's ideas and your fridge. What do you need?",

  // What Pronto can do (/help, and when a message isn't understood).
  // Approved by Martin, 1 November 2026.
  help: [
    "<b>Here's what you can ask me</b>",
    "🧾 Send a receipt: tap 📎, then a photo or PDF, and I'll add it to your fridge",
    "🍽️ \"Ideas for tonight\" or \"something quick for lunch\"",
    "👥 \"Cooking for 3 tonight\"",
    "⏱️ \"Only 15 minutes today\"",
    "🔄 \"Other options\", for more ideas",
    "🧊 \"What's in my fridge?\" · /fridge",
    "📅 \"When does the chicken expire?\" or \"What's expiring soon?\"",
    "✅ \"We're out of milk\", and I'll update your list",
    "⏸️ \"Pause\" or \"I want to leave\", any time",
    "🔒 \"What do you do with my data?\"",
    "",
    "Use the buttons below any time, or just type ideas, fridge or help. If I get something wrong, tap ⚠️ Report a problem.",
  ].join("\n"),
  useByFromLabel: "from the label",
  useByEstimated: "estimated, check the pack",
  useBySimilarLabel: "estimated from a similar label, check the pack",
  useByMayHave: "may have, no date",
  useByKeeps: "keeps for months",
  useByFrozen: "frozen, keeps for months",
  // How much is left (approved by Martin).
  amountUnopened: (packs: number) => (packs > 1 ? `${packs} packs, unopened` : "unopened"),
  amountOpened: "opened, some left",
  // Approved by Martin: "12 individual eggs".
  piecesOf: (n: number, name: string) => `${n} individual ${/\begg/i.test(name) ? "eggs" : "pieces"}`,
  amountPieces: (n: number, name: string) => `${T.piecesOf(n, name)}, unopened`,
  amountLow: "running low",
  usedIn: (n: number) => `used in ${n} meal${n === 1 ? "" : "s"} so far`,
  amountUsedIn: (n: number) => `opened, used in ${n} meal${n === 1 ? "" : "s"} so far`,
  amountNote: "I only know whether a pack is opened and how often you've cooked with it, not exactly how much is left.",
  nothingDueSoon: "Nothing in your fridge needs using in the next 3 days.",

  // Receipts (scripts sections 2, 3, 4 and 12).
  gotIt: "Got it. Reading it now.",
  looksRight: "Looks right",
  somethingsOff: "Something's off",
  offPrompt: "Thanks for catching that. Tell me which item and what it should be, and I'll fix it.",
  fixed: "Thanks, I've fixed it. Here's the updated list:",
  labelPhoto:
    "Quick favour: could you send photos of the labels on the meat and other fresh foods (one photo or several)? I'll read the use-by dates so I don't have to guess.",
  skip: "Skip",
  labelSkipped: "No problem. I'll use cautious dates, so some alerts may come earlier than needed.",
  labelThanks: "Thanks, that helps. I've updated the dates.",
  labelNoDate: "I couldn't read a date on that photo, so I've kept the estimated dates. Check the pack before eating.",
  notReceipt: "That doesn't look like a receipt. Try a clearer photo of the whole receipt, or a PDF.",
  notGroceryBill: "This looks like a bill with no food to take home (a restaurant or a utility bill, for example), so there's nothing to add to your fridge. Supermarket and food-shop receipts are the ones that fill it.",
  totalMismatch: "I might have missed something. Martin will check it and I'll confirm shortly.",
  // New wording, waiting for Martin's approval:
  cantRead: "I still can't read this receipt, so I haven't added anything. A PDF or e-receipt works best, if your supermarket offers one.",
  receiptTooLong: "I couldn't read this receipt, so I haven't added anything. If the photo was dark or at an angle, try a straight one in good light. A very long receipt is still too much for me, and sending it again won't help.",
  rereadFailed: "I couldn't read the receipt again just now. Your list stays as it was.",
  serviceProblem: "I'm having trouble right now. I'll try again soon, so no need to resend.",
  uncertain:
    "Some lines were hard to read. Could you send the receipt as a file or PDF instead, or as two photos, one of each half? That keeps more detail.",
  // Approved by Martin, 1 November 2026.
  firstHalf: "Got the first half. Now send the other half.",
  halfOrWhole: "Got it. Is this the whole receipt, or one of two halves?",
  wholeReceipt: "Whole receipt",
  oneOfTwo: "One of two halves",
  waitingOtherHalf: "I'm waiting for the other half of the receipt. If that photo was the whole receipt, tap below.",
  receiptDropped: "OK, I've dropped that receipt.",
  duplicateAsk: (store: string, total: string) =>
    `This looks like a receipt you've already sent me (${store}, €${total}). Is it the same one?`,
  sameReceipt: "Same receipt",
  newReceipt: "It's a new one",
  keptOneCopy: "OK, I've kept just one copy.",

  // Leaving the pilot (scripts section 10).
  forwardedNoAction: "That's a forwarded message, so I haven't changed anything. If you want me to, write it to me yourself.",
  leaveAsk: "Do you want me to pause my messages for now, or do you want to leave the pilot?",
  pauseMessages: "Pause messages",
  leaveAndDelete: "Leave and delete my data",
  keepGoing: "Keep going",
  paused: "Paused. Message me any time to start again.",
  leaveDone:
    "Done. I've permanently deleted everything we held about you: receipts, fridge items, logs, settings and sign-up answers. This can't be undone. Thank you for trying Pronto.",
  carryOn: "Great, carry on.",
  ownerLeft: (code: string) =>
    `${code} left the pilot and their data was deleted. Please delete their Tally submission and empty Tally's Trash.`,

  // Privacy question (scripts section 11).
  privacy:
    "Short version: we read your receipts with an AI service, keep the extracted items until 60 days after the pilot ends, and we don't store the receipt image. Full notice: https://docs.google.com/document/d/17C6XPpp8Dcy_BtVXnA43Zf122FfDXGzcKK2NIJejsbw/edit?usp=sharing. To leave and delete everything, just tell me.",

  // Free-text replies. Approved by Martin, 1 November 2026.
  welcomeBack: "Welcome back! Your messages are on again.",
  // New wording, waiting for Martin's approval (test suite fixes, 1 November):
  answerFirst: "Before any ideas, I need your answer to the question above, so I can keep your meals safe.",
  privacyMessages: "I don't keep the text of your messages, only what kind of request each one was. I can't share anything about other people in the pilot. For a copy of everything I hold about you, just ask and Martin will send it. To contact Martin, see the privacy notice.",
  whichFood: "Which food do you mean?",
  onlyReceiptsAndText: "I can read receipts (a photo or PDF, one at a time) and typed messages, but not this kind of message. Tap ❓ Help to see what I can do.",
  markGoneAsk: "Throwing it out?",
  markGone: (name: string) => `🗑 Mark the ${name} as gone`,
  waitingApproval: "Your sign-up is waiting for Martin's approval. I'll message you as soon as you're in.",
  waitingApprovalReceipt: "Your sign-up is waiting for Martin's approval. Once you're in, send me your receipts and I'll read them. I haven't kept this one.",
  maxServings: (n: number) => `I can plan meals for up to ${n} people.`,
  preferencesUpdated: "Got it, I've updated that.",
  leftCheck: (name: string, n: number) => `You've used the ${name} in ${n} meals now. Is there any left?`,
  leftSome: "Some left",
  leftLow: "Running low",
  leftGone: "All gone",
  leftKept: (name: string) => `Thanks, the ${name} stays on your list.`,
  whichOfGroup: (group: string) => `Which ${group} should I always leave out? A few words is fine.`,
  oldReceipt: (on: string, names: string) =>
    `⚠️ This receipt is from ${on}, so I've counted dates from then: ${names} may be past their date. Check them before eating, and when in doubt, throw it out.`,
  unfrozen: (names: string) => `OK, the ${names} went back out of the freezer, with the same date as before.`,
  formCodeExpired: "Your sign-up link had expired, so I couldn't use that form. Send /start and I'll give you a new link.",
  ownerExpiredForm: (code: string) =>
    `A sign-up form came in with an expired code (${code}). I didn't save it and told them to send /start. Please delete that submission in Tally.`,
  setupLeaveOut: (foods: string) => `Got it, I'll always leave out: ${foods}.`,
  dataCopyAsked: "I've asked Martin to send you a file with everything I hold about you. It will come here in this chat.",
  ownerDataCopy: (code: string) => `${code} asked for a copy of their data. Send it with /export ${code}`,
  loneHalf: "The other half didn't come, so I've read this half on its own. I couldn't check the total, because part of the receipt is missing.",
  notMeDone: "Thanks for telling me. I've cancelled that sign-up and let Martin know. If you'd like to join yourself, use the new link below.",
  openedToFridge: (name: string, by: string) => `Got it: the ${name} is open, so I've moved it to the fridge. Use it by ${by}.`,
  openedNoted: (name: string) => `Got it: the ${name} is open.`,
  notOpened: (name: string) => `Got it: the ${name} isn't open yet.`,
  labelDate: (name: string, by: string) => `📅 ${name} · use by ${by} <i>(from the label)</i>`,
  labelMore: (names: string) => `Still to check: ${names}. Send ${names.includes(",") ? "those labels" : "that label"} too, or tap Skip.`,
  labelNotMatched: "I can see a food label, but I couldn't match its date to anything on your list. Send a receipt first, then the label.",
  countFixed: (name: string, count: string) => `Got it: ${name} · ${count}.`,
  // A frozen food asked for by name (USDA: thaw in the fridge, or sealed in cold water and cook straight away).
  askedFrozen: (names: string) => `The ${names} ${/s\b/.test(names) ? "are" : "is"} in your freezer. Already defrosted? Then go ahead. If not: in the sealed bag in cold water for about 30 minutes, then cook straight away. Tell me "defrosted the ${names}" and I'll update your list.`,
  countGone: (name: string) => `Got it: ${name} is finished, off your list.`,
  piecesOrPacks: (name: string, n: number) => `${name}: do you mean ${n} ${n === 1 ? "piece" : "pieces"} left, or ${n} ${n === 1 ? "pack" : "packs"}?`,
  piecesLeft: (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`,
  packsLeft: (n: number) => `${n} ${n === 1 ? "pack" : "packs"}`,
  piecesLeftOpen: (n: number) => `${n} ${n === 1 ? "piece" : "pieces"} left in the open pack`,
  labelEstimated: (name: string, by: string, from: string) => `📅 ${name} · use by ${by} <i>(estimated from the ${from} label)</i>`,
  labelEstimatedNote: "Estimates are kept on the early side, to be safe. Send their own labels if you'd like exact dates.",
  lunchCheck: "🥪 Did you have lunch at home today? If you cooked, tell me in a few words what you had (for example \"pasta with pesto\"), and I'll update your fridge.",
  stopAsking: "Stop asking",
  lunchStopped: "OK, I won't ask about lunch again. You can still tell me any time what you ate.",
  foodAdded: (name: string, by: string) => by ? `Added ${name} to your list (use by ${by}, estimated: check the pack).` : `Added ${name} to your list.`,
  alreadyListed: (names: string) => `Already on your list: ${names}.`,
  foodsAdded: (names: string) => `On your list now: ${names}. Their dates are my estimates: check the packs.`,
  typedRaw: (names: string, old: boolean) => `⚠ Check the date on the pack of the ${names} before you cook ${/ and the |s$/.test(names) ? "them" : "it"}, and tell me the date. ${old ? "Until then I leave it out of your dinners." : "Until then I count on today only."}`,
  typedOld: "Some of that sounds old, so check the dates on the packs first. Then tell me only the foods that are still good, and I'll find a dinner with those.",
  fromFreezer: "From your freezer: cook it as the pack says.",
  cookingQuestionFailed: "I'm not sure about that one. Follow the pack instructions, and cook meat and eggs until there's no pink left.",
  chatAck: "👍 Got it.",
  clearKept: "Okay, nothing changed. Your list is as it was.",
  // Official guidance (USDA FSIS "Leftovers and food safety"; NHS on reheating rice). Not medical advice.
  leftovers: "Cooked leftovers: cool them within 2 hours, keep them in the fridge, and eat them within 3 to 4 days. Freeze what you won't eat by then. Reheat until steaming hot all the way through. When in doubt, throw it out.",
  leftoversRice: "Cooked rice: cool it quickly (within an hour if you can), keep it in the fridge and eat it within 1 day. Reheat it only once, until steaming hot. If you won't eat it tomorrow, freeze it. When in doubt, throw it out.",
  hello: "Hi! 👋 Ask me what to cook, tell me what you've finished, or add a receipt and I'll update your fridge.",
  streakHow: "Your streak counts the days in a row that you keep your kitchen up to date: adding a receipt, tapping an idea, answering one of my questions, or marking a food as finished, opened or frozen. Just opening the app doesn't count. If you miss a day, a streak freeze covers it: you start with 1, earn another every 7 days in a row, and can hold 2. Days you're away don't count against you.",
  openAvoided: "My answer mentioned something on your avoid list, so I've held it back. To check whether a product is safe for you, read the allergens on its label, or ask a pharmacist.",
  notUnderstood: "Sorry, I didn't quite get that. You can tell me what you ate, finished, opened or froze, ask what to cook, or tap ❓ Help.",
  correctionNoChange: "I read the receipt again and the list stays the same. Tell me which item is wrong and what it should be, for example \"it's 1 yoghurt, not 2\".",
  oneTapTyped: (name: string, choice: string) => `👍 Got it: ${name} · ${choice}.`,
  reportAsk: "What went wrong? A few words is fine. If you like, swipe left on the message that went wrong first (Telegram's Reply), so Martin sees it too. I'll send this to Martin with my last reply, so he can fix it.",
  reportOffer: "Sorry about that. Want to tell Martin so he can fix it?",
  reportIt: "⚠️ Report it",
  reportSent: "Thanks, I've sent it to Martin.",
  reportCancelled: "OK, nothing sent.",
  labelOdd: (name: string, read: string, short: string) =>
    `📅 I read ${read} for the ${name}, which is unusual for it. Is that what the label says? If it's a different date, just type it, for example "${short} 5 Nov".`,
  labelOddYes: (name: string, read: string) => `${name}: yes, ${read}`,
  labelOddNo: (name: string) => `${name}: keep the estimate`,
  labelOddKept: (name: string) => `OK, I've kept the cautious estimate for the ${name}.`,
  dateSet: (name: string, by: string) => `📅 Got it: ${name} · use by ${by} (from you).`,
  // A typed date that has passed (Martin, 27 Dec).
  dateWhich: (name: string, date: string) => `📅 The ${name}: is ${date} the expiry date, or the day you bought it?`,
  expiryDate: "Expiry date",
  purchaseDate: "Purchase date",
  dateExpired: (name: string, date: string) => `Got it: the ${name} expired on ${date}, so I leave it out of your dinners.`,
  dateBought: (name: string, date: string, by: string) => `Got it: you bought the ${name} on ${date}. I count on it until ${by}, estimated: check the pack.`,
  dateBoughtOld: (name: string, date: string, days: number) => `Got it: you bought the ${name} on ${date}. It usually keeps about ${days} days, so I leave it out of your dinners. If the pack has a later date, tell me "${name} use by" and that date.`,
  dateDone: "That one is already sorted.",
  dateNotUnderstood: (name: string) => `I couldn't tell which date you mean for the ${name}. Try for example "${name} 5 Nov".`,
  stillGot: (name: string) => `Still got the ${name}?`,
  stockYes: "Some left",
  stockLow: "Running low",
  stockGone: "All gone",
  updateButton: "✏️ Update",
  updateWhich: "Which one has changed? These are the ones I'm least sure about.",
  updateNothing: "Your list looks up to date.",
  useToday: (names: string) => `⏰ <b>Use today:</b> ${names}.`,
  useTomorrow: (names: string) => `<b>Tomorrow:</b> ${names}.`,
  freezeIfNot: "Can't cook them today? Freeze them now.",
  byDate: "By date",
  today: "Today",
  pastDate: "Past its date",
  noDate: "No rush",
  inFreezer: (n: number) => `${n} in the freezer`,
  inPantry: (n: number) => `${n} in the pantry`,
  fridgeEmptyHere: "Nothing here.",
  datesNote: "🏷️ date from the label · the others are estimates",
  datesEstimated: "Dates are estimates: check the pack.",
  itemsCount: (n: number) => `${n} item${n === 1 ? "" : "s"}`,
  awaySet: (back: string) => `Got it, enjoy! No meal ideas or reminders until ${back}. Tell me "I'm back" if you're home sooner.`,
  awaySetLater: (from: string, back: string) => `Got it! From ${from}, no meal ideas or reminders until you're back on ${back}. Enjoy, and tell me "I'm back" if plans change.`,
  awayWhen: "When will you be back? For example \"back on Wednesday\" or \"away for the weekend\".",
  welcomeHome: "Welcome back! Meal ideas and reminders are on again.",
  enoughFor: (n: number) => `probably enough for ${n}`,
  onlyEnoughFor: (n: number) => (n > 0 ? `probably only enough for about ${n}` : "probably not enough"),
  suggestIt: "📨 Suggest it to Martin",
  suggestionSent: "Thanks, I've passed the idea to Martin, without your name.",
  ownerFeature: (label: string) => `💡 Someone asked for something Pronto can't do yet: ${label}.`,
  fridgeBack: (names: string) => `OK, ${names}: back on your list.`,
  notAvailable: "I can't do that yet. For now I read receipts, keep your fridge list and suggest meals from it.",
  filterStays: "I always leave out the foods you've told me to avoid, even just once, so I can't add that.",
  ideaAlreadyChosen: "You've already picked one of today's ideas. Ask me for new ideas any time.",
  fridgeMarked: (names: string) => `Got it: ${names} finished.`,
  // Thrown away, kept apart from finished (Martin, 23 Nov).
  fridgeBinned: (names: string) => `Got it: ${names} thrown away. I keep that apart from food you used in time.`,
  onePackGone: (name: string, left: number) => `Got it, one pack of ${name} finished. ${left} left.`,
  fridgeLow: (names: string) => `Got it. I've marked ${names} as running low.`,
  fridgeNotFound: (names: string) => `I couldn't find ${names} in your fridge list.`,
  // A later word beats an earlier tap (history.ts, Martin 18 November).
  revived: (name: string, day: string) => `You'd marked the ${name} as finished or thrown away on ${day}, so I've put it back on your list.`,
  goneEarlier: (name: string, day: string) => `The ${name} isn't on your list: it was marked as finished or thrown away on ${day}. Still have it? Tap below.`,
  stillHaveIt: (name: string) => `🔄 I still have the ${name}`,
  revivedTap: (name: string) => `OK, the ${name} is back on your list.`,
  fridgeAlreadyGone: (names: string) => `${names.charAt(0).toUpperCase() + names.slice(1)}: already marked as finished.`,
  fridgeEmpty: "Your list is empty on my side. Add a receipt, or tell me 3 or 4 foods you have and I'll suggest dinner.",
  // Food on the list, but none of it to cook with now: say why, by name.
  nothingReady: (frozen: string[], past: string[]) => {
    const names = (l: string[]) => l.length > 3 ? `${l.slice(0, 3).join(", ")} and ${l.length - 3} more` : l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0];
    const parts = [frozen.length ? `in the freezer: ${names(frozen)}` : "", past.length ? `past the date I have: ${names(past)}` : ""].filter(Boolean);
    return `Nothing on your list is ready to cook now${parts.length ? ` (${parts.join("; ")})` : ""}.${frozen.length ? " Want to cook something frozen? Ask me for it by name." : ""} Check your kitchen, or add a receipt.`;
  },
  // Dinner from foods they typed while the list is empty (typed-dinner.ts).
  typedNothing: "I have no dinner idea for that right now. Tell me 3 or 4 foods you have, and I'll try again.",
  typedDate: "Check the date on each pack first, and leave out anything past it.",
  typedAllAvoided: "I leave out everything on your avoid list, and then nothing was left. Tell me 3 or 4 other foods you have, and I'll suggest dinner.",
  typedLeftOut: "I left out what's on your avoid list.",
  cookThrough: "Cook meat, fish and eggs all the way through.",
  // Settings changes (scripts section 5b).
  justOnce: "Just this once",
  fromNowOn: "From now on",
  // Approved by Martin, 1 November 2026.
  scopeAsk: "Just this once, or from now on?",
  onceOk: "OK, just this once.",
  settingSaved: (what: string) => `Done. From now on: ${what}.`,
  // Allergies and diet in chat. Approved by Martin, 1 November 2026.
  dietListTitle: "<b>Your allergies and diet</b> (I always leave these out):",
  dietAllergyLine: (s: string) => `🚫 Allergies and intolerances: ${s}`,
  dietDietLine: (s: string) => `🥗 Diet: ${s}`,
  dietNone: "You haven't told me about any allergies or a diet.",
  dietHowTo: 'To change it, just tell me, for example "I\'m allergic to kiwi" or "I eat fish again".',
  dietConfirmAdd: (s: string) => `➕ Always leave out: ${s}`,
  dietConfirmRemove: (s: string) => `➖ Stop leaving out: ${s}`,
  dietNotOnList: (s: string) => `${s}: not on your list.`,
  dietConsent:
    "🔒 This is health information. I keep it encrypted, use it only to leave these foods out of your ideas, and you can remove it any time.",
  // Diet or foods avoided by choice: not health data, but a diet can reveal beliefs, so it's still asked first.
  dietConsentDiet:
    "🔒 Before I save it: a diet can say something about your beliefs, so I ask first. I keep it encrypted, use it only to leave these foods out of your ideas, and you can remove it any time.",
  dietAgree: "I agree, save it",
  dietSave: "Save",
  dietCancel: "Cancel",
  dietRemoveAllAsk: "Remove all your allergy and diet information? I'll delete it and stop filtering for it.",
  dietRemoveAll: "Remove all",
  dietSaved: "Saved. Your meal ideas follow this from now on.",
  dietCancelled: "OK, nothing changed.",
  dietRemovedAll: "Done. I've deleted your allergy and diet information.",
  dietUnclear: 'I didn\'t catch the change. Tell me which food to add or remove, for example "I\'m allergic to kiwi".',
  dietExpired: "That change has expired. Please tell me again.",
  dietFailed: "Sorry, I couldn't save that change right now. Please send it again in a few minutes.",

  // Daily meal ideas (scripts section 5, basic version for Release 1).
  ideasHeader: (slot: "breakfast" | "lunch" | "dinner", servings: number, tomorrow = false) =>
    `${slot === "breakfast" ? (tomorrow ? "Breakfast tomorrow" : "Breakfast")
      : slot === "lunch" ? (tomorrow ? "Lunch tomorrow" : "Lunch today")
      : tomorrow ? "Tomorrow evening" : "Tonight"} (${servings} serving${servings === 1 ? "" : "s"})`,
  // Not sure the food is still there (docs/plans/resilience-plan.md).
  usedUp: "Used up",
  notSureLine: (names: string[]) => `Not sure you still have the ${names.join(" and the ")}. Tap to tell me:`,
  checkIntro: "Quick check: tap what you still have and what's used up. Anything you leave stays as it is.",
  checkNothing: "Your list looks up to date to me. If something's wrong, tap it in Fridge or tell me, for example \"finished the milk\".",
  checkHave: (name: string) => `✓ ${name}`,
  checkGone: (name: string) => `✕ ${name}`,
  clearOldButton: "Mark old fresh food as gone",
  clearAsk: "Mark all the fresh food on your list as gone? Cupboard food, drinks and the freezer stay. You can undo this for 24 hours.",
  clearOldAsk: "Mark the fresh food I'm not sure about as gone? Cupboard food, drinks and the freezer stay. You can undo this for 24 hours.",
  clearYes: "Yes, mark it gone",
  clearDone: (n: number) => `Done: ${n} fresh food${n === 1 ? "" : "s"} marked as gone. Your next receipt will fill the list again.`,
  clearNone: "There's no fresh food on your list to clear.",
  clearUndone: (n: number) => `Undone: ${n} food${n === 1 ? "" : "s"} back on your list.`,
  undoButton: "↩️ Undo",
  missingButton: "🧺 Something's missing",
  missingAsk: "Tap the foods you don't have any more. I'll take them off and send new ideas.",
  missingDone: "Send new ideas",
  repairAsk: "Sorry, those ideas used food you don't have. My list was out of date. Tap what's gone and I'll send new ideas:",
  repairAgain: "Sorry, my list is behind, so my ideas keep missing. Two quick fixes: check the foods I'm unsure of, or mark old fresh food as gone. You can also tell Martin.",
  quickCheckButton: "Quick check",
  fewerMessages: "Sorry, that's too much. I've cut back: most days you'll get just the evening ideas, plus a morning note only when meat or fish needs using that day. Other questions are at most a few a week. Would you rather pause messages for now?",
  repairNoIdeas: "Sorry about that. My list may be out of date. Two quick fixes: check the foods I'm unsure of, or mark old fresh food as gone.",
  ifStillHave: (names: string) => `If you still have the ${names}.`,
  cookedThroughOnly: "I only suggest meat, fish and eggs cooked all the way through, so no raw or rare dishes. Here's what I'd make instead:",
  usesToday: (name: string) => `Uses your ${name}, which expires today.`,
  urgentNote: (name: string, by: string) => `⚠ Uses your most urgent item: the ${name} (cook by ${by}).`,
  ateOut: "Ate out",
  skipped: "Skipped",
  cookedOther: "Cooked something else",
  // Approved by Martin, 1 November 2026.
  mayHaveNote: (names: string) => `Needs ${names}, which I think you may have.`,
  // What the number buttons are for (UI round 3: people had to guess).
  ideasPick: "Cooking one of these? Tap its number for the recipe. Ate something else? Tell me with the buttons below.",
  starterPick: "Fancy it? Tap 1 for the recipe. Open your dishes on Home and Pronto adds two more.",
  ideasDisclaimer: "Ideas can be wrong: always check use-by dates and allergens on the pack.",
  mealNoted: "Good choice! Here's the recipe:",
  cookedButton: "✅ Cooked",
  // Cooked something else (scripts section 7).
  whatDidYouMake: "What did you make? A few words is fine.",
  tookOff: (what: string) => `I took off ${what}.`,
  soundsRight: "Sounds right",
  notQuite: "Not quite",
  whatToChange: "What should I change?",
  whichOne: (food: string) => `Which ${food} did you use?`,
  noneOfThese: "None of these",
  // Approved by Martin, 1 November 2026.
  fridgeFixed: "Thanks, I've corrected your fridge.",
  putBack: (names: string) => `I've put back the ${names}.`,
  nowTakenOff: (what: string) => `Now I've taken off ${what}.`,
  cookedOtherNoMatch: "Thanks, noted. I didn't find those foods in your fridge list, so nothing changed.",
  // More ideas (scripts section 5a).
  moreIdeas: "🔄 More ideas",
  thinkWider: "Want me to think wider?",
  stayWithFridge: "Stay with what I have",
  openToBuying: "I'm open to buying a few things",
  moreTime: "⏱️ I have more time",
  lessTime: "⚡ Something quicker",
  buyLine: (items: string) => `Buy: ${items}`,
  backButton: "↩️ Back",
  cookedNoted: "Great, enjoy! I've noted it and updated your fridge.",
  saveFavourite: "⭐ Save to favourites",
  favouriteSaved: (dish: string) => `⭐ Saved: ${dish}. I'll suggest it again when you have the food for it. Your favourites are in My profile.`,
  // Approved by Martin, 1 November 2026.
  recipeRetry: "I couldn't get the recipe just now. Tap to try again.",
  tryAgain: "🔁 Try again",
  recipeSwap: "Sorry, I couldn't make that one fit your list safely. Here are the ideas again, pick another:",
  ideasAvoided: "One of those ideas has a food you leave out now, so I've put them away. Tap for new ones.",
  ideaAvoided: "That idea has a food you leave out now. Ask me for new ideas and I'll make them without it.",
  // Recipe headings (scripts section 6).
  youHave: "You have:",
  youNeedToBuy: "You need to buy:",
  nothing: "nothing",
  steps: "Steps:",
  outcomeNoted: "Thanks, noted.",
  // Scripts 5c, without its buttons until Release 2.
  smallKitchen: "Without a stovetop, Pronto has fewer dishes for you, so some will come back.",
  // Above the Quick dishes when some take longer than Quick; null when they all fit (Martin, 31 Dec).
  // more: dishes that fast were on screen just now, so "nothing" would be untrue.
  quickNote: (limit: number, minutes: number[], more = false): string | null => {
    const slow = minutes.filter((m) => m > limit).sort((a, b) => a - b), fit = minutes.length - slow.length;
    if (!slow.length || fit) return null; // with a quick one among them, the others say "A bit longer" themselves (1 Jan)
    const time = slow[0] === slow[slow.length - 1] ? `${slow[0]} minutes` : `${slow[0]} to ${slow[slow.length - 1]} minutes`;
    return `${more ? "No more dishes" : "Nothing"} in ${limit} minutes with what you have. The ${more ? "next " : ""}fastest ${slow.length === 1 ? "takes" : "take"} ${time}.`;
  },
  leanNote: (what: string): string => `Nothing ${what} with what you have right now. These are the closest.`,
  noIdeas: "I couldn't find a good meal in your list this time. Did you shop since your last receipt? Add it, or tell me what you feel like.",
  resend: "I can't open that receipt any more. Could you send it again?",
  ownerTotalMismatch: (code: string, lines: string, discounts: string, total: string) =>
    `A receipt from ${code} doesn't add up: lines €${lines} minus discounts €${discounts} is not the printed total €${total}. It's in the review queue, and the list is marked tentative.`,

  // Messages to Martin.
  ownerNewSignup: (code: string, household: string, store: string, nights: string) =>
    `New sign-up ${code}: ${household}, shops at ${store}, cooks ${nights} nights a week.`,
  ownerHeadsUp: (cap: number) => `Heads up: ${cap} people are already approved.`,
  ownerAvoids: (kind: string, list: string) => `Avoids (${kind}, from 'Other'): ${list}`,
  ownerOtherUnclear: (kind: string) => `Their 'Other' ${kind} answer was unclear, so I'll ask them after approval.`,
  ownerOtherFailed: (kind: string) =>
    `I couldn't check their 'Other' ${kind} answer with the AI just now, so for now I'm avoiding only what they typed. I'll try again when you approve.`,
  ownerBadCode: (code: string, why: "unknown" | "already linked to another account") =>
    `A sign-up arrived for code ${code}, which is ${why}. I ignored it. It may be a forwarded link.`,
  ownerApproved: (code: string) => `Approved ${code}.`,
  ownerDeclined: (code: string) => `Declined ${code} and deleted their answers. Please delete their Tally submission and empty Tally's Trash.`,
  ownerWaitlisted: (code: string) => `Offered ${code} the waiting list.`,
  ownerNotMe: (code: string) =>
    `${code} says that sign-up wasn't them. I deleted those answers and gave them a new code. Please delete that Tally submission and empty Tally's Trash.`,
  ownerWaitlistNo: (code: string) => `${code} said no to the waiting list, so I deleted their answers. Please delete their Tally submission and empty Tally's Trash.`,
  approve: "Approve",
  // Martin's tools. To Martin only:
  ownerPaused: "⏸️ Pronto is paused. Participants get a short \"paused\" reply, and no scheduled messages go out. You can still use the bot. Send /resumebot to switch it back on.",
  ownerResumed: "▶️ Pronto is back on.",
  ownerSpend: (step: number, spent: number) =>
    `💶 Claude spending this month has passed $${step} (now $${spent.toFixed(2)}). Check it against the spending cap in the Anthropic console.`,
  ownerSpendNow: (today: number, month: number, cap: number | null) =>
    `💶 Claude spending: today $${today.toFixed(2)}, this month $${month.toFixed(2)}${cap ? ` of your $${cap} limit` : ""}.`,
  ownerNearLimit: (pct: number, spent: number, cap: number) =>
    `💶 Claude spending this month is $${spent.toFixed(2)}, ${pct}% of your $${cap} limit. When it reaches the limit, receipts and ideas stop working until you raise it in the Anthropic console (Tavola test workspace). Then tell me the new limit with /limit.`,
  ownerLimitSet: (usd: number) => `👍 Got it: your limit is $${usd} a month. I'll message you at 50% and 80% of it.`,
  ownerLimitHow: "Send /limit and the monthly spending limit you set in the Anthropic console, for example: /limit 5",
  ownerCredit: "⚠️ Claude refused a request: the credit balance looks too low. Receipts and ideas will fail until you top up in the Anthropic console (Tavola workspace).",
  ownerLimit: "⚠️ Claude refused a request: the spending limit has been reached. Receipts and ideas will fail until you raise the limit in the Anthropic console (Tavola workspace).",
  ownerKeyRefused: "⚠️ Claude refused the API key. Check ANTHROPIC_API_KEY in Supabase secrets.",
  ownerWaitlistEmpty: "Nobody is on the waiting list.",
  ownerWaitlistItem: (code: string) => `${code} is on the waiting list.`,
  ownerExportNotFound: (code: string) => `I couldn't find a participant with code ${code} who has started the bot.`,
  ownerExported: (code: string) => `Sent ${code} a file with all their data.`,
  ownerHelp:
    "Your tools:\n/pausebot – pause Pronto for everyone\n/resumebot – switch it back on\n/spend – Claude spending today and this month\n/limit 5 – tell me your monthly spending limit, so I warn you at 50% and 80%\n/waitlist – approve or decline people on the waiting list\n/export CODE – send that participant a file with all their data",
  // Freezer (scripts section 8). Approved by Martin, 1 November 2026.
  frozen: (name: string, plural = false) =>
    `❄️ Got it, the ${name} ${plural ? "are" : "is"} in your freezer now. I'll leave ${plural ? "them" : "it"} out of meal ideas until you take ${plural ? "them" : "it"} out.`,
  frozenLate: "It was past its use-by date: only freeze food before that date.",
  thawing: (name: string, by: string, plural = false) =>
    `🧊 Got it, the ${name} ${plural ? "are" : "is"} defrosting. Keep ${plural ? "them" : "it"} in the fridge, not on the counter, and cook ${plural ? "them" : "it"} by ${by}. I'll put ${plural ? "them" : "it"} first in your ideas.`,
  freezeWhich: (food: string) => `Which ${food} did you freeze?`,
  thawWhich: (food: string) => `Which ${food} did you take out?`,
  homeMadeFrozen: (name: string) => `❄️ Added the ${name} to your freezer. Tell me when you take some out.`,
  alreadyFrozen: (name: string, plural = false) => `The ${name} ${plural ? "are" : "is"} already in your freezer.`,
  alreadyThawing: (name: string, plural = false, by = "") =>
    `The ${name} ${plural ? "are" : "is"} already defrosting in your fridge.${by ? ` Cook ${plural ? "them" : "it"} by ${by}.` : ""}`,
  notInFreezer: (name: string) => `I couldn't find ${name} in your freezer list.`,
  // Freeze it (scripts section 8, wording from the scripts).
  freezeOffer: (by: string) => `You have more meat or fish than you'll probably cook ${by === "today" ? "today" : `by ${by}`}. Freeze any of it?`,
  freezeButton: (name: string) => `Freeze the ${name}`,
  notNow: "Not now",
  notTomorrow: "Not tomorrow",
  // Defrost news. New wording, waiting for Martin's approval:
  defrosted: (name: string, by: string, plural = false) =>
    `👍 Great, the ${name} ${plural ? "are" : "is"} ready. Keep ${plural ? "them" : "it"} in the fridge and cook ${plural ? "them" : "it"} by ${by}.`,
  stillThawing: (name: string, by: string, plural = false) =>
    `No problem: leave the ${name} in the fridge until ${plural ? "they're" : "it's"} soft all the way through. Cook ${plural ? "them" : "it"} by ${by}.`,
  staysFrozen: (name: string, plural = false) =>
    `No problem, the ${name} ${plural ? "stay" : "stays"} in your freezer. I'll leave ${plural ? "them" : "it"} out of ideas for now.`,
  thawedQuick: (name: string, plural = false) =>
    `🧊 Got it. Food defrosted in the microwave or cold water should be cooked straight away, so cook the ${name} today.`,
  defrostDoneButton: "Done",
  // Approved by Martin, 1 November 2026.
  defrostHeadsUp: (name: string, plural = false) =>
    `❄️ For tomorrow: take the frozen ${name} out tonight, so ${plural ? "they defrost" : "it defrosts"} in the fridge overnight?`,
  defrostTonight: (name: string, by: string, plural = false) =>
    `🧊 Great. The ${name} ${plural ? "are" : "is"} defrosting in the fridge overnight. I'll suggest ${plural ? "them" : "it"} tomorrow; cook ${plural ? "them" : "it"} by ${by}.`,
  goneWhich: (food: string) => `Which ${food} is finished?`,
  lowWhich: (food: string) => `Which ${food} is running low?`,
  healthConcern:
    "I can't give health advice, so I'm not the right one to ask about this. Please check with a doctor or pharmacist, or call 112 in an emergency.",
  whichToLeaveOut: "Which food should stay out? Type it again with its name, for example “no nuts” or “no milk”, so I don't guess.",
  readAs: (what: string) => `I took that as: ${what}. Not what you meant? Tap Tweak and tell me.`,
  // Before plain, gentle ideas (Martin, 18 Dec). Doesn't repeat what they said.
  gentleLead:
    "Plain and simple it is. I can't give health advice, so if anything is worrying you, check with a doctor or pharmacist, or call 112 in an emergency.",
  frozenSince: (when: string) => `frozen ${when}`,
  defrostingMark: "defrosting",
  freezerQuestionFailed: "I couldn't answer that just now. Please try again in a moment, or check the pack.",
  // To participants. Approved by Martin, 1 November 2026.
  botPaused: "Pronto is paused for a short while. I'll be back soon, and nothing you've saved is lost.",
  exportCaption: "Here's all the data Pronto holds about you, as a file.",
  decline: "Decline",
  waitlist: "Waitlist",

  // ---------------------------------------------------------------------------
  // Engagement review, 12 November 2026 (docs/engagement-review.md).
  // New wording, waiting for Martin's approval, except where the scripts are quoted.

  // Scripts section 5: after 3 days of silence, asked once. Wording from the scripts.
  silenceCheck: "Still want these ideas?",
  // After [Keep going]:
  silenceKept: "Great, I'll keep them coming.",
  ownerQuiet: (code: string) =>
    `${code} hasn't tapped or written for a few days. I've asked once whether they still want ideas, and I'll stop sending until they come back. A word from you may help more than another message from me.`,
  // Scripts section 5c: the fridge looks empty at the usual send time. Wording from the scripts.
  lowFridge: "Your fridge looks nearly empty on my side. Did you shop since your last receipt?",
  lowFridgeYes: "Yes, I'll send it",
  lowFridgeNo: "No, I'm running low",
  lowFridgeSend: "Great, send it whenever you're ready.",
  lowFridgeLater: "OK. I'll have ideas again as soon as there's food on your list. Add your next receipt when you shop.",
  // Approved but no receipt after two days: one reminder, never repeated.
  firstReceiptNudge: "Ready when you are: add your first receipt and I'll build your kitchen list from it. A photo or a PDF both work.",

  // The Sunday summary (scripts section 9, the summary and the bin question only).
  weekTitle: "<b>Your week with Pronto</b>",
  weekNothing: "Nothing logged this week, and that's fine.",
  // The evening streak warning (streak-warning.ts, Martin, 23 Nov).
  streakReset: (n: number) => `Update your fridge for today: mark a food, add a receipt, or tell me what you cooked. 🔥 It saves your ${n}-day streak, which ends tonight otherwise (no streak freezes left).`,
  streakFreeze: (n: number, left: number) => `Update your fridge for today, so your dinners fit what you have. 🔥 It also keeps your ${n}-day streak: a freeze covered yesterday, and ${left === 1 ? "you have 1 left" : `you have ${left} left`}.`,
  weekSource: "From what you've told me. It's a rough count, not an exact one.",
  binAsk: "Did anything go in the bin this week?",
  // The same four answers as the sign-up form's "how much did you throw away last week?", so the two compare.
  binNone: "None",
  binLittle: "A little",
  binSome: "Some",
  binLot: "A lot",
  binThanks: "Thanks, noted.",
  weekStop: "Stop these summaries",
  weekStopped: "OK, no more weekly summaries. You can turn them back on in Profile.",
  // Weekly email (weekly-email.ts): the one message before the first email.
  emailNews: "📧 New: if Pronto can't send you notifications, or you haven't used it for 3 days, it will email you on Sunday evening the foods to use up that week. Nothing else, and no email in weeks with nothing to use up.\n\nDon't want it? Tap below, or later in My profile, then Notifications.",
  emailNo: "No emails, thanks",
  // Use-up plan (plan.ts): foods with no home meal before their date.
  planFreeze: (names: string) => `🧊 That's more than you'll eat in time: freeze the ${names} today and it keeps for months.`,
  emailStopped: "OK, no emails. You can turn them on again in My profile, then Notifications.",
  weekOn: "Weekly summaries are on. The next one comes on Sunday evening.",

  // "What's in my fridge?" in the app: the Fridge screen shows it.
  fridgeInApp: "Here's your fridge, kept up to date as you go.",
  openFridge: "Open your fridge",
  howToAdd: "In Kitchen, scroll to the bottom and tap <b>Add food</b>. You can type several at once, like \"eggs, rice, tomatoes\". Searching for a food you don't have offers to add it too.\n\nFor a whole shop, <b>+ Receipt</b> is quicker.",
  addFoodNow: "Add food now",

  // Kitchen changes by tap in the app (no AI call).
  binned: (name: string) => `Got it: ${name} thrown away. I keep that apart from food you used in time.`,
  undo: "↩️ Undo",
  undone: (name: string) => `OK, the ${name} is back on your list.`,
  undoTooLate: "That one can't be put back any more. Add it again with a receipt, or tell me what you have.",
  feedbackFixed: (about: string, note: string | null) =>
    `🛠️ Thanks to your report ("${about}"), we fixed it.${note ? " " + note : ""} Thank you for helping make Pronto better!`,
  ideaBuilt: (about: string, note: string | null) =>
    `💡 Your idea ("${about}") is now in Pronto.${note ? " " + note : ""} Thank you!`,
  feedbackNotReproduced: (about: string) =>
    `About your report ("${about}"): we couldn't make it happen on our side yet. If it happens again, a screenshot in the Report tab helps a lot.`,
  keptPastDate: (name: string) =>
    `Thanks, the ${name} stays on your list. My date for it has passed: check the pack, and when in doubt, throw it out.`,
};

// The same messages for people using the Tavola app, where Telegram's own
// buttons and commands don't exist. Only messages that would otherwise point
// to something the app doesn't have are listed. app-channel.ts swaps them in.
// New wording, waiting for Martin's approval.
export const APP_T: Partial<Record<keyof typeof T, string>> = {
  privacyMessages: "I don't keep the text of your messages, only what kind of request each one was. I can't share anything about other people in the pilot. For a copy of everything I hold about you, use Profile, then Download my data. To contact Martin, see the privacy notice.",
  // Matches the app version of the notice: the app keeps the photo, encrypted, up to 48 hours.
  privacy:
    "Short version: we read your receipts with an AI service, keep the list of items until 60 days after the pilot ends, and keep the receipt photo, encrypted, for at most 48 hours. Full notice: https://docs.google.com/document/d/1Jg6wtO-D-xuG0njaSMWndX9wRJY1cxWzh8o3rlbUszY/edit?usp=sharing. To leave and delete everything, just tell me.",
  youreIn:
    "You're in! Add a photo or PDF of your latest supermarket receipt whenever you're ready, with + Receipt on Home or in Kitchen. No need to hide anything: I remove card digits and loyalty numbers from what I keep. You can still cover them if you'd rather.",
  buttonsHint: "Home finds your dishes, Kitchen holds your food, and Profile has your streak and settings. Stuck? Ask me here.",
  help: [
    "<b>Where to find things</b>",
    "<b>Home:</b> dishes from what you have. Say when and what you feel like.",
    "<b>Kitchen:</b> your food and its dates. Tap a food to change it. Add food, at the bottom, adds some without a receipt.",
    "<b>+ Receipt</b>, on Home and in Kitchen: fills your kitchen from a photo or PDF.",
    "<b>Profile:</b> your streak, notifications, settings and your data.",
    "",
    "Ask me here when you're stuck, for example \"can I refreeze the mince?\". \"Pause\" or \"I want to leave\" work any time.",
    "",
    "If I get something wrong, use Report at the bottom.",
  ].join("\n"),
  onlyReceiptsAndText: "I can read receipts (a photo or PDF, one at a time) and typed messages, but not this kind of file.",
  notUnderstood: "Sorry, I didn't quite get that. You can tell me what you ate, finished, opened or froze, or ask what to cook.",
  openAvoided: "My answer mentioned something on your avoid list, so I've held it back. To check whether a product is safe for you, read the allergens on its label, or ask a pharmacist.",
  reportAsk: "What went wrong? A few words is fine. I'll send this to Martin with my last reply, so he can fix it.",
  formCodeExpired: "Your sign-up link had expired, so I couldn't use that form. Open the app again and I'll give you a new link.",
  dataCopyAsked: "You can download everything I hold about you yourself: Profile, then Download my data. It's a file only you receive.",
  paused: "Paused. Open the app and tap Start again whenever you like.",
  lowFridgeYes: "Yes, I'll add it",
  lowFridgeSend: "Great, add it whenever you're ready.",
  labelPhoto:
    "Quick favour: could you add photos of the labels on the meat and other fresh foods (with + Receipt on Home or in Kitchen)? I'll read the use-by dates so I don't have to guess.",
};

// Cuts a long text without splitting an emoji in two.
export const cutText = (s: string, max: number): string => Array.from(s).slice(0, max).join("");
