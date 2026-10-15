import type { Metadata } from "next";
import { allTags, projects } from "@/content/projects";
import { ProjectGrid } from "@/components/project-grid";
import { Reveal } from "@/components/reveal";

export const metadata: Metadata = {
  title: "Projects",
  description: "Everything I've built — web, systems, ML and hackathon projects.",
};

export default function ProjectsPage() {
  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-[14vh] pt-40 sm:px-10">
      <Reveal>
        <span className="label">( Archive — {String(projects.length).padStart(2, "0")} )</span>
        <h1 className="mt-4 text-[clamp(3.5rem,9vw,8rem)] font-medium leading-[0.92] tracking-[-0.05em]">
          All <span className="font-serif font-normal italic">projects</span>
        </h1>
      </Reveal>
      <div className="mt-14">
        <ProjectGrid projects={projects} tags={allTags} />
      </div>
    </div>
  );
}
