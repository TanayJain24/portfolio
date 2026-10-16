"use client";

import { useLenis } from "lenis/react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import { site } from "@/content/site";

// Shared plumbing for the command menu and the terminal: scroll locking,
// in-page navigation that cooperates with Lenis, and the site's actions.

export function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

// Freeze the page behind an overlay. Lenis owns scrolling when it's running.
export function useScrollLock(active: boolean) {
  const lenis = useLenis();
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    lenis?.stop();
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
      lenis?.start();
    };
  }, [active, lenis]);
}

export function useGo() {
  const router = useRouter();
  const pathname = usePathname();
  const lenis = useLenis();

  const scrollTo = useCallback(
    (el: Element, offset = 80) => {
      const top = el.getBoundingClientRect().top + window.scrollY - offset;
      if (lenis) lenis.scrollTo(top, { duration: 1.2, force: true });
      else window.scrollTo({ top, behavior: "smooth" });
    },
    [lenis],
  );

  // "/#about" scrolls in place when already on the home page.
  const go = useCallback(
    (href: string) => {
      const [path, hash] = href.split("#");
      if (hash && (path || "/") === pathname) {
        const el = document.getElementById(hash);
        if (el) {
          history.replaceState(null, "", `#${hash}`);
          scrollTo(el);
          return;
        }
      }
      router.push(href);
    },
    [pathname, router, scrollTo],
  );

  // A project's live demo: on the home page it's the project's chapter in
  // "Selected work" (the sticky screen plays whichever chapter is centered);
  // anywhere else, the project page, where the demo sits under the header.
  const goToDemo = useCallback(
    (slug: string) => {
      const link = pathname === "/" ? document.querySelector(`#work a[href="/projects/${slug}"]`) : null;
      const chapter = link?.parentElement?.parentElement;
      if (chapter) {
        const wide = window.matchMedia("(min-width: 1024px)").matches;
        const offset = wide ? (window.innerHeight - chapter.getBoundingClientRect().height) / 2 : 88;
        scrollTo(chapter, offset);
        return;
      }
      router.push(`/projects/${slug}`);
    },
    [pathname, router, scrollTo],
  );

  return { go, goToDemo };
}

export async function copyEmail() {
  try {
    await navigator.clipboard.writeText(site.email);
    return true;
  } catch {
    return false;
  }
}

export function openExternal(href: string) {
  window.open(href, "_blank", "noopener,noreferrer");
}

export const linkedin = site.socials.find((s) => s.label === "LinkedIn")?.href;
