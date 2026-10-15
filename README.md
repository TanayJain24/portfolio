# tanay-jain.com

My portfolio. Next.js 16 (App Router, Cache Components) · Tailwind v4 · Motion · Lenis · React Three Fiber.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build — run before deploying
```

## Editing content

You almost never need to touch components.

| What | Where |
|---|---|
| Name, bio, "Now —" line, status, email, socials | `src/content/site.ts` |
| Experience, education, skills | `src/content/site.ts` |
| Projects (cards, index, case studies, ⌘K, sitemap) | `src/content/projects.ts` |
| Résumé | `public/resume.pdf` |
| Headshot | `public/me.jpg` |
| Project media | `public/projects/<slug>/` → set `cover`, `video`, `gallery` |
| Colors | the variables at the top of `src/app/globals.css` |

Adding a screen recording: export a short muted `.mp4` (≤ 8 MB, 1280px wide), put it in `public/projects/<slug>/`, and set `video: "/projects/<slug>/demo.mp4"` on the project. It autoplays when visible on cards and case studies.

## Live demos

Interactive demos live in `src/demos/<id>/` and are loaded client-only (code-split) through `src/demos/demo-embed.tsx`. A project opts in with `demo: "<id>"`.

- `racing` — the Racing Generations evolution sim, ported from Python to TypeScript
- `rov` — the ROV photogrammetry viewer (React Three Fiber), model in `public/demos/rov/`
- `tanayos` — a static, sanitized mock-data build of the TanayOS UI in `public/demos/tanayos/`, embedded in an iframe

## Deploying (when ready)

1. Push to a GitHub repo (can stay private) and import it on vercel.com — no config needed.
2. Buy the domain (Cloudflare Registrar or Porkbun), add it in Vercel → Project → Domains, and set the DNS records Vercel shows.
3. Update `site.url` in `src/content/site.ts` if the domain differs from `tanay-jain.com`.
