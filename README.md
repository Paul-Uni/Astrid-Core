# astridcore.dev

My personal site and CV, built as one scroll down a data stream. The camera descends a WebGL beam and orbits it, passing six stations: Entry, About, Skills, Projects, Background and Contact. At the bottom, "Enter Core" leads to a login-protected private area (password + 2FA), which will hold a chat to Astrid, my local AI assistant, and my other projects.

**Live:** [astridcore.dev](https://astridcore.dev)

![The hero station of astridcore.dev: an intro panel next to a glowing data beam wrapped in rings](docs/screenshot.png)

## Stack

- **Next.js 16** (App Router, Turbopack), **React 19**, **TypeScript**
- **Tailwind CSS 4**, with every color, size and spacing value taken from design tokens
- **React Three Fiber / three.js** for the stream: beam, rings, cubes, skyline, dust and the spacetime well at the bottom, plus a bloom pass
- **Zustand** shares the scroll position between the page and the 3D scene
- **Better Auth + SQLite** for the login (password, TOTP 2FA, sessions)
- **Docker Compose + Cloudflare Tunnel** for self-hosting on a Raspberry Pi
- **Playwright** for visual checks and tests

## How it works

- **Scroll drives the camera.** Each section is one station. The camera depth and the orbit angle are measured from the section positions, so the stream moves in lockstep with the page.
- **Content stays HTML.** The panels are plain DOM over a fixed canvas, so the text is readable and indexable without WebGL.
- **Panels power on like an old CRT** the first time they scroll into view, and thin circuit traces tie them to the beam.
- **Reduced motion is respected.** With `prefers-reduced-motion`, the stream is a still image and the panels simply appear.

The design lives in Figma. [`docs/DESIGN.md`](docs/DESIGN.md) holds the tokens and specs, and [`docs/PRODUCT.md`](docs/PRODUCT.md) covers who the site is for and what it has to do.

## Run it locally

Needs Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm run test       # Playwright (first run: npm run test:install)
npm run test:core  # build + login-gate tests on :3100 with a throwaway DB
```

### The private side (login)

```bash
cp .env.example .env          # then fill in BETTER_AUTH_SECRET
npm run core:add paul admin   # creates the database and admin user "paul" (asks for a password)
npm run dev                   # log in at http://localhost:3000/login
```

### With Docker (like on the Pi)

```bash
docker network create astrid-core-apps                      # once per computer
docker compose run --rm setup npm run core:add paul admin  # once: database + user
docker compose -f compose.yaml -f compose.local.yaml up --build  # http://localhost:3000
```

How all of this works, and why it's built this way: [`docs/CORE.md`](docs/CORE.md). Putting it on the Raspberry Pi: [`docs/PI-HANDOFF.md`](docs/PI-HANDOFF.md).

## Project layout

```
src/
  app/                  routes only (Next.js needs them here); (orbit) and (core) are route groups, not part of the URL
    (orbit)/            /            the scroll page
    (core)/             /login, /core/*
    layout.tsx, globals.css          shared by both sides
  orbit/                the public site (everything around the core)
    sections/           one file per station (00 Entry … 05 Contact); the page text lives here
    scene/              the WebGL stage: stream, sky, skyline, dust, emitter floor, camera
    chrome/             nav, orbit rail, HUD, tethers
    ui/                 panels, buttons, chips and other building blocks (also used by the login)
    effects/            panel power-on, chromatic filters, scroll driver
    store/ hooks/ tokens/  scroll + core state, hooks, station data
  core/                 the private side: login, sessions, roles, /core UI (see src/core/README.md)
  proxy.ts              first gate in front of /core
scripts/      core:setup (database), core:add, core:password, core:role, core:delete, core:reset-2fa, core:lock,
              core:unlock, core:users,
              design-kit.mjs (npm run kit)
public/       icons and static images served as-is (Next.js needs this name; not the same as src/orbit)
  materials/design-kit/  the site's look as plain CSS/HTML for other apps (Tracker, Blazor etc.),
              served at astridcore.dev/materials/design-kit/, see its GUIDE.md
tests/        Playwright specs and playwright.config.ts
docs/         how everything works; docs/README.md says what is where. Also the README screenshot
```

### What's in the root

Everything left at the top level is there because a tool only looks for it there.

| File | What it's for |
| --- | --- |
| `package.json`, `package-lock.json` | Dependencies and npm scripts |
| `next.config.ts` | Next.js: standalone server build |
| `Dockerfile`, `.dockerignore` | The container image |
| `compose.yaml`, `compose.local.yaml` | Docker Compose: web + tunnel (Pi), plus a local override that opens localhost:3000 |
| `.env.example` | Which secrets/settings the server needs (copy to `.env`) |
| `tsconfig.json` | TypeScript |
| `eslint.config.mjs` | ESLint |
| `postcss.config.mjs` | Tailwind CSS via PostCSS |
| `wrangler.jsonc` | Old Cloudflare deploy of `./out`; goes away when the Pi takes over |
| `CLAUDE.md`, `AGENTS.md` | Instructions for coding agents (`next dev` rewrites AGENTS.md) |
| `.agents/`, `.claude/` | Agent skills |

## Related

- [Astrid](https://github.com/Paul-Uni/Astrid): the local AI desktop assistant this site is named after

---

© 2026 Paul Onyeikedi. The code is public so you can see how it's built. The texts, design and images are mine.
