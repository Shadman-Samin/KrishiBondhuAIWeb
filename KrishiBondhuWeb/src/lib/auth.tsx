import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { AlertTriangle } from "lucide-react";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";

export type User = {
  uid: string;
  name: string;
  email: string;
  district: string;
  avatar?: string;
  demoProfile?: "rice" | "vegetable" | "mixed";
};

type DemoAccount = User & {
  nameBn: string;
  districtBn: string;
  crop: string;
  cropBn: string;
};

export const DEMO_ACCOUNTS = [
  {
    uid: "demo-aman",
    name: "Aman rice grower",
    nameBn: "আমন ধান চাষি",
    email: "aman.demo@krishibondhu.local",
    district: "Comilla",
    districtBn: "কুমিল্লা",
    demoProfile: "rice",
    crop: "Aman rice · 2 bigha",
    cropBn: "আমন ধান · ২ বিঘা",
  },
  {
    uid: "demo-vegetable",
    name: "Vegetable farmer",
    nameBn: "সবজি চাষি",
    email: "vegetable.demo@krishibondhu.local",
    district: "Rajshahi",
    districtBn: "রাজশাহী",
    demoProfile: "vegetable",
    crop: "Tomato · 1 acre",
    cropBn: "টমেটো · ১ একর",
  },
  {
    uid: "demo-mixed",
    name: "Mixed crop farmer",
    nameBn: "মিশ্র ফসল চাষি",
    email: "mixed.demo@krishibondhu.local",
    district: "Sylhet",
    districtBn: "সিলেট",
    demoProfile: "mixed",
    crop: "Tea & potato · 3 acres",
    cropBn: "চা ও আলু · ৩ একর",
  },
] as const satisfies readonly DemoAccount[];

const DEMO_USER_KEY = "kb_demo_user_v1";

function readDemoUser(): User | null {
  try {
    const uid = localStorage.getItem(DEMO_USER_KEY);
    return DEMO_ACCOUNTS.find((account) => account.uid === uid) ?? null;
  } catch {
    return null;
  }
}

function writeDemoUser(uid: string | null) {
  try {
    if (uid) localStorage.setItem(DEMO_USER_KEY, uid);
    else localStorage.removeItem(DEMO_USER_KEY);
  } catch {
    // Demo sign-in still works for this tab when storage is unavailable.
  }
}

type AuthCtx = {
  user: User | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInDemo: (uid: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  isSignedIn: boolean;
};

const AuthContext = createContext<AuthCtx | null>(null);

function toAppUser(firebaseUser: FirebaseUser): User {
  let district = "Comilla";
  try {
    district = localStorage.getItem("kb_user_district") || district;
  } catch {
    /* storage unavailable */
  }
  return {
    uid: firebaseUser.uid,
    name: firebaseUser.displayName?.trim() || firebaseUser.email?.split("@")[0] || "Farmer",
    email: firebaseUser.email ?? "",
    district,
    avatar: firebaseUser.photoURL ?? undefined,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const demoUser = readDemoUser();
    if (demoUser) {
      setUser(demoUser);
      setLoading(false);
      return;
    }
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    let unsubscribe: (() => void) | undefined;
    let loadingTimeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const auth = getFirebaseAuth();
      unsubscribe = onAuthStateChanged(
        auth,
        (firebaseUser) => {
          setUser(readDemoUser() ?? (firebaseUser ? toAppUser(firebaseUser) : null));
          setLoading(false);
          if (loadingTimeout) clearTimeout(loadingTimeout);
        },
        () => {
          setLoading(false);
          if (loadingTimeout) clearTimeout(loadingTimeout);
        },
      );
      loadingTimeout = setTimeout(() => setLoading(false), 5000);
    } catch {
      setLoading(false);
    }
    return () => {
      clearTimeout(loadingTimeout);
      unsubscribe?.();
    };
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      user,
      loading,
      configured: true,
      isSignedIn: !!user,
      signIn: async (email, password) => {
        await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
      },
      signUp: async (name, email, password) => {
        const credential = await createUserWithEmailAndPassword(
          getFirebaseAuth(),
          email.trim(),
          password,
        );
        const displayName = name.trim();
        if (displayName) {
          try {
            await updateProfile(credential.user, { displayName });
          } catch {
            /* the account is still usable with a derived name */
          }
        }
      },
      signInDemo: async (uid) => {
        const account = DEMO_ACCOUNTS.find((item) => item.uid === uid);
        if (!account) throw new Error("Unknown demo profile");
        writeDemoUser(account.uid);
        setUser(account);
        setLoading(false);
        if (isFirebaseConfigured) {
          await firebaseSignOut(getFirebaseAuth()).catch(() => {});
        }
      },
      signInWithGoogle: async () => {
        await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
      },
      resetPassword: async (email) => {
        await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
      },
      signOut: async () => {
        writeDemoUser(null);
        setUser(null);
        if (isFirebaseConfigured) await firebaseSignOut(getFirebaseAuth());
      },
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// A context hook belongs beside its provider; Vite's refresh rule treats this export specially.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export function AuthLoader({ label = "Checking your session…" }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="flex items-center gap-3 text-sm text-muted-foreground" role="status">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        {label}
      </div>
    </div>
  );
}

export function AuthUnavailable() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="h-5 w-5" />
          <h1 className="font-display text-lg font-semibold text-foreground">
            Sign-in unavailable
          </h1>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Authentication is not configured for this deployment, so the dashboard is locked. Please
          contact the app administrator.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground" lang="bn">
          এই ইনস্টলেশনে সাইন ইন সেট করা নেই, তাই ড্যাশবোর্ড বন্ধ আছে। অ্যাডমিনের সাথে যোগাযোগ করুন।
        </p>
      </div>
    </div>
  );
}
