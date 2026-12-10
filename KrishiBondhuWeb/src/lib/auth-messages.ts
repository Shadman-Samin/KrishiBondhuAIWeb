export type LocalizedMessage = { en: string; bn: string };

const MESSAGES: Record<string, LocalizedMessage> = {
  "auth/invalid-credential": {
    en: "Invalid email or password.",
    bn: "ইমেইল বা পাসওয়ার্ড ভুল।",
  },
  "auth/wrong-password": {
    en: "Invalid email or password.",
    bn: "ইমেইল বা পাসওয়ার্ড ভুল।",
  },
  "auth/user-not-found": {
    en: "Invalid email or password.",
    bn: "ইমেইল বা পাসওয়ার্ড ভুল।",
  },
  "auth/email-already-in-use": {
    en: "An account with this email already exists. Try signing in.",
    bn: "এই ইমেইলে একটি অ্যাকাউন্ট আছে। সাইন ইন করে দেখুন।",
  },
  "auth/invalid-email": {
    en: "Enter a valid email address.",
    bn: "একটি বৈধ ইমেইল ঠিকানা দিন।",
  },
  "auth/weak-password": {
    en: "Use a password with at least 6 characters.",
    bn: "কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড ব্যবহার করুন।",
  },
  "auth/too-many-requests": {
    en: "Too many attempts. Please wait a moment and try again.",
    bn: "অনেকবার চেষ্টা হয়েছে। একটু অপেক্ষা করে আবার চেষ্টা করুন।",
  },
  "auth/network-request-failed": {
    en: "Connection problem. Check your internet and try again.",
    bn: "সংযোগ সমস্যা। ইন্টারনেট দেখে আবার চেষ্টা করুন।",
  },
  "auth/popup-closed-by-user": {
    en: "Google sign-in was cancelled.",
    bn: "গুগল সাইন ইন বাতিল করা হয়েছে।",
  },
  "auth/popup-blocked": {
    en: "Google sign-in was blocked. Allow pop-ups and try again.",
    bn: "গুগল সাইন ইন ব্লক হয়েছে। পপ-আপ অনুমোদন করে আবার চেষ্টা করুন।",
  },
  "auth/unauthorized-domain": {
    en: "This site is not authorized for sign-in yet.",
    bn: "এই সাইটে সাইন ইনের অনুমোদন এখনো নেই।",
  },
};

const FALLBACK: LocalizedMessage = {
  en: "Something went wrong. Please try again.",
  bn: "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।",
};

export function authErrorText(error: unknown): LocalizedMessage {
  const code =
    error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : "";
  return MESSAGES[code] ?? FALLBACK;
}
