import { featuredProjects, projects } from "@/content/projects";
import { WorkChapters } from "@/components/work/work-chapters";

export default function LabC() {
  return <WorkChapters featured={featuredProjects} rest={projects.filter((p) => !p.featured)} />;
}
