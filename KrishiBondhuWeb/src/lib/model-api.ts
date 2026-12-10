const API_URL = (import.meta.env.VITE_MODEL_API_URL as string) || "";

// Backend switch: "fastapi" (default, local/ngrok REST) or "space" (Gradio demo
// Space via space-client.ts). Set VITE_BACKEND=space + VITE_SPACE_URL on Vercel.
const BACKEND = ((import.meta.env.VITE_BACKEND as string) || "fastapi").toLowerCase();
export const useSpaceBackend = BACKEND === "space";
export const backendLabel = useSpaceBackend ? "demo Space" : "port 8000 backend";

import { getStoredApiKey } from "@/lib/api-key";
import { z } from "zod";
import { parseAgentActions, type AgentAction } from "@/lib/agent-actions";
import { ChatError } from "@/lib/chat-errors";
import { chatDistrict, chatEvidenceNeeds, selectRelevantContext } from "@/lib/chat-context";

const AGENT_API_URL = (
  (import.meta.env.VITE_AGENT_API_URL as string) ||
  (import.meta.env.VITE_SOIL_API_URL as string) ||
  API_URL
)
  .trim()
  .replace(/\/+$/, "");
export const agentAvailable = !useSpaceBackend || Boolean(AGENT_API_URL);

function apiHeaders(): Record<string, string> {
  const key = getStoredApiKey();
  return key ? { "X-API-Key": key } : {};
}

export type Detection = {
  class: string;
  conf: number;
  box: number[];
};

export type PredictionResult = {
  detections: Detection[];
  top: Detection | null;
};

export type Advice = { en: string; bn: string };

export type DiseaseBrief = {
  name: string;
  nameBn: string;
  severity: string;
  organicTreatment: string;
  organicTreatmentBn: string;
  chemicalTreatment: string;
  chemicalTreatmentBn: string;
  prevention: string;
  preventionBn: string;
};

export async function predictDisease(file: File): Promise<PredictionResult> {
  if (useSpaceBackend) {
    const space = await import("@/lib/space-client");
    return space.predictDisease(file);
  }
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/predict`, {
    method: "POST",
    headers: apiHeaders(),
    body: form,
  });
  if (!res.ok) throw new Error(`Model API error ${res.status}`);
  return res.json();
}

export async function getAdvice(
  result: PredictionResult,
  disease: DiseaseBrief | null,
  lang?: ChatLang,
): Promise<Advice | null> {
  if (!result.detections.length) return null;
  if (useSpaceBackend) {
    const space = await import("@/lib/space-client");
    return space.getAdvice(result, disease, lang);
  }
  try {
    const res = await fetch(`${API_URL}/advise`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ detections: result.detections.slice(0, 3), top: result.top, disease }),
    });
    if (!res.ok) return null;
    return (await res.json()).advice ?? null;
  } catch {
    return null;
  }
}

export type ChatMessage = { role: "user" | "assistant"; content: string; incomplete?: true };

export function filterChatHistory(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((message) => !message.incomplete);
}

export type MarketPrice = {
  crop: string;
  cropBn: string;
  price: number;
  min?: number;
  max?: number;
  change_pct?: number;
  date: string;
  unit: string;
  source?: string;
};

export type MarketPricesResponse = {
  updated_at: string;
  sources: string[];
  rows: MarketPrice[];
};

export type PriceHistoryResponse = {
  crop: string;
  points: { date: string; price: number }[];
};

export type AgentTraceStep = {
  node: "intent" | "retrieve" | "advise" | "verify" | string;
  output: unknown;
  latency_ms?: number;
  status?: "completed" | "unavailable" | "prepared";
  source?: string;
  source_url?: string | null;
  reported_date?: string | null;
  facts?: Record<string, unknown>[];
};

export type AgentVerification = {
  status: string;
  method: string;
  limitation?: string;
};

const agentResponseSchema = z.object({
  reply: z.string().max(20_000).nullable(),
  trace: z
    .array(
      z
        .object({
          node: z.string().max(80),
          output: z.union([
            z.string().max(5_000),
            z.array(z.unknown()).max(100),
            z.record(z.unknown()),
            z.number().finite(),
            z.boolean(),
            z.null(),
          ]),
          latency_ms: z.number().finite().nonnegative().optional(),
          status: z.enum(["completed", "unavailable", "prepared"]).optional(),
          source: z.string().max(2_000).optional(),
          source_url: z.string().max(2_000).nullable().optional(),
          reported_date: z.string().max(80).nullable().optional(),
          facts: z.array(z.record(z.unknown())).max(100).optional(),
        })
        .passthrough(),
    )
    .max(24),
  actions: z.unknown(),
  response_mode: z.string().max(80).optional(),
});

export async function runAgent(
  message: string,
  lang: ChatLang,
  context: Record<string, unknown>,
  history: ChatMessage[] = [],
): Promise<{
  reply: string | null;
  trace: AgentTraceStep[];
  actions: AgentAction[];
  verification?: AgentVerification;
  responseMode?: string;
}> {
  if (!agentAvailable) throw new Error("Agent mode is not connected. Please use Chat mode.");
  const res = await fetch(`${AGENT_API_URL}/agent/task`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...apiHeaders() },
    body: JSON.stringify({
      message,
      lang,
      context,
      history: filterChatHistory(history).slice(-12),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Advisor API error ${res.status}`);
  const parsed = agentResponseSchema.safeParse(await res.json());
  if (!parsed.success)
    throw new Error("The agent returned an incomplete response. No changes were made.");
  const data = parsed.data;
  return {
    reply: data.reply,
    trace: data.trace,
    actions: parseAgentActions(data.actions),
    responseMode: data.response_mode,
  };
}

export async function fetchMarketPrices(): Promise<MarketPricesResponse> {
  if (useSpaceBackend) {
    const space = await import("@/lib/space-client");
    return space.fetchMarketPrices();
  }
  const res = await fetch(`${API_URL}/market-prices`, {
    headers: apiHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Market API error ${res.status}`);
  return res.json();
}

export async function fetchPriceHistory(crop: string, days = 60): Promise<PriceHistoryResponse> {
  if (useSpaceBackend) {
    const space = await import("@/lib/space-client");
    return space.fetchPriceHistory(crop, days);
  }
  const res = await fetch(
    `${API_URL}/market-prices/history?crop=${encodeURIComponent(crop)}&days=${days}`,
    { headers: apiHeaders() },
  );
  if (!res.ok) throw new Error(`History API error ${res.status}`);
  return res.json();
}

import { fetchWeatherByDistrict } from "@/lib/weather-api";

export type ChatLang = "en" | "bn";

export async function buildContext(
  district: string,
  lang: ChatLang,
  soil?: Record<string, unknown> | null,
  farm?: import("@/lib/farm-context").FarmProfile,
  messages?: ChatMessage[],
): Promise<Record<string, unknown>> {
  // Optional context must not hold the conversation open when a source stalls.
  async function withinBudget<T>(request: Promise<T>): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        request,
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 4000);
        }),
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  const needs = messages ? chatEvidenceNeeds(messages) : { weather: true, market: true };
  const weatherDistrict = chatDistrict(messages ?? [], district);
  const [weather, market] = await Promise.all([
    needs.weather ? withinBudget(fetchWeatherByDistrict(weatherDistrict)) : null,
    needs.market
      ? withinBudget(import("@/lib/market-api").then((api) => api.fetchMarketEvidence()))
      : null,
  ]);
  const latestQuestion =
    messages?.filter((message) => message.role === "user" && !message.incomplete).at(-1)?.content ??
    "";
  const requestedRows = market?.rows.filter((row) =>
    [row.crop, row.cropBn].some(
      (name) => name && latestQuestion.toLocaleLowerCase().includes(name.toLocaleLowerCase()),
    ),
  );
  const prices = market?.rows
    .filter((row) =>
      requestedRows?.length
        ? requestedRows.includes(row)
        : !farm?.crops.length ||
          !messages?.length ||
          !/\b(?:my|our|here|আমার|আমাদের|এখানে)\b/iu.test(latestQuestion) ||
          farm.crops.some(
            (crop) => crop.name.trim().toLowerCase() === row.crop.trim().toLowerCase(),
          ),
    )
    .slice(0, 5);

  return {
    farmer: { district: weatherDistrict || null, language: lang === "bn" ? "Bengali" : "English" },
    farm: farm ?? null,
    soil: soil ?? null,
    weather: weather
      ? {
          district: weatherDistrict,
          temp: weather.temp,
          humidity: weather.humidity,
          condition: weather.condition,
          source: "OpenWeather current observation",
          observed_at: weather.observedAt ? new Date(weather.observedAt).toISOString() : null,
          fetched_at: weather.fetchedAt ? new Date(weather.fetchedAt).toISOString() : null,
        }
      : null,
    market_meta: market?.meta ?? null,
    market: prices?.length
      ? prices.map((p) => ({
          crop: p.crop,
          price: p.price,
          unit: p.unit || null,
          date: p.date || null,
          reported_date: p.reportedDate ?? null,
          source: p.source,
          market: p.market ?? null,
          price_type: p.priceType ?? null,
          is_demo: p.isDemo ?? false,
          currency: p.currency ?? null,
        }))
      : null,
  };
}

export async function sendChat(
  messages: ChatMessage[],
  lang: ChatLang,
  context: Record<string, unknown>,
): Promise<string | null> {
  messages = filterChatHistory(messages);
  if (useSpaceBackend) {
    const space = await import("@/lib/space-client");
    return space.sendChat(messages, lang, context);
  }
  const res = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...apiHeaders() },
    body: JSON.stringify({ messages, lang, context: selectRelevantContext(context, messages) }),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new ChatError(res.status === 429 ? "rate_limit" : "unavailable");
  const data = await res.json();
  if (typeof data.reply !== "string" || !data.reply.trim()) throw new ChatError("unavailable");
  return data.reply;
}

export async function streamChat(
  messages: ChatMessage[],
  lang: ChatLang,
  context: Record<string, unknown>,
  onDelta: (piece: string) => void,
): Promise<string | null> {
  messages = filterChatHistory(messages);
  if (useSpaceBackend) {
    const space = await import("@/lib/space-client");
    return space.streamChat(messages, lang, context, onDelta);
  }
  const res = await fetch(`${API_URL}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream", ...apiHeaders() },
    body: JSON.stringify({ messages, lang, context: selectRelevantContext(context, messages) }),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new ChatError(res.status === 429 ? "rate_limit" : "unavailable");
  if (!res.body || !res.headers.get("content-type")?.includes("text/event-stream"))
    throw new ChatError("invalid_response");

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let full = "";
  let buffer = "";
  let finished = false;

  const flush = (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      if (payload === "[DONE]") {
        finished = true;
        return;
      }
      let event;
      try {
        event = JSON.parse(payload);
      } catch {
        throw new ChatError("invalid_response");
      }
      if (!event || typeof event !== "object") throw new ChatError("invalid_response");
      if (event.error) throw new ChatError("unavailable");
      const choice = event.choices?.[0];
      const delta = choice?.delta?.content;
      if (delta != null && typeof delta !== "string") throw new ChatError("invalid_response");
      if (delta) {
        full += delta;
        onDelta(delta);
      }
      if (choice?.finish_reason) {
        if (choice.finish_reason !== "stop") throw new ChatError("interrupted");
        finished = true;
        return;
      }
    }
  };

  try {
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) {
        flush(decoder.decode() + "\n");
        break;
      }
      flush(decoder.decode(value, { stream: true }));
    }
    if (!finished) throw new ChatError("interrupted");
    if (!full.trim()) throw new ChatError("unavailable");
    return full;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
