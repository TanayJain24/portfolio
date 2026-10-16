/**
 * Viewer state for the Reality Capture demo. Mirrors the original app's
 * zustand store (src/store/useMeasurementStore.ts): modes, two-point
 * measurements, calibration against a known length, a min/max clipping box
 * per axis and the grid toggle. Kept as a plain reducer so the site doesn't
 * pull in a state library for one demo.
 */

export type Mode = "orbit" | "slice" | "measure" | "calibrate";
export type Vec3 = [number, number, number];
export type Unit = "mm" | "cm" | "m" | "in";
export type Axis = "x" | "y" | "z";
export type Range = [number, number]; // normalised -1..1 across the model bounds

export const MODES: { id: Mode; label: string }[] = [
  { id: "orbit", label: "Orbit" },
  { id: "slice", label: "Slice" },
  { id: "measure", label: "Measure" },
  { id: "calibrate", label: "Calibrate" },
];

export type ModelId = "hall" | "frame";

/**
 * The scans the viewer can switch between. Each GLB is only fetched once
 * picked. `bytes` is the file size, for the progress bar. `fit` scales the
 * opening camera distance (1 = whole bounding sphere in view); the hall scan
 * is mostly floor, so it opens closer in on the rig.
 */
export const MODELS: { id: ModelId; label: string; url: string; fit: number; bytes: number }[] = [
  { id: "frame", label: "PVC frame", url: "/demos/rov/pvc-frame.glb", fit: 0.75, bytes: 1_127_132 },
  { id: "hall", label: "Lecture hall rig", url: "/demos/rov/lecture-hall-rig.glb", fit: 0.55, bytes: 949_008 },
];

export const modelInfo = (id: ModelId) => MODELS.find((m) => m.id === id)!;

export const UNITS: Unit[] = ["mm", "cm", "m", "in"];
export const METERS_PER: Record<Unit, number> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254 };
const DECIMALS: Record<Unit, number> = { mm: 1, cm: 1, m: 3, in: 2 };

export interface Measurement {
  id: number;
  a: Vec3;
  b: Vec3;
  raw: number; // scene units
}

export interface Clip {
  enabled: boolean;
  x: Range;
  y: Range;
  z: Range;
}

export interface Calibration {
  metersPerUnit: number;
  a: Vec3;
  b: Vec3;
  known: number; // in `unit` at the time it was set
  unit: Unit;
}

export interface ViewerState {
  model: ModelId;
  mode: Mode;
  active: Vec3[]; // points placed for the measurement / calibration in progress
  measurements: Measurement[];
  nextId: number;
  calibration: Calibration | null;
  unit: Unit;
  clip: Clip;
  grid: boolean;
  wireframe: boolean;
}

export const FULL_RANGE: Range = [-1, 1];

export const initialState: ViewerState = {
  model: "frame",
  mode: "orbit",
  active: [],
  measurements: [],
  nextId: 1,
  calibration: null,
  unit: "cm",
  clip: { enabled: false, x: FULL_RANGE, y: FULL_RANGE, z: FULL_RANGE },
  grid: true,
  wireframe: false,
};

export type Action =
  | { type: "model"; model: ModelId }
  | { type: "mode"; mode: Mode }
  | { type: "pick"; point: Vec3 }
  | { type: "cancel" }
  | { type: "remove"; id: number }
  | { type: "clear" }
  | { type: "calibrate"; known: number }
  | { type: "reference"; id: number }
  | { type: "uncalibrate" }
  | { type: "unit"; unit: Unit }
  | { type: "clip"; clip: Partial<Clip> }
  | { type: "clipReset" }
  | { type: "grid" }
  | { type: "wireframe" }
  | { type: "reset" };

export function distance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function reducer(s: ViewerState, action: Action): ViewerState {
  switch (action.type) {
    case "model":
      // Points, the scale and the clip box all live in one scan's coordinates,
      // so a new scan starts clean. The unit, grid and mode carry over.
      return s.model === action.model
        ? s
        : { ...initialState, model: action.model, mode: s.mode, unit: s.unit, grid: s.grid };
    case "mode":
      return s.mode === action.mode ? s : { ...s, mode: action.mode, active: [] };
    case "pick": {
      if (s.mode === "measure") {
        if (s.active.length === 0) return { ...s, active: [action.point] };
        const [a] = s.active;
        const b = action.point;
        const raw = distance(a, b);
        if (raw <= 0) return s;
        return {
          ...s,
          active: [],
          nextId: s.nextId + 1,
          measurements: [...s.measurements, { id: s.nextId, a, b, raw }],
        };
      }
      if (s.mode === "calibrate") {
        return { ...s, active: s.active.length >= 2 ? [action.point] : [...s.active, action.point] };
      }
      return s;
    }
    case "cancel":
      return s.active.length ? { ...s, active: [] } : s;
    case "remove":
      return { ...s, measurements: s.measurements.filter((m) => m.id !== action.id) };
    case "clear":
      return { ...s, measurements: [], active: s.mode === "measure" ? [] : s.active };
    case "calibrate": {
      if (s.active.length !== 2 || !(action.known > 0)) return s;
      const [a, b] = s.active;
      const raw = distance(a, b);
      if (raw <= 0) return s;
      return {
        ...s,
        calibration: { metersPerUnit: (action.known * METERS_PER[s.unit]) / raw, a, b, known: action.known, unit: s.unit },
        active: [],
        // Straight into measuring — that's what you calibrated for.
        mode: "measure",
      };
    }
    case "reference": {
      const m = s.measurements.find((x) => x.id === action.id);
      return m ? { ...s, mode: "calibrate", active: [m.a, m.b] } : s;
    }
    case "uncalibrate":
      return { ...s, calibration: null };
    case "unit":
      return { ...s, unit: action.unit };
    case "clip":
      return { ...s, clip: { ...s.clip, ...action.clip } };
    case "clipReset":
      return { ...s, clip: { ...s.clip, x: FULL_RANGE, y: FULL_RANGE, z: FULL_RANGE } };
    case "grid":
      return { ...s, grid: !s.grid };
    case "wireframe":
      return { ...s, wireframe: !s.wireframe };
    case "reset":
      return { ...s, active: [], clip: initialState.clip, wireframe: false };
  }
}

/** Scene units → a display string: raw units until calibrated, then real ones. */
export function formatLength(raw: number, s: Pick<ViewerState, "calibration" | "unit">) {
  if (!s.calibration) return `${raw.toFixed(4)} u`;
  const v = (raw * s.calibration.metersPerUnit) / METERS_PER[s.unit];
  return `${v.toFixed(DECIMALS[s.unit])} ${s.unit}`;
}

export function clipActive(c: Clip) {
  return c.enabled && [c.x, c.y, c.z].some(([lo, hi]) => lo > -1 || hi < 1);
}
