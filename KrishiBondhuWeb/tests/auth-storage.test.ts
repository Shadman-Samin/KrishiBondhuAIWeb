import { afterAll, beforeEach, expect, test } from "bun:test";
import {
  loadChatStore,
  saveActiveChatId,
  saveChatStore,
  type ChatSession,
} from "../src/lib/chat-sessions";

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
  removeItem: (key: string) => values.delete(key),
};

beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
});

afterAll(() => {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

function chat(id: string): ChatSession {
  return {
    id,
    title: id,
    createdAt: 1000,
    updatedAt: 1000,
    messages: [{ role: "user", content: `Private question from ${id}` }],
  };
}

test("signing in neither imports nor deletes existing guest history", () => {
  const guest = JSON.stringify({ version: 1, sessions: [chat("guest")] });
  const legacy = JSON.stringify([{ role: "user", content: "Old guest question" }]);
  values.set("kb_chat_sessions_v1", guest);
  values.set("kb_chat_history", legacy);

  expect(loadChatStore("farmer-a")).toEqual({ sessions: [], activeId: null });
  expect(values.get("kb_chat_sessions_v1")).toBe(guest);
  expect(values.get("kb_chat_history")).toBe(legacy);
});

test("two accounts keep separate chats and active selections in the same browser", () => {
  saveChatStore([chat("a-first"), chat("a-second")], "farmer-a");
  saveActiveChatId("a-second", "farmer-a");
  expect(loadChatStore("farmer-b")).toEqual({ sessions: [], activeId: null });

  saveChatStore([chat("b-first"), chat("b-second")], "farmer-b");
  saveActiveChatId("b-second", "farmer-b");
  expect(loadChatStore("farmer-a").sessions.map((session) => session.id)).toEqual([
    "a-first",
    "a-second",
  ]);
  expect(loadChatStore("farmer-a").activeId).toBe("a-second");
  expect(loadChatStore("farmer-b").activeId).toBe("b-second");

  saveChatStore([], "farmer-b");
  saveActiveChatId(null, "farmer-b");
  expect(loadChatStore("farmer-a").sessions).toHaveLength(2);
  expect(loadChatStore("farmer-b")).toEqual({ sessions: [], activeId: null });
});

test("corrupt account storage cannot fall back to another account or guest data", () => {
  values.set("kb_chat_sessions_v1_farmer-a", "broken json");
  values.set("kb_chat_history", JSON.stringify([{ role: "user", content: "Guest" }]));
  expect(loadChatStore("farmer-a")).toEqual({ sessions: [], activeId: null });
});

test("unavailable browser storage returns an error result without throwing", () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("Storage disabled");
    },
  });
  expect(loadChatStore("farmer-a")).toEqual({ sessions: [], activeId: null });
  expect(saveChatStore([chat("a-first")], "farmer-a")).toBe(false);
  expect(() => saveActiveChatId(null, "farmer-a")).not.toThrow();
});
