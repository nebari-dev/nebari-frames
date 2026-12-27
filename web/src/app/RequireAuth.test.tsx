import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/hooks/theme-provider";
import type { AuthStatus } from "@/lib/auth/useAuth";

const login = vi.fn<(returnTo?: string) => Promise<void>>();
let status: AuthStatus;
vi.mock("@/lib/auth/useAuth", () => ({ useAuth: () => ({ status, login }) }));

import { LoginPage } from "@/pages/LoginPage";
import { RequireAuth } from "./RequireAuth";

beforeEach(() => {
  login.mockReset();
  login.mockResolvedValue(undefined);
});

function renderAt(entry: string | { pathname: string; state: unknown }) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route element={<RequireAuth />}>
            <Route path="*" element={<div>protected</div>} />
          </Route>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

it("signs in automatically and remembers the page being opened", async () => {
  status = "anonymous";
  renderAt("/frames/acme/brand?v=1#rules");
  await waitFor(() => expect(login).toHaveBeenCalledExactlyOnceWith("/frames/acme/brand?v=1#rules"));
  expect(screen.getByText(/signing you in/i)).toBeInTheDocument();
  expect(screen.queryByText("protected")).not.toBeInTheDocument();
});

it("stays on the login page after signing out", () => {
  status = "signed-out";
  renderAt("/");
  expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
  expect(login).not.toHaveBeenCalled();
});

it("offers a retry for the same page when sign-in cannot start", async () => {
  status = "anonymous";
  login.mockRejectedValueOnce(new Error("offline"));
  renderAt("/frames/acme/brand");
  expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach/i);
  await userEvent.click(screen.getByRole("button", { name: "Log in" }));
  expect(login).toHaveBeenLastCalledWith("/frames/acme/brand");
});

it("does not bounce a rejected token back into the app", () => {
  status = "authenticated";
  renderAt({ pathname: "/login", state: { from: "/", rejected: true } });
  expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
});

it("sends a signed-in user on from the login page", () => {
  status = "authenticated";
  renderAt("/login");
  expect(screen.getByText("protected")).toBeInTheDocument();
});
