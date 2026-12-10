import { createFileRoute, Navigate, useLocation } from "@tanstack/react-router";
import { LangProvider } from "@/lib/i18n";
import { AuthLoader, AuthUnavailable, useAuth } from "@/lib/auth";
import { sanitizeRedirect } from "@/lib/redirect";
import { FarmProvider } from "@/lib/farm-context";
import { DashboardLayout } from "@/components/dashboard/layout";

export const Route = createFileRoute("/dashboard")({
  component: DashboardGate,
});

function DashboardGate() {
  const { user, loading, configured } = useAuth();
  const location = useLocation();

  if (!configured) return <AuthUnavailable />;
  if (loading) return <AuthLoader />;
  if (!user) {
    const redirect = sanitizeRedirect(location.href) ?? "/dashboard";
    return <Navigate to="/login" search={{ redirect }} replace />;
  }

  return (
    <LangProvider>
      <FarmProvider key={user.uid} ownerKey={user.uid} demoProfile={user.demoProfile}>
        <DashboardLayout key={user.uid} />
      </FarmProvider>
    </LangProvider>
  );
}
