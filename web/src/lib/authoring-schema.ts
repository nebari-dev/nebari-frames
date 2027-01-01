import { z } from "zod";
import { type FrameDoc, VISIBILITY_VALUES, DEFAULT_VISIBILITY } from "./frame-yaml";

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

const termSchema = z.object({
  term: z.string().trim().min(1, "must not be empty"),
  definition: z.string().trim().min(1, "must not be empty"),
});

const nonEmptyList = z.array(z.string().trim().min(1, "must not be empty")).optional();

// The content rules both authoring surfaces enforce, exported because a
// template's prefill is edited with the same editors and stored through the
// same schema as a Frame's slots: `frame-yaml.ts` carries the decode shape
// (deliberately lenient, since it also has to read whatever is already
// stored), and this is the shape a human is allowed to submit. Backend
// counterpart: contentErrors in backend/internal/frames/validate.go, shared by
// a publish and a template write for the same reason.
export const contentSlotsSchema = z.object({
  terminology: z
    .array(termSchema)
    .optional()
    .refine(
      (terms) => {
        // zod 4 runs this even when a row failed its own rule, so blank terms
        // are skipped: they already report "must not be empty".
        const named = (terms ?? []).map((t) => t.term).filter((term) => term !== "");
        return new Set(named).size === named.length;
      },
      { message: "duplicate term within slot" },
    ),
  rules: nonEmptyList,
  skills: nonEmptyList,
  prompts: nonEmptyList,
  tool_specs: z.string().optional(),
  goals: z.string().optional(),
  style: z.string().optional(),
  norms: z.string().optional(),
  architecture: z.string().optional(),
  business_process: z.string().optional(),
});

const extendSchema = z.object({
  ref: z.string().refine((r) => r.includes("/"), { message: "must be org_slug/frame_name" }),
  version: z.string().trim().min(1, "must be pinned to a version"),
});

export const authoringSchema = z.object({
  name: z.string().regex(NAME_RE, "must match [a-z0-9][a-z0-9-]{0,63}"),
  description: z.string().min(1, "must not be empty").max(280, "must be at most 280 characters"),
  version: z.string().trim().min(1, "must not be empty"),
  visibility: z
    .string()
    .refine((v) => (VISIBILITY_VALUES as readonly string[]).includes(v), {
      message: `must be one of ${VISIBILITY_VALUES.join(", ")}`,
    }),
  // Always present in form state (emptyFrameDoc and docToForm seed them), so
  // these stay plain strings rather than defaults, which would make the
  // schema's input type diverge from FrameDoc.
  scope: z.string(),
  maintainer: z.string(),
  extends: z.array(extendSchema).optional(),
  excludes: z.array(z.string().trim().min(1)).optional(),
  slots: contentSlotsSchema,
}) satisfies z.ZodType<FrameDoc, FrameDoc>;

// Resolver schema for the form: includes the version-scoped changelog. Used so
// zodResolver does not strip `changelog` from the submitted values (z.object
// drops unknown keys by default).
export const authoringFormSchema = authoringSchema.extend({
  changelog: z.string().optional(),
});

export function emptyFrameDoc(): FrameDoc {
  return {
    name: "",
    description: "",
    version: "",
    visibility: DEFAULT_VISIBILITY,
    scope: "",
    maintainer: "",
    slots: {},
  };
}

export function suggestNextVersion(current: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(current.trim());
  if (!m) return current;
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}
