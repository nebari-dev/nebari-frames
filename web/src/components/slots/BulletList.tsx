import { MarkdownView } from "@/components/MarkdownView";

// List entries are written as Markdown (the authoring form edits a list slot
// as one document), so each is rendered as Markdown rather than shown raw.
export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {items.map((item, i) => (
        <li key={i}>
          <MarkdownView source={item} />
        </li>
      ))}
    </ul>
  );
}
