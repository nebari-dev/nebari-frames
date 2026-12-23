import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";

const useQueryMock = vi.fn();
vi.mock("@connectrpc/connect-query", () => ({
  useQuery: (...a: unknown[]) => useQueryMock(...a),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  createConnectQueryKey: () => ["k"],
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return { ...actual, useNavigate: () => vi.fn() };
});

import { FrameDetailPage } from "./FrameDetailPage";
import { FrameService } from "@gen/frames/v1/frame_service_pb";
import { ConnectError, Code } from "@connectrpc/connect";

const yamlContent = new TextEncoder().encode(
  "name: brand-voice\ndescription: voice\nversion: 1.0.0\nslots:\n  rules:\n    - no hype\n",
);

function renderDetail(permissions: { canEdit?: boolean; canDelete?: boolean } | undefined) {
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrame) {
      return {
        isLoading: false, error: null,
        data: {
          frame: { name: "brand-voice", description: "voice", ownerSub: "u1" },
          version: { version: "1.0.0", content: yamlContent },
          extends: [], permissions,
        },
      };
    }
    return { isLoading: false, error: null, data: { versions: [] } };
  });
  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );
}

// A frame is never edited in place, so the action is named for what it does.
it("shows the New version link when canEdit is true", () => {
  renderDetail({ canEdit: true });
  expect(screen.getByRole("link", { name: /new version/i })).toHaveAttribute("href", "/frames/openteams/brand-voice/edit");
});

it("hides the New version link when canEdit is false", () => {
  renderDetail({ canEdit: false });
  expect(screen.queryByRole("link", { name: /new version/i })).not.toBeInTheDocument();
});

it("shows Delete button when canDelete is true", () => {
  renderDetail({ canDelete: true });
  expect(screen.getByRole("button", { name: /^delete$/i })).toBeInTheDocument();
});

it("hides Delete button when canDelete is false", () => {
  renderDetail({ canDelete: false });
  expect(screen.queryByRole("button", { name: /^delete$/i })).not.toBeInTheDocument();
});

it("renders loading skeletons", () => {
  useQueryMock.mockReturnValue({ isLoading: true, error: null, data: undefined });
  const { container } = render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );
  expect(container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
});

it("renders not-found on Code.NotFound", () => {
  useQueryMock.mockReturnValue({ isLoading: false, error: new ConnectError("nf", Code.NotFound), data: undefined });
  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText(/not found/i)).toBeInTheDocument();
});

it("renders generic error on other failures", () => {
  useQueryMock.mockReturnValue({ isLoading: false, error: new ConnectError("x", Code.Internal), data: undefined });
  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText(/could not load this frame/i)).toBeInTheDocument();
});

it("renders header, slots, and the versions rail", () => {
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrame) {
      return {
        isLoading: false, error: null,
        data: {
          frame: { name: "brand-voice", description: "voice", ownerSub: "u1", latestVersion: "1.0.0" },
          version: { version: "1.0.0", content: yamlContent, publishedBy: "pub-user", changelog: "initial release", digest: "sha256:abc123", sizeBytes: 2048n },
          extends: [], excludes: ["openteams/legacy"],
        },
      };
    }
    return { isLoading: false, error: null, data: { versions: [{ version: "1.0.0", changelog: "init", publishedBy: "u1" }] } };
  });

  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );

  expect(screen.getByRole("heading", { name: "brand-voice" })).toBeInTheDocument();
  expect(screen.getByText("Content / Rules")).toBeInTheDocument();
  expect(screen.getByText("no hype")).toBeInTheDocument();
  const rail = screen.getByRole("navigation", { name: "Versions" });
  // The version on screen is marked in the rail, and the latest keeps the
  // bare URL rather than gaining a ?version= it does not need.
  const row = within(rail).getByRole("link", { name: /v1\.0\.0/ });
  expect(row).toHaveAttribute("aria-current", "page");
  expect(row).toHaveAttribute("href", "/frames/openteams/brand-voice");
  expect(row).toHaveTextContent("init");
});

it("asks for the version named in the URL and links every other one", () => {
  useQueryMock.mockImplementation((method: unknown, input: unknown) => {
    if (method === FrameService.method.getFrame) {
      const asked = (input as { version: string }).version;
      return {
        isLoading: false, error: null,
        data: {
          frame: { name: "brand-voice", description: "voice", ownerSub: "u1", latestVersion: "2.0.0" },
          // Echoes the request, so a page that dropped ?version= would show 2.0.0.
          version: { version: asked || "2.0.0", content: yamlContent },
          extends: [],
        },
      };
    }
    return {
      isLoading: false, error: null,
      data: { versions: [
        { version: "2.0.0", changelog: "second", publishedBy: "u1" },
        { version: "1.0.0", changelog: "", publishedBy: "u1" },
      ] },
    };
  });

  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice?version=1.0.0"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );

  expect(screen.getByRole("heading", { name: "v1.0.0" })).toBeInTheDocument();
  expect(screen.getByText("latest: v2.0.0")).toBeInTheDocument();
  const rail = screen.getByRole("navigation", { name: "Versions" });
  const older = within(rail).getByRole("link", { name: /v1\.0\.0/ });
  expect(older).toHaveAttribute("aria-current", "page");
  expect(older).toHaveTextContent("No description");
  const newer = within(rail).getByRole("link", { name: /v2\.0\.0/ });
  expect(newer).not.toHaveAttribute("aria-current");
  expect(newer).toHaveAttribute("href", "/frames/openteams/brand-voice");
});

it("shows inherited content on request, and only offers it when the frame has parents", async () => {
  const resolved = new TextEncoder().encode(
    "name: brand-voice\ndescription: voice\nversion: 1.0.0\nslots:\n  rules:\n    - no hype\n    - from the parent\n",
  );
  let parents = [{ ref: "openteams/base", version: "1.0.0" }];
  useQueryMock.mockImplementation((method: unknown, _input: unknown, opts?: { enabled?: boolean }) => {
    if (method === FrameService.method.getFrame) {
      return {
        isLoading: false, error: null,
        data: {
          frame: { name: "brand-voice", description: "voice", ownerSub: "u1", latestVersion: "1.0.0" },
          version: { version: "1.0.0", content: yamlContent },
          extends: parents,
        },
      };
    }
    if (method === FrameService.method.resolveFrame) {
      // An honest mock of `enabled`: no data until the page asks for it.
      return { isLoading: false, error: null, data: opts?.enabled ? { resolvedContent: resolved } : undefined };
    }
    return { isLoading: false, error: null, data: { versions: [] } };
  });

  const first = render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );
  expect(screen.queryByText("from the parent")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: /with inherited content/i }));
  expect(await screen.findByText("from the parent")).toBeInTheDocument();
  first.unmount();

  parents = [];
  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );
  expect(screen.queryByRole("tab", { name: /with inherited content/i })).not.toBeInTheDocument();
});

it("renders version metadata, changelog, and excludes", async () => {
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrame) {
      return {
        isLoading: false, error: null,
        data: {
          frame: { name: "brand-voice", description: "voice", ownerSub: "u1", latestVersion: "2.0.0" },
          version: { version: "1.0.0", content: yamlContent, publishedBy: "pub-user", changelog: "initial release", digest: "sha256:abc123", sizeBytes: 2048n },
          extends: [], excludes: ["openteams/legacy"],
        },
      };
    }
    return { isLoading: false, error: null, data: { versions: [] } };
  });

  render(
    <MemoryRouter initialEntries={["/frames/openteams/brand-voice"]}>
      <Routes><Route path="/frames/:org/:name" element={<FrameDetailPage />} /></Routes>
    </MemoryRouter>,
  );

  // Excludes, the version hint and what changed are always visible.
  expect(screen.getByText("openteams/legacy")).toBeInTheDocument();
  // viewing v1.0.0 while latest is v2.0.0 -> shows the latest hint, not "Latest"
  expect(screen.getByText("latest: v2.0.0")).toBeInTheDocument();
  expect(screen.getByText("initial release")).toBeInTheDocument();
  expect(screen.getByText(/published by pub-user/i)).toBeInTheDocument();

  // Registry bookkeeping is collapsed by default (Base UI unmounts a closed
  // panel, so it is genuinely absent until opened).
  expect(screen.queryByText("sha256:abc123")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /details/i }));
  expect(await screen.findByText("sha256:abc123")).toBeInTheDocument();
  expect(screen.getByText("2.0 KB")).toBeInTheDocument();
});
