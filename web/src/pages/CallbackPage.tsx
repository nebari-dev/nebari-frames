import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/lib/auth/useAuth";

export function CallbackPage() {
  const { completeLogin } = useAuth();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  // The code in the URL works once. Signing in changes completeLogin, which
  // reruns this effect, and a second exchange would report a false failure.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    completeLogin()
      .then((returnTo) => navigate(returnTo, { replace: true }))
      .catch(() => setFailed(true));
  }, [completeLogin, navigate]);
  return (
    <AuthLayout
      title={failed ? "Sign-in failed" : "Signing you in…"}
      description={
        failed ? "Something went wrong completing sign-in. Please try again." : undefined
      }
    >
      {failed ? (
        <Link to="/login" replace className="text-sm text-primary hover:underline">
          Return to the login page
        </Link>
      ) : (
        <div className="flex justify-center text-muted-foreground">
          <Spinner className="size-6" />
        </div>
      )}
    </AuthLayout>
  );
}
