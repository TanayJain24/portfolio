"use client";

import { useSound } from "./sound";
import { SpeakerIcon } from "./terminal";

export function SoundToggle() {
  const { enabled, toggle } = useSound();

  return (
    <button
      onClick={toggle}
      aria-pressed={enabled}
      aria-label="Interface sounds"
      title={enabled ? "Sound on" : "Sound off"}
      data-sound="hover"
      className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-fg/5 hover:text-fg"
    >
      <SpeakerIcon on={enabled} />
    </button>
  );
}
