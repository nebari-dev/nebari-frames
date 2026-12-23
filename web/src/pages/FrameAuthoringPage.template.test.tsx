import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi, beforeEach } from "vitest";
import { ConnectError, Code } from "@connectrpc/connect";

// Base UI's Radio builds a PointerEvent when it is clicked, and jsdom has no
// such constructor. A MouseEvent with the pointer fields it reads is enough to
// let a test pick a template. Scoped to this file on purpose: with the
// constructor defined globally, the menu tests elsewhere stop opening their
// menus from the synthetic pointer events they fire.
class PointerEventPolyfill extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "mouse";
  }
}
vi.stubGlobal("PointerEvent", PointerEventPolyfill);

const useQueryMock = vi.fn();
const useMutationMock = vi.fn();
// Arguments are forwarded so tests can route by which RPC was asked for. Routing
// by call order instead breaks the moment React re-renders, which it does on
// every keystroke in the form.
vi.mock("@connectrpc/connect-query", () => ({
  useQuery: (...args: unknown[]) => useQueryMock(...args),
  useMutation: (...args: unknown[]) => useMutationMock(...args),
  createConnectQueryKey: () => ["k"],
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

import { FrameAuthoringPage } from "./FrameAuthoringPage";
import { FrameService } from "@gen/frames/v1/frame_service_pb";

const templateList = {
  isLoading: false,
  error: null,
  isFetchedAfterMount: true,
  data: {
    // A chosen template is also a fetched one - the sections below the basics
    // wait for the seed - so this default carries the row alongside the list.
    // Each reader looks at its own key.
    template: {
      id: "builtin:blank",
      title: "Blank",
      description: "Empty.",
      builtin: true,
      prefill: new TextEncoder().encode("slots: {}\n"),
      fieldRules: {},
    },
    canManage: false,
    templates: [
      { id: "builtin:blank", title: "Blank", description: "Empty.", builtin: true },
      { id: "builtin:domain-vocabulary", title: "Domain Vocabulary", description: "Terms.", builtin: true },
      { id: "01JORGTEMPLATE0000000000AB", title: "Our House Style", description: "Ours.", builtin: false },
    ],
  },
};

beforeEach(() => {
  useQueryMock.mockReturnValue(templateList);
  useMutationMock.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/frames/new" element={<FrameAuthoringPage mode="create" />} />
      </Routes>
    </MemoryRouter>,
  );
}

it("puts the template choice on the form, starting from Blank", () => {
  renderAt("/frames/new");
  const selector = screen.getByRole("radiogroup", { name: /template/i });
  expect(within(selector).getByRole("radio", { name: /blank/i })).toBeChecked();
  expect(within(selector).getByRole("radio", { name: /domain vocabulary/i })).not.toBeChecked();
  // The form is there with it: choosing a template is not a screen to get past.
  expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Content / Rules" })).toBeInTheDocument();
});

it("marks an org template as the organization's own", () => {
  renderAt("/frames/new");
  expect(screen.getByRole("radio", { name: /our house style/i })).toHaveTextContent(/your organization/i);
  expect(screen.getByRole("radio", { name: /blank/i })).not.toHaveTextContent(/your organization/i);
});

it("selects the template named in the URL", () => {
  mockQueries(vocabularyTemplate);
  renderAt("/frames/new?template=builtin:domain-vocabulary");
  expect(screen.getByRole("radio", { name: /domain vocabulary/i })).toBeChecked();
  expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument();
});

it("offers no template choice on the .frame.md import path", () => {
  renderAt("/frames/new?import=1");
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
});

const vocabularyTemplate = {
  id: "builtin:domain-vocabulary",
  title: "Domain Vocabulary",
  description: "Terms.",
  builtin: true,
  prefill: new TextEncoder().encode("slots: {}\n"),
  fieldRules: {
    terminology: { level: 3, note: "One entry per term of art." },
    rules: { level: 2, note: "Usage constraints worth stating." },
  },
};

const orgTemplateWithPrefill = {
  id: "01JORGTEMPLATE0000000000AB",
  title: "Our House Style",
  description: "Ours.",
  builtin: false,
  prefill: new TextEncoder().encode(
    "slots:\n  terminology:\n    - term: Frame\n      definition: A scoped context artifact.\n    - term: Slot\n      definition: One section of a Frame.\n",
  ),
  fieldRules: { terminology: { level: 3, note: "Keep these, add your own." } },
};

// Routes on the RPC descriptor's object identity rather than call order (the
// convention already used in FrameAuthoringPage.edit.test.tsx and
// FrameDetailPage.test.tsx), so the mock keeps answering correctly across the
// re-renders a keystroke in the form causes.
// Answers getFrameTemplate by the id asked for, for tests that change the
// choice on the form.
function mockTemplatesById(byId: Record<string, unknown>) {
  useQueryMock.mockImplementation((method: unknown, input: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      const template = byId[(input as { id: string }).id];
      return { isLoading: false, error: null, isFetchedAfterMount: true, data: { template } };
    }
    return { isLoading: false, error: null, isFetchedAfterMount: true, data: templateList.data };
  });
}

const blankTemplate = templateList.data.template;

function mockQueries(template: unknown) {
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      return { isLoading: false, error: null, isFetchedAfterMount: true, data: { template } };
    }
    return { isLoading: false, error: null, isFetchedAfterMount: true, data: templateList.data };
  });
}

it("pre-adds the required and recommended sections and hides optional ones", () => {
  mockQueries(vocabularyTemplate);
  renderAt("/frames/new?template=builtin:domain-vocabulary");
  expect(screen.getByRole("heading", { name: /^terminology$/i })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: /^content \/ rules$/i })).toBeInTheDocument();
  // Optional slots stay behind "+ Add section": a template narrows the
  // decisions rather than reopening all ten.
  expect(screen.queryByRole("heading", { name: /^architecture$/i })).not.toBeInTheDocument();
});

it("shows the template's note in place of the generic hint", () => {
  mockQueries(vocabularyTemplate);
  renderAt("/frames/new?template=builtin:domain-vocabulary");
  expect(screen.getByText("One entry per term of art.")).toBeInTheDocument();
  expect(screen.getByText("Usage constraints worth stating.")).toBeInTheDocument();
});

it("withholds the remove control on a required section but offers it on a recommended one", () => {
  mockQueries({
    ...vocabularyTemplate,
    fieldRules: { terminology: { level: 3, note: "" }, norms: { level: 2, note: "" } },
  });
  renderAt("/frames/new?template=builtin:domain-vocabulary");
  // Removing a required section guarantees a publish failure, so it is not
  // offered. A recommended one is genuinely optional. Each says why it is on
  // the form at all.
  const terminology = screen.getByRole("heading", { name: /^terminology$/i }).closest("section")!;
  expect(within(terminology).getByText(/required by template/i)).toBeInTheDocument();
  expect(within(terminology).queryByRole("button", { name: /remove section/i })).not.toBeInTheDocument();
  const norms = screen.getByRole("heading", { name: /^norms$/i }).closest("section")!;
  expect(within(norms).getByText(/suggested by template/i)).toBeInTheDocument();
  expect(within(norms).getByRole("button", { name: /remove section/i })).toBeInTheDocument();
});

it("changes the sections on the form when another template is picked", async () => {
  mockTemplatesById({
    "builtin:blank": blankTemplate,
    "builtin:domain-vocabulary": vocabularyTemplate,
  });
  renderAt("/frames/new");
  expect(screen.queryByRole("heading", { name: /^terminology$/i })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("radio", { name: /domain vocabulary/i }));
  expect(await screen.findByRole("heading", { name: /^terminology$/i })).toBeInTheDocument();

  // And back: an empty section the last template asked for does not linger.
  await userEvent.click(screen.getByRole("radio", { name: /blank/i }));
  await waitFor(() =>
    expect(screen.queryByRole("heading", { name: /^terminology$/i })).not.toBeInTheDocument(),
  );
});

it("keeps what the author wrote across a template change, and drops a prefill nobody touched", async () => {
  mockTemplatesById({
    "builtin:blank": blankTemplate,
    "01JORGTEMPLATE0000000000AB": orgTemplateWithPrefill,
  });
  const first = renderAt("/frames/new?template=01JORGTEMPLATE0000000000AB");
  await userEvent.type(screen.getByLabelText(/^name$/i), "vocab");
  expect(screen.getByDisplayValue("Slot")).toBeInTheDocument();

  // Untouched: the prefill belonged to the template, so it leaves with it.
  await userEvent.click(screen.getByRole("radio", { name: /blank/i }));
  await waitFor(() => expect(screen.queryByDisplayValue("Slot")).not.toBeInTheDocument());
  // The name is the author's and was never the template's to take.
  expect(screen.getByLabelText(/^name$/i)).toHaveValue("vocab");
  first.unmount();

  // Edited: the same content is now the author's own, and stays.
  renderAt("/frames/new?template=01JORGTEMPLATE0000000000AB");
  const term = screen.getByDisplayValue("Frame");
  await userEvent.clear(term);
  await userEvent.type(term, "Frame v2");
  await userEvent.click(screen.getByRole("radio", { name: /blank/i }));
  await waitFor(() => expect(screen.getByRole("radio", { name: /blank/i })).toBeChecked());
  expect(screen.getByDisplayValue("Frame v2")).toBeInTheDocument();
  expect(screen.getByDisplayValue("Slot")).toBeInTheDocument();
});

it("populates prefilled content and lets it be edited", async () => {
  mockQueries(orgTemplateWithPrefill);
  renderAt("/frames/new?template=01JORGTEMPLATE0000000000AB");
  expect(screen.getByDisplayValue("Frame")).toBeInTheDocument();
  expect(screen.getByDisplayValue("A scoped context artifact.")).toBeInTheDocument();
  expect(screen.getByDisplayValue("Slot")).toBeInTheDocument();
  const term = screen.getByDisplayValue("Frame");
  await userEvent.clear(term);
  await userEvent.type(term, "Frame v2");
  expect(screen.getByDisplayValue("Frame v2")).toBeInTheDocument();
});

it("seeds nothing when the template is blank", () => {
  mockQueries({
    id: "builtin:blank", title: "Blank", description: "Empty.", builtin: true,
    prefill: new TextEncoder().encode("slots: {}\n"), fieldRules: {},
  });
  renderAt("/frames/new?template=builtin:blank");
  expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: /^terminology$/i })).not.toBeInTheDocument();
});

it("sends the chosen template id when publishing", async () => {
  const mutateAsync = vi.fn().mockResolvedValue({ frame: { name: "vocab" }, version: { version: "1.0.0" } });
  useMutationMock.mockReturnValue({ mutateAsync, isPending: false });
  mockQueries(vocabularyTemplate);
  renderAt("/frames/new?template=builtin:domain-vocabulary");

  await userEvent.type(screen.getByLabelText(/^name$/i), "vocab");
  await userEvent.type(screen.getByLabelText(/^description$/i), "Our terms");
  await userEvent.click(screen.getByRole("button", { name: /publish frame/i }));

  expect(mutateAsync).toHaveBeenCalled();
  const arg = mutateAsync.mock.calls[0][0];
  expect(arg.templateId).toBe("builtin:domain-vocabulary");
});

// The import and edit paths sending no template id is covered by
// `publishTemplateID` in src/lib/templates.test.ts. It is asserted there rather
// than here because a test that only checks the payload "if a submit happened"
// passes when nothing happened at all, which proves nothing. The page's job is
// to call the helper; the helper's job is to be right.

it("puts a required-slot violation under that section", async () => {
  const { ConnectError, Code } = await import("@connectrpc/connect");
  const { FieldViolationsSchema } = await import("@gen/frames/v1/frame_service_pb");
  const { create } = await import("@bufbuild/protobuf");
  const detail = create(FieldViolationsSchema, {
    violations: [{ field: "slots.terminology", message: 'required by the "Domain Vocabulary" template' }],
  });
  const err = new ConnectError("invalid", Code.InvalidArgument, undefined, [
    { desc: FieldViolationsSchema, value: detail },
  ]);
  useMutationMock.mockReturnValue({ mutateAsync: vi.fn().mockRejectedValue(err), isPending: false });
  mockQueries(vocabularyTemplate);
  renderAt("/frames/new?template=builtin:domain-vocabulary");

  await userEvent.type(screen.getByLabelText(/^name$/i), "vocab");
  await userEvent.type(screen.getByLabelText(/^description$/i), "Our terms");
  await userEvent.click(screen.getByRole("button", { name: /publish frame/i }));

  const message = await screen.findByText(/required by the "Domain Vocabulary" template/i);
  expect(message).toBeInTheDocument();
  // It has to be attached to the Terminology section, not floated to the top of
  // the form: that placement is the whole point of the FieldViolations detail.
  const section = screen.getByRole("heading", { name: /^terminology$/i }).closest("section");
  expect(section).toContainElement(message);
});

it("explains a failed template list instead of drawing no choices", async () => {
  // What a dev database missing the frame_templates table actually produces.
  // The built-ins are compiled into the binary, so "no templates" is never the
  // truth here: an empty selector would be the page lying about why it is empty.
  const refetch = vi.fn();
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.listFrameTemplates) {
      return {
        isLoading: false,
        error: new ConnectError("no such table: frame_templates", Code.Internal),
        isFetchedAfterMount: true,
        data: undefined,
        refetch,
      };
    }
    return templateList;
  });
  renderAt("/frames/new");

  expect(screen.getByText("Templates could not be loaded")).toBeInTheDocument();
  // A fixed sentence, not the server's text: every other read failure in this
  // app states one, because storage detail is not something a reader can act
  // on and retrying is.
  expect(screen.queryByText(/no such table/i)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /try again/i }));
  expect(refetch).toHaveBeenCalled();
});

it("offers a way out when the chosen template cannot be read", async () => {
  // A deleted org template, another org's id, or a typo in ?template=. The id
  // stays in the URL and every publish carries it, so the form behind this is
  // a dead end: the server refuses each publish for a template it will not
  // return.
  const refetch = vi.fn();
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      return {
        isLoading: false,
        error: new ConnectError('no template "01JGONE"', Code.NotFound),
        isFetchedAfterMount: true,
        data: undefined,
        refetch,
      };
    }
    return templateList;
  });
  renderAt("/frames/new?template=01JGONE");

  expect(screen.getByText("This template could not be loaded")).toBeInTheDocument();
  // A fetch can succeed on a second attempt, so the retry belongs here.
  expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  // Nothing to write into and nothing to publish until a readable template is
  // chosen: the sections are the template's to decide, and the bad id would
  // ride along on the publish.
  expect(screen.queryByRole("textbox", { name: "Content / Rules" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /publish frame/i })).toBeDisabled();

  // The way out is the selector right above: picking a template that can be
  // read replaces the bad id in the URL and brings the form back.
  useQueryMock.mockImplementation((method: unknown, input: unknown) => {
    if (method === FrameService.method.getFrameTemplate && (input as { id: string }).id === "01JGONE") {
      return {
        isLoading: false,
        error: new ConnectError('no template "01JGONE"', Code.NotFound),
        isFetchedAfterMount: true,
        data: undefined,
        refetch,
      };
    }
    return templateList;
  });
  await userEvent.click(screen.getByRole("radio", { name: /blank/i }));
  expect(await screen.findByRole("textbox", { name: "Content / Rules" })).toBeInTheDocument();
  expect(screen.queryByText("This template could not be loaded")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /publish frame/i })).toBeEnabled();
});

it("keeps an in-progress form when a later fetch of the chosen template fails", async () => {
  // The template loaded once and the author has been typing. A refetch can
  // still fail afterwards - reconnect, a token refresh, the template being
  // deleted in another session - and replacing the form at that point throws
  // away unsaved work for a template that is demonstrably readable.
  let failing = false;
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      return {
        isLoading: false,
        isFetchedAfterMount: true,
        data: { template: vocabularyTemplate },
        error: failing ? new ConnectError("connection lost", Code.Unavailable) : null,
        refetch: vi.fn(),
      };
    }
    return templateList;
  });
  const { rerender } = renderAt("/frames/new?template=builtin:domain-vocabulary");
  await userEvent.type(screen.getByLabelText(/^name$/i), "vocab");

  failing = true;
  rerender(
    <MemoryRouter initialEntries={["/frames/new?template=builtin:domain-vocabulary"]}>
      <Routes>
        <Route path="/frames/new" element={<FrameAuthoringPage mode="create" />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.getByLabelText(/^name$/i)).toHaveValue("vocab");
  expect(screen.queryByText(/could not be loaded/i)).not.toBeInTheDocument();
});

it("seeds the create form only from a prefill fetched after this mount", async () => {
  // The mirror of AdminTemplatesPage's stale-seed test. Without it, deleting
  // this page's `isFetchedAfterMount` guard breaks no test at all, even though
  // it is half of the fix for seeding from a cached row.
  let fetched = false;
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      return fetched
        ? { isLoading: false, error: null, isFetchedAfterMount: true, data: { template: orgTemplateWithPrefill } }
        : {
            isLoading: false,
            error: null,
            isFetchedAfterMount: false,
            // The cached copy: an earlier prefill for this same id.
            data: { template: { ...orgTemplateWithPrefill, prefill: new TextEncoder().encode("slots:\n  terminology:\n    - term: Stale\n      definition: From the cache.\n") } },
          };
    }
    return templateList;
  });

  const { rerender } = renderAt("/frames/new?template=01JORGTEMPLATE0000000000AB");
  expect(screen.queryByDisplayValue("Stale")).not.toBeInTheDocument();
  // And no sections yet either: they are what the seed decides, and
  // refetchOnMount: "always" guarantees it is at least one round trip away.
  expect(screen.queryByRole("textbox", { name: "Content / Rules" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /publish frame/i })).toBeDisabled();
  // The basics are editable meanwhile, because the seed merges into the form
  // instead of replacing it.
  await userEvent.type(screen.getByLabelText(/^name$/i), "vocab");

  fetched = true;
  rerender(
    <MemoryRouter initialEntries={["/frames/new?template=01JORGTEMPLATE0000000000AB"]}>
      <Routes>
        <Route path="/frames/new" element={<FrameAuthoringPage mode="create" />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByDisplayValue("Frame")).toBeInTheDocument();
  expect(screen.getByLabelText(/^name$/i)).toHaveValue("vocab");
});

it("does not seed from a cached prefill when the fetch that ran on mount failed", async () => {
  // query-core counts a FAILED fetch in isFetchedAfterMount too
  // (queryObserver: dataUpdateCount > initial || errorUpdateCount > initial),
  // and its error reducer keeps whatever data was already cached. So this is
  // the shape a forced refetch failure produces over a row an admin page had
  // open moments earlier - and seeding from it would silently restore exactly
  // the stale-content bug the guard exists to prevent, then latch and hide the
  // error.
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      return {
        isLoading: false,
        isFetchedAfterMount: true,
        error: new ConnectError("connection lost", Code.Unavailable),
        data: {
          template: {
            ...orgTemplateWithPrefill,
            prefill: new TextEncoder().encode("slots:\n  terminology:\n    - term: Stale\n      definition: From the cache.\n"),
          },
        },
        refetch: vi.fn(),
      };
    }
    return templateList;
  });
  renderAt("/frames/new?template=01JORGTEMPLATE0000000000AB");

  expect(screen.queryByDisplayValue("Stale")).not.toBeInTheDocument();
  // Nothing was seeded, so this is still the dead end it looks like.
  expect(screen.getByText("This template could not be loaded")).toBeInTheDocument();
});

it("treats a template whose stored content will not decode as a dead end", async () => {
  // The fetch succeeds, so nothing is wrong with the id as far as the query is
  // concerned - but nothing was seeded either. Calling that "seeded" would
  // leave the author on a defaults-only form with the id still in the URL and
  // still sent by every publish, whose required-slot check they never saw.
  useQueryMock.mockImplementation((method: unknown) => {
    if (method === FrameService.method.getFrameTemplate) {
      return {
        isLoading: false,
        error: null,
        isFetchedAfterMount: true,
        data: { template: { ...orgTemplateWithPrefill, prefill: new TextEncoder().encode("slots: [not a mapping\n") } },
        refetch: vi.fn(),
      };
    }
    return templateList;
  });
  renderAt("/frames/new?template=01JORGTEMPLATE0000000000AB");

  expect(await screen.findByText("This template could not be loaded")).toBeInTheDocument();
  expect(screen.getByText(/starting content could not be read/i)).toBeInTheDocument();
  // But no retry: the stored bytes are the input, so a refetch returns the
  // same content and redraws this same message.
  expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Content / Rules" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /publish frame/i })).toBeDisabled();
});
