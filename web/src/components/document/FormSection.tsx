import { useId, type ReactNode } from "react";

// One titled block of a long form: what it is, one line on why it is there,
// then the controls. The intro is not optional decoration - on a form this
// long it is what lets an author skip a section they do not need.
export function FormSection({
  title,
  intro,
  aside,
  children,
}: {
  title: string;
  intro?: ReactNode;
  // Sits opposite the title: a badge, or the section's remove control.
  aside?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="group space-y-4 border-t border-border pt-8">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 id={headingId} className="text-lg font-semibold">
            {title}
          </h2>
          {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
        </div>
        {aside && <div className="flex shrink-0 items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
