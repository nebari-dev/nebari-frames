import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { ConnectError, Code } from "@connectrpc/connect";
import { create } from "@bufbuild/protobuf";
import { FieldViolationsSchema } from "@gen/frames/v1/frame_service_pb";

const navigateMock = vi.fn();
vi.mock("react-router", async (orig) => ({
  ...(await orig<typeof import("react-router")>()),
  useNavigate: () => navigateMock,
}));

// The submit handler awaits mutateAsync rather than the callback-style
// mutate(), so the mutation happens (or fails) on the promise this mock
// returns, and templateId lands in the single request object rather than a
// second onSuccess/onError argument.
const mutateMock = vi.fn();
vi.mock("@connectrpc/connect-query", () => ({
  useQuery: () => ({
    // The sections below the basics wait for the chosen template to be
    // fetched, so the mock answers that fetch too. One object serves every
    // reader - each looks at its own key.
    data: {
      org: { slug: "openteams" },
      template: {
        id: "builtin:blank",
        title: "Blank",
        description: "Empty.",
        builtin: true,
        prefill: new TextEncoder().encode("slots: {}\n"),
        fieldRules: {},
      },
    },
    isLoading: false,
    error: null,
    isFetchedAfterMount: true,
  }),
  useMutation: () => ({ mutateAsync: mutateMock, isPending: false, isSuccess: false }),
  createConnectQueryKey: () => ["k"],
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));

import { FrameAuthoringPage } from "./FrameAuthoringPage";

// Base UI popups (menus) do not open from userEvent.click under jsdom; drive
// them with explicit pointer events (see Header.test.tsx).
function pointerClick(el: Element) {
  fireEvent.pointerDown(el);
  fireEvent.pointerUp(el);
  fireEvent.click(el);
}

// Blank is spelled out in the URL, as it is once an author has clicked it.
function renderCreate() {
  render(
    <MemoryRouter initialEntries={["/frames/new?template=builtin:blank"]}>
      <FrameAuthoringPage mode="create" />
    </MemoryRouter>,
  );
}

async function fillIdentity() {
  await userEvent.type(screen.getByLabelText(/^name$/i), "brand-voice");
  await userEvent.type(screen.getByLabelText(/^description$/i), "desc");
}

// Version and changelog are fields at the foot of the form, so publishing is
// one click on the bar that stays in view.
async function publish() {
  await userEvent.click(screen.getByRole("button", { name: /publish frame/i }));
}

// The rich text view is a contenteditable, which jsdom cannot type into, so
// tests write through the same field's Markdown view.
async function typeMarkdown(label: string, text: string) {
  const modes = screen.getByRole("tablist", { name: `${label} editing mode` });
  await userEvent.click(within(modes).getByRole("tab", { name: "Markdown" }));
  await userEvent.type(screen.getByRole("textbox", { name: `${label} Markdown` }), text);
}

it("publishes a filled document and calls the mutation", async () => {
  mutateMock.mockReset();
  renderCreate();
  await fillIdentity();
  await publish();
  await waitFor(() => expect(mutateMock).toHaveBeenCalled());
  const arg = mutateMock.mock.calls[0][0];
  const yaml = new TextDecoder().decode(arg.content);
  expect(yaml).toMatch(/name: brand-voice/);
  // A first version defaults to 1.0.0 without the author touching the field.
  expect(yaml).toMatch(/version: 1\.0\.0/);
});

it("writes a spec visibility into the published document", async () => {
  mutateMock.mockReset();
  renderCreate();
  await fillIdentity();
  await publish();
  await waitFor(() => expect(mutateMock).toHaveBeenCalled());
  expect(new TextDecoder().decode(mutateMock.mock.calls[0][0].content)).toMatch(
    /visibility: internal/,
  );
});

it("always shows the content section and adds others from the menu", async () => {
  mutateMock.mockReset();
  renderCreate();
  // A blank frame is identity plus one place to write - no other slot editors.
  expect(screen.getByRole("heading", { name: "Content / Rules" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Content / Rules" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Skills" })).not.toBeInTheDocument();

  pointerClick(screen.getByRole("button", { name: /add section/i }));
  // The content section is already on the form, so the menu does not offer it.
  expect(screen.queryByRole("menuitem", { name: /content \/ rules/i })).not.toBeInTheDocument();
  pointerClick(await screen.findByRole("menuitem", { name: /skills/i }));

  expect(await screen.findByRole("heading", { name: "Skills" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Skills" })).toBeInTheDocument();
});

it("publishes each bullet of the content section as one rule", async () => {
  mutateMock.mockReset();
  mutateMock.mockResolvedValue({});
  renderCreate();
  await fillIdentity();
  await typeMarkdown("Content / Rules", "- Cite benchmarks.{enter}- No hype.");
  await publish();
  await waitFor(() => expect(mutateMock).toHaveBeenCalled());
  const yaml = new TextDecoder().decode(mutateMock.mock.calls[0][0].content);
  expect(yaml).toMatch(/rules:\n\s+- Cite benchmarks\.\n\s+- No hype\./);
});

// Server violations arrive with bracket paths ("slots.rules[0]") while the
// form keys errors by dotted ones ("slots.rules.0"). They must still meet
// under the editor that holds the entry.
it("surfaces a server violation under the section whose entry caused it", async () => {
  mutateMock.mockReset();
  const fv = create(FieldViolationsSchema, {
    violations: [{ field: "slots.rules[0]", message: "must not be empty" }],
  });
  const err = new ConnectError("invalid", Code.InvalidArgument, undefined, [
    { desc: FieldViolationsSchema, value: fv },
  ]);
  mutateMock.mockRejectedValue(err);

  renderCreate();
  await fillIdentity();

  // A client-side-valid rule, so the publish reaches the (mocked) server and
  // the violation that comes back is the one being mapped.
  await typeMarkdown("Content / Rules", "- Some rule");

  await publish();
  await waitFor(() => expect(mutateMock).toHaveBeenCalled());

  const message = await screen.findByText("Entry 1: must not be empty");
  expect(message.closest("section")).toContainElement(
    screen.getByRole("heading", { name: "Content / Rules" }),
  );
  // The bar says something failed, since the field may be scrolled out of view.
  expect(screen.getByText(/fix the highlighted fields/i)).toBeInTheDocument();
});
