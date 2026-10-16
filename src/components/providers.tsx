"use client";

import { ThemeProvider } from "next-themes";
import { ReactLenis } from "lenis/react";
import { MotionConfig, useReducedMotion } from "motion/react";
import { SoundEffects } from "./sound-effects";

export function Providers({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();

  return (
    <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange>
      {/* "user" = honor the OS reduced-motion setting for every motion component */}
      <MotionConfig reducedMotion="user">
        {reduce ? children : <ReactLenis root options={{ lerp: 0.1, anchors: true }}>{children}</ReactLenis>}
        <SoundEffects />
      </MotionConfig>
    </ThemeProvider>
  );
}
