"use client";

import { useRef, useState } from "react";
import { useInView } from "motion/react";
import data from "@/content/contributions.json";
import { site } from "@/content/site";

// GitHub contribution calendar, rendered from the snapshot that
// `npm run contributions` writes. Dates and counts only — most of the work
// behind these squares lives in private repos.

type Day = { date: string; count: number; level: number; week: number; dow: number };

const MOBILE_WEEKS = 26;

const days: Day[] = (data.weeks as [string, number, number][][]).flatMap((week, w) =>
  week.map(([date, count, level]) => ({ date, count, level, week: w, dow: new Date(date + "T00:00:00Z").getUTCDay() })),
);
const weekCount = data.weeks.length;
const firstMobileWeek = Math.max(0, weekCount - MOBILE_WEEKS);

const fmt = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...opts });

// Longest run in the window, and the current one (today may still be empty).
function streaks() {
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  const end = days.at(-1)?.count ? days.length - 1 : days.length - 2;
  for (let i = end; i >= 0 && days[i].count > 0; i--) current++;
  return { longest, current };
}
const { longest, current } = streaks();

// A month label goes above the first week that starts in that month. A label
// that would crowd the next one (a stub month at either edge) is dropped.
function monthLabels(from: number) {
  const month = (w: number) => new Date((data.weeks[w][0][0] as string) + "T00:00:00Z").getUTCMonth();
  const starts: number[] = [];
  for (let w = from; w < weekCount; w++) if (w === from || month(w) !== month(w - 1)) starts.push(w);
  starts.push(weekCount);
  return starts
    .slice(0, -1)
    .filter((w, i) => starts[i + 1] - w >= 3)
    .map((w) => ({ week: w, text: fmt(data.weeks[w][0][0] as string, { month: "short" }) }));
}
const desktopMonths = monthLabels(0);
const mobileMonths = monthLabels(firstMobileWeek);

// Accent-tinted levels mixed toward transparent, so they sit on either theme.
const LEVEL_BG = [
  "color-mix(in oklab, var(--fg) 7%, transparent)",
  "color-mix(in oklab, var(--accent) 32%, transparent)",
  "color-mix(in oklab, var(--accent) 55%, transparent)",
  "color-mix(in oklab, var(--accent) 78%, transparent)",
  "var(--accent)",
];

const WEEKDAYS = [
  { dow: 1, text: "Mon" },
  { dow: 3, text: "Wed" },
  { dow: 5, text: "Fri" },
];

const describe = (d: Day) =>
  `${d.count === 0 ? "No" : d.count} contribution${d.count === 1 ? "" : "s"} on ${fmt(d.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`;

export function Contributions() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  // The 371 cells are most of the home page's HTML, so they're only built in
  // the browser once the graph is close; a block of the same size holds the
  // space until then.
  const near = useInView(ref, { once: true, margin: "800px 0px" });

  const [active, setActive] = useState(days.length - 1); // roving tab stop
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null);

  const show = (el: HTMLElement) => {
    const wrap = ref.current;
    const i = Number(el.dataset.i);
    if (!wrap || Number.isNaN(i)) return;
    const a = wrap.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const x = Math.min(Math.max(b.left + b.width / 2 - a.left, 90), a.width - 90);
    setTip({ i, x, y: b.top - a.top });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -Infinity, End: Infinity }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const min = window.matchMedia("(min-width: 640px)").matches ? 0 : days.findIndex((d) => d.week >= firstMobileWeek);
    const next = Math.min(Math.max(active + step, min), days.length - 1);
    setActive(next);
    ref.current?.querySelector<HTMLElement>(`[data-i="${next}"]`)?.focus();
  };

  return (
    <div>
      <div ref={ref} className="relative" onPointerLeave={() => setTip(null)}>
        <div
          role="group"
          aria-label={`${data.total} GitHub contributions in the last year`}
          onKeyDown={onKeyDown}
          onPointerOver={(e) => {
            const el = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
            if (el) show(el);
          }}
          onFocus={(e) => show(e.target as HTMLElement)}
          onBlur={() => setTip(null)}
          className="grid gap-[3px] [grid-template-columns:1.75rem_repeat(var(--m),minmax(0,1fr))] sm:[grid-template-columns:1.75rem_repeat(var(--n),minmax(0,1fr))]"
          style={{ "--n": weekCount, "--m": weekCount - firstMobileWeek } as React.CSSProperties}
        >
          {desktopMonths.map((m) => (
            <span
              key={`d${m.week}`}
              aria-hidden
              className="label hidden whitespace-nowrap pb-1 text-[0.65rem] normal-case tracking-normal sm:block"
              style={{ gridRow: 1, gridColumn: `${m.week + 2} / span 3` }}
            >
              {m.text}
            </span>
          ))}
          {mobileMonths.map((m) => (
            <span
              key={`m${m.week}`}
              aria-hidden
              className="label whitespace-nowrap pb-1 text-[0.65rem] normal-case tracking-normal sm:hidden"
              style={{ gridRow: 1, gridColumn: `${m.week - firstMobileWeek + 2} / span 3` }}
            >
              {m.text}
            </span>
          ))}
          {WEEKDAYS.map((d) => (
            <span
              key={d.text}
              aria-hidden
              className="label self-center text-[0.6rem] normal-case leading-none tracking-normal"
              style={{ gridRow: d.dow + 2, gridColumn: 1 }}
            >
              {d.text}
            </span>
          ))}

          {!near && (
            <span
              aria-hidden
              className="[aspect-ratio:var(--m)/7] sm:[aspect-ratio:var(--n)/7]"
              style={{ gridRow: "2 / span 7", gridColumn: "2 / -1" }}
            />
          )}
          {near && days.map((d, i) => (
            <span
              key={d.date}
              data-i={i}
              role="img"
              aria-label={describe(d)}
              tabIndex={i === active ? 0 : -1}
              onFocus={() => setActive(i)}
              className={`aspect-square rounded-[2px] outline-offset-1 outline-fg transition-[opacity,transform] duration-500 ease-[var(--ease-out)] hover:outline focus-visible:outline-2 [grid-column:var(--cm)] sm:[grid-column:var(--cd)] ${
                d.week < firstMobileWeek ? "hidden sm:block" : ""
              } ${inView ? "scale-100 opacity-100" : "scale-50 opacity-0"} motion-reduce:scale-100 motion-reduce:opacity-100 motion-reduce:transition-none`}
              style={
                {
                  gridRow: d.dow + 2,
                  "--cd": d.week + 2,
                  "--cm": d.week - firstMobileWeek + 2,
                  background: LEVEL_BG[d.level],
                  // the cascade: sweeps left to right, a little down each column
                  transitionDelay: `${d.week * 12 + d.dow * 25}ms`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {tip && (
          <div
            role="presentation"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-fg px-2.5 py-1.5 text-xs text-bg shadow-sm"
            style={{ left: tip.x, top: tip.y - 8 }}
          >
            <span className="font-medium">{days[tip.i].count === 0 ? "No" : days[tip.i].count} contribution{days[tip.i].count === 1 ? "" : "s"}</span>
            <span className="opacity-60"> · {fmt(days[tip.i].date, { month: "short", day: "numeric", year: "numeric" })}</span>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pl-[calc(1.75rem+3px)]">
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div className="flex items-baseline gap-2">
            <dt className="sr-only">Last year</dt>
            <dd>
              <span className="font-mono">{data.total.toLocaleString("en-US")}</span>{" "}
              <span className="text-muted">contributions in the last year</span>
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-muted">Longest streak</dt>
            <dd className="font-mono">{longest}d</dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-muted">Current</dt>
            <dd className="font-mono">{current}d</dd>
          </div>
        </dl>
        <div aria-hidden className="flex items-center gap-[3px] text-[0.65rem] text-muted">
          <span className="mr-1 font-mono">Less</span>
          {LEVEL_BG.map((bg) => (
            <span key={bg} className="size-[10px] rounded-[2px]" style={{ background: bg }} />
          ))}
          <span className="ml-1 font-mono">More</span>
        </div>
      </div>

      <p className="label mt-4 pl-[calc(1.75rem+3px)] normal-case tracking-normal text-faint">
        Mostly private repos, so counts only. Snapshot from{" "}
        {fmt(data.updated, { month: "short", day: "numeric", year: "numeric" })} ·{" "}
        <a href={site.github} target="_blank" rel="noreferrer" className="text-muted underline-offset-4 hover:text-fg hover:underline">
          @{data.login} on GitHub ↗
        </a>
      </p>
    </div>
  );
}
