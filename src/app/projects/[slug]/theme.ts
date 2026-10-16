import type { Project } from "@/content/projects";

// Each project page gets its own accent, derived from the project's color and
// nudged in lightness until it passes WCAG AA (4.5:1) as text on the page in
// both themes. Computed at build time; globals.css picks the light or dark
// half via [data-theme].

// Must match --bg / --muted in globals.css.
const LIGHT = { bg: "#f3f0e8", muted: "#6d685b", fg: "#16140f" };
const DARK = { bg: "#0e0d0b", muted: "#918b7d", fg: "#ece8de" };
const AA = 4.5;

type RGB = [number, number, number];

const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (c: RGB) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
};

function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

// Walk lightness toward `dir` (−1 darker, +1 lighter) until the color reads
// on every background given.
function readable(h: number, s: number, l: number, dir: -1 | 1, backgrounds: string[]) {
  for (let i = 0; i <= 100; i++) {
    const hex = fromHsl(h, s, Math.min(1, Math.max(0, l + dir * i * 0.01)));
    if (backgrounds.every((bg) => contrast(hex, bg) >= AA)) return hex;
  }
  return dir < 0 ? LIGHT.fg : DARK.fg;
}

// Strongest tint of `bg` toward `color` (up to `max`) that keeps muted text AA.
function band(bg: string, color: string, muted: string, max: number) {
  for (let t = max; t > 0; t -= 0.01) {
    const hex = mix(bg, color, t);
    if (contrast(muted, hex) >= AA) return hex;
  }
  return bg;
}

export type ProjectTheme = Record<`--pt-${string}`, string>;

export function projectTheme(project: Project): ProjectTheme {
  const seed = project.theme?.accent ?? project.tint;
  const [h, s0, l0] = toHsl(seed);
  // Tints are deliberately muddy; lift saturation so the accent reads as a color.
  const s = Math.min(0.62, Math.max(s0, 0.5));

  const bandLight = band(LIGHT.bg, fromHsl(h, s, 0.5), LIGHT.muted, 0.09);
  const bandDark = band(DARK.bg, project.tint, DARK.muted, 0.55);
  const accentLight = readable(h, s, 0.5, -1, [LIGHT.bg, bandLight]);
  const accentDark = readable(h, s, Math.max(l0, 0.55), 1, [DARK.bg, bandDark]);
  const onAccent = (a: string) => (contrast(a, "#ffffff") >= contrast(a, DARK.bg) ? "#ffffff" : DARK.bg);

  return {
    "--pt-accent-light": accentLight,
    "--pt-accent-dark": accentDark,
    "--pt-accent-fg-light": onAccent(accentLight),
    "--pt-accent-fg-dark": onAccent(accentDark),
    "--pt-band-light": bandLight,
    "--pt-band-dark": bandDark,
  };
}
