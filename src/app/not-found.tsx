import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Off track",
  robots: { index: false },
};

// A stylized bend seen from above. The car follows the centerline,
// understeers off the outside of the turn, spins and stops in the gravel —
// roughly what generation 1 did in the TORCS replay (it crashed 1,197 m into
// g-track-1). Plain SVG + SMIL; reduced motion gets the last frame.
const TRACK = "M -40 236 C 120 236, 250 234, 330 196 S 470 70, 760 64";
const LINE = "M 20 236 C 140 236, 250 234, 320 200 C 380 172, 440 170, 520 196";
const SKID = "M 352 186 C 392 170, 448 172, 520 196";
// Where the car comes to rest: end of LINE, its heading there (18°) plus the spin.
const REST = { x: 520, y: 196, spin: 190, heading: 18 };

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-svh max-w-[1100px] flex-col justify-center px-5 pb-20 pt-32 sm:px-10">
      <div className="flex items-baseline justify-between gap-4">
        <p className="label">Error 404</p>
        <p className="label text-right">Gen 1 · off track at 1.20 km</p>
      </div>

      <div className="mt-4 overflow-hidden rounded-[28px] bg-surface sm:rounded-[36px]">
        <svg viewBox="40 50 640 220" className="block h-auto w-full" role="img" aria-label="A race car leaves the track at a bend and spins to a stop in the gravel">
          <defs>
            <pattern id="gravel" width="7" height="7" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.9" fill="var(--faint)" />
              <circle cx="5.5" cy="5" r="0.6" fill="var(--faint)" />
            </pattern>
            {/* Kerbs only through the corner */}
            <clipPath id="bend">
              <ellipse cx="370" cy="170" rx="95" ry="75" />
            </clipPath>
          </defs>

          <ellipse cx="500" cy="206" rx="120" ry="44" fill="url(#gravel)" opacity="0.7" transform="rotate(-8 500 206)" />

          <g fill="none" strokeLinecap="butt">
            <path d={TRACK} stroke="var(--accent)" strokeWidth="47" strokeDasharray="6 6" opacity="0.75" clipPath="url(#bend)" />
            <path d={TRACK} stroke="var(--line)" strokeWidth="42" />
            <path d={TRACK} stroke="var(--bg)" strokeWidth="38" />
            <path d={TRACK} stroke="var(--faint)" strokeWidth="1.25" strokeDasharray="10 12" opacity="0.6" />
          </g>

          {/* Animated version */}
          <g className="crash-live">
            <Skids animate />
            <g>
              <animateMotion
                path={LINE}
                dur="2.4s"
                rotate="auto"
                fill="freeze"
                calcMode="spline"
                keyPoints="0;0.62;1"
                keyTimes="0;0.5;1"
                keySplines="0 0 1 1; 0.15 0.65 0.3 1"
              />
              <g>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  values={`0;${REST.spin}`}
                  begin="1.25s"
                  dur="1.15s"
                  fill="freeze"
                  calcMode="spline"
                  keyTimes="0;1"
                  keySplines="0.2 0.6 0.3 1"
                />
                <Car blink />
              </g>
            </g>
          </g>

          {/* Last frame, for reduced motion */}
          <g className="crash-still">
            <Skids />
            <g transform={`translate(${REST.x} ${REST.y}) rotate(${REST.heading + REST.spin})`}>
              <Car />
            </g>
          </g>
        </svg>
      </div>

      <div className="mt-3 flex justify-between gap-4 px-1 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
        <span>g-track-1 · t+77.4 s</span>
        <span className="hidden sm:inline">0 / 1 laps · retired</span>
      </div>

      <h1 className="mt-12 text-[clamp(2.75rem,7vw,6rem)] font-medium leading-[0.95] tracking-[-0.05em]">
        This page went <span className="font-serif font-normal italic">off track.</span>
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-snug text-muted sm:text-xl">
        The link you followed doesn&apos;t lead anywhere. Generation 1 never finished a lap either — the later ones did.
      </p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/" className="rounded-full bg-fg px-6 py-3.5 text-[15px] text-bg transition-opacity hover:opacity-85">
          Back home
        </Link>
        <Link href="/projects" className="rounded-full border border-line px-6 py-3.5 text-[15px] transition-colors hover:bg-fg hover:text-bg">
          All projects
        </Link>
      </div>
    </div>
  );
}

// Two tire tracks, drawn in as the car slides (begin 1.2s).
function Skids({ animate }: { animate?: boolean }) {
  return (
    <g fill="none" stroke="var(--fg)" strokeWidth="2" strokeLinecap="round" opacity="0.3">
      {[-5, 5].map((dy) => (
        <path key={dy} d={SKID} transform={`translate(0 ${dy})`} pathLength={1} strokeDasharray="1 1" strokeDashoffset={animate ? 1 : 0}>
          {animate && (
            <animate
              attributeName="stroke-dashoffset"
              values="1;0"
              begin="1.2s"
              dur="1.2s"
              fill="freeze"
              calcMode="spline"
              keyTimes="0;1"
              keySplines="0.2 0.6 0.3 1"
            />
          )}
        </path>
      ))}
    </g>
  );
}

// Pointing along +x, centered on the origin.
function Car({ blink }: { blink?: boolean }) {
  return (
    <g>
      {[-7, 7].map((x) =>
        [-7, 7].map((y) => <rect key={`${x}${y}`} x={x - 3} y={y - 1.75} width="6" height="3.5" rx="1" fill="var(--fg)" />),
      )}
      <rect x="-12" y="-5.5" width="24" height="11" rx="3.5" fill="var(--accent)" />
      <rect x="-3" y="-3" width="7" height="6" rx="2" fill="var(--fg)" opacity="0.8" />
      <rect x="-13" y="-4" width="2" height="8" rx="1" fill="#ffb02e" opacity={blink ? 0 : 0.9}>
        {blink && <animate attributeName="opacity" values="0;0.95;0" begin="2.5s" dur="1s" repeatCount="indefinite" />}
      </rect>
    </g>
  );
}
