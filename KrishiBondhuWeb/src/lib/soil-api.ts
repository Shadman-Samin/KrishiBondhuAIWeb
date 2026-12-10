import { z } from "zod";

export type Area = {
  id: string;
  parent_id: string | null;
  level: string;
  name_en: string;
  name_bn: string;
  district_id?: string;
  division_id?: string;
  district_en?: string;
  district_bn?: string;
  division_en?: string;
  division_bn?: string;
  aez_code?: string | null;
};
export type SoilProperty = {
  value: number | string | null;
  unit: string;
  confidence: number;
  source: "soilgrids" | "srdi" | "manual";
  method?: string;
  is_sample: boolean;
};
export type PropertyKey =
  | "ph"
  | "nitrogen"
  | "phosphorus"
  | "potassium"
  | "organic_matter"
  | "texture"
  | "salinity"
  | "drainage";
export type SuitableCrop = {
  id: string;
  name_en: string;
  name_bn: string;
  season: string;
  suitability: string;
  reason: string;
  is_sample?: boolean;
};
export type FertilizerItem = {
  fertilizer: string;
  kg_per_hectare: number;
  amounts: Record<"decimal" | "bigha" | "acre", number>;
  schedule: { stage: string; days: number; fraction: number }[];
};
export type SoilResult = {
  area: Area;
  profile: Record<PropertyKey, SoilProperty>;
  levels: Record<string, string>;
  confidence: { level: "high" | "medium" | "low"; value: number; your_test: boolean };
  score: number | null;
  verdict?: string;
  warnings: string[];
  is_sample: boolean;
  methodology_is_sample?: boolean;
  applied_refinements?: Refinements;
  fallback: "upazila" | "district" | "aez" | "none";
  updated_at: string | null;
  crops: SuitableCrop[];
  chosen_crop?: string;
  ideal_ranges?: Record<string, string>;
  fertilizer_plan: {
    is_sample: boolean;
    status: "sample_only" | "verified" | "unavailable";
    soil_class: string;
    items: FertilizerItem[];
  };
};
export type Refinements = {
  soil_feel?: "sandy" | "loamy" | "sticky";
  drainage?: "fast" | "slow" | "waterlogged";
  optional_lab_values?: { ph?: number; N?: number; P?: number; K?: number; om?: number };
};

const property = z
  .object({
    value: z.union([z.number().finite(), z.string(), z.null()]),
    unit: z.string(),
    confidence: z.number().min(0).max(1),
    source: z.enum(["soilgrids", "srdi", "manual"]),
    is_sample: z.boolean(),
  })
  .passthrough();
const refinementsSchema = z.object({
  soil_feel: z.enum(["sandy", "loamy", "sticky"]).optional(),
  drainage: z.enum(["fast", "slow", "waterlogged"]).optional(),
  optional_lab_values: z
    .object({
      ph: z.number().finite().min(0).max(14).optional(),
      N: z.number().finite().min(0).max(5).optional(),
      P: z.number().finite().min(0).max(1000).optional(),
      K: z.number().finite().min(0).max(20).optional(),
      om: z.number().finite().min(0).max(100).optional(),
    })
    .optional(),
});
// Validate the trust boundary; preserve server metadata for provenance and future fields.
const resultSchema = z
  .object({
    area: z
      .object({
        id: z.string(),
        name_en: z.string(),
        name_bn: z.string(),
        district_en: z.string(),
        district_bn: z.string(),
      })
      .passthrough(),
    profile: z.object({
      ph: property,
      nitrogen: property,
      phosphorus: property,
      potassium: property,
      organic_matter: property,
      texture: property,
      salinity: property,
      drainage: property,
    }),
    levels: z.record(z.string()),
    confidence: z.object({
      level: z.enum(["high", "medium", "low"]),
      value: z.number().min(0).max(1),
      your_test: z.boolean(),
    }),
    score: z.number().min(0).max(100).nullable(),
    verdict: z.string().optional(),
    chosen_crop: z.string().optional(),
    ideal_ranges: z.record(z.string()).optional(),
    methodology_is_sample: z.boolean().optional(),
    applied_refinements: refinementsSchema.optional(),
    updated_at: z.string().nullable(),
    warnings: z.array(z.string()),
    is_sample: z.boolean(),
    fallback: z.enum(["upazila", "district", "aez", "none"]),
    crops: z.array(
      z.object({
        id: z.string(),
        name_en: z.string(),
        name_bn: z.string(),
        season: z.string(),
        suitability: z.string(),
        reason: z.string(),
        is_sample: z.boolean().optional(),
      }),
    ),
    fertilizer_plan: z.object({
      is_sample: z.boolean(),
      status: z.enum(["sample_only", "verified", "unavailable"]),
      soil_class: z.string(),
      items: z.array(
        z.object({
          fertilizer: z.string(),
          kg_per_hectare: z.number().finite().nonnegative(),
          amounts: z.object({
            decimal: z.number().finite().nonnegative(),
            bigha: z.number().finite().nonnegative(),
            acre: z.number().finite().nonnegative(),
          }),
          schedule: z.array(
            z.object({
              stage: z.string(),
              days: z.number().finite().nonnegative(),
              fraction: z.number().min(0).max(1),
            }),
          ),
        }),
      ),
    }),
  })
  .passthrough();

export function parseSoilResult(value: unknown): SoilResult {
  return resultSchema.parse(value) as SoilResult;
}

export class SoilApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
const base = (
  import.meta.env.VITE_SOIL_API_URL ||
  import.meta.env.VITE_MODEL_API_URL ||
  ""
).replace(/\/$/, "");
async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const detail = error.detail;
    throw new SoilApiError(typeof detail === "string" ? detail : detail?.code || "api_error");
  }
  return response.json();
}
export async function fetchAreas(parent?: string): Promise<Area[]> {
  const data = await request(`/api/areas${parent ? `?parent=${encodeURIComponent(parent)}` : ""}`);
  return z
    .object({
      areas: z.array(
        z
          .object({
            id: z.string(),
            parent_id: z.string().nullable(),
            level: z.string(),
            name_en: z.string(),
            name_bn: z.string(),
          })
          .passthrough(),
      ),
    })
    .parse(data).areas;
}
export async function soilByArea(id: string): Promise<SoilResult> {
  return parseSoilResult(await request(`/api/soil/by-area/${encodeURIComponent(id)}`));
}
export async function soilByLocation(lat: number, lng: number): Promise<SoilResult> {
  // Coordinates are transient: never cache a URL or store them in a profile.
  return parseSoilResult(
    await request("/api/soil/resolve-location", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng }),
      cache: "no-store",
    }),
  );
}
export async function soilRecommendations(
  upazilaId: string,
  crop: string,
  refinements?: Refinements,
): Promise<SoilResult> {
  return parseSoilResult(
    await request("/api/soil/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ upazilaId, crop, refinements }),
    }),
  );
}
