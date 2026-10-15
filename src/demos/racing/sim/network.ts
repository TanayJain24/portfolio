// Port of ai/neural_network.py (NetworkLayout), ai/driver.py (outputs_to_actions) and the
// GA operators in evolution/{selection,crossover,mutation,population}.py.
//
// A genome is one flat float32 vector of every weight and bias, laid out layer by layer as
// W (fan_in x fan_out, row-major) followed by b (fan_out); a population is P such vectors.

import type { Rng } from "./rng";

export class NetworkLayout {
  readonly sizes: number[];
  readonly nParams: number;
  private readonly offsets: { w: number; b: number; fi: number; fo: number }[] = [];
  private readonly scratchA: Float64Array;
  private readonly scratchB: Float64Array;

  constructor(sizes: number[]) {
    this.sizes = sizes;
    let o = 0;
    for (let l = 0; l < sizes.length - 1; l++) {
      const fi = sizes[l];
      const fo = sizes[l + 1];
      this.offsets.push({ w: o, b: o + fi * fo, fi, fo });
      o += fi * fo + fo;
    }
    this.nParams = o;
    const widest = Math.max(...sizes);
    this.scratchA = new Float64Array(widest);
    this.scratchB = new Float64Array(widest);
  }

  /** Xavier-style initialisation: W ~ N(0, 1/sqrt(fan_in)), b = 0 */
  randomGenomes(n: number, rng: Rng): Float32Array {
    const g = new Float32Array(n * this.nParams);
    for (let p = 0; p < n; p++) {
      for (const { w, fi, fo } of this.offsets) {
        const std = 1 / Math.sqrt(fi);
        for (let k = 0; k < fi * fo; k++) g[p * this.nParams + w + k] = rng.normal(0, std);
      }
    }
    return g;
  }

  /**
   * forward + outputs_to_actions for driver `p` on input row `inRow` of `obs`;
   * writes [steering -1..1, throttle 0..1, brake 0..1] into `actions` at row `p`.
   */
  act(genomes: Float32Array, p: number, obs: Float64Array, inRow: number, actions: Float64Array): void {
    const base = p * this.nParams;
    let h = this.scratchA;
    let next = this.scratchB;
    const nIn = this.sizes[0];
    for (let i = 0; i < nIn; i++) h[i] = obs[inRow * nIn + i];
    for (const { w, b, fi, fo } of this.offsets) {
      for (let o = 0; o < fo; o++) {
        let s = genomes[base + b + o];
        for (let i = 0; i < fi; i++) s += h[i] * genomes[base + w + i * fo + o];
        next[o] = Math.tanh(s);
      }
      const tmp = h;
      h = next;
      next = tmp;
    }
    actions[p * 3] = h[0];
    actions[p * 3 + 1] = (h[1] + 1) * 0.5;
    actions[p * 3 + 2] = Math.max(h[2], 0);
  }
}

export type GAParams = {
  population: number;
  elite: number;
  survivorFrac: number;
  tournament: number;
  mutationRate: number;
  mutationStrength: number;
  crossoverRate: number;
};

/**
 * population.next_generation_with_lineage: elitism + tournament selection among the
 * survivors + uniform crossover + gaussian mutation.
 */
export function nextGeneration(
  genomes: Float32Array,
  fitness: Float64Array,
  nParams: number,
  cfg: GAParams,
  rng: Rng,
): Float32Array {
  const count = fitness.length;
  const size = cfg.population;
  // selection.rank: indices sorted best-first (stable)
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => fitness[b] - fitness[a] || a - b);
  const nElite = Math.min(cfg.elite, size, count);
  const nSurvivors = Math.max(nElite, 2, Math.round(cfg.survivorFrac * count));
  const survivors = order.slice(0, nSurvivors);

  // selection.tournament: fittest of `size` random (with replacement) survivors
  const tournament = () => {
    let best = survivors[rng.int(survivors.length)];
    for (let k = 1; k < cfg.tournament; k++) {
      const c = survivors[rng.int(survivors.length)];
      if (fitness[c] > fitness[best]) best = c;
    }
    return best;
  };

  const out = new Float32Array(size * nParams);
  for (let e = 0; e < nElite; e++) {
    out.set(genomes.subarray(order[e] * nParams, (order[e] + 1) * nParams), e * nParams);
  }
  const nChildren = size - nElite;
  const parentsA = Array.from({ length: nChildren }, tournament);
  const parentsB = Array.from({ length: nChildren }, tournament);
  for (let k = 0; k < nChildren; k++) {
    const dst = (nElite + k) * nParams;
    const a = parentsA[k] * nParams;
    const cross = rng.random() < cfg.crossoverRate;
    const b = parentsB[k] * nParams;
    for (let i = 0; i < nParams; i++) {
      // crossover.uniform_crossover: each weight from parent A or B with equal probability
      let v = cross && rng.random() >= 0.5 ? genomes[b + i] : genomes[a + i];
      // mutation.gaussian_mutation: perturb by N(0, strength) with probability `rate`
      if (rng.random() < cfg.mutationRate) v += rng.normal(0, cfg.mutationStrength);
      out[dst + i] = v; // stored as float32, like algorithms.f32
    }
  }
  return out;
}
