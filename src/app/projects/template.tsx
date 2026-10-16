import { PageTransition } from "@/components/shared-element";

// /projects ↔ /projects/[slug] (and one project to the next) stay under the
// root template's segment, so this level needs its own.
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
