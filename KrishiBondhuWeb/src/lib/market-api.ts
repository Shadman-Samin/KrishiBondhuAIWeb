import PRICE_DATA from "@/data/market-prices.json";
import { fetchMarketPrices, useSpaceBackend } from "@/lib/model-api";
import {
  latestMarketRows,
  normalizeMarketResponse,
  type MarketObservation,
  type NormalizedMarket,
} from "@/lib/market-intelligence";

const API_URL = (
  (import.meta.env.VITE_MARKET_API_URL as string) ||
  (import.meta.env.VITE_SOIL_API_URL as string) ||
  (import.meta.env.VITE_MODEL_API_URL as string) ||
  ""
).replace(/\/$/, "");
export const hasMarketApi = !useSpaceBackend || Boolean(API_URL);

export async function fetchMarketEvidence(): Promise<NormalizedMarket> {
  if (hasMarketApi) {
    try {
      const response = await fetch(`${API_URL}/api/v1/market/prices/latest`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`Market API ${response.status}`);
      const payload = await response.json();
      const normalized = normalizeMarketResponse(payload);
      if (normalized.rows.length) return { ...normalized, rows: latestMarketRows(normalized.rows) };
    } catch {
      // Older deployments may only provide the original market endpoint.
    }
  }
  try {
    const payload = await fetchMarketPrices();
    const normalized = normalizeMarketResponse(payload);
    if (normalized.rows.length) return { ...normalized, rows: latestMarketRows(normalized.rows) };
  } catch {
    // Preserve the shipped observation's own market, unit and date when offline.
  }
  const normalized = normalizeMarketResponse({
    rows: PRICE_DATA.map((row) => ({ ...row, source: "dataset" })),
    sources: ["dataset"],
    updated_at: "",
    meta: {
      source: "dataset",
      is_fallback: true,
      message:
        "Dated reference dataset; source methodology and price type are unverified. Not a current official quotation.",
    },
  });
  return { ...normalized, rows: latestMarketRows(normalized.rows) };
}

export type MarketHistoryPoint = { date: string; price: number };

export async function fetchMarketHistory(
  row: MarketObservation,
  days: number,
): Promise<{
  points: MarketHistoryPoint[];
  meta: Record<string, unknown> | null;
}> {
  if (!hasMarketApi) return { points: [], meta: null };
  const query = new URLSearchParams({ commodity: row.crop, days: String(days) });
  for (const [key, value] of Object.entries({
    market: row.market,
    district: row.district,
    upazila: row.upazila,
    grade: row.grade,
    price_type: row.priceType,
    unit: row.unit,
    source: row.source,
    currency: row.currency,
    granularity: row.granularity,
    is_estimated: String(Boolean(row.isEstimated)),
  })) {
    if (value) query.set(key, value);
  }
  const response = await fetch(`${API_URL}/api/v1/market/prices/history?${query}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`History API ${response.status}`);
  const payload = await response.json();
  const rawPoints = payload.data ?? payload.points;
  const points = Array.isArray(rawPoints)
    ? rawPoints
        .filter(
          (point): point is MarketHistoryPoint =>
            point &&
            typeof point.date === "string" &&
            typeof point.price === "number" &&
            Number.isFinite(point.price) &&
            point.price >= 0,
        )
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  return { points, meta: payload.meta ?? null };
}
