import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, CloudSun, ScanLine, Store } from "lucide-react";
import { FarmProfilePanel } from "@/components/dashboard/farm-profile-panel";
import { SoilSummary } from "@/components/dashboard/soil-summary";
import { TodaysBrief } from "@/components/dashboard/todays-brief";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/dashboard/")({
  component: DashboardHome,
});

const QUICK_LINKS = [
  {
    href: "/dashboard/weather",
    icon: CloudSun,
    en: "Weather",
    bn: "আবহাওয়া",
    color: "text-sky-500",
    bg: "bg-sky-500/10",
  },
  {
    href: "/dashboard/disease",
    icon: ScanLine,
    en: "Scan a crop",
    bn: "ফসল স্ক্যান",
    color: "text-amber-500",
    bg: "bg-amber-500/10",
  },
  {
    href: "/dashboard/crop-calendar",
    icon: CalendarDays,
    en: "Crop calendar",
    bn: "ফসল ক্যালেন্ডার",
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
  },
  {
    href: "/dashboard/marketplace",
    icon: Store,
    en: "Market intelligence",
    bn: "বাজার তথ্য",
    color: "text-orange-500",
    bg: "bg-orange-500/10",
  },
] as const;

function DashboardHome() {
  const { t } = useLang();
  const { user } = useAuth();
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-8">
      <header className="relative overflow-hidden rounded-3xl border border-emerald-900/10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-700 via-emerald-900 to-[#12251b] px-6 py-7 text-white shadow-sm md:px-8 md:py-9">
        <div className="pointer-events-none absolute -right-8 -top-16 h-64 w-64 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-10 h-48 w-48 rounded-full border border-white/10" />
        <div className="relative max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-200">
            {t("KrishiBondhu · Farm intelligence", "কৃষিবন্ধু · খামার তথ্য")}
          </div>
          <h1 className="mt-2 text-3xl font-bold font-display md:text-4xl">
            {firstName
              ? t(`Welcome, ${firstName}`, `স্বাগতম, ${firstName}`)
              : t("Your farm, in focus", "আপনার খামারের সারসংক্ষেপ")}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-emerald-50/80 md:text-base">
            {t(
              "A clear view of your farm profile, crop observations, field weather and market references.",
              "আপনার খামারের প্রোফাইল, ফসল পর্যবেক্ষণ, মাঠের আবহাওয়া ও বাজারের তথ্য এক জায়গায়।",
            )}
          </p>
        </div>
      </header>

      <section
        aria-label={t("Quick actions", "দ্রুত কাজ")}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {QUICK_LINKS.map(({ href, icon: Icon, en, bn, color, bg }) => (
          <Link
            key={href}
            to={href as never}
            className="group flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}
            >
              <Icon className={`h-5 w-5 ${color}`} />
            </span>
            <span className="text-sm font-semibold leading-tight group-hover:text-primary">
              {t(en, bn)}
            </span>
          </Link>
        ))}
      </section>

      <TodaysBrief />
      <FarmProfilePanel />
      <SoilSummary />
    </div>
  );
}
