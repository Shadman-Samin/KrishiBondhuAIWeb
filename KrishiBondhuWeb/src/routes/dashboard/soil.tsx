import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Droplets,
  FlaskConical,
  Leaf,
  LocateFixed,
  MapPin,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Shovel,
  Sprout,
  Wheat,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useDistrict } from "@/lib/district";
import { useLang } from "@/lib/i18n";
import {
  fetchAreas,
  parseSoilResult,
  SoilApiError,
  soilByArea,
  soilByLocation,
  soilRecommendations,
  type Refinements,
  type SoilResult,
} from "@/lib/soil-api";
import { soilText } from "@/lib/soil-i18n";
import { serializeSoilProfile, useSoilProfile } from "@/lib/soil-profile";

export const Route = createFileRoute("/dashboard/soil")({ component: SoilPage });
const panel =
  "rounded-2xl border border-border bg-card p-5 sm:p-6 dark:border-white/10 dark:bg-[#121E16]/65";
const inputStyle =
  "mt-2 min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const propertyCards = [
  { key: "ph", icon: FlaskConical },
  { key: "nitrogen", icon: Leaf },
  { key: "phosphorus", icon: Sprout },
  { key: "potassium", icon: ShieldCheck },
  { key: "organic_matter", icon: Shovel },
  { key: "texture", icon: Droplets },
] as const;

export function SoilLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className={`${panel} h-44 motion-safe:animate-pulse bg-muted/40`} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`${panel} h-40 motion-safe:animate-pulse bg-muted/40`} />
        ))}
      </div>
    </div>
  );
}

export function SoilReport({ result, lang }: { result: SoilResult; lang: "bn" | "en" }) {
  const s = (key: string) => soilText(key, lang);
  const number = (value: number) =>
    new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 2 }).format(
      value,
    );
  const verdict = result.verdict || "unknown_verdict";
  return (
    <>
      {result.is_sample && <SoilNotice tone="warning">{s("sample_data")}</SoilNotice>}
      {result.fallback === "none" && <SoilNotice>{s("no_data")}</SoilNotice>}
      <section
        className={`${panel} relative overflow-hidden border-primary/25 bg-primary/5`}
        aria-labelledby="soil-health"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full border-[24px] border-primary/5"
        />
        <div className="relative flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <div
            className="relative grid h-32 w-32 shrink-0 place-items-center"
            role="img"
            aria-label={`${s("health")}: ${result.score === null ? s("unknown") : number(result.score)}`}
          >
            <svg
              viewBox="0 0 120 120"
              className="absolute inset-0 h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                className="text-primary/15"
              />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="326.73"
                strokeDashoffset={326.73 * (1 - (result.score ?? 0) / 100)}
                className="text-primary"
              />
            </svg>
            <div className="text-center">
              <strong className="font-display text-4xl">
                {result.score === null ? "—" : number(result.score)}
              </strong>
              <span className="block text-xs text-muted-foreground">/ {number(100)}</span>
            </div>
          </div>
          <div className="max-w-xl">
            <h2 id="soil-health" className="text-lg font-semibold">
              {s("health")}
            </h2>
            <p className="mt-2 text-lg leading-relaxed">{s(verdict)}</p>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{s("score_note")}</p>
          </div>
        </div>
      </section>
      <section aria-labelledby="soil-properties">
        <h2 id="soil-properties" className="mb-4 text-lg font-semibold">
          {s("properties")}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {propertyCards.map(({ key, icon: Icon }) => {
            const property = result.profile[key];
            const level = result.levels[key === "ph" ? "acidity" : key] || "unknown";
            const good = ["balanced", "high"].includes(level);
            const status =
              key === "texture"
                ? typeof property.value === "string"
                  ? property.value
                  : "unknown"
                : ["low", "medium", "high"].includes(level)
                  ? `level_${level}`
                  : level;
            return (
              <article key={key} className={`${panel} flex flex-col gap-3`}>
                <div className="flex items-center justify-between gap-2">
                  <Icon className="h-7 w-7 text-primary" aria-hidden="true" />
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${good ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" : level === "unknown" ? "bg-muted text-muted-foreground" : "bg-amber-500/15 text-amber-900 dark:text-amber-200"}`}
                  >
                    {s(status)}
                  </span>
                </div>
                <h3 className="font-semibold">{s(key)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {s(`${key}_advice`)}
                </p>
                <details className="mt-auto border-t border-border pt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {s("details")}
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </summary>
                  <div className="space-y-3 pt-2 text-sm leading-relaxed text-muted-foreground">
                    <p>{s(`${key}_help`)}</p>
                    <p>
                      {s("technical")}:{" "}
                      <strong className="text-foreground">
                        {property.value === null
                          ? s("unknown")
                          : typeof property.value === "number"
                            ? `${number(property.value)} ${s(property.unit)}`
                            : s(property.value)}
                      </strong>
                    </p>
                    {result.ideal_ranges?.[key] && (
                      <p>
                        {s("ideal")}:{" "}
                        {result.ideal_ranges[key].replace(/total_pct|mg\/kg|cmol\/kg|pH/g, (unit) =>
                          s(unit),
                        )}
                      </p>
                    )}
                    <p>
                      {s("source")}:{" "}
                      {s(property.source === "manual" ? "manual_source" : property.source)} ·{" "}
                      {number(property.confidence * 100)}%
                    </p>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      </section>
      {result.warnings.filter((key) => !["sample_data", "no_data"].includes(key)).length > 0 && (
        <section
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5"
          aria-labelledby="soil-warnings"
        >
          <h2 id="soil-warnings" className="mb-3 flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {s("warnings")}
          </h2>
          <ul className="space-y-2 pl-5 text-sm leading-relaxed">
            {result.warnings
              .filter((key) => !["sample_data", "no_data"].includes(key))
              .map((key) => (
                <li key={key} className="list-disc">
                  {s(key)}
                </li>
              ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="soil-crops">
        <h2 id="soil-crops" className="text-lg font-semibold">
          {s("crops")}
        </h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">{s("crop_note")}</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.crops.map((crop) => (
            <article key={crop.id} className={panel}>
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-primary/10 p-3">
                  <Wheat className="h-6 w-6 text-primary" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-semibold">{lang === "bn" ? crop.name_bn : crop.name_en}</h3>
                  <span className="text-xs text-muted-foreground">{s(crop.season)}</span>
                </div>
              </div>
              {crop.is_sample && (
                <p className="mt-3 text-xs text-amber-900 dark:text-amber-200">
                  {s("sample_crop")}
                </p>
              )}
              <p className="mt-4 text-sm font-medium text-primary">
                {s(crop.suitability.toLowerCase())}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{s(crop.reason)}</p>
              <Link
                to="/dashboard/crop-calendar"
                search={{ crop: crop.name_en }}
                className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                {s("calendar")}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export function SoilNotice({
  children,
  tone = "info",
}: {
  children: React.ReactNode;
  tone?: "warning" | "info";
}) {
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${tone === "warning" ? "border-amber-500/40 bg-amber-500/10" : "border-border bg-muted/40"}`}
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

function SoilPage() {
  const { lang } = useLang();
  const { user } = useAuth();
  const [, setDistrict] = useDistrict();
  const { profile: savedProfile, ready, save } = useSoilProfile(user?.uid ?? null);
  const s = (key: string) => soilText(key, lang);
  const number = (value: number) =>
    new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 2 }).format(
      value,
    );
  const [result, setResult] = useState<SoilResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [division, setDivision] = useState("");
  const [district, setDistrictId] = useState("");
  const [upazila, setUpazila] = useState("");
  const [crop, setCrop] = useState("");
  const amount = (value: number) =>
    new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 4 }).format(
      value,
    );
  const [unit, setUnit] = useState<"decimal" | "bigha" | "acre">("decimal");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(false);
  const [refined, setRefined] = useState(false);
  const [refinements, setRefinements] = useState<Refinements>({});
  const [lab, setLab] = useState({ ph: "", N: "", P: "", K: "", om: "" });
  const initialized = useRef(false);
  const requestId = useRef(0);
  const lastRequest = useRef<{
    task: () => Promise<SoilResult>;
    isRefinement: boolean;
  } | null>(null);
  const cacheKey = `kb_soil_last_v1_${user?.uid ?? "guest"}`;

  const divisions = useQuery({
    queryKey: ["soil-areas"],
    queryFn: () => fetchAreas(),
    staleTime: Infinity,
    retry: 1,
  });
  const districts = useQuery({
    queryKey: ["soil-areas", division],
    queryFn: () => fetchAreas(division),
    enabled: !!division,
    staleTime: Infinity,
    retry: 1,
  });
  const upazilas = useQuery({
    queryKey: ["soil-areas", district],
    queryFn: () => fetchAreas(district),
    enabled: !!district,
    staleTime: Infinity,
    retry: 1,
  });

  useEffect(() => {
    const currentRequest = requestId;
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      currentRequest.current++;
    };
  }, []);
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    let previous = savedProfile;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (cached && (!previous || Date.parse(cached.savedAt) > Date.parse(previous.savedAt)))
        previous = {
          result: parseSoilResult(cached.result),
          crop: String(cached.crop || ""),
          savedAt: String(cached.savedAt || ""),
        };
    } catch {
      /* A corrupt cached report must not prevent area selection. */
    }
    if (previous) {
      setResult(previous.result);
      setCrop(previous.crop);
      setUpazila(previous.result.area.id);
      setDivision(previous.result.area.division_id || "");
      setDistrictId(previous.result.area.district_id || "");
      const applied = previous.result.applied_refinements || {};
      setRefinements(applied);
      setLab({
        ph: String(applied.optional_lab_values?.ph ?? ""),
        N: String(applied.optional_lab_values?.N ?? ""),
        P: String(applied.optional_lab_values?.P ?? ""),
        K: String(applied.optional_lab_values?.K ?? ""),
        om: String(applied.optional_lab_values?.om ?? ""),
      });
    }
  }, [ready, savedProfile, cacheKey]);

  function remember(value: SoilResult, chosenCrop: string) {
    try {
      localStorage.setItem(
        cacheKey,
        serializeSoilProfile({
          result: value,
          crop: chosenCrop,
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {
      setNotice("storage_error");
    }
  }
  async function load(task: () => Promise<SoilResult>, isRefinement = false) {
    lastRequest.current = { task, isRefinement };
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const next = await task();
      if (id !== requestId.current) return;
      const chosen = next.chosen_crop || next.crops[0]?.id || "";
      setResult(next);
      setCrop(chosen);
      setUpazila(next.area.id);
      setDivision(next.area.division_id || "");
      setDistrictId(next.area.district_id || "");
      setChooser(false);
      setRefined(isRefinement && Object.keys(next.applied_refinements || {}).length > 0);
      if (!isRefinement) {
        setRefinements({});
        setLab({ ph: "", N: "", P: "", K: "", om: "" });
      }
      remember(next, chosen);
    } catch (failure) {
      if (id !== requestId.current) return;
      const key = failure instanceof SoilApiError ? failure.code : "api_error";
      setError(
        [
          "outside_bangladesh",
          "area_not_found",
          "outside_coverage",
          "area_boundary_unavailable",
        ].includes(key)
          ? ["outside_coverage", "area_boundary_unavailable"].includes(key)
            ? "area_not_found"
            : key
          : "api_error",
      );
      if (result) setNotice("cached");
      setChooser(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }
  function locate() {
    lastRequest.current = null;
    setError("");
    setNotice("");
    if (!navigator.geolocation) {
      setError("denied");
      setChooser(true);
      return;
    }
    setLoading(true);
    const id = ++requestId.current;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (id !== requestId.current) return;
        void load(() => soilByLocation(position.coords.latitude, position.coords.longitude));
      },
      () => {
        if (id !== requestId.current) return;
        setLoading(false);
        setError("denied");
        setChooser(true);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }
  function applyRefinements(event: FormEvent) {
    event.preventDefault();
    if (!result) return;
    const optional_lab_values = Object.fromEntries(
      Object.entries(lab)
        .filter(([, value]) => value.trim() !== "")
        .map(([key, value]) => [key, Number(value)]),
    );
    const next = {
      ...refinements,
      optional_lab_values: Object.keys(optional_lab_values).length
        ? optional_lab_values
        : undefined,
    };
    setRefinements(next);
    void load(() => soilRecommendations(result.area.id, crop, next), true);
  }
  function persist(): boolean {
    if (!result) return false;
    const ok = save(result, crop);
    if (ok && result.area.district_en) {
      const aliases: Record<string, string> = { Cumilla: "Comilla", Chattogram: "Chittagong" };
      setDistrict(aliases[result.area.district_en] || result.area.district_en);
    }
    setNotice(ok ? "saved" : "storage_error");
    return ok;
  }
  async function share() {
    if (!result) return;
    try {
      const selected = result.crops.find((item) => item.id === crop);
      await navigator.share({
        title: s("health"),
        text: [
          lang === "bn"
            ? `${result.area.name_bn}, ${result.area.district_bn}`
            : `${result.area.name_en}, ${result.area.district_en}`,
          s("estimated"),
          s(result.confidence.level),
          s(result.verdict || "unknown_verdict"),
          selected
            ? `${s("choose_crop")}: ${lang === "bn" ? selected.name_bn : selected.name_en}`
            : "",
          result.is_sample ? s("sample_data") : "",
          s("disclaimer"),
        ]
          .filter(Boolean)
          .join("\n"),
      });
    } catch (failure) {
      if (!(failure instanceof DOMException && failure.name === "AbortError"))
        setNotice("share_error");
    }
  }
  const areaError = divisions.isError || districts.isError || upazilas.isError;
  const confidence = result?.confidence.level || "low";

  return (
    <div className="soil-page mx-auto max-w-6xl space-y-6 pb-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-[0.15em] text-primary">
            {s("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-bold leading-snug sm:text-3xl">{s("title")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s("intro")}</p>
        </div>
        <Sprout className="hidden h-12 w-12 shrink-0 text-primary/50 sm:block" aria-hidden="true" />
      </header>
      {offline && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-border bg-muted p-4 text-sm"
        >
          <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
          {s(result ? "offline" : "offline_no_report")}
        </div>
      )}
      {notice && <SoilNotice>{s(notice)}</SoilNotice>}
      <section className={panel} aria-label={s("locate")}>
        {result ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <MapPin className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {lang === "bn" ? result.area.name_bn : result.area.name_en}
                  {result.area.district_en && (
                    <span className="font-normal text-muted-foreground">
                      , {lang === "bn" ? result.area.district_bn : result.area.district_en}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{s("estimated")}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-medium">
                {s(confidence)}
              </span>
              {result.confidence.your_test && (
                <span className="text-xs text-primary">{s("tested_values")}</span>
              )}
              <Button
                variant="ghost"
                className="min-h-11 min-w-11 soil-no-print"
                aria-label={s("refresh")}
                disabled={loading || offline}
                onClick={() =>
                  void load(
                    () => soilRecommendations(result.area.id, crop, result.applied_refinements),
                    true,
                  )
                }
              >
                <RefreshCw aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                className="soil-no-print min-h-11"
                onClick={() => setChooser((value) => !value)}
                aria-expanded={chooser}
              >
                {s("change")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="rounded-2xl bg-primary/10 p-4">
              <LocateFixed className="h-8 w-8 text-primary" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold">{s("locate")}</h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                {s("permission")}
              </p>
            </div>
          </div>
        )}
        {(!result || chooser) && (
          <div className="soil-no-print mt-5 flex flex-wrap gap-3">
            <Button className="min-h-11" onClick={locate} disabled={loading || offline}>
              <LocateFixed aria-hidden="true" />
              {s("allow")}
            </Button>
            {!chooser && (
              <Button variant="outline" className="min-h-11" onClick={() => setChooser(true)}>
                {s("manual")}
              </Button>
            )}
          </div>
        )}
        {chooser && (
          <form
            className="soil-no-print mt-5 space-y-4 border-t border-border pt-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (upazila) void load(() => soilByArea(upazila));
            }}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  key: "division",
                  value: division,
                  options: divisions.data,
                  pending: divisions.isPending,
                  change: (value: string) => {
                    setDivision(value);
                    setDistrictId("");
                    setUpazila("");
                  },
                },
                {
                  key: "district",
                  value: district,
                  options: districts.data,
                  pending: !!division && districts.isPending,
                  change: (value: string) => {
                    setDistrictId(value);
                    setUpazila("");
                  },
                },
                {
                  key: "upazila",
                  value: upazila,
                  options: upazilas.data,
                  pending: !!district && upazilas.isPending,
                  change: setUpazila,
                },
              ].map((field) => (
                <label key={field.key} className="text-sm font-medium">
                  {s(field.key)}
                  <select
                    value={field.value}
                    onChange={(event) => field.change(event.target.value)}
                    className={inputStyle}
                    required
                    disabled={loading || !field.options?.length}
                    aria-busy={field.pending}
                  >
                    <option value="">{field.pending ? s("loading") : s("select")}</option>
                    {field.options?.map((area) => (
                      <option value={area.id} key={area.id}>
                        {lang === "bn" ? area.name_bn : area.name_en}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {areaError && (
              <div role="alert" className="text-sm">
                <p>{s("api_error")}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2 min-h-11"
                  onClick={() => {
                    void divisions.refetch();
                    if (division) void districts.refetch();
                    if (district) void upazilas.refetch();
                  }}
                >
                  {s("retry")}
                </Button>
              </div>
            )}
            <Button className="min-h-11" disabled={!upazila || loading || offline}>
              {s("show")}
            </Button>
          </form>
        )}
      </section>
      {error && (
        <div
          role="alert"
          className="soil-no-print rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
        >
          <p>{s(error)}</p>
          {lastRequest.current && (
            <Button
              variant="outline"
              className="mt-3 min-h-11"
              disabled={loading || offline}
              onClick={() => {
                const previous = lastRequest.current;
                if (previous) void load(previous.task, previous.isRefinement);
              }}
            >
              <RefreshCw aria-hidden="true" />
              {s("retry")}
            </Button>
          )}
        </div>
      )}
      {loading ? (
        <SoilLoading label={s("loading")} />
      ) : (
        result && (
          <>
            {refined && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl bg-primary/10 p-4 text-sm"
              >
                <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />
                {s("refined")}
              </div>
            )}
            <SoilReport result={result} lang={lang} />
            <section className={panel} aria-labelledby="fertilizer-title">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <h2 id="fertilizer-title" className="text-lg font-semibold">
                  {s("fertilizer")}
                </h2>
                <label className="min-w-0 text-sm sm:w-64">
                  {s("choose_crop")}
                  <select
                    className={inputStyle}
                    value={crop}
                    disabled={loading || offline}
                    onChange={(event) => {
                      const selected = event.target.value;
                      void load(
                        () =>
                          soilRecommendations(result.area.id, selected, result.applied_refinements),
                        true,
                      );
                    }}
                  >
                    {result.crops.map((item) => (
                      <option key={item.id} value={item.id}>
                        {lang === "bn" ? item.name_bn : item.name_en}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div
                className="soil-no-print mt-5 flex flex-wrap gap-2"
                role="group"
                aria-label={s("unit_note")}
              >
                {(["decimal", "bigha", "acre"] as const).map((key) => (
                  <Button
                    key={key}
                    variant={unit === key ? "default" : "outline"}
                    className="min-h-11"
                    aria-pressed={unit === key}
                    onClick={() => setUnit(key)}
                  >
                    {s(key)}
                  </Button>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {s("unit_note")}: {s(unit)}
              </p>
              {result.fertilizer_plan.is_sample && (
                <p className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm font-medium">
                  {s("sample_plan")}
                </p>
              )}
              {result.fertilizer_plan.items.length ? (
                <div className="mt-5 grid gap-3 md:grid-cols-2">
                  {result.fertilizer_plan.items.map((item) => (
                    <article
                      key={item.fertilizer}
                      className="rounded-xl border border-border bg-background/40 p-4"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="font-semibold">{s(item.fertilizer.toLowerCase())}</h3>
                        <p className="text-xl font-semibold text-primary">
                          {amount(item.amounts[unit])}{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            {s("kg")}
                          </span>
                        </p>
                      </div>
                      <details className="mt-1 text-xs text-muted-foreground">
                        <summary className="min-h-11 cursor-pointer py-3 focus-visible:ring-2 focus-visible:ring-ring">
                          {s("technical")}
                        </summary>
                        {number(item.kg_per_hectare)} {s("per_ha")}
                      </details>
                      <ol className="mt-3 space-y-3 border-l border-primary/30 pl-4">
                        {item.schedule.map((step, i) => (
                          <li key={`${step.stage}-${i}`} className="relative text-sm">
                            <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" />
                            <div className="flex flex-wrap justify-between gap-1">
                              <span>{s(step.stage)}</span>
                              <strong>
                                {amount(item.amounts[unit] * step.fraction)} {s("kg")}
                              </strong>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {number(step.days)} {s("days")}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-5 rounded-xl bg-muted/50 p-4 text-sm leading-relaxed">
                  {s("unavailable_plan")}
                </p>
              )}
              <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                {s("safety")}
              </p>
            </section>
            <details className={`${panel} soil-no-print`}>
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-semibold focus-visible:ring-2 focus-visible:ring-ring">
                {s("refine")}
                <ChevronDown className="h-5 w-5" aria-hidden="true" />
              </summary>
              <p className="mb-5 mt-2 text-sm text-muted-foreground">{s("refine_intro")}</p>
              <form onSubmit={applyRefinements} className="space-y-6">
                <fieldset>
                  <legend className="mb-3 text-sm font-medium">{s("feel_question")}</legend>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(["sandy", "loamy", "sticky"] as const).map((feel, i) => (
                      <label
                        key={feel}
                        className={`flex min-h-24 cursor-pointer items-center gap-3 rounded-xl border p-4 ${refinements.soil_feel === feel ? "border-primary bg-primary/10" : "border-border"}`}
                      >
                        <input
                          type="radio"
                          name="soil-feel"
                          value={feel}
                          checked={refinements.soil_feel === feel}
                          onChange={() =>
                            setRefinements((value) => ({ ...value, soil_feel: feel }))
                          }
                          className="h-5 w-5 accent-emerald-600"
                        />
                        <span aria-hidden="true" className="text-3xl">
                          {["⠿", "◉", "≋"][i]}
                        </span>
                        <span>
                          <strong className="block text-sm">{s(feel)}</strong>
                          <span className="text-xs text-muted-foreground">{s(`${feel}_help`)}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="block text-sm font-medium">
                  {s("drainage_question")}
                  <select
                    value={refinements.drainage || ""}
                    className={`${inputStyle} sm:max-w-sm`}
                    onChange={(event) =>
                      setRefinements((value) => ({
                        ...value,
                        drainage: (event.target.value || undefined) as Refinements["drainage"],
                      }))
                    }
                  >
                    <option value="">{s("optional")}</option>
                    {["fast", "slow", "waterlogged"].map((key) => (
                      <option key={key} value={key}>
                        {s(key)}
                      </option>
                    ))}
                  </select>
                </label>
                <details className="rounded-xl border border-border p-4">
                  <summary className="min-h-11 cursor-pointer py-2 font-medium focus-visible:ring-2 focus-visible:ring-ring">
                    {s("lab")}
                  </summary>
                  <p className="my-3 text-sm leading-relaxed text-muted-foreground">
                    {s("lab_help")}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(
                      [
                        { key: "ph", label: "lab_ph", max: 14 },
                        { key: "N", label: "lab_n", max: 5 },
                        { key: "P", label: "lab_p", max: 1000 },
                        { key: "K", label: "lab_k", max: 20 },
                        { key: "om", label: "lab_om", max: 100 },
                      ] as const
                    ).map((field) => (
                      <label key={field.key} className="text-sm">
                        {s(field.label)}
                        <input
                          className={inputStyle}
                          type="number"
                          step="any"
                          min="0"
                          max={field.max}
                          inputMode="decimal"
                          value={lab[field.key]}
                          placeholder={s("lab_placeholder")}
                          onChange={(event) =>
                            setLab((value) => ({ ...value, [field.key]: event.target.value }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                </details>
                <Button className="min-h-11" disabled={loading || offline}>
                  {s("apply")}
                </Button>
              </form>
            </details>
            <div className="soil-no-print flex flex-wrap gap-3">
              <Button className="min-h-11" onClick={persist}>
                <Save aria-hidden="true" />
                {s("save")}
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => window.print()}>
                <ArrowDownToLine aria-hidden="true" />
                {s("pdf")}
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => void share()}>
                <Share2 aria-hidden="true" />
                {s("share")}
              </Button>
              <Button variant="outline" className="min-h-11" asChild>
                <Link
                  to="/dashboard/chat"
                  search={{ soil: true }}
                  onClick={(event) => {
                    if (!persist()) event.preventDefault();
                  }}
                >
                  <Sprout aria-hidden="true" />
                  {s("advisor")}
                </Link>
              </Button>
            </div>
            {result.updated_at && (
              <p className="text-xs text-muted-foreground">
                {s("updated")}:{" "}
                {new Date(result.updated_at).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-BD")}
              </p>
            )}
          </>
        )
      )}
      <footer className="flex items-start gap-3 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
        <p>{s("disclaimer")}</p>
      </footer>
    </div>
  );
}
