import { ViewTransition } from "react";

// Wraps a page (from a template.tsx, which remounts on navigation) so the
// outgoing page fades out and the incoming one fades up. Going back up the
// hierarchy ("← Index") settles down instead. The wrapper div keeps it to a
// single snapshot per page rather than one per top-level section.
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      enter={{ "nav-back": "page-back", default: "page" }}
      exit={{ "nav-back": "page-back", default: "page" }}
      default="none"
    >
      <div>{children}</div>
    </ViewTransition>
  );
}

// A project's title (and media frame) carries the same view-transition name
// wherever it's listed, so navigating to its page morphs it into the header
// instead of swapping one for another. `default="none"` keeps each one still
// during unrelated transitions; only a matched pair animates.
// Names must be unique on screen: render each slug once per page.
// Links to project pages pass `prefetch`: the page depends on its slug, so
// without it it would stream in after the click and there'd be nothing to
// morph into.
export function SharedTitle({ slug, children }: { slug: string; children: React.ReactNode }) {
  return (
    <ViewTransition name={`project-title-${slug}`} share="morph" default="none">
      {children}
    </ViewTransition>
  );
}

export function SharedMedia({ slug, children }: { slug: string; children: React.ReactNode }) {
  return (
    <ViewTransition name={`project-media-${slug}`} share="morph-media" default="none">
      {children}
    </ViewTransition>
  );
}
