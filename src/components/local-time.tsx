"use client";

import { useSyncExternalStore } from "react";

// A live clock in my timezone — small, but it reads as "a real person is here".
function subscribe(cb: () => void) {
  const id = setInterval(cb, 15_000);
  return () => clearInterval(id);
}

export function LocalTime({ timeZone }: { timeZone: string }) {
  const time = useSyncExternalStore(
    subscribe,
    () => new Date().toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" }),
    () => "",
  );
  return <span suppressHydrationWarning>{time}</span>;
}
