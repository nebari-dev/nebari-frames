import { useState } from "react";
import { useController, useFormContext, get } from "react-hook-form";
import { listToMarkdown, markdownToList } from "@/lib/list-markdown";
import { FieldError, useFieldError, errorId } from "./FieldError";
import { RichTextEditor } from "./RichTextEditor";

// Messages attached to single entries ("slots.rules.1"), which is where the
// server reports a violation in one of them. There is no row to put them
// under any more, so each is listed by position beneath the editor.
function useEntryErrors(name: string): string[] {
  const { formState } = useFormContext();
  const errors = get(formState.errors, name) as unknown;
  if (!Array.isArray(errors)) return [];
  return errors.flatMap((e: { message?: unknown } | undefined, i) =>
    typeof e?.message === "string" ? [`Entry ${i + 1}: ${e.message}`] : [],
  );
}

/**
 * A list slot edited as one document: every bullet is one entry. The stored
 * value stays an array of strings; `list-markdown.ts` owns the mapping.
 */
export function ListEditor({
  name,
  label,
  placeholder,
  size,
}: {
  name: `slots.${"rules" | "skills" | "prompts"}`;
  label: string;
  placeholder?: string;
  size?: "sm" | "md" | "lg";
}) {
  const { control } = useFormContext();
  const { field } = useController({ control, name: name as never });
  const items = (field.value as string[] | undefined) ?? [];
  const slotError = useFieldError(name);
  const entryErrors = useEntryErrors(name);
  const invalid = !!slotError || entryErrors.length > 0;

  // The author's own Markdown is kept beside the list it parses to. Rendering
  // the list back out on every keystroke would rewrite what they are typing -
  // a paragraph would turn into a bullet under the cursor - so the text is
  // only regenerated when the list changed from outside (a reset, a seed).
  const itemsKey = JSON.stringify(items);
  const [synced, setSynced] = useState({ key: itemsKey, markdown: listToMarkdown(items) });
  if (synced.key !== itemsKey) {
    setSynced({ key: itemsKey, markdown: listToMarkdown(items) });
  }

  return (
    <div className="space-y-1">
      <RichTextEditor
        label={label}
        value={synced.markdown}
        onChange={(markdown) => {
          const next = markdownToList(markdown);
          setSynced({ key: JSON.stringify(next), markdown });
          field.onChange(next);
        }}
        onBlur={field.onBlur}
        placeholder={placeholder ?? "One entry per bullet."}
        size={size}
        invalid={invalid}
        describedBy={slotError ? errorId(name) : undefined}
      />
      <FieldError name={name} />
      {entryErrors.map((message) => (
        <span key={message} role="alert" className="block text-xs text-destructive">
          {message}
        </span>
      ))}
    </div>
  );
}
