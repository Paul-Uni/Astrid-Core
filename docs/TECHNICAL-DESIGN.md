# Technical design: astridcore.dev + Tracker

A short map of what the whole thing is built from and where each part lives.

Deeper reading: [`CORE.md`](CORE.md) (login and security), [`TRACKER.md`](TRACKER.md) (how Tracker
sits inside the website, and how to run it), [`DESIGN.md`](DESIGN.md) (look and feel).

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
| Language | **C#** on **.NET 11** | All Tracker code. |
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

Two repositories. The website repo is the "house": it decides who gets in.
The Tracker repo is one "room": its own code, its own data, its own Docker group.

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
    tcompose["compose.yaml · .env<br/>runs tracker-web + tracker-api<br/>as their own Docker group"]
    ttests["tests/<br/>Api, Core, UI tests"]
    tui --> tcore
    tweb --> tui
    tapp --> tui
    tapi --> tcore
    tweb -.->|HTTP| tapi
    tapp -.->|HTTP| tapi
  end

  run -.->|"Caddy, over the shared network<br/>astrid-core-apps"| tcompose
  pub -.->|design kit CSS| tweb
```

Solid arrows: "uses code from". Dotted arrows: "talks to over the network / loads at runtime".

Inside `src/app`, the folders in brackets are **route groups**: they sort pages without
changing the address. `(orbit)` holds the public page `/`, `(core)` holds `/login` and
everything under `/core`.

---

## 3. How the website and Tracker stay apart

Tracker appears *inside* the website, but it's a separate program that the website never starts or
imports. In short:

- **A frame:** `/core/tracker` is a website page with a window (iframe) in it that shows Tracker.
- **A doorman:** Caddy sends each request to the right program, and asks the website's login gate
  before anything reaches Tracker.
- **Separate Docker groups:** each repo starts, updates and stops its own containers. They share one
  Docker network, and only Caddy and Tracker's web part are on it.
- **Separate data:** the website keeps `core.db` (accounts), Tracker keeps `tracker.db` (items).
  The user name is the only link.

How each of these works, step by step: [`TRACKER.md`](TRACKER.md).
