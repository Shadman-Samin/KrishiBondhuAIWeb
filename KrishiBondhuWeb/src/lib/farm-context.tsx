import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DISTRICTS } from "@/lib/weather-api";

export type FarmCrop = {
  id: string;
  name: string;
  nameBn: string;
  plantingDate?: string;
  stage?: string;
};

export type FarmProfile = {
  district: string;
  upazila: string;
  crops: FarmCrop[];
  landArea: string;
  landUnit: "acre" | "bigha";
  irrigation: string;
  storageAvailable: boolean | null;
  isDemo: boolean;
  demoLabel?: string;
};

type FarmContextValue = {
  profile: FarmProfile;
  updateProfile: (patch: Partial<FarmProfile>) => void;
  saveProfile: (profile: FarmProfile) => void;
  updateCrop: (id: string, patch: Partial<FarmCrop>) => void;
  addCrop: (crop: Omit<FarmCrop, "id">) => void;
  removeCrop: (id: string) => void;
  resetProfile: () => void;
  loadDemo: (kind: "rice" | "vegetable" | "mixed") => void;
};

const STORAGE_PREFIX = "krishibondhu_farm_profile_v1";

const emptyProfile: FarmProfile = {
  district: "",
  upazila: "",
  crops: [],
  landArea: "",
  landUnit: "acre",
  irrigation: "",
  storageAvailable: null,
  isDemo: false,
};

const demoProfiles: Record<"rice" | "vegetable" | "mixed", FarmProfile> = {
  rice: {
    district: "Comilla",
    upazila: "",
    crops: [
      {
        id: "demo-rice",
        name: "Aman Rice",
        nameBn: "আমন ধান",
        stage: "vegetative",
      },
    ],
    landArea: "2",
    landUnit: "bigha",
    irrigation: "rainfed",
    storageAvailable: false,
    isDemo: true,
    demoLabel: "Demo scenario · Rice farm",
  },
  vegetable: {
    district: "Rajshahi",
    upazila: "",
    crops: [
      {
        id: "demo-vegetable",
        name: "Tomato",
        nameBn: "টমেটো",
        stage: "fruiting",
      },
    ],
    landArea: "1",
    landUnit: "acre",
    irrigation: "irrigated",
    storageAvailable: true,
    isDemo: true,
    demoLabel: "Demo scenario · Vegetable farm",
  },
  mixed: {
    district: "Sylhet",
    upazila: "",
    crops: [
      { id: "demo-tea", name: "Tea", nameBn: "চা", stage: "vegetative" },
      { id: "demo-potato", name: "Potato", nameBn: "আলু", stage: "flowering" },
    ],
    landArea: "3",
    landUnit: "acre",
    irrigation: "mixed",
    storageAvailable: true,
    isDemo: true,
    demoLabel: "Demo scenario · Mixed crop farm",
  },
};

function isFarmProfile(value: unknown): value is FarmProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Partial<FarmProfile>;
  return typeof profile.district === "string" && Array.isArray(profile.crops);
}

function readProfile(key: string, fallback = emptyProfile): FarmProfile {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isFarmProfile(parsed)) return fallback;
    return {
      ...emptyProfile,
      ...parsed,
      district: parsed.district,
      upazila: typeof parsed.upazila === "string" ? parsed.upazila : "",
      landArea: typeof parsed.landArea === "string" ? parsed.landArea : "",
      landUnit: parsed.landUnit === "bigha" ? "bigha" : "acre",
      irrigation: typeof parsed.irrigation === "string" ? parsed.irrigation : "",
      storageAvailable:
        typeof parsed.storageAvailable === "boolean" ? parsed.storageAvailable : null,
      isDemo: parsed.isDemo === true,
      crops: parsed.crops.filter((crop): crop is FarmCrop =>
        Boolean(
          crop &&
          typeof crop.id === "string" &&
          typeof crop.name === "string" &&
          typeof crop.nameBn === "string",
        ),
      ),
    };
  } catch {
    return fallback;
  }
}

export function FarmProvider({
  ownerKey,
  demoProfile,
  children,
}: {
  ownerKey: string;
  demoProfile?: "rice" | "vegetable" | "mixed";
  children: ReactNode;
}) {
  const storageKey = `${STORAGE_PREFIX}:${ownerKey}`;
  const initialProfile = demoProfile ? demoProfiles[demoProfile] : emptyProfile;
  const [profile, setProfile] = useState<FarmProfile>(() =>
    readProfile(storageKey, initialProfile),
  );

  useEffect(() => {
    setProfile(readProfile(storageKey, initialProfile));
  }, [storageKey, demoProfile, initialProfile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(profile));
    } catch {
      // Local persistence is best effort for the demo.
    }
  }, [profile, storageKey]);

  const value = useMemo<FarmContextValue>(() => {
    const updateProfile = (patch: Partial<FarmProfile>) => {
      setProfile((current) => ({ ...current, ...patch, isDemo: current.isDemo }));
    };

    return {
      profile,
      updateProfile,
      saveProfile: (next) => {
        const saved = { ...next, isDemo: profile.isDemo };
        window.localStorage.setItem(storageKey, JSON.stringify(saved));
        setProfile(saved);
      },
      updateCrop: (id, patch) => {
        setProfile((current) => ({
          ...current,
          crops: current.crops.map((crop) => (crop.id === id ? { ...crop, ...patch } : crop)),
        }));
      },
      addCrop: (crop) => {
        setProfile((current) => ({
          ...current,
          crops: [
            ...current.crops,
            { ...crop, id: `crop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
          ],
        }));
      },
      removeCrop: (id) =>
        setProfile((current) => ({
          ...current,
          crops: current.crops.filter((crop) => crop.id !== id),
        })),
      resetProfile: () => setProfile(emptyProfile),
      loadDemo: (kind) =>
        setProfile({
          ...demoProfiles[kind],
          crops: demoProfiles[kind].crops.map((crop) => ({ ...crop })),
        }),
    };
  }, [profile, storageKey]);

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

const FarmContext = createContext<FarmContextValue | null>(null);

// A context hook belongs beside its provider; Vite's refresh rule treats this export specially.
// eslint-disable-next-line react-refresh/only-export-components
export function useFarm() {
  const context = useContext(FarmContext);
  if (!context) throw new Error("useFarm must be used inside <FarmProvider>");
  return context;
}

export { DISTRICTS };
