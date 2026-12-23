import { useState } from "react";
import { Link } from "react-router";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import type { Timestamp } from "@bufbuild/protobuf/wkt";
import type { FrameVersionSummary } from "@gen/frames/v1/frame_pb";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function fmtDate(ts?: Timestamp): string {
  if (!ts) return "";
  return timestampDate(ts).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// The changelog is Markdown; the rail has room for one plain line of it.
function firstLine(changelog: string): string {
  const line = changelog.split("\n").find((l) => l.trim() !== "") ?? "";
  return line.replace(/^\s*(#{1,6}|[-*+]|\d+[.)])\s+/, "").replace(/[*_`]/g, "");
}

// Search only earns its space once the list is long enough to scroll.
const SEARCH_FROM = 6;

/**
 * Every published version of a frame, newest first, as the page's navigation:
 * picking one shows that version beside the list. Each row is a link, so a
 * version is addressable and the back button undoes a pick.
 */
export function VersionsRail({
  versions,
  current,
  latest,
}: {
  versions: FrameVersionSummary[];
  // The version on screen.
  current: string;
  latest: string;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q
    ? versions.filter((v) =>
        [v.version, v.changelog, v.publishedBy].some((s) => s.toLowerCase().includes(q)),
      )
    : versions;

  return (
    <nav aria-label="Versions" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Versions</h2>
        <span className="text-xs text-muted-foreground">{versions.length}</span>
      </div>
      {versions.length >= SEARCH_FROM && (
        <Input
          type="search"
          aria-label="Search versions"
          placeholder="Search versions"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {versions.length === 0 ? "No versions to show." : "No versions match."}
        </p>
      ) : (
        // The left border is the history line; each row hangs a dot on it.
        <ol className="ml-1.5 border-l border-border">
          {shown.map((v) => {
            const selected = v.version === current;
            return (
              <li key={v.version} className="relative pl-4">
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-4 -left-[4.5px] size-2 rounded-full ring-2 ring-canvas",
                    selected ? "bg-primary" : "bg-border-strong",
                  )}
                />
                <Link
                  // The latest version is the page's default, so it keeps the
                  // bare URL that links elsewhere in the app already use.
                  to={{ search: v.version === latest ? "" : `?version=${encodeURIComponent(v.version)}` }}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "block space-y-0.5 rounded-md px-3 py-2.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                    selected && "bg-accent",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium">v{v.version}</span>
                    {v.version === latest && <Badge variant="outline">Latest</Badge>}
                  </span>
                  <span className="line-clamp-2 text-sm text-muted-foreground-strong">
                    {firstLine(v.changelog) || "No description"}
                  </span>
                  <span className="block text-xs text-muted-foreground-strong">
                    {[v.publishedBy, fmtDate(v.publishedAt)].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </nav>
  );
}
