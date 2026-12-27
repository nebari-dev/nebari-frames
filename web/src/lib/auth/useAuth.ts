import { createContext, useContext } from "react";
import type { User } from "oidc-client-ts";

// "signed-out" is an explicit sign-out in this tab. It is kept apart from
// "anonymous" because only the latter signs in automatically.
export type AuthStatus = "loading" | "anonymous" | "signed-out" | "authenticated";

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  getAccessToken: () => string | undefined;
  // Rejects when the identity provider cannot be reached.
  login: (returnTo?: string) => Promise<void>;
  // Resolves to the in-app path the user was opening when sign-in started.
  completeLogin: () => Promise<string>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
