import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fetchMarketEvidence, fetchMarketHistory, type MarketHistoryPoint } from "@/lib/market-api";
import { useFarm } from "@/lib/farm-context";
import { MARKET_LISTINGS, type Listing } from "@/data/marketplace";
import {
  calculateNetProceeds,
  historyRangeDays,
  marketSeriesKey,
  isCompatibleHistory,
  type MarketFreshness,
  type MarketMeta,
  type MarketObservation,
} from "@/lib/market-intelligence";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  Calendar,
  Bookmark,
  Check,
  ChevronDown,
  Database,
  Info,
  LineChart as LineChartIcon,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Tag,
} from "lucide-react";

export const Route = createFileRoute("/dashboard/marketplace")({ component: MarketplacePage });

type HistoryPoint = MarketHistoryPoint;
type DemoMessage = { listingId: number; message: string; createdAt: string };

function dateLabel(value: string) {
  if (!value) return "—";
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function statusCopy(status: MarketFreshness, t: (en: string, bn: string) => string) {
  return {
    loading: t("Loading market evidence…", "বাজারের তথ্য লোড হচ্ছে…"),
    fresh: t("Latest published official quotation", "সর্বশেষ প্রকাশিত সরকারি দর"),
    delayed: t("Published quotation is delayed", "প্রকাশিত দরটি কিছুটা পুরনো"),
    stale: t("Stale quotation — review before acting", "পুরনো দর — সিদ্ধান্তের আগে যাচাই করুন"),
    snapshot: t("Dated snapshot / fallback", "তারিখযুক্ত স্ন্যাপশট / বিকল্প তথ্য"),
    demo: t("Simulated demo data", "সিমুলেটেড ডেমো তথ্য"),
    unknown: t("Source report date unavailable", "উৎসের প্রতিবেদন তারিখ নেই"),
    unavailable: t("No quotation available", "কোনো দর পাওয়া যায়নি"),
  }[status];
}

function MarketplacePage() {
  const { t } = useLang();
  const { user } = useAuth();
  const { profile } = useFarm();
  const [rows, setRows] = useState<MarketObservation[]>([]);
  const [meta, setMeta] = useState<MarketMeta>({
    source: "unknown",
    reportedDate: "",
    observedDate: "",
    freshness: "loading",
    isFallback: false,
    isDemo: false,
  });
  const [loading, setLoading] = useState(true);
  const [pricesOpen, setPricesOpen] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const fetching = useRef(false);
  const mounted = useRef(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedCrop, setSelectedCrop] = useState<string | null>(null);
  const [hoveredCrop, setHoveredCrop] = useState<string | null>(null);
  const [priceType, setPriceType] = useState("all");
  const [location, setLocation] = useState("all");
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [range, setRange] = useState<"30D" | "90D" | "1Y" | "ALL">("30D");
  const [listingFilter, setListingFilter] = useState<"all" | "sell" | "buy" | "saved">("all");
  const [listingSearch, setListingSearch] = useState("");
  const [listingLocation, setListingLocation] = useState("all");
  const [ownListings, setOwnListings] = useState<Listing[]>([]);
  const [savedListings, setSavedListings] = useState<number[]>([]);
  const [messages, setMessages] = useState<DemoMessage[]>([]);
  const [contact, setContact] = useState<Listing | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [notice, setNotice] = useState<"listing" | "message" | "storage" | null>(null);
  const storageKey = `krishibondhu_market_demo_v1:${user?.uid ?? "guest"}`;
  const [useOwnPrice, setUseOwnPrice] = useState(false);
  const [ownPrice, setOwnPrice] = useState("");
  const [ownUnit, setOwnUnit] = useState("");
  const [inputs, setInputs] = useState({
    quantity: "",
    cultivationCost: "",
    transportCost: "",
    sellingCost: "",
    handlingCost: "",
    lossPercent: "",
  });

  const loadMarket = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    setLoading(true);
    setRefreshError(false);
    try {
      const normalized = await fetchMarketEvidence();
      if (!mounted.current) return;
      setRows(normalized.rows);
      setMeta(normalized.meta);
      setSelected((current) =>
        normalized.rows.some((row) => marketSeriesKey(row) === current)
          ? current
          : normalized.rows[0]
            ? marketSeriesKey(normalized.rows[0])
            : null,
      );
    } catch {
      if (mounted.current) setRefreshError(true);
    } finally {
      fetching.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadMarket();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadMarket();
    }, 5 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadMarket();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadMarket]);

  useEffect(() => {
    setNotice(null);
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      setOwnListings(
        Array.isArray(stored?.listings)
          ? stored.listings.filter(
              (item: Listing) =>
                item &&
                typeof item.id === "number" &&
                typeof item.title === "string" &&
                typeof item.price === "number" &&
                Number.isFinite(item.price) &&
                item.price > 0 &&
                ["sell", "buy"].includes(item.type) &&
                typeof item.location === "string" &&
                typeof item.seller === "string" &&
                typeof item.crop === "string",
            )
          : [],
      );
      setSavedListings(
        Array.isArray(stored?.saved)
          ? stored.saved.filter((id: unknown) => typeof id === "number")
          : [],
      );
      setMessages(
        Array.isArray(stored?.messages)
          ? stored.messages.filter(
              (item: DemoMessage) =>
                item && typeof item.listingId === "number" && typeof item.message === "string",
            )
          : [],
      );
    } catch {
      setOwnListings([]);
      setSavedListings([]);
      setMessages([]);
    }
  }, [storageKey]);

  function persistDemo(listings: Listing[], saved: number[], nextMessages: DemoMessage[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ listings, saved, messages: nextMessages }));
      return true;
    } catch {
      setNotice("storage");
      return false;
    }
  }

  useEffect(() => {
    const rowForHistory = rows.find(
      (row) =>
        marketSeriesKey(row) === selected &&
        (priceType === "all" || row.priceType === priceType) &&
        (location === "all" || (row.market ?? row.upazila ?? row.district) === location),
    );
    setHistory([]);
    if (!rowForHistory || !pricesOpen) {
      setHistoryLoading(false);
      return;
    }
    let alive = true;
    setHistoryLoading(true);
    (async () => {
      try {
        let points: HistoryPoint[] = [];
        const result = await fetchMarketHistory(rowForHistory, historyRangeDays(range));
        if (isCompatibleHistory(rowForHistory, result.meta)) points = result.points;
        if (alive) setHistory(points);
      } catch {
        if (alive) setHistory([]);
      } finally {
        if (alive) setHistoryLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [location, priceType, pricesOpen, range, rows, selected]);

  const visibleRows = useMemo(
    () =>
      rows.filter((row) => {
        const query = search.trim().toLowerCase();
        const matchesSearch =
          !query || row.crop.toLowerCase().includes(query) || row.cropBn?.includes(query);
        const rowLocation = row.market ?? row.upazila ?? row.district ?? "";
        const matchesLocation = location === "all" || rowLocation === location;
        return (
          matchesSearch && matchesLocation && (priceType === "all" || row.priceType === priceType)
        );
      }),
    [location, priceType, rows, search],
  );
  const selectedRow = visibleRows.find((row) => marketSeriesKey(row) === selected) ?? null;
  const calculationUnit = useOwnPrice ? ownUnit.trim() : selectedRow?.unit;
  const calculationPrice = useOwnPrice ? Number(ownPrice) : selectedRow?.price;
  useEffect(() => {
    setInputs({
      quantity: "",
      cultivationCost: "",
      transportCost: "",
      sellingCost: "",
      handlingCost: "",
      lossPercent: "",
    });
  }, [selectedRow?.crop, selectedRow?.unit]);
  useEffect(() => {
    setOwnPrice("");
  }, [selectedRow?.crop]);
  useEffect(() => {
    setInputs((current) => ({ ...current, quantity: "" }));
  }, [calculationUnit]);
  const priceTypes = [...new Set(rows.map((row) => row.priceType).filter(Boolean))] as string[];
  const locations = [
    ...new Set(rows.map((row) => row.market ?? row.upazila ?? row.district).filter(Boolean)),
  ] as string[];
  const cropGroups = useMemo(() => {
    const groups = new Map<string, MarketObservation[]>();
    for (const row of visibleRows) {
      const group = groups.get(row.crop);
      if (group) group.push(row);
      else groups.set(row.crop, [row]);
    }
    return [...groups.entries()].map(([crop, groupRows]) => {
      const prices = groupRows.map((row) => row.price);
      const units = new Set(groupRows.map((row) => row.unit).filter(Boolean));
      const marketCount = new Set(
        groupRows.map((row) => row.market ?? row.upazila ?? row.district).filter(Boolean),
      ).size;
      return {
        crop,
        cropBn: groupRows[0].cropBn,
        rows: groupRows,
        min: Math.min(...prices),
        max: Math.max(...prices),
        unit: units.size === 1 ? [...units][0] : "",
        marketCount,
      };
    });
  }, [visibleRows]);
  const activeCropName = hoveredCrop ?? selectedCrop;
  const activeCropRows = activeCropName
    ? visibleRows.filter((row) => row.crop === activeCropName)
    : [];
  const calculator =
    calculationUnit &&
    calculationPrice !== undefined &&
    (!useOwnPrice || ownPrice.trim() !== "") &&
    Object.values(inputs).every((value) => value !== "")
      ? calculateNetProceeds({
          quantity: Number(inputs.quantity),
          quotedPrice: calculationPrice,
          cultivationCost: Number(inputs.cultivationCost),
          transportCost: Number(inputs.transportCost),
          sellingCost: Number(inputs.sellingCost),
          handlingCost: Number(inputs.handlingCost),
          lossPercent: Number(inputs.lossPercent),
        })
      : null;
  const allListings = [...ownListings, ...MARKET_LISTINGS];
  const listingLocations = [...new Set(allListings.map((listing) => listing.location))].sort();
  const listings = allListings.filter((listing) => {
    const query = listingSearch.trim().toLocaleLowerCase();
    return (
      (listingFilter === "all" ||
        (listingFilter === "saved"
          ? savedListings.includes(listing.id)
          : listing.type === listingFilter)) &&
      (listingLocation === "all" || listing.location === listingLocation) &&
      (!query ||
        [
          listing.title,
          listing.titleBn,
          listing.crop,
          listing.cropBn,
          listing.seller,
          listing.sellerBn,
          listing.location,
          listing.locationBn,
        ].some((value) => value?.toLocaleLowerCase().includes(query)))
    );
  });
  const firstPoint = history[0];
  const lastPoint = history.at(-1);
  const historyChange =
    history.length > 1 && firstPoint.price > 0 && lastPoint
      ? ((lastPoint.price - firstPoint.price) / firstPoint.price) * 100
      : null;
  const chartHistory = history.flatMap((point, index) => {
    if (index > 0 && Date.parse(point.date) - Date.parse(history[index - 1].date) > 86_400_000) {
      return [
        {
          date: new Date(Date.parse(history[index - 1].date) + 86_400_000)
            .toISOString()
            .slice(0, 10),
          price: null,
        },
        point,
      ];
    }
    return [point];
  });
  const marketNote =
    meta.source === "dataset"
      ? t(
          "Dated reference dataset; source methodology and price type are unverified. Not a current official quotation.",
          "তারিখযুক্ত রেফারেন্স তথ্য; উৎসের পদ্ধতি ও দরের ধরন যাচাই করা হয়নি। এটি বর্তমান সরকারি দর নয়।",
        )
      : meta.isFallback
        ? t(
            "Showing a dated cached snapshot; it is not a live quotation.",
            "তারিখযুক্ত ক্যাশ স্ন্যাপশট দেখানো হচ্ছে; এটি লাইভ দর নয়।",
          )
        : meta.source === "dam-space"
          ? t(
              "The Gradio market response does not include a report date or unit.",
              "Gradio বাজার তথ্যে প্রতিবেদনের তারিখ বা একক নেই।",
            )
          : rows.length > 0 && !meta.reportedDate
            ? t(
                "The source did not provide a published report date.",
                "উৎসে প্রকাশিত প্রতিবেদনের তারিখ নেই।",
              )
            : meta.note;
  const chartConfig = { price: { label: t("Price", "দাম"), color: "var(--primary)" } };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-[0.22em] text-primary">
          {t("Decision support", "সিদ্ধান্ত সহায়তা")}
        </p>
        <h1 className="text-2xl font-bold font-display">
          {t("Market Intelligence", "বাজার বুদ্ধিমত্তা")}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {t(
            "Official quotations, genuine history, and farmer-entered economics in one view.",
            "সরকারি দর, প্রকৃত ইতিহাস ও কৃষকের দেওয়া হিসাব একসাথে।",
          )}
        </p>
      </header>

      {(profile.district || profile.crops.length > 0) && (
        <p className="text-sm text-muted-foreground">
          {t("Farm context", "খামারের তথ্য")}:{" "}
          {[profile.district, ...profile.crops.map((crop) => t(crop.name, crop.nameBn))]
            .filter(Boolean)
            .join(" · ")}
          {profile.isDemo && ` · ${t("Demo scenario", "ডেমো পরিস্থিতি")}`}
          {" · "}
          {t(
            "Choose a matching quotation below; no crop or market substitution is assumed.",
            "নিচে মিল থাকা দর বেছে নিন; ফসল বা বাজারের বিকল্প ধরে নেওয়া হয় না।",
          )}
        </p>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#121E16]/60 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-expanded={pricesOpen}
            onClick={() => setPricesOpen((open) => !open)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <LineChartIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2 font-semibold font-display">
                {t("Latest prices & trends", "সর্বশেষ দাম ও প্রবণতা")}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.freshness === "fresh" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-300"}`}
                >
                  {statusCopy(meta.freshness, t)}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {selectedRow
                  ? `${t(selectedRow.crop, selectedRow.cropBn)} · ৳${selectedRow.price.toLocaleString("en-IN")}${selectedRow.unit ? ` / ${selectedRow.unit}` : ""}`
                  : t(
                      "Open to inspect current quotations and history",
                      "বর্তমান দর ও ইতিহাস দেখতে খুলুন",
                    )}
              </span>
            </span>
            <ChevronDown
              className={`ml-auto h-4 w-4 shrink-0 transition-transform ${pricesOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => void loadMarket()}
            disabled={loading}
            aria-label={t("Refresh market prices", "বাজারের দাম রিফ্রেশ করুন")}
            className="rounded-lg border border-white/10 p-2 text-muted-foreground transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
        </div>
        {refreshError && (
          <p className="mt-2 text-xs text-amber-300">
            {t(
              "Refresh failed; the last available quotation remains visible.",
              "রিফ্রেশ ব্যর্থ; সর্বশেষ পাওয়া দর দেখানো হচ্ছে।",
            )}
          </p>
        )}
        {pricesOpen && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold font-display">
                    {t("Latest published quotations", "সর্বশেষ প্রকাশিত দর")}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${meta.freshness === "fresh" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-300"}`}
                  >
                    {statusCopy(meta.freshness, t)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Database className="h-3 w-3" />
                    {meta.source}
                  </span>
                  {meta.reportedDate && (
                    <span>
                      {t("Report date", "প্রতিবেদনের তারিখ")}: {dateLabel(meta.reportedDate)}
                    </span>
                  )}
                  {meta.observedDate && (
                    <span>
                      {t("Observed / fetched", "পর্যবেক্ষিত / সংগ্রহ")}:{" "}
                      {dateLabel(meta.observedDate)}
                    </span>
                  )}
                  {meta.fetchedAt && (
                    <span>
                      {t("Fetched", "সংগ্রহ")}: {dateLabel(meta.fetchedAt)}
                    </span>
                  )}
                  {selectedRow?.market && (
                    <span>
                      {t("Market", "বাজার")}: {selectedRow.market}
                    </span>
                  )}
                  {selectedRow?.priceType && (
                    <span>
                      {t("Price type", "দরের ধরন")}: {selectedRow.priceType}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t("Search commodity", "পণ্য খুঁজুন")}
                    className="w-48 rounded-lg border border-white/10 bg-background/40 py-2 pl-9 pr-3 text-sm outline-none focus:border-primary/50"
                  />
                </div>
                {priceTypes.length > 0 && (
                  <select
                    aria-label={t("Price type", "দরের ধরন")}
                    value={priceType}
                    onChange={(event) => setPriceType(event.target.value)}
                    className="rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-sm"
                  >
                    <option value="all">{t("All price types", "সব ধরনের দর")}</option>
                    {priceTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                )}
                {locations.length > 0 && (
                  <select
                    aria-label={t("Market location", "বাজারের অবস্থান")}
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    className="rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-sm"
                  >
                    <option value="all">{t("All locations", "সব অবস্থান")}</option>
                    {locations.map((place) => (
                      <option key={place} value={place}>
                        {place}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {statusCopy("loading", t)}
              </div>
            ) : visibleRows.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                {statusCopy("unavailable", t)}
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {cropGroups.map((group) => {
                  const isActive = activeCropName === group.crop;
                  const unitLabel = group.unit || t("Unit unknown", "একক অজানা");
                  return (
                    <button
                      type="button"
                      key={group.crop}
                      onClick={() => {
                        const closing = selectedCrop === group.crop;
                        setSelectedCrop(closing ? null : group.crop);
                        if (closing) setHoveredCrop(null);
                        setSelected((previous) =>
                          group.rows.some((row) => marketSeriesKey(row) === previous)
                            ? previous
                            : marketSeriesKey(group.rows[0]),
                        );
                      }}
                      onMouseEnter={() => setHoveredCrop(group.crop)}
                      onMouseLeave={() =>
                        setHoveredCrop((current) => (current === group.crop ? null : current))
                      }
                      aria-expanded={isActive}
                      className={`rounded-2xl border p-4 text-left transition ${isActive ? "border-primary/60 bg-primary/10" : "border-white/10 bg-background/30 hover:border-white/25"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">
                          {t(group.crop, group.cropBn ?? group.crop)}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isActive ? "rotate-180" : ""}`}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="mt-1 text-xl font-bold font-display">
                        {group.min === group.max
                          ? `৳${group.min.toLocaleString("en-IN")}`
                          : `৳${group.min.toLocaleString("en-IN")}–৳${group.max.toLocaleString("en-IN")}`}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {group.marketCount}{" "}
                        {t(
                          group.marketCount === 1 ? "location" : "locations",
                          "অবস্থান",
                        )}{" "}
                        · {unitLabel}
                      </div>
                      <div className="mt-2 text-[11px] text-muted-foreground">
                        {t(
                          "Click or hover to see prices by location",
                          "অবস্থান অনুযায়ী দর দেখতে ক্লিক বা হোভার করুন",
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {!loading && activeCropRows.length > 0 && (
              <div className="mt-4 rounded-xl border border-white/10 bg-background/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">
                      {t("Prices by location", "অবস্থান অনুযায়ী দর")}:{" "}
                      {t(activeCropRows[0].crop, activeCropRows[0].cropBn ?? activeCropRows[0].crop)}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t(
                        `${activeCropRows.length} quotations. Select a location to view its history and use it in the calculator.`,
                        `${activeCropRows.length}টি দর। ইতিহাস দেখতে ও হিসাবে ব্যবহার করতে একটি অবস্থান বেছে নিন।`,
                      )}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {activeCropRows.map((row) => {
                    const key = marketSeriesKey(row);
                    const rowLocation =
                      row.market ??
                      row.upazila ??
                      row.district ??
                      t("Unknown location", "অজানা অবস্থান");
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => {
                          setSelected(key);
                          setSelectedCrop(row.crop);
                        }}
                        aria-pressed={selected === key}
                        className={`flex flex-col gap-1 rounded-lg border px-3 py-2 text-left text-sm transition ${selected === key ? "border-primary/60 bg-primary/10" : "border-white/10 bg-background/25 hover:border-white/25"}`}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="truncate font-medium">{rowLocation}</span>
                          <strong className="shrink-0">
                            ৳{row.price.toLocaleString("en-IN")} /{" "}
                            {row.unit || t("unit unknown", "একক অজানা")}
                          </strong>
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {[
                            row.reportedDate || row.observedDate
                              ? dateLabel(row.reportedDate || row.observedDate || "")
                              : "",
                            row.priceType,
                            row.grade,
                            row.min != null && row.max != null && row.min !== row.max
                              ? `৳${row.min}–৳${row.max}`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {marketNote && (
              <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {marketNote}
              </p>
            )}
            {meta.sourceUrl && (
              <a
                href={meta.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-xs text-primary underline"
              >
                {t("Open source", "উৎস দেখুন")}
              </a>
            )}
          </div>
        )}
      </section>

      {pricesOpen && selectedRow && (
        <section className="grid gap-4 lg:grid-cols-[1.4fr_0.6fr]">
          <div className="rounded-2xl border border-white/10 bg-[#121E16]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-semibold font-display">
                  <LineChartIcon className="h-4 w-4 text-primary" />
                  {t("Observed price history", "পর্যবেক্ষিত দামের ইতিহাস")}
                </h2>
                <p className="mt-1 text-sm">
                  {[
                    t(selectedRow.crop, selectedRow.cropBn),
                    selectedRow.market ?? selectedRow.district,
                    selectedRow.grade,
                    selectedRow.priceType,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(
                    "Gaps are preserved; no forecast is shown.",
                    "ফাঁক রাখা হয়েছে; কোনো পূর্বাভাস দেখানো হচ্ছে না।",
                  )}
                </p>
              </div>
              <div className="flex gap-1 rounded-lg bg-accent p-1">
                {(["30D", "90D", "1Y", "ALL"] as const).map((value) => (
                  <button
                    type="button"
                    key={value}
                    onClick={() => setRange(value)}
                    className={`rounded-md px-2 py-1 text-xs ${range === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
            {historyLoading ? (
              <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("Loading history…", "ইতিহাস লোড হচ্ছে…")}
              </div>
            ) : history.length > 1 ? (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/5 bg-background/20 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    {t("Observed points", "পর্যবেক্ষিত পয়েন্ট")}:{" "}
                    <strong className="text-foreground">{history.length}</strong>
                  </span>
                  {historyChange !== null && (
                    <span className={historyChange >= 0 ? "text-emerald-400" : "text-rose-300"}>
                      {historyChange >= 0 ? "↗" : "↘"} {Math.abs(historyChange).toFixed(1)}%{" "}
                      {t("over selected window", "নির্বাচিত সময়ের পরিবর্তন")}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    {t(
                      "Line breaks show missing observations, not predictions.",
                      "লাইন ভাঙা মানে পর্যবেক্ষণ নেই, পূর্বাভাস নয়।",
                    )}
                  </span>
                </div>
                <ChartContainer config={chartConfig} className="mt-3 h-[250px] w-full">
                  <LineChart data={chartHistory} margin={{ left: 4, right: 12, top: 8, bottom: 0 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(255,255,255,0.08)"
                    />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11 }}
                      tickFormatter={dateLabel}
                      minTickGap={24}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11 }}
                      width={56}
                      domain={["auto", "auto"]}
                    />
                    <ChartTooltip
                      labelFormatter={dateLabel}
                      content={
                        <ChartTooltipContent
                          formatter={(value) => (
                            <div className="grid gap-1 text-xs">
                              <span>
                                ৳{Number(value).toLocaleString("en-IN")} /{" "}
                                {selectedRow.unit || t("unit unknown", "একক অজানা")}
                              </span>
                              <span className="text-muted-foreground">
                                {[
                                  selectedRow.market,
                                  selectedRow.priceType,
                                  selectedRow.grade,
                                  selectedRow.source,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </div>
                          )}
                        />
                      }
                    />
                    <Line
                      type="linear"
                      dataKey="price"
                      stroke="var(--color-price)"
                      strokeWidth={2}
                      connectNulls={false}
                      dot={{ r: 3 }}
                      activeDot={{ r: 4 }}
                    />
                  </LineChart>
                </ChartContainer>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="pb-2">{t("Observation date", "তারিখ")}</th>
                        <th className="pb-2">{t("Observed price", "পর্যবেক্ষিত দর")}</th>
                        <th className="pb-2">{t("Source", "উৎস")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history
                        .slice(-5)
                        .reverse()
                        .map((point) => (
                          <tr key={point.date} className="border-t border-white/5">
                            <td className="py-2">{dateLabel(point.date)}</td>
                            <td className="py-2">
                              ৳{point.price.toLocaleString("en-IN")} /{" "}
                              {selectedRow.unit || t("unit unknown", "একক অজানা")}
                            </td>
                            <td className="py-2">{selectedRow.source}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="py-12 text-sm text-muted-foreground">
                {t(
                  "Not enough compatible history yet.",
                  "এখনও পর্যাপ্ত সামঞ্জস্যপূর্ণ ইতিহাস নেই।",
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#121E16]/60 p-4">
            <h2 className="font-semibold font-display">
              {t("Break-even & net proceeds", "ব্রেক-ইভেন ও নিট আয়")}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "Enter every assumption. Enter 0 when a cost or loss does not apply.",
                "প্রতিটি হিসাব দিন। খরচ বা ক্ষতি না থাকলে ০ লিখুন।",
              )}
            </p>
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={useOwnPrice}
                onChange={(event) => setUseOwnPrice(event.target.checked)}
              />
              {t("Use my own sale price and unit", "আমার বিক্রয়দর ও একক ব্যবহার করুন")}
            </label>
            {useOwnPrice && (
              <div className="mt-3 space-y-3 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
                <p className="text-xs text-muted-foreground">
                  {t(
                    "Your assumption, separate from the source quotation. All costs and proceeds use BDT.",
                    "আপনার দেওয়া অনুমান, উৎসের দর থেকে আলাদা। সব খরচ ও আয় টাকায়।",
                  )}
                </p>
                <label className="block text-xs text-muted-foreground">
                  {t("Sale price (BDT per unit)", "বিক্রয়দর (প্রতি একক টাকা)")}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ownPrice}
                    onChange={(event) => setOwnPrice(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="block text-xs text-muted-foreground">
                  {t("Sale unit", "বিক্রয়ের একক")}
                  <input
                    value={ownUnit}
                    onChange={(event) => setOwnUnit(event.target.value)}
                    placeholder={t("e.g. kg", "যেমন কেজি")}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>
            )}
            <div className="mt-4 space-y-3">
              {(
                [
                  ["quantity", "Sale quantity", "বিক্রির পরিমাণ"],
                  ["cultivationCost", "Cultivation cost (BDT)", "চাষের খরচ (টাকা)"],
                  ["transportCost", "Transport cost (BDT)", "পরিবহন খরচ (টাকা)"],
                  ["sellingCost", "Selling / fees (BDT)", "বিক্রয় / ফি (টাকা)"],
                  ["handlingCost", "Handling / storage (BDT)", "ব্যবস্থাপনা / সংরক্ষণ (টাকা)"],
                  [
                    "lossPercent",
                    "Expected loss % (enter 0 if none)",
                    "সম্ভাব্য ক্ষতি % (না থাকলে ০)",
                  ],
                ] as const
              ).map(([key, label, labelBn]) => (
                <label key={key} className="block text-xs text-muted-foreground">
                  {key === "quantity"
                    ? `${t(label, labelBn)} (${calculationUnit || t("unit unknown", "একক অজানা")})`
                    : t(label, labelBn)}
                  <input
                    aria-label={t(label, labelBn)}
                    type="number"
                    min="0"
                    step="any"
                    value={inputs[key]}
                    onChange={(event) =>
                      setInputs((current) => ({ ...current, [key]: event.target.value }))
                    }
                    placeholder="0"
                    className="mt-1 w-full rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-sm text-foreground outline-none focus:border-primary/50"
                  />
                </label>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
              {calculator ? (
                <div className="grid grid-cols-2 gap-2">
                  <span>{t("Break-even / unit", "প্রতি ইউনিট ব্রেক-ইভেন")}</span>
                  <strong>৳{calculator.breakEvenPrice.toFixed(2)}</strong>
                  <span>{t("Gross margin", "মোট মার্জিন")}</span>
                  <strong>৳{calculator.grossMargin.toFixed(2)}</strong>
                  <span>{t("Estimated net proceeds", "আনুমানিক নিট আয়")}</span>
                  <strong
                    className={calculator.netProceeds >= 0 ? "text-emerald-400" : "text-red-400"}
                  >
                    ৳{calculator.netProceeds.toFixed(2)}
                  </strong>
                </div>
              ) : (
                <span className="text-muted-foreground">
                  {t(
                    calculationUnit
                      ? "Enter a positive quantity, all costs, and expected loss (use 0 if none)."
                      : "Calculation unavailable: the source did not provide a quote unit.",
                    calculationUnit
                      ? "ধনাত্মক পরিমাণ, সব খরচ ও সম্ভাব্য ক্ষতি লিখুন (না থাকলে ০)।"
                      : "হিসাব করা যাচ্ছে না: উৎসে দরের একক দেওয়া নেই।",
                  )}
                </span>
              )}
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              {t(
                useOwnPrice
                  ? "Estimate based on your entered sale price and unit, not an official quotation."
                  : "Estimate only. Quoted price is an observed reference and may not match your sale.",
                useOwnPrice
                  ? "আপনার দেওয়া বিক্রয়দর ও এককের ভিত্তিতে অনুমান, সরকারি দর নয়।"
                  : "শুধু অনুমান। উদ্ধৃত দরটি পর্যবেক্ষিত রেফারেন্স; আপনার বিক্রয়দর আলাদা হতে পারে।",
              )}
            </p>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#121E16]/60 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-primary">
              {t("Community board", "কমিউনিটি বোর্ড")}
            </p>
            <h2 className="mt-1 text-xl font-semibold font-display">
              {t("Buy & sell with nearby farmers", "পাশের কৃষকের সাথে কেনাবেচা")}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> {t("Post a listing", "তালিকা যোগ করুন")}
          </button>
        </div>
        <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t(
            "Example farmer profiles are demo data. Listings you add and messages you draft stay in this browser; they are not sent to sellers or other users.",
            "কৃষকের উদাহরণগুলো ডেমো তথ্য। আপনার যোগ করা তালিকা ও বার্তা এই ব্রাউজারেই থাকে; বিক্রেতা বা অন্য ব্যবহারকারীর কাছে পাঠানো হয় না।",
          )}
        </p>
        {notice && (
          <p
            role="status"
            className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-muted-foreground"
          >
            {notice === "listing"
              ? t(
                  "Your demo listing is saved in this browser.",
                  "আপনার ডেমো তালিকা এই ব্রাউজারে সংরক্ষিত হয়েছে।",
                )
              : notice === "message"
                ? t(
                    "Your demo message is saved locally; the sample seller will not receive it.",
                    "আপনার ডেমো বার্তা স্থানীয়ভাবে সংরক্ষিত; নমুনা বিক্রেতা এটি পাবেন না।",
                  )
                : t(
                    "Browser storage is unavailable; this change was not saved.",
                    "ব্রাউজার স্টোরেজ পাওয়া যাচ্ছে না; পরিবর্তনটি সংরক্ষিত হয়নি।",
                  )}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1 overflow-x-auto rounded-lg bg-accent p-1">
            {(["all", "sell", "buy", "saved"] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={listingFilter === value}
                onClick={() => setListingFilter(value)}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs transition ${listingFilter === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {value === "all"
                  ? t("All posts", "সব তালিকা")
                  : value === "sell"
                    ? t("Selling", "বিক্রি")
                    : value === "buy"
                      ? t("Buying", "কেনা")
                      : t("Saved", "সংরক্ষিত")}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                value={listingSearch}
                onChange={(event) => setListingSearch(event.target.value)}
                aria-label={t("Search listings", "তালিকা খুঁজুন")}
                placeholder={t("Crop, name, or area", "ফসল, নাম বা এলাকা")}
                className="w-full rounded-lg border border-white/10 bg-background/40 py-2 pl-9 pr-3 text-sm outline-none focus:border-primary/50"
              />
            </div>
            {listingLocations.length > 0 && (
              <select
                aria-label={t("Listing area", "তালিকার এলাকা")}
                value={listingLocation}
                onChange={(event) => setListingLocation(event.target.value)}
                className="rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-sm"
              >
                <option value="all">{t("All areas", "সব এলাকা")}</option>
                {listingLocations.map((place) => (
                  <option key={place} value={place}>
                    {place}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {listings.map((listing) => {
            const saved = savedListings.includes(listing.id);
            const own = ownListings.some((item) => item.id === listing.id);
            const relevantMessages = messages.filter(
              (message) => message.listingId === listing.id,
            ).length;
            return (
              <article
                key={listing.id}
                className="group rounded-2xl border border-white/10 bg-background/25 p-4 transition hover:border-emerald-400/30 hover:bg-background/35"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${listing.type === "sell" ? "bg-emerald-400/10 text-emerald-300" : "bg-sky-400/10 text-sky-300"}`}
                      >
                        {listing.type === "sell"
                          ? t("For sale", "বিক্রির জন্য")
                          : t("Wanted", "কিনতে চাই")}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {own
                          ? t("Your browser demo", "আপনার ব্রাউজার ডেমো")
                          : t("Sample farmer", "নমুনা কৃষক")}
                      </span>
                    </div>
                    <h3 className="mt-2 truncate font-semibold">
                      {t(listing.title, listing.titleBn)}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">{listing.seller}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xl font-bold font-display">
                      ৳{listing.price.toLocaleString("en-IN")}
                    </div>
                    <div className="text-xs text-muted-foreground">/ {listing.unit}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" /> {listing.quantity}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />{" "}
                    {t(listing.location, listing.locationBn)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> {listing.date}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                  <span className="text-[11px] text-muted-foreground">
                    {relevantMessages
                      ? t(
                          `${relevantMessages} saved message(s) in this browser`,
                          `এই ব্রাউজারে ${relevantMessages}টি বার্তা`,
                        )
                      : t(
                          "Sample offer · contact details not provided",
                          "নমুনা প্রস্তাব · যোগাযোগের তথ্য নেই",
                        )}
                  </span>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = saved
                          ? savedListings.filter((id) => id !== listing.id)
                          : [...savedListings, listing.id];
                        if (persistDemo(ownListings, next, messages)) {
                          setSavedListings(next);
                          setNotice(null);
                        }
                      }}
                      aria-pressed={saved}
                      aria-label={
                        saved
                          ? t("Remove saved listing", "সংরক্ষণ বাতিল করুন")
                          : t("Save listing", "তালিকা সংরক্ষণ করুন")
                      }
                      className={`rounded-lg border p-2 transition focus-visible:ring-2 focus-visible:ring-primary ${saved ? "border-primary/40 bg-primary/10 text-primary" : "border-white/10 text-muted-foreground hover:text-primary"}`}
                    >
                      {saved ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContact(listing);
                        setNotice(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium transition hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />{" "}
                      {t("Message", "বার্তা")}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {listings.length === 0 && (
          <p className="rounded-xl border border-dashed border-white/10 py-10 text-center text-sm text-muted-foreground">
            {t("No listings match these filters.", "এই ফিল্টারে কোনো তালিকা নেই।")}
          </p>
        )}
      </section>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#101A13] text-foreground sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("Post a demo listing", "ডেমো তালিকা যোগ করুন")}</DialogTitle>
            <DialogDescription>
              {t(
                "This listing will be saved only in your browser.",
                "এই তালিকা শুধু আপনার ব্রাউজারে সংরক্ষিত হবে।",
              )}
            </DialogDescription>
          </DialogHeader>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const crop = String(data.get("crop") ?? "").trim();
              const price = Number(data.get("price"));
              const unit = String(data.get("unit") ?? "").trim();
              const quantity = String(data.get("quantity") ?? "").trim();
              const locationName = String(data.get("location") ?? "").trim();
              if (
                !crop ||
                !Number.isFinite(price) ||
                price <= 0 ||
                !unit ||
                !quantity ||
                !locationName
              )
                return;
              const type = data.get("type") === "buy" ? "buy" : "sell";
              const listing: Listing = {
                id: Date.now(),
                type,
                crop,
                cropBn: crop,
                title: `${type === "sell" ? "Offering" : "Looking to buy"} ${crop}`,
                titleBn: `${type === "sell" ? "বিক্রি করতে চাই" : "কিনতে চাই"} ${crop}`,
                price,
                unit,
                quantity,
                location: locationName,
                locationBn: locationName,
                date: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
                seller: user?.name || t("Local demo farmer", "স্থানীয় ডেমো কৃষক"),
                sellerBn: user?.name || t("স্থানীয় ডেমো কৃষক", "স্থানীয় ডেমো কৃষক"),
              };
              const next = [listing, ...ownListings];
              if (persistDemo(next, savedListings, messages)) {
                setOwnListings(next);
                setCreateOpen(false);
                setNotice("listing");
              }
            }}
          >
            <label className="grid gap-1 text-sm">
              {t("Post type", "তালিকার ধরন")}
              <select
                name="type"
                className="rounded-lg border border-white/10 bg-background/50 px-3 py-2 text-foreground"
              >
                <option value="sell">{t("Offering a crop", "ফসল বিক্রি")}</option>
                <option value="buy">{t("Looking to buy", "কিনতে চাই")}</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              {t("Crop / product", "ফসল / পণ্য")}
              <input
                name="crop"
                required
                maxLength={60}
                className="rounded-lg border border-white/10 bg-background/50 px-3 py-2"
                placeholder={t("e.g. Tomato", "যেমন টমেটো")}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm">
                {t("Price (BDT)", "দাম (টাকা)")}
                <input
                  name="price"
                  required
                  type="number"
                  min="0.01"
                  step="any"
                  className="rounded-lg border border-white/10 bg-background/50 px-3 py-2"
                  placeholder="৳"
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t("Unit", "একক")}
                <input
                  name="unit"
                  required
                  maxLength={24}
                  className="rounded-lg border border-white/10 bg-background/50 px-3 py-2"
                  placeholder={t("e.g. kg", "যেমন কেজি")}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm">
                {t("Quantity", "পরিমাণ")}
                <input
                  name="quantity"
                  required
                  maxLength={40}
                  className="rounded-lg border border-white/10 bg-background/50 px-3 py-2"
                  placeholder={t("e.g. 200 kg", "যেমন ২০০ কেজি")}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t("Area", "এলাকা")}
                <input
                  name="location"
                  required
                  maxLength={60}
                  defaultValue={profile.district || user?.district || ""}
                  className="rounded-lg border border-white/10 bg-background/50 px-3 py-2"
                  placeholder={t("District / market", "জেলা / বাজার")}
                />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("Sample account name shown: ", "নমুনা অ্যাকাউন্টের নাম: ")}
              {user?.name || t("Local demo farmer", "স্থানীয় ডেমো কৃষক")}
            </p>
            <button
              type="submit"
              className="mt-1 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
            >
              {t("Save demo listing", "ডেমো তালিকা সংরক্ষণ করুন")}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!contact}
        onOpenChange={(open) => {
          if (!open) setContact(null);
        }}
      >
        <DialogContent className="border-white/10 bg-[#101A13] text-foreground sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t("Message about this listing", "এই তালিকা সম্পর্কে বার্তা")}
            </DialogTitle>
            <DialogDescription>
              {contact ? `${t(contact.title, contact.titleBn)} · ${contact.seller}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="mt-3 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!contact) return;
              const formData = new FormData(event.currentTarget);
              const message = String(formData.get("message") ?? "").trim();
              if (!message) return;
              const next = [
                ...messages,
                { listingId: contact.id, message, createdAt: new Date().toISOString() },
              ];
              if (persistDemo(ownListings, savedListings, next)) {
                setMessages(next);
                setContact(null);
                setNotice("message");
              }
            }}
          >
            <label className="grid gap-1 text-sm">
              {t("Your message", "আপনার বার্তা")}
              <textarea
                name="message"
                required
                maxLength={500}
                rows={4}
                className="resize-y rounded-lg border border-white/10 bg-background/50 px-3 py-2"
                placeholder={t(
                  "Ask about quantity, price, or timing…",
                  "পরিমাণ, দাম বা সময় সম্পর্কে জিজ্ঞাসা করুন…",
                )}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              {t(
                "Local demo only: this does not send anything to the sample farmer.",
                "শুধু স্থানীয় ডেমো: নমুনা কৃষকের কাছে বার্তা যাবে না।",
              )}
            </p>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              {t("Save demo message", "ডেমো বার্তা সংরক্ষণ করুন")}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
