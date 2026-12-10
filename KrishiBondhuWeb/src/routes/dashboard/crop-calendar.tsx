import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { CROPS, SEASONS, type Crop } from "@/data/crops";
import { Droplets, Clock, MapPin } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSoilProfile } from "@/lib/soil-profile";
import { useFarm } from "@/lib/farm-context";

export const Route = createFileRoute("/dashboard/crop-calendar")({
  validateSearch: (search: Record<string, unknown>): { crop?: string } => ({
    crop: typeof search.crop === "string" ? search.crop.slice(0, 80) : undefined,
  }),
  component: CropCalendarPage,
});

function CropCalendarPage() {
  const { t } = useLang();
  const { user } = useAuth();
  const { profile: farmProfile } = useFarm();
  const { profile: soilProfile } = useSoilProfile(user?.uid ?? null);
  const { crop: requestedCrop } = Route.useSearch();
  const [season, setSeason] = useState<string | null>(null);
  const [soilOnly, setSoilOnly] = useState(false);

  const suitable =
    soilProfile?.result.crops.filter((crop) => crop.suitability !== "possible") ?? [];
  const selected = requestedCrop
    ? CROPS.find((crop) => {
        const name = crop.name.toLowerCase();
        return (
          name === requestedCrop.toLowerCase() ||
          name.replace(/ rice$/, "") === requestedCrop.toLowerCase()
        );
      })
    : undefined;
  const filtered = CROPS.filter(
    (crop) =>
      (!season || crop.season === season) &&
      (!requestedCrop || crop.name === selected?.name) &&
      (!soilOnly ||
        suitable.some((item) => item.name_en.toLowerCase() === crop.name.toLowerCase())),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-display">{t("Crop Calendar", "ফসল তালিকা")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("Plan your planting and harvest schedule", "রোপণ ও ফসল কাটার সময়সূচি পরিকল্পনা করুন")}
        </p>
      </div>

      {soilProfile && (
        <section className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
          <h2 className="font-semibold">
            {t("Crops for your saved soil profile", "সংরক্ষিত মাটির তথ্য অনুযায়ী ফসল")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(soilProfile.result.area.name_en, soilProfile.result.area.name_bn)} ·{" "}
            {t("Estimated for your area", "আপনার এলাকার আনুমানিক তথ্য")}
            {soilProfile.result.is_sample && t(" · Unverified sample", " · যাচাই না করা নমুনা")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {soilProfile.result.crops.map((crop) => (
              <Link
                key={crop.id}
                to="/dashboard/crop-calendar"
                search={{ crop: crop.name_en }}
                className="inline-flex min-h-11 items-center rounded-xl border border-primary/20 px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
              >
                {t(crop.name_en, crop.name_bn)} ·{" "}
                {crop.suitability === "excellent"
                  ? t("Excellent", "খুব উপযোগী")
                  : crop.suitability === "good"
                    ? t("Good", "উপযোগী")
                    : t("Possible", "সম্ভাবনা আছে")}
                {crop.is_sample && t(" · Unverified sample", " · যাচাই না করা নমুনা")}
              </Link>
            ))}
          </div>
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={soilOnly}
              onChange={(event) => setSoilOnly(event.target.checked)}
              className="h-5 w-5 accent-primary"
            />
            {t("Show matching calendar crops only", "শুধু মাটির সাথে মানানসই ফসল দেখান")}
          </label>
        </section>
      )}

      <section
        className="rounded-2xl border border-border bg-card p-5"
        aria-labelledby="active-farm-crops-heading"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="active-farm-crops-heading" className="font-semibold">
              {t("Your active crops", "আপনার সক্রিয় ফসল")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {farmProfile.district
                ? t(
                    `Farm location: ${farmProfile.district}${farmProfile.upazila ? ` · ${farmProfile.upazila}` : ""}`,
                    `খামারের অবস্থান: ${farmProfile.district}${farmProfile.upazila ? ` · ${farmProfile.upazila}` : ""}`,
                  )
                : t("Farm location is not set.", "খামারের অবস্থান দেওয়া হয়নি।")}
            </p>
          </div>
          {farmProfile.isDemo && (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-200">
              {t("DEMO DATA", "ডেমো তথ্য")} · {farmProfile.demoLabel}
            </span>
          )}
        </div>
        {farmProfile.crops.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {farmProfile.crops.map((crop) => (
              <div key={crop.id} className="rounded-xl border border-border p-4">
                <div className="font-medium">{t(crop.name, crop.nameBn)}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {crop.plantingDate
                    ? t(`Planting date: ${crop.plantingDate}`, `রোপণের তারিখ: ${crop.plantingDate}`)
                    : crop.stage
                      ? t(`Growth stage: ${crop.stage}`, `বৃদ্ধির ধাপ: ${crop.stage}`)
                      : t("Growth stage unknown", "বৃদ্ধির ধাপ অজানা")}
                </div>
                <Link
                  to="/dashboard"
                  className="mt-3 inline-flex min-h-11 items-center text-sm text-primary hover:underline"
                >
                  {t("Edit farm profile", "খামারের প্রোফাইল সম্পাদনা করুন")}
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {t(
              "No active crops saved. Add your crops on the Dashboard; no growth stage will be assumed.",
              "সক্রিয় ফসল সংরক্ষণ করা হয়নি। ড্যাশবোর্ডে ফসল যোগ করুন; বৃদ্ধির ধাপ অনুমান করা হবে না।",
            )}
          </p>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          {t(
            "Calendar windows below are planning references, not a district-specific planting recommendation.",
            "নিচের ক্যালেন্ডারের সময়সীমা পরিকল্পনার তথ্য, জেলা-নির্দিষ্ট রোপণের পরামর্শ নয়।",
          )}
        </p>
      </section>

      {requestedCrop && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4 text-sm">
          <p>
            {selected
              ? t(selected.name, selected.nameBn)
              : t(
                  "A detailed calendar is not available for this crop yet. Ask your local agriculture officer about planting dates.",
                  "এই ফসলের বিস্তারিত পঞ্জিকা এখনও নেই। রোপণের সময় জানতে স্থানীয় কৃষি কর্মকর্তার সাথে কথা বলুন।",
                )}
          </p>
          <Link
            to="/dashboard/crop-calendar"
            search={{}}
            className="inline-flex min-h-11 items-center text-primary underline"
          >
            {t("Show all crops", "সব ফসল দেখান")}
          </Link>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSeason(null)}
          className={`min-h-11 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
            season === null
              ? "bg-primary text-primary-foreground"
              : "bg-accent text-muted-foreground hover:text-foreground"
          }`}
        >
          {t("All", "সব")}
        </button>
        {SEASONS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSeason(s.key)}
            className={`min-h-11 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              season === s.key
                ? "bg-primary text-primary-foreground"
                : "bg-accent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t(s.label, s.labelBn)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t("No calendar crops match these filters.", "এই বাছাই অনুযায়ী পঞ্জিকায় ফসল নেই।")}
          </p>
        )}
        {filtered.map((crop: Crop) => (
          <div
            key={crop.name}
            className="rounded-2xl border border-white/10 bg-[#121E16]/40 backdrop-blur-md shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] p-5 hover:shadow-elevated transition-shadow"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold font-display">{t(crop.name, crop.nameBn)}</h3>
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary capitalize">
                  {t(
                    crop.season,
                    crop.season === "kharif" ? "খরিফ" : crop.season === "rabi" ? "রবি" : "জায়াদ",
                  )}
                </span>
              </div>
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  crop.waterNeed === "high"
                    ? "bg-blue-50 text-blue-600"
                    : crop.waterNeed === "medium"
                      ? "bg-sky-50 text-sky-600"
                      : "bg-slate-50 text-slate-500"
                }`}
              >
                <Droplets className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {t("Plant", "রোপণ")}: {crop.plantMonth} → {t("Harvest", "ফসল")}:{" "}
                  {crop.harvestMonth}
                </span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
                <span>{t(crop.soilType, crop.soilTypeBn)}</span>
              </div>
              <div className="text-xs text-muted-foreground">{crop.duration}</div>
            </div>

            <div className="mt-3 rounded-lg bg-accent/50 p-3">
              <p className="text-xs text-muted-foreground">{t(crop.tips, crop.tipsBn)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
