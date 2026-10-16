"use client";

/**
 * The control panel — everything the original ControlPanel.tsx had (modes,
 * calibration, grid + clipping toggles, per-axis clip offsets, the
 * measurement list with remove / clear), restyled for the site and made
 * collapsible so it fits a phone-sized frame.
 */

import { type Dispatch, type ReactNode, useEffect, useRef, useState } from "react";
import {
  type Action,
  type Axis,
  type Range,
  type ViewerState,
  distance,
  formatLength,
  METERS_PER,
  MODELS,
  MODES,
  UNITS,
} from "./state";

const LABEL = "font-mono text-[11px] uppercase tracking-[0.08em]";

/* ----------------------------------------------------------------------------
 * Small parts
 * ------------------------------------------------------------------------- */

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-white/10 px-4 py-3.5 first:border-t-0">
      <div className="mb-2.5 flex min-h-5 items-center justify-between gap-2">
        <h3 className={`${LABEL} text-white/45`}>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function TextButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${LABEL} text-white/50 transition-colors hover:text-white disabled:pointer-events-none disabled:opacity-30`}
    >
      {children}
    </button>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onChange}
      className={`relative h-[18px] w-8 shrink-0 rounded-full border transition-colors ${
        on ? "border-[#ff6a2e] bg-[#ff6a2e]" : "border-white/20 bg-white/5"
      }`}
    >
      <span
        className={`absolute top-1/2 size-3 -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ${
          on ? "left-[15px] bg-[#0e0d0b]" : "left-[2px] bg-white/60"
        }`}
      />
    </button>
  );
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onChange}
      className={`${LABEL} rounded-lg border px-2.5 py-1.5 transition-colors ${
        on ? "border-white/30 bg-white/10 text-white" : "border-white/10 text-white/50 hover:border-white/25 hover:text-white/80"
      }`}
    >
      {children}
    </button>
  );
}

const THUMB =
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#ff6a2e] [&::-webkit-slider-thumb]:bg-[#141414] " +
  "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-2.5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#ff6a2e] [&::-moz-range-thumb]:bg-[#141414]";

/** Min/max handles on one track — one clip axis. */
function DualRange({ axis, value, onChange, disabled }: { axis: Axis; value: Range; onChange: (r: Range) => void; disabled: boolean }) {
  const [lo, hi] = value;
  const pct = (v: number) => ((v + 1) / 2) * 100;
  const input = (which: 0 | 1) => (
    <input
      type="range"
      min={-1}
      max={1}
      step={0.01}
      value={value[which]}
      disabled={disabled}
      aria-label={`${axis.toUpperCase()} ${which ? "max" : "min"}`}
      onChange={(e) => {
        const v = parseFloat(e.target.value);
        onChange(which ? [lo, Math.max(v, lo + 0.02)] : [Math.min(v, hi - 0.02), hi]);
      }}
      className={`pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent ${THUMB}`}
    />
  );
  return (
    <div className={`flex items-center gap-3 ${disabled ? "opacity-40" : ""}`}>
      <span className={`${LABEL} w-3 text-white/70`}>{axis}</span>
      <div className="relative h-5 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/15" />
        <div
          className="absolute top-1/2 h-[2px] -translate-y-1/2 bg-[#ff6a2e]"
          style={{ left: `${pct(lo)}%`, width: `${pct(hi) - pct(lo)}%` }}
        />
        {input(0)}
        {input(1)}
      </div>
      <span className="w-[84px] whitespace-nowrap text-right font-mono text-[11px] tabular-nums text-white/50">
        {lo.toFixed(2)} / {hi.toFixed(2)}
      </span>
    </div>
  );
}

function Step({ n, done, current, children }: { n: number; done: boolean; current: boolean; children: ReactNode }) {
  return (
    <li className={`flex gap-2.5 ${current ? "text-white" : done ? "text-white/45" : "text-white/35"}`}>
      <span
        className={`mt-px grid size-[18px] shrink-0 place-items-center rounded-full border font-mono text-[10px] ${
          done ? "border-[#ff6a2e] bg-[#ff6a2e] text-[#0e0d0b]" : current ? "border-white/60" : "border-white/20"
        }`}
      >
        {done ? "✓" : n}
      </span>
      <span className="text-[13px] leading-snug">{children}</span>
    </li>
  );
}

/* ----------------------------------------------------------------------------
 * Sections
 * ------------------------------------------------------------------------- */

function UnitPicker({ state, dispatch }: Props) {
  return (
    <div className="flex rounded-lg border border-white/10 p-0.5" role="radiogroup" aria-label="Units">
      {UNITS.map((u) => (
        <button
          key={u}
          type="button"
          role="radio"
          aria-checked={state.unit === u}
          onClick={() => dispatch({ type: "unit", unit: u })}
          className={`rounded-md px-2 py-0.5 font-mono text-[11px] transition-colors ${
            state.unit === u ? "bg-white/15 text-white" : "text-white/45 hover:text-white/80"
          }`}
        >
          {u}
        </button>
      ))}
    </div>
  );
}

function ModelSection({ state, dispatch }: Props) {
  return (
    <Section title="Scan">
      <div className="flex rounded-lg border border-white/10 p-0.5" role="radiogroup" aria-label="Scan">
        {MODELS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={state.model === m.id}
            onClick={() => dispatch({ type: "model", model: m.id })}
            className={`${LABEL} flex-auto whitespace-nowrap rounded-md px-2 py-1.5 text-[10px] tracking-[0.04em] transition-colors ${
              state.model === m.id ? "bg-white/15 text-white" : "text-white/45 hover:text-white/80"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
    </Section>
  );
}

function ScaleSection({ state, dispatch }: Props) {
  const c = state.calibration;
  const perUnit = c ? c.metersPerUnit / METERS_PER[state.unit] : 0;
  return (
    <Section
      title="Scale"
      aside={c && <TextButton onClick={() => dispatch({ type: "uncalibrate" })}>Reset</TextButton>}
    >
      {c ? (
        <div className="mb-3">
          <div className="flex items-baseline gap-2">
            <span className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-[#ff6a2e]" />
            <span className="font-mono text-[15px] tabular-nums text-white">
              1 u = {Number(perUnit.toPrecision(4))} {state.unit}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-white/45">
            Set from a {c.known} {c.unit} reference. Every length below is real.
          </p>
        </div>
      ) : (
        <div className="mb-3">
          <p className="text-[13px] leading-snug text-white/70">
            Lengths are in raw scan units. Click across something you know the size of and it all converts.
          </p>
          {state.mode !== "calibrate" && (
            <button
              type="button"
              onClick={() => dispatch({ type: "mode", mode: "calibrate" })}
              className={`${LABEL} mt-2.5 rounded-lg bg-[#ff6a2e] px-3 py-1.5 text-[#0e0d0b] transition-colors hover:bg-[#ff8452]`}
            >
              Set real scale
            </button>
          )}
        </div>
      )}
      <UnitPicker state={state} dispatch={dispatch} />
    </Section>
  );
}

function CalibrateSection({ state, dispatch }: Props) {
  const [known, setKnown] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const n = state.active.length;
  const raw = n === 2 ? distance(state.active[0], state.active[1]) : 0;
  const value = parseFloat(known);
  const valid = Number.isFinite(value) && value > 0;

  useEffect(() => {
    if (n === 2) input.current?.focus({ preventScroll: true });
  }, [n]);

  return (
    <Section title="Calibrate" aside={n > 0 && <TextButton onClick={() => dispatch({ type: "cancel" })}>Restart</TextButton>}>
      <ol className="space-y-2">
        <Step n={1} done={n >= 1} current={n === 0}>
          Click one end of a length you know
        </Step>
        <Step n={2} done={n >= 2} current={n === 1}>
          Click the other end
        </Step>
        <Step n={3} done={false} current={n === 2}>
          Type its real length
        </Step>
      </ol>
      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && n === 2) {
            dispatch({ type: "calibrate", known: value });
            setKnown("");
          }
        }}
      >
        {n === 2 && (
          <div className="mb-1.5 font-mono text-[11px] tabular-nums text-white/45">Picked: {raw.toFixed(4)} u</div>
        )}
        <div className="flex gap-1.5">
          <label className="flex min-w-0 flex-1 items-center rounded-lg border border-white/15 bg-black/30 pr-2 focus-within:border-white/50">
            <input
              ref={input}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="e.g. 30"
              value={known}
              disabled={n !== 2}
              onChange={(e) => setKnown(e.target.value)}
              aria-label={`Known length in ${state.unit}`}
              className="w-full min-w-0 bg-transparent px-2.5 py-1.5 font-mono text-[13px] text-white outline-none placeholder:text-white/25 disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="font-mono text-[11px] text-white/45">{state.unit}</span>
          </label>
          <button
            type="submit"
            disabled={!valid || n !== 2}
            className={`${LABEL} shrink-0 rounded-lg bg-[#ff6a2e] px-3 text-[#0e0d0b] transition-colors hover:bg-[#ff8452] disabled:bg-white/10 disabled:text-white/30`}
          >
            Apply
          </button>
        </div>
      </form>
    </Section>
  );
}

function SliceSection({ state, dispatch }: Props) {
  const { clip } = state;
  return (
    <Section
      title="Clipping box"
      aside={
        <div className="flex items-center gap-3">
          <TextButton onClick={() => dispatch({ type: "clipReset" })} disabled={!clip.enabled}>
            Reset
          </TextButton>
          <Switch on={clip.enabled} label="Clipping" onChange={() => dispatch({ type: "clip", clip: { enabled: !clip.enabled } })} />
        </div>
      }
    >
      <div className="space-y-1.5">
        {(["x", "y", "z"] as const).map((a) => (
          <DualRange
            key={a}
            axis={a}
            value={clip[a]}
            disabled={!clip.enabled}
            onChange={(r) => dispatch({ type: "clip", clip: { [a]: r } })}
          />
        ))}
      </div>
      {!clip.enabled && <p className="mt-2 text-[12px] text-white/45">Switch on to cut into the scan along any axis.</p>}
    </Section>
  );
}

function MeasureSection({ state, dispatch }: Props) {
  const n = state.active.length;
  return (
    <Section title="Measure" aside={n > 0 && <TextButton onClick={() => dispatch({ type: "cancel" })}>Cancel</TextButton>}>
      <p className="text-[13px] leading-snug text-white/70">
        {n === 0 ? "Click two points on the scan." : "Now the second point. Esc cancels."}
      </p>
    </Section>
  );
}

function MeasurementsSection({ state, dispatch }: Props) {
  if (!state.measurements.length) return null;
  return (
    <Section title={`Measurements · ${state.measurements.length}`} aside={<TextButton onClick={() => dispatch({ type: "clear" })}>Clear all</TextButton>}>
      <ul className="-mx-1.5 space-y-px">
        {state.measurements.map((m, i) => (
          <li key={m.id} className="group flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-white/5">
            <span className="w-6 font-mono text-[11px] text-white/35">M{i + 1}</span>
            <span className="flex-1 font-mono text-[13px] tabular-nums text-white">{formatLength(m.raw, state)}</span>
            <button
              type="button"
              title="Use as the calibration reference"
              onClick={() => dispatch({ type: "reference", id: m.id })}
              className={`${LABEL} text-[10px] text-white/40 transition-colors hover:text-[#ff6a2e]`}
            >
              Set scale
            </button>
            <button
              type="button"
              aria-label={`Remove M${i + 1}`}
              onClick={() => dispatch({ type: "remove", id: m.id })}
              className="grid size-5 place-items-center rounded text-white/40 transition-colors hover:bg-white/10 hover:text-white"
            >
              <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden>
                <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ViewSection({ state, dispatch, onResetView }: Props & { onResetView: () => void }) {
  return (
    <Section title="View">
      <div className="flex flex-wrap gap-1.5">
        <Toggle on={state.grid} onChange={() => dispatch({ type: "grid" })}>
          Grid
        </Toggle>
        <Toggle on={state.wireframe} onChange={() => dispatch({ type: "wireframe" })}>
          Wireframe
        </Toggle>
        <Toggle on={state.clip.enabled} onChange={() => dispatch({ type: "clip", clip: { enabled: !state.clip.enabled } })}>
          Clipping
        </Toggle>
        <button
          type="button"
          onClick={onResetView}
          className={`${LABEL} rounded-lg border border-white/10 px-2.5 py-1.5 text-white/50 transition-colors hover:border-white/25 hover:text-white/80`}
        >
          Reset view
        </button>
      </div>
    </Section>
  );
}

/* ----------------------------------------------------------------------------
 * Panel
 * ------------------------------------------------------------------------- */

interface Props {
  state: ViewerState;
  dispatch: Dispatch<Action>;
}

export function ControlPanel({
  state,
  dispatch,
  open,
  onOpenChange,
  onResetView,
}: Props & { open: boolean; onOpenChange: (o: boolean) => void; onResetView: () => void }) {
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-expanded={false}
        className={`${LABEL} pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-white/80 shadow-lg backdrop-blur-xl transition-colors hover:text-white`}
      >
        {state.calibration && <span className="size-1.5 rounded-full bg-[#ff6a2e]" />}
        Controls
        {state.measurements.length > 0 && <span className="text-white/40">{state.measurements.length}</span>}
        <Chevron up={false} />
      </button>
    );
  }

  const modeSection =
    state.mode === "calibrate" ? (
      <CalibrateSection state={state} dispatch={dispatch} />
    ) : state.mode === "slice" ? (
      <SliceSection state={state} dispatch={dispatch} />
    ) : state.mode === "measure" ? (
      <MeasureSection state={state} dispatch={dispatch} />
    ) : null;

  return (
    <div
      className="pointer-events-auto flex max-h-full w-[min(280px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/60 text-white shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 py-2 pl-4 pr-2">
        <span className={`${LABEL} text-white/80`}>Reality capture</span>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-expanded
          aria-label="Collapse controls"
          className="grid size-7 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Chevron up />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]" data-lenis-prevent>
        <ModelSection state={state} dispatch={dispatch} />
        {modeSection}
        <ScaleSection state={state} dispatch={dispatch} />
        <MeasurementsSection state={state} dispatch={dispatch} />
        <ViewSection state={state} dispatch={dispatch} onResetView={onResetView} />
      </div>
    </div>
  );
}

function Chevron({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 10 10" className={`size-2.5 transition-transform ${up ? "rotate-180" : ""}`} aria-hidden>
      <path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ----------------------------------------------------------------------------
 * Mode switcher (always visible, bottom centre)
 * ------------------------------------------------------------------------- */

export function ModeBar({ state, dispatch }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Viewer mode"
      className="flex gap-0.5 rounded-xl border border-white/10 bg-black/60 p-1 shadow-lg backdrop-blur-xl"
    >
      {MODES.map((m) => {
        const on = state.mode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => dispatch({ type: "mode", mode: m.id })}
            className={`${LABEL} rounded-lg px-2.5 py-1.5 transition-colors sm:px-3.5 ${
              on ? "bg-[#ff6a2e] text-[#0e0d0b]" : "text-white/60 hover:bg-white/5 hover:text-white"
            }`}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
