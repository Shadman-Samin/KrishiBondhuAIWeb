import { expect, test } from "bun:test";
import {
  applyAgentActions,
  parseAgentActions,
  revertAgentChanges,
  type AgentAction,
} from "../src/lib/agent-actions";
import type { FarmProfile } from "../src/lib/farm-context";

const farm = (): FarmProfile => ({
  district: "Dhaka",
  upazila: "Savar",
  crops: [{ id: "rice", name: "Rice", nameBn: "ধান", stage: "vegetative" }],
  landArea: "2",
  landUnit: "acre",
  irrigation: "rainfed",
  storageAvailable: false,
  isDemo: true,
});
const tomato: AgentAction = {
  type: "add_crop",
  crop: { name: "Tomato", nameBn: "টমেটো", plantingDate: "2026-12-10" },
};

test("a combined task applies only allowed farm changes and returns internal page names", () => {
  const before = farm();
  const result = applyAgentActions(before, [
    tomato,
    { type: "update_crop", cropId: "rice", patch: { stage: "flowering" } },
    { type: "update_profile", patch: { district: "চট্টগ্রাম", landArea: "3.5" } },
    { type: "open_page", page: "weather" },
  ]);
  expect(result.profile.district).toBe("Chittagong");
  expect(result.profile.upazila).toBe("");
  expect(result.profile.landArea).toBe("3.5");
  expect(result.profile.isDemo).toBe(true);
  expect(result.profile.crops[0].stage).toBe("flowering");
  expect(result.profile.crops[1]).toMatchObject(tomato.crop);
  expect(result.changes).toHaveLength(3);
  expect(result.changes.every((change) => change.en && change.bn)).toBe(true);
  expect(result.pages).toEqual(["weather"]);
  expect(before).toEqual(farm());
});

test("malformed actions cannot escape the bounded tool list or mutate hidden profile fields", () => {
  for (const invalid of [
    [{ type: "execute", code: "alert(1)" }],
    [{ type: "open_page", page: "https://example.com" }],
    [{ type: "open_page", page: "weather", url: "javascript:alert(1)" }],
    [{ type: "update_profile", patch: { isDemo: false } }],
    [{ type: "update_profile", patch: { crops: [] } }],
    [{ type: "update_profile", patch: {} }],
    [{ type: "update_crop", cropId: "rice", patch: {} }],
    Array.from({ length: 7 }, () => ({ type: "open_page", page: "weather" })),
  ]) {
    expect(() => parseAgentActions(invalid)).toThrow("unsupported action");
  }
});

test("impossible dates, locations and nonpositive or unbounded land areas are rejected", () => {
  for (const date of ["2026-02-29", "2026-13-01", "2026-1-01", "tomorrow", "2026-04-31"]) {
    expect(() =>
      parseAgentActions([{ type: "add_crop", crop: { ...tomato.crop, plantingDate: date } }]),
    ).toThrow();
  }
  expect(
    parseAgentActions([{ type: "add_crop", crop: { ...tomato.crop, plantingDate: "2028-02-29" } }]),
  ).toHaveLength(1);
  expect(() =>
    parseAgentActions([{ type: "update_profile", patch: { district: "Unknown" } }]),
  ).toThrow();
  for (const landArea of ["-1", "0", "Infinity", "NaN", "1000001", "2 acres"]) {
    expect(() => parseAgentActions([{ type: "update_profile", patch: { landArea } }])).toThrow();
  }
});

test("an invalid later action never partially mutates the supplied farm", () => {
  const before = farm();
  expect(() =>
    applyAgentActions(before, [
      tomato,
      { type: "update_crop", cropId: "another-accounts-crop", patch: { stage: "harvest" } },
    ]),
  ).toThrow("no longer in your farm");
  expect(before).toEqual(farm());
});

test("repeating crop additions is idempotent and does not overwrite an existing crop", () => {
  const first = applyAgentActions(farm(), [tomato, tomato]);
  expect(first.profile.crops).toHaveLength(2);
  expect(first.changes).toHaveLength(1);
  const repeat = applyAgentActions(first.profile, [
    { type: "add_crop", crop: { name: "tomato", nameBn: "টমেটো" } },
    { type: "update_crop", cropId: "rice", patch: { stage: "vegetative" } },
  ]);
  expect(repeat.profile).toEqual(first.profile);
  expect(repeat.changes).toEqual([]);
});

test("short local crop IDs stay usable even for long Bengali crop names", () => {
  const first = applyAgentActions(farm(), [
    {
      type: "add_crop",
      crop: { name: "ধান".repeat(20), nameBn: "ধান".repeat(20) },
    },
  ]);
  const cropId = first.profile.crops[1].id;
  expect(cropId.length).toBeLessThan(120);
  expect(
    applyAgentActions(first.profile, [
      {
        type: "update_crop",
        cropId,
        patch: { stage: "flowering" },
      },
    ]).profile.crops[1].stage,
  ).toBe("flowering");
});

test("Undo restores agent changes while retaining later unrelated edits and crops", () => {
  const before = farm();
  const after = applyAgentActions(before, [
    tomato,
    { type: "update_crop", cropId: "rice", patch: { plantingDate: "2026-11-01" } },
    { type: "update_profile", patch: { district: "Rajshahi" } },
  ]).profile;
  const current: FarmProfile = {
    ...after,
    landArea: "9",
    crops: [
      { ...after.crops[0], stage: "flowering" },
      after.crops[1],
      { id: "user-crop", name: "Potato", nameBn: "আলু" },
    ],
  };
  const undone = revertAgentChanges(current, before, after);
  expect(undone.district).toBe("Dhaka");
  expect(undone.upazila).toBe("Savar");
  expect(undone.landArea).toBe("9");
  expect(undone.crops.map((crop) => crop.id)).toEqual(["rice", "user-crop"]);
  expect(undone.crops[0].stage).toBe("flowering");
  expect(undone.crops[0].plantingDate).toBeUndefined();
  expect(current.crops).toHaveLength(3);
});

test("Undo preserves later edits to the same profile field or agent-created crop", () => {
  const before = farm();
  const after = applyAgentActions(before, [
    tomato,
    {
      type: "update_profile",
      patch: { landArea: "4" },
    },
  ]).profile;
  const current = {
    ...after,
    landArea: "6",
    crops: [after.crops[0], { ...after.crops[1], stage: "flowering" }],
  };
  const undone = revertAgentChanges(current, before, after);
  expect(undone.landArea).toBe("6");
  expect(undone.crops[1].stage).toBe("flowering");
});

test("Undo never combines a later area or location with the old unit or district", () => {
  const before = farm();
  const after = applyAgentActions(before, [
    {
      type: "update_profile",
      patch: { district: "Rajshahi", landUnit: "bigha", landArea: "4" },
    },
  ]).profile;
  const undone = revertAgentChanges({ ...after, upazila: "Boalia", landArea: "5" }, before, after);
  expect(undone.district).toBe("Rajshahi");
  expect(undone.upazila).toBe("Boalia");
  expect(undone.landUnit).toBe("bigha");
  expect(undone.landArea).toBe("5");
});
