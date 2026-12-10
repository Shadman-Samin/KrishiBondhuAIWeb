import { afterAll, beforeEach, expect, test } from "bun:test";
import { CHAT_SESSIONS_KEY, loadChatStore } from "../src/lib/chat-sessions";

const values = new Map<string, string>();
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
});

afterAll(() => {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

test("a saved interrupted answer reloads with its incomplete marker", () => {
  values.set(
    CHAT_SESSIONS_KEY,
    JSON.stringify({
      version: 1,
      sessions: [
        {
          id: "interrupted-chat",
          title: "Crop question",
          createdAt: 10,
          updatedAt: 20,
          messages: [
            { role: "user", content: "Why are my leaves yellow?" },
            { role: "assistant", content: "First inspect the", incomplete: true },
          ],
        },
      ],
    }),
  );

  expect(loadChatStore(null).sessions[0]?.messages[1]).toEqual({
    role: "assistant",
    content: "First inspect the",
    incomplete: true,
  });
});

test("incomplete is accepted only on assistant messages", () => {
  values.set(
    CHAT_SESSIONS_KEY,
    JSON.stringify({
      version: 1,
      sessions: [
        {
          id: "messages",
          messages: [
            { role: "user", content: "Do not mark me incomplete", incomplete: true },
            { role: "assistant", content: "Normal answer" },
          ],
        },
      ],
    }),
  );

  expect(loadChatStore(null).sessions[0]?.messages).toEqual([
    { role: "assistant", content: "Normal answer" },
  ]);
});
