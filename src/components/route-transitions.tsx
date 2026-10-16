"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

// Page transitions themselves are React <ViewTransition>s (the templates,
// shared-element.tsx and globals.css). This only announces them, so other
// modules — sound, analytics — can react without importing anything from here:
//
//   window.addEventListener("route-transition", (e) => e.detail.to)
export const ROUTE_TRANSITION_EVENT = "route-transition";

export type RouteTransitionDetail = { from: string; to: string; reducedMotion: boolean };

declare global {
  interface WindowEventMap {
    "route-transition": CustomEvent<RouteTransitionDetail>;
  }
}

export function onRouteTransition(listener: (detail: RouteTransitionDetail) => void) {
  const handler = (e: CustomEvent<RouteTransitionDetail>) => listener(e.detail);
  window.addEventListener(ROUTE_TRANSITION_EVENT, handler);
  return () => window.removeEventListener(ROUTE_TRANSITION_EVENT, handler);
}

export function RouteTransitions() {
  const pathname = usePathname();
  const prev = useRef(pathname);

  // A layout effect runs inside the view transition's update callback, i.e.
  // the moment the old page has been captured and the animation starts.
  useLayoutEffect(() => {
    if (prev.current === pathname) return;
    const detail: RouteTransitionDetail = {
      from: prev.current,
      to: pathname,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    };
    prev.current = pathname;
    window.dispatchEvent(new CustomEvent(ROUTE_TRANSITION_EVENT, { detail }));
  }, [pathname]);

  return null;
}
