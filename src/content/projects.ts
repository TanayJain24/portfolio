// Add a project = add an object to this array. Everything else is generated:
// the home page cards, /projects grid, the case-study page, its share image,
// the ⌘K menu and the sitemap.
//
// Media: put files in public/projects/<slug>/ and reference them as
// "/projects/<slug>/cover.jpg". A short muted .mp4 screen recording as `video`
// plays on hover and on the case-study page — that alone sells a project.

export type Project = {
  slug: string;
  title: string;
  summary: string; // one line, shown on cards
  year: string;
  role: string;
  tags: string[]; // used for the filter on /projects
  stack: string[];
  featured?: boolean; // shows up in the stacked cards on the home page
  // Each project gets its own tint — this is what makes the cards feel
  // designed instead of templated. Pick a muted color that matches the project.
  tint: string;
  links: { live?: string; github?: string; video?: string };
  cover?: string;
  video?: string;
  stats?: { label: string; value: string }[];
  // Case study. Keep each section to a short paragraph or two.
  problem: string;
  build: string;
  hardPart: string;
  outcome: string;
  gallery?: { src: string; alt: string }[];
};

export const projects: Project[] = [
  {
    slug: "example-realtime-app",
    title: "Relay",
    summary: "Realtime collaborative notes that sync in under 50ms.",
    year: "2026",
    role: "Solo — design & engineering",
    tags: ["Web", "Systems"],
    stack: ["Next.js", "TypeScript", "WebSockets", "Postgres"],
    featured: true,
    tint: "#2F4A3A",
    links: { github: "https://github.com/your-username/relay" },
    stats: [
      { label: "Sync latency", value: "<50ms" },
      { label: "Users", value: "1.2k" },
    ],
    problem:
      "EXAMPLE PROJECT — replace me. What was broken or missing? Who had the problem? One or two sentences, no buzzwords.",
    build:
      "What you actually built and the key decisions you made. Mention the architecture in plain language.",
    hardPart:
      "The single hardest technical problem and how you solved it. This is the paragraph interviewers read.",
    outcome:
      "Numbers if you have them: users, speed, grade, prize, stars. Otherwise, what you learned that changed how you work.",
  },
  {
    slug: "example-ml-project",
    title: "Lens",
    summary: "On-device model that tags photos without leaving your phone.",
    year: "2025",
    role: "Team of 3 — ML lead",
    tags: ["ML", "Mobile"],
    stack: ["PyTorch", "Core ML", "Swift"],
    featured: true,
    tint: "#3B3552",
    links: {},
    stats: [
      { label: "Model size", value: "8MB" },
      { label: "Accuracy", value: "94%" },
    ],
    problem: "EXAMPLE PROJECT — replace me.",
    build: "What you built.",
    hardPart: "The hardest part.",
    outcome: "The result.",
  },
  {
    slug: "example-hackathon",
    title: "Boilermap",
    summary: "Campus navigation that knows which doors are actually open.",
    year: "2025",
    role: "Hackathon — 36 hours",
    tags: ["Web", "Hackathon"],
    stack: ["React", "Mapbox", "Firebase"],
    featured: true,
    tint: "#5A4326",
    links: {},
    problem: "EXAMPLE PROJECT — replace me.",
    build: "What you built.",
    hardPart: "The hardest part.",
    outcome: "The result.",
  },
  {
    slug: "example-systems",
    title: "tinykv",
    summary: "A log-structured key-value store written from scratch in Rust.",
    year: "2025",
    role: "Solo",
    tags: ["Systems"],
    stack: ["Rust"],
    tint: "#26323F",
    links: {},
    problem: "EXAMPLE PROJECT — replace me.",
    build: "What you built.",
    hardPart: "The hardest part.",
    outcome: "The result.",
  },
];

export const featuredProjects = projects.filter((p) => p.featured);

export const allTags = Array.from(new Set(projects.flatMap((p) => p.tags))).sort();

export function getProject(slug: string) {
  return projects.find((p) => p.slug === slug);
}
