// The "architecture" map on the home page: my background drawn as a small
// feed-forward network. Inputs → where I've worked → what I built → what it
// adds up to. Edges only connect adjacent layers. Experience and project nodes
// pull their copy from site.ts / projects.ts, so there's one source of truth.

export type Layer = "input" | "experience" | "project" | "capability" | "output";

export type NetNode = {
  id: string;
  label: string;
  layer: Layer;
  /** Bigger = more weight in the picture (radius multiplier, ~0.8–1.3). */
  weight?: number;
  /** Outgoing edges, to nodes in the next layer. */
  to: string[];
  /** Links to content elsewhere on the site. */
  project?: string; // project slug
  org?: string; // experience org name
  /** Copy for nodes that don't map to a project or job. */
  kicker?: string;
  body?: string;
  points?: string[];
};

export const LAYERS: { id: Layer; label: string }[] = [
  { id: "input", label: "Input" },
  { id: "experience", label: "Hidden · Experience" },
  { id: "project", label: "Hidden · Projects" },
  { id: "capability", label: "Features" },
  { id: "output", label: "Output" },
];

export const network: NetNode[] = [
  // Input
  {
    id: "purdue",
    label: "Purdue AI + CS",
    layer: "input",
    to: ["apple", "rov-club", "boundary", "pantheon"],
    kicker: "Input · Academic",
    body: "B.S. in Artificial Intelligence & Computer Science at Purdue, with a minor in Business Economics. Graduating May 2028.",
    points: ["Data structures, linear algebra, discrete math", "Quantum computing", "VIP research — autonomous motorsports"],
  },
  {
    id: "industry",
    label: "Industry",
    layer: "input",
    to: ["apple", "boundary", "studio", "pantheon"],
    kicker: "Input · Industry",
    body: "Internships and startups where the code had real users: an internal Apple platform with 200K+ people on it, seismic data at terabyte scale, a company I help run.",
  },
  {
    id: "grit",
    label: "Bias / Grit",
    layer: "input",
    weight: 0.85,
    to: ["rov-club", "pantheon", "studio"],
    kicker: "Input · Bias term",
    body: "The constant that shifts every activation. Long training blocks, longer debugging sessions, and a habit of not leaving a number alone until it moves.",
  },

  // Experience
  { id: "apple", label: "Apple", layer: "experience", weight: 1.25, org: "Apple", to: ["tanayos", "paper-trader"] },
  { id: "pantheon", label: "Pantheon", layer: "experience", weight: 1.1, org: "Pantheon", project: "pantheon", to: ["tanayos", "solar-score"] },
  { id: "rov-club", label: "IEEE ROV", layer: "experience", weight: 1.1, org: "Purdue IEEE ROV", to: ["rov-3d-vision", "autonomous-motorsports", "racing-generations"] },
  { id: "studio", label: "R&D Venture Studio", layer: "experience", org: "R&D Venture Studio", to: ["paper-trader", "solar-score", "tanayos"] },
  { id: "boundary", label: "Boundary RSS", layer: "experience", org: "Boundary RSS", to: ["engine-data-gan", "racing-generations", "rov-3d-vision"] },

  // Projects
  { id: "racing-generations", label: "Racing Generations", layer: "project", weight: 1.2, project: "racing-generations", to: ["sim", "ml"] },
  { id: "tanayos", label: "TanayOS", layer: "project", weight: 1.15, project: "tanayos", to: ["systems", "ml"] },
  { id: "rov-3d-vision", label: "ROV Vision", layer: "project", weight: 1.15, project: "rov-3d-vision", to: ["ml", "sim"] },
  { id: "paper-trader", label: "Paper Trader", layer: "project", weight: 0.85, project: "paper-trader", to: ["systems"] },
  { id: "autonomous-motorsports", label: "Autonomous Motorsports", layer: "project", weight: 0.85, project: "autonomous-motorsports", to: ["sim", "ml"] },
  { id: "engine-data-gan", label: "Engine Data GAN", layer: "project", weight: 0.85, project: "engine-data-gan", to: ["ml", "sim"] },
  { id: "solar-score", label: "Solar Score", layer: "project", weight: 0.85, project: "solar-score", to: ["ml", "systems"] },

  // Capabilities
  {
    id: "ml",
    label: "Vision & ML",
    layer: "capability",
    weight: 1.15,
    to: ["out"],
    kicker: "Feature · Vision & ML",
    body: "Models that have to work outside the notebook: underwater detection and depth, evolved driving policies, GANs for sensor data, CNNs on seismic volumes.",
    points: ["PyTorch, TensorFlow, OpenCV, Open3D", "Neuroevolution, CNNs, GANs, RAG", "Evaluation on data the model hasn't seen"],
  },
  {
    id: "systems",
    label: "Systems & Backend",
    layer: "capability",
    to: ["out"],
    kicker: "Feature · Systems",
    body: "The plumbing that makes the models useful: APIs, orchestration, auth, integrations and the tests that keep them honest.",
    points: ["TypeScript, Python, Java", "Next.js, FastAPI, Spring Boot, Supabase", "Docker, AWS, multi-agent pipelines"],
  },
  {
    id: "sim",
    label: "Simulation & 3D",
    layer: "capability",
    to: ["out"],
    kicker: "Feature · Simulation",
    body: "Physics, sensors and geometry — racing simulators, photogrammetry, stereo depth and point clouds you can measure.",
    points: ["Vehicle dynamics + raycast sensors", "Stereo depth, photogrammetry, point clouds", "Three.js, Unity, TORCS"],
  },

  // Output
  {
    id: "out",
    label: "argmax(Tanay)",
    layer: "output",
    weight: 1.35,
    to: [],
    kicker: "Output",
    body: "Everything to the left, collapsed to one prediction: an engineer who builds software that learns, sees and ships — and brings a demo.",
  },
];

export const edgeCount = network.reduce((n, node) => n + node.to.length, 0);
