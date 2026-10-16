"use client";

import { useSyncExternalStore } from "react";

// Interface sounds, synthesized with the Web Audio API — no audio files.
// Off by default. The AudioContext is created lazily, and only after the
// visitor has interacted with the page, so browsers never block or warn.
//
//   import { playSound, useSound } from "@/components/sound";
//   playSound("whoosh");                 // anywhere, no-op while muted
//   const { enabled, toggle } = useSound(); // in a component

export type SoundName = "tick" | "click" | "hover" | "whoosh" | "on";

const KEY = "sound";
const listeners = new Set<() => void>();
let enabled = false;
let loaded = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let lastHover = 0;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    enabled = localStorage.getItem(KEY) === "on";
  } catch {}
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  // Another tab flipped the setting.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    enabled = e.newValue === "on";
    fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function isSoundEnabled() {
  load();
  return enabled;
}

export function setSoundEnabled(on: boolean) {
  load();
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  listeners.forEach((fn) => fn());
  // Turning sound on is itself a gesture, so this is a safe moment to start
  // the context — and a small confirmation tells you it worked.
  if (on) playSound("on");
}

export function toggleSound() {
  setSoundEnabled(!isSoundEnabled());
}

function hasGesture() {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : true;
}

function context() {
  if (!ctx) {
    if (!hasGesture()) return null;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function noiseBuffer(ac: AudioContext) {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

// A short sine blip with a fast exponential decay.
function blip(ac: AudioContext, freq: number, peak: number, length: number, at = ac.currentTime) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.7, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(master!);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

// Band-passed noise — the body of a key press or a gust of air.
function hiss(ac: AudioContext, opts: { from: number; to: number; q: number; peak: number; attack: number; length: number }) {
  const at = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = opts.q;
  filter.frequency.setValueAtTime(opts.from, at);
  filter.frequency.exponentialRampToValueAtTime(opts.to, at + opts.length);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(opts.peak, at + opts.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + opts.length);
  src.connect(filter).connect(gain).connect(master!);
  src.start(at, Math.random() * 0.5);
  src.stop(at + opts.length + 0.02);
}

export function playSound(name: SoundName) {
  if (typeof window === "undefined" || !isSoundEnabled()) return;
  if (name === "hover") {
    // Sweeping across a row of links shouldn't sound like a ratchet.
    const now = performance.now();
    if (now - lastHover < 90) return;
    lastHover = now;
  }
  const ac = context();
  if (!ac || ac.state === "closed") return;

  switch (name) {
    case "tick":
      blip(ac, 1750, 0.05, 0.05);
      break;
    case "hover":
      blip(ac, 2600, 0.012, 0.025);
      break;
    case "click":
      hiss(ac, { from: 4200 + Math.random() * 900, to: 2600, q: 1.4, peak: 0.07, attack: 0.002, length: 0.03 });
      break;
    case "whoosh":
      hiss(ac, { from: 380, to: 1700, q: 0.8, peak: 0.05, attack: 0.14, length: 0.42 });
      break;
    case "on":
      blip(ac, 1320, 0.04, 0.06);
      blip(ac, 1760, 0.04, 0.08, ac.currentTime + 0.07);
      break;
  }
}

export function useSound() {
  const on = useSyncExternalStore(subscribe, isSoundEnabled, () => false);
  return { enabled: on, setEnabled: setSoundEnabled, toggle: toggleSound, play: playSound };
}
