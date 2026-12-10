import type { MarketPrice, MarketPricesResponse, PriceHistoryResponse } from "@/lib/model-api";

export type MarketFreshness =
  | "loading"
  | "fresh"
  | "delayed"
  | "stale"
  | "snapshot"
  | "demo"
  | "unknown"
  | "unavailable";

export type MarketMeta = {
  source: string;
  sourceUrl?: string;
  reportedDate: string;
  observedDate: string;
  fetchedAt?: string;
  freshness: MarketFreshness;
  isFallback: boolean;
  isDemo: boolean;
  note?: string;
};

export type MarketObservation = MarketPrice & {
  reportedDate?: string;
  observedDate?: string;
  market?: string;
  marketBn?: string;
  district?: string;
  upazila?: string;
  grade?: string;
  priceType?: "grower" | "wholesale" | "retail" | string;
  currency?: string;
  granularity?: string;
  isEstimated?: boolean;
  isDemo?: boolean;
  sourceUrl?: string;
};

export type NormalizedMarket = {
  rows: MarketObservation[];
  meta: MarketMeta;
};

export function isCompatibleHistory(
  observation: MarketObservation,
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  if (!metadata) return false;
  const source = String(metadata.source ?? "")
    .trim()
    .toLowerCase();
  const unit = String(metadata.unit ?? "")
    .trim()
    .toLowerCase();
  if (
    !source ||
    source !==
      String(observation.source ?? "")
        .trim()
        .toLowerCase()
  )
    return false;
  if (
    unit !==
    String(observation.unit ?? "")
      .trim()
      .toLowerCase()
  )
    return false;
  const market = String(metadata.market ?? metadata.market_name ?? "");
  const district = String(metadata.district ?? "");
  const upazila = String(metadata.upazila ?? "");
  const grade = String(metadata.grade ?? metadata.variety_or_grade ?? "");
  const priceType = String(metadata.price_type ?? metadata.priceType ?? "");
  return (
    String(metadata.crop ?? metadata.commodity ?? observation.crop) === observation.crop &&
    market === String(observation.market ?? "") &&
    district === String(observation.district ?? "") &&
    upazila === String(observation.upazila ?? "") &&
    grade === String(observation.grade ?? "") &&
    priceType === String(observation.priceType ?? "") &&
    String(metadata.currency ?? "").toUpperCase() ===
      String(observation.currency ?? "").toUpperCase() &&
    String(metadata.granularity ?? "") === String(observation.granularity ?? "") &&
    Boolean(metadata.is_estimated ?? metadata.isEstimated) === Boolean(observation.isEstimated) &&
    Boolean(metadata.is_demo ?? metadata.isDemo) === Boolean(observation.isDemo)
  );
}

// A price belongs to one source/grade/unit/location series; never collapse markets into a crop average.
export function marketSeriesKey(row: MarketObservation): string {
  return JSON.stringify([
    row.crop,
    row.source,
    row.unit?.toLowerCase(),
    row.currency?.toUpperCase(),
    row.market,
    row.district,
    row.upazila,
    row.grade,
    row.priceType,
    row.granularity,
    Boolean(row.isEstimated),
    Boolean(row.isDemo),
  ]);
}

export function latestMarketRows(rows: MarketObservation[]): MarketObservation[] {
  const latest = new Map<string, MarketObservation>();
  for (const row of rows) {
    const key = marketSeriesKey(row);
    const previous = latest.get(key);
    const date = row.reportedDate || row.observedDate || row.date;
    if (!previous || date > (previous.reportedDate || previous.observedDate || previous.date))
      latest.set(key, row);
  }
  return [...latest.values()];
}

function optionalNumber(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function dateAgeDays(value: string, now = new Date()): number | null {
  if (!value) return null;
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.slice(0, 10))
    return null;
  const age = (now.getTime() - parsed.getTime()) / 86_400_000;
  return age < 0 ? null : age;
}

export function freshnessFor({
  reportDate,
  isFallback = false,
  isDemo = false,
  now,
}: {
  reportDate?: string;
  isFallback?: boolean;
  isDemo?: boolean;
  now?: Date;
}): MarketFreshness {
  if (isDemo) return "demo";
  if (isFallback) return "snapshot";
  const age = dateAgeDays(reportDate ?? "", now);
  if (age === null) return "unknown";
  if (age <= 1.5) return "fresh";
  if (age <= 3) return "delayed";
  return "stale";
}

export function normalizeMarketResponse(
  data: (MarketPricesResponse | Record<string, unknown>) & { meta?: unknown },
): NormalizedMarket {
  const rawMeta = (data.meta ?? {}) as Record<string, unknown>;
  const record = data as Record<string, unknown>;
  const rawRows = (
    Array.isArray(record.data) ? record.data : Array.isArray(record.rows) ? record.rows : []
  ) as Record<string, unknown>[];
  const sources = Array.isArray(record.sources) ? record.sources : [];
  const source = String(rawMeta.source ?? sources[0] ?? rawRows[0]?.source ?? "unknown");
  const provenanceLimited = source === "dam-space";
  const rows = rawRows
    .map((raw) => {
      const crop = String(raw.crop ?? raw.commodity_name_en ?? raw.commodity ?? "");
      const price = optionalNumber(raw.price ?? raw.price_mid ?? raw.midpoint);
      return {
        ...raw,
        crop,
        cropBn: String(raw.cropBn ?? raw.commodity_name_bn ?? crop),
        price: price ?? Number.NaN,
        min: optionalNumber(raw.min ?? raw.price_min),
        max: optionalNumber(raw.max ?? raw.price_max),
        reportedDate: raw.reportedDate
          ? String(raw.reportedDate)
          : raw.reported_date
            ? String(raw.reported_date)
            : undefined,
        observedDate: provenanceLimited
          ? undefined
          : raw.observedDate
            ? String(raw.observedDate)
            : raw.observation_date
              ? String(raw.observation_date)
              : raw.observed_date
                ? String(raw.observed_date)
                : raw.date
                  ? String(raw.date)
                  : undefined,
        date: provenanceLimited ? "" : String(raw.date ?? raw.observation_date ?? ""),
        unit: provenanceLimited ? "" : raw.unit ? String(raw.unit) : "",
        source: String(raw.source ?? raw.source_name ?? "unknown"),
        market: raw.market
          ? String(raw.market)
          : raw.market_name
            ? String(raw.market_name)
            : undefined,
        district: raw.district ? String(raw.district) : undefined,
        upazila: raw.upazila ? String(raw.upazila) : undefined,
        priceType: raw.priceType
          ? String(raw.priceType)
          : raw.price_type
            ? String(raw.price_type)
            : undefined,
        currency: raw.currency ? String(raw.currency) : undefined,
        granularity: raw.granularity ? String(raw.granularity) : undefined,
        grade: raw.grade
          ? String(raw.grade)
          : raw.variety_or_grade
            ? String(raw.variety_or_grade)
            : undefined,
        isEstimated: Boolean(raw.isEstimated ?? raw.is_estimated),
        isDemo: Boolean(raw.isDemo ?? raw.is_demo ?? raw.is_simulated),
      } as MarketObservation;
    })
    .filter((row) => row.crop && Number.isFinite(row.price) && row.price >= 0);
  const isDemo = Boolean(rawMeta.is_demo ?? rawMeta.is_simulated ?? rows.some((row) => row.isDemo));
  const isFallback = Boolean(
    rawMeta.is_fallback ?? rawMeta.fallback ??
      (source === "dataset" || source === "snapshot" || rawRows.some((row) => row.is_fallback)),
  );
  const reportedDate = String(
    rawMeta.report_date ??
      rawMeta.reported_date ??
      rows
        .map((row) => row.reportedDate)
        .filter(Boolean)
        .sort()
        .at(-1) ??
      "",
  );
  const observedDate = provenanceLimited
    ? ""
    : String(
        rawMeta.observation_date ??
          rows
            .map((row) => row.observedDate)
            .filter(Boolean)
            .sort()
            .at(-1) ??
          "",
      );
  const fetchedAt = String(rawMeta.fetched_at ?? rawRows.map((row) => row.fetched_at).filter(Boolean).sort().at(-1) ?? "") || undefined;
  const freshness = rows.length
    ? freshnessFor({ reportDate: reportedDate, isFallback, isDemo })
    : "unavailable";
  return {
    rows: rows.map((row) => ({ ...row, isDemo: row.isDemo ?? isDemo })),
    meta: {
      source,
      sourceUrl: rawMeta.source_url ? String(rawMeta.source_url) : undefined,
      reportedDate,
      observedDate,
      fetchedAt,
      freshness,
      isFallback,
      isDemo,
      note: provenanceLimited
        ? "The Gradio market response does not include a report date or unit."
        : rows.length > 0 && isFallback
          ? source === "dataset"
            ? "Dated reference dataset; source methodology and price type are unverified. Not a current official quotation."
            : "Showing a dated cached snapshot; it is not a live quotation."
          : rows.length > 0 && !reportedDate
            ? "The source did not provide a published report date."
            : rawMeta.message
              ? String(rawMeta.message)
              : undefined,
    },
  };
}

export function historyRangeDays(range: "30D" | "90D" | "1Y" | "ALL"): number {
  return range === "30D" ? 30 : range === "90D" ? 90 : range === "1Y" ? 365 : 1095;
}

export type ProfitInputs = {
  quantity: number;
  quotedPrice: number;
  cultivationCost: number;
  transportCost: number;
  sellingCost: number;
  handlingCost: number;
  lossPercent?: number;
};

export type ProfitResult = {
  totalCost: number;
  breakEvenPrice: number;
  grossRevenue: number;
  estimatedLoss: number;
  netProceeds: number;
  grossMargin: number;
};

export function calculateNetProceeds(input: ProfitInputs): ProfitResult | null {
  const values = [
    input.quantity,
    input.quotedPrice,
    input.cultivationCost,
    input.transportCost,
    input.sellingCost,
    input.handlingCost,
  ];
  if (
    values.some((value) => !Number.isFinite(value) || value < 0) ||
    input.quantity <= 0 ||
    input.quotedPrice < 0
  )
    return null;
  const lossPercent = input.lossPercent ?? 0;
  if (!Number.isFinite(lossPercent) || lossPercent < 0 || lossPercent > 100) return null;
  const totalCost = input.cultivationCost;
  const grossRevenue = input.quantity * input.quotedPrice;
  const estimatedLoss = grossRevenue * (lossPercent / 100);
  const netProceeds =
    grossRevenue - input.transportCost - input.sellingCost - input.handlingCost - estimatedLoss;
  return {
    totalCost,
    breakEvenPrice: totalCost / input.quantity,
    grossRevenue,
    estimatedLoss,
    netProceeds,
    grossMargin: grossRevenue - totalCost,
  };
}

export function toHistoryRows(
  data: PriceHistoryResponse | null,
): { date: string; price: number }[] {
  return (data?.points ?? []).filter(
    (point) => Number.isFinite(point.price) && Boolean(point.date),
  );
}
