// Port of RacingGenerations/simulation/{vehicle,sensors,environment}.py and the fitness
// function from evolution/population.py. A whole population races one track in lock-step;
// cars are ghosts (no car-to-car collisions).

import { CAR_LENGTH, FITNESS, N_INPUTS, PHYSICS, RACE, RAY_ANGLES, SENSORS } from "./config";
import type { Track } from "./track";

export const RACING = 0;
export const CRASHED = 1;
export const STUCK = 2;
export const WRONG_WAY = 3;
export const FINISHED = 4;
export const TIMEOUT = 5;

const N_RAYS = RAY_ANGLES.length;

/** np.angle(np.exp(1j * a)): wrap to (-pi, pi] */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

export class RaceSimulation {
  readonly n: number;
  readonly track: Track;
  // vehicle state
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly heading: Float64Array;
  readonly speed: Float64Array;
  // race state
  readonly idx: Int32Array;
  readonly lastS: Float64Array;
  readonly progress: Float64Array;
  readonly bestProgress: Float64Array;
  readonly lateral: Float64Array;
  readonly status: Uint8Array;
  readonly endTime: Float64Array;
  readonly laps: Int32Array;
  readonly bestLap: Float64Array; // NaN until a lap is completed
  private readonly lastLapTime: Float64Array;
  private checkProgress: Float64Array;
  private checkTime = 0;
  // fitness accumulators
  readonly speedSum: Float64Array;
  readonly steerChangeSum: Float64Array;
  readonly brakeSum: Float64Array;
  readonly aliveSteps: Float64Array;
  private readonly lastSteer: Float64Array;
  readonly rays: Float64Array; // (n, N_RAYS) metres
  readonly obs: Float64Array; // (n, N_INPUTS)
  time = 0;
  steps = 0;

  constructor(track: Track, n: number) {
    this.track = track;
    this.n = n;
    const f = () => new Float64Array(n);
    this.x = f();
    this.y = f();
    this.heading = f();
    this.speed = f();
    this.idx = new Int32Array(n);
    this.lastS = f();
    this.progress = f();
    this.bestProgress = f();
    this.lateral = f();
    this.status = new Uint8Array(n);
    this.endTime = f().fill(NaN);
    this.laps = new Int32Array(n);
    this.bestLap = f().fill(NaN);
    this.lastLapTime = f();
    this.checkProgress = f();
    this.speedSum = f();
    this.steerChangeSum = f();
    this.brakeSum = f();
    this.aliveSteps = f();
    this.lastSteer = f();
    this.rays = new Float64Array(n * N_RAYS).fill(SENSORS.rayLength);
    this.obs = new Float64Array(n * N_INPUTS);

    const t = track;
    const i0 = t.startIndex;
    const sx = t.cx[i0];
    const sy = t.cy[i0];
    // nearest_index_global from the start pose (identical for every car)
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < t.n; i++) {
      const d = (t.cx[i] - sx) ** 2 + (t.cy[i] - sy) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    for (let c = 0; c < n; c++) {
      this.x[c] = sx;
      this.y[c] = sy;
      this.heading[c] = t.heading[i0];
      this.idx[c] = best;
      this.lastS[c] = this.frenet(c)[0];
    }
  }

  get done(): boolean {
    return this.alive === 0 || this.time >= RACE.maxTime;
  }

  get alive(): number {
    let a = 0;
    for (let c = 0; c < this.n; c++) if (this.status[c] === RACING) a++;
    return a;
  }

  /** sensors.frenet: (arc length s in [0, L), signed lateral offset; + = left) */
  private frenet(c: number): [number, number] {
    const t = this.track;
    const i = this.idx[c];
    const rx = this.x[c] - t.cx[i];
    const ry = this.y[c] - t.cy[i];
    const along = rx * t.tx[i] + ry * t.ty[i];
    const lat = rx * t.nx[i] + ry * t.ny[i];
    return [mod(i * t.spacing + along, t.length), lat];
  }

  /** sensors.nearest_index: nearest centre-line sample in a window around the previous one */
  private nearestIndex(c: number, back = 8, ahead = 16): number {
    const t = this.track;
    const prev = this.idx[c];
    let best = prev;
    let bestD = Infinity;
    for (let k = -back; k <= ahead; k++) {
      const i = mod(prev + k, t.n);
      const d = (t.cx[i] - this.x[c]) ** 2 + (t.cy[i] - this.y[c]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** sensors.cast_rays for one car: distance to the track edge along each ray */
  private castRays(c: number): void {
    const t = this.track;
    const maxLen = SENSORS.rayLength;
    const nAhead = Math.floor(maxLen / t.spacing) + 6;
    const nSeg = this.gatherSegments(c, nAhead);
    const { segX, segY, segOx, segOy } = this;
    const base = c * N_RAYS;
    for (let k = 0; k < N_RAYS; k++) {
      const a = this.heading[c] + RAY_ANGLES[k];
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let tMin: number = maxLen;
      for (let s = 0; s < nSeg; s++) {
        const sx = segX[s];
        const sy = segY[s];
        const denom = dx * sy - dy * sx;
        if (Math.abs(denom) <= 1e-9) continue;
        const ox = segOx[s];
        const oy = segOy[s];
        const tt = (ox * sy - oy * sx) / denom;
        if (tt < 0 || tt >= tMin) continue;
        const u = (ox * dy - oy * dx) / denom;
        if (u >= 0 && u <= 1) tMin = tt;
      }
      this.rays[base + k] = tMin;
    }
  }

  private segX = new Float64Array(0);
  private segY = new Float64Array(0);
  private segOx = new Float64Array(0);
  private segOy = new Float64Array(0);

  /** Edge segments in the window [idx - 12, idx + n_ahead), relative to the car. */
  private gatherSegments(c: number, nAhead: number): number {
    const t = this.track;
    const per = nAhead + 12 - 1;
    if (this.segX.length !== 2 * per) {
      this.segX = new Float64Array(2 * per);
      this.segY = new Float64Array(2 * per);
      this.segOx = new Float64Array(2 * per);
      this.segOy = new Float64Array(2 * per);
    }
    const px = this.x[c];
    const py = this.y[c];
    let s = 0;
    for (let side = 0; side < 2; side++) {
      const ex = side === 0 ? t.lx : t.rx;
      const ey = side === 0 ? t.ly : t.ry;
      let i = mod(this.idx[c] - 12, t.n);
      for (let w = 0; w < per; w++) {
        const j = i + 1 === t.n ? 0 : i + 1;
        this.segX[s] = ex[j] - ex[i];
        this.segY[s] = ey[j] - ey[i];
        this.segOx[s] = ex[i] - px;
        this.segOy[s] = ey[i] - py;
        s++;
        i = j;
      }
    }
    return s;
  }

  /** environment.observe: network inputs for every racing car, roughly in [-1, 1] */
  observe(): Float64Array {
    const t = this.track;
    const obs = this.obs;
    obs.fill(0);
    const nr = N_RAYS;
    for (let c = 0; c < this.n; c++) {
      if (this.status[c] !== RACING) continue;
      this.castRays(c);
      const o = c * N_INPUTS;
      for (let k = 0; k < nr; k++) obs[o + k] = this.rays[c * nr + k] / SENSORS.rayLength;
      const i = this.idx[c];
      obs[o + nr] = this.speed[c] / PHYSICS.maxSpeed;
      obs[o + nr + 1] = Math.sin(wrap(this.heading[c] - t.heading[i]));
      obs[o + nr + 2] = this.lateral[c] / t.halfWidth;
      for (let k = 0; k < SENSORS.lookahead.length; k++) {
        const ahead = mod(i + Math.floor(SENSORS.lookahead[k] / t.spacing), t.n);
        obs[o + nr + 3 + k] = Math.sin(wrap(t.heading[ahead] - this.heading[c]));
      }
    }
    return obs;
  }

  /** environment.step. actions: (n, 3) = steering [-1, 1], throttle [0, 1], brake [0, 1] */
  step(actions: Float64Array): void {
    const P = PHYSICS;
    const t = this.track;
    const dt = P.dt;
    const half = CAR_LENGTH / 2;
    this.time += dt;
    this.steps += 1;
    const time = this.time;
    for (let c = 0; c < this.n; c++) {
      if (this.status[c] !== RACING) continue;
      const steer = actions[c * 3];
      const throttle = actions[c * 3 + 1];
      const brake = actions[c * 3 + 2];
      // vehicle.VehicleBatch.step (kinematic bicycle model + grip limit)
      const v = this.speed[c];
      const delta = Math.min(Math.max(steer * P.maxSteering, -P.maxSteering), P.maxSteering);
      let acc = throttle * P.maxAcceleration - brake * P.maxBraking - P.drag * v;
      if (v > P.maxSpeed) acc = Math.min(acc, P.maxSpeed - v);
      let beta = Math.atan(0.5 * Math.tan(delta));
      const limit = Math.asin(Math.min((P.maxLateralAccel * half) / Math.max(v * v, 1e-6), 1));
      beta = Math.min(Math.max(beta, -limit), limit);
      const h = this.heading[c];
      this.x[c] += v * Math.cos(h + beta) * dt;
      this.y[c] += v * Math.sin(h + beta) * dt;
      this.heading[c] = h + ((v * Math.sin(beta)) / half) * dt;
      this.speed[c] = Math.max(v + acc * dt, 0);

      // bookkeeping for fitness
      this.speedSum[c] += this.speed[c];
      this.steerChangeSum[c] += Math.abs(steer - this.lastSteer[c]);
      this.brakeSum[c] += brake;
      this.aliveSteps[c] += 1;
      this.lastSteer[c] = steer;

      // progress along the track
      this.idx[c] = this.nearestIndex(c);
      const [s, lat] = this.frenet(c);
      const ds = mod(s - this.lastS[c] + t.length / 2, t.length) - t.length / 2;
      this.progress[c] += ds;
      this.lastS[c] = s;
      this.lateral[c] = lat;
      if (this.progress[c] > this.bestProgress[c]) this.bestProgress[c] = this.progress[c];

      // laps
      const lapNow = Math.floor(this.progress[c] / t.length);
      if (lapNow > this.laps[c]) {
        const lap = time - this.lastLapTime[c];
        if (!(this.bestLap[c] <= lap)) this.bestLap[c] = lap;
        this.lastLapTime[c] = time;
        this.laps[c] = lapNow;
      }

      // terminations
      if (Math.abs(lat) > t.halfWidth + RACE.offtrackMargin) this.end(c, CRASHED);
      else if (this.progress[c] < this.bestProgress[c] - RACE.wrongWayDistance) this.end(c, WRONG_WAY);
      else if (this.laps[c] >= RACE.laps) this.end(c, FINISHED);
    }
    if (time - this.checkTime >= RACE.stuckTime) {
      for (let c = 0; c < this.n; c++) {
        if (this.status[c] === RACING && this.progress[c] - this.checkProgress[c] < RACE.stuckDistance) {
          this.end(c, STUCK);
        }
      }
      this.checkProgress = this.progress.slice();
      this.checkTime = time;
    }
    if (time >= RACE.maxTime) {
      for (let c = 0; c < this.n; c++) if (this.status[c] === RACING) this.end(c, TIMEOUT);
    }
  }

  private end(c: number, status: number): void {
    this.status[c] = status;
    this.endTime[c] = this.time;
  }

  /** population.fitness_components summed */
  fitness(): Float64Array {
    const F = FITNESS;
    const out = new Float64Array(this.n);
    const raceLen = RACE.laps * this.track.length;
    for (let c = 0; c < this.n; c++) {
      const steps = Math.max(this.aliveSteps[c], 1);
      const st = this.status[c];
      const timeLeft = st === FINISHED ? RACE.maxTime - this.endTime[c] : 0;
      out[c] =
        F.progress * Math.min(Math.max(this.progress[c], 0), raceLen) +
        F.lapBonus * Math.min(this.laps[c], RACE.laps) +
        F.timeBonus * timeLeft +
        (F.avgSpeed * this.speedSum[c]) / steps -
        F.crashPenalty * (st === CRASHED ? 1 : 0) -
        F.stuckPenalty * (st === STUCK || st === WRONG_WAY ? 1 : 0) -
        (F.steeringPenalty * this.steerChangeSum[c]) / steps -
        (F.brakePenalty * this.brakeSum[c]) / steps;
    }
    return out;
  }
}
