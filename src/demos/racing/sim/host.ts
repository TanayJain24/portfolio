// Drives the simulation in real time (or as fast as possible) and streams frames to the UI.
// Runs inside a Web Worker (sim.worker.ts) or, as a fallback, on the main thread.

import { PHYSICS } from "./config";
import { EvolveRunner, type GenSummary, type Pretrained, TrainedRunner, type TrainedStats } from "./engine";

export type Mode = "evolve" | "trained";
export type Speed = 1 | 4 | "max";

export type ToSim =
  | { type: "play"; value: boolean }
  | { type: "speed"; value: Speed }
  | { type: "mode"; value: Mode }
  | { type: "pretrained"; value: Pretrained }
  | { type: "mutation"; value: number }
  | { type: "freshTracks"; value: boolean }
  | { type: "newTrack" }
  | { type: "reset" };

export type TrackMsg = {
  type: "track";
  mode: Mode;
  center: Float32Array;
  left: Float32Array;
  right: Float32Array;
  start: [number, number, number, number]; // x, y, normal x, normal y at the start line
  halfWidth: number;
};

export type FrameMsg = {
  type: "frame";
  mode: Mode;
  raceId: number;
  interval: number; // ms until the next frame is expected (for interpolation)
  x: Float32Array;
  y: Float32Array;
  heading: Float32Array;
  status: Uint8Array;
  leader: number;
  rays: Float32Array; // leader's 9 ray lengths (m)
  alive: number;
  total: number;
  time: number; // simulated seconds into the race
  generation: number;
};

export type StatsMsg = {
  type: "stats";
  generation: number;
  history: GenSummary[];
  bestEver: number | null;
  bestLapEver: number | null;
  trained: TrainedStats | null;
};

export type FromSim = TrackMsg | FrameMsg | StatsMsg;

type Post = (msg: FromSim, transfer?: Transferable[]) => void;

const STEP_MS = PHYSICS.dt * 1000;
const MAX_BUDGET_MS = 14;

export function createSimHost(post: Post): { handle: (msg: ToSim) => void; dispose: () => void } {
  const evolve = new EvolveRunner();
  let trained: TrainedRunner | null = null;
  let mode: Mode = "evolve";
  let playing = false;
  let speed: Speed = 1;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  let carry = 0;
  let disposed = false;

  const runner = () => (mode === "trained" && trained ? trained : evolve);

  function sendTrack() {
    const t = runner().track;
    const pack = (xs: Float64Array, ys: Float64Array) => {
      const out = new Float32Array(t.n * 2);
      for (let i = 0; i < t.n; i++) {
        out[2 * i] = xs[i];
        out[2 * i + 1] = ys[i];
      }
      return out;
    };
    const center = pack(t.cx, t.cy);
    const left = pack(t.lx, t.ly);
    const right = pack(t.rx, t.ry);
    const s = t.startIndex;
    post({ type: "track", mode, center, left, right, start: [t.cx[s], t.cy[s], t.nx[s], t.ny[s]], halfWidth: t.halfWidth }, [
      center.buffer,
      left.buffer,
      right.buffer,
    ]);
  }

  function sendStats() {
    post({
      type: "stats",
      generation: evolve.generation,
      history: evolve.history.slice(),
      bestEver: Number.isFinite(evolve.bestEver) ? evolve.bestEver : null,
      bestLapEver: evolve.bestLapEver,
      trained: trained ? { ...trained.stats } : null,
    });
  }

  let lastTrack: unknown = null;
  function sendFrame(interval: number) {
    const r = runner();
    if (r.track !== lastTrack) {
      lastTrack = r.track;
      sendTrack();
    }
    const sim = r.sim;
    const leader = r.leader();
    const x = Float32Array.from(sim.x);
    const y = Float32Array.from(sim.y);
    const heading = Float32Array.from(sim.heading);
    const status = sim.status.slice();
    const rays = r.leaderRays(leader);
    post(
      {
        type: "frame",
        mode,
        raceId: r.raceId,
        interval,
        x,
        y,
        heading,
        status,
        leader,
        rays,
        alive: sim.alive,
        total: sim.n,
        time: sim.time,
        generation: evolve.generation,
      },
      [x.buffer, y.buffer, heading.buffer, status.buffer, rays.buffer],
    );
  }

  /** one physics tick of the active runner; true if the HUD stats changed */
  function tick(): boolean {
    if (mode === "trained" && trained) return trained.step();
    return evolve.step() !== null;
  }

  function loop() {
    timer = null;
    if (!playing || disposed) return;
    const now = performance.now();
    let statsChanged = false;
    // a single trained car at full speed would flash through ~100 tracks a second; cap it
    const eff = speed === "max" && mode === "trained" ? 8 : speed;
    if (eff === "max") {
      const until = now + MAX_BUDGET_MS;
      do {
        for (let k = 0; k < 4; k++) statsChanged = tick() || statsChanged;
      } while (performance.now() < until);
      sendFrame(16);
      if (statsChanged) sendStats();
      timer = setTimeout(loop, 2);
      return;
    }
    const stepMs = STEP_MS / eff;
    carry += (now - last) / stepMs;
    last = now;
    let n = Math.min(Math.floor(carry), 12);
    carry = Math.min(carry - n, 2);
    if (n > 0) {
      while (n-- > 0) statsChanged = tick() || statsChanged;
      sendFrame(stepMs);
      if (statsChanged) sendStats();
    }
    timer = setTimeout(loop, Math.max(1, stepMs - (performance.now() - now)));
  }

  function schedule() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (playing) {
      last = performance.now();
      carry = 1;
      timer = setTimeout(loop, 0);
    }
  }

  function handle(msg: ToSim) {
    switch (msg.type) {
      case "play":
        playing = msg.value;
        schedule();
        break;
      case "speed":
        speed = msg.value;
        schedule();
        break;
      case "mutation":
        evolve.mutationRate = msg.value;
        break;
      case "freshTracks":
        evolve.freshTracks = msg.value;
        break;
      case "pretrained":
        trained = new TrainedRunner(msg.value);
        if (mode === "trained") sendFrame(STEP_MS);
        sendStats();
        break;
      case "mode":
        mode = msg.value;
        sendFrame(STEP_MS);
        sendStats();
        break;
      case "newTrack":
        runner().newTrack();
        sendFrame(STEP_MS);
        break;
      case "reset":
        runner().reset();
        sendFrame(STEP_MS);
        sendStats();
        break;
    }
  }

  sendFrame(STEP_MS);
  sendStats();

  return {
    handle,
    dispose() {
      disposed = true;
      if (timer !== null) clearTimeout(timer);
    },
  };
}
