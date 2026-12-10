import { useCallback, useEffect, useState } from "react";
import { parseSoilResult, type SoilResult } from "@/lib/soil-api";

export type SavedSoilProfile = { result: SoilResult; crop: string; savedAt: string };

const PROFILE_KEY = "kb_soil_profile_v1";
const PROFILE_EVENT = "kb-soil-profile-change";
const GPS_FIELDS =
  /(^|_)(lat|lng|lon|latitude|longitude|coords|coordinates|centroid|geometry|boundary)(_|$)/i;

function profileKey(ownerUid: string | null) {
  return `${PROFILE_KEY}_${ownerUid ?? "guest"}`;
}

export function loadSoilProfile(ownerUid: string | null): SavedSoilProfile | null {
  try {
    const raw = localStorage.getItem(profileKey(ownerUid));
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedSoilProfile;
    if (typeof saved.crop !== "string" || typeof saved.savedAt !== "string") return null;
    const result = parseSoilResult(saved.result);
    if (!result.area.id || typeof result.area.district_en !== "string") return null;
    return { result, crop: saved.crop, savedAt: saved.savedAt };
  } catch {
    return null;
  }
}

export function serializeSoilProfile(profile: SavedSoilProfile): string {
  // Only the resolved area is remembered; GPS/boundaries never belong in a user profile.
  return JSON.stringify(profile, (key, value: unknown) =>
    GPS_FIELDS.test(key) ? undefined : value,
  );
}

export function saveSoilProfile(profile: SavedSoilProfile, ownerUid: string | null): boolean {
  try {
    localStorage.setItem(profileKey(ownerUid), serializeSoilProfile(profile));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(PROFILE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function useSoilProfile(ownerUid: string | null) {
  const [loaded, setLoaded] = useState<{
    owner: string | null;
    profile: SavedSoilProfile | null;
  }>();
  useEffect(() => {
    const read = () => setLoaded({ owner: ownerUid, profile: loadSoilProfile(ownerUid) });
    read();
    window.addEventListener(PROFILE_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(PROFILE_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, [ownerUid]);

  const save = useCallback(
    (result: SoilResult, crop: string) => {
      const profile = { result, crop, savedAt: new Date().toISOString() };
      const saved = saveSoilProfile(profile, ownerUid);
      if (saved) setLoaded({ owner: ownerUid, profile: loadSoilProfile(ownerUid) });
      return saved;
    },
    [ownerUid],
  );

  return {
    profile: loaded?.owner === ownerUid ? loaded.profile : null,
    ready: loaded?.owner === ownerUid,
    save,
  };
}

export function canonicalDistrict(district: string): string {
  const normalized = district.trim().toLowerCase();
  return (
    (
      {
        cumilla: "comilla",
        chattogram: "chittagong",
        barisal: "barishal",
        bogra: "bogura",
      } as Record<string, string>
    )[normalized] ?? normalized
  );
}

export function soilContextForDistrict(profile: SavedSoilProfile | null, district: string) {
  if (
    !profile ||
    canonicalDistrict(profile.result.area.district_en ?? "") !== canonicalDistrict(district)
  )
    return null;
  const { result, crop } = profile;
  return {
    area: {
      upazila_id: result.area.id,
      upazila: result.area.name_en,
      upazila_bn: result.area.name_bn,
      district: result.area.district_en,
      aez_code: result.area.aez_code,
    },
    chosen_crop: crop,
    measurements: result.profile,
    levels: result.levels,
    confidence: result.confidence,
    score: result.score,
    warnings: result.warnings,
    is_sample: result.is_sample,
    methodology_is_sample: result.methodology_is_sample ?? true,
    fallback: result.fallback,
    updated_at: result.updated_at,
    guidance:
      "Area estimates, not a field test. Missing values are unknown. Sample data and sample fertilizer rules are unverified; do not prescribe doses from them. Use the named local area when relevant and suggest DAE/SRDI verification.",
  };
}

export function soilAdvisorPrompt(profile: SavedSoilProfile, lang: "en" | "bn") {
  const { area, is_sample } = profile.result;
  const crop = profile.result.crops.find((item) => item.id === profile.crop);
  const cropName = crop ? (lang === "bn" ? crop.name_bn : crop.name_en) : profile.crop;
  return lang === "bn"
    ? `${area.name_bn}, ${area.district_bn} এলাকার মাটির সারাংশ দেখে ${cropName} চাষের জন্য কী করব? ${is_sample ? "তথ্য নমুনা ও যাচাই করা নয়। " : "এটি এলাকার আনুমানিক তথ্য। "}কোন বিষয়গুলো স্থানীয় কৃষি কর্মকর্তার কাছে যাচাই করব?`
    : `Using my soil summary for ${area.name_en}, ${area.district_en}, what should I consider for growing ${cropName}? ${is_sample ? "The data is an unverified sample. " : "These are area estimates. "}What should I verify with my local agriculture officer?`;
}
