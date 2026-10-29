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
    "You're in! Send me a photo or PDF of your latest supermarket receipt whenever you're ready. No need to hide anything: I remove card digits and loyalty numbers from what I keep. You can still cover them if you'd rather.",
  photoTip:
    "Tip for photos: close up, flat, in good light, with the receipt filling the frame. Long receipts work best as a file or PDF.",
  unrelated: "I can help with receipts, tonight's ideas and your fridge. What do you need?",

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
  decline: "Decline",
  waitlist: "Waitlist",
};
