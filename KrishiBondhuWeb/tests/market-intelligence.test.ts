import { expect, test } from "bun:test";
import {
  calculateNetProceeds,
  freshnessFor,
  historyRangeDays,
  isCompatibleHistory,
  normalizeMarketResponse,
  latestMarketRows,
} from "../src/lib/market-intelligence";

test("freshness distinguishes current reports, stale snapshots, and demo rows", () => {
  const now = new Date("2026-12-04T00:00:00Z");
  expect(freshnessFor({ reportDate: "2026-12-03", now })).toBe("fresh");
  expect(freshnessFor({ reportDate: "2026-12-01", now })).toBe("delayed");
  expect(freshnessFor({ reportDate: "2026-11-30", now })).toBe("stale");
  expect(freshnessFor({ reportDate: "2020-01-01", isFallback: true, now })).toBe("snapshot");
  expect(freshnessFor({ isDemo: true, now })).toBe("demo");
  expect(freshnessFor({ now })).toBe("unknown");
});

test("market normalization never turns an observation date into a report date", () => {
  const market = normalizeMarketResponse({
    rows: [{ crop: "Rice", price: 45, date: "2026-12-04", unit: "kg", source: "dam" }],
    sources: ["dam"],
    updated_at: "2026-12-04T12:00:00Z",
    meta: { fetched_at: "2026-12-04T12:00:00Z" },
  });
  expect(market.meta.reportedDate).toBe("");
  expect(market.meta.observedDate).toBe("2026-12-04");
  expect(market.meta.freshness).toBe("unknown");
});

test("a fetched fallback row stays marked as a snapshot and keeps its retrieval time", () => {
  const market = normalizeMarketResponse({
    rows: [
      {
        crop: "Rice",
        price: 45,
        date: "2026-12-10",
        observed_date: "2026-12-10",
        fetched_at: "2026-12-10T09:00:00+06:00",
        source: "dam",
        is_fallback: true,
      },
    ],
    sources: ["dam"],
    meta: { source: "dam" },
  });

  expect(market.meta.isFallback).toBe(true);
  expect(market.meta.freshness).toBe("snapshot");
  expect(market.meta.reportedDate).toBe("");
  expect(market.meta.fetchedAt).toBe("2026-12-10T09:00:00+06:00");
});

test("legacy Gradio values do not claim a report date or unit", () => {
  const market = normalizeMarketResponse({
    rows: [{ crop: "Rice", price: 45, date: "2026-12-04", unit: "kg", source: "dam-space" }],
    sources: ["dam-space"],
    updated_at: "2026-12-04",
  });
  expect(market.rows[0].date).toBe("");
  expect(market.rows[0].unit).toBe("");
  expect(market.meta.reportedDate).toBe("");
  expect(market.meta.observedDate).toBe("");
  expect(market.meta.freshness).toBe("unknown");
});

test("net proceeds uses entered costs and rejects invalid quantities", () => {
  const result = calculateNetProceeds({
    quantity: 100,
    quotedPrice: 50,
    cultivationCost: 2000,
    transportCost: 100,
    sellingCost: 50,
    handlingCost: 50,
    lossPercent: 10,
  });
  expect(result).toEqual({
    totalCost: 2000,
    breakEvenPrice: 20,
    grossRevenue: 5000,
    estimatedLoss: 500,
    netProceeds: 4300,
    grossMargin: 3000,
  });
  expect(
    calculateNetProceeds({
      quantity: 0,
      quotedPrice: 50,
      cultivationCost: 0,
      transportCost: 0,
      sellingCost: 0,
      handlingCost: 0,
    }),
  ).toBeNull();
  expect(
    calculateNetProceeds({
      quantity: 10,
      quotedPrice: 50,
      cultivationCost: 0,
      transportCost: 0,
      sellingCost: 0,
      handlingCost: 0,
      lossPercent: 101,
    }),
  ).toBeNull();
});

test("history range buttons map to the requested window", () => {
  expect(historyRangeDays("30D")).toBe(30);
  expect(historyRangeDays("90D")).toBe(90);
  expect(historyRangeDays("1Y")).toBe(365);
  expect(historyRangeDays("ALL")).toBe(1095);
});

test("latest quotations preserve distinct markets, units and estimated series", () => {
  const row = {
    crop: "Rice",
    cropBn: "ধান",
    price: 40,
    date: "2026-01-01",
    unit: "kg",
    source: "dataset",
    market: "Dhaka",
  };
  const latest = latestMarketRows([
    row,
    { ...row, price: 50, date: "2026-05-01" },
    { ...row, market: "Rajshahi" },
    { ...row, unit: "ton" },
    { ...row, isEstimated: true },
  ]);
  expect(latest).toHaveLength(4);
  expect(latest[0].price).toBe(50);
});

test("future and invalid report dates never count as fresh", () => {
  const now = new Date("2026-12-04T00:00:00Z");
  expect(freshnessFor({ reportDate: "2026-12-05", now })).toBe("unknown");
  expect(freshnessFor({ reportDate: "2026-02-30", now })).toBe("unknown");
  expect(
    normalizeMarketResponse({
      data: [{ crop: "Rice", price: 45, date: "2026-12-04" }],
      meta: { freshness: "fresh" },
    }).meta.freshness,
  ).toBe("unknown");
});

test("history is hidden unless its source and series dimensions match the quote", () => {
  const quote = {
    crop: "Rice",
    cropBn: "ধান",
    price: 45,
    date: "2026-12-04",
    unit: "kg",
    source: "dam",
    market: "Dhaka",
    grade: "Coarse",
    priceType: "wholesale",
  };
  const matching = {
    source: "DAM",
    unit: "KG",
    market: "Dhaka",
    grade: "Coarse",
    price_type: "wholesale",
  };
  expect(isCompatibleHistory(quote, matching)).toBe(true);
  expect(isCompatibleHistory(quote, { ...matching, unit: "ton" })).toBe(false);
  expect(isCompatibleHistory(quote, { ...matching, market: "Rajshahi" })).toBe(false);
  expect(isCompatibleHistory(quote, { ...matching, granularity: "monthly" })).toBe(false);
  expect(isCompatibleHistory(quote, { ...matching, currency: "USD" })).toBe(false);
  expect(isCompatibleHistory(quote, { ...matching, is_estimated: true })).toBe(false);
  expect(isCompatibleHistory(quote, null)).toBe(false);
  expect(
    isCompatibleHistory(
      { ...quote, unit: "" },
      { source: "dam", unit: null, market: "Dhaka", grade: "Coarse", price_type: "wholesale" },
    ),
  ).toBe(true);
});
