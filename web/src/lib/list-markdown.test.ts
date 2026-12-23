import { describe, expect, it } from "vitest";
import { listToMarkdown, markdownToList } from "./list-markdown";

describe("markdownToList", () => {
  it.each([
    ["a tight bulleted list", "- one\n- two", ["one", "two"]],
    ["a loose bulleted list", "- one\n\n- two\n", ["one", "two"]],
    ["other bullet and number markers", "* one\n+ two\n1. three\n2) four", ["one", "two", "three", "four"]],
    ["a wrapped entry", "- one\n  still one\n- two", ["one\nstill one", "two"]],
    ["a nested list inside an entry", "- one\n  - inner\n- two", ["one\n- inner", "two"]],
    ["a second paragraph inside an entry", "- one\n\n  more\n- two", ["one\n\nmore", "two"]],
    ["plain paragraphs with no bullets", "one\n\ntwo", ["one", "two"]],
    ["a paragraph after a list", "- one\n\ntwo", ["one", "two"]],
    ["a lazy continuation line", "- one\nstill one", ["one\nstill one"]],
    ["empty bullets and blank input", "- \n-  \n\n", []],
  ])("reads %s", (_name, markdown, want) => {
    expect(markdownToList(markdown)).toEqual(want);
  });
});

describe("listToMarkdown", () => {
  it("writes one bullet per entry and indents continuation lines", () => {
    expect(listToMarkdown(["one", "two\nmore\n\n- inner"])).toBe("- one\n- two\n  more\n\n  - inner");
  });

  it("drops blank entries", () => {
    expect(listToMarkdown(["one", "  ", ""])).toBe("- one");
  });

  it.each([
    [["no hype"]],
    [["Squash before merge.", "Two approvals:\n- one from the owning team\n- one from anyone"]],
    [["first\n\nsecond paragraph", "plain"]],
  ])("round-trips %j", (items) => {
    expect(markdownToList(listToMarkdown(items))).toEqual(items);
  });
});
