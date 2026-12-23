# Connect a new app to the website

Checklist for getting a new app into the `/core` sidebar. The example app is called **notes**:
replace `notes` / `Notes` / `NOTES` with your app's name everywhere.

## First: which kind is it?

- **Small tool, fine to write in TypeScript** (a list, a form, a status page): make it a **page of the
  website**. No Docker, no Caddy. Follow
  [Add a project to `/core`](../src/core/README.md#add-a-project-to-core) and stop reading here.
- **Its own program** (other language, own repo, own database, like Tracker): make it a **framed app**.
  The guide has two sections: [the website's side](#section-1-the-websites-side) and
  [the app's side](#section-2-the-apps-side-an-external-c-app).
- **Not sure?** Start with a page. It's the easier one.

## How a framed app works

- You click Notes, and the website opens `/core/notes`: an empty page with a frame (iframe) in it.
- The frame loads `/core/notes/app/`. **Caddy** first asks the website "may this person in?".
- If yes, Caddy passes the request to your app, together with the user's name.
- So your app needs **no login of its own**.
- The app is its **own Docker group**, started from its own folder. It meets Caddy on the shared Docker
  network `astrid-core-apps`. The website doesn't build or start it, and keeps running without it.

# Section 1: the website's side

- [ ] The app itself has to be ready first: [section 2](#section-2-the-apps-side-an-external-c-app).

## Step 1: add it to the website

- [ ] **`src/core/modules.ts`**: add a line under Tracker. No `allow` means only admins see it.

  ```ts
  { label: "Notes", href: "/core/notes", app: true },
  ```

- [ ] **Icon** (optional): [step 1 here](../src/core/README.md#add-a-project-to-core), then add
      `icon: "notes"` to that line.
- [ ] **Page**: copy the folder `src/app/(core)/core/tracker` to `src/app/(core)/core/notes`. In its
      `page.tsx`, change `tracker` to `notes` and `Tracker` to `Notes` in all places. The name is what
      the "Notes is currently out of service" box says.
- [ ] **`Caddyfile`**: copy the whole `handle /core/tracker/app/* { ... }` block, paste it below the
      original, and change three things:

  | Tracker | Notes |
  |---|---|
  | `handle /core/tracker/app/*` | `handle /core/notes/app/*` |
  | `uri /core/gate/tracker` | `uri /core/gate/notes` |
  | `reverse_proxy tracker-web:8080` | `reverse_proxy notes-web:8080` |

  Leave the other lines as they are. [`TRACKER.md`, section 9](TRACKER.md#9-lessons-from-building-it-10-dec-2026)
  explains why they're there.

## Step 2: start it

- [ ] Stop `npm run dev` if it's running. It uses the same port, and without Caddy the frame stays
      broken.
- [ ] In the app's folder, start the app:

  ```powershell
  docker compose up --build -d
  ```

- [ ] In the website folder, rebuild the website, because it got a new page:

  ```powershell
  docker compose -f compose.yaml -f compose.local.yaml up --build -d
  ```

- [ ] Restart Caddy. It only reads the `Caddyfile` when it starts:

  ```powershell
  docker compose restart caddy
  ```

## Step 3: check it

- [ ] Signed in as admin: `http://localhost:3000/core/notes/app/health` answers `ok`
      ([what this address is for](#the-health-address)).
- [ ] Signed in as admin: Notes is in the sidebar and opens in the frame.
- [ ] In a private window, `http://localhost:3000/core/notes/app/` sends you to `/login`.
- [ ] Signed in as someone who may not see it: `/core/notes` and `/core/notes/app/` both give a 404.

| Problem | Look at |
|---|---|
| "Notes is currently out of service" | `/core/notes/app/health` has to answer 200. Open it in the browser: 502 = the app isn't running, isn't on port 8080, isn't on the `astrid-core-apps` network or has another name than `notes-web`; 403 = not the same `CORE_APP_SECRET`; 404 = no `/health` in the app, or the name after `/core/gate/` in the `Caddyfile` |
| 404 in the frame | `app: true` in `modules.ts`, or the name after `/core/gate/` in the `Caddyfile` |
| 403 in the frame | The app and Caddy don't have the same `CORE_APP_SECRET` |
| Page loads without styles or scripts | The app doesn't use the `/core/notes/app/` prefix |
| Frame is white | `color-scheme: dark` is missing in the app's CSS (the design kit sets it) |

# Section 2: the app's side (an external C# app)

This is what the app's own repo needs. The code is for a **Blazor Web App** (server mode) on .NET 11,
like Tracker.

## What the website expects from any app

- It's a **web app**. A WPF, MAUI or console app can't be shown in the frame; it needs a web version.
- It listens on port `8080`, over plain HTTP.
- It lives under `/core/notes/app/`. Caddy passes on the full path.
- It answers **200** at `/core/notes/app/health` when it's usable, and 503 when a part it needs (its API,
  its database) is missing. Anything but 200 shows "Notes is currently out of service".
- It answers **403** if the header `X-Core-Secret` isn't the same as `CORE_APP_SECRET`.
- It reads the user's name from the header `X-Core-User`, and has no login of its own.
- It may be framed by its own site (`frame-ancestors 'self'`). Blazor's server mode already sends this.
- It tells the website you're still active, or you get signed out after 30 minutes.

## The `/health` address

Every connected app needs one. Before the website shows the frame, it asks `/core/notes/app/health`
whether the app is usable (`src/core/ui/AppFrame.tsx`):

| Answer | What you see |
|---|---|
| 200 | The app in its frame |
| Anything else, or no answer within 5 seconds | "Notes is currently out of service" |

While the box is showing, the website asks again every 10 seconds, so the frame comes back by itself.

- **Simple app:** one line, already part of `Program.cs` in step 2.

  ```csharp
  app.MapGet("/health", () => "ok");
  ```

- **App with a database:** use this instead, so a broken database counts as out of service too
  (`NotesDbContext` is your EF Core context):

  ```csharp
  app.MapGet("/health", async (NotesDbContext db) => await db.Database.CanConnectAsync()
      ? Results.Text("ok")
      : Results.Text("The database is not available", statusCode: 503));
  ```

- **App with its own API**, like Tracker: the web part's `/health` asks the API's `/health` and answers
  503 if that fails. See `Program.cs` in `Tracker.Web` and `Tracker.Api`.

Write only `/health` in the code: `UsePathBase` takes care of the `/core/notes/app` in front. Keep
private data out of the answer.

## Step 1: create the project

- [ ] Skip this if you already have one:

  ```powershell
  dotnet new blazor -n Notes -int Server --empty
  ```

## Step 2: `Program.cs`

- [ ] Use this as the whole file, then add your own services. In an existing app, add the parts you're
      missing and keep the order.

  ```csharp
  using System.Security.Claims;
  using Microsoft.AspNetCore.DataProtection;
  using Notes.Components;

  var builder = WebApplication.CreateBuilder(args);
  builder.Services.AddRazorComponents().AddInteractiveServerComponents();
  builder.Services.AddCascadingAuthenticationState(); // lets pages ask who the user is

  // Keys that sign forms and the live connection. Kept in a volume, so they survive a restart.
  var keysDir = builder.Configuration["KEYS_DIR"];
  if (!string.IsNullOrEmpty(keysDir))
      builder.Services.AddDataProtection().SetApplicationName("Notes")
          .PersistKeysToFileSystem(new DirectoryInfo(keysDir));

  var app = builder.Build();

  // No secret is only OK on your own PC. In Docker the app refuses to start without one.
  var secret = app.Configuration["CORE_APP_SECRET"];
  if (string.IsNullOrEmpty(secret) && !app.Environment.IsDevelopment())
      throw new InvalidOperationException("CORE_APP_SECRET is not set");

  // Inside the website the app lives under /core/notes/app. On your PC this stays empty.
  app.UsePathBase(app.Configuration["APP_PATH_BASE"] ?? "");
  app.UseRouting(); // has to come after UsePathBase

  app.Use(async (context, next) =>
  {
      var user = "paul"; // on your PC, without the website
      if (!string.IsNullOrEmpty(secret))
      {
          user = context.Request.Headers["X-Core-User"].ToString();
          if (context.Request.Headers["X-Core-Secret"] != secret || user == "")
          {
              context.Response.StatusCode = 403;
              return;
          }
      }
      context.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, user)], "Core"));
      await next();
  });

  app.UseAntiforgery();
  app.MapGet("/health", () => "ok"); // the website asks this before it shows the frame
  app.MapStaticAssets();
  app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
  app.Run();
  ```

- [ ] Remove `UseHttpsRedirection()` and `UseHsts()` if they're there. Cloudflare handles HTTPS.

## Step 3: `Components/App.razor`

- [ ] Keep `<BasePath />` in the `<head>`. It writes the `/core/notes/app/` prefix for you. (An older
      project has `<base href="/" />` there: replace it.)
- [ ] Load the design kit, above `<HeadOutlet />`:

  ```html
  <link rel="stylesheet" href="/materials/design-kit/astrid-core.css" />
  ```

- [ ] Let the website's background show through: `<body class="ac ac--framed">`.
- [ ] Load the activity script, below the `blazor.web.js` line:

  ```html
  <script src="@Assets["core-activity.js"]"></script>
  ```

- [ ] Write your own links **without** a leading slash: `href="settings"`, not `href="/settings"`.

## Step 4: `wwwroot/core-activity.js`

- [ ] Create it with this content:

  ```js
  let last = 0;
  for (const e of ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"])
    addEventListener(e, () => {
      if (parent === window || Date.now() - last < 60_000) return; // once a minute is enough
      last = Date.now();
      parent.postMessage({ type: "core:activity" }, location.origin);
    }, { passive: true });
  ```

## Step 5: show the user's name

- [ ] Add this line to `Components/_Imports.razor`:

  ```razor
  @using Microsoft.AspNetCore.Components.Authorization
  ```

- [ ] In a page, for example `Components/Pages/Home.razor`:

  ```razor
  @page "/"
  @rendermode InteractiveServer

  <h1>Hi @name</h1>

  @code {
      [CascadingParameter] private Task<AuthenticationState> Auth { get; set; } = default!;
      private string? name;

      protected override async Task OnInitializedAsync() => name = (await Auth).User.Identity?.Name;
  }
  ```

- [ ] Saving data per person? Store this name (or an id that belongs to it) with every entry.

## Step 6: `Dockerfile`

- [ ] In the project folder, next to `Notes.csproj`:

  ```dockerfile
  FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
  WORKDIR /src
  COPY . .
  RUN dotnet publish Notes.csproj -c Release -o /out

  FROM mcr.microsoft.com/dotnet/aspnet:11.0
  WORKDIR /app
  # The only folder the app may write to. It has to belong to the app's user.
  RUN mkdir -p /data/keys && chown -R $APP_UID /data
  COPY --from=build /out .
  ENV ASPNETCORE_HTTP_PORTS=8080
  USER $APP_UID
  ENTRYPOINT ["dotnet", "Notes.dll"]
  ```

- [ ] Next to it, a `.dockerignore` with three lines: `bin/`, `obj/` and `.env`.

## Step 7: `compose.yaml` and `.env`

- [ ] Next to the `Dockerfile`, a `compose.yaml`. It makes the app its own Docker group:

  ```yaml
  name: notes

  services:
    notes-web:
      build: .
      environment:
        CORE_APP_SECRET: ${CORE_APP_SECRET:?set CORE_APP_SECRET in .env}
        APP_PATH_BASE: /core/notes/app
        KEYS_DIR: /data/keys
      volumes:
        - notes-data:/data      # keys, and your database file if you have one
      networks: [default, apps]
      read_only: true
      tmpfs: [/tmp]
      cap_drop: [ALL]
      security_opt: ["no-new-privileges:true"]
      restart: unless-stopped

  networks:
    apps:
      name: astrid-core-apps    # shared with the website's Caddy
      external: true            # already exists, this group only joins it

  volumes:
    notes-data:
  ```

- [ ] Next to it, a `.env` with `CORE_APP_SECRET=` and the same value as in the website's `.env`.
      Add `.env` to `.gitignore` and `.dockerignore`.
- [ ] Keep the service name `notes-web`. All apps share the network, so every name on it has to be
      different. Never call it just `web`: that's the website's name, and Caddy could send the
      website's requests to your app.
- [ ] Only the container that Caddy talks to joins `apps`. An API or a database container leaves out the
      `networks:` line, so it stays private to the group.
- [ ] Leave out `ports:`. Only Caddy should be able to reach the app.
- [ ] A SQLite file goes in `/data`, for example `Data Source=/data/notes.db`. Everything outside
      `/data` and `/tmp` is read-only.

## Step 8: try it alone first

- [ ] Run `dotnet run` in the project folder. You're "paul", and there's no website, secret or prefix.
      The design kit is missing here, because it comes from the website.
- [ ] Works? Continue with [section 1](#section-1-the-websites-side).

# Background

## Good to know

- **Only connect apps you trust.** The app shares the website's address, so its code could act as you
  in `/core`, and it receives your login cookie.
- **Back up its data too.** Each app has its own Docker volume (`notes_notes-data`).

## Why this way and not another?

Checked in December 2026. The current way stays, because the alternatives move the work elsewhere:

| Other way | Why not |
|---|---|
| Own address per app (`notes.astridcore.dev`) | The app wouldn't need the path prefix. But the login cookie would have to work across addresses, and each app needs its own DNS and tunnel entry |
| Next.js passes the requests on, without Caddy | One program less. But live connections (WebSockets, which Blazor needs) are harder, and the website's security headers get in the way |
| Every app has its own login | Nothing to connect, but several passwords and several places to get security wrong |
