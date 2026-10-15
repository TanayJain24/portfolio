import { projects } from "@/content/projects";
import { WorkPlayground } from "@/components/work/work-playground";

export default function LabA() {
  return <WorkPlayground demos={projects.filter((p) => p.demo)} rest={projects.filter((p) => !p.demo)} />;
}
