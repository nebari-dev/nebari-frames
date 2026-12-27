import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User, UserManager } from "oidc-client-ts";
import { fetchAuthConfig } from "./authConfig";
import { safeReturnTo } from "./returnTo";
import { buildUserManager } from "./userManager";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./useAuth";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);

  // Requests read the token from here, so getAccessToken stays the same function
  // when the token renews. The transport is built from it and is part of every
  // query key: a new one would refetch the whole app, and remounting the page
  // would discard whatever the user was typing.
  const token = useRef<string | undefined>(undefined);
  const getAccessToken = useCallback(() => token.current, []);
  const storeUser = useCallback((next: User | null) => {
    token.current = next?.access_token;
    setUser(next);
  }, []);

  // Resolve the UserManager once from the backend's auth config. When auth is
  // disabled (dev mode: the backend injects a fixed identity, so the SPA needs
  // no OIDC), this resolves to null and login/logout become no-ops. Building a
  // UserManager without an issuer would throw "No authority ... configured".
  const ready = useRef<Promise<UserManager | null> | null>(null);
  const manager = useCallback((): Promise<UserManager | null> => {
    if (!ready.current) {
      ready.current = fetchAuthConfig()
        .then((cfg) => {
          if (!cfg.enabled) return null;
          const mgr = buildUserManager(cfg, window.location.origin);
          // Silent renew stores a new token without telling React. Without
          // this, requests keep sending the first token after it expires.
          mgr.events.addUserLoaded(storeUser);
          return mgr;
        })
        .catch((err: unknown) => {
          // Do not keep the failure, or trying again could never succeed.
          ready.current = null;
          throw err;
        });
    }
    return ready.current;
  }, [storeUser]);

  useEffect(() => {
    let cancelled = false;
    manager()
      .then(async (mgr) => {
        if (cancelled) return;
        // Auth disabled: the backend serves every request as the dev user.
        if (!mgr) {
          setStatus("authenticated");
          return;
        }
        const existing = await mgr.getUser();
        if (cancelled) return;
        if (existing && !existing.expired) {
          storeUser(existing);
          setStatus("authenticated");
        } else {
          setStatus("anonymous");
        }
      })
      .catch(() => !cancelled && setStatus("anonymous"));
    return () => {
      cancelled = true;
    };
  }, [manager, storeUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      getAccessToken,
      login: async (returnTo) => {
        const mgr = await manager();
        // "replace" keeps the Back button from landing on a page that would
        // redirect here again. The state stays in this tab's sessionStorage.
        await mgr?.signinRedirect({
          redirectMethod: "replace",
          state: { returnTo: safeReturnTo(returnTo) },
        });
      },
      completeLogin: async () => {
        const mgr = await manager();
        if (!mgr) return "/";
        const u = await mgr.signinRedirectCallback();
        storeUser(u);
        setStatus("authenticated");
        return safeReturnTo((u.state as { returnTo?: unknown } | undefined)?.returnTo);
      },
      logout: async () => {
        const mgr = await manager();
        if (mgr) await mgr.removeUser();
        storeUser(null);
        setStatus("signed-out");
      },
    }),
    [status, user, getAccessToken, manager, storeUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
