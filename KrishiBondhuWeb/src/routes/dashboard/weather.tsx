import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ElementType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Crosshair,
  Droplets,
  Eye,
  Gauge,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useFarm } from "@/lib/farm-context";
import {
  DISTRICTS,
  fetchDetailedWeather,
  resolveDistrict,
  type WeatherPoint,
  type WeatherReport,
} from "@/lib/weather-api";
import type { WeatherDay } from "@/data/weather";

export const Route = createFileRoute("/dashboard/weather")({ component: WeatherPage });

const CONDITION_ICON: Record<WeatherDay["condition"], ElementType> = {
  sunny: Sun,
  cloudy: Cloud,
  rainy: CloudRain,
  stormy: CloudLightning,
  partly_cloudy: CloudSun,
};
const DESCRIPTION_BN: Record<string, string> = {
  "clear sky": "পরিষ্কার আকাশ",
  "few clouds": "অল্প মেঘ",
  "scattered clouds": "বিক্ষিপ্ত মেঘ",
  "broken clouds": "খণ্ড খণ্ড মেঘ",
  "overcast clouds": "মেঘে ঢাকা আকাশ",
  mist: "হালকা কুয়াশা",
  fog: "কুয়াশা",
  haze: "ধোঁয়াশা",
  smoke: "ধোঁয়া",
  dust: "ধুলা",
  sand: "বালু",
  "light rain": "হালকা বৃষ্টি",
  "moderate rain": "মাঝারি বৃষ্টি",
  "heavy intensity rain": "ভারী বৃষ্টি",
  "very heavy rain": "অতি ভারী বৃষ্টি",
  "extreme rain": "প্রবল বৃষ্টি",
  "light intensity drizzle": "হালকা গুঁড়ি গুঁড়ি বৃষ্টি",
  drizzle: "গুঁড়ি গুঁড়ি বৃষ্টি",
  thunderstorm: "বজ্রঝড়",
  "thunderstorm with light rain": "হালকা বৃষ্টিসহ বজ্রঝড়",
  "thunderstorm with rain": "বৃষ্টিসহ বজ্রঝড়",
  "thunderstorm with heavy rain": "ভারী বৃষ্টিসহ বজ্রঝড়",
};
const PANEL = "rounded-2xl border border-border bg-card shadow-sm";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-50";

function dateLabel(at: number | string, lang: "en" | "bn", options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-BD", {
    timeZone: "Asia/Dhaka",
    ...options,
  }).format(new Date(typeof at === "string" ? `${at}T12:00:00+06:00` : at));
}

function WeatherMetric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: ElementType;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="min-w-0 border-t border-border py-4">
      <dt className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-4 w-4" />
        {label}
      </dt>
      <dd className="mt-2 text-xl font-semibold tabular-nums">{value}</dd>
      {detail && <dd className="mt-1 text-xs text-muted-foreground">{detail}</dd>}
    </div>
  );
}

function WeatherPage() {
  const { t, lang } = useLang();
  const { profile } = useFarm();
  const [chosenDistrict, setChosenDistrict] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [gps, setGps] = useState<(WeatherPoint & { accuracy: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const gpsRequest = useRef(0);
  useEffect(
    () => () => {
      gpsRequest.current++;
    },
    [],
  );
  const farmDistrict = resolveDistrict(profile.district);
  const selectedDistrict = resolveDistrict(chosenDistrict ?? profile.district);
  const point = gps ?? selectedDistrict;
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filtered = DISTRICTS.filter((district) =>
    [
      district.name,
      district.nameBn,
      district.division,
      district.divisionBn,
      ...district.aliases,
    ].some((name) => name.toLocaleLowerCase().includes(normalizedSearch)),
  );
  const divisions = [...new Set(filtered.map((district) => district.division))];
  const weather = useQuery({
    queryKey: ["weather-details", point?.lat, point?.lon, point?.name],
    queryFn: ({ signal }) => fetchDetailedWeather(point!, signal),
    enabled: Boolean(point),
    staleTime: 10 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    retry: 1,
  });

  function selectDistrict(name: string) {
    gpsRequest.current++;
    setLocating(false);
    setChosenDistrict(name);
    setGps(null);
    setGpsError(null);
  }

  function locate() {
    const request = ++gpsRequest.current;
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError(
        t(
          "Location is unavailable in this browser. Choose a district below.",
          "এই ব্রাউজারে অবস্থান জানা যাচ্ছে না। নিচে একটি জেলা বেছে নিন।",
        ),
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== gpsRequest.current) return;
        setGps({
          name: "Your GPS location",
          nameBn: "আপনার GPS অবস্থান",
          lat: coords.latitude,
          lon: coords.longitude,
          accuracy: coords.accuracy,
        });
        setLocating(false);
      },
      (error) => {
        if (request !== gpsRequest.current) return;
        setGpsError(
          error.code === 1
            ? t(
                "Location permission was denied. You can still choose any district.",
                "অবস্থানের অনুমতি দেওয়া হয়নি। আপনি যেকোনো জেলা বেছে নিতে পারেন।",
              )
            : t(
                "Could not determine your location. Try again or select a district.",
                "আপনার অবস্থান জানা যায়নি। আবার চেষ্টা করুন অথবা জেলা বেছে নিন।",
              ),
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  return (
    <div className="weather-page mx-auto max-w-7xl space-y-6 pb-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {t("Field weather", "মাঠের আবহাওয়া")}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("Know your local sky", "আপনার এলাকার আবহাওয়া")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "All 64 districts. Current conditions and the next five days.",
              "৬৪ জেলার বর্তমান আবহাওয়া ও আগামী পাঁচ দিনের পূর্বাভাস।",
            )}
          </p>
        </div>
        <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
          {t("64 districts · 8 divisions", "৬৪ জেলা · ৮ বিভাগ")}
        </span>
      </header>

      <section className={`${PANEL} p-4 sm:p-5`} aria-labelledby="weather-location-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2
            id="weather-location-heading"
            className="flex items-center gap-2 text-sm font-semibold"
          >
            <MapPin className="h-4 w-4 text-primary" />
            {t("Choose your location", "আপনার অবস্থান বেছে নিন")}
          </h2>
          <div className="flex flex-wrap gap-2">
            {farmDistrict && (
              <button
                type="button"
                className={BUTTON}
                onClick={() => {
                  selectDistrict(farmDistrict.name);
                  setSearch("");
                }}
              >
                <MapPin className="h-4 w-4" />
                {t("My farm", "আমার খামার")} · {t(farmDistrict.name, farmDistrict.nameBn)}
              </button>
            )}
            <button type="button" className={BUTTON} onClick={locate} disabled={locating}>
              {locating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crosshair className="h-4 w-4" />
              )}
              {locating
                ? t("Locating…", "অবস্থান খোঁজা হচ্ছে…")
                : t("Use my location", "আমার অবস্থান ব্যবহার করুন")}
            </button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr]">
          <div>
            <label
              htmlFor="weather-search"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              {t("Search district or division", "জেলা বা বিভাগ খুঁজুন")}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <input
                id="weather-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("e.g. Cumilla, Cox’s Bazar…", "যেমন কুমিল্লা, কক্সবাজার…")}
                className="h-11 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="weather-district"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              {t("District", "জেলা")} · {filtered.length} {t("available", "টি পাওয়া গেছে")}
            </label>
            <select
              id="weather-district"
              value={gps ? "gps" : (selectedDistrict?.name ?? "")}
              onChange={(event) => {
                selectDistrict(event.target.value);
              }}
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="" disabled>
                {t("Select a district", "একটি জেলা বেছে নিন")}
              </option>
              {gps && (
                <option value="gps" disabled>
                  {t(gps.name, gps.nameBn)}
                </option>
              )}
              {selectedDistrict && !filtered.includes(selectedDistrict) && (
                <option value={selectedDistrict.name}>
                  {t(selectedDistrict.name, selectedDistrict.nameBn)}
                </option>
              )}
              {divisions.map((division) => (
                <optgroup
                  key={division}
                  label={t(
                    division,
                    filtered.find((district) => district.division === division)!.divisionBn,
                  )}
                >
                  {filtered
                    .filter((district) => district.division === division)
                    .map((district) => (
                      <option key={district.name} value={district.name}>
                        {t(district.name, district.nameBn)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
        {filtered.length === 0 && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {t(
              "No districts match this search. Try another spelling.",
              "এই নামে জেলা পাওয়া যায়নি। অন্য বানানে চেষ্টা করুন।",
            )}
          </p>
        )}
        {point && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">{t(point.name, point.nameBn)}</span>
              {point.division &&
                ` · ${t(point.division, point.divisionBn ?? point.division)}`} ·{" "}
              <span className="font-mono">
                {point.lat.toFixed(4)}°, {point.lon.toFixed(4)}°
              </span>
            </p>
            <p>
              {gps
                ? t(
                    `GPS accuracy ±${Math.round(gps.accuracy)} m`,
                    `GPS নির্ভুলতা ±${Math.round(gps.accuracy)} মিটার`,
                  )
                : t(
                    "District reference point · DC office",
                    "জেলার রেফারেন্স অবস্থান · জেলা প্রশাসকের কার্যালয়",
                  )}
            </p>
          </div>
        )}
        {gpsError && (
          <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">
            {gpsError}
          </p>
        )}
      </section>

      {!point && (
        <div className={`${PANEL} p-10 text-center`}>
          <MapPin className="mx-auto mb-3 h-8 w-8 text-primary" />
          <h2 className="font-semibold">
            {t("Start with your district", "আপনার জেলা দিয়ে শুরু করুন")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "Select any of Bangladesh’s 64 districts, or use GPS for your location.",
              "বাংলাদেশের যেকোনো জেলা বেছে নিন অথবা আপনার অবস্থানের জন্য GPS ব্যবহার করুন।",
            )}
          </p>
        </div>
      )}
      {point && weather.isPending && (
        <div
          role="status"
          aria-live="polite"
          className={`${PANEL} space-y-4 p-6 motion-safe:animate-pulse`}
        >
          <p className="text-sm text-muted-foreground">
            {t(`Loading weather for ${point.name}…`, `${point.nameBn} এলাকার আবহাওয়া লোড হচ্ছে…`)}
          </p>
          <div className="h-20 w-48 rounded-xl bg-muted" />
          <div className="h-32 rounded-xl bg-muted" />
        </div>
      )}
      {point && weather.isError && (
        <div role="alert" className={`${PANEL} flex items-start gap-3 border-amber-500/30 p-5`}>
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <h2 className="font-semibold">
              {t("Weather update unavailable", "আবহাওয়ার তথ্য পাওয়া যাচ্ছে না")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t(
                weather.data
                  ? "Refresh failed. Showing the last retrieved weather below; check the observation and forecast dates."
                  : "We could not load weather for this location. Please try again.",
                weather.data
                  ? "হালনাগাদ করা যায়নি। নিচে আগের তথ্য দেখানো হচ্ছে; পর্যবেক্ষণ ও পূর্বাভাসের তারিখ দেখুন।"
                  : "এই অবস্থানের আবহাওয়া লোড করা যায়নি। আবার চেষ্টা করুন।",
              )}
            </p>
            <button
              type="button"
              className={`${BUTTON} mt-3`}
              disabled={weather.isFetching}
              onClick={() => void weather.refetch()}
            >
              <RefreshCw className="h-4 w-4" />
              {t("Try again", "আবার চেষ্টা করুন")}
            </button>
          </div>
        </div>
      )}
      {point && weather.data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p>
              {t("Retrieved", "তথ্য আনা হয়েছে")}{" "}
              {dateLabel(weather.data.fetchedAt, lang, { dateStyle: "medium", timeStyle: "short" })}{" "}
              · {t("Bangladesh time (UTC+6)", "বাংলাদেশ সময় (UTC+৬)")}
            </p>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              disabled={weather.isFetching}
              onClick={() => void weather.refetch()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weather.isFetching ? "animate-spin" : ""}`} />
              {t("Refresh", "হালনাগাদ করুন")}
            </button>
          </div>
          <WeatherDetails report={weather.data} />
        </>
      )}
      <footer className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
        <p className="max-w-3xl">
          {t(
            "Forecasts represent the selected coordinate, not every field in a district. GPS improves location targeting; it does not guarantee field-level weather accuracy. Check local conditions before farm operations.",
            "পূর্বাভাস নির্বাচিত অবস্থানের জন্য, জেলার প্রতিটি জমির জন্য নয়। GPS অবস্থান নির্দিষ্ট করে; জমির আবহাওয়ার নির্ভুলতা নিশ্চিত করে না। কৃষিকাজের আগে স্থানীয় পরিস্থিতি যাচাই করুন।",
          )}
        </p>
        <a
          href="https://openweathermap.org/forecast5"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
        >
          OpenWeather <ArrowUpRight className="h-3 w-3" />
        </a>
      </footer>
    </div>
  );
}

function WeatherDetails({ report }: { report: WeatherReport }) {
  const { t, lang } = useLang();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeDay = report.forecast.find((day) => day.date === selectedDate) ?? report.forecast[0];
  const slots = activeDay
    ? report.slots.filter((slot) => slot.at >= activeDay.from && slot.at <= activeDay.to)
    : [];
  const current = report.current;
  const Icon = current ? CONDITION_ICON[current.condition] : Cloud;
  const windDirections =
    lang === "bn"
      ? [
          "উত্তর",
          "উত্তর-পূর্ব",
          "পূর্ব",
          "দক্ষিণ-পূর্ব",
          "দক্ষিণ",
          "দক্ষিণ-পশ্চিম",
          "পশ্চিম",
          "উত্তর-পশ্চিম",
        ]
      : ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const number = (value: number | null | undefined, unit = "", digits = 0) =>
    value == null
      ? t("Unavailable", "পাওয়া যায়নি")
      : `${new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: digits }).format(value)}${unit}`;
  const time = (value: number | null) =>
    value
      ? dateLabel(value, lang, { hour: "numeric", minute: "2-digit" })
      : t("Unavailable", "পাওয়া যায়নি");
  const description = (value: string) =>
    lang === "bn" ? (DESCRIPTION_BN[value.toLowerCase()] ?? value) : value;

  return (
    <div className="space-y-6">
      {current ? (
        <section className={`${PANEL} overflow-hidden`} aria-labelledby="current-weather-heading">
          <div className="grid lg:grid-cols-[1fr_1.2fr]">
            <div className="relative flex flex-col justify-between overflow-hidden bg-primary/[0.06] p-6 sm:p-8">
              <div className="pointer-events-none absolute -right-8 -top-10 h-56 w-56 rounded-full border-[24px] border-primary/[0.04]" />
              <div className="relative">
                <h2 id="current-weather-heading" className="text-sm font-semibold text-primary">
                  {t("Latest observation", "সর্বশেষ পর্যবেক্ষণ")}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t(report.location.name, report.location.nameBn)}
                </p>
              </div>
              <div className="relative my-7 flex items-center justify-between gap-4">
                <div className="font-display text-7xl font-semibold tracking-tighter tabular-nums sm:text-8xl">
                  {number(current.temp, "°", 1)}
                  <span className="ml-1 text-2xl text-muted-foreground">C</span>
                </div>
                <Icon
                  className="h-16 w-16 shrink-0 text-primary sm:h-20 sm:w-20"
                  strokeWidth={1.25}
                />
              </div>
              <div>
                <p className="text-lg font-medium capitalize">{description(current.description)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("Feels like", "অনুভূত তাপমাত্রা")} {number(current.feelsLike, "°C", 1)}
                </p>
                <p className="mt-5 border-t border-primary/10 pt-3 text-xs text-muted-foreground">
                  {t("Observation", "পর্যবেক্ষণ")} ·{" "}
                  {dateLabel(current.observedAt, lang, { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-5 px-5 py-3 sm:grid-cols-3 sm:gap-x-6 sm:px-7">
              <WeatherMetric
                icon={Droplets}
                label={t("Humidity", "আর্দ্রতা")}
                value={number(current.humidity, "%")}
              />
              <WeatherMetric
                icon={Wind}
                label={t("Wind", "বাতাস")}
                value={number(current.wind, " km/h", 1)}
                detail={
                  current.windDeg != null
                    ? `${windDirections[Math.round(current.windDeg / 45) % 8]} · ${number(current.windDeg, "°")}`
                    : undefined
                }
              />
              <WeatherMetric
                icon={Wind}
                label={t("Wind gust", "দমকা বাতাস")}
                value={number(current.gust, " km/h", 1)}
              />
              <WeatherMetric
                icon={Eye}
                label={t("Visibility", "দৃশ্যমানতা")}
                value={number(current.visibility, " km", 1)}
              />
              <WeatherMetric
                icon={Gauge}
                label={t("Pressure", "বায়ুচাপ")}
                value={number(current.pressure, " hPa")}
              />
              <WeatherMetric
                icon={Cloud}
                label={t("Cloud cover", "মেঘের পরিমাণ")}
                value={number(current.cloudCover, "%")}
              />
              <WeatherMetric
                icon={Sunrise}
                label={t("Sunrise", "সূর্যোদয়")}
                value={time(current.sunrise)}
              />
              <WeatherMetric
                icon={Sunset}
                label={t("Sunset", "সূর্যাস্ত")}
                value={time(current.sunset)}
              />
            </dl>
          </div>
        </section>
      ) : (
        <p
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"
        >
          {t(
            "Current observations are unavailable. The forecast below is still available.",
            "বর্তমান পর্যবেক্ষণ পাওয়া যাচ্ছে না। নিচে পূর্বাভাস দেখা যাচ্ছে।",
          )}
        </p>
      )}

      {report.forecast.length > 0 ? (
        <>
          <section aria-labelledby="daily-weather-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <h2 id="daily-weather-heading" className="font-display text-xl font-semibold">
                {t("Five-day outlook", "পাঁচ দিনের পূর্বাভাস")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t(
                  "Select a day for three-hour details",
                  "তিন ঘণ্টার বিস্তারিত দেখতে দিন বেছে নিন",
                )}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {report.forecast.map((day) => {
                const DayIcon = CONDITION_ICON[day.condition];
                const selected = day.date === activeDay?.date;
                return (
                  <button
                    type="button"
                    key={day.date}
                    aria-pressed={selected}
                    onClick={() => setSelectedDate(day.date)}
                    className={`rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-primary bg-primary/[0.07]" : "border-border bg-card hover:border-primary/50"}`}
                  >
                    <span className="text-sm font-semibold">
                      {dateLabel(day.date, lang, { weekday: "short" })}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {dateLabel(day.date, lang, { month: "short", day: "numeric" })}
                    </span>
                    <div className="my-4 flex items-center justify-between gap-2">
                      <DayIcon className="h-7 w-7 text-primary" strokeWidth={1.5} />
                      <span className="text-xl font-semibold tabular-nums">
                        {number(day.high, "°")}{" "}
                        <span className="text-sm font-normal text-muted-foreground">
                          {number(day.low, "°")}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-sky-700 dark:text-sky-300">
                      <Droplets className="h-3 w-3" />
                      {number(day.rainChance, "%")} · {number(day.rain, " mm", 1)}
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {day.partial
                        ? t("Partial day", "দিনের আংশিক তথ্য")
                        : t("Full day", "সারাদিনের তথ্য")}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {t(
                "Daily highs, lows and rain cover available forecast intervals. Rain chance is the highest interval probability; rainfall is the interval total. First and last dates may be partial days.",
                "সর্বোচ্চ ও সর্বনিম্ন তাপমাত্রা এবং বৃষ্টির হিসাব প্রাপ্ত সময়গুলোর জন্য। বৃষ্টির সম্ভাবনা হলো সর্বোচ্চ সময়ভিত্তিক সম্ভাবনা; বৃষ্টির পরিমাণ সময়গুলোর মোট। প্রথম ও শেষ দিনের তথ্য আংশিক হতে পারে।",
              )}
            </p>
          </section>

          {slots.length > 0 && (
            <section className={`${PANEL} p-4 sm:p-6`} aria-labelledby="weather-chart-heading">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="weather-chart-heading" className="font-display text-lg font-semibold">
                    {t("Temperature & rain", "তাপমাত্রা ও বৃষ্টি")}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(
                      "Selected day · Three-hour intervals · Bangladesh time",
                      "নির্বাচিত দিন · প্রতি তিন ঘণ্টা · বাংলাদেশ সময়",
                    )}
                  </p>
                </div>
                <div className="flex gap-4 text-xs">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    {t("Temperature °C", "তাপমাত্রা °C")}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-sky-400" />
                    {t("Rain mm", "বৃষ্টি মিমি")}
                  </span>
                </div>
              </div>
              <div
                className="h-56 w-full"
                role="img"
                aria-label={t(
                  "Temperature and rainfall forecast; exact values are in the forecast table below.",
                  "তাপমাত্রা ও বৃষ্টির পূর্বাভাস; সঠিক মান নিচের পূর্বাভাসের সারণিতে রয়েছে।",
                )}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={slots} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="weather-temperature-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                        <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                    <XAxis
                      dataKey="at"
                      tickFormatter={(value: number) => dateLabel(value, lang, { hour: "numeric" })}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={18}
                    />
                    <YAxis
                      yAxisId="temperature"
                      unit="°"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      domain={["dataMin - 2", "dataMax + 2"]}
                    />
                    <YAxis
                      yAxisId="rain"
                      orientation="right"
                      unit="mm"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      domain={[0, (maximum: number) => Math.max(5, Math.ceil(maximum))]}
                    />
                    <Tooltip
                      labelFormatter={(value) =>
                        dateLabel(Number(value), lang, {
                          weekday: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      }
                      contentStyle={{
                        background: "var(--card)",
                        border: "1px solid var(--border)",
                        borderRadius: 12,
                        color: "var(--foreground)",
                      }}
                    />
                    <Bar
                      yAxisId="rain"
                      dataKey="rain"
                      name={t("Rain (mm / 3h)", "বৃষ্টি (মিমি / ৩ ঘণ্টা)")}
                      fill="#38bdf8"
                      opacity={0.5}
                      barSize={20}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Area
                      yAxisId="temperature"
                      type="linear"
                      dataKey="temp"
                      name={t("Temperature (°C)", "তাপমাত্রা (°C)")}
                      stroke="var(--primary)"
                      strokeWidth={2}
                      fill="url(#weather-temperature-fill)"
                      dot={{ r: 3, fill: "var(--primary)" }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {activeDay && (
            <section
              className={`${PANEL} overflow-hidden`}
              aria-labelledby="weather-interval-heading"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                <h2 id="weather-interval-heading" className="font-display text-lg font-semibold">
                  {dateLabel(activeDay.date, lang, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </h2>
                <span className="text-xs text-muted-foreground">
                  {slots.length} {t("forecast intervals", "টি পূর্বাভাসের সময়")}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <caption className="sr-only">
                    {t(
                      "Three-hour forecast in Bangladesh local time",
                      "বাংলাদেশ সময়ে তিন ঘণ্টার পূর্বাভাস",
                    )}
                  </caption>
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      {[
                        t("Time", "সময়"),
                        t("Conditions", "আবহাওয়া"),
                        t("Temp / feels", "তাপ / অনুভূত"),
                        t("Rain chance", "বৃষ্টির সম্ভাবনা"),
                        t("Rain / 3h", "বৃষ্টি / ৩ ঘণ্টা"),
                        t("Humidity", "আর্দ্রতা"),
                        t("Wind / gust", "বাতাস / দমকা"),
                      ].map((heading) => (
                        <th
                          key={heading}
                          scope="col"
                          className="whitespace-nowrap px-4 py-3 font-medium"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {slots.map((slot) => {
                      const SlotIcon = CONDITION_ICON[slot.condition];
                      return (
                        <tr key={slot.at} className="tabular-nums">
                          <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium">
                            {dateLabel(slot.at, lang, { hour: "numeric", minute: "2-digit" })}
                          </th>
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-2 whitespace-nowrap">
                              <SlotIcon className="h-4 w-4 text-primary" />
                              {description(slot.description)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {number(slot.temp, "°")}{" "}
                            <span className="text-muted-foreground">
                              / {number(slot.feelsLike, "°C")}
                            </span>
                          </td>
                          <td className="px-4 py-3">{number(slot.rainChance, "%")}</td>
                          <td className="px-4 py-3">{number(slot.rain, " mm", 1)}</td>
                          <td className="px-4 py-3">{number(slot.humidity, "%")}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {number(slot.wind, "", 1)} / {number(slot.gust, "", 1)}{" "}
                            <span className="text-xs text-muted-foreground">km/h</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : (
        <p
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"
        >
          {t(
            "The five-day forecast is unavailable. Please refresh to try again.",
            "পাঁচ দিনের পূর্বাভাস পাওয়া যাচ্ছে না। আবার হালনাগাদ করুন।",
          )}
        </p>
      )}
    </div>
  );
}
