import { afterAll, beforeEach, expect, test } from "bun:test";
import { formatChatContext } from "../src/lib/chat-context";
import {
  loadSoilProfile,
  saveSoilProfile,
  soilAdvisorPrompt,
  soilContextForDistrict,
} from "../src/lib/soil-profile";
import { savedProfile } from "./fixtures/soil";

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});
afterAll(() => {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

test("soil profile stays isolated between signed-in accounts and guests", () => {
  expect(saveSoilProfile(savedProfile(), "farmer-a")).toBe(true);
  expect(loadSoilProfile("farmer-a")?.result.area.id).toBe("test-upazila");
  expect(loadSoilProfile("farmer-b")).toBeNull();
  expect(loadSoilProfile(null)).toBeNull();
});

test("GPS coordinates and boundary geometry are removed before persistence", () => {
  const profile = savedProfile();
  Object.assign(profile.result.area, {
    lat: 23.4,
    lng: 91.1,
    centroid_lat: 23.4,
    centroid_lng: 91.1,
    centroid: [91.1, 23.4],
    geometry: { coordinates: [91.1, 23.4] },
  });
  saveSoilProfile(profile, "farmer-a");
  const saved = [...values.values()][0];
  expect(saved).not.toContain('"lat"');
  expect(saved).not.toContain('"lng"');
  expect(saved).not.toContain('"centroid"');
  expect(saved).not.toContain('"geometry"');
  expect(saved).not.toContain('"centroid_lat"');
  expect(saved).not.toContain('"centroid_lng"');
  expect(loadSoilProfile("farmer-a")?.result.area.id).toBe("test-upazila");
});

test("invalid stored results cannot crash dashboard consumers", () => {
  values.set(
    "kb_soil_profile_v1_farmer-a",
    JSON.stringify({ ...savedProfile(), result: { area: { id: "invalid" } } }),
  );
  expect(loadSoilProfile("farmer-a")).toBeNull();
});

test("district aliases match while a changed district drops stale soil context", () => {
  const profile = savedProfile();
  expect(soilContextForDistrict(profile, "Comilla")?.area.upazila).toBe("Test area");
  expect(soilContextForDistrict(profile, "Dhaka")).toBeNull();
  expect(soilContextForDistrict(null, "Comilla")).toBeNull();
});

test("Space context retains local area, crop, provenance and sample limitations", () => {
  const soil = soilContextForDistrict(savedProfile(), "Comilla");
  const formatted = formatChatContext({ farmer: { district: "Comilla" }, soil }, "bn");
  expect(formatted).toContain("Test area");
  expect(formatted).toContain('"chosen_crop":"aman"');
  expect(formatted).toContain('"is_sample":true');
  expect(formatted).toContain('"source":"manual"');
  expect(formatted).toContain("do not prescribe doses");
});

test("advisor prefill is bilingual and explicitly identifies sample estimates", () => {
  expect(soilAdvisorPrompt(savedProfile(), "en")).toContain("unverified sample");
  expect(soilAdvisorPrompt(savedProfile(), "bn")).toContain("নমুনা ও যাচাই করা নয়");
});

test("storage failures are reported without exposing other account data", () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("Storage blocked");
    },
  });
  expect(saveSoilProfile(savedProfile(), "farmer-a")).toBe(false);
  expect(loadSoilProfile("farmer-a")).toBeNull();
});
