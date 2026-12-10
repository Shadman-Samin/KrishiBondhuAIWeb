import { afterEach, expect, test } from "bun:test";
import {
  parseSoilResult,
  SoilApiError,
  soilByLocation,
  soilRecommendations,
} from "../src/lib/soil-api";
import { savedProfile } from "./fixtures/soil";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("GPS resolution sends coordinates in an uncached POST body, never a URL", async () => {
  let sentUrl = "";
  let sent: RequestInit | undefined;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    sentUrl = String(url);
    sent = init;
    return Response.json(savedProfile().result);
  }) as typeof fetch;
  const result = await soilByLocation(23.8, 90.2);
  expect(sentUrl).toEndWith("/api/soil/resolve-location");
  expect(sentUrl).not.toContain("23.8");
  expect(sent?.method).toBe("POST");
  expect(sent?.cache).toBe("no-store");
  expect(JSON.parse(String(sent?.body))).toEqual({ lat: 23.8, lng: 90.2 });
  expect(result.area.id).toBe("test-upazila");
});

test("API errors retain localization keys for outside-country handling", async () => {
  globalThis.fetch = (async () =>
    Response.json({ detail: "outside_bangladesh" }, { status: 422 })) as typeof fetch;
  try {
    await soilByLocation(0, 0);
    throw new Error("Expected rejection");
  } catch (error) {
    expect(error).toBeInstanceOf(SoilApiError);
    expect((error as SoilApiError).code).toBe("outside_bangladesh");
  }
});

test("malformed API data and impossible doses are rejected before rendering", () => {
  const result = savedProfile().result;
  result.confidence.value = 3;
  expect(() => parseSoilResult(result)).toThrow();
  result.confidence.value = 0.2;
  result.fertilizer_plan.items = [
    {
      fertilizer: "urea",
      kg_per_hectare: -4,
      amounts: { decimal: 0, bigha: 0, acre: 0 },
      schedule: [],
    },
  ];
  expect(() => parseSoilResult(result)).toThrow();
});

test("optional report metadata is validated before cached reports reach consumers", () => {
  const result = savedProfile().result;
  for (const metadata of [
    { ideal_ranges: { ph: 6.5 } },
    { applied_refinements: { optional_lab_values: { ph: "not a number" } } },
    { chosen_crop: {} },
    { verdict: [] },
  ]) {
    expect(() => parseSoilResult({ ...result, ...metadata })).toThrow();
  }
  expect(
    parseSoilResult({
      ...result,
      ideal_ranges: { ph: "6–7 pH" },
      applied_refinements: { soil_feel: "loamy", optional_lab_values: { ph: 6.5 } },
    }).applied_refinements?.optional_lab_values?.ph,
  ).toBe(6.5);
});

test("non-finite measurements and fertilizer amounts cannot render as valid data", () => {
  const result = savedProfile().result;
  result.profile.ph.value = Infinity;
  expect(() => parseSoilResult(result)).toThrow();
  result.profile.ph.value = 6;
  result.fertilizer_plan.items = [
    {
      fertilizer: "urea",
      kg_per_hectare: Infinity,
      amounts: { decimal: 0, bigha: 0, acre: 0 },
      schedule: [],
    },
  ];
  expect(() => parseSoilResult(result)).toThrow();
});

test("crop recomputation carries voluntary lab refinements to the server", async () => {
  let sent: RequestInit | undefined;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent = init;
    return Response.json(savedProfile().result);
  }) as typeof fetch;
  await soilRecommendations("test-upazila", "aman", { optional_lab_values: { ph: 6.4 } });
  expect(JSON.parse(String(sent?.body))).toEqual({
    upazilaId: "test-upazila",
    crop: "aman",
    refinements: { optional_lab_values: { ph: 6.4 } },
  });
});
