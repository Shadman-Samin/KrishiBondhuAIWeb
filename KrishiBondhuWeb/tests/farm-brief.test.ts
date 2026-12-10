import { expect, test } from "bun:test";
import { buildFarmBrief, type FarmBriefInput } from "../src/lib/farm-brief";

const now = new Date("2026-12-04T09:00:00Z");
const profile: FarmBriefInput["profile"] = {
  district: "Rajshahi",
  upazila: "",
  crops: [{ id: "tomato", name: "Tomato", nameBn: "টমেটো", stage: "fruiting" }],
  landArea: "",
  landUnit: "acre",
  irrigation: "",
  storageAvailable: null,
  isDemo: true,
};
const market: NonNullable<FarmBriefInput["market"]> = {
  rows: [
    {
      crop: "Tomato",
      cropBn: "টমেটো",
      price: 50,
      date: "2026-12-04",
      reportedDate: "2026-12-04",
      unit: "kg",
      source: "dam",
    },
  ],
  meta: {
    source: "dam",
    sourceUrl: "https://market.dam.gov.bd",
    reportedDate: "2026-12-04",
    observedDate: "2026-12-04",
    freshness: "fresh",
    isFallback: false,
    isDemo: false,
  },
};

function brief(patch: Partial<FarmBriefInput> = {}) {
  return buildFarmBrief({ profile, market, now, weatherSupported: true, ...patch });
}

test("missing farm context is first and the brief has at most three bilingual actions", () => {
  const actions = brief({ profile: { ...profile, crops: [], district: "" }, market: undefined });
  expect(actions.map((action) => action.priority)).toEqual([1, 2, 3]);
  expect(actions[0].id).toBe("profile");
  expect(actions[0].state).toBe("unknown");
  for (const action of actions) {
    expect(action.title.en.length).toBeGreaterThan(0);
    expect(action.title.bn.length).toBeGreaterThan(0);
    expect(action.limitation.bn.length).toBeGreaterThan(0);
  }
});

test("saved scan retains its own result and date without inventing a farm-crop association", () => {
  const actions = brief({
    scan: { createdAt: now.getTime(), label: { en: "Rice blast", bn: "ধানের ব্লাস্ট" } },
  });
  const action = actions.find((item) => item.id === "scan")!;
  expect(action.priority).toBe(1);
  expect(action.state).toBe("needs_review");
  expect(action.reason.en).toContain("Rice blast");
  expect(action.reason.en).not.toContain("Tomato");
  expect(action.evidence.date).toBe(now.toISOString());
  expect(action.limitation.en).toContain("not linked");
});

test("unknown report date never becomes a current quote from its fetch date", () => {
  const action = brief({
    market: { ...market, rows: [{ ...market.rows[0], reportedDate: undefined }] },
  }).find((item) => item.id === "market")!;
  expect(action.state).toBe("needs_review");
  expect(action.evidence.date).toBeUndefined();
  expect(action.limitation.en).toContain("Publication date is unknown");
});

test("row age and snapshot provenance override response-level freshness", () => {
  const stale = brief({
    market: { ...market, rows: [{ ...market.rows[0], reportedDate: "2026-01-01" }] },
  }).find((item) => item.id === "market")!;
  expect(stale.state).toBe("needs_review");
  expect(stale.limitation.en).toContain("stale");
  const snapshot = brief({
    market: { ...market, meta: { ...market.meta, isFallback: true } },
  }).find((item) => item.id === "market")!;
  expect(snapshot.state).toBe("needs_review");
  expect(snapshot.limitation.en).toContain("snapshot");
});

test("a different crop quote is never substituted and unknown units prevent use", () => {
  const noMatch = brief({
    market: { ...market, rows: [{ ...market.rows[0], crop: "Rice" }] },
  }).find((item) => item.id === "market")!;
  expect(noMatch.reason.en).toContain("No exact");
  expect(noMatch.reason.en).not.toContain("50");
  const unknownUnit = brief({
    market: { ...market, rows: [{ ...market.rows[0], unit: "" }] },
  }).find((item) => item.id === "market")!;
  expect(unknownUnit.state).toBe("needs_review");
  expect(unknownUnit.limitation.en).toContain("unit is unknown");
});

test("weather numbers are copied from evidence without a treatment or crop-risk rule", () => {
  const action = brief({ weather: { temp: 27, humidity: 68, retrievedAt: now.getTime() } }).find(
    (item) => item.id === "weather",
  )!;
  expect(action.reason.en).toContain("27°C, 68%");
  expect(action.evidence.date).toBeUndefined();
  expect(action.evidence.url).toBe("https://openweathermap.org/current");
  expect(action.limitation.en).toContain("Observation time is unknown");
  expect(action.limitation.en).toContain("No crop-specific");
});

test("weather evidence uses provider observation time rather than later retrieval time", () => {
  const observedAt = now.getTime() - 2 * 60 * 60 * 1000;
  const action = brief({
    weather: { temp: 27, humidity: 68, observedAt, fetchedAt: now.getTime() },
  }).find((item) => item.id === "weather")!;
  expect(action.evidence.date).toBe(new Date(observedAt).toISOString());
  expect(action.evidence.source).toBe("OpenWeather current observation");
  expect(action.reason.en).not.toContain("forecast");
  expect(action.limitation.en).toContain("provider's observation time");
});
