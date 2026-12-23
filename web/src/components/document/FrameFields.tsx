import { Controller, useFormContext } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FieldError, useFieldError, errorProps } from "@/components/form/FieldError";
import { MarkdownField } from "@/components/form/MarkdownField";
import { VISIBILITY_VALUES } from "@/lib/frame-yaml";
import { cn } from "@/lib/utils";

// Name and description: the two fields every Frame has, and the only ones a
// first-time author has to understand before they can publish.
export function BasicsFields({ nameReadOnly }: { nameReadOnly: boolean }) {
  const { register } = useFormContext();
  const nameError = useFieldError("name");
  const descError = useFieldError("description");
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="frame-name">Name</Label>
        <Input
          id="frame-name"
          {...register("name")}
          // Identity is fixed after creation: a new version of a Frame is
          // still that Frame.
          // readOnly, not disabled: a disabled input drops out of the form's
          // values, and the name still has to be published.
          readOnly={nameReadOnly}
          placeholder="frame-name"
          className={cn("max-w-md font-mono", nameReadOnly && "bg-muted text-muted-foreground-strong")}
          {...errorProps("name", nameError)}
        />
        {!nameReadOnly && (
          <p className="text-xs text-muted-foreground">
            Lowercase letters, numbers, and hyphens. It cannot be changed later.
          </p>
        )}
        <FieldError name="name" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="frame-description">Description</Label>
        <Input
          id="frame-description"
          {...register("description")}
          placeholder="What is this frame for? One or two sentences."
          {...errorProps("description", descError)}
        />
        <FieldError name="description" />
      </div>
    </div>
  );
}

// The spec metadata that travels with the Frame. Optional, and below the
// content on purpose: none of it changes what the Frame says.
export function DetailsFields() {
  const { register, control } = useFormContext();
  const visibilityError = useFieldError("visibility");
  return (
    <div className="space-y-1">
      {/* A grid, not a flex row aligned on its bottom edge: the select and the
          inputs are different heights, and their labels have to line up. */}
      <div className="grid gap-4 sm:grid-cols-[9rem_11rem_14rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="frame-visibility">Visibility</Label>
          <Controller
            control={control}
            name="visibility"
            render={({ field }) => (
              <Select
                name={field.name}
                value={field.value as string}
                onValueChange={(v) => field.onChange(v)}
              >
                <SelectTrigger
                  id="frame-visibility"
                  aria-label="Visibility"
                  title="Declared intent that travels with the frame. Access is still governed by this org's roles and grants."
                  className="w-full"
                  onBlur={field.onBlur}
                  {...errorProps("visibility", visibilityError)}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VISIBILITY_VALUES.map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="frame-scope">Scope</Label>
          <Input id="frame-scope" {...register("scope")} placeholder="company" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="frame-maintainer">Maintainer</Label>
          <Input id="frame-maintainer" {...register("maintainer")} placeholder="team or person" />
        </div>
      </div>
      <FieldError name="visibility" />
    </div>
  );
}

// Version and changelog describe this publish, not the document, so they sit
// last, next to the button that uses them. A version conflict from the server
// lands on the version input here.
export function AboutVersionFields({
  // In Markdown mode the version comes from the document's own frontmatter,
  // so offering a second input here would just create two sources of truth.
  versionFromSource,
}: {
  versionFromSource?: boolean;
}) {
  const { register } = useFormContext();
  const versionError = useFieldError("version");
  return (
    <div className="space-y-4">
      {versionFromSource ? (
        <p className="text-sm text-muted-foreground">
          The version number is taken from the document&apos;s <code>version:</code> frontmatter.
        </p>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="frame-version">Version</Label>
          <Input
            id="frame-version"
            {...register("version")}
            placeholder="1.0.0"
            className="w-40 font-mono"
            {...errorProps("version", versionError)}
          />
        </div>
      )}
      <FieldError name="version" />
      <div className="space-y-1.5">
        <span className="text-sm font-medium">What changed</span>
        <MarkdownField
          name="changelog"
          label="What changed"
          size="sm"
          placeholder="A line or two for the people who use this frame."
        />
      </div>
    </div>
  );
}
