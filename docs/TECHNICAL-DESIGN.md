# Technical design: astridcore.dev + Tracker

A short map of what the whole thing is built from, where each part lives, and how the website
and the Tracker app stay apart even though Tracker shows up inside the website.

Deeper reading: `docs/CORE.md` (login and security), `docs/TRACKER.md` (running Tracker and
shipping new versions), `docs/DESIGN.md` (look and feel).

---

## 1. What it's built with

### The website (this repo, `Astrid_Core`)

| Part | Technology | What it does here |
|---|---|---|
| Language | **TypeScript** | All website code. JavaScript with types, so mistakes show up before running. |
| Framework | **Next.js 16** (with **React 19**) | Pages, routing, and the server that checks logins. React builds the UI from components. |
| Styling | **Tailwind CSS 4** + `src/app/globals.css` | Colors, sizes and timings as tokens; Tailwind classes in the components. |
| 3D | **Three.js** via **React Three Fiber** (+ drei, postprocessing) | The data stream and the core on the public page. |
| UI state | **Zustand** | Small shared state, e.g. which station you're at. |
| Dialogs, menus | **Base UI** (`@base-ui/react`) | Accessible building blocks instead of hand-made ones. |
| Login | **Better Auth** | Passwords, sessions, two-factor codes (TOTP). |
| Database | **SQLite** via **better-sqlite3** | One file, `core.db`: accounts, sessions, audit log. |
| Tests | **Playwright** | Opens a real browser and clicks through pages (`npm run test:core`). |
| Code checks | **ESLint**, `tsc` | Style rules and type errors. |

### The Tracker app (repo `CAstrid\Code`)

| Part | Technology | What it does here |
|---|---|---|
| Language | **C#** on **.NET 10** | All Tracker code. |
| Web pages | **Blazor** (Razor components, `.razor`) | The Tracker screens, written once in `Tracker.UI`. |
| Web host | **ASP.NET Core** (`Tracker.Web`) | Serves those screens to the browser, inside the website's frame. |
| Phone / desktop | **.NET MAUI** with **BlazorWebView** (`Tracker.App`) | The same screens as an Android or Windows app. |
| Backend | **ASP.NET Core Minimal API** (`Tracker.Api`) | `/api/items`, `/api/categories`: the only part that touches data. |
| Database | **SQLite** via **Entity Framework Core** | One file, `tracker.db`. EF Core turns C# classes into tables (migrations). |
| Tests | **xUnit** (+ **bUnit** for the screens) in `tests/` | One test project each for Api, Core and UI. |

### What runs the app

| Part            | Technology                              | What it does here                                                         |
| --------------- | --------------------------------------- | ------------------------------------------------------------------------- |
| Containers      | **Docker** + **Docker Compose**         | Each program runs in its own small box; `compose.yaml` lists them.        |
| Front door      | **Caddy**                               | Sends each request to the website or to Tracker, and asks the gate first. |
| Internet access | **Cloudflare Tunnel** (`cloudflared`)   | Connects the Pi to astridcore.dev without opening ports at home.          |
| Domain, DNS     | **Cloudflare**                          | astridcore.dev.                                                           |
| Server          | **Raspberry Pi** (later), your PC (now) | Same Docker setup on both.                                                |

---

## 2. Where things live

Two repositories. The website repo is the "house": it decides who gets in and runs everything.
The Tracker repo is one "room": its own code, its own data, brought in by one compose file.

```mermaid
flowchart LR
  subgraph WEB["Website repo · Astrid_Core"]
    direction TB
    appdir["src/app<br/>pages and routes"]
    orbit["src/orbit<br/>public CV page:<br/>3D scene, sections, nav"]
    core["src/core<br/>private side:<br/>login, sidebar, server code"]
    proxy["src/proxy.ts<br/>runs before every request:<br/>login check, security headers"]
    pub["public/<br/>images, icons,<br/>materials/design-kit"]
    scripts["scripts/<br/>core:add, core:password …<br/>(manage accounts)"]
    tests["tests/<br/>Playwright tests,<br/>tracker-stub"]
    run["compose.yaml · Caddyfile<br/>Dockerfile · .env"]
    docs["docs/<br/>CORE, TRACKER, DESIGN …"]
    appdir -->|public pages use| orbit
    appdir -->|/core, /login use| core
    proxy --> core
  end

  subgraph TR["Tracker repo · CAstrid/Code"]
    direction TB
    tcore["Tracker.Core<br/>data shapes, rules,<br/>default categories"]
    tui["Tracker.UI<br/>the screens (Blazor),<br/>shared by web and app"]
    tweb["Tracker.Web<br/>hosts the screens<br/>in a browser"]
    tapp["Tracker.App<br/>hosts the screens on<br/>Android / Windows"]
    tapi["Tracker.Api<br/>backend + tracker.db"]
    tcompose["docs/compose.tracker.yaml<br/>adds tracker-web + tracker-api<br/>to the website's Docker"]
    ttests["tests/<br/>Api, Core, UI tests"]
    tui --> tcore
    tweb --> tui
    tapp --> tui
    tapi --> tcore
    tweb -.->|HTTP| tapi
    tapp -.->|HTTP| tapi
  end

  run -->|"-f … compose.tracker.yaml<br/>(TRACKER_DIR in .env)"| tcompose
  pub -.->|design kit CSS| tweb
```

Solid arrows: "uses code from". Dotted arrows: "talks to over the network / loads at runtime".

Inside `src/app`, the folders in brackets are **route groups**: they sort pages without
changing the address. `(orbit)` holds the public page `/`, `(core)` holds `/login` and
everything under `/core`.

---

## 3. How the website and Tracker stay apart

Tracker appears *inside* the website, but it is a separate program that the website never runs
or imports. Three things make that work.

### 3.1 The frame (iframe)

`src/app/(core)/core/tracker/page.tsx` is the whole Tracker page on the website side:

1. it checks that you may see Tracker (`requireAccess`), otherwise you get a 404;
2. it draws an `<iframe src="/core/tracker/app/">`.

An iframe is a window in a page that shows another page. The website draws the shell around it
(sidebar, background, dust); everything inside the window comes from Tracker. The two pages
can't reach into each other's code. They only exchange one message: Tracker sends
`{ type: "core:activity" }` while you use it (`Tracker.UI/wwwroot/js/core-activity.js`), and the
website's `src/core/ui/IdleGuard.tsx` counts that as activity so the 30-minute idle sign-out
doesn't kick you out mid-work.

### 3.2 One address, two programs: Caddy decides

Both live under the same address (`localhost:3000`, later `astridcore.dev`). Caddy looks at the
path (`Caddyfile`):

| Path | Goes to |
|---|---|
| `/core/tracker/app/…` | **tracker-web**, but only after the gate says yes |
| `/core/gate/…` | blocked from outside (404); only Caddy may ask it |
| everything else | **web** (the website) |

Before passing a Tracker request on, Caddy asks the website's gate
(`src/app/(core)/core/gate/[app]/route.ts`): "is this browser signed in and allowed?". If yes,
the gate answers with the user's name; Caddy adds it (`X-Core-User`) and the shared secret
(`X-Core-Secret`), and Tracker trusts the name only when the secret matches. Tracker has no
login of its own: the website is the only door.

### 3.3 Same address, so the browser allows the frame

Browsers block frames between sites by default, and the website forbids being framed by
*other* sites (`frame-ancestors 'none'`, `X-Frame-Options: DENY` in
`src/core/server/securityHeaders.ts`). Tracker instead says "only my own site may frame me"
(`frame-ancestors 'self'` in `Tracker.Web/Hosting/CoreHosting.cs`). Because both are served
from the same address through Caddy, that rule is satisfied and nothing else can frame Tracker.

### 3.4 How Tracker knows it's in the frame: `TRACKER_FRAMED`

The same Tracker screens run in two places. One setting tells them which:

| | Framed (inside the website) | Standalone (MAUI app, local dev) |
|---|---|---|
| Set by | `TRACKER_FRAMED: "true"` in `compose.tracker.yaml` | not set |
| Background | transparent; the website's shell shows through (`ac--framed`) | own sky and dust |
| Design kit | loaded live from the website's `/materials/design-kit/` | bundled copy |
| Who you are | the name from `X-Core-User` | the API's dev user (for now) |
| Activity message | sends `core:activity` to the website | not needed |

Code: `Tracker.UI/Services/CoreUserSource.cs` (`TrackerHostOptions`),
`Tracker.UI/Layout/MainLayout.razor`, `Tracker.Web/Components/App.razor`.

### 3.5 Separate data

The website keeps `core.db` (accounts), Tracker keeps `tracker.db` (items). Each is in its own
Docker volume, and each is opened by exactly one program. The user name is the only link.
Details in `docs/TRACKER.md`.
