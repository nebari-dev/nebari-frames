import { useState, useEffect, useRef, useId } from "react";
import { useForm, FormProvider, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, createConnectQueryKey } from "@connectrpc/connect-query";
import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { FrameService } from "@gen/frames/v1/frame_service_pb";
import { authoringFormSchema, emptyFrameDoc, suggestNextVersion } from "@/lib/authoring-schema";
import { serializeFrameDoc, parseFrameContent } from "@/lib/frame-yaml";
import { SLOT_SECTIONS, sectionHasContent, type SlotSectionDef } from "@/lib/slot-sections";
import {
  BLANK_TEMPLATE_ID,
  seededSections,
  isRequiredSection,
  sectionHint,
  publishTemplateID,
  type TemplateRules,
} from "@/lib/templates";
import { Requirement } from "@gen/frames/v1/frame_pb";
import { mapPublishError } from "@/lib/publish-errors";
import { freshData } from "@/lib/query-freshness";
import { type AuthoringForm, formToDoc, docToForm } from "@/components/form/form-model";
import { ExtendsEditor } from "@/components/form/ExtendsEditor";
import { ExcludesEditor } from "@/components/form/ExcludesEditor";
import { TerminologyEditor } from "@/components/form/TerminologyEditor";
import { ListEditor } from "@/components/form/ListEditor";
import { MarkdownField } from "@/components/form/MarkdownField";
import { MarkdownSourceEditor } from "@/components/form/MarkdownSourceEditor";
import { FormSection } from "@/components/document/FormSection";
import { BasicsFields, DetailsFields, AboutVersionFields } from "@/components/document/FrameFields";
import { AddSectionMenu } from "@/components/document/AddSectionMenu";
import { TemplateSelector } from "@/components/frame/TemplateSelector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertTitle, AlertDescription, AlertAction } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ResolvedPreview } from "@/components/form/ResolvedPreview";

const encode = (s: string) => new TextEncoder().encode(s);
const decode = (b: Uint8Array) => new TextDecoder().decode(b);

// The section every Frame form shows, whatever the template: the plain
// statements a reader has to follow. It is stored in the `rules` slot.
const CONTENT_SECTION = SLOT_SECTIONS.find((def) => def.key === "rules")!;

// The editor for one section's content shape.
function SectionBody({ def, size }: { def: SlotSectionDef; size?: "md" | "lg" }) {
  if (def.kind === "terms") return <TerminologyEditor />;
  if (def.kind === "list") {
    return (
      <ListEditor
        name={def.path as `slots.${"rules" | "skills" | "prompts"}`}
        label={def.label}
        size={size}
      />
    );
  }
  return <MarkdownField name={def.path} label={def.label} size={size} />;
}

// One section the author added or the template asked for: heading, the
// editor for its content shape, and a remove control. Sections nobody asked
// for simply are not on the page - the form shows the document, not the schema.
//
// `hint` overrides `def.hint` when a template's rule carries a note for this
// slot, and `removable` is false for a template-required section: deleting
// one guarantees a publish failure, so the control is withheld rather than
// offered and then punished.
function SectionEditor({
  def,
  hint,
  level,
  removable,
  onRemove,
}: {
  def: SlotSectionDef;
  hint: string;
  level: Requirement | undefined;
  removable: boolean;
  onRemove: () => void;
}) {
  return (
    <FormSection
      title={def.label}
      intro={hint}
      aside={
        <>
          <TemplateBadge level={level} />
          {removable && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={onRemove}
            >
              <X className="size-4" />
              Remove section
            </Button>
          )}
        </>
      }
    >
      <SectionBody def={def} />
    </FormSection>
  );
}

// Says why a section the author did not add is on their form.
function TemplateBadge({ level }: { level: Requirement | undefined }) {
  if (level === Requirement.REQUIRED) return <Badge variant="secondary">Required by template</Badge>;
  if (level === Requirement.RECOMMENDED) return <Badge variant="outline">Suggested by template</Badge>;
  return null;
}

export function FrameAuthoringPage({ mode }: { mode: "create" | "edit" }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);

  const methods = useForm<AuthoringForm>({
    resolver: zodResolver(authoringFormSchema),
    // A first frame is 1.0.0 unless the author says otherwise at publish time.
    defaultValues: docToForm({ ...emptyFrameDoc(), version: "1.0.0" }, ""),
  });

  // "Import a .frame.md" lands straight in the Markdown editor: it is the
  // import surface, so there is no separate mapping screen to keep in step
  // with the codec. Otherwise Markdown is a secondary mode reached from the
  // page header, never a persistent preference.
  const importing = mode === "create" && searchParams.get("import") === "1";
  const [editorMode, setEditorMode] = useState<"document" | "markdown">(
    importing ? "markdown" : "document",
  );
  const [markdownSource, setMarkdownSource] = useState("");
  const [markdownErrors, setMarkdownErrors] = useState<string[]>([]);

  // The template selector is part of the create form. `?import=1` has none:
  // that path already has its source document, so asking for a starting shape
  // would be nonsense. Edit mode never sees it - templates apply at creation.
  const choosesTemplate = mode === "create" && !importing;
  // The choice lives in the URL rather than component state, so it is
  // linkable and survives a reload, matching how `?import=1` works. With no
  // choice made yet the form starts from Blank.
  const templateID = choosesTemplate ? searchParams.get("template") || BLANK_TEMPLATE_ID : "";

  // Fetched only where the selector can actually render: edit mode and the
  // `?import=1` path never show it, so there is nothing to list for.
  const templates = useQuery(
    FrameService.method.listFrameTemplates,
    {},
    { enabled: choosesTemplate },
  );
  // Fetched only once a template is chosen, and only on the flow that will
  // send its id: publishTemplateID owns that rule, so the fetch and the publish
  // cannot disagree about whether this template matters. The import path and
  // edit mode send nothing, so they ask for nothing.
  const publishesTemplate = publishTemplateID({ mode, importing, templateID }) !== "";
  const chosen = useQuery(
    FrameService.method.getFrameTemplate,
    { id: templateID },
    // Paired with freshData() on the seed below; see that helper for why
    // neither half works alone.
    { enabled: publishesTemplate, refetchOnMount: "always" },
  );
  const rules: TemplateRules = (chosen.data?.template?.fieldRules ?? {}) as TemplateRules;

  // Sections the author added this session; content-bearing sections are
  // always visible regardless (which covers the async edit-mode prefill).
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

  const [previewOpen, setPreviewOpen] = useState(false);
  const { org = "", name = "" } = useParams();
  const editQ = useQuery(
    FrameService.method.getFrame,
    { orgSlug: org, name },
    { enabled: mode === "edit" },
  );

  useEffect(() => {
    if (mode !== "edit" || !editQ.data?.version) return;
    try {
      const doc = parseFrameContent(editQ.data.version.content);
      methods.reset(docToForm({ ...doc, version: suggestNextVersion(doc.version) }, ""));
    } catch {
      // Schedule outside the effect body to satisfy react-hooks/set-state-in-effect
      setTimeout(() => setFormError("This frame's content could not be loaded for editing."), 0);
    }
    // reset only when the loaded version changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editQ.data?.version?.digest]);

  // Keyed per template, because `?template=` is URL state and this page does
  // not remount when it changes.
  const [seededFor, setSeededFor] = useState<string | null>(null);
  // The template whose stored prefill would not decode. Keyed by id for the
  // same reason, so picking another template does not inherit its failure.
  const [unreadableFor, setUnreadableFor] = useState<string | null>(null);

  // What the last seed wrote into each slot, so a later seed can tell a
  // prefill nobody touched from the author's own words.
  const seededSlots = useRef<Record<string, string>>({});

  // Seeds the form once the chosen template arrives. The decode is the same
  // one the edit path uses (getFrameTemplate -> parseFrameContent), so there
  // is no second parsing path to keep in step.
  //
  // A seed merges; it never resets. The selector sits on the form, so a
  // template can change after the author has started writing, and what they
  // wrote has to survive that. Per slot: content the author typed or changed
  // stays; an untouched prefill from the previous template is replaced by the
  // new template's (or cleared, if the new one has none); an empty slot takes
  // the prefill.
  //
  // Read here rather than inside the effect, so the effect depends on the value
  // it uses instead of on the three query fields freshData happens to read.
  const freshTemplate = freshData(chosen)?.template;
  useEffect(() => {
    // publishesTemplate, not a fourth spelling of the same condition: the
    // fetch, the seed and every publish read one rule.
    if (!publishesTemplate || seededFor === templateID) return;
    if (!freshTemplate) return;
    try {
      // The prefill is the canonical YAML subset the backend produced, so it
      // goes through the same parse the edit flow uses.
      const doc = parseFrameContent(freshTemplate.prefill);
      const current = (methods.getValues("slots") ?? {}) as AuthoringForm["slots"];
      const written: Record<string, string> = {};
      for (const def of SLOT_SECTIONS) {
        const hasNow = sectionHasContent(def, current);
        const untouched = JSON.stringify(current[def.key]) === seededSlots.current[def.key];
        if (hasNow && !untouched) continue;
        const prefilled = sectionHasContent(def, doc.slots);
        if (!hasNow && !prefilled) continue;
        const next = prefilled ? doc.slots[def.key] : def.kind === "prose" ? "" : [];
        methods.setValue(def.path as never, next as never);
        if (prefilled) written[def.key] = JSON.stringify(next);
      }
      seededSlots.current = written;
      // Sections the template asks for are on the page from the start rather
      // than behind "+ Add section": the point of a template is that the
      // author does not have to know which sections this kind of Frame needs.
      // Unioned with whatever the prefill itself populated, so prefilled
      // content is never hidden behind a collapsed section. Replaced, not
      // added to: switching templates is what takes the last one's empty
      // sections off the page again.
      const fromRules = seededSections(rules).map((def) => def.key);
      const fromPrefill = SLOT_SECTIONS.filter((def) => sectionHasContent(def, doc.slots)).map(
        (def) => def.key,
      );
      // This is a callback reacting to an external system's data arriving
      // (the template query resolving), which is the effect rule's own
      // sanctioned use of setState-in-effect; the heuristic cannot tell that
      // apart from deriving state from other state, hence the disable.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAdded(new Set([...fromRules, ...fromPrefill]));
      // Latched inside the try: a prefill that did not decode seeded nothing,
      // and calling it seeded would leave the author on a form with the id
      // still in the URL and still sent by every publish.
      setSeededFor(templateID);
    } catch {
      setUnreadableFor(templateID);
    }
    // `rules` is deliberately absent: it comes from the same row as
    // freshTemplate, and listing it would re-run this effect on every identity
    // change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshTemplate, publishesTemplate, templateID, seededFor]);

  const slots = useWatch({ control: methods.control, name: "slots" }) as
    | AuthoringForm["slots"]
    | undefined;
  // The content section is always on the form and is drawn on its own, so the
  // optional ones are everything else.
  const optionalSections = SLOT_SECTIONS.filter((d) => d !== CONTENT_SECTION);
  const visibleSections = optionalSections.filter(
    (d) => added.has(d.key) || sectionHasContent(d, slots ?? {}),
  );
  const hiddenSections = optionalSections.filter((d) => !visibleSections.includes(d));

  const extendsVal = useWatch({ control: methods.control, name: "extends" }) as { ref: string }[] | undefined;
  const hasParents = (extendsVal ?? []).some((e) => e.ref?.trim());

  // Org slug for post-publish navigation. PublishFrameResponse carries orgId,
  // not the slug, and the detail route is keyed by slug, so read it from GetMe.
  const meQ = useQuery(FrameService.method.getMe, {});
  const publish = useMutation(FrameService.method.publishFrame);
  // One RPC backs both editor directions, import, and export, so the slot
  // table lives only in Go rather than being mirrored again in TypeScript.
  const convert = useMutation(FrameService.method.convertFrame);

  const busy = publish.isPending || convert.isPending;

  const isDirty = (methods.formState.isDirty || markdownSource !== "") && !publish.isSuccess;
  // In-app SPA route-change blocking would require migrating to a data router
  // (createBrowserRouter + RouterProvider); deferred. The beforeunload handler
  // below covers browser-level navigation (tab close / refresh / hard nav) per
  // the design doc's "browser confirmation" requirement.

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => { if (isDirty) e.preventDefault(); };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const addSection = (def: SlotSectionDef) => {
    setAdded((prev) => new Set(prev).add(def.key));
  };
  const removeSection = (def: SlotSectionDef) => {
    // Clearing the value is what removes a content-bearing section; the set
    // only tracks intentionally-added empty ones.
    methods.setValue(def.path as never, (def.kind === "prose" ? "" : []) as never, { shouldDirty: true });
    methods.clearErrors(def.path as never);
    setAdded((prev) => {
      const next = new Set(prev);
      next.delete(def.key);
      return next;
    });
  };

  // Collects violation messages for the markdown editor. Structural failures
  // arrive on "markdown"; value failures (an unpinned inherits ref) arrive on
  // their form path and are shown with that path so they stay actionable.
  const showViolations = (err: unknown) => {
    const { fieldErrors, formError: fe } = mapPublishError(err);
    const messages = Object.entries(fieldErrors).map(([path, msg]) =>
      path === "markdown" ? msg : `${path}: ${msg}`,
    );
    setMarkdownErrors(messages);
    setFormError(messages.length > 0 ? null : fe);
  };

  const toMarkdown = () => {
    setFormError(null);
    const yaml = serializeFrameDoc(formToDoc(methods.getValues()));
    convert.mutate(
      { source: { case: "yaml", value: encode(yaml) } },
      {
        onSuccess: (res) => {
          setMarkdownSource(decode(res.markdown));
          setMarkdownErrors([]);
          setEditorMode("markdown");
        },
        onError: (err) => setFormError(mapPublishError(err).formError ?? "Could not render this frame as Markdown."),
      },
    );
  };

  // Markdown is a superset view of the document, so the parse must succeed
  // before switching back; on failure the author stays in Markdown with the
  // errors annotated.
  const toForm = () => {
    setFormError(null);
    convert.mutate(
      { source: { case: "markdown", value: encode(markdownSource) } },
      {
        onSuccess: (res) => {
          try {
            const doc = parseFrameContent(res.yaml);
            methods.reset(docToForm(doc, methods.getValues("changelog") ?? ""));
            setMarkdownErrors([]);
            setEditorMode("document");
          } catch {
            setMarkdownErrors(["The converted frame could not be loaded into the form."]);
          }
        },
        onError: showViolations,
      },
    );
  };

  const afterPublish = (publishedName: string) => {
    queryClient.invalidateQueries({
      queryKey: createConnectQueryKey({
        schema: FrameService.method.listFrames,
        cardinality: "finite",
      }),
    });
    const slug = mode === "edit" ? org : (meQ.data?.org?.slug ?? "");
    navigate(`/frames/${slug}/${publishedName}`);
  };

  // The publish bar stays on screen while the form scrolls under it, so a
  // failure is always reported there. A violation on a field is also shown on
  // that field, which may be a long way up the page - hence the pointer.
  const onSubmit = async (form: AuthoringForm) => {
    setFormError(null);
    const content = encode(serializeFrameDoc(formToDoc(form)));
    try {
      await publish.mutateAsync({
        content,
        changelog: form.changelog,
        // publishTemplateID owns this rule (create only, and only when a
        // template was actually chosen) and is unit-tested on its own; the
        // page must call it rather than re-implement the condition inline,
        // or the two can drift.
        templateId: publishTemplateID({ mode, importing, templateID }),
      });
      afterPublish(form.name);
    } catch (err) {
      const { fieldErrors, formError: fe } = mapPublishError(err);
      for (const [path, message] of Object.entries(fieldErrors)) {
        methods.setError(path as never, { type: "server", message });
      }
      setFormError(
        fe ?? (Object.keys(fieldErrors).length > 0 ? "Fix the highlighted fields, then publish again." : null),
      );
    }
  };

  const onInvalid = () => setFormError("Fix the highlighted fields, then publish again.");

  // Publishing from Markdown converts first so there is still exactly one
  // publish path: the server only ever stores the canonical slot YAML.
  const publishFromMarkdown = () => {
    setFormError(null);
    convert.mutate(
      { source: { case: "markdown", value: encode(markdownSource) } },
      {
        onSuccess: (res) => {
          publish.mutate(
            {
              content: res.yaml,
              changelog: methods.getValues("changelog"),
              // Same rule as the document path: the check an author opted into
              // must not depend on which editor tab they published from.
              templateId: publishTemplateID({ mode, importing, templateID }),
            },
            {
              onSuccess: () => {
                let published = methods.getValues("name");
                try {
                  published = parseFrameContent(res.yaml).name;
                } catch {
                  // Fall back to the form's name; the server accepted the doc.
                }
                afterPublish(published);
              },
              onError: showViolations,
            },
          );
        },
        onError: showViolations,
      },
    );
  };

  const confirmPublish = () => {
    if (editorMode === "markdown") publishFromMarkdown();
    else void methods.handleSubmit(onSubmit, onInvalid)();
  };

  const title =
    mode === "edit" ? `New version of ${name}` : importing ? "Import frame" : "New frame";
  const baseVersion = editQ.data?.version?.version ?? "";
  const templateHeadingId = useId();

  // The chosen template has not seeded the form yet. Everything below the
  // basics waits for it: those are the sections it decides. Name and
  // description stay editable meanwhile - the seed merges, so nothing typed
  // there is lost when it lands.
  const templatePending = publishesTemplate && seededFor !== templateID;
  // A template that cannot be read is a dead end for publishing: the id is
  // sent with every publish, so the server refuses each one for a template
  // the author cannot see. Both failures land here - the fetch failing, and
  // its stored content not decoding.
  //
  // Only while it has not seeded. Once it has, this template is demonstrably
  // readable and the id demonstrably good; a later failure is a refetch
  // (reconnect, a token refresh, a delete in another session), and taking the
  // form away over one would throw away unsaved work to report a problem that
  // no longer blocks anything.
  const templateBroken = templatePending && (!!chosen.error || unreadableFor === templateID);

  if (mode === "edit" && editQ.isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const aboutVersion = (
    <FormSection
      title="About this version"
      intro="Shown in the frame's version history."
    >
      <AboutVersionFields versionFromSource={editorMode === "markdown"} />
    </FormSection>
  );

  return (
    <FormProvider {...methods}>
      <form onSubmit={(e) => e.preventDefault()} className="mx-auto max-w-3xl">
        <div className="space-y-8 pb-10">
          <header className="space-y-3">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link to="/" />}>Frames</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                {mode === "edit" && (
                  <>
                    <BreadcrumbItem>
                      <BreadcrumbLink render={<Link to={`/frames/${org}/${name}`} />}>{name}</BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                  </>
                )}
                <BreadcrumbItem>
                  <BreadcrumbPage>
                    {mode === "edit" ? "New version" : importing ? "Import frame" : "New frame"}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
                {mode === "edit" && baseVersion && (
                  <p className="text-sm text-muted-foreground">
                    Starts from <span className="font-mono">v{baseVersion}</span>. That version stays
                    as it is, and the new one goes on top.
                  </p>
                )}
              </div>
              {editorMode === "markdown"
                ? !importing && (
                    <Button type="button" variant="outline" disabled={busy} onClick={toForm}>
                      Back to form
                    </Button>
                  )
                : !templatePending && (
                    <Button type="button" variant="outline" disabled={busy} onClick={toMarkdown}>
                      Edit as Markdown
                    </Button>
                  )}
            </div>
          </header>

          {editorMode === "markdown" ? (
            <>
              <MarkdownSourceEditor
                value={markdownSource}
                onChange={(v) => {
                  setMarkdownSource(v);
                  setMarkdownErrors([]);
                }}
                errors={markdownErrors}
                busy={busy}
              />
              {aboutVersion}
            </>
          ) : (
            <>
              {choosesTemplate && (
                <section aria-labelledby={templateHeadingId} className="space-y-4">
                  <div className="space-y-1">
                    <h2 id={templateHeadingId} className="text-lg font-semibold">
                      Template
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Sets which sections this form starts with. Anything you have written stays,
                      and the frame keeps no link to its template.
                    </p>
                  </div>
                  <TemplateSelector
                    labelledBy={templateHeadingId}
                    templates={templates.data?.templates ?? []}
                    value={templateID}
                    // A failed list would otherwise draw no choices, which
                    // reads as "your org has no templates" rather than "the
                    // request failed" - and the built-ins are compiled in, so
                    // it is never true.
                    failed={!!templates.error}
                    onRetry={() => void templates.refetch()}
                    onChange={(id) => setSearchParams({ template: id }, { replace: true })}
                  />
                </section>
              )}

              <FormSection title="Basics" intro="What this frame is called and what it is for.">
                <BasicsFields nameReadOnly={mode === "edit"} />
              </FormSection>

              {templateBroken ? (
                <Alert variant="destructive">
                  <AlertTitle>This template could not be loaded</AlertTitle>
                  <AlertDescription>
                    {chosen.error
                      ? "It may have been deleted, it may belong to another organization, or the registry could not be reached. Try again, or choose a different template above."
                      : "Its starting content could not be read. Choose a different template above."}
                  </AlertDescription>
                  {/* Only for a failed fetch. A prefill that will not decode
                      fails the same way every time - the stored bytes are the
                      input - so a retry there would just redraw this. */}
                  {chosen.error && (
                    <AlertAction>
                      <Button type="button" variant="outline" size="sm" onClick={() => void chosen.refetch()}>
                        Try again
                      </Button>
                    </AlertAction>
                  )}
                </Alert>
              ) : templatePending ? (
                <div className="space-y-4 border-t border-border pt-8">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-64 w-full" />
                </div>
              ) : (
                <>
                  <FormSection
                    title={CONTENT_SECTION.label}
                    intro={sectionHint(rules, CONTENT_SECTION)}
                    aside={<TemplateBadge level={rules[CONTENT_SECTION.key]?.level} />}
                  >
                    <SectionBody def={CONTENT_SECTION} size="lg" />
                  </FormSection>

                  {visibleSections.map((def) => (
                    <SectionEditor
                      key={def.key}
                      def={def}
                      hint={sectionHint(rules, def)}
                      level={rules[def.key]?.level}
                      removable={!isRequiredSection(rules, def.key)}
                      onRemove={() => removeSection(def)}
                    />
                  ))}

                  {hiddenSections.length > 0 && (
                    <FormSection
                      title="More sections"
                      intro="Add one when this frame needs it. Most frames use only a few."
                    >
                      <AddSectionMenu available={hiddenSections} onAdd={addSection} />
                    </FormSection>
                  )}

                  {/* Composition, the way the frontmatter it maps to sits
                      apart from the document body. */}
                  <FormSection
                    title="Builds on"
                    intro="Frames this one inherits content from, and inherited sections it leaves out."
                    aside={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!hasParents}
                        onClick={() => setPreviewOpen(true)}
                      >
                        Preview with inherited content
                      </Button>
                    }
                  >
                    <div className="space-y-2">
                      <h3 className="text-sm font-medium">Inherits from</h3>
                      <ExtendsEditor />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-sm font-medium">Excludes</h3>
                      <ExcludesEditor />
                    </div>
                  </FormSection>

                  <FormSection
                    title="Details"
                    intro="Optional labels that travel with the frame. They do not change who can read it."
                  >
                    <DetailsFields />
                  </FormSection>

                  {aboutVersion}
                </>
              )}
            </>
          )}
        </div>

        {/* Stays in view while the form scrolls: on a form this long the
            action, and whatever went wrong with it, must not be a scroll away. */}
        <div className="sticky bottom-0 z-10 -mx-4 space-y-3 border-t border-border bg-canvas px-4 py-3">
          {formError && <Alert variant="destructive">{formError}</Alert>}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button
              type="button"
              loading={busy}
              disabled={templatePending}
              onClick={confirmPublish}
            >
              {mode === "edit" ? "Publish version" : "Publish frame"}
            </Button>
          </div>
        </div>

        <ResolvedPreview
          org={org}
          name={methods.getValues("name")}
          version={methods.getValues("version")}
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
        />
      </form>
    </FormProvider>
  );
}
