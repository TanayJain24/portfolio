import type { DemoId } from "@/demos/demo-embed";

// Add a project = add an object to this array. Everything else is generated:
// home page cards, the /projects index, the case-study page, its share image,
// the ⌘K menu and the sitemap.
//
// Media lives in public/projects/<slug>/. A muted .mp4 as `video` plays on
// hover and on the case-study page.

export type Project = {
  slug: string;
  title: string;
  summary: string;
  year: string;
  kind: string; // "Personal", "Club", "Company", "Research"…
  role: string;
  tags: string[];
  stack: string[];
  featured?: boolean;
  tint: string; // each project gets its own color
  // Optional accent for the project page (selection, links, labels). Any
  // color works: the page adjusts its lightness for AA contrast in both
  // themes. Without it the accent is derived from `tint`.
  theme?: { accent?: string };
  links: { live?: string; github?: string; video?: string };
  privateSource?: boolean; // repo is private — show "source on request"
  cover?: string;
  video?: string;
  demo?: DemoId; // live, runnable demo embedded on the page
  demoNote?: string;
  stats?: { label: string; value: string }[];
  sections: { heading: string; body: string[] }[];
  gallery?: { src: string; alt: string; caption?: string; ratio?: string; contain?: boolean; wide?: boolean }[];
};

export const projects: Project[] = [
  {
    slug: "racing-generations",
    title: "Racing Generations",
    summary: "Neural-network drivers that teach themselves to race, from crashing in generation 1 to a standing-start lap within 0.2 s of TORCS's fastest expert bot.",
    year: "2026",
    kind: "Personal",
    role: "Solo: research & engineering",
    tags: ["AI", "Simulation"],
    stack: ["Python", "NumPy", "TORCS", "Docker", "TypeScript"],
    featured: true,
    tint: "#24362b",
    theme: { accent: "#2e9e5b" },
    links: { github: "https://github.com/TanayJain24/RacingGenerations" },
    cover: "/projects/racing/evo-00-g-track-1.jpg",
    demo: "racing",
    demoNote: "Opens on a race recorded in TORCS and replayed in 3D: the best driver of five generations, from 1 to 912, racing as ghosts on g-track-1. Drag to orbit, or pick a car to follow. Switch to 2D for the real algorithm, ported from Python to TypeScript and evolving live in a Web Worker in your browser. Generation 1 crashes into everything; by generation 4 someone usually finishes a lap.",
    stats: [
      { label: "Held-out tracks finished", value: "90%" },
      { label: "TORCS lap, gen 912", value: "44.77s" },
      { label: "Cars per generation", value: "100" },
    ],
    sections: [
      {
        heading: "The question",
        body: [
          "Can you get a car to drive well without ever telling it how? No reward shaping from a human driver, no labeled data, just a population of tiny neural networks, a fitness score, and evolution.",
          "And the harder question: does the driver actually learn to drive, or does it just memorize one track?",
        ],
      },
      {
        heading: "What I built",
        body: [
          "A 2D top-down simulator where 100 cars, each driven by a 15→16→16→3 network (579 weights), race at once. Each car sees the world through rangefinder sensors and outputs steering, throttle and brake. After every generation the best drivers breed the next one.",
          "The physics is a kinematic bicycle model vectorized across the whole population in a single NumPy call, and the networks run as one batched einsum per layer, so a generation of 100 cars costs about as much as one. I tested the physics against highway-env to 1e-9.",
          "I implemented four algorithms side by side: a classic genetic algorithm, MAP-Elites, NEAT, and a 'layer evolution' mode where networks can add and remove layers. Layer evolution ended up deleting every hidden layer: the best driver is a direct sensors→controls network with just 48 parameters, and it finishes 21 of 24 tracks it has never seen. That's the driver you can switch to in the demo.",
        ],
      },
      {
        heading: "Generalization",
        body: [
          "The interesting experiment: train on one fixed track and the best driver finishes 0% of tracks it has never seen. Train on a freshly generated random track every generation and it finishes 90% of held-out tracks. A POET-style curriculum landed at 80%.",
        ],
      },
      {
        heading: "Going 3D",
        body: [
          "The successor, RacingGenerations-3D, plugs the same evolution core into TORCS, a full 3D racing simulator, running in six Docker containers on Apple Silicon and talking to Python over UDP at about 110× real time. A generation of 100 full laps takes ~30 seconds.",
          "Drivers get 19 rangefinders plus rpm and gear, control the gearbox themselves, and are scored on sector times. By generation 157 the evolved AI ran a 46.91s standing-start lap on g-track-1, beating TORCS's built-in berniw2 bot (50.41s) and within a tenth of berniw (46.82s). A later run kept going to generation 912, which laps g-track-1 in 44.77 s from a standing start: faster than three of TORCS's four expert bots and 0.19 s off the fastest, olethros (44.58 s). There's also a mode where you race a ghost of the best AI yourself.",
        ],
      },
      {
        heading: "Replaying TORCS in the browser",
        body: [
          "TORCS can't run in a web page, so the 3D demo is a recording. TORCS is deterministic in lock-step mode, so re-racing a saved driver reproduces its original race exactly. I took the best driver of generations 1, 10, 50, 157 and 912 from a later 989-generation run, raced them together as ghost cars in the same Docker image, and logged every car every 20 ms of race time. The log includes each car's network: its 19 rangefinder readings and other inputs, both hidden layers and its outputs, so the rays and the Brain panel show what the followed car actually saw and decided, tick by tick.",
          "The SCR interface never reports x, y or z, only how far along the track a car is, how far across it, and its angle to the track axis. The replay puts those back on g-track-1 as rebuilt from TORCS's own track file, elevation and banking included, the same way RacingGenerations-3D's dashboard draws its 3D map. Lap times in the replay are TORCS's own. They come from a different run than the generation-157 lap above, so the numbers differ.",
        ],
      },
    ],
    gallery: [
      { src: "/projects/racing/evo-00-g-track-1.jpg", alt: "TORCS race on g-track-1", caption: "RacingGenerations-3D: TORCS on g-track-1, running headless in Docker on Apple Silicon and driven from Python over UDP.", ratio: "16 / 9", wide: true },
      { src: "/projects/racing/evo-01-forza.jpg", alt: "TORCS race on the Forza track", caption: "Forza.", ratio: "16 / 9" },
      { src: "/projects/racing/evo-02-a-speedway.jpg", alt: "TORCS race on A-Speedway", caption: "A-Speedway.", ratio: "16 / 9" },
      { src: "/projects/racing/curriculum-heldout.png", alt: "Bar chart of held-out track progress, fixed vs random training", caption: "The generalization experiment: same GA, 150 generations. Trained on one fixed track (blue), the best driver finishes none of the held-out tracks. Trained on random tracks (orange), it finishes 9 of 10.", ratio: "1170 / 546", contain: true, wide: true },
    ],
  },
  {
    slug: "tanayos",
    title: "TanayOS",
    summary: "My personal AI command center: one chat box, multi-agent underneath. A local model routes each message to Claude Code, Gemini or my own data.",
    year: "2026",
    kind: "Personal",
    role: "Solo: design & engineering",
    tags: ["AI", "Web"],
    stack: ["Next.js", "FastAPI", "Ollama", "Claude Code", "Gemini", "SQLite", "WebSockets"],
    featured: true,
    tint: "#2b2838",
    theme: { accent: "#7b6cf6" },
    links: { github: "https://github.com/TanayJain24/TanayOS" },
    cover: "/demos/tanayos/media/dashboard.jpg",
    demo: "tanayos",
    demoNote: "The real UI on sample data, with a scripted stand-in for the models. Pick a prompt from the Try row above the message box: \"fix the lap timer in racing ai\" starts a Claude Code agent you can watch in its terminal, a general question goes to Gemini, \"what's running?\" is answered from live state, and \"what's due this week?\" comes from the deadlines integration. Every reply shows its route: rules, then the local model if the rules weren't sure, then who answered and why.",
    stats: [
      { label: "Tests", value: "373" },
      { label: "Integrations", value: "9" },
      { label: "Lines of code", value: "53k" },
    ],
    sections: [
      {
        heading: "The problem",
        body: [
          "I was juggling five active projects, three AI tools, a calendar, a to-do app and a pile of deadlines. Every context switch meant opening a different window and re-explaining what I was doing.",
        ],
      },
      {
        heading: "What I built",
        body: [
          "TanayOS is a local web app with one chat box and several agents behind it: a small local model, Claude Code and Gemini. The router only classifies. It never edits code or runs anything itself.",
          "Routing happens in three steps. First, deterministic rules (regexes, under a millisecond) catch slash commands, usage and \"what's running\" questions, risky words like delete or production, and clear coding requests that name a project. If they're at least 80% confident, that's the answer. Otherwise a local model, qwen3:4b on Ollama, classifies the message into one of nine intents and picks the project, returning only {intent, project} as JSON so it stays fast on a laptop. It sees the last few messages and which project chat you're in, so follow-ups like \"make it bigger too\" land in the right place. If Ollama is down, a keyword fallback takes over.",
          "Then the message goes to whoever should answer it. Integrations get first claim: \"what's on my calendar tomorrow?\" is answered from Google Calendar, \"what's due this week?\" from Brightspace and Gradescope. Coding requests start a real Claude Code session in a pseudo-terminal, streamed live into an in-browser xterm, one session per project folder with a queue, checks afterwards and nothing pushed until I click Push. Only clear rule matches start on their own; when the local model guessed, it asks first, and anything that looks risky needs an explicit /start. General questions go to Gemini, with the local model as backup if Gemini is down or out of quota. Questions about a project stay on the local model with that project's notes as context. Status and usage questions skip the models entirely and are answered from the database, so nothing gets made up.",
        ],
      },
      {
        heading: "The details",
        body: [
          "A FastAPI + SQLite backend with a WebSocket event bus drives the UI. Nine integrations: calendar, mail, to-dos, deadlines, deploys, a morning briefing, memory and a self-diagnostic 'doctor'. A usage monitor tracks tokens over rolling 5-hour and 7-day windows and warns at 80% and 90%.",
          "It runs always-on as macOS LaunchAgents, installs as a PWA on my phone, and has a Chrome side-panel extension for checking fixes in place. 373 pytest tests keep it honest.",
        ],
      },
    ],
    gallery: [
      { src: "/demos/tanayos/media/chat-routing.jpg", alt: "TanayOS chat routing a coding request to an agent", caption: "A coding request gets routed to the right project and kicks off a Claude Code agent.", ratio: "16 / 10", wide: true },
      { src: "/demos/tanayos/media/agent-terminal.jpg", alt: "TanayOS agent terminal streaming output", caption: "Agents stream live into an in-browser terminal, with a to-do progress bar and a ship report at the end.", ratio: "16 / 10", wide: true },
    ],
  },
  {
    slug: "rov",
    title: "ROV",
    summary: "Purdue IEEE ROV's underwater robot. I'm Vice President and work on its vision stack: detection, stereo depth, photospheres and 3D scans you can measure.",
    year: "2024 - Now",
    kind: "Club · Purdue IEEE ROV",
    role: "Vice President + Software Engineer",
    tags: ["Computer Vision"],
    stack: ["Python", "OpenCV", "TensorFlow", "Open3D", "MiDaS", "COLMAP", "React Three Fiber"],
    featured: true,
    tint: "#1f2b35",
    theme: { accent: "#2a86c9" },
    links: { github: "https://github.com/purduerov/X18-CV" },
    cover: "/projects/rov/pvc-depth-map.jpg",
    demo: "rov",
    demoNote: "Two photogrammetry scans in the viewer I built for the team: the PVC ROV frame, and our PVC rig on a lecture hall floor. Switch scans in the panel, measure between any two points, calibrate off one length you know so everything reads in real cm, or slice it open along any axis.",
    stats: [
      { label: "Detection accuracy", value: "92.6%" },
      { label: "Depth error", value: "−18%" },
    ],
    sections: [
      {
        heading: "The team",
        body: [
          "Purdue IEEE ROV builds an underwater robot for the MATE ROV competition. I'm the club's Vice President and a software engineer on the team, and I work on the vision stack for the robot.",
        ],
      },
      {
        heading: "The problem",
        body: [
          "At the MATE ROV competition, a lot of tasks come down to measuring things you can only see through a camera: underwater, through murky water and a fisheye lens. Eyeballing it from a video feed loses points.",
        ],
      },
      {
        heading: "Seeing underwater",
        body: [
          "The vision stack is a team effort. Our real-time underwater object detection pipeline, built on OpenCV and TensorFlow, reaches 92.6% accuracy, including a YOLO model that classifies three species of crab for a competition task.",
          "On the depth side, I engineered a stereo vision approach that cut depth-estimation error by 18%, and built a 360° photosphere stitching method for immersive underwater views.",
        ],
      },
      {
        heading: "From photos to geometry",
        body: [
          "A pipeline that turns what the ROV sees into geometry. Photos go through photogrammetry (Reality Capture and COLMAP) to produce a textured mesh; single frames go through MiDaS monocular depth estimation and get back-projected into point clouds with Open3D.",
        ],
      },
      {
        heading: "The 3D viewer",
        body: [
          "I wrote the viewer above: a React Three Fiber app with scale calibration, a measure tool and clipping planes so the pilot can pull real-world dimensions straight off a scan. It opens on the scan of our PVC ROV frame and can switch to the Reality Capture scan of our PVC rig in a lecture hall, the model the viewer was first built around.",
        ],
      },
    ],
    gallery: [
      { src: "/projects/rov/pvc-input-photo.jpg", alt: "Photo of the PVC ROV frame", caption: "Input: one photo of the PVC frame.", ratio: "3 / 4" },
      { src: "/projects/rov/pvc-depth-map.jpg", alt: "MiDaS depth map of the PVC frame", caption: "Output: MiDaS depth estimate, brighter is closer. Back-projected, this becomes a point cloud.", ratio: "3 / 4" },
      { src: "/projects/rov/pointcloud-tanay.png", alt: "Depth render of Tanay", caption: "Same pipeline on people: a quick sanity check that the depth ordering holds up.", ratio: "3 / 4", contain: true },
      { src: "/projects/rov/crab-competition.jpg", alt: "Crab detection competition image", caption: "The team's crab-species detection task from competition.", ratio: "1 / 1", contain: true },
    ],
  },
  {
    slug: "pantheon",
    title: "Pantheon",
    summary: "Former CTO of an edtech startup running competitive extracurriculars at 50+ high schools.",
    year: "2024 - 2026",
    kind: "Company",
    role: "Chief Technology Officer",
    tags: ["Company", "Web"],
    stack: ["Next.js", "TypeScript", "Supabase", "Redis (Upstash)", "Vercel"],
    featured: true,
    tint: "#3a2f22",
    links: { live: "https://pantheonprep.com" },
    cover: "/projects/pantheon/students.jpg",
    demo: "pantheon",
    demoNote: "A recorded walkthrough of the Pantheon portal. See the public site for yourself at pantheonprep.com.",
    sections: [
      {
        heading: "What Pantheon does",
        body: [
          "Pantheon is an edtech startup building an AI platform that helps schools run structured programs in debate, DECA, FBLA, Model UN and more. Coaches who have competed at the top level teach them, and students, coaches and school staff all work in the same platform.",
        ],
      },
      {
        heading: "My role",
        body: [
          "As CTO (2024 to November 2026) I led a 5-person team building the edtech platform that schools, coaches and students use: Next.js and TypeScript on Vercel with a Supabase backend. It serves 12,000+ users across 50+ high schools.",
          "I cut load times by combining each page's data into one request and splitting bundles; in load tests at 500 concurrent users, server responses stayed under 30 ms. Every endpoint has Redis-backed rate limiting (Upstash), with role-based access and FERPA/COPPA privacy safeguards on top.",
          "The platform itself is private to partner schools; visit pantheonprep.com to learn more.",
        ],
      },
    ],
  },
  {
    slug: "quantlab",
    title: "QuantLab",
    summary: "An algorithmic trading and backtesting platform for designing, testing and scoring stock-trading strategies on 16 years of market history.",
    year: "2026",
    kind: "Personal",
    role: "Solo",
    tags: ["AI", "Simulation"],
    stack: ["Python", "pandas", "NumPy", "SciPy"],
    tint: "#2c3326",
    theme: { accent: "#6a9a2e" },
    links: { github: "https://github.com/TanayJain24/QuantLab" },
    sections: [
      {
        heading: "What it is",
        body: [
          "A quantitative trading platform for designing, testing and evaluating algorithmic stock-trading strategies on historical market data.",
          "The backtesting framework spans 16 years of market history and measures every strategy against a passive S&P 500 buy-and-hold benchmark.",
          "Each strategy is scored on returns, volatility, maximum drawdown and risk-adjusted metrics, so profitability is always weighed against risk.",
        ],
      },
      {
        heading: "Keeping it honest",
        body: [
          "Most backtests lie, usually by accident: they peek at future data or get tuned until they look good. QuantLab is built so it's hard to fool yourself.",
          "Strategy families evolve on 2020–2023 data only; 2024 onward is held out for testing. Finalists have to pass statistical gates (probability of backtest overfitting and a deflated Sharpe ratio) before they're compared against simply holding VOO.",
          "An audit script checks every model for lookahead bias and pricing errors, option pricing is calibrated against real quotes, and runs are pinned to be exactly reproducible. Each (starting cash, start date) pair is its own fresh simulation, since a small account can't take some trades at all.",
        ],
      },
    ],
  },
  {
    slug: "autonomous-motorsports",
    title: "Autonomous Motorsports",
    summary: "Synthetic data and semantic segmentation for Purdue's autonomous race car.",
    year: "2025",
    kind: "Research · Purdue VIP",
    role: "Undergraduate Researcher",
    tags: ["Computer Vision", "Research"],
    stack: ["PyTorch", "TwinLiteNetPlus", "OpenCV"],
    tint: "#33262a",
    theme: { accent: "#d4364f" },
    links: {},
    cover: "/projects/autonomous/kart-start-line.jpg",
    sections: [
      {
        heading: "What I did",
        body: [
          "Fine-tuned a TwinLiteNetPlus model for semantic segmentation on synthetic autonomous racing data, and built the automated pipeline that generated it: 5k+ labeled cone masks composited onto real track images.",
        ],
      },
    ],
  },
  {
    slug: "engine-data-gan",
    title: "Engine Data Synthesizer",
    summary: "A physics-based GAN that generates realistic aircraft-engine data for remaining-useful-life models.",
    year: "2025",
    kind: "Research · Rolls-Royce",
    role: "Undergraduate Researcher",
    tags: ["AI", "Research"],
    stack: ["PyTorch", "Python"],
    tint: "#26303a",
    theme: { accent: "#1f9e93" },
    links: {},
    stats: [{ label: "KS similarity", value: "91%" }],
    sections: [
      {
        heading: "What I did",
        body: [
          "Built a data synthesizer for aircraft engines from public NASA records, so remaining-useful-life models have more to train on. The GAN pipeline is modular and physics-based, adapts across multiple engine types, and reaches 91% Kolmogorov–Smirnov similarity to real data.",
        ],
      },
    ],
  },
  {
    slug: "solar-score",
    title: "Solar Score",
    summary: "Predicts how well solar panels would work on a given house.",
    year: "2024",
    kind: "Project",
    role: "Back-end engineer",
    tags: ["Web"],
    stack: ["FastAPI", "Spring Boot", "AWS"],
    tint: "#3a3322",
    theme: { accent: "#e0a21a" },
    links: {},
    sections: [
      {
        heading: "What I did",
        body: [
          "Built FastAPI microservices that pull property data from OpenWeather, Google Maps and Zillow, a Java Spring Boot REST API with the scoring algorithm, and deployed it on AWS EC2 and S3.",
        ],
      },
    ],
  },
];

export const featuredProjects = projects.filter((p) => p.featured);

export const allTags = Array.from(new Set(projects.flatMap((p) => p.tags))).sort();

// Pantheon's "demo" is a recorded video, not something running live.
export function demoLabel(p: Project) {
  return p.demo === "pantheon" ? "Demo video" : "Live demo";
}

export function getProject(slug: string) {
  return projects.find((p) => p.slug === slug);
}
