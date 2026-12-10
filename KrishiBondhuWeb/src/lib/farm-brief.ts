import type { FarmProfile } from "./farm-context";
import { freshnessFor, type NormalizedMarket } from "./market-intelligence";

type Text = { en: string; bn: string };
type BriefPath =
  | "/dashboard"
  | "/dashboard/disease"
  | "/dashboard/marketplace"
  | "/dashboard/weather";

function isoDate(value: number): string | undefined {
  const date = new Date(value);
  return value > 0 && Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

export type BriefAction = {
  id: "profile" | "scan" | "market" | "weather";
  priority: number;
  state: "needs_review" | "unknown" | "monitor";
  title: Text;
  reason: Text;
  evidence: { source: string; date?: string; value?: string; url?: string };
  limitation: Text;
  href: BriefPath;
};

export type FarmBriefInput = {
  profile: FarmProfile;
  market?: NormalizedMarket;
  scan?: { createdAt: number; label: Text };
  weather?: {
    temp: number;
    humidity: number;
    observedAt?: number;
    fetchedAt?: number;
    retrievedAt?: number;
  };
  weatherSupported: boolean;
  now?: Date;
};

/** Evidence-review rules only; these priorities are not agronomic risk scores. */
export function buildFarmBrief(input: FarmBriefInput): BriefAction[] {
  const { profile, market, scan, weather } = input;
  const actions: BriefAction[] = [];
  const crop = profile.crops[0];
  if (
    !profile.district.trim() ||
    !crop ||
    profile.crops.some((item) => !item.stage && !item.plantingDate)
  ) {
    actions.push({
      id: "profile",
      priority: 10,
      state: "unknown",
      href: "/dashboard",
      title: { en: "Complete the missing farm context", bn: "খামারের অনুপস্থিত তথ্য যোগ করুন" },
      reason: {
        en: "District, crop or growth stage is missing; relevant field guidance cannot be selected.",
        bn: "জেলা, ফসল বা বৃদ্ধির ধাপ অনুপস্থিত; প্রাসঙ্গিক ক্ষেতের পরামর্শ বাছাই করা যাচ্ছে না।",
      },
      evidence: { source: "Farm profile", value: crop?.name },
      limitation: {
        en: "Profile values are entered by you. No planting date or stage is guessed.",
        bn: "প্রোফাইলের তথ্য আপনার দেওয়া। রোপণের তারিখ বা ধাপ অনুমান করা হয় না।",
      },
    });
  }

  actions.push(
    scan
      ? {
          id: "scan",
          priority: 20,
          state: "needs_review",
          href: "/dashboard/disease",
          title: {
            en: "Review the saved crop observation",
            bn: "সংরক্ষিত ফসল পর্যবেক্ষণ যাচাই করুন",
          },
          reason: {
            en: `Saved result: ${scan.label.en}. Check the image and seek local confirmation before treatment.`,
            bn: `সংরক্ষিত ফল: ${scan.label.bn}। চিকিৎসার আগে ছবি দেখুন ও স্থানীয়ভাবে নিশ্চিত করুন।`,
          },
          evidence: {
            source: "Saved model output",
            date: isoDate(scan.createdAt),
          },
          limitation: {
            en: "This is an earlier model observation, not a current diagnosis. Saved scans are not linked to a profile crop or field.",
            bn: "এটি আগের মডেল পর্যবেক্ষণ, বর্তমান রোগ নির্ণয় নয়। সংরক্ষিত স্ক্যান প্রোফাইলের ফসল বা ক্ষেতের সাথে যুক্ত নয়।",
          },
        }
      : {
          id: "scan",
          priority: 50,
          state: "unknown",
          href: "/dashboard/disease",
          title: {
            en: "Add an observation if symptoms appear",
            bn: "লক্ষণ দেখা দিলে পর্যবেক্ষণ যোগ করুন",
          },
          reason: {
            en: "No saved scan is available to review in this browser.",
            bn: "এই ব্রাউজারে যাচাই করার মতো সংরক্ষিত স্ক্যান নেই।",
          },
          evidence: { source: "Local scan history" },
          limitation: {
            en: "No scan does not establish that a crop is healthy.",
            bn: "স্ক্যান না থাকা মানে ফসল সুস্থ বলে নিশ্চিত হওয়া নয়।",
          },
        },
  );

  const quote =
    crop &&
    market?.rows
      .filter((row) => row.crop.trim().toLowerCase() === crop.name.trim().toLowerCase())
      .sort((a, b) => (b.reportedDate ?? b.date).localeCompare(a.reportedDate ?? a.date))[0];
  const reportedDate = quote?.reportedDate;
  const quoteFreshness = freshnessFor({
    reportDate: reportedDate,
    isFallback: market?.meta.isFallback,
    isDemo: market?.meta.isDemo || quote?.isDemo,
    now: input.now,
  });
  const quoteUsable = Boolean(quote && reportedDate && quote.unit && quoteFreshness === "fresh");
  actions.push({
    id: "market",
    priority: quoteUsable ? 45 : 30,
    state: quoteUsable ? "monitor" : "needs_review",
    href: "/dashboard/marketplace",
    title: quoteUsable
      ? {
          en: "Check the quote against your selling costs",
          bn: "বিক্রির খরচের সাথে বাজারদর মিলিয়ে দেখুন",
        }
      : { en: "Verify market evidence before a sale", bn: "বিক্রির আগে বাজারের তথ্য যাচাই করুন" },
    reason: quote
      ? {
          en: `${quote.crop}: BDT ${quote.price}${quote.unit ? ` / ${quote.unit}` : " (unit unknown)"}. Location: ${quote.market ?? quote.district ?? "unknown"}; grade: ${quote.grade ?? "unknown"}.`,
          bn: `${quote.cropBn}: ৳${quote.price}${quote.unit ? ` / ${quote.unit}` : " (একক অজানা)"}। স্থান: ${quote.market ?? quote.district ?? "অজানা"}; মান: ${quote.grade ?? "অজানা"}।`,
        }
      : {
          en: "No exact profile-crop quote is available. Enter a separately verified price in the planner if needed.",
          bn: "প্রোফাইলের ফসলের হুবহু মিলযুক্ত বাজারদর নেই। প্রয়োজনে পরিকল্পনায় আলাদাভাবে যাচাই করা দাম লিখুন।",
        },
    evidence: {
      source: quote?.source ?? market?.meta.source ?? "Market service",
      date: reportedDate,
      url: quote?.sourceUrl ?? market?.meta.sourceUrl,
    },
    limitation: {
      en: !quote
        ? "No substitute commodity price is used."
        : quoteFreshness === "demo"
          ? "Simulated demo evidence; not a trading quote."
          : quoteFreshness === "snapshot"
            ? "Dated reference snapshot; no current price is established."
            : !reportedDate
              ? "Publication date is unknown; retrieval time cannot establish price freshness."
              : !quote.unit
                ? "The quote unit is unknown. Do not combine it with a quantity."
                : quoteFreshness !== "fresh"
                  ? "This quotation is delayed or stale. Confirm a current matching quote before selling."
                  : "A published quotation does not guarantee the price a buyer will pay; compare only matching units, grade and date.",
      bn: !quote
        ? "অন্য ফসলের দাম বিকল্প হিসেবে ব্যবহার করা হয় না।"
        : quoteFreshness === "demo"
          ? "অনুকৃত ডেমো তথ্য; লেনদেনের বাজারদর নয়।"
          : quoteFreshness === "snapshot"
            ? "তারিখযুক্ত রেফারেন্স স্ন্যাপশট; বর্তমান দাম নিশ্চিত নয়।"
            : !reportedDate
              ? "প্রকাশের তারিখ অজানা; তথ্য আনার সময় দিয়ে দামের সতেজতা নিশ্চিত হয় না।"
              : !quote.unit
                ? "বাজারদরের একক অজানা। পরিমাণের সাথে মেলাবেন না।"
                : quoteFreshness !== "fresh"
                  ? "বাজারদরটি পুরোনো। বিক্রির আগে বর্তমান মিলযুক্ত দর নিশ্চিত করুন।"
                  : "প্রকাশিত দর ক্রেতার দেওয়া দাম নিশ্চিত করে না; শুধু একই একক, মান ও তারিখ তুলনা করুন।",
    },
  });

  const hasWeather = weather && Number.isFinite(weather.temp) && Number.isFinite(weather.humidity);
  actions.push({
    id: "weather",
    priority: hasWeather ? 40 : 35,
    state: hasWeather ? "monitor" : "unknown",
    href: "/dashboard/weather",
    title: {
      en: "Review district weather before field work",
      bn: "মাঠের কাজের আগে জেলার আবহাওয়া দেখুন",
    },
    reason: hasWeather
      ? {
          en: `${profile.district}: ${weather.temp}°C, ${weather.humidity}% humidity in the available current-weather observation.`,
          bn: `${profile.district}: বর্তমান আবহাওয়ার উপলব্ধ পর্যবেক্ষণে ${weather.temp}°C, ${weather.humidity}% আর্দ্রতা।`,
        }
      : {
          en: input.weatherSupported
            ? "Weather could not be retrieved for this district."
            : "Add a supported district to retrieve weather.",
          bn: input.weatherSupported
            ? "এই জেলার আবহাওয়া আনা যায়নি।"
            : "আবহাওয়া পেতে সমর্থিত জেলা যোগ করুন।",
        },
    evidence: {
      source: "OpenWeather current observation",
      date: hasWeather ? isoDate(weather.observedAt ?? 0) : undefined,
      url: "https://openweathermap.org/current",
    },
    limitation: {
      en: `${weather?.observedAt ? "Date is the provider's observation time." : "Observation time is unknown; retrieval time does not establish freshness."} Conditions are for the district reference point. No crop-specific disease, irrigation or spray threshold is applied.`,
      bn: `${weather?.observedAt ? "তারিখটি আবহাওয়া প্রদানকারীর পর্যবেক্ষণের সময়।" : "পর্যবেক্ষণের সময় অজানা; তথ্য আনার সময় দিয়ে সতেজতা নিশ্চিত হয় না।"} তথ্য জেলার রেফারেন্স অবস্থানের জন্য। ফসলভিত্তিক রোগ, সেচ বা স্প্রের সীমা প্রয়োগ করা হয়নি।`,
    },
  });

  return actions
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 3)
    .map((action, index) => ({ ...action, priority: index + 1 }));
}
