import { featuredProjects, projects } from "@/content/projects";
import { WorkSplit } from "@/components/work/work-split";

export default function LabB() {
  return <WorkSplit featured={featuredProjects} rest={projects.filter((p) => !p.featured)} />;
}
