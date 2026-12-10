// Space adapter — talks to the Gradio demo Space instead of the FastAPI backend.
// Active only when VITE_BACKEND=space. Signatures mirror model-api.ts so pages
// stay unchanged. Space: https://huggingface.co/spaces/hodoly163/krishibondhu-demo
import { Client } from "@gradio/client";
import { formatChatContext, selectRelevantContext } from "@/lib/chat-context";
import { ChatError } from "@/lib/chat-errors";
import { filterChatHistory } from "@/lib/model-api";
import type {
  Advice,
  ChatLang,
  ChatMessage,
  DiseaseBrief,
  MarketPricesResponse,
  PredictionResult,
  PriceHistoryResponse,
} from "@/lib/model-api";

const SPACE_URL =
  (import.meta.env.VITE_SPACE_URL as string) || "https://hodoly163-krishibondhu-demo.hf.space";

let client: Client | null = null;
async function getClient(): Promise<Client> {
  if (!client)
    client = await withRetry(() => Client.connect(SPACE_URL, { events: ["data", "status"] }));
  return client;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function shortCause(e: unknown): string {
  const s = String(e instanceof Error ? e.message : e);
  return s.length > 120 ? s.slice(0, 120) + "…" : s;
}

function describeFailure(e: unknown): Error {
  const raw = shortCause(e);
  if (/quota|exceeded/i.test(raw))
    return new Error(
      `Free demo GPU is busy right now. Please try again in a little while. (${raw})`,
    );
  return new Error(`Demo Space may be waking up (cold start). Try once more. (${raw})`);
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch {
    // Free-tier Spaces restart/sleep — one bounded retry covers boot blips.
    await sleep(4000);
    try {
      return await fn();
    } catch (e) {
      throw describeFailure(e);
    }
  }
}

// Stash Space advice per language (Space returns one predict => {en, bn} advice).
let lastSpaceAdvice: { en?: string; bn?: string } = {};

function parseDetections(summary: string): PredictionResult["detections"] {
  const out: PredictionResult["detections"] = [];
  for (const line of summary.split("\n")) {
    const m = line.match(/^\s*(.+?)\s*:\s*([\d.]+)\s*$/);
    if (!m) continue;
    const conf = Number(m[2]);
    if (!m[1] || Number.isNaN(conf)) continue;
    out.push({ class: m[1].trim(), conf, box: [] });
  }
  out.sort((a, b) => b.conf - a.conf);
  return out;
}

export async function predictDisease(file: File): Promise<PredictionResult> {
  const c = await getClient();
  const res = (await withRetry(() => c.predict("/predict", { image: file }))) as {
    data: [string, string, string];
  };
  const [summary, adviceEn, adviceBn] = res.data;
  lastSpaceAdvice = { en: adviceEn || undefined, bn: adviceBn || undefined };
  const detections = parseDetections(summary ?? "");
  if (!detections.length) return { detections: [], top: null };
  return { detections, top: detections[0] };
}

export async function getAdvice(
  _result: PredictionResult,
  _disease: DiseaseBrief | null,
  _lang?: ChatLang,
): Promise<Advice | null> {
  if (!_result.detections.length) return null;
  return { en: lastSpaceAdvice.en ?? "", bn: lastSpaceAdvice.bn ?? "" };
}

function composeMessage(
  messages: ChatMessage[],
  current: string,
  context: Record<string, unknown> | undefined,
  lang: ChatLang,
): string {
  // Space /chat takes a single message — fold recent history + live facts into it.
  // (The chat UI keeps showing the raw user text; this only shapes the API payload.)
  messages = filterChatHistory(messages);
  const lines: string[] = [];
  for (const m of messages.slice(0, -1).slice(-6))
    lines.push(`${m.role === "user" ? "Farmer" : "Assistant"}: ${m.content.slice(0, 400)}`);
  const ctx = formatChatContext(selectRelevantContext(context ?? {}, messages), lang);
  if (ctx) lines.push(ctx);
  lines.push(`Question: ${current}`);
  return lines.join("\n");
}

export async function sendChat(
  messages: ChatMessage[],
  lang: ChatLang,
  context?: Record<string, unknown>,
): Promise<string | null> {
  messages = filterChatHistory(messages);
  return streamChat(messages, lang, context ?? {}, () => {});
}

export async function streamChat(
  messages: ChatMessage[],
  lang: ChatLang,
  context: Record<string, unknown>,
  onDelta: (piece: string) => void,
): Promise<string | null> {
  messages = filterChatHistory(messages);
  const last = [...messages].reverse().find((m) => m.role === "user");
  if (!last) return null;
  let c: Client;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    c = await Promise.race([
      getClient(),
      new Promise<never>((_, reject) => {
        connectTimer = setTimeout(() => reject(new ChatError("timeout")), 90_000);
      }),
    ]);
  } catch (error) {
    throw error instanceof ChatError ? error : new ChatError("unavailable");
  } finally {
    clearTimeout(connectTimer);
  }
  const data = {
    message: composeMessage(messages, last.content, context, lang),
    lang,
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    let full = "";
    let job: ReturnType<Client["submit"]> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      job = c.submit("/chat", data);
      const result = (async () => {
        let completed = false;
        for await (const event of job!) {
          if (event.type === "status") {
            if (event.stage === "error")
              throw new ChatError(
                /quota|exceeded|429/i.test(String(event.message)) ? "rate_limit" : "unavailable",
              );
            if (event.stage === "complete") {
              completed = true;
              break;
            }
          }
          if (event.type !== "data") continue;
          const output = event.data?.[0];
          if (typeof output !== "string") throw new ChatError("invalid_response");
          // Gradio yields cumulative snapshots, including on non-streaming deployments.
          if (
            /^(?:AI (?:service|advisor) is temporarily unavailable|No reply generated\.)/i.test(
              output.trim(),
            )
          )
            throw new ChatError("unavailable");
          if (!output.startsWith(full)) throw new ChatError("interrupted");
          const delta = output.slice(full.length);
          full = output;
          if (delta) onDelta(delta);
        }
        if (!completed) throw new ChatError("interrupted");
        if (!full.trim()) throw new ChatError("unavailable");
        return full;
      })();
      const expired = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void job!.cancel().catch(() => {});
          void job!.return();
          reject(new ChatError("timeout"));
        }, 90_000);
      });
      return await Promise.race([result, expired]);
    } catch (e) {
      if (attempt === 0 && !full) {
        await sleep(4000);
        continue;
      }
      throw e instanceof ChatError ? e : new ChatError("connection");
    } finally {
      clearTimeout(timer);
      if (job) void job.return();
    }
  }
  return null;
}

function parseMarketTable(md: string): MarketPricesResponse["rows"] {
  const rows: MarketPricesResponse["rows"] = [];
  for (const line of md.split("\n")) {
    const m = line.match(/^\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/);
    if (!m || /^crop/i.test(m[1].trim())) continue;
    if (/^[\s:-]+$/.test(m[1]) || /^[\s:-]+$/.test(m[2])) continue; // separator row
    const price = Number(String(m[2]).replace(/[^\d.]/g, ""));
    rows.push({
      crop: m[1].trim(),
      cropBn: m[1].trim(),
      price: Number.isNaN(price) ? 0 : price,
      date: new Date().toISOString().slice(0, 10),
      unit: "kg",
      source: "dam-space",
    });
  }
  return rows;
}

export async function fetchMarketPrices(): Promise<MarketPricesResponse> {
  const c = await getClient();
  const res = (await withRetry(() => c.predict("/market", { top_n: 10 }))) as {
    data: [string];
  };
  const rows = parseMarketTable(res.data?.[0] ?? "");
  if (!rows.length) throw new Error("Space market returned no rows");
  return { updated_at: new Date().toISOString().slice(0, 10), sources: ["dam-space"], rows };
}

export async function fetchPriceHistory(crop: string, _days = 60): Promise<PriceHistoryResponse> {
  // Space has no history endpoint — marketplace falls back to static data.
  return { crop, points: [] };
}
