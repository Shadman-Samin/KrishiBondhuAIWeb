import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { useFarm, DISTRICTS } from "@/lib/farm-context";
import { CROPS } from "@/data/crops";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { MapPin, RotateCcw, ShieldCheck, Sprout, Trash2 } from "lucide-react";

const STAGES = ["seedling", "vegetative", "flowering", "fruiting", "harvest"] as const;

const controlClassName =
  "h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-sm";

export function FarmProfilePanel() {
  const { t } = useLang();
  const { profile, updateProfile, updateCrop, addCrop, removeCrop, resetProfile, loadDemo } =
    useFarm();
  const [newCrop, setNewCrop] = useState("");

  function addSelectedCrop() {
    const name = newCrop.trim();
    if (!name) return;
    const crop = CROPS.find((item) => item.name.toLowerCase() === name.toLowerCase());
    addCrop({ name: crop?.name ?? name, nameBn: crop?.nameBn ?? name });
    setNewCrop("");
  }

  return (
    <Card id="farm-profile" className="scroll-mt-6 overflow-hidden">
      <header className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
            <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            {t("Your farm profile", "আপনার খামারের প্রোফাইল")}
          </h2>
          <CardDescription className="mt-2 max-w-2xl leading-relaxed">
            {t(
              "Add only what you know. Missing crop stage and measurements stay unknown until you provide them.",
              "আপনি যা জানেন শুধু সেটিই যোগ করুন। না জানা ফসলের ধাপ ও পরিমাপ আপনি না দেওয়া পর্যন্ত অজানা থাকবে।",
            )}
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-11 shrink-0 self-start rounded-xl px-3 text-sm"
          onClick={resetProfile}
          aria-label={t("Reset farm profile", "খামারের প্রোফাইল রিসেট করুন")}
        >
          <RotateCcw aria-hidden="true" />
          {t("Reset profile", "প্রোফাইল রিসেট")}
        </Button>
      </header>

      <CardContent className="space-y-6 px-5 pb-5 sm:px-6 sm:pb-6">
        {profile.isDemo && (
          <div
            role="status"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200"
          >
            <strong>{t("DEMO DATA", "ডেমো তথ্য")}</strong> · {profile.demoLabel}
          </div>
        )}

        <fieldset className="min-w-0 space-y-4 rounded-2xl border border-border bg-muted/20 p-4 sm:p-5">
          <legend className="px-2 text-sm font-semibold text-foreground">
            {t("Location", "অবস্থান")}
          </legend>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="min-w-0 space-y-2 text-sm">
              <span className="font-medium">{t("District", "জেলা")}</span>
              <input
                list="farm-district-options"
                value={profile.district}
                onChange={(event) => updateProfile({ district: event.target.value })}
                placeholder={t("Enter your district", "আপনার জেলার নাম লিখুন")}
                className={controlClassName}
                autoComplete="address-level1"
                aria-describedby="farm-district-hint"
              />
              <datalist id="farm-district-options">
                {DISTRICTS.map((district) => (
                  <option key={district.name} value={district.name} />
                ))}
              </datalist>
              <span
                id="farm-district-hint"
                className="block text-xs leading-relaxed text-muted-foreground"
              >
                {t(
                  "Suggestions include districts with weather lookup support.",
                  "পরামর্শে আবহাওয়া তথ্য-সমর্থিত জেলা রয়েছে।",
                )}
              </span>
            </label>
            <label className="min-w-0 space-y-2 text-sm">
              <span className="font-medium">{t("Upazila (optional)", "উপজেলা (ঐচ্ছিক)")}</span>
              <input
                value={profile.upazila}
                onChange={(event) => updateProfile({ upazila: event.target.value })}
                placeholder={t("Enter upazila", "উপজেলার নাম লিখুন")}
                className={controlClassName}
                autoComplete="address-level2"
              />
            </label>
          </div>
        </fieldset>

        <fieldset className="min-w-0 space-y-4 rounded-2xl border border-border bg-muted/20 p-4 sm:p-5">
          <legend className="px-2 text-sm font-semibold text-foreground">
            {t("Farm conditions", "খামারের অবস্থা")}
          </legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="min-w-0 space-y-2 text-sm">
              <span className="font-medium">
                {t("Land area (optional)", "জমির পরিমাণ (ঐচ্ছিক)")}
              </span>
              <div className="flex min-w-0 gap-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={profile.landArea}
                  onChange={(event) => updateProfile({ landArea: event.target.value })}
                  placeholder="—"
                  className={`${controlClassName} flex-1`}
                  inputMode="decimal"
                />
                <select
                  value={profile.landUnit}
                  onChange={(event) =>
                    updateProfile({ landUnit: event.target.value as "acre" | "bigha" })
                  }
                  className="h-11 min-w-24 rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-sm"
                  aria-label={t("Land area unit", "জমির একক")}
                >
                  <option value="acre">{t("acre", "একর")}</option>
                  <option value="bigha">{t("bigha", "বিঘা")}</option>
                </select>
              </div>
            </label>
            <label className="min-w-0 space-y-2 text-sm">
              <span className="font-medium">{t("Irrigation (optional)", "সেচ (ঐচ্ছিক)")}</span>
              <select
                value={profile.irrigation}
                onChange={(event) => updateProfile({ irrigation: event.target.value })}
                className={controlClassName}
              >
                <option value="">{t("Unknown", "অজানা")}</option>
                <option value="rainfed">{t("Rainfed", "বৃষ্টিনির্ভর")}</option>
                <option value="irrigated">{t("Irrigated", "সেচযুক্ত")}</option>
                <option value="mixed">{t("Mixed", "মিশ্র")}</option>
              </select>
            </label>
            <label className="min-w-0 space-y-2 text-sm sm:col-span-2 lg:col-span-1">
              <span className="font-medium">{t("Storage available?", "সংরক্ষণ সুবিধা আছে?")}</span>
              <select
                value={profile.storageAvailable === null ? "" : String(profile.storageAvailable)}
                onChange={(event) =>
                  updateProfile({
                    storageAvailable:
                      event.target.value === "" ? null : event.target.value === "true",
                  })
                }
                className={controlClassName}
              >
                <option value="">{t("Unknown", "অজানা")}</option>
                <option value="true">{t("Yes", "হ্যাঁ")}</option>
                <option value="false">{t("No", "না")}</option>
              </select>
            </label>
          </div>
        </fieldset>

        <section className="space-y-4" aria-labelledby="farm-crops-heading">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 id="farm-crops-heading" className="flex items-center gap-2 text-sm font-semibold">
              <Sprout className="h-4 w-4 text-primary" aria-hidden="true" />
              {t("Active crops", "সক্রিয় ফসল")}
            </h3>
            <div className="flex w-full gap-2 sm:w-auto">
              <input
                list="farm-crop-options"
                value={newCrop}
                onChange={(event) => setNewCrop(event.target.value)}
                placeholder={t("Crop name", "ফসলের নাম")}
                className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-52 sm:flex-none sm:text-sm"
                aria-label={t("Crop name", "ফসলের নাম")}
              />
              <datalist id="farm-crop-options">
                {CROPS.map((crop) => (
                  <option key={crop.name} value={crop.name}>
                    {crop.nameBn}
                  </option>
                ))}
              </datalist>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-11 shrink-0 rounded-xl px-3 text-sm"
                onClick={addSelectedCrop}
                disabled={!newCrop.trim()}
              >
                {t("Add crop", "ফসল যোগ")}
              </Button>
            </div>
          </div>

          {profile.crops.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5 text-sm leading-relaxed text-muted-foreground">
              {t(
                "No active crops added. The brief will not assume a crop or growth stage.",
                "সক্রিয় ফসল যোগ করা হয়নি। ব্রিফ কোনো ফসল বা বৃদ্ধির ধাপ অনুমান করবে না।",
              )}
            </p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {profile.crops.map((crop) => (
                <article
                  key={crop.id}
                  className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
                  aria-label={t(`${crop.name} profile`, `${crop.nameBn} প্রোফাইল`)}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="min-w-0 text-sm font-semibold">{t(crop.name, crop.nameBn)}</h4>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-11 shrink-0 rounded-xl px-3 text-sm text-muted-foreground hover:text-destructive"
                      onClick={() => removeCrop(crop.id)}
                      aria-label={t(`Remove ${crop.name}`, `${crop.nameBn} সরান`)}
                    >
                      <Trash2 aria-hidden="true" />
                      {t("Remove", "সরান")}
                    </Button>
                  </div>
                  <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 space-y-2 text-xs text-muted-foreground">
                      <span>{t("Planting date", "রোপণের তারিখ")}</span>
                      <input
                        type="date"
                        value={crop.plantingDate ?? ""}
                        onChange={(event) =>
                          updateCrop(crop.id, {
                            plantingDate: event.target.value || undefined,
                            stage: event.target.value ? undefined : crop.stage,
                          })
                        }
                        className={`${controlClassName} text-foreground`}
                      />
                    </label>
                    <label className="min-w-0 space-y-2 text-xs text-muted-foreground">
                      <span>{t("Stage if date unknown", "তারিখ অজানা হলে ধাপ")}</span>
                      <select
                        value={crop.plantingDate ? "" : (crop.stage ?? "")}
                        onChange={(event) =>
                          updateCrop(crop.id, {
                            plantingDate: undefined,
                            stage: event.target.value || undefined,
                          })
                        }
                        className={`${controlClassName} text-foreground`}
                      >
                        <option value="">{t("Unknown", "অজানা")}</option>
                        {STAGES.map((stage) => (
                          <option key={stage} value={stage}>
                            {t(
                              stage,
                              (
                                {
                                  seedling: "চারা",
                                  vegetative: "বৃদ্ধি",
                                  flowering: "ফুল",
                                  fruiting: "ফল/শীষ",
                                  harvest: "ফসল কাটা",
                                } as const
                              )[stage],
                            )}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section
          aria-labelledby="farm-demo-heading"
          className="grid gap-4 rounded-2xl border border-dashed border-border bg-muted/20 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5"
        >
          <div className="min-w-0">
            <h3 id="farm-demo-heading" className="text-sm font-semibold">
              {t("Try a demo farm", "নমুনা খামার দেখুন")}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t(
                "Loading a demo replaces the profile saved in this browser. Its demo label stays visible until you reset the profile.",
                "ডেমো লোড করলে এই ব্রাউজারে সংরক্ষিত বর্তমান প্রোফাইলটি বদলে যাবে। প্রোফাইল রিসেট না করা পর্যন্ত ডেমো চিহ্ন দেখা যাবে।",
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 rounded-xl px-3 text-sm"
              onClick={() => loadDemo("rice")}
            >
              {t("Rice farm · Demo", "ধানের খামার · ডেমো")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 rounded-xl px-3 text-sm"
              onClick={() => loadDemo("vegetable")}
            >
              {t("Vegetable farm · Demo", "সবজির খামার · ডেমো")}
            </Button>
            {profile.isDemo && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-11 rounded-xl px-3 text-sm"
                onClick={resetProfile}
              >
                {t("Clear demo", "ডেমো মুছুন")}
              </Button>
            )}
          </div>
        </section>

        <p className="flex items-start gap-2 rounded-xl bg-muted/40 px-3 py-3 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            {t(
              "Your profile is saved in this browser. The selected district is used to fetch weather from OpenWeather; other profile fields stay here.",
              "আপনার প্রোফাইল এই ব্রাউজারেই সংরক্ষিত থাকে। নির্বাচিত জেলার অবস্থান ব্যবহার করে OpenWeather থেকে আবহাওয়ার তথ্য আনা হয়; অন্য প্রোফাইলের তথ্য এখানেই থাকে।",
            )}
          </span>
        </p>
      </CardContent>
    </Card>
  );
}
