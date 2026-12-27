import { act, render, screen, waitFor } from "@testing-library/react";
import { useQuery } from "@connectrpc/connect-query";
import { FrameService } from "@gen/frames/v1/frame_service_pb";
import type { User } from "oidc-client-ts";
import { afterEach, expect, it, vi } from "vitest";

const addUserLoaded = vi.fn<(cb: (u: User) => void) => void>();
vi.mock("@/lib/auth/authConfig", () => ({
  fetchAuthConfig: vi.fn(async () => ({ enabled: true, issuer: "https://idp", clientId: "web" })),
}));
vi.mock("@/lib/auth/userManager", () => ({
  buildUserManager: () => ({
    getUser: vi.fn(async () => ({ expired: false, access_token: "first" })),
    events: { addUserLoaded },
  }),
}));

import { useAuth } from "@/lib/auth/useAuth";
import { Providers } from "./Providers";

afterEach(() => vi.unstubAllGlobals());

it("renders children inside the provider tree", async () => {
  render(<Providers><div>child-ok</div></Providers>);
  await waitFor(() => expect(screen.getByText("child-ok")).toBeInTheDocument());
});

// Mirrors RequireMembership, which unmounts the page while its query loads.
function Me() {
  const { status } = useAuth();
  const { isLoading, refetch } = useQuery(
    FrameService.method.getMe,
    {},
    { enabled: status === "authenticated" },
  );
  if (status !== "authenticated" || isLoading) return <div>loading</div>;
  return <button onClick={() => void refetch()}>refetch</button>;
}

it("uses a renewed token without reloading the page's data", async () => {
  const sent: (string | null)[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push(new Headers(init.headers).get("authorization"));
    return new Response("{}", { headers: { "Content-Type": "application/json" } });
  });
  render(<Providers><Me /></Providers>);
  const button = await screen.findByRole("button");
  expect(sent).toEqual(["Bearer first"]);

  const onUserLoaded = addUserLoaded.mock.calls.at(-1)![0];
  act(() => onUserLoaded({ expired: false, access_token: "renewed" } as User));
  expect(screen.getByRole("button")).toBe(button);
  expect(sent).toHaveLength(1);

  act(() => button.click());
  await waitFor(() => expect(sent).toEqual(["Bearer first", "Bearer renewed"]));
});
