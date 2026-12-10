import { expect, test } from "bun:test";
import { fetchMarketEvidence, fetchMarketHistory } from "../src/lib/market-api";
import { isCompatibleHistory } from "../src/lib/market-intelligence";

test("canonical market responses preserve series identity through latest and history", async () => {
  const originalFetch = globalThis.fetch;
  const quote = {
    crop: "Rice",
    cropBn: "ধান",
    price: 45,
    date: "2026-12-01",
    unit: "kg",
    market: "Dhaka",
    currency: "BDT",
    source: "dataset",
    granularity: "daily",
    is_estimated: false,
  };
  let historyUrl = "";
  globalThis.fetch = (async (input) => {
    if (String(input).includes("/history?")) {
      historyUrl = String(input);
      return new Response(
        JSON.stringify({
          data: [{ date: "2026-12-01", price: 45 }],
          meta: { ...quote, commodity: "Rice" },
        }),
      );
    }
    return new Response(
      JSON.stringify({
        data: [
          quote,
          { ...quote, price: 50, date: "2026-12-02" },
          { ...quote, market: "Rajshahi" },
        ],
        meta: { source: "dataset", is_fallback: true },
      }),
    );
  }) as typeof fetch;
  try {
    const evidence = await fetchMarketEvidence();
    expect(evidence.rows).toHaveLength(2);
    expect(evidence.rows[0].price).toBe(50);
    expect(evidence.meta.freshness).toBe("snapshot");
    const history = await fetchMarketHistory(evidence.rows[0], 365);
    expect(history.points).toEqual([{ date: "2026-12-01", price: 45 }]);
    expect(isCompatibleHistory(evidence.rows[0], history.meta)).toBe(true);
    const query = new URL(historyUrl, "http://localhost").searchParams;
    expect(query.get("source")).toBe("dataset");
    expect(query.get("market")).toBe("Dhaka");
    expect(query.get("unit")).toBe("kg");
    expect(query.get("granularity")).toBe("daily");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
