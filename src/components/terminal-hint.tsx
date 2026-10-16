"use client";

import { openTerminal } from "./terminal";

// The footer's quiet pointer to the terminal. Keyboards only — on touch the
// terminal lives in the ⌘K menu.
export function TerminalHint() {
  return (
    <button onClick={openTerminal} className="label hidden text-faint transition-colors hover:text-fg pointer-fine:inline">
      Press <kbd className="font-mono">~</kbd> for a terminal
    </button>
  );
}
