import { useEffect } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { User } from "oidc-client-ts";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { useAuth, type AuthContextValue } from "./useAuth";

import { fetchAuthConfig } from "./authConfig";

vi.mock("./authConfig", () => ({
  fetchAuthConfig: vi.fn(async () => ({ enabled: true, issuer: "https://idp", clientId: "web" })),
}));

const getUser = vi.fn();
const signinRedirect = vi.fn<(args: unknown) => Promise<void>>();
const signinRedirectCallback = vi.fn();
const addUserLoaded = vi.fn<(cb: (u: User) => void) => void>();
vi.mock("./userManager", () => ({
  buildUserManager: () => ({
    getUser,
    signinRedirect,
    signinRedirectCallback,
    removeUser: vi.fn(),
    events: { addUserLoaded },
  }),
}));

afterEach(() => vi.clearAllMocks());

// The latest context value, for tests that call into it.
const latest = {} as { auth: AuthContextValue };
function Probe() {
  const auth = useAuth();
  useEffect(() => {
    latest.auth = auth;
  }, [auth]);
  return <div>status:{auth.status}</div>;
}

it("starts anonymous when no stored user", async () => {
  getUser.mockResolvedValue(null);
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText("status:anonymous")).toBeInTheDocument());
});

it("is authenticated when a valid user is stored", async () => {
  getUser.mockResolvedValue({ expired: false, access_token: "tok" });
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText("status:authenticated")).toBeInTheDocument());
});

it("is authenticated without OIDC when auth is disabled (dev mode)", async () => {
  vi.mocked(fetchAuthConfig).mockResolvedValueOnce({ enabled: false, issuer: "", clientId: "" });
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText("status:authenticated")).toBeInTheDocument());
  // No UserManager is built, so getUser is never consulted.
  expect(getUser).not.toHaveBeenCalled();
});

it("sends the renewed token after a silent renew", async () => {
  getUser.mockResolvedValue({ expired: false, access_token: "first" });
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(latest.auth.getAccessToken()).toBe("first"));

  const onUserLoaded = addUserLoaded.mock.calls[0][0];
  act(() => onUserLoaded({ expired: false, access_token: "renewed" } as User));
  expect(latest.auth.getAccessToken()).toBe("renewed");
});

it("carries the opened page through sign-in", async () => {
  getUser.mockResolvedValue(null);
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("status:anonymous");

  await act(() => latest.auth.login("/frames/acme/brand?v=1"));
  expect(signinRedirect).toHaveBeenCalledWith({
    redirectMethod: "replace",
    state: { returnTo: "/frames/acme/brand?v=1" },
  });

  signinRedirectCallback.mockResolvedValue({
    access_token: "tok",
    state: { returnTo: "/frames/acme/brand?v=1" },
  });
  let returnTo = "";
  await act(async () => {
    returnTo = await latest.auth.completeLogin();
  });
  expect(returnTo).toBe("/frames/acme/brand?v=1");
  expect(screen.getByText("status:authenticated")).toBeInTheDocument();
});

it("tells a sign-out apart from never having signed in", async () => {
  getUser.mockResolvedValue({ expired: false, access_token: "tok" });
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("status:authenticated");
  await act(() => latest.auth.logout());
  expect(screen.getByText("status:signed-out")).toBeInTheDocument();
});

it("can sign in after the first attempt to reach the backend fails", async () => {
  vi.mocked(fetchAuthConfig).mockRejectedValueOnce(new Error("offline"));
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("status:anonymous");
  await act(() => latest.auth.login("/"));
  expect(signinRedirect).toHaveBeenCalledOnce();
});
