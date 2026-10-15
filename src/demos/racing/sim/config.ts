// Port of RacingGenerations/config.py (default values, GA algorithm only).

export const PHYSICS = {
  dt: 1 / 15, // highway-env racetrack simulation_frequency = 15 Hz
  maxSteering: 0.785398, // rad (pi/4)
  maxAcceleration: 5.0, // m/s^2
  maxBraking: 8.0, // m/s^2
  maxSpeed: 30.0, // m/s
  drag: 0.02, // 1/s
  maxLateralAccel: 9.0, // m/s^2 grip limit
} as const;

// highway-env Vehicle.LENGTH / WIDTH
export const CAR_LENGTH = 5.0;
export const CAR_WIDTH = 2.0;

export const SENSORS = {
  rayAnglesDeg: [-90, -50, -25, -10, 0, 10, 25, 50, 90],
  rayLength: 50.0,
  lookahead: [8.0, 20.0, 40.0],
} as const;

export const RAY_ANGLES = SENSORS.rayAnglesDeg.map((d) => (d * Math.PI) / 180);

/** rays + speed + heading error + lateral offset + curvature look-aheads = 15 */
export const N_INPUTS = SENSORS.rayAnglesDeg.length + 3 + SENSORS.lookahead.length;
export const HIDDEN = [16, 16];
export const N_OUTPUTS = 3; // steering, throttle, brake

export const FITNESS = {
  progress: 1.0, // per metre of forward progress
  lapBonus: 500.0, // per completed lap
  timeBonus: 15.0, // per second left on the clock at the finish
  avgSpeed: 3.0, // per m/s of average speed while alive
  crashPenalty: 60.0,
  stuckPenalty: 60.0,
  steeringPenalty: 30.0, // x mean |change in steering|
  brakePenalty: 10.0, // x mean brake input
} as const;

export const EVOLUTION = {
  population: 100,
  elite: 5,
  survivorFrac: 0.2,
  tournament: 3,
  mutationRate: 0.1,
  mutationStrength: 0.25,
  crossoverRate: 0.25,
} as const;

export const RACE = {
  laps: 1,
  maxTime: 60.0,
  stuckTime: 3.0,
  stuckDistance: 4.0,
  wrongWayDistance: 8.0,
  offtrackMargin: 0.0,
  randomDifficulty: 0.4,
} as const;
