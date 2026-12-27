import { expect, it } from "vitest";
import { safeReturnTo } from "./returnTo";

it.each([
  ["/frames/acme/brand", "/frames/acme/brand"],
  ["/?view=cards#top", "/?view=cards#top"],
  ["/login-help", "/login-help"],
  ["/login", "/"],
  ["/login?x=1", "/"],
  ["/auth/callback?code=1", "/"],
  ["/no-access", "/"],
  ["//evil.example/x", "/"],
  ["https://evil.example", "/"],
  [undefined, "/"],
])("maps %s to %s", (value, want) => {
  expect(safeReturnTo(value)).toBe(want);
});
