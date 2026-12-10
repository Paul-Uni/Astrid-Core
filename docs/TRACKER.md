# Tracker inside the website: how it runs, and how to ship a new version

This is the slow version of what happened on 2026-12-10, when Tracker first ran next to the
website in Docker on the PC. The technical design (why Caddy, why a gate) is in `docs/CORE.md`
section 13. This file is the "what do I actually type, and what does it do" part.

Two folders are involved:

| Folder | What it is |
|---|---|
| `C:\Users\paulo\local\Projects\Astrid_Core` | the website (this repo) |
| `C:\Users\paulo\local\CAstrid\Code` | the Tracker repo (`Tracker.slnx`) |

You always run Docker **from the website folder**. The Tracker repo only supplies one extra
compose file (`docs/compose.tracker.yaml`) and its source code.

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

Four containers, each a small separate computer that Docker runs:

- **caddy**: the front door. The only container with a port open to your PC (`127.0.0.1:3000`).
  It decides where each request goes (rules in `Caddyfile`).
- **web**: the website itself (Next.js). Login, `/core`, the sidebar, and the **gate**
  (`/core/gate/tracker`), which answers "is this person signed in and allowed to see Tracker?".
- **tracker-web**: the Tracker pages (Blazor Server). Built from `src/Tracker.Web` +
  `src/Tracker.UI`. The `/core/tracker` page of the website shows it inside a frame.
- **tracker-api**: the Tracker backend (`src/Tracker.Api`). The **only** program that opens the
  Tracker database file.

What happens when you click Tracker in the sidebar:

1. The browser asks Caddy for `/core/tracker/app/`.
2. Caddy first asks `web` at `/core/gate/tracker` (with your cookies). Not signed in or not
   allowed → you get bounced, Tracker is never contacted.
3. If the gate says yes, it also says who you are (`X-Core-User: paul`). Caddy adds the shared
   secret (`X-Core-Secret` = `CORE_APP_SECRET` from `.env`) and passes the request on to
   `tracker-web`.
4. `tracker-web` refuses anything without the right secret (403). That's how it knows the
   request came through the gate and not from somewhere else.
5. `tracker-web` fetches and saves data by calling `tracker-api`, again with the secret and the
   user name.

## 2. "Two versions of the same app on the same database"

There are two **front ends**, built from the same shared UI code (`src/Tracker.UI`):

| Front end | Project | Where it runs |
|---|---|---|
| Web | `Tracker.Web` | in Docker, framed inside `/core/tracker` |
| Desktop / phone | `Tracker.App` (MAUI) | on Windows or Android |

Neither of them touches the database. Both talk to **Tracker.Api** over HTTP, and only the API
reads and writes SQLite. That's why two apps can share data safely: there's one owner of the
file, and everyone else asks it.

Important: which database you see depends on **which API** the front end talks to.

- The Docker `tracker-api` keeps its file in the Docker volume `astrid_core_tracker-data`
  (`/data/tracker.db` inside the container). It isn't reachable from outside Docker (no port).
- When you run `Tracker.Api` yourself with `dotnet run`, it uses its own file on your disk, and
  the MAUI app talks to that one (`TrackerApi:BaseAddress`, default `http://localhost:5080`).

So today, the web version in Docker and the MAUI app on your PC use **two separate databases**.
They become one later, when the Pi exposes the API under `/core/tracker/api/*` with device tokens
and the MAUI app points there (that's the next step on the Tracker side).

### Tracker's database lives in the website's stack, but stays its own file

Two databases, side by side in the same Docker setup:

| Database | Owner | Docker volume | Holds |
|---|---|---|---|
| `core.db` | `web` (the website) | `astrid_core_core-data` | accounts, passwords, 2FA, sessions, audit log |
| `tracker.db` | `tracker-api` | `astrid_core_tracker-data` | Tracker users, categories, items |

They're kept apart on purpose: Tracker can never read a password hash, and you can reset or back
up Tracker without touching logins.

The link between them is the **user name**. The website gate tells Tracker "this is `paul`"
(`X-Core-User`). The first time Tracker hears a name, it creates a Tracker user with that name
and the default categories (`src/Tracker.Api/Services/CurrentUser.cs`); after that, every item
is stored with that user's id. So "who you are" comes from `core.db`, "what you tracked" lives
in `tracker.db`.

Setup needs no extra step: `tracker-api` creates or updates `tracker.db` itself every time it
starts (`Database.Migrate()` in `src/Tracker.Api/Program.cs`). The website's `setup` command
is only for `core.db`.

Things to know:

- Deleting a website user (`core:delete`) does **not** delete their Tracker data. If they come
  back under the same name, their data is still there.
- Renaming isn't supported: a new name is a new, empty Tracker user.
- Back up **both** volumes. Copying only `core-data` loses everything tracked.

## 3. What was done on 2026-12-10, step by step

1. **`.env` got `TRACKER_DIR`.** `compose.tracker.yaml` needs to know where the Tracker code is,
   because Docker builds the two Tracker images from it. Added to the website's `.env`:
   `TRACKER_DIR=C:/Users/paulo/local/CAstrid/Code` (forward slashes, also on Windows).
   `CORE_APP_SECRET` was already there; Caddy and both Tracker containers read the same line.
2. **WSL installed** (`wsl --install` as admin, restart). Docker Desktop runs Linux containers
   inside WSL, so without it the Docker engine never starts.
3. **First build failed in the website**, not in Tracker: `no such table: user` during
   `npm run build`. `src/core/server/audit.ts` prepared a database query the moment the file was
   loaded. On your PC `data/core.db` already had the tables, but inside Docker the build starts
   with an empty database. Fix: prepare that query the first time it's used instead.
4. **Second build worked.** Command (from the website folder):

   ```powershell
   docker compose -f compose.yaml -f compose.local.yaml -f C:/Users/paulo/local/CAstrid/Code/docs/compose.tracker.yaml up --build -d
   ```

   - `-f` lists the compose files; they're merged in order. `compose.yaml` = web + caddy,
     `compose.local.yaml` = opens `localhost:3000`, `compose.tracker.yaml` = the two Tracker
     containers.
   - `--build` rebuilds images from the current code. `-d` runs in the background.
5. **Checks:** all four containers "Up", signed-out requests to `/core/tracker/app/` go to
   `/login`, `tracker-web` answers 200 with the right secret and 403 with a wrong one,
   `npm run test:core` passed.

## 4. First time only: create your user in the Docker database

The Docker website has its own database (volume `astrid_core_core-data`), separate from
`data/core.db` on your PC. It starts empty, so create the tables and your admin account once:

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

If `/login` shows "A server error occurred", the tables are missing: `docker compose logs web`
then says `Database schema mismatch ... Missing tables user, session, ...`. Run the setup line
above and restart `web`.

## 5. Routine: ship a new Tracker version into the website

Whenever you've changed Tracker code and want to see it inside the website:

1. In the Tracker repo: make sure it builds and the tests pass (`dotnet build`, `dotnet test`).
2. In the **website** folder, rebuild only the Tracker containers:

   ```powershell
   docker compose -f compose.yaml -f compose.local.yaml -f C:/Users/paulo/local/CAstrid/Code/docs/compose.tracker.yaml up --build -d tracker-web tracker-api
   ```

   Docker rebuilds the images from whatever is in the Tracker folder right now (committed or
   not) and swaps the running containers. The database volume stays, so your data survives.
3. Reload http://localhost:3000/core/tracker.
4. Something wrong? Look at the logs:

   ```powershell
   docker compose -f compose.yaml -f compose.local.yaml -f C:/Users/paulo/local/CAstrid/Code/docs/compose.tracker.yaml logs -f tracker-web tracker-api
   ```

Database changes (new EF Core migrations) need nothing extra: `tracker-api` applies them when it
starts. A migration that deletes columns deletes that data too, so be careful with those.

On the Pi it's the same idea: `git pull` in `~/Tracker`, then the same `up --build -d` with
`--profile tunnel` and without `compose.local.yaml`.

Stop everything: same command with `down` instead of `up ...`. Add `-v` only if you want to
**delete the databases** too.
