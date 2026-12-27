// Pages that belong to signing in. Returning to one after sign-in would show
// it again, or trap the user on "no access" after they have been added.
const AUTH_PAGES = /^\/(login|auth\/callback|no-access)(?=[/?#]|$)/;

// The in-app path to open after sign-in. Anything else falls back to home:
// "//host" is a path to the router but another site to the browser.
export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return AUTH_PAGES.test(value) ? "/" : value;
}
