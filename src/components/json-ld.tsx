import { site, skills } from "@/content/site";

// schema.org structured data, so search engines know whose site this is.
// Built only from public fields in content/; `<` is escaped so no string in
// the data can close the script tag.
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export const personId = `${site.url}/#person`;
const websiteId = `${site.url}/#website`;

export const siteGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": personId,
      name: site.name,
      url: site.url,
      image: `${site.url}/me.jpg`,
      jobTitle: site.role,
      description: site.tagline,
      email: `mailto:${site.email}`,
      alumniOf: { "@type": "CollegeOrUniversity", name: site.school, sameAs: "https://www.purdue.edu" },
      sameAs: site.socials.map((s) => s.href),
      knowsAbout: Object.values(skills).flat(),
    },
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: site.url,
      name: site.name,
      description: site.tagline,
      inLanguage: "en",
      author: { "@id": personId },
      publisher: { "@id": personId },
    },
  ],
};
