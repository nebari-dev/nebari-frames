import { Controller, useFormContext } from "react-hook-form";
import { FieldError, useFieldError, errorId } from "./FieldError";
import { RichTextEditor } from "./RichTextEditor";

// A prose field of the form: one Markdown string, edited as rich text or as
// source. `label` names the control; the visible heading belongs to the caller.
export function MarkdownField({
  name,
  label,
  placeholder,
  size,
}: {
  name: string;
  label: string;
  placeholder?: string;
  size?: "sm" | "md" | "lg";
}) {
  const { control } = useFormContext();
  const error = useFieldError(name);
  return (
    <div className="space-y-1">
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <RichTextEditor
            label={label}
            value={(field.value as string | undefined) ?? ""}
            onChange={field.onChange}
            onBlur={field.onBlur}
            placeholder={placeholder}
            size={size}
            invalid={!!error}
            describedBy={error ? errorId(name) : undefined}
          />
        )}
      />
      <FieldError name={name} />
    </div>
  );
}
