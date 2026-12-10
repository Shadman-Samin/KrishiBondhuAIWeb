import { Link } from "@tanstack/react-router";
import { ArrowRight, MapPin, Sprout } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";
import { useSoilProfile } from "@/lib/soil-profile";

export function SoilSummary() {
  const { user } = useAuth();
  const { t, lang } = useLang();
  const { profile } = useSoilProfile(user?.uid ?? null);
  const result = profile?.result;
  return (
    <section
      className="rounded-2xl border border-primary/25 bg-card p-5"
      aria-label={t("Your soil summary", "আপনার মাটির সারাংশ")}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Sprout className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display font-semibold">
              {t("Your soil, at a glance", "এক নজরে আপনার মাটি")}
            </h2>
            {result ? (
              <>
                <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(result.area.name_en, result.area.name_bn)},{" "}
                  {t(result.area.district_en ?? "", result.area.district_bn ?? "")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("Estimated for your area", "আপনার এলাকার আনুমানিক তথ্য")} ·{" "}
                  {t("Confidence", "নির্ভরযোগ্যতা")}:{" "}
                  {result.confidence.level === "high"
                    ? t("High", "উচ্চ")
                    : result.confidence.level === "medium"
                      ? t("Medium", "মাঝারি")
                      : t("Low", "কম")}
                  {result.confidence.your_test &&
                    t(" · High for your tested values", " · পরীক্ষিত মানে আস্থা বেশি")}
                  {result.is_sample && t(" · Unverified sample", " · যাচাই না করা নমুনা")}
                  {result.methodology_is_sample &&
                    t(" · Sample rating rules", " · মূল্যায়নের নিয়ম নমুনাভিত্তিক")}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {t(
                  "Choose your area to learn about your soil.",
                  "মাটির খবর জানতে আপনার এলাকা বাছুন।",
                )}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4">
          {result && result.score !== null && (
            <p className="text-2xl font-semibold tabular-nums text-primary">
              {result.score.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
              <span className="text-sm text-muted-foreground">
                /{(100).toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
              </span>
            </p>
          )}
          <Link
            to="/dashboard/soil"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary/15 px-4 py-2 text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-primary"
          >
            {t("View soil", "মাটির তথ্য দেখুন")}{" "}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
