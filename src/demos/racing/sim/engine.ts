// The training loop (evolution/evolution.py Trainer, GA algorithm) and a "trained driver"
// runner that races a pretrained genome on one fresh, never-seen track after another.

import { EVOLUTION, HIDDEN, N_INPUTS, N_OUTPUTS, RACE, RAY_ANGLES } from "./config";
import { NetworkLayout, nextGeneration } from "./network";
import { FINISHED, RACING, RaceSimulation } from "./race";
import { Rng } from "./rng";
import { generateTrack, type Track } from "./track";

export type GenSummary = {
  generation: number;
  best: number;
  avg: number;
  completion: number; // fraction that finished the lap
  bestLap: number | null;
};

export type Pretrained = {
  sizes: number[];
  layers: { w: number[]; b: number[] }[];
  generation?: number;
  heldOut?: { tracks: number; finished: number; avgLap: number | null };
};

const N_RAYS = RAY_ANGLES.length;

function newTrackSeed(rng: Rng): number {
  return rng.int(2 ** 31);
}

abstract class Runner {
  track!: Track;
  sim!: RaceSimulation;
  raceId = 0;
  protected actions = new Float64Array(0);
  abstract readonly layout: NetworkLayout;
  protected abstract genomes(): Float32Array;

  protected startRace(n: number): void {
    this.sim = new RaceSimulation(this.track, n);
    this.actions = new Float64Array(n * 3);
    this.sim.observe(); // cast the initial rays so the first frame shows real sensor readings
    this.raceId++;
  }

  /** evolution.Race.step: observe, act, advance one physics tick */
  protected tick(): void {
    const sim = this.sim;
    const obs = sim.observe();
    const g = this.genomes();
    for (let c = 0; c < sim.n; c++) {
      if (sim.status[c] === RACING) this.layout.act(g, c, obs, c, this.actions);
    }
    sim.step(this.actions);
  }

  /** The car to highlight: furthest along among those still racing (else overall). */
  leader(): number {
    const sim = this.sim;
    let best = 0;
    let bestScore = -Infinity;
    for (let c = 0; c < sim.n; c++) {
      const score = sim.progress[c] + (sim.status[c] === RACING ? 1e6 : sim.status[c] === FINISHED ? 2e6 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  leaderRays(c: number): Float32Array {
    return Float32Array.from(this.sim.rays.subarray(c * N_RAYS, (c + 1) * N_RAYS));
  }
}

export class EvolveRunner extends Runner {
  readonly layout = new NetworkLayout([N_INPUTS, ...HIDDEN, N_OUTPUTS]);
  readonly rng = new Rng();
  population: Float32Array;
  generation = 1;
  history: GenSummary[] = [];
  bestEver = -Infinity;
  bestLapEver: number | null = null;
  mutationRate: number = EVOLUTION.mutationRate;
  freshTracks = false;

  constructor(track?: Track) {
    super();
    this.population = this.layout.randomGenomes(EVOLUTION.population, this.rng);
    this.track = track ?? generateTrack(newTrackSeed(this.rng), RACE.randomDifficulty);
    this.startRace(EVOLUTION.population);
  }

  protected genomes(): Float32Array {
    return this.population;
  }

  reset(): void {
    this.population = this.layout.randomGenomes(EVOLUTION.population, this.rng);
    this.generation = 1;
    this.history = [];
    this.bestEver = -Infinity;
    this.bestLapEver = null;
    this.startRace(EVOLUTION.population);
  }

  /** Trainer.set_track: race a new layout; the current generation restarts on it. */
  newTrack(): void {
    this.track = generateTrack(newTrackSeed(this.rng), RACE.randomDifficulty);
    this.startRace(EVOLUTION.population);
  }

  /** Advance one tick. Returns the summary when a generation ends. */
  step(): GenSummary | null {
    if (!this.sim.done) this.tick();
    if (!this.sim.done) return null;
    return this.endGeneration();
  }

  private endGeneration(): GenSummary {
    const sim = this.sim;
    const fitness = sim.fitness();
    let best = -Infinity;
    let sum = 0;
    let finished = 0;
    let bestLap: number | null = null;
    for (let c = 0; c < sim.n; c++) {
      best = Math.max(best, fitness[c]);
      sum += fitness[c];
      if (sim.status[c] === FINISHED) finished++;
      const lap = sim.bestLap[c];
      if (Number.isFinite(lap) && (bestLap === null || lap < bestLap)) bestLap = lap;
    }
    const summary: GenSummary = {
      generation: this.generation,
      best,
      avg: sum / sim.n,
      completion: finished / sim.n,
      bestLap,
    };
    this.history.push(summary);
    if (this.history.length > 400) this.history.shift();
    this.bestEver = Math.max(this.bestEver, best);
    if (bestLap !== null && (this.bestLapEver === null || bestLap < this.bestLapEver)) this.bestLapEver = bestLap;

    this.population = nextGeneration(
      this.population,
      fitness,
      this.layout.nParams,
      { ...EVOLUTION, mutationRate: this.mutationRate },
      this.rng,
    );
    this.generation++;
    if (this.freshTracks) this.track = generateTrack(newTrackSeed(this.rng), RACE.randomDifficulty);
    this.startRace(EVOLUTION.population);
    return summary;
  }
}

export type TrainedStats = { attempts: number; finished: number; lastLap: number | null; bestLap: number | null };

export class TrainedRunner extends Runner {
  readonly layout: NetworkLayout;
  private readonly genome: Float32Array;
  private readonly rng = new Rng();
  stats: TrainedStats = { attempts: 0, finished: 0, lastLap: null, bestLap: null };
  private hold = 0; // ticks to linger on a finished/crashed race before the next track

  constructor(p: Pretrained) {
    super();
    this.layout = new NetworkLayout(p.sizes);
    const flat: number[] = [];
    for (const l of p.layers) flat.push(...l.w, ...l.b);
    this.genome = Float32Array.from(flat);
    this.track = generateTrack(newTrackSeed(this.rng), RACE.randomDifficulty);
    this.startRace(1);
  }

  protected genomes(): Float32Array {
    return this.genome;
  }

  newTrack(): void {
    this.track = generateTrack(newTrackSeed(this.rng), RACE.randomDifficulty);
    this.hold = 0;
    this.startRace(1);
  }

  reset(): void {
    this.stats = { attempts: 0, finished: 0, lastLap: null, bestLap: null };
    this.hold = 0;
    this.startRace(1);
  }

  /** Advance one tick; returns true when the stats changed. */
  step(): boolean {
    if (!this.sim.done) {
      this.tick();
      if (!this.sim.done) return false;
      const s = this.stats;
      s.attempts++;
      if (this.sim.status[0] === FINISHED) {
        s.finished++;
        s.lastLap = this.sim.bestLap[0];
        s.bestLap = s.bestLap === null ? s.lastLap : Math.min(s.bestLap, s.lastLap);
      }
      this.hold = 25;
      return true;
    }
    if (--this.hold <= 0) this.newTrack();
    return false;
  }
}
