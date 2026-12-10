import { z } from "zod";
import type { FarmCrop, FarmProfile } from "./farm-context";
import { resolveDistrict } from "./weather-api";

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);
const plantingDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Invalid planting date");
const cropPatch = z
  .object({
    plantingDate: plantingDate.optional(),
    stage: text(60).optional(),
  })
  .strict();
const profilePatch = z
  .object({
    district: text(80)
      .refine((value) => Boolean(resolveDistrict(value)), "Unknown district")
      .transform((value) => resolveDistrict(value)!.name)
      .optional(),
    upazila: text(80).optional(),
    landArea: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d+)?$/)
      .refine((value) => Number(value) > 0 && Number(value) <= 1_000_000)
      .optional(),
    landUnit: z.enum(["acre", "bigha"]).optional(),
    irrigation: text(80).optional(),
    storageAvailable: z.boolean().optional(),
  })
  .strict();
const nonempty = (value: object) => Object.values(value).some((item) => item !== undefined);
const actionSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("add_crop"),
      crop: cropPatch.extend({ name: text(80), nameBn: text(80) }).strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("update_crop"),
      cropId: text(120),
      patch: cropPatch.refine(nonempty, "Empty crop update"),
    })
    .strict(),
  z
    .object({
      type: z.literal("update_profile"),
      patch: profilePatch.refine(nonempty, "Empty farm update"),
    })
    .strict(),
  z
    .object({
      type: z.literal("open_page"),
      page: z.enum(["weather", "marketplace", "crop-calendar", "disease", "soil"]),
    })
    .strict(),
]);

export type AgentAction = z.infer<typeof actionSchema>;
export type AgentPage = Extract<AgentAction, { type: "open_page" }>["page"];
export type AgentChange = { en: string; bn: string };

export function parseAgentActions(value: unknown): AgentAction[] {
  const parsed = z.array(actionSchema).max(6).safeParse(value);
  if (!parsed.success)
    throw new Error("The agent returned an unsupported action. No changes were made.");
  return parsed.data;
}

const normalizeName = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase();
const fieldLabels = {
  district: { en: "District", bn: "জেলা" },
  upazila: { en: "Upazila", bn: "উপজেলা" },
  landArea: { en: "Land area", bn: "জমির পরিমাণ" },
  landUnit: { en: "Land unit", bn: "জমির একক" },
  irrigation: { en: "Irrigation", bn: "সেচ" },
  storageAvailable: { en: "Storage", bn: "সংরক্ষণ সুবিধা" },
};

export function applyAgentActions(
  profile: FarmProfile,
  value: unknown,
): {
  profile: FarmProfile;
  changes: AgentChange[];
  pages: AgentPage[];
} {
  const actions = parseAgentActions(value);
  const next = { ...profile, crops: profile.crops.map((crop) => ({ ...crop })) };
  const changes: AgentChange[] = [];
  const pages: AgentPage[] = [];
  for (const action of actions) {
    if (action.type === "open_page") {
      if (!pages.includes(action.page)) pages.push(action.page);
    } else if (action.type === "add_crop") {
      const names = [action.crop.name, action.crop.nameBn].map(normalizeName);
      const duplicate = next.crops.some(
        (crop) =>
          [crop.name, crop.nameBn].some((name) => names.includes(normalizeName(name))) &&
          (!action.crop.plantingDate || crop.plantingDate === action.crop.plantingDate),
      );
      if (duplicate) continue;
      if (next.crops.length >= 100)
        throw new Error("Your farm crop list is full. No changes were made.");
      let cropNumber = next.crops.length;
      while (next.crops.some((crop) => crop.id === `agent-crop-${cropNumber}`)) cropNumber++;
      const id = `agent-crop-${cropNumber}`;
      next.crops.push({ id, ...action.crop });
      changes.push({
        en: `Added ${action.crop.name} to your farm${action.crop.plantingDate ? ` · planted ${action.crop.plantingDate}` : ""}.`,
        bn: `আপনার খামারে ${action.crop.nameBn} যোগ হয়েছে${action.crop.plantingDate ? ` · রোপণ ${action.crop.plantingDate}` : ""}।`,
      });
    } else if (action.type === "update_crop") {
      const crop = next.crops.find((item) => item.id === action.cropId);
      if (!crop)
        throw new Error("The selected crop is no longer in your farm. No changes were made.");
      const keys = Object.keys(action.patch) as (keyof typeof action.patch)[];
      if (keys.every((key) => crop[key] === action.patch[key])) continue;
      Object.assign(crop, action.patch);
      changes.push({
        en: `Updated ${crop.name}${action.patch.plantingDate ? ` · planted ${action.patch.plantingDate}` : ""}${action.patch.stage ? ` · ${action.patch.stage}` : ""}.`,
        bn: `${crop.nameBn} হালনাগাদ হয়েছে${action.patch.plantingDate ? ` · রোপণ ${action.patch.plantingDate}` : ""}${action.patch.stage ? ` · ${action.patch.stage}` : ""}।`,
      });
    } else {
      const keys = Object.keys(action.patch) as (keyof typeof action.patch)[];
      if (keys.every((key) => next[key] === action.patch[key])) continue;
      if (action.patch.district && action.patch.district !== next.district) next.upazila = "";
      Object.assign(next, action.patch);
      const details = (lang: "en" | "bn") =>
        keys
          .map((key) => {
            const value = action.patch[key];
            const label =
              typeof value === "boolean"
                ? lang === "bn"
                  ? value
                    ? "আছে"
                    : "নেই"
                  : value
                    ? "available"
                    : "unavailable"
                : String(value);
            return `${fieldLabels[key][lang]}: ${label}`;
          })
          .join(" · ");
      changes.push({
        en: `Updated farm details · ${details("en")}.`,
        bn: `খামারের তথ্য হালনাগাদ হয়েছে · ${details("bn")}।`,
      });
    }
  }
  return { profile: next, changes, pages };
}

export function revertAgentChanges(
  current: FarmProfile,
  before: FarmProfile,
  after: FarmProfile,
): FarmProfile {
  const next = { ...current, crops: current.crops.map((crop) => ({ ...crop })) };
  const locationEdited = current.district !== after.district || current.upazila !== after.upazila;
  const areaEdited = current.landArea !== after.landArea || current.landUnit !== after.landUnit;
  for (const key of [
    "district",
    "upazila",
    "landArea",
    "landUnit",
    "irrigation",
    "storageAvailable",
  ] as const) {
    if ((key === "district" || key === "upazila") && locationEdited) continue;
    if ((key === "landArea" || key === "landUnit") && areaEdited) continue;
    if (before[key] !== after[key] && current[key] === after[key]) {
      Object.assign(next, { [key]: before[key] });
    }
  }
  next.crops = next.crops.filter((crop) => {
    const prior = before.crops.find((item) => item.id === crop.id);
    const applied = after.crops.find((item) => item.id === crop.id);
    if (!applied) return true;
    if (!prior) return !sameCrop(crop, applied);
    for (const key of ["plantingDate", "stage"] as const) {
      if (prior[key] !== applied[key] && crop[key] === applied[key]) {
        if (prior[key] === undefined) delete crop[key];
        else crop[key] = prior[key];
      }
    }
    return true;
  });
  return next;
}

function sameCrop(left: FarmCrop, right: FarmCrop) {
  return ["id", "name", "nameBn", "plantingDate", "stage"].every(
    (key) => left[key as keyof FarmCrop] === right[key as keyof FarmCrop],
  );
}
