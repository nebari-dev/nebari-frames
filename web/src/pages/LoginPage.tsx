import { useState } from "react";
import { Navigate, useLocation } from "react-router";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { safeReturnTo } from "@/lib/auth/returnTo";
import { useAuth } from "@/lib/auth/useAuth";

// How the user got here: `failed` when the identity provider could not be
// reached, `rejected` when the API refused the token they already hold.
type LoginState = { from?: string; failed?: boolean; rejected?: boolean } | null;

export function LoginPage() {
  const { status, login } = useAuth();
  const state = useLocation().state as LoginState;
  const returnTo = safeReturnTo(state?.from);
  const [failed, setFailed] = useState(state?.failed ?? false);

  // A rejected token still counts as authenticated here. Sending it back would
  // be rejected again, bouncing between the two pages forever.
  if (status === "authenticated" && !state?.rejected) {
    return <Navigate to={returnTo} replace />;
  }
  return (
    <AuthLayout
      title="Sign in to Frames"
      description="Browse, author, and connect your organization's Frames."
    >
      {failed && (
        <p role="alert" className="text-sm text-destructive-foreground">
          Could not reach the sign-in service. Please try again.
        </p>
      )}
      <Button
        className="w-full"
        onClick={() => {
          setFailed(false);
          login(returnTo).catch(() => setFailed(true));
        }}
        loading={status === "loading"}
        loadingText="Signing in…"
      >
        Log in
      </Button>
    </AuthLayout>
  );
}
