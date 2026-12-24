# Tracker inside the website

How Tracker shows up in `/core`, why it's built this way, and what to type to start it or ship a
new version. Everything about Tracker and the website together is in this file.

**In a hurry?** First start: [section 6](#6-first-time-only). New version: [section 7](#7-routine-ship-a-new-tracker-version).

Two folders are involved:

| Folder | What it is |
|---|---|
| `C:\Users\paulo\local\Projects\Astrid_Core` | the website (this repo) |
| `C:\Users\paulo\local\CAstrid\Code` | the Tracker repo (`Tracker.slnx`) |

Each folder is its own **Docker group** with its own `compose.yaml`. You start, update and stop each
one from its own folder, and neither needs the other to run.

---

## 1. The pieces, in one picture

```
Browser ──> Caddy (localhost:3000) ──┬──> web (Next.js, the website, :3000)
                                     │
                                     └──> /core/tracker/app/*  ──> tracker-web (Blazor, :8080)
                                              (only after the gate says yes)        │
                                                                                    v
                                                                          tracker-api (:8080)
                                                                                    │
                                                                                    v
                                                                          tracker.db (SQLite)
```

On the Pi it's the same picture, with the Cloudflare Tunnel in front of Caddy instead of
`localhost:3000`.

Four containers, each a small separate computer that Docker runs, in two groups:

| Group | Started from | Containers |
|---|---|---|
| `astrid_core` | the website folder | `caddy`, `web` |
| `tracker` | the Tracker folder | `tracker-web`, `tracker-api` |

**How the groups reach each other.** Containers only see each other when they're on the same Docker
network. Each group has a private one. A third network, `astrid-core-apps`, is shared: `caddy` and
`tracker-web` are on it, and `tracker-api` for the desktop app and for deleting a user. Tracker can't
reach `web` directly, and `web` can't reach Tracker: both go through Caddy's internal port 8081. The network belongs to neither group, so
stopping one never takes it away from the other.

What each container does:

- **caddy**: the front door. The only container with a port open to your PC (`127.0.0.1:3000`).
  It decides where each request goes (rules in `Caddyfile`, about 50 lines with comments).
- **web**: the website itself (Next.js). Login, `/core`, the sidebar, and the **gate**
  (`/core/gate/tracker`), which answers "is this person signed in and allowed to see Tracker?".
- **tracker-web**: the Tracker pages (Blazor Server). Built from `src/Tracker.Web` +
  `src/Tracker.UI`.
- **tracker-api**: the Tracker backend (`src/Tracker.Api`). The **only** program that opens the
  Tracker database file.

## 2. What happens when you click Tracker

1. The browser opens `/core/tracker`. That's a normal website page
   (`src/app/(core)/core/tracker/page.tsx`): it checks that you may see Tracker (`requireAccess`,
   otherwise 404) and hands over to `src/core/ui/AppFrame.tsx`. That asks `/core/tracker/app/health`
   first: 200 draws an `<iframe src="/core/tracker/app/">`, anything else a box saying "Tracker is
   currently out of service" ([section 7](#7-routine-ship-a-new-tracker-version), "Tracker on and
   off"). An iframe is a window in a page
   that shows another page. The website draws the shell around it (sidebar, background, dust);
   everything inside the window comes from Tracker.
2. For every request inside the window, Caddy first asks `web` at `/core/gate/tracker`, with your
   cookies (`src/app/(core)/core/gate/[app]/route.ts`). The gate checks your session and the
   `Tracker` entry in `src/core/modules.ts` (marked `app: true`). Not signed in or not allowed:
   you get bounced, and Tracker is never contacted.
3. If the gate says yes, it also says who you are: your permanent number and your name
   (`X-Core-User-Id: 1`, `X-Core-User: paul`). Caddy adds the shared
   secret (`X-Core-Secret` = `CORE_APP_SECRET`, the same value in both `.env` files) and passes the request on to
   `tracker-web`.
4. `tracker-web` refuses anything without the right secret (403). That's how it knows the request
   came through the gate and not from somewhere else. Tracker has no login of its own: the website
   is the only door.
5. `tracker-web` fetches and saves data by calling `tracker-api`, again with the secret and the
   user name.

Who gets what from Caddy:

| Path | Goes to |
|---|---|
| `/core/tracker/app/…` | **tracker-web**, but only after the gate says yes |
| `/core/tracker/api/…` | **tracker-api**, without the gate: Tracker on the desktop has its own login (a token per device). Caddy removes the login cookie and all `X-Core-…` headers |
| `/core/tracker/app/internal/…`, `/core/tracker/api/internal/…` | blocked (404): only the website may ask that, inside Docker |
| `/internal/…` | blocked (404): the website's answers for apps, only through port 8081 |
| `/core/gate/…` | blocked from outside (404); only Caddy may ask it |
| everything else | **web** (the website) |

Inside Docker only, Caddy also listens on port **8081**, where website and Tracker ask each other two things
([`CORE.md`, section 7](CORE.md#7-the-sidebar-and-who-sees-what-srccoremodulests)):

| Path on `caddy:8081` | Question |
|---|---|
| `GET /app-access/tracker/<id>` | Tracker to the website: may this account still use you? |
| `DELETE /app-data/tracker/<id>` | The website to Tracker: delete everything of this user |

**Why Caddy, and not Next.js forwarding the requests itself?** This way the website never carries
Tracker's traffic, so its security headers and its `proxy.ts` don't get in Tracker's way.

## 3. How the two fit together on screen

**The browser allows the frame** because both live at the same address. Browsers let a page forbid
being framed, and the website does (`frame-ancestors 'none'`, `X-Frame-Options: DENY` in
`src/core/server/securityHeaders.ts`). Tracker instead says "only my own site may frame me"
(`frame-ancestors 'self'` in `Tracker.Web/Hosting/CoreHosting.cs`).

**Tracker has to be trusted.** Because both live at the same address, the browser doesn't wall them off
from each other: Tracker's code could reach into the website's page and act as you in `/core`, and
Tracker's server receives your login cookie. So only connect apps you trust.

**You stay signed in while using Tracker.** The two only exchange one message: Tracker sends `{ type: "core:activity" }` while you use it
(`Tracker.UI/wwwroot/js/core-activity.js`), and the website's `src/core/ui/IdleGuard.tsx` counts
that as activity, so the 30-minute idle sign-out doesn't kick you out mid-work.

**Tracker knows whether it's in the frame.** The same screens also run as a desktop and phone app.
One setting tells them apart:

| | Framed (inside the website) | Standalone (MAUI app, local dev) |
|---|---|---|
| Set by | `TRACKER_FRAMED: "true"` in Tracker's `compose.yaml` | not set |
| Background | transparent; the website's shell shows through (`ac--framed`) | own sky and dust |
| Design kit | loaded live from the website's `/materials/design-kit/` | bundled copy |
| Who you are | `X-Core-User-Id` and `X-Core-User` | the API's dev user (for now) |
| Activity message | sends `core:activity` to the website | not needed |

Code: `Tracker.UI/Services/CoreUserSource.cs` (`TrackerHostOptions`),
`Tracker.UI/Layout/MainLayout.razor`, `Tracker.Web/Components/App.razor`.

## 4. The data

Two databases, one in each Docker group:

| Database | Owner | Docker volume (on the PC) | Holds |
|---|---|---|---|
| `core.db` | `web` (the website) | `astrid_core_core-data` | accounts, passwords, 2FA, sessions, audit log |
| `tracker.db` | `tracker-api` | `tracker_tracker-data` | Tracker users, categories, items |

They're kept apart on purpose: Tracker can never read a password hash, and you can reset or back
up Tracker without touching logins.

The link between them is the **user name**. The first time Tracker hears a name from the gate, it
creates a Tracker user with that name and the default categories
(`src/Tracker.Api/Services/CurrentUser.cs`). After that, every item is stored with that user's id.
So "who you are" comes from `core.db`, "what you tracked" lives in `tracker.db`.

`tracker-api` creates or updates `tracker.db` itself every time it starts (`Database.Migrate()` in
`src/Tracker.Api/Program.cs`). The website's `setup` command is only for `core.db`.

Things to know:

- Deleting a website user (`core:delete`, or Delete on the Accounts page) deletes their Tracker data too. The website asks `tracker-api`
  first and only deletes the account after Tracker has confirmed
  ([the request](CONNECT-AN-APP.md#deleting-a-user)). So Tracker has to be running, in a version that knows
  this request and has `tracker-api` on the `astrid-core-apps` network. Otherwise the account stays and the
  command says why.
- The website also sends the user's permanent number (`X-Core-User-Id`). It never changes and is never given
  to anyone else, so it's the safer link than the name.
- Renaming isn't supported: a new name is a new, empty Tracker user.
- Back up **both** volumes. Copying only `core-data` loses everything tracked.
- Until 23 Dec 2026 Tracker was part of the website's group, with its data in
  `astrid_core_tracker-data`. That was copied to `tracker_tracker-data`. The old volume is still
  there as a backup, but nothing uses it anymore.

### A new, empty website database

A new `core.db` counts its users from 1 again. If Tracker keeps its **old** database, the numbers no
longer fit together:

- **Blocked:** Tracker remembers the numbers of deleted users and answers 403 to them for good. A new
  user who gets such a number can't open Tracker. Tracker's table `DeletedCoreUsers` has to be emptied
  (how: Tracker's README).
- **Mixed up:** a number that wasn't deleted still belongs to the old user's data, so a new user with
  that number could get it. Emptying the table doesn't help here.

So the simple rule: keep the two databases together. Move or restore both, or start both empty.

### The web version and the MAUI app have separate data for now

There are two **front ends**, built from the same shared UI code (`src/Tracker.UI`):

| Front end | Project | Where it runs |
|---|---|---|
| Web | `Tracker.Web` | in Docker, framed inside `/core/tracker` |
| Desktop / phone | `Tracker.App` (MAUI) | on Windows or Android |

Neither of them touches a database. Both talk to **Tracker.Api** over HTTP, and only the API reads
and writes SQLite. So which data you see depends on **which API** the front end talks to:

- The Docker `tracker-api` keeps its file in the Docker volume. It has no port of its own; the only way
  in from outside is `/core/tracker/api/*` through Caddy.
- When you run `Tracker.Api` yourself with `dotnet run`, it uses its own file on your disk, and the
  MAUI app talks to that one (`TrackerApi:BaseAddress`, default `http://localhost:5080`).

**Connecting the app:** the app shows a code and opens `/core/tracker/app/connect?code=…` in the browser.
You sign in on the website if needed and land back on that page with the code, then press Connect. The app
gets a token for this device and uses `/core/tracker/api/*` from then on. Tracker asks the website about the
account at most once a minute, so a lock, a new password or a 2FA reset disconnects the app. This needs
`CORE_ACCOUNT_CHECK_URL=http://caddy:8081/app-access/tracker` in Tracker's `.env`. How far the app's side is:
Tracker's README. Keep the path free in Next.

## 5. One-time setup on a PC

Already done on this PC. You need it again on a new one.

1. **Docker Desktop**, and WSL (`wsl --install` as admin, then restart). Docker Desktop runs Linux
   containers inside WSL, so without it the Docker engine never starts.
2. The shared network, once per computer. Without it neither group starts:

   ```powershell
   docker network create astrid-core-apps
   ```

3. `CORE_APP_SECRET` in **both** `.env` files, with the same value (`openssl rand -base64 32`).
   Caddy sends it and Tracker checks it. Each folder has a `.env.example` to copy.

## 6. First time only

**Start the website**, in the website folder:

```powershell
docker compose -f compose.yaml -f compose.local.yaml up --build -d
```

**Start Tracker**, in the Tracker folder:

```powershell
docker compose up --build -d
```

The order doesn't matter.

- `-f` lists the compose files, merged in order. `compose.yaml` = web + caddy, `compose.local.yaml` =
  opens `localhost:3000`. Tracker has a single `compose.yaml`, which Docker finds by itself.
- `--build` rebuilds images from the current code. `-d` runs in the background.

**Create your user** (in the website folder). The Docker website has its own database, separate from `data/core.db` on your
PC. It starts empty, so create the tables and your admin account once. (Does Tracker already have data
from an earlier website database? Read [this](#a-new-empty-website-database) first.)

```powershell
docker compose run --rm setup
```

```powershell
docker compose run --rm setup npm run core:add paul admin
```

The website checks its tables only when it starts, so restart it once after the first setup:

```powershell
docker compose restart web
```

Then open http://localhost:3000/login, sign in, and click **Tracker** in the sidebar.

## 7. Routine: ship a new Tracker version

Whenever you've changed Tracker code and want to see it inside the website:

1. In the Tracker repo: make sure it builds and the tests pass (`dotnet build`, `dotnet test`).
2. In the **Tracker** folder:

   ```powershell
   docker compose up --build -d
   ```

   Docker rebuilds the images from whatever is in the folder right now (committed or not) and swaps
   the running containers. The website keeps running, and the database volume stays, so your data
   survives.
3. Reload http://localhost:3000/core/tracker.

Database changes (new EF Core migrations) need nothing extra: `tracker-api` applies them when it
starts. A migration that deletes columns deletes that data too, so be careful with those.

**On the Pi** it's the same: `git pull` in the Tracker folder there, then `docker compose up --build -d`.

**Tracker on and off** (the website keeps running, the data stays), in the Tracker folder:

```powershell
docker compose stop
```

```powershell
docker compose start
```

From any other folder, name the group: `docker compose -p tracker stop`.

While it's off, `/core/tracker` shows "Tracker is currently out of service". The frame comes back by
itself about 10 seconds after the start. Without that `stop`, the containers start again whenever
Docker Desktop starts (`restart: unless-stopped`), so Tracker can be running although you never
started it that day.

**Which website am I looking at?** `localhost:3000` is the Docker website, with Tracker. `npm run dev`
moves to `localhost:3001` while Docker holds 3000; it has no Caddy, so Tracker is always out of
service there.

**Remove the containers:** `docker compose down` in the Tracker folder, or
`docker compose -f compose.yaml -f compose.local.yaml down` in the website folder. Each only touches its
own group, and the data stays. Add `-v` only if you want to **delete that group's database** too.

## 8. When something is wrong

Look at the logs first. Tracker's, in the Tracker folder:

```powershell
docker compose logs -f
```

The website's, in the website folder:

```powershell
docker compose logs -f web caddy
```

| What you see | What it means |
|---|---|
| `/login` shows "A server error occurred" | The tables are missing: `docker compose logs web` then says `Database schema mismatch ... Missing tables user, session, ...`. Run `docker compose run --rm setup`, then restart `web` |
| `no such table: user` while building the website | Some code asks the database while its file is being loaded. In Docker the build starts with an empty database. Run the query the first time it's needed instead, like `src/core/server/audit.ts` does |
| "Tracker is currently out of service" | `docker ps` doesn't list both Tracker containers, `tracker-web` can't reach `tracker-api`, `CORE_APP_SECRET` isn't the same for Caddy and Tracker, or the Tracker image is older than its `/health` address (rebuild it) |
| `network astrid-core-apps declared as external, but could not be found` | The shared network is missing on this computer: `docker network create astrid-core-apps` |
| Tracker shows, but no button does anything | `blazor.web.js` is missing in the image (404 in the browser's network tab). `RequiresAspNetWebAssets` in `Tracker.Web.csproj` has to stay: Docker restores the packages before it copies the pages, and without that line .NET thinks the script isn't needed |
| Deleting a user says "Tracker didn't confirm" | Tracker isn't running, the website's Caddy isn't (or wasn't restarted after a `Caddyfile` change), or its version doesn't know the request yet. The reason is in the message; the account is still there |
| 403 inside the frame | `CORE_APP_SECRET` isn't the same for Caddy and Tracker |
| The frame is white | `color-scheme: dark` is missing on `:root` in Tracker, so the browser paints its own white background |
| Everything reacts slowly in Tracker | The live connection may have fallen back to long polling, see lesson 2 below |

## 9. Lessons from building it (10 Dec 2026)

First tested with a bare Blazor app that stands in for Tracker (`tests/tracker-stub/`, with its own
[README](../tests/tracker-stub/README.md) and tests). Three things in the `Caddyfile` look odd and
have a reason:

1. **Caddy reorders directives.** Written plainly, Caddy runs `forward_auth` (asking the gate)
   *before* `request_header -X-Core-User` (throwing away a name the browser made up). So it deleted
   the name the gate had just vouched for, and Tracker saw nobody. Wrapping the steps in `route { }`
   keeps them in the written order.
2. **WebSocket through `forward_auth`.** Blazor keeps a live connection open, a WebSocket, and its
   first request carries `Upgrade: websocket`. Caddy copied that into its question to the gate,
   tried to open a WebSocket to Next, Next hung up, the browser got a 502, and Blazor *silently*
   fell back to long polling. It still worked, which is why it's easy to miss. `header_up
   -Connection` and `header_up -Upgrade` make the question a plain request. The stub's test checks
   for this.
3. **Caddy needs one privilege.** With `cap_drop: [ALL]` the Caddy image doesn't even start
   ("operation not permitted"): its program file asks for `NET_BIND_SERVICE`. `compose.yaml` gives
   it back that one.

**Known gap, accepted.** The gate checks when a request starts. The WebSocket stays open, so if the
session ends *somewhere else* (signed out in another tab, user deleted), an already open Tracker
keeps working until the frame reloads. The website's next keep-alive ping (at most 4 minutes of
activity) sends that tab to `/login`, which closes it. Fine for a household; a fortress would
re-check inside Tracker.

**Still to check on the Pi:** how fast a click reacts from a phone over the tunnel. On one machine
it's about 1.3 ms.
