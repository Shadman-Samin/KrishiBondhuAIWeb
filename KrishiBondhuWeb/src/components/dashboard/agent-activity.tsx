import { Check, ExternalLink, Loader2, Undo2, Workflow } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { AgentTraceStep, ChatLang } from "@/lib/model-api";
import type { AgentPage } from "@/lib/agent-actions";
import type { FarmProfile } from "@/lib/farm-context";

export type AgentActivity = {
  sessionId: string;
  trace: AgentTraceStep[];
  changes: { en: string; bn: string }[];
  pages: AgentPage[];
  before?: FarmProfile;
  after?: FarmProfile;
  undone?: boolean;
  undoReceipt?: string;
  error?: string;
};

const destinations = {
  weather: { to: "/dashboard/weather", en: "Open weather", bn: "আবহাওয়া দেখুন" },
  marketplace: { to: "/dashboard/marketplace", en: "Open market prices", bn: "বাজারদর দেখুন" },
  "crop-calendar": {
    to: "/dashboard/crop-calendar",
    en: "Open crop calendar",
    bn: "ফসল পঞ্জিকা খুলুন",
  },
  disease: { to: "/dashboard/disease", en: "Open disease detection", bn: "রোগ শনাক্তকরণ খুলুন" },
  soil: { to: "/dashboard/soil", en: "Open soil analysis", bn: "মাটি বিশ্লেষণ খুলুন" },
} as const;

const stepNames: Record<string, { en: string; bn: string }> = {
  plan: { en: "Task understood", bn: "অনুরোধ বোঝা হয়েছে" },
  read_farm: { en: "Farm profile checked", bn: "খামারের তথ্য দেখা হয়েছে" },
  get_weather: { en: "Weather checked", bn: "আবহাওয়া দেখা হয়েছে" },
  get_market_prices: { en: "Market quotations checked", bn: "বাজারদর দেখা হয়েছে" },
  add_crop: { en: "Crop change prepared", bn: "ফসলের পরিবর্তন প্রস্তুত" },
  update_crop: { en: "Crop change prepared", bn: "ফসলের পরিবর্তন প্রস্তুত" },
  update_profile: { en: "Farm change prepared", bn: "খামারের পরিবর্তন প্রস্তুত" },
  open_page: { en: "Page link prepared", bn: "পাতার লিংক প্রস্তুত" },
};

export function AgentModeSwitch({
  mode,
  onChange,
  disabled,
  available,
  lang,
}: {
  mode: "chat" | "agent";
  onChange: (mode: "chat" | "agent") => void;
  disabled: boolean;
  available: boolean;
  lang: ChatLang;
}) {
  return (
    <fieldset
      className="flex w-fit gap-1 rounded-xl bg-muted p-1"
      aria-label={lang === "bn" ? "পরামর্শের ধরন" : "Advisor mode"}
    >
      {(["chat", "agent"] as const).map((item) => (
        <label
          key={item}
          className={`relative flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${mode === item ? "bg-card text-primary shadow-sm" : "text-muted-foreground"} ${disabled || (item === "agent" && !available) ? "cursor-not-allowed opacity-50" : "hover:text-foreground"}`}
        >
          <input
            type="radio"
            name="advisor-mode"
            value={item}
            checked={mode === item}
            onChange={() => onChange(item)}
            disabled={disabled || (item === "agent" && !available)}
            className="sr-only"
          />
          {item === "agent" && <Workflow className="h-4 w-4" aria-hidden="true" />}
          {item === "chat"
            ? lang === "bn"
              ? "চ্যাট"
              : "Chat"
            : lang === "bn"
              ? "এজেন্ট"
              : "Agent"}
        </label>
      ))}
    </fieldset>
  );
}

export function AgentActivityPanel({
  activity,
  pending,
  lang,
  onUndo,
  disabled,
}: {
  activity?: AgentActivity;
  pending: boolean;
  lang: ChatLang;
  onUndo: () => void;
  disabled: boolean;
}) {
  const t = (en: string, bn: string) => (lang === "bn" ? bn : en);
  if (!activity && !pending) return null;
  return (
    <section
      className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm"
      aria-label={t("Agent activity", "এজেন্টের কাজ")}
    >
      <h3 className="flex items-center gap-2 font-semibold text-foreground">
        <Workflow className="h-4 w-4 text-primary" aria-hidden="true" />
        {t("Agent activity", "এজেন্টের কাজ")}
      </h3>
      {pending && (
        <p role="status" className="mt-3 flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t("Working on your task…", "আপনার কাজ করা হচ্ছে…")}
        </p>
      )}
      {activity && (
        <>
          {activity.trace.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-muted-foreground">
                {t("Steps and sources", "কাজের ধাপ ও উৎস")}
              </summary>
              <ol className="mt-3 space-y-3 border-l border-primary/20 pl-4">
                {activity.trace.map((step, index) => (
                  <li key={index}>
                    <p className="font-medium">
                      {step.status === "unavailable"
                        ? t("Step unavailable", "এই ধাপের তথ্য অনুপলব্ধ")
                        : (stepNames[step.node]?.[lang] ?? t("Task step", "কাজের ধাপ"))}
                    </p>
                    {typeof step.output === "string" && (
                      <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">
                        {step.output}
                      </p>
                    )}
                    {step.source && typeof step.source === "string" && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {step.source}
                        {step.reported_date ? ` · ${step.reported_date}` : ""}
                      </p>
                    )}
                    {step.source_url && /^https:\/\//.test(step.source_url) && (
                      <a
                        className="mt-1 inline-flex items-center gap-1 text-xs text-primary underline"
                        href={step.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("Source", "উৎস")}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {activity.changes.length > 0 && (
            <div className="mt-3 rounded-xl bg-card p-3">
              <p className="flex items-center gap-2 font-medium">
                <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                {activity.undone
                  ? t("Undo finished", "ফিরিয়ে নেওয়ার ধাপ শেষ")
                  : t("Saved in this browser", "এই ব্রাউজারে সংরক্ষিত")}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                {activity.changes.map((change, index) => (
                  <li key={index}>{change[lang]}</li>
                ))}
              </ul>
              {activity.undoReceipt && (
                <p className="mt-2 text-muted-foreground">{activity.undoReceipt}</p>
              )}
              {!activity.undone && (
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={disabled}
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                  {t("Undo changes", "পরিবর্তন ফিরিয়ে নিন")}
                </button>
              )}
            </div>
          )}
          {activity.error && (
            <p role="alert" className="mt-3 text-destructive">
              {activity.error}
            </p>
          )}
          {activity.pages.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {activity.pages.map((page) => (
                <Link
                  key={page}
                  to={destinations[page].to}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-primary/25 bg-card px-3 text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {destinations[page][lang]}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
