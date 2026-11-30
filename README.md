# etanayjain.com

My portfolio. **Live at [etanayjain.com](https://etanayjain.com).**

![Home page](docs/home.png)

Next.js 16 (App Router, Cache Components) · Tailwind v4 · Motion · Lenis · React Three Fiber

## The fun parts

- **The portrait is a point cloud made from one photo.** `scripts/make-portrait-cloud.py` runs MiDaS depth
  estimation on a normal headshot, cuts out the background, and turns it into ~42k points. It's the same idea I
  used for 3D reconstruction on Purdue ROV. It renders with raw WebGL instead of three.js to keep the home page light,
  and you can drag it to orbit.
- **The projects are actually runnable, not just screenshots:**
  - `racing`: my [RacingGenerations](https://github.com/TanayJain24/RacingGenerations) evolution sim, ported from Python to TypeScript, evolving live in a Web Worker
  - `racing3d`: a real TORCS race from [RacingGenerations-3D](https://github.com/TanayJain24/RacingGenerations-3D), replayed in 3D with each car's network firing in sync
  - `rov`: the ROV photogrammetry viewer, with real scans
  - `tanayos`: a static, mock-data build of [TanayOS](https://github.com/TanayJain24/TanayOS) running in an iframe
- ⌘K command palette, light/dark, optional UI sounds, and a terminal if you press `~`.

## Running it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

## Editing content

Almost everything is data, so you rarely need to touch a component:

| What | Where |
|---|---|
| Name, bio, status line, socials, experience, skills | `src/content/site.ts` |
| Projects (cards, case studies, ⌘K, sitemap) | `src/content/projects.ts` |
| Résumé | `public/resume.pdf` |
| Project media | `public/projects/<slug>/`, then set `cover` / `video` / `gallery` |
| Colors | the variables at the top of `src/app/globals.css` |

Screen recordings: short muted `.mp4`, ≤ 8 MB, 1280px wide, in `public/projects/<slug>/`, then set `video:` on the project.
They autoplay when they scroll into view.

Demos live in `src/demos/<id>/`, load client-side only through `src/demos/demo-embed.tsx`, and a project opts in with `demo: "<id>"`.

Deployed on Vercel.

## License

Code is MIT. The writing, photos and résumé are mine, so please don't reuse those.
