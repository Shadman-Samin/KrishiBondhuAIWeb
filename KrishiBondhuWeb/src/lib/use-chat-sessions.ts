import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChatMessage } from "@/lib/model-api";
import {
  capMessages,
  capSessions,
  loadChatStore,
  newSessionId,
  saveActiveChatId,
  saveChatStore,
  titleFromText,
  type ChatSession,
} from "@/lib/chat-sessions";

export function useChatSessions(ownerUid: string | null) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadedOwner, setLoadedOwner] = useState<string | null | undefined>(undefined);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    const loaded = loadChatStore(ownerUid);
    setSessions(loaded.sessions);
    setActiveId(loaded.activeId);
    setLoadedOwner(ownerUid);
  }, [ownerUid]);

  const ready = loadedOwner === ownerUid;

  useEffect(() => {
    if (!ready) return;
    setStorageError(!saveChatStore(sessions, ownerUid));
  }, [sessions, ready, ownerUid]);

  useEffect(() => {
    if (!ready) return;
    saveActiveChatId(activeId, ownerUid);
  }, [activeId, ready, ownerUid]);

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeId) ?? null,
    [activeId, sessions],
  );

  const createSession = useCallback((firstMessage: ChatMessage) => {
    const now = Date.now();
    const session: ChatSession = {
      id: newSessionId(),
      title: titleFromText(firstMessage.content),
      createdAt: now,
      updatedAt: now,
      messages: [firstMessage],
    };
    setSessions((prev) => capSessions([session, ...prev]));
    setActiveId(session.id);
    return session.id;
  }, []);

  const appendMessage = useCallback((sessionId: string, message: ChatMessage) => {
    setSessions((prev) =>
      capSessions(
        prev.map((session) =>
          session.id === sessionId
            ? {
                ...session,
                messages: capMessages([...session.messages, message]),
                updatedAt: Date.now(),
              }
            : session,
        ),
      ),
    );
  }, []);

  const renameSession = useCallback((sessionId: string, title: string) => {
    const nextTitle = title.trim();
    if (!nextTitle) return;
    setSessions((prev) =>
      prev.map((session) =>
        session.id === sessionId ? { ...session, title: nextTitle.slice(0, 80) } : session,
      ),
    );
  }, []);

  const deleteSession = useCallback(
    (sessionId: string) => {
      const next = sessions.filter((session) => session.id !== sessionId);
      setSessions(next);
      setActiveId((current) => (current === sessionId ? (next[0]?.id ?? null) : current));
    },
    [sessions],
  );

  const clearAll = useCallback(() => {
    setSessions([]);
    setActiveId(null);
  }, []);

  const selectSession = useCallback((sessionId: string) => {
    setActiveId(sessionId);
  }, []);

  const newChat = useCallback(() => {
    setActiveId(null);
  }, []);

  return {
    sessions,
    activeId,
    activeSession,
    messages: activeSession?.messages ?? [],
    ready,
    storageError,
    createSession,
    appendMessage,
    renameSession,
    deleteSession,
    clearAll,
    selectSession,
    newChat,
  };
}
