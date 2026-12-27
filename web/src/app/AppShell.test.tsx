import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";

const useQueryMock = vi.fn();
vi.mock("@connectrpc/connect-query", () => ({ useQuery: () => useQueryMock() }));
vi.mock("@/lib/auth/useAuth", () => ({
  useAuth: () => ({
    status: "authenticated",
    logout: vi.fn(),
    login: vi.fn(),
    user: { profile: { email: "a@x.io" } },
  }),
}));

import { ThemeProvider } from "@/hooks/theme-provider";
import { AppShell } from "./AppShell";

function renderShell() {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

// The links live in the account menu. Base UI opens it on a real pointer
// sequence that userEvent.click doesn't reproduce under jsdom.
async function openAccountMenu() {
  const trigger = screen.getByRole("button", { name: /account menu/i });
  fireEvent.pointerDown(trigger);
  fireEvent.pointerUp(trigger);
  fireEvent.click(trigger);
  await screen.findByRole("menu");
}

it("shows the Admin link for an admin", async () => {
  useQueryMock.mockReturnValue({ isLoading: false, error: null, data: { role: "admin" } });
  renderShell();
  await openAccountMenu();
  expect(screen.getByRole("menuitem", { name: "Admin" })).toHaveAttribute("href", "/admin");
});

it("hides the Admin link for a non-admin", async () => {
  useQueryMock.mockReturnValue({ isLoading: false, error: null, data: { role: "viewer" } });
  renderShell();
  await openAccountMenu();
  expect(screen.getByRole("menuitem", { name: "Connect" })).toBeInTheDocument();
  expect(screen.queryByRole("menuitem", { name: "Admin" })).not.toBeInTheDocument();
});
