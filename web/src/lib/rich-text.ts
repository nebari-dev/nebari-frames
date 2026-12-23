// What the rich text view cannot draw. A field holding any of these opens as
// Markdown and stays there: the rich view would drop them the first time the
// author typed, and losing a table to fix a typo is not a trade anyone agreed
// to. `#` and `##` are on the list because a slot's own headings start at
// `###` (the .frame.md codec owns `##`), so the rich view does not model them.
const UNSUPPORTED = [
  /^\s*\|.+\|\s*$/m,
  /<\/?[a-z][a-z0-9]*(\s[^>]*)?\/?>/i,
  /!\[[^\]]*\]\(/,
  /^#{1,2}\s/m,
  /^\s*[-*+]\s+\[[ xX]\]/m,
];

export function richTextCanShow(markdown: string): boolean {
  return !UNSUPPORTED.some((re) => re.test(markdown));
}

// The serializer escapes every `_` and `*` it meets, including the ones that
// could never start emphasis. Left alone, `snake_case` would be stored as
// `snake\_case`, which is noise in a document whose reader is often a model.
// Only the two always-safe cases are undone - an underscore inside a word, an
// asterisk with space on both sides - and never inside code, where a backslash
// is the author's own.
export function tidyMarkdown(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(/(?<=\w)\\_(?=\w)/g, "_").replace(/(?<=^|\s)\\\*(?=\s)/gm, "*"),
    )
    .join("");
}
