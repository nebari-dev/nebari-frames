import type { FrameTemplateSummary } from "@gen/frames/v1/frame_pb";
import { Alert, AlertTitle, AlertAction } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

// The template choice, as a control on the form rather than a screen in front
// of it: picking one changes which sections the form shows, and the author can
// see that happen and change their mind.
//
// Org templates and built-ins are both listed, never merged or shadowed. An
// org template sharing a built-in's title sits beside it, marked as the org's:
// a precedence rule would be a permanent source of "why am I seeing the wrong
// one", and marking answers the question visually instead.
export function TemplateSelector({
  templates,
  value,
  onChange,
  failed,
  onRetry,
  labelledBy,
}: {
  templates: FrameTemplateSummary[];
  value: string;
  onChange: (id: string) => void;
  // Whether the list failed to load. Without this a failed list renders as no
  // choices at all - which looks like an answer ("there are no templates") to
  // a question that was never answered.
  //
  // A flag rather than the server's message: read failures across this app
  // state a fixed sentence, because the text on a failed read is storage or
  // wiring detail and retrying is the only thing the reader can act on.
  failed?: boolean;
  onRetry?: () => void;
  labelledBy?: string;
}) {
  if (failed) {
    return (
      <Alert variant="destructive">
        {/* No cause is stated: the client cannot tell an unreachable registry
            from one that answered with an error, and the case that prompted
            this - a database missing the templates table - is the second. */}
        <AlertTitle>Templates could not be loaded</AlertTitle>
        {onRetry && (
          <AlertAction>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          </AlertAction>
        )}
      </Alert>
    );
  }
  const ordered = [...templates.filter((t) => !t.builtin), ...templates.filter((t) => t.builtin)];
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : "Template"}
      value={value}
      onValueChange={(next) => onChange(String(next))}
      className="sm:grid-cols-2"
    >
      {ordered.map((t) => (
        <RadioGroupItem key={t.id} value={t.id} variant="box" description={t.description}>
          <span className="flex flex-wrap items-center gap-2">
            {t.title}
            {!t.builtin && <Badge variant="outline">Your organization</Badge>}
          </span>
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );
}
