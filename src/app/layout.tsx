import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { site } from "@/content/site";
import { Providers } from "@/components/providers";
import { Nav } from "@/components/nav";
import { CommandMenu } from "@/components/command-menu";
import { Terminal } from "@/components/terminal";
import { Footer } from "@/components/footer";
import { JsonLd, siteGraph } from "@/components/json-ld";
import { RouteTransitions } from "@/components/route-transitions";
import "./globals.css";

const sans = Instrument_Sans({ variable: "--font-instrument-sans", subsets: ["latin"] });
const serif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});
const mono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} | ${site.role}`, template: `%s | ${site.name}` },
  description: site.tagline,
  // The home page's; every other route sets its own canonical.
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: site.name, url: "/" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f0e8" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0d0b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body className="min-h-svh">
        <Providers>
          <Nav />
          <CommandMenu />
          <Terminal />
          <main>{children}</main>
          <Footer />
        </Providers>
        <div className="grain" aria-hidden />
        <RouteTransitions />
        <JsonLd data={siteGraph} />
        <Analytics />
      </body>
    </html>
  );
}
