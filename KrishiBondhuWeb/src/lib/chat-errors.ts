export type ChatErrorCode =
  | "unavailable"
  | "rate_limit"
  | "timeout"
  | "interrupted"
  | "invalid_response"
  | "connection";

export class ChatError extends Error {
  constructor(public readonly code: ChatErrorCode) {
    super(code);
    this.name = "ChatError";
  }
}

export function chatErrorMessage(error: unknown, lang: "en" | "bn"): string {
  const code =
    error instanceof ChatError
      ? error.code
      : error instanceof Error && error.name === "TimeoutError"
        ? "timeout"
        : "connection";
  const messages: Record<ChatErrorCode, [string, string]> = {
    unavailable: [
      "The advisor is temporarily unavailable. Please try again shortly.",
      "পরামর্শদাতা এখন সাময়িকভাবে অনুপলব্ধ। একটু পরে আবার চেষ্টা করুন।",
    ],
    rate_limit: [
      "The advisor is busy. Please wait a little before trying again.",
      "পরামর্শদাতা এখন ব্যস্ত। একটু অপেক্ষা করে আবার চেষ্টা করুন।",
    ],
    timeout: [
      "The reply took too long. Please try again.",
      "উত্তর পেতে বেশি সময় লাগছে। আবার চেষ্টা করুন।",
    ],
    interrupted: [
      "This reply was interrupted and may be incomplete. Please try again.",
      "উত্তর মাঝপথে থেমে গেছে এবং অসম্পূর্ণ হতে পারে। আবার চেষ্টা করুন।",
    ],
    invalid_response: [
      "The advisor returned an unreadable reply. Please try again.",
      "পরামর্শদাতার উত্তর পড়া যাচ্ছে না। আবার চেষ্টা করুন।",
    ],
    connection: [
      "Could not connect to the advisor. Check your connection and try again.",
      "পরামর্শদাতার সঙ্গে সংযোগ হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
    ],
  };
  return messages[code][lang === "bn" ? 1 : 0];
}
