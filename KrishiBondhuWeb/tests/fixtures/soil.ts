import type { SavedSoilProfile } from "../../src/lib/soil-profile";
import type { SoilResult } from "../../src/lib/soil-api";

export function savedProfile(): SavedSoilProfile {
  const profile = Object.fromEntries(
    [
      "ph",
      "nitrogen",
      "phosphorus",
      "potassium",
      "organic_matter",
      "texture",
      "salinity",
      "drainage",
    ].map((key) => [
      key,
      { value: null, unit: "", confidence: 0, source: "manual", is_sample: true },
    ]),
  ) as SoilResult["profile"];
  profile.ph = { value: 6, unit: "pH", confidence: 0.2, source: "manual", is_sample: true };
  return {
    crop: "aman",
    savedAt: "2026-12-04T00:00:00Z",
    result: {
      area: {
        id: "test-upazila",
        parent_id: "test-district",
        level: "upazila",
        name_en: "Test area",
        name_bn: "পরীক্ষার এলাকা",
        district_en: "Cumilla",
        district_bn: "কুমিল্লা",
      },
      profile,
      levels: { acidity: "balanced" },
      confidence: { level: "low", value: 0.2, your_test: false },
      score: null,
      warnings: ["sample_data"],
      is_sample: true,
      fallback: "upazila",
      updated_at: null,
      crops: [
        {
          id: "aman",
          name_en: "Aman Rice",
          name_bn: "আমন ধান",
          season: "kharif2",
          suitability: "possible",
          reason: "missing_data",
        },
      ],
      fertilizer_plan: { is_sample: true, status: "sample_only", soil_class: "unknown", items: [] },
    },
  };
}
