import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  Mail,
  MapPin,
  Sprout,
} from "lucide-react";
import heroImg from "@/assets/hero-farmer.jpg";
import { LangProvider, useLang } from "@/lib/i18n";
import { AuthLoader, AuthUnavailable, DEMO_ACCOUNTS, useAuth } from "@/lib/auth";
import { authErrorText, type LocalizedMessage } from "@/lib/auth-messages";
import { sanitizeRedirect } from "@/lib/redirect";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  component: LoginWithProvider,
});

type Mode = "signin" | "signup" | "reset";
type FormValues = { name: string; email: string; password: string };

function LoginWithProvider() {
  return (
    <LangProvider>
      <LoginPage />
    </LangProvider>
  );
}

function LoginPage() {
  const { t } = useLang();
  const { user, loading, configured, signIn, signUp, signInDemo, signInWithGoogle, resetPassword } =
    useAuth();
  const { redirect } = Route.useSearch();
  const destination = useMemo(() => sanitizeRedirect(redirect) ?? "/dashboard", [redirect]);

  const [mode, setMode] = useState<Mode>("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<LocalizedMessage | null>(null);
  const [notice, setNotice] = useState<LocalizedMessage | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) window.location.replace(destination);
  }, [loading, user, destination]);

  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string(),
          email: z
            .string()
            .min(1, t("Email is required.", "ইমেইল দিন।"))
            .email(t("Enter a valid email.", "একটি বৈধ ইমেইল দিন।")),
          password: z.string(),
        })
        .superRefine((values, ctx) => {
          if (mode !== "reset" && values.password.length < 6) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["password"],
              message: t("At least 6 characters.", "কমপক্ষে ৬ অক্ষর।"),
            });
          }
          if (mode === "signup" && !values.name.trim()) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["name"],
              message: t("Enter your name.", "আপনার নাম দিন।"),
            });
          }
        }),
    [mode, t],
  );

  const resolver = useMemo<Resolver<FormValues>>(
    () => async (values) => {
      const parsed = schema.safeParse(values);
      if (parsed.success) return { values: parsed.data, errors: {} };
      const fieldErrors: FieldErrors<FormValues> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof FormValues;
        if (!field || fieldErrors[field]) continue;
        fieldErrors[field] = { type: "custom", message: issue.message };
      }
      return { values: {}, errors: fieldErrors };
    },
    [schema],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver,
    defaultValues: { name: "", email: "", password: "" },
  });

  function switchMode(next: Mode) {
    setMode(next);
    setFormError(null);
    setNotice(null);
    setShowPassword(false);
  }

  async function onSubmit(values: FormValues) {
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === "signin") {
        await signIn(values.email, values.password);
      } else if (mode === "signup") {
        await signUp(values.name, values.email, values.password);
      } else {
        await resetPassword(values.email);
        setNotice({
          en: "If an account exists, a reset link has been sent.",
          bn: "অ্যাকাউন্ট থাকলে একটি রিসেট লিংক পাঠানো হয়েছে।",
        });
      }
    } catch (error) {
      setFormError(authErrorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setFormError(authErrorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function onDemoSignIn(uid: string) {
    setFormError(null);
    setBusy(true);
    try {
      await signInDemo(uid);
      window.location.replace(destination);
    } catch (error) {
      setFormError(authErrorText(error));
      setBusy(false);
    }
  }

  if (!configured) return <AuthUnavailable />;
  if (user) return <AuthLoader />;

  const title =
    mode === "signup"
      ? t("Create your account", "আপনার অ্যাকাউন্ট তৈরি করুন")
      : mode === "reset"
        ? t("Reset your password", "পাসওয়ার্ড রিসেট")
        : t("Welcome back", "আবার স্বাগতম");
  const subtitle =
    mode === "signup"
      ? t("Start your smarter farming journey.", "স্মার্ট চাষের যাত্রা শুরু করুন।")
      : mode === "reset"
        ? t("We'll email you a reset link.", "আমরা আপনার ইমেইলে রিসেট লিংক পাঠাব।")
        : t("Sign in to your KrishiBondhu dashboard.", "কৃষিবন্ধু ড্যাশবোর্ডে সাইন ইন করুন।");

  const fieldClass =
    "mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40";
  const errorClass = "mt-1 text-xs text-destructive";

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-2">
        <div className="relative hidden overflow-hidden lg:block">
          <img src={heroImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A110D] via-[#0A110D]/70 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-12">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
              <Leaf className="h-6 w-6 text-primary-foreground" />
            </div>
            <h2 className="font-display text-4xl font-semibold text-foreground">
              {t("Grow with confidence.", "আত্মবিশ্বাসে চাষ করুন।")}
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#8B9B90]">
              {t(
                "Disease detection, bilingual advice and live market prices — all in one farming companion.",
                "রোগ নির্ণয়, দ্বিভাষিক পরামর্শ ও লাইভ বাজারদর — সব একটি কৃষি সহচরে।",
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center px-6 py-10 sm:px-10">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
                <Leaf className="h-5 w-5 text-primary-foreground" />
              </div>
              <span className="font-display font-semibold text-foreground">
                {t("KrishiBondhu AI", "কৃষিবন্ধু এআই")}
              </span>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-1 h-10 w-1 shrink-0 rounded-full bg-primary" />
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
                  {title}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {t(formError.en, formError.bn)}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="mt-5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary"
              >
                {t(notice.en, notice.bn)}
              </p>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              {mode === "signup" && (
                <div>
                  <label htmlFor="name" className="text-sm font-medium text-foreground">
                    {t("Full name", "পুরো নাম")}
                  </label>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    aria-invalid={!!errors.name}
                    className={fieldClass}
                    placeholder={t("Your name", "আপনার নাম")}
                    {...register("name")}
                  />
                  {errors.name && <p className={errorClass}>{errors.name.message}</p>}
                </div>
              )}

              <div>
                <label htmlFor="email" className="text-sm font-medium text-foreground">
                  {t("Email address", "ইমেইল ঠিকানা")}
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  className={fieldClass}
                  placeholder="you@example.com"
                  {...register("email")}
                />
                {errors.email && <p className={errorClass}>{errors.email.message}</p>}
              </div>

              {mode !== "reset" && (
                <div>
                  <label htmlFor="password" className="text-sm font-medium text-foreground">
                    {t("Password", "পাসওয়ার্ড")}
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      aria-invalid={!!errors.password}
                      className={`${fieldClass} pr-11`}
                      placeholder="••••••••"
                      {...register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? t("Hide password", "পাসওয়ার্ড লুকান")
                          : t("Show password", "পাসওয়ার্ড দেখুন")
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && <p className={errorClass}>{errors.password.message}</p>}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-glow transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "signin" ? (
                  <ArrowRight className="h-4 w-4" />
                ) : mode === "signup" ? (
                  <Mail className="h-4 w-4" />
                ) : null}
                {mode === "signin"
                  ? t("Sign in", "সাইন ইন")
                  : mode === "signup"
                    ? t("Create account", "অ্যাকাউন্ট তৈরি করুন")
                    : t("Send reset link", "রিসেট লিংক পাঠান")}
              </button>
            </form>

            {mode !== "reset" && (
              <section className="mt-6 rounded-2xl border border-primary/20 bg-primary/[0.04] p-3.5">
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {t("Quick showcase", "দ্রুত ডেমো দেখুন")}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {t(
                      "Choose a sample farmer to open a ready-to-explore farm profile.",
                      "প্রস্তুত খামারের প্রোফাইল দেখতে একজন নমুনা কৃষক বেছে নিন।",
                    )}
                  </p>
                </div>
                <div className="space-y-2">
                  {DEMO_ACCOUNTS.map((account) => (
                    <button
                      key={account.uid}
                      type="button"
                      onClick={() => void onDemoSignIn(account.uid)}
                      disabled={busy}
                      className="group flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-wait disabled:opacity-60"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sprout className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">
                          {t(account.name, account.nameBn)}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {t(account.district, account.districtBn)} ·{" "}
                          {t(account.crop, account.cropBn)}
                        </span>
                      </span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                  {t(
                    "No password needed. Demo changes are saved in this browser.",
                    "পাসওয়ার্ড লাগবে না। ডেমোর পরিবর্তন এই ব্রাউজারে সংরক্ষিত হবে।",
                  )}
                </p>
              </section>
            )}

            {mode !== "reset" && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  {t("or", "অথবা")}
                  <span className="h-px flex-1 bg-border" />
                </div>
                <button
                  type="button"
                  onClick={() => void onGoogle()}
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground shadow-card transition-colors hover:border-primary/40 disabled:opacity-60"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                    <path
                      fill="#4285F4"
                      d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 22c2.7 0 5-.9 6.6-2.5l-3.2-2.5c-.9.6-2 1-3.4 1a6 6 0 0 1-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.5l3.3 2.6A6 6 0 0 1 12 6Z"
                    />
                  </svg>
                  {t("Continue with Google", "গুগল দিয়ে চালিয়ে যান")}
                </button>
              </>
            )}

            <div className="mt-6 space-y-2 text-center text-sm">
              {mode === "signin" && (
                <>
                  <div>
                    <button
                      type="button"
                      onClick={() => switchMode("reset")}
                      className="text-primary hover:underline"
                    >
                      {t("Forgot password?", "পাসওয়ার্ড ভুলে গেছেন?")}
                    </button>
                  </div>
                  <div className="text-muted-foreground">
                    {t("New here?", "নতুন কি?")}{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("signup")}
                      className="font-medium text-primary hover:underline"
                    >
                      {t("Create an account", "অ্যাকাউন্ট তৈরি করুন")}
                    </button>
                  </div>
                </>
              )}
              {mode !== "signin" && (
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-4 w-4" />
                  {t("Back to sign in", "সাইন ইনে ফিরে যান")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
