// Everything personal lives here. Edit this file, not the components.

export const site = {
  name: "Tanay Jain",
  role: "AI + CS at Purdue",
  tagline: "Software engineer at the edge of AI and product. This summer I built AI video generation at Apple. I was also CTO of Pantheon, an edtech platform used at 50+ high schools, and I build 3D vision for Purdue's underwater robot.",
  location: "Fremont, CA",
  timezone: "America/Los_Angeles",
  school: "Purdue University",
  url: "https://etanayjain.com",
  email: "jain729@purdue.edu",
  resume: "/resume.pdf",
  github: "https://github.com/TanayJain24",
  status: "Looking for new startup opportunities",
  // The dotted path in the hero, oldest first. The last stop is left open.
  journey: ["Boundary RSS", "R&D Venture Studio", "Apple SWE"],
  // The GitHub contributions graph in About. Off until the graph fills in;
  // flip to true (and run `npm run contributions` for a fresh snapshot).
  showContributions: false,
  socials: [
    { label: "GitHub", href: "https://github.com/TanayJain24" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/tanay-jain27/" },
  ],
  about: [
    "I'm a junior at Purdue studying Artificial Intelligence and Computer Science, with a minor in Business Economics. This summer I was a software engineering intern at Apple, working on AI video generation for an internal platform with 200K+ users.",
    "Outside class I'm the Vice President of Purdue IEEE ROV, where I work on the vision stack for our underwater robot. Until November 2026 I was the CTO of Pantheon, which runs competitive extracurricular programs for K-12 schools.",
    "I'm from Fremont, CA. I'm happiest when a project has a number I can push (accuracy, lap time, latency) and a demo I can show someone.",
  ],
};

export type Experience = {
  period: string;
  title: string;
  org: string;
  place: string;
  points: string[];
  /** Slug of the project page that tells the full story, if there is one. */
  project?: string;
};

export const experience: Experience[] = [
  {
    period: "Summer 2026",
    title: "Software Engineer Intern",
    org: "Apple",
    place: "Sunnyvale, CA",
    points: [
      "Built and productionized scalable AI video generation, making end-to-end workflows 4× faster on an internal platform serving 200K+ users.",
      "Integrated 15+ HeyGen APIs and 20 generation controls across avatars, voices, rendering and video quality.",
      "Worked with HeyGen to define Apple's API requirements: evaluated 12 capabilities and helped shape their roadmap.",
    ],
  },
  {
    period: "2024 - Nov 2026",
    title: "Chief Technology Officer",
    org: "Pantheon",
    place: "pantheonprep.com",
    points: [
      "Led a 5-person team building an edtech platform (Next.js, Supabase, Vercel) used by 12,000+ users across 50+ high schools.",
      "Cut load times by combining each page's data into one request and splitting bundles; under 30 ms server responses at 500 users in load tests.",
      "Built Redis-backed rate limiting (Upstash) on every endpoint, plus role-based access and FERPA/COPPA privacy safeguards.",
    ],
  },
  {
    period: "2024 - Now",
    title: "Vice President + Software Engineer",
    org: "Purdue IEEE ROV",
    place: "West Lafayette, IN",
    points: [
      "Built a real-time underwater object detection pipeline reaching 92.6% accuracy with OpenCV and TensorFlow.",
      "Engineered a stereo vision algorithm that cut depth-estimation error by 18%, turning depth maps into 3D point clouds with Open3D.",
      "Created a 360° photosphere stitching method for immersive underwater visualizations.",
    ],
    project: "rov",
  },
  {
    period: "2025 - 2026",
    title: "Software Engineer",
    org: "R&D Venture Studio",
    place: "Remote",
    points: [
      "Built an end-to-end e-commerce automation platform on Supabase, containerized services and third-party APIs.",
      "Implemented order orchestration: inventory sync, supplier selection and delivery tracking, with analytics on every stage.",
    ],
  },
  {
    period: "Summer 2025",
    title: "Software Engineer Intern",
    org: "Boundary RSS",
    place: "Remote",
    points: [
      "Trained CNNs on 5TB+ of seismic data to detect hydrocarbon boundaries, raising detection accuracy by 23%.",
      "Applied 3D viscoelastic modeling and Kirchhoff migration, speeding up depth conversion by 38.8%.",
    ],
  },
];

export const education = {
  school: "Purdue University",
  degree: "B.S. Artificial Intelligence & Computer Science",
  minor: "Minor in Business Economics",
  grad: "May 2028",
  gpa: "3.73",
  coursework: ["Data Structures & Algorithms", "Linear Algebra", "Discrete Math", "Quantum Computing", "OOP", "VIP Research"],
};

export const skills = {
  Languages: ["Python", "TypeScript", "Java", "C / C++", "C#", "SQL", "R", "MATLAB"],
  "AI & Data": ["PyTorch", "TensorFlow", "OpenCV", "scikit-learn", "NumPy", "pandas", "RAG", "Multi-agent systems"],
  Systems: ["React", "Next.js", "Node", "FastAPI", "Spring Boot", "AWS", "Supabase", "Redis", "Docker", "Unity"],
};

// The About timeline: experience plus school, most recent first. Purdue sits
// with the other ongoing roles — it started alongside Pantheon and ROV.
export type TimelineEntry = Experience & { kind: "work" | "education" };

export const timeline: TimelineEntry[] = [
  ...experience.slice(0, 3).map((e) => ({ ...e, kind: "work" as const })),
  {
    kind: "education",
    period: "Class of 2028",
    title: "B.S. AI & CS",
    org: education.school,
    place: site.location,
    points: [
      `${education.degree}, ${education.minor.replace("Minor", "minor")}. Graduating ${education.grad}.`,
      `Coursework: ${education.coursework.join(", ")}.`,
    ],
  },
  ...experience.slice(3).map((e) => ({ ...e, kind: "work" as const })),
];
