// A list slot (rules, skills, prompts) is stored as an array of strings, but
// it is written as one Markdown document: a bulleted list, one entry per
// bullet. These two functions are the only place that mapping lives, so the
// stored shape stays a list and no schema change rides on the editor.

const MARKER = /^([-*+]|\d+[.)])(\s+)(.*)$/;

/**
 * Splits a Markdown document into list entries. Each top-level list item is one
 * entry, with its indented continuation lines (a wrapped sentence, a nested
 * list) kept and dedented. Text outside any list is not thrown away: each
 * paragraph becomes its own entry, so an author who never types a bullet still
 * gets what they wrote.
 */
export function markdownToList(markdown: string): string[] {
  const items: string[] = [];
  let lines: string[] | null = null;
  let inItem = false;
  let indent = 0;

  const flush = () => {
    if (lines) {
      const text = lines.join("\n").trim();
      if (text !== "") items.push(text);
    }
    lines = null;
    inItem = false;
  };

  for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const marker = MARKER.exec(raw);
    if (marker) {
      flush();
      lines = [marker[3]];
      inItem = true;
      indent = marker[1].length + marker[2].length;
      continue;
    }
    if (raw.trim() === "") {
      // A blank line ends a paragraph, but inside an item it may only separate
      // two blocks of the same entry; what follows decides.
      if (inItem && lines) lines.push("");
      else flush();
      continue;
    }
    if (inItem && lines && /^\s/.test(raw)) {
      const leading = raw.length - raw.trimStart().length;
      lines.push(raw.slice(Math.min(indent, leading)));
      continue;
    }
    if (inItem && lines && lines[lines.length - 1] !== "") {
      // Unindented text directly under an item is a lazy continuation of it.
      lines.push(raw);
      continue;
    }
    if (inItem) flush();
    if (lines) lines.push(raw);
    else lines = [raw];
  }
  flush();
  return items;
}

/** Renders list entries as a Markdown bulleted list, one entry per bullet. */
export function listToMarkdown(items: readonly string[]): string {
  return items
    .filter((item) => item.trim() !== "")
    .map((item) =>
      item
        .split("\n")
        .map((line, i) => (i === 0 ? `- ${line}` : line === "" ? "" : `  ${line}`))
        .join("\n"),
    )
    .join("\n");
}
