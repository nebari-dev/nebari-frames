import { useEffect, useRef, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/lib/auth/useAuth";

export function RequireAuth() {
  const { status } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (status === "loading") {
    return <div className="p-8 text-muted-foreground">Loading...</div>;
  }
  // Signing out of Frames leaves the identity provider's session alive, so
  // redirecting here would sign the user straight back in.
  if (status === "signed-out") {
    return <Navigate to="/login" replace />;
  }
  if (status === "anonymous") {
    return <SignInRedirect returnTo={`${pathname}${search}${hash}`} />;
  }
  return <Outlet />;
}

// Goes straight to the identity provider. Someone already signed in there comes
// back without seeing a prompt. If it cannot be reached, the login page gives
// them a button to try again.
function SignInRedirect({ returnTo }: { returnTo: string }) {
  const { login } = useAuth();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    login(returnTo).catch(() => setFailed(true));
  }, [login, returnTo]);

  if (failed) {
    return <Navigate to="/login" replace state={{ from: returnTo, failed: true }} />;
  }
  return (
    <AuthLayout title="Signing you in…">
      <div className="flex justify-center text-muted-foreground">
        <Spinner className="size-6" />
      </div>
    </AuthLayout>
  );
}
