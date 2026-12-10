import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CloudSun, ScanLine, Sprout, Store } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useFarm } from "@/lib/farm-context";
import { buildFarmBrief } from "@/lib/farm-brief";
import { useLang } from "@/lib/i18n";
import { fetchMarketEvidence } from "@/lib/market-api";
import { fetchWeatherByDistrict, resolveDistrict } from "@/lib/weather-api";
import { listScans, scanLabel } from "@/lib/scan-store";

const ICONS = { profile: Sprout, scan: ScanLine, market: Store, weather: CloudSun };

function evidenceDate(value: string | undefined, lang: "en" | "bn") {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-BD", {
    dateStyle: "medium",
    timeZone: "Asia/Dhaka",
  }).format(date);
}

export function TodaysBrief() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const { profile } = useFarm();
  const district = resolveDistrict(profile.district);
  const weather = useQuery({
    queryKey: ["farm-brief-weather", district?.name],
    queryFn: () => fetchWeatherByDistrict(district!.name),
    enabled: Boolean(district),
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  const market = useQuery({
    queryKey: ["market-evidence"],
    queryFn: fetchMarketEvidence,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const scans = useQuery({
    queryKey: ["farm-brief-scans", user?.uid],
    queryFn: () => listScans(user!.uid),
    enabled: Boolean(user?.uid),
    staleTime: 0,
    retry: false,
  });
  const scan = scans.data?.[0];
  const actions = buildFarmBrief({
    profile,
    market: market.data,
    scan: scan && { createdAt: scan.createdAt, label: scanLabel(scan) },
    weather: weather.data,
    weatherSupported: Boolean(district),
  });
  const isLoading = market.isLoading || scans.isLoading || weather.isLoading;

  return (
    <section
      className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#121E16]/50 md:p-6"
      aria-labelledby="todays-brief-heading"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {t("Farm intelligence", "খামার তথ্য")}
          </div>
          <h2 id="todays-brief-heading" className="mt-1 text-xl font-semibold font-display">
            {t("Today's brief", "আজকের সংক্ষিপ্ত তথ্য")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "Prioritized evidence checks for your next decision.",
              "পরবর্তী সিদ্ধান্তের জন্য অগ্রাধিকারভিত্তিক তথ্য যাচাই।",
            )}
          </p>
        </div>
        {profile.isDemo && (
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-200">
            {t("DEMO SCENARIO", "ডেমো পরিস্থিতি")}
          </span>
        )}
      </div>
      {isLoading ? (
        <p role="status" className="py-6 text-sm text-muted-foreground">
          {t("Checking available evidence…", "উপলব্ধ তথ্য যাচাই হচ্ছে…")}
        </p>
      ) : (
        <ol className="grid gap-3 lg:grid-cols-3">
          {actions.map((action) => {
            const Icon = ICONS[action.id];
            const state =
              action.state === "needs_review"
                ? t("Needs review", "যাচাই প্রয়োজন")
                : action.state === "unknown"
                  ? t("Unknown", "অজানা")
                  : t("Monitor", "পর্যবেক্ষণ করুন");
            return (
              <li
                key={action.id}
                className="flex flex-col rounded-xl border border-border bg-background/70 p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-primary">
                    {t("Priority", "অগ্রাধিকার")}{" "}
                    {new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-BD").format(
                      action.priority,
                    )}
                  </span>
                  <span>{state}</span>
                </div>
                <h3 className="flex gap-2 text-sm font-semibold">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  {action.title[lang]}
                </h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed">{action.reason[lang]}</p>
                <details className="mt-4 rounded-lg bg-muted/40 p-3 text-xs">
                  <summary className="cursor-pointer font-semibold">
                    {t("Evidence and limitations", "তথ্য ও সীমাবদ্ধতা")}
                  </summary>
                  <div className="mt-2 space-y-2 text-muted-foreground">
                    <p>
                      {t("Source", "উৎস")}:{" "}
                      {action.evidence.url ? (
                        <a
                          href={action.evidence.url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          {action.evidence.source}
                        </a>
                      ) : (
                        action.evidence.source
                      )}
                    </p>
                    {action.evidence.value && <p>{action.evidence.value}</p>}
                    <p>
                      {t("Date", "তারিখ")}:{" "}
                      {evidenceDate(action.evidence.date, lang) ??
                        t("Unknown / not supplied", "অজানা / দেওয়া হয়নি")}
                    </p>
                    <p>{action.limitation[lang]}</p>
                  </div>
                </details>
                <Link
                  to={action.href}
                  hash={action.id === "profile" ? "farm-profile" : undefined}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  {t("Open details", "বিস্তারিত দেখুন")}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        {t(
          "Priorities identify evidence to review; they are not crop-risk scores or treatment instructions.",
          "অগ্রাধিকার যাচাইয়ের তথ্য চিহ্নিত করে; এগুলো ফসলের ঝুঁকি স্কোর বা চিকিৎসার নির্দেশ নয়।",
        )}
      </p>
    </section>
  );
}
