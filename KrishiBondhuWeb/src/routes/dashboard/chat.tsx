import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Bot, History, Loader2, MapPin, MessageCircle, Plus, Send, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { useFarm } from "@/lib/farm-context";
import { DISTRICTS } from "@/lib/weather-api";
import {
  buildContext,
  runAgent,
  streamChat,
  agentAvailable,
  type ChatLang,
  type ChatMessage,
} from "@/lib/model-api";
import { applyAgentActions, revertAgentChanges, type AgentPage } from "@/lib/agent-actions";
import { loadChatStore } from "@/lib/chat-sessions";
import { ChatError, chatErrorMessage } from "@/lib/chat-errors";
import {
  AgentActivityPanel,
  AgentModeSwitch,
  type AgentActivity,
} from "@/components/dashboard/agent-activity";
import { ChatHistoryPanel } from "@/components/dashboard/chat-history";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useChatSessions } from "@/lib/use-chat-sessions";
import { useAuth } from "@/lib/auth";
import {
  canonicalDistrict,
  soilAdvisorPrompt,
  soilContextForDistrict,
  useSoilProfile,
} from "@/lib/soil-profile";

export const Route = createFileRoute("/dashboard/chat")({
  validateSearch: (search: Record<string, unknown>): { soil?: boolean } => ({
    soil: search.soil === true || search.soil === "true" ? true : undefined,
  }),
  component: ChatPage,
});

const QUICK_PROMPTS: { en: string; bn: string; words: string[] }[] = [
  {
    en: "Which crop should I plant this season?",
    bn: "এই মৌসুমে কোন ফসল চাষ করব?",
    words: ["crop", "plant", "season", "rice", "wheat", "lentil", "maize", "sow", "harvest"],
  },
  {
    en: "My rice leaves are turning yellow. What do I do?",
    bn: "আমার ধানের পাতা হলুদ হয়ে যাচ্ছে। কী করব?",
    words: ["yellow", "leaf", "leafs", "disease", "pest", "insect", "fungus", "rot", "blight"],
  },
  {
    en: "Is today good weather for spraying fertilizer?",
    bn: "আজ সার ছিটানোর জন্য আবহাওয়া কি ভালো?",
    words: [
      "weather",
      "rain",
      "rainy",
      "spray",
      "fertilizer",
      "fertiliser",
      "humidity",
      "temperature",
    ],
  },
  {
    en: "Where should I sell my vegetables for a better price?",
    bn: "ভালো দামে সবজি বিক্রি করব কোথায়?",
    words: ["sell", "sale", "price", "market", "bazar", "bazaar", "buyer", "rate"],
  },
];

const AGENT_PROMPTS = [
  {
    en: "Add tomatoes planted today to my farm and check the weather.",
    bn: "আজ রোপণ করা টমেটো আমার খামারে যোগ করুন ও আবহাওয়া দেখুন।",
  },
  { en: "Compare the available potato prices.", bn: "পাওয়া আলুর বাজারদর তুলনা করুন।" },
  {
    en: "Show my farm crops and open the crop calendar.",
    bn: "আমার খামারের ফসল দেখান ও ফসল পঞ্জিকা খুলুন।",
  },
];

const GREETINGS = {
  en: "Hi! I'm your AI field assistant. Ask me anything about crops, pests, weather or selling — I'll use your location and this season's conditions to answer.",
  bn: "হ্যালো! আমি আপনার এআই সহকারী। ফসল, পোকা, আবহাওয়া বা বিক্রি নিয়ে প্রশ্ন করুন — আপনার এলাকা ও এই মৌসুমের অবস্থা দেখে উত্তর দেব।",
};

function ChatPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang } = useLang();
  const t = (en: string, bn: string) => (lang === "bn" ? bn : en);
  const chatLang = (lang === "bn" ? "bn" : "en") as ChatLang;
  const { profile: farmProfile, updateProfile, saveProfile } = useFarm();
  const district = farmProfile.district;
  const { profile: soilProfile, ready: soilReady } = useSoilProfile(user?.uid ?? null);
  const { soil: openSoilQuestion } = Route.useSearch();
  const soilContext = soilContextForDistrict(soilProfile, district);

  const {
    sessions,
    activeId,
    activeSession,
    messages,
    ready,
    storageError,
    createSession,
    appendMessage,
    renameSession,
    deleteSession,
    clearAll,
    selectSession,
    newChat,
  } = useChatSessions(user?.uid ?? null);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamedReply, setStreamedReply] = useState("");
  const [mode, setMode] = useState<"chat" | "agent">("chat");
  const [agentActivity, setAgentActivity] = useState<AgentActivity>();
  const [pendingNavigation, setPendingNavigation] = useState<{
    sessionId: string;
    page: AgentPage;
    reply: string;
  }>();
  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null);
  const [error, setError] = useState<{ sessionId: string; message: string } | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  const cancelledRequest = useRef(false);
  const soilPrefilled = useRef(false);
  const mounted = useRef(true);
  const farmRef = useRef(farmProfile);
  const activeSessionRef = useRef(activeId);
  farmRef.current = farmProfile;
  activeSessionRef.current = activeId;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!pendingNavigation || sending) return;
    setPendingNavigation(undefined);
    const savedSession = loadChatStore(user?.uid ?? null).sessions.find(
      (session) => session.id === pendingNavigation.sessionId,
    );
    const completedSession = sessions.find((session) => session.id === pendingNavigation.sessionId);
    if (
      mounted.current &&
      !cancelledRequest.current &&
      activeSessionRef.current === pendingNavigation.sessionId &&
      savedSession?.messages.at(-1)?.content === pendingNavigation.reply &&
      JSON.stringify(savedSession.messages) === JSON.stringify(completedSession?.messages)
    ) {
      void navigate({ to: `/dashboard/${pendingNavigation.page}` });
    }
  }, [pendingNavigation, sending, navigate, user?.uid, sessions]);

  useEffect(() => {
    if (!openSoilQuestion || !soilReady || !soilProfile || soilPrefilled.current) return;
    soilPrefilled.current = true;
    const areaDistrict = soilProfile.result.area.district_en;
    if (areaDistrict && !farmProfile.district)
      updateProfile({
        district:
          DISTRICTS.find((item) => canonicalDistrict(item.name) === canonicalDistrict(areaDistrict))
            ?.name ?? areaDistrict,
      });
    setInput(soilAdvisorPrompt(soilProfile, chatLang));
  }, [openSoilQuestion, soilReady, soilProfile, chatLang, updateProfile, farmProfile.district]);

  const pending = pendingSessionId !== null && pendingSessionId === activeId;
  const visibleError = error?.sessionId === activeId ? error.message : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending, activeId, streamedReply]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || sendingRef.current || !ready) return;

    sendingRef.current = true;
    cancelledRequest.current = false;
    setInput("");
    setError(null);

    const userMessage: ChatMessage = { role: "user", content: question };
    const history = [...messages, userMessage];
    const agentRequest = mode === "agent";
    const targetId = activeId && activeSession ? activeId : createSession(userMessage);

    activeSessionRef.current = targetId;

    if (activeId && activeSession) {
      appendMessage(activeId, userMessage);
    }

    setSending(true);
    setPendingSessionId(targetId);
    setStreamedReply("");
    setAgentActivity(undefined);
    let partialReply = "";
    try {
      let reply: string | null;
      let page: AgentPage | undefined;
      if (agentRequest) {
        const result = await runAgent(
          question,
          chatLang,
          {
            farmer: { district: district || null },
            farm: farmProfile,
            soil: soilContext,
          },
          history.slice(-12),
        );
        if (!mounted.current) return;
        const activity: AgentActivity = {
          sessionId: targetId,
          trace: result.trace,
          changes: [],
          pages: [],
        };
        reply = result.reply;
        if (cancelledRequest.current || activeSessionRef.current !== targetId) {
          reply = [
            reply,
            t(
              "Farm changes were not applied because you switched chats. Send the task again to apply them.",
              "চ্যাট বদলানোর কারণে খামারের পরিবর্তন করা হয়নি। পরিবর্তনের জন্য আবার অনুরোধ পাঠান।",
            ),
          ]
            .filter(Boolean)
            .join("\n\n");
        } else if (
          result.actions.some((action) => action.type !== "open_page") &&
          JSON.stringify(farmRef.current) !== JSON.stringify(farmProfile)
        ) {
          activity.error = t(
            "Your farm changed while this task was running. No agent changes were applied. Send the task again using the current farm details.",
            "কাজ চলার সময় খামারের তথ্য বদলেছে। এজেন্ট কোনো পরিবর্তন করেনি। বর্তমান তথ্য দিয়ে আবার অনুরোধ পাঠান।",
          );
          reply = [reply, activity.error].filter(Boolean).join("\n\n");
        } else {
          try {
            const before = farmRef.current;
            const applied = applyAgentActions(before, result.actions);
            if (applied.changes.length) {
              saveProfile(applied.profile);
              farmRef.current = applied.profile;
              activity.before = before;
              activity.after = applied.profile;
              activity.changes = applied.changes;
              const receipt =
                t("Saved in this browser:", "এই ব্রাউজারে সংরক্ষিত:") +
                "\n" +
                applied.changes.map((change) => `- ${change[chatLang]}`).join("\n");
              reply = [reply, receipt].filter(Boolean).join("\n\n");
            }
            if (
              !applied.changes.length &&
              result.actions.some((action) => action.type !== "open_page")
            ) {
              reply = [
                reply,
                t(
                  "Your farm already matches the requested changes.",
                  "আপনার খামারের তথ্য ইতিমধ্যে অনুরোধের সঙ্গে মিলে আছে।",
                ),
              ]
                .filter(Boolean)
                .join("\n\n");
            }
            activity.pages = applied.pages;
            page = result.actions.filter((action) => action.type === "open_page").at(-1)?.page;
          } catch {
            activity.error = t(
              "Farm changes could not be saved. Check browser storage and try again. No changes were applied.",
              "খামারের পরিবর্তন সংরক্ষণ করা যায়নি। ব্রাউজারের স্টোরেজ দেখুন ও আবার চেষ্টা করুন। কোনো পরিবর্তন করা হয়নি।",
            );
            reply = [reply, activity.error].filter(Boolean).join("\n\n");
          }
        }
        setAgentActivity(activity);
      } else {
        const context = await buildContext(district, chatLang, soilContext, farmProfile, history);
        reply = await streamChat(history, chatLang, context, (piece) => {
          partialReply += piece;
          if (mounted.current) setStreamedReply((current) => current + piece);
        });
      }
      if (!mounted.current) return;
      if (reply) {
        appendMessage(targetId, { role: "assistant", content: reply });
        if (page) setPendingNavigation({ sessionId: targetId, page, reply });
      } else throw new ChatError("unavailable");
    } catch (cause) {
      if (mounted.current && partialReply) {
        appendMessage(targetId, { role: "assistant", content: partialReply, incomplete: true });
        setStreamedReply("");
      }
      if (mounted.current)
        setError({
          sessionId: targetId,
          message: agentRequest
            ? t(
                "The agent could not complete this task. No farm changes were applied. Please try again.",
                "এজেন্ট কাজটি শেষ করতে পারেনি। খামারে কোনো পরিবর্তন করা হয়নি। আবার চেষ্টা করুন।",
              )
            : partialReply
              ? chatErrorMessage(new ChatError("interrupted"), chatLang)
              : chatErrorMessage(cause, chatLang),
        });
    } finally {
      sendingRef.current = false;
      if (mounted.current) {
        setSending(false);
        setPendingSessionId(null);
        if (!partialReply) setStreamedReply("");
      }
    }
  }

  function undoAgentChanges() {
    if (!agentActivity?.before || !agentActivity.after || sending || agentActivity.undone) return;
    try {
      const restored = revertAgentChanges(
        farmRef.current,
        agentActivity.before,
        agentActivity.after,
      );
      const changed = JSON.stringify(restored) !== JSON.stringify(farmRef.current);
      if (changed) {
        saveProfile(restored);
        farmRef.current = restored;
      }
      const receipt = changed
        ? t(
            "Reverted the agent changes that had not been edited again. Later farm edits were kept.",
            "এজেন্টের যে পরিবর্তনগুলো পরে বদলানো হয়নি সেগুলো ফিরিয়ে নেওয়া হয়েছে। পরের পরিবর্তন রাখা হয়েছে।",
          )
        : t(
            "Nothing was reverted because those farm details changed again. Your current edits were kept.",
            "তথ্য আবার বদলানো হয়েছে বলে কিছু ফিরিয়ে নেওয়া হয়নি। বর্তমান পরিবর্তন রাখা হয়েছে।",
          );
      setAgentActivity({ ...agentActivity, undone: true, error: undefined, undoReceipt: receipt });
      appendMessage(agentActivity.sessionId, { role: "assistant", content: receipt });
    } catch {
      setAgentActivity({
        ...agentActivity,
        error: t(
          "These changes could not be undone. Your current farm profile was kept.",
          "পরিবর্তন ফিরিয়ে নেওয়া যায়নি। খামারের বর্তমান তথ্য রাখা হয়েছে।",
        ),
      });
    }
  }

  function handleNewChat() {
    if (sendingRef.current) cancelledRequest.current = true;
    activeSessionRef.current = null;
    newChat();
    setInput("");
    setError(null);
    setMobileHistoryOpen(false);
  }

  function handleSelectChat(id: string) {
    if (sendingRef.current && id !== activeSessionRef.current) cancelledRequest.current = true;
    activeSessionRef.current = id;
    selectSession(id);
    setInput("");
    setError(null);
    setMobileHistoryOpen(false);
  }

  function handleDeleteChat(id: string) {
    if (activeSessionRef.current === id) {
      if (sendingRef.current) cancelledRequest.current = true;
      activeSessionRef.current = null;
    }
    deleteSession(id);
  }

  function handleClearAll() {
    if (sendingRef.current) cancelledRequest.current = true;
    activeSessionRef.current = null;
    clearAll();
    setInput("");
    setError(null);
    setMobileHistoryOpen(false);
  }

  const suggested =
    ready && messages.length === 0 && !input.trim()
      ? mode === "agent"
        ? AGENT_PROMPTS
        : QUICK_PROMPTS
      : [];

  return (
    <div className="flex h-full min-h-0 gap-4">
      <aside className="hidden w-64 shrink-0 flex-col overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border lg:flex xl:w-72">
        <ChatHistoryPanel
          sessions={sessions}
          activeId={activeId}
          pendingId={pendingSessionId}
          ready={ready}
          storageError={storageError}
          onNew={handleNewChat}
          onSelect={handleSelectChat}
          onRename={renameSession}
          onDelete={handleDeleteChat}
          onClearAll={handleClearAll}
        />
      </aside>

      <Sheet open={mobileHistoryOpen} onOpenChange={setMobileHistoryOpen}>
        <SheetContent side="left" className="w-[86vw] p-0 pt-12 sm:max-w-sm">
          <SheetHeader className="sr-only">
            <SheetTitle>{t("Chat history", "চ্যাট ইতিহাস")}</SheetTitle>
            <SheetDescription>
              {t("Saved conversations in this browser.", "এই ব্রাউজারে সংরক্ষিত কথোপকথন।")}
            </SheetDescription>
          </SheetHeader>
          <ChatHistoryPanel
            sessions={sessions}
            activeId={activeId}
            pendingId={pendingSessionId}
            ready={ready}
            storageError={storageError}
            onNew={handleNewChat}
            onSelect={handleSelectChat}
            onRename={renameSession}
            onDelete={handleDeleteChat}
            onClearAll={handleClearAll}
            onClose={() => setMobileHistoryOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-1 rounded-full bg-gradient-primary shrink-0" />
            <div>
              <h1 className="text-2xl font-bold font-display">{t("AI Advisor", "এআই পরামর্শ")}</h1>
              <p className="text-muted-foreground mt-1">
                {t(
                  "Get practical advice from your AI field assistant",
                  "আপনার এআই সহকারীর কাছ থেকে ব্যবহারিক পরামর্শ নিন",
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
              aria-label={t("Open chat history", "চ্যাট ইতিহাস খুলুন")}
            >
              <History className="h-4 w-4" />
              <span className="hidden sm:inline">{t("History", "ইতিহাস")}</span>
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
              aria-label={t("New chat", "নতুন চ্যাট")}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("New chat", "নতুন চ্যাট")}</span>
            </button>
            <div className="relative">
              <MapPin className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <select
                value={district}
                onChange={(e) => updateProfile({ district: e.target.value })}
                className="appearance-none rounded-lg border border-border bg-card pl-9 pr-8 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
                aria-label={t("District", "জেলা")}
              >
                {!DISTRICTS.some((item) => item.name === district) && (
                  <option value={district}>
                    {soilProfile?.result.area.district_en === district
                      ? t(district, soilProfile.result.area.district_bn ?? district)
                      : district || t("District unknown", "জেলা অজানা")}
                  </option>
                )}
                {DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {t(d.name, d.nameBn)}
                  </option>
                ))}
              </select>
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                ▾
              </span>
            </div>
          </div>
        </div>

        {soilContext && soilProfile && (
          <div className="mt-3 rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-sm text-foreground">
            <p className="flex items-center gap-2 font-medium">
              <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
              {t("Local soil context included", "এলাকার মাটির তথ্য যুক্ত আছে")}:{" "}
              {t(soilProfile.result.area.name_en, soilProfile.result.area.name_bn)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("Estimated for your area", "আপনার এলাকার আনুমানিক তথ্য")}
              {soilProfile.result.is_sample && t(" · Unverified sample", " · যাচাই না করা নমুনা")}
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-1 min-h-0 flex-col overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border">
          {!ready ? (
            <div className="flex flex-1 items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              {t("Loading your chats…", "আপনার চ্যাট লোড হচ্ছে…")}
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {messages.length === 0 && (
                  <div className="max-w-xl mx-auto text-center py-8">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-primary/10 ring-1 ring-inset ring-primary/20">
                      <MessageCircle className="h-6 w-6 text-primary" />
                    </div>
                    <p className="mt-4 text-muted-foreground">
                      {mode === "agent"
                        ? t(
                            "Tell me a task. I can check weather and prices, read your farm, or add and update crops.",
                            "একটি কাজ বলুন। আবহাওয়া ও বাজারদর দেখা, খামারের তথ্য পড়া বা ফসল যোগ ও পরিবর্তন করতে পারি।",
                          )
                        : t(GREETINGS.en, GREETINGS.bn)}
                    </p>
                  </div>
                )}

                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex gap-3 animate-fade-up",
                      m.role === "user" ? "justify-end" : "justify-start",
                    )}
                  >
                    {m.role === "assistant" && (
                      <div className="h-8 w-8 shrink-0 rounded-xl bg-gradient-primary shadow-glow flex items-center justify-center mt-1">
                        <Bot className="h-4 w-4 text-primary-foreground" />
                      </div>
                    )}
                    <div
                      className={cn(
                        "max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                        m.role === "user"
                          ? "bg-primary text-primary-foreground rounded-br-md whitespace-pre-wrap"
                          : "bg-muted text-foreground rounded-bl-md [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_p]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-0.5 [&_strong]:font-semibold [&_strong]:font-display [&_a]:underline [&_code]:rounded [&_code]:bg-black/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs dark:[&_code]:bg-white/10",
                      )}
                    >
                      {m.role === "assistant" ? (
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      ) : (
                        m.content
                      )}
                    </div>
                  </div>
                ))}

                {(pending || (visibleError && streamedReply)) && (
                  <div className="flex gap-3 justify-start">
                    <div className="h-8 w-8 shrink-0 rounded-xl bg-gradient-primary shadow-glow flex items-center justify-center mt-1">
                      <Bot className="h-4 w-4 text-primary-foreground" />
                    </div>
                    <div className="rounded-2xl rounded-bl-md bg-muted text-foreground px-4 py-2.5 text-sm leading-relaxed max-w-[85%] sm:max-w-[75%]">
                      {streamedReply ? (
                        <ReactMarkdown>{streamedReply}</ReactMarkdown>
                      ) : (
                        <span className="flex items-center gap-1.5 py-1">
                          {[0, 1, 2].map((d) => (
                            <span
                              key={d}
                              className="h-2 w-2 rounded-full bg-muted-foreground animate-pulse"
                              style={{ animationDelay: `${d * 150}ms` }}
                            />
                          ))}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {visibleError && (
                  <div role="alert" className="text-sm text-red-500 dark:text-red-400 text-center">
                    {visibleError}
                  </div>
                )}
                <AgentActivityPanel
                  activity={agentActivity?.sessionId === activeId ? agentActivity : undefined}
                  pending={pending && mode === "agent"}
                  lang={chatLang}
                  onUndo={undoAgentChanges}
                  disabled={sending}
                />
                <div ref={endRef} />
              </div>

              {suggested.length > 0 && (
                <div className="flex flex-wrap gap-2 px-4 sm:px-6 pt-3">
                  {suggested.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => send(t(q.en, q.bn))}
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-primary/5 transition-colors"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {t(q.en, q.bn)}
                    </button>
                  ))}
                </div>
              )}

              <div className="p-4 sm:p-6 border-t border-border mt-3">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <AgentModeSwitch
                    mode={mode}
                    onChange={setMode}
                    disabled={sending}
                    available={agentAvailable}
                    lang={chatLang}
                  />
                  <p className="max-w-md text-xs text-muted-foreground">
                    {mode === "agent"
                      ? t(
                          "Ask me to check data or update your farm. Changes can be undone.",
                          "তথ্য দেখতে বা খামার বদলাতে বলুন। পরিবর্তন ফিরিয়ে নিতে পারবেন।",
                        )
                      : t(
                          "Ask questions and get farming advice.",
                          "প্রশ্ন করুন ও কৃষি পরামর্শ নিন।",
                        )}
                  </p>
                </div>
                {!agentAvailable && (
                  <p className="mb-3 text-xs text-muted-foreground">
                    {t(
                      "Agent mode is temporarily unavailable. You can still use Chat.",
                      "এজেন্ট মোড এখন অনুপলব্ধ। চ্যাট ব্যবহার করতে পারেন।",
                    )}
                  </p>
                )}
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send(input);
                  }}
                >
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    aria-label={t("Message", "বার্তা")}
                    maxLength={4000}
                    placeholder={
                      mode === "agent"
                        ? t("Tell me what to do for your farm…", "আপনার খামারের জন্য কী করব বলুন…")
                        : t(
                            "Ask about crops, pests, weather…",
                            "ফসল, পোকা, আবহাওয়া নিয়ে প্রশ্ন করুন…",
                          )
                    }
                    className="flex-1 rounded-xl bg-muted px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    disabled={sending}
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-glow disabled:opacity-40 disabled:cursor-not-allowed transition-transform hover:scale-105 active:scale-95"
                    aria-label={t("Send message", "বার্তা পাঠান")}
                  >
                    {pending ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Send className="h-5 w-5" />
                    )}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
