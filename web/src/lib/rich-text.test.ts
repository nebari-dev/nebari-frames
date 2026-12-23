import { describe, expect, it } from "vitest";
import { richTextCanShow, tidyMarkdown } from "./rich-text";

describe("richTextCanShow", () => {
  it.each([
    ["plain prose", "Be **clear**.\n\n- one\n- two\n\n### Heading", true],
    ["an autolink", "See <https://example.com>.", true],
    ["a table", "| a | b |\n| - | - |", false],
    ["raw HTML", "a <br> b", false],
    ["an image", "![alt](x.png)", false],
    ["a task list", "- [ ] todo", false],
    ["a top-level heading", "## Section", false],
  ])("%s", (_name, markdown, want) => {
    expect(richTextCanShow(markdown)).toBe(want);
  });
});

describe("tidyMarkdown", () => {
  it.each([
    ["an underscore inside a word", "use snake\\_case\\_names", "use snake_case_names"],
    ["an asterisk between spaces", "2 \\* 3", "2 * 3"],
    ["an escape that guards real emphasis", "\\*not bold\\*", "\\*not bold\\*"],
    ["a backslash inside inline code", "`a\\_b`", "`a\\_b`"],
    ["a backslash inside a code block", "```\na\\_b\n```", "```\na\\_b\n```"],
  ])("handles %s", (_name, input, want) => {
    expect(tidyMarkdown(input)).toBe(want);
  });
});
