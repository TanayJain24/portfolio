import { PageTransition } from "@/components/shared-element";

// Templates remount when their segment changes, which is what lets the page
// underneath play an enter/exit view transition (a layout never would).
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
