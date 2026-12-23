import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Code, Heading, Italic, List, ListOrdered, TextQuote, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { richTextCanShow, tidyMarkdown } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

type Size = "sm" | "md" | "lg";
const MIN_HEIGHT: Record<Size, string> = { sm: "min-h-20", md: "min-h-32", lg: "min-h-64" };

function ToolbarButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(active && "bg-accent text-accent-foreground")}
      // Keeps the selection in the document: a button that takes focus first
      // would apply the format to nothing.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon />
    </Button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  // The editor does not re-render React on every transaction; this subscribes
  // to just the flags the buttons show.
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      code: e.isActive("code"),
      heading: e.isActive("heading"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
    }),
  });
  const run = () => editor.chain().focus();
  return (
    <div role="toolbar" aria-label="Formatting" className="flex items-center gap-0.5">
      <ToolbarButton icon={Bold} label="Bold" active={on.bold} onClick={() => run().toggleBold().run()} />
      <ToolbarButton icon={Italic} label="Italic" active={on.italic} onClick={() => run().toggleItalic().run()} />
      <ToolbarButton icon={Code} label="Code" active={on.code} onClick={() => run().toggleCode().run()} />
      <ToolbarButton
        icon={Heading}
        label="Heading"
        active={on.heading}
        onClick={() => run().toggleHeading({ level: 3 }).run()}
      />
      <ToolbarButton
        icon={List}
        label="Bulleted list"
        active={on.bullet}
        onClick={() => run().toggleBulletList().run()}
      />
      <ToolbarButton
        icon={ListOrdered}
        label="Numbered list"
        active={on.ordered}
        onClick={() => run().toggleOrderedList().run()}
      />
      <ToolbarButton
        icon={TextQuote}
        label="Quote"
        active={on.quote}
        onClick={() => run().toggleBlockquote().run()}
      />
    </div>
  );
}

/**
 * The one multi-line text control: a Markdown value edited either as rich text
 * or as its source. Markdown is the stored form and the only thing this emits,
 * so a field never holds anything the .frame.md codec or an MCP client would
 * have to translate.
 *
 * The rich view only writes back on a real edit. Opening a field and leaving it
 * alone must not re-serialize it, or every publish would carry formatting
 * churn the author never made.
 */
export function RichTextEditor({
  value,
  onChange,
  onBlur,
  label,
  placeholder,
  invalid,
  describedBy,
  size = "md",
}: {
  value: string;
  onChange: (markdown: string) => void;
  onBlur?: () => void;
  // The accessible name of the field. The Markdown view is named after it too.
  label: string;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  size?: Size;
}) {
  const canShowRich = richTextCanShow(value);
  const [mode, setMode] = useState<"rich" | "markdown">(canShowRich ? "rich" : "markdown");
  // Latched rather than derived: a field forced into Markdown stays there once
  // the offending text is gone, because the author is mid-edit in that view
  // and swapping it out from under them would move their cursor to nowhere.
  if (!canShowRich && mode !== "markdown") setMode("markdown");

  // The editor is created once, so its callbacks would close over the first
  // render's props; they read the current ones through these instead.
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlur);
  useEffect(() => {
    onChangeRef.current = onChange;
    onBlurRef.current = onBlur;
  });

  // The last Markdown the rich view produced. A `value` equal to it is our own
  // edit coming back down and must not be pushed into the document again,
  // which would reset the cursor on every keystroke.
  const lastEmitted = useRef(value);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [3, 4, 5, 6] },
        // Markdown has no underline, so the mark could never be saved.
        underline: false,
        link: { openOnClick: false },
      }),
      Markdown,
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    content: value,
    contentType: "markdown",
    onUpdate: ({ editor: e }) => {
      const markdown = e.isEmpty ? "" : tidyMarkdown(e.getMarkdown().trimEnd());
      lastEmitted.current = markdown;
      onChangeRef.current(markdown);
    },
    onBlur: () => onBlurRef.current?.(),
  });

  // A value that did not come from the rich view (a form reset, a template
  // seed, an edit made in the Markdown view) replaces the document.
  useEffect(() => {
    if (!editor || value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [editor, value]);

  // Set here rather than at creation so the name and error wiring follow the
  // props: the editable element is the textbox, so it is what must carry them.
  useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": label,
          ...(invalid ? { "aria-invalid": "true" } : {}),
          ...(describedBy ? { "aria-describedby": describedBy } : {}),
          class: cn("md-content px-3 py-2 outline-none", MIN_HEIGHT[size]),
        },
      },
    });
  }, [editor, label, invalid, describedBy, size]);

  return (
    <div
      data-slot="rich-text-editor"
      data-invalid={invalid ? "" : undefined}
      className={cn(
        "rounded-md border border-input bg-background",
        "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring",
        "data-[invalid]:border-destructive-foreground data-[invalid]:ring-2 data-[invalid]:ring-destructive-foreground",
      )}
    >
      <div className="flex min-h-10 items-center justify-between gap-2 border-b border-border px-1.5 py-1">
        {mode === "rich" && editor ? <Toolbar editor={editor} /> : <span />}
        <Tabs
          value={mode}
          onValueChange={(next) => setMode(next === "markdown" ? "markdown" : "rich")}
          className="gap-0"
        >
          <TabsList aria-label={`${label} editing mode`} className="h-8">
            <TabsTab value="rich" disabled={!canShowRich}>
              Rich text
            </TabsTab>
            <TabsTab value="markdown">Markdown</TabsTab>
          </TabsList>
        </Tabs>
      </div>
      {mode === "rich" ? (
        <EditorContent editor={editor} />
      ) : (
        <Textarea
          aria-label={`${label} Markdown`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={cn(
            "resize-y rounded-t-none border-0 font-mono text-xs focus-visible:ring-0 aria-invalid:ring-0",
            MIN_HEIGHT[size],
          )}
        />
      )}
      {!canShowRich && (
        <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
          This field has a table, a task list, an image, raw HTML, or a top-level heading, which the rich text
          view cannot show. Edit it as Markdown.
        </p>
      )}
    </div>
  );
}
