import type { Metadata } from "next";
import { allTags, projects } from "@/content/projects";
import { site } from "@/content/site";
import { ProjectIndex } from "@/components/project-index";
import { Reveal } from "@/components/reveal";

const description = "Everything I've built — AI, computer vision, simulation and the web.";

export const metadata: Metadata = {
  title: "Projects",
  description,
  alternates: { canonical: "/projects" },
  openGraph: { type: "website", siteName: site.name, url: "/projects", title: `Projects — ${site.name}`, description },
  twitter: { card: "summary_large_image", title: `Projects — ${site.name}`, description },
};

export default function ProjectsPage() {
  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-[14vh] pt-40 sm:px-10">
      <Reveal>
        <span className="label">Index — {String(projects.length).padStart(2, "0")}</span>
        <h1 className="mt-4 text-[clamp(3.5rem,9vw,8rem)] font-medium leading-[0.92] tracking-[-0.05em]">
          Every<span className="font-serif font-normal italic"> project</span>
        </h1>
      </Reveal>
      <div className="mt-14">
        <ProjectIndex projects={projects} tags={allTags} />
      </div>
    </div>
  );
}
