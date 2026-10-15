// Everything personal lives here. Edit this file, not the components.

export const site = {
  name: "Tanay Jain",
  shortName: "Tanay",
  role: "Software engineer",
  // One sentence. Specific beats impressive — say what you build and for whom.
  tagline: "I build fast, careful software — from systems to the interfaces people actually touch.",
  location: "West Lafayette, IN",
  school: "Purdue University",
  url: "https://tanayjain.dev", // ← change to your real domain once bought
  email: "you@example.com", // ← change
  resume: "/resume.pdf", // drop your PDF at public/resume.pdf
  status: "Open to Summer 2027 internships",
  socials: [
    { label: "GitHub", href: "https://github.com/your-username" },
    { label: "LinkedIn", href: "https://linkedin.com/in/your-username" },
  ],
  // The scroll-revealed paragraph on the home page. Write it like you talk.
  manifesto:
    "I care about the details most people skip — the loading state, the edge case, the 40ms that makes something feel instant. I'm studying computer science at Purdue and spend the rest of my time shipping things.",
};

export type Experience = {
  period: string;
  title: string;
  org: string;
  blurb: string;
};

export const experience: Experience[] = [
  {
    period: "2026",
    title: "Software Engineering Intern",
    org: "Company Name",
    blurb: "One line on what you shipped and the measurable result.",
  },
  {
    period: "2025 — Now",
    title: "B.S. Computer Science",
    org: "Purdue University",
    blurb: "Focus area, relevant coursework, or clubs worth naming.",
  },
  {
    period: "2025",
    title: "Hackathon Winner",
    org: "Event Name",
    blurb: "What you built in 36 hours and what it won.",
  },
];
