# Core: how the private side works

> Learning note, written with the code. Each section says **what** it is, **why** it's done
> this way, and **what the alternatives were**. Setting up the Pi is in [`PI-HANDOFF.md`](PI-HANDOFF.md),
> Tracker in [`TRACKER.md`](TRACKER.md).

| You want to know | Section |
| --- | --- |
| How a login works, passwords, users | [2](#2-login--password-check--session), [3](#3-the-login-flow-srcappcorelogin--srccorelogin) |
| Two-factor, lost phone, trusted devices | [4](#4-two-factor-totp) |
| What stops an attacker | [5](#5-rate-limit-srccoreserverratelimitts), [6](#6-protecting-core-two-locks), [12](#12-phase-2-hardening) |
| Who sees which page, the `core:*` commands | [7](#7-the-sidebar-and-who-sees-what-srccoremodulests) |
| Database and secrets | [8](#8-sqlite-datacoredb), [9](#9-secrets-env) |
| Docker and the tunnel | [10](#10-docker), [11](#11-cloudflare-tunnel-phase-3-when-the-pi-is-here) |
| What's done and what comes next | [Status](#status) |

---

## The big picture

```
Browser ──HTTPS──▶ Cloudflare ──tunnel──▶ cloudflared ──▶ caddy ──▶ web (Next.js server) ──▶ SQLite file
                   (TLS, DNS)             └──────────── docker compose on the Pi ───────────┘ (/data/core.db)
```

- **Public page (`/`)**: rendered per request since phase 2 (each view gets a fresh CSP nonce, section 12a). Its content is the same for everyone.
- **`/login`**: rendered per request (it checks whether you're already signed in).
- **`/core/*`**: rendered per request, *only* after the session is verified.

---

## 1. Static export → standalone server

**What changed:** `next.config.ts` went from `output: "export"` to `output: "standalone"`.

- `export` = `next build` writes plain HTML/JS/CSS files. Any web server (or Cloudflare Pages) can hand them out. No code runs on the server, so nothing can check a password.
- `standalone` = `next build` writes `.next/standalone/server.js`, a small Node.js program plus only the `node_modules` it needs. It answers every request and can say "no session → no page".

**Why not keep static and hide `/core` with JavaScript?** Static files are public: anyone can download them. A check in the browser can be skipped with DevTools. The rule in PRODUCT.md ("nothing private is served before a valid login, checked server-side") needs a server.

**Cost:** `wrangler.jsonc` (the old Cloudflare deploy of `./out`) no longer works with this setup, because `next build` doesn't write `./out` any more. It goes away when the Pi takes over (phase 4).

---

## 2. Login = password check + session

1. You submit the password. The server compares it to the **hash** stored in SQLite.
   A hash is a one-way function: easy to compute from the password, practically impossible to reverse. Better Auth uses **scrypt**, which is deliberately slow and memory-heavy, so guessing billions of passwords is expensive.
2. If it matches, the server creates a **session**: a random token saved in the database, and sent to the browser as a cookie.
3. Every later request carries the cookie. The server looks the token up: valid and not expired → it's you.
4. **Sign out** deletes the session row, so the cookie becomes worthless even if someone copied it.

The cookie (`__Secure-core.session_token`):

| Flag | What it does |
| --- | --- |
| `HttpOnly` | JavaScript in the page can't read it, so an injected script can't steal it |
| `Secure` | Only sent over HTTPS (browsers make an exception for `localhost`) |
| `SameSite=Lax` | Other sites can't make your browser send it with form posts/background requests. `Lax` still sends it when you click a normal link to the site |
| `__Secure-` prefix | The browser refuses the cookie unless it's set over HTTPS with `Secure` |

Lifetime: **30-minute idle timeout.** Each use of `/core` pushes the expiry 30 min forward (at most once a minute, in `proxy.ts`). While you're on a page, `IdleGuard` (client) pings the server every few minutes if you move the mouse or type, and after 30 min of no activity at all it signs you out and shows `/login`, so private content doesn't stay on screen. Logging back in is quick: on a trusted device it's just the password.

**Why Better Auth (`src/core/server/auth.ts`)?** Hashing, token generation, cookie signing and TOTP are classic places for subtle bugs. Better Auth is a maintained open-source library for exactly that, and it stores everything in *our* database (no third-party login service). What we write ourselves is the readable part: the login flow, the rate limit, the route protection.
- *Alternatives:* Auth.js (mostly about "Sign in with Google/GitHub"), Lucia (no longer a library, now a tutorial), fully hand-written (great to learn, risky to run), Cloudflare Access (works, but you'd log in on Cloudflare's page instead of your own lock screen).

**Why no sign-up?** `disableSignUp: true`. Accounts are created by an admin, with `npm run core:add <name>` or on the Accounts page (section 7), so there's no registration form to attack.

### Password-only, several users (`src/core/server/users.ts`)

The login has no username field: **the password decides who you are.**
- Every user has their own salted scrypt hash, as usual. On login the server checks the typed password against **every** user's hash (all of them, no early stop, so the timing doesn't hint at anything). The match tells it which user you are.
- Cost: one scrypt check per user per login, a few ms each. Fine for a handful of accounts.
- **Passwords can't be read back.** Only the one-way hash is stored, so not even you (with the database file) can see a password. If someone forgets theirs, set a new one with `core:password <name>` (Enter generates one and shows it once).
- User **names are unique** too, ignoring upper/lower case (a unique index on `user.name`, created by the scripts). The `core:` scripts find users by name.
- Passwords must be **unique**. `core:add` and `core:password` refuse a password that already belongs to someone else. That message appears on your terminal and, for an admin who entered a 2FA code, on the Accounts page. Never at the login.
- Trade-off: a guessed password can now hit *any* user, so with 5 users guessing is ~5× easier. Covered by the rate limit and the minimum length.
- **Minimum length: 16 characters, or 8 once the user has 2FA on.** Without 2FA the password is the only lock, so it has to be long. With 2FA, a guessed password still needs the code from the phone, so a shorter one is OK. New accounts have no 2FA yet and start with 16; after turning it on, set a shorter one with `core:password <name>`.
  - *Exception to know about:* on a device you trusted, the password alone is enough for 30 days. A short password is the only lock there, so only trust your own devices.
  - Turning 2FA off (`core:reset-2fa`) always asks for a new password with 16 characters. The script can't check whether the old one was long enough, because a hash doesn't show the length.
- Better Auth itself still needs an email per user, so each user gets an internal one (`<name>@users.astridcore.internal`) that's never shown.

**Why no `/api/auth` route?** Better Auth normally exposes HTTP endpoints. We don't mount them. The browser can only reach the login through our two server actions, so our rate limit can't be bypassed, and there's less surface to attack. (Try it: `POST /api/auth/sign-in/email` → 404.)

---

## 3. The login flow (`src/app/(core)/login/ + src/core/login/`)

- `LoginForm.tsx` (client): the same boxed field + arrow as before. It calls **server actions**: functions marked `"use server"` that run on the server, but are called like a normal function from the form. Next handles the request behind the scenes and checks the request's `Origin`, which blocks cross-site form posts (CSRF).
- `actions.ts` (server):
  - `submitPassword`: rate-limit check → find the user whose hash matches → `auth.api.signInEmail` → go to `/core` (or the page you wanted, see below), or to step 2 if that user has 2FA on (and this device isn't trusted).
  - `submitCode`: rate-limit check → `auth.api.verifyTOTP` (with "trust this device" if ticked) → the same.
- Every failure answers **"Access denied."**: same text for wrong password, missing account, anything. An attacker learns nothing from the error.
- The page never shows any account name: the form is just one password field.

### Back to the page you wanted (`src/core/login/next.ts`)

Open `/core/security` signed out, and you land on `/login?next=%2Fcore%2Fsecurity`. After the login (with or without a code, or right away if you're already signed in) you're on `/core/security` instead of `/core`.

- **Why:** some links only make sense with their full address, like Tracker's "Connect this device?" page with its one-time code. Without this you'd end up on `/core` and have to find the page again.
- **Where the address comes from:** `proxy.ts` knows it. For a page of an app, Caddy asks `/core/gate/<app>` instead, and puts the address the browser wanted in `X-Forwarded-Uri`.
- **The risk is an "open redirect":** anyone can send you a link like `/login?next=https://evil.example`, and after a real login you'd be on a fake page. So `safeNext()` checks the target on the server, again right before every redirect. Only a normal path under `/core/` on this site is accepted, not the gate and not an app's API. Everything else goes to `/core`.
- **Why the form opens the page itself:** after a server action, Next fetches the next page from itself first. An app's page only exists behind Caddy, so Next would show its own 404. The action therefore returns the checked address, and the form loads it like a normal link.

---

## 4. Two-factor (TOTP)

**TOTP** = Time-based One-Time Password (RFC 6238).
- On setup, the server creates a random **secret** and shows it as a QR code. Your authenticator app stores it.
- Every 30 seconds, both sides compute `HMAC(secret, current 30s window)` → a 6-digit code. Same secret + same time = same code. No network needed.
- So logging in needs something you **know** (password) and something you **have** (the phone).

Setup lives in **Core → Security** (`src/app/(core)/core/security/`): confirm password → scan QR → enter one code to prove the app works → 2FA is on. You also get 10 **backup codes** (one use each) in case the phone is lost: type one into the "Enter Code" box instead of the 6 digits. "Download as .md" saves them as a Markdown checklist (built in the browser, the codes aren't sent again). Put them in your password manager. Phone *and* backup codes gone: `npm run core:reset-2fa <name>` turns 2FA off for that user (removes the secret, backup codes and trusted devices, sets a new password with at least 16 characters, signs them out, notes it in the activity log); they set it up again after the next login.

After the password step, Better Auth sets a short-lived (10 min) cookie that only allows the code step. Without a valid code, `/core` stays closed (tested).

**Trust this device (30 days):** the code step has a checkbox (on by default). Ticked, Better Auth sets a signed cookie on that browser, and for 30 days the password alone is enough there. A new browser, a cleared cookie, or after 30 days → the code is asked again. Each user sets up their own 2FA; the app shows the entry as "Astrid-Core: <name>".

---

## 5. Rate limit (`src/core/server/rateLimit.ts`)

- Per IP: 5 failures in 15 min → that IP waits.
- Global: 30 failures in 15 min from anywhere → the login pauses for everyone (so a botnet with many IPs can't brute-force the one account).
- A successful login clears your IP's counter.
- Kept in memory: fine for one server process. Restarting the container resets it (acceptable here).
- The IP comes from `cf-connecting-ip`, the header Cloudflare Tunnel adds. That's safe to trust because the web container is only reachable *through* the tunnel (see Docker below).

---

## 6. Protecting `/core`: two locks

| | Where | What it checks | Why |
| --- | --- | --- | --- |
| Lock 1 | `src/proxy.ts` (Next 16's new name for `middleware.ts`) | No cookie → `/login` (with the address you wanted). Cookie → look the session up; expired → `/login`; valid → extend it (idle timeout) | Runs before any page code, and it's the one place that may refresh the cookie |
| Lock 2 | `requireSession()` in `src/core/server/session.ts` | Is the session **valid** in the database? | The real check. Called by the `/core` layout, every page and every action |

Why both, and why each page too? In the App Router, layout and page render **in parallel**, so a check only in the layout doesn't stop the page's code from running. And proxy matchers are easy to get wrong (a new route outside `/core`, a typo). Rule of thumb: **check where the data is read.** Pages read the session without refreshing it, because pages can't set cookies; refreshing happens in the proxy and in server actions.

---

## 7. The sidebar and who sees what (`src/core/modules.ts`)

The sidebar is data, not hand-written markup:

```ts
{ id: "projects", label: "Projects", items: [
  { label: "Notes", href: "/core/notes", icon: "notes", allow: ["kitty"] },
] }
```

- A **group** = one expandable section (base-ui `Collapsible`: handles `aria-expanded`, keyboard and the height animation). A group only shows if the user may see at least one of its items.
- An **item** with `href` = a page under `src/app/(core)/core/...`. An item with `planned: true` shows as a dimmed "soon" slot.
- **`allow`** = who may see the item: a role (`"admin"`, `"member"`) or a user name (`"kitty"`). **No `allow` = admins only**, so a new page is private until you open it up. Admins always see everything.

**Roles:** every user has one, stored in the `user` table (`role` column). New users are `member`.

```bash
npm run core:setup                  # create/update the database tables (safe to re-run)
npm run core:add paul admin         # new user (asks for a password, Enter = generate one)
npm run core:password paul          # new password for a user, signs them out everywhere (min 16 characters, 8 with 2FA on)
npm run core:role kitty admin       # change a user's role (admin | member)
npm run core:lock kitty             # lock an account: signed out everywhere, no new logins, apps stop syncing
npm run core:unlock kitty           # undo that; the user's apps have to be connected again
npm run core:delete kitty           # delete a user and their data in connected apps (only in Docker, asks for the name again)
npm run core:reset-2fa paul         # turn 2FA off after a lost phone (asks for the name again and a new password)
npm run core:users                  # list users: id, name, role, 2FA, locked or not
```

Why no dashes (`--role`)? npm reads options that start with `-` itself before the script sees them, so plain words are passed through more reliably.

**`core:delete` also deletes the user's data in the connected apps.** Tracker has its own database, so the script asks Tracker to do it, and deletes the account only after Tracker has confirmed. No answer, or the wrong one: the account stays, the script says why, and you can run it again. Better a user too many than data nobody can find any more. It only works in Docker (`docker compose run --rm setup npm run core:delete kitty`), and while the website is running, because the request goes through its Caddy (port 8081, below). The exact request: [`CONNECT-AN-APP.md`](CONNECT-AN-APP.md#deleting-a-user).

### Accounts page (`/core/admin`) and the shared rules

Admins can do the same in the browser, under **Admin → Accounts**. Both ways call the same functions in `src/core/server/accounts.ts`, so the rules can't drift apart. The page's own code is in `src/core/admin/`.

- **Every change needs a code from your authenticator app** (`src/core/server/stepUp.ts`). Someone who gets hold of an open session, or a connected app that misbehaves (it shares the website's address), can then look but not change anything. So an admin without 2FA only sees the list. After 5 wrong codes in 15 minutes it stops: Better Auth only counts wrong codes during a login, so we count them here. The same code works again until it runs out, so two quick changes don't make you wait.
- **One action for all changes** (`changeAccount`), so none can miss a check: signed in and admin, code, then the rules. What the page hides is only hidden; the server doesn't trust anything in the form.
- **The last admin who can sign in** can't be locked, demoted or deleted, here or on the command line.
- **Your own account:** a new password and a 2FA reset work and sign you out. Lock, role and delete don't: another admin or the command line does that.
- **Generated passwords** are shown once and stored nowhere, not in the log either.
- **`core:setup` is not on the page.** It prepares the database for a new version, so it has to run *before* that version starts.
- Locked out completely (lost phone, no other admin)? The commands always work, they need no login.

**What a lock does** (`lockAccount`): it marks the account (`user.lockedAt`), and deletes its sessions, trusted devices and half-finished logins, all in one transaction. From then on no session can be created for it: the check sits in `databaseHooks` in `auth.ts`, the one place every login passes, also one that's waiting for its 2FA code. The login says "Access denied." like for a wrong password; the log says `account locked`.

**Connected apps after a lock.** Tracker on the desktop has its own login and doesn't pass the gate, so it asks the website whether the account may still use it, at most once a minute (`src/app/internal/app-access/`). An app that's offline finds out when it's back online. The answer also holds a time, `devicesValidFrom`: app logins from before it don't count any more. A lock, a new password and a 2FA reset set it to now, so afterwards the app has to be connected again. The request: [`CONNECT-AN-APP.md`](CONNECT-AN-APP.md#may-this-account-still-use-the-app).

**The internal door (Caddy, port 8081).** Website and apps talk to each other through a second port of Caddy that only containers can reach. *Why not put the website on the apps' network?* Then every app could reach it past Caddy and fake the visitor's address, which the login's rate limit relies on. Caddy is on both networks anyway and passes on exactly two requests per app. The caller has to send the app's secret itself.

Better Auth itself accepts none of these fields from outside (`input: false` in auth.ts).

**Two checks again:** the layout only *shows* the links you may use (`groupsFor`). The real check is `requireAccess("/core/...")` at the top of every page: no access → **404**, the same answer as for a page that doesn't exist, so a member can't even tell which admin pages exist.

- **`icon`** = the item's own icon, a name from `src/core/ui/icons.tsx`. Items with an icon stay in the collapsed sidebar (the rail) as one icon each, under their group's icon (Projects: Astrid, Tracker). Items without one fold away there.

**To add a project:** step by step, with the exact files and lines, in [`src/core/README.md`](../src/core/README.md#add-a-project-to-core). Short version: an icon path in `icons.tsx`, an item with `href: "/core/<name>"`, `icon` and an `allow` list in `modules.ts`, and `src/app/(core)/core/<name>/page.tsx` starting with `await requireAccess("/core/<name>")`.

---

## 8. SQLite (`data/core.db`)

A whole database in **one file**, no database server. Tables (created by `npm run core:setup`): `user` (incl. `role`), `account` (holds the password hash), `session`, `verification`, `twoFactor` (holds the TOTP secret, encrypted with `BETTER_AUTH_SECRET`).

- Backup = copy the file. Gitignored.
- Starting over with an empty file also starts the user numbers at 1 again. If Tracker keeps its old database, they no longer fit: [`TRACKER.md`](TRACKER.md#a-new-empty-website-database).
- *Alternative:* Postgres: needed for many users/servers, overkill for one user on a Pi.
- **Readable ids** (`advanced.database.generateId: "serial"` in `auth.ts`): every table counts up, so `user` 1 is the first user you added, and `session.userId = 1` means that user at a glance. Ids aren't secrets: nobody can do anything with "user 2". The secret is the session `token`, which stays long and random. Better Auth's default is 32 random characters per id, which is useful for big apps that merge data from several places, but not needed here.
- **A user's id is permanent, and never used twice.** Apps store data under it, so a new user must never get the number of a deleted one. SQLite does exactly that by default: delete user 5, the newest, and the next one is 5 again. The word `AUTOINCREMENT` makes it remember the highest number it ever gave out. Better Auth doesn't add it, and SQLite can't add it to an existing table, so `migrate()` in `scripts/lib.ts` copies the `user` table once into one that has it (in one transaction, so it works completely or not at all). It runs with the next `core:` command and prints "user ids are now permanent".
- A database from before this switch (text ids) can't be mixed with the new one. Every `core:` script refuses it with a clear message: rename the old file, run `core:setup`, re-add the users and set up 2FA again.

---

## 9. Secrets (`.env`)

| Variable | What |
| --- | --- |
| `BETTER_AUTH_SECRET` | Key that signs cookies and encrypts the 2FA secret. `openssl rand -base64 32`. Changing it signs everyone out and breaks stored 2FA |
| `BETTER_AUTH_URL` | The site's public address |
| `CORE_DB_PATH` | Where the SQLite file lives |
| `CORE_APP_SECRET` | Tracker's secret, shared between website, Caddy and Tracker, so each side knows who is asking. A second app gets its own ([`TRACKER.md`](TRACKER.md)). Tracker's own `.env` has the same value. `openssl rand -base64 32` |
| `CLOUDFLARE_TUNNEL_TOKEN` | Pi only (phase 3) |

`.env` is gitignored; `.env.example` documents it. Never paste real values into code, commits or chats.

---

## 10. Docker

**Image** = a packaged filesystem: OS basics + Node + the built app. **Container** = a running instance of it. Same image on the PC and the Pi → "works on my machine" problems disappear.

`Dockerfile`, multi-stage (each `FROM` starts fresh, later stages copy only what they need):
1. `deps`: `npm ci` (exact versions from the lockfile).
2. `build`: `next build` → standalone server.
3. `tools`: full `node_modules` + `scripts/`, used once for `core:setup`.
4. `run`: **only** the standalone output. No source, no compilers, no dev tools → small image, little to attack.

Hardening in `compose.yaml` and the image:

| Setting | Effect |
| --- | --- |
| `USER node` | The server doesn't run as root. App files belong to root, so the server can't modify them |
| `read_only: true` | The container's filesystem is read-only; only `/data` (database) and two tmpfs scratch dirs are writable |
| `cap_drop: [ALL]` | Drops all Linux "capabilities" (special kernel privileges). A web server needs none |
| `no-new-privileges` | Nothing inside can gain more rights later (e.g. via setuid binaries) |
| no `ports:` on `web` | On the Pi, nothing on your network can reach the server directly; only Caddy can (`http://web:3000`), and only the tunnel reaches Caddy |
| volume `core-data` | The database survives rebuilds and updates |

Commands:

```bash
docker network create astrid-core-apps                           # once per computer: shared with the apps
docker compose run --rm setup                                    # database tables + list users
docker compose run --rm --build setup                            # the same after a code change: `setup` has its own image, `up --build` doesn't rebuild it
docker compose run --rm setup npm run core:add paul admin   # add user paul (core:password, core:role, core:delete work the same way)
docker compose -f compose.yaml -f compose.local.yaml up --build  # local test: http://localhost:3000
docker compose --profile tunnel up -d                            # on the Pi: web + caddy + tunnel
docker compose logs -f web                                       # watch logs
```

`compose.local.yaml` only publishes Caddy on `127.0.0.1:3000`: your PC's localhost, not the Wi-Fi. It goes through Caddy like the tunnel does, so `/core/tracker` behaves the same as on the Pi.

---

## 11. Cloudflare Tunnel (phase 3, when the Pi is here)

- `cloudflared` opens an **outgoing** connection from the Pi to Cloudflare. Visitors connect to Cloudflare; Cloudflare sends their requests down that existing connection.
- So: **no port forwarding** in the FRITZ!Box, home IP stays hidden, works behind DS-Lite/CGNAT, Cloudflare handles the TLS certificate.
- Trade-off: TLS ends at Cloudflare, so Cloudflare can technically see the traffic. Normal for this setup.
- *Alternatives:* port forwarding + Caddy/Let's Encrypt (needs a public IPv4, opens your router), Tailscale Funnel (similar idea, less control over the domain).

---

## 12. Phase 2: hardening

Phase 1 built the lock. Phase 2 adds three things around it: the browser gets rules (security headers), you get a record (audit log), and the lock gets tested automatically (Playwright).

### 12a. Security headers (`src/core/server/securityHeaders.ts`)

Headers are short lines the server sends *with* every page. The browser reads them and follows them. They cost nothing and they limit the damage if something ever goes wrong elsewhere.

| Header | What it tells the browser | What it protects against |
| --- | --- | --- |
| `Content-Security-Policy` | Which sources scripts, styles, images, fonts and connections may come from | An injected `<script>` (XSS) simply doesn't run |
| `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` | Never show this site inside a frame on another site | Clickjacking: an invisible copy of `/login` over a fake button |
| `X-Content-Type-Options: nosniff` | Trust the declared file type, don't guess | A text upload being run as a script |
| `Referrer-Policy: strict-origin-when-cross-origin` | Links to other sites only see `astridcore.dev`, not the full path | Leaking `/core/...` paths to GitHub/LinkedIn |
| `Permissions-Policy` | Camera, microphone, location, payment, USB: off | Injected code asking for them |
| `Cross-Origin-Opener-Policy: same-origin` | Pages opened from here can't reach back into this window | Tab-nabbing tricks |
| `Strict-Transport-Security` (HSTS) | Only ever use HTTPS for this domain, for a year | Someone downgrading you to plain HTTP on public Wi-Fi |

HSTS and `upgrade-insecure-requests` are only sent when `BETTER_AUTH_URL` starts with `https://`. On `http://localhost` they would only get in the way.

**The CSP and the nonce.** The strict part is `script-src 'self' 'nonce-…' 'strict-dynamic'`. A *nonce* is a random value that `src/proxy.ts` makes **new for every page view**. Next.js stamps it onto its own `<script>` tags. The browser runs a script only if it carries that exact value. An attacker who manages to inject HTML can't know the nonce, so their script is refused. The one inline script of our own (the power-on arm in `src/app/layout.tsx`) reads the nonce and carries it too.

- *Cost:* a nonce must be fresh per request, so the public page is now rendered per request instead of once at build time. On the Pi that's a few milliseconds and nobody will notice. Cloudflare can't cache the HTML any more, but it still caches `/_next/static/*` (the heavy part).
- *Styles:* `style-src` allows `'unsafe-inline'`, because the stage and panels set many `style={{…}}` values. CSS can't run code, so that's the usual compromise.
- *Dev mode* additionally allows `eval` (React's error overlay needs it) and the hot-reload websocket.
- *Alternatives:* a CSP with `'unsafe-inline'` scripts (keeps the page static, but then the CSP barely stops XSS), or hashes/SRI (experimental in Next 16, and Next's inline scripts change per page).

**TLS versions (1.0/1.1 off)** are not set here. TLS ends at Cloudflare, so it's a dashboard switch: SSL/TLS → Edge Certificates → Minimum TLS Version 1.2, TLS 1.3 on ([`PI-HANDOFF.md`](PI-HANDOFF.md), step 8). The tunnel between the Pi and Cloudflare always uses TLS 1.3 anyway.

### 12b. Audit log (`src/core/server/audit.ts`)

A table `audit_log` in the same SQLite file. One row per event: time, event, user (if known), IP, location (country code + city), browser (user agent, cut to 200 characters), and a short detail.

| Event | When |
| --- | --- |
| `login` | Fully signed in. Detail: `password only`, `trusted device`, `totp`, `backup code`, `device trusted` |
| `password_ok` | Right password, waiting for the 2FA code |
| `password_fail` | Wrong password (no user, because a wrong password belongs to nobody), or the right one of a locked account (`account locked`) |
| `code_fail` | Wrong 2FA or backup code |
| `locked_out` | The rate limit stopped an attempt |
| `logout`, `2fa_on` | Signing out, turning 2FA on |
| `2fa_reset` | 2FA turned off by an admin or with `core:reset-2fa` |
| `account_add`, `_password`, `_role`, `_lock`, `_unlock`, `_delete` | An account was changed. `by <name>` = the admin who did it on the Accounts page; "command line" = a `core:` command |
| `account_delete_failed` | A connected app didn't confirm, so the account stayed |

- **Shown on `/core/security`, to admins only** (Paul, Dec 2026). It lists every account's logins and failed attempts, so you can spot someone guessing; members don't see the panel. 15 rows per page, newest first (`← newer` / `older →`, the page number is in the address: `?page=2`).
- **Location, "Deutschland, Frankfurt am Main".** Where does it come from? Not from a lookup service we call: Cloudflare already knows roughly where each visitor's IP is (it has its own IP-location database) and can pass that along as request headers. `cf-ipcountry` (a two-letter code like `DE`) comes with IP geolocation, which is on by default. The city (`cf-ipcity`) needs one switch in the Cloudflare dashboard: **Rules → Settings → Managed Transforms → "Add visitor location headers"**. The app stores the country code and city when the event happens (an IP's location can change later), and the page turns the code into the German name with the browser-standard `Intl.DisplayNames` (`DE` → `Deutschland`). Why this way: no extra account or database file to keep updated, no data sent anywhere new, and only country + city are kept (Cloudflare also offers coordinates and postal code; we ignore them). IP locations are approximate: a mobile network or VPN can show a city far away. On `npm run dev` there is no Cloudflare in front, so the column shows `-`.
- **Never stored:** passwords, codes, anything typed in the form.
- **Kept 180 days**, then deleted (checked now and then while writing new rows).
- The table creates itself on first use (`CREATE TABLE IF NOT EXISTS`), so `core:setup` doesn't change.
- A failing log write is printed to the server console and otherwise ignored: the log must never block a login.
- *Why SQLite and not a log file?* It's already there, it's backed up together with the accounts, and the Security page can query it.

### 12c. Tests for the gate (`tests/core/`)

`npm run test:core` builds the site, then Playwright starts it on port 3100 with a **throwaway database** in the system temp folder and two test users (`tests/core/users.ts`). Your `data/core.db` and the dev server on :3000 are never touched.

What the 15 tests in `gate.spec.ts` check, in order:
1. Security headers on `/` and `/login`, with a new nonce on every request.
2. The public page and `/login` load under the CSP without a single violation (the 3D stage reaches `ready`).
3. Logged out, every `/core` path (even a made-up one) goes to `/login`, which remembers the page.
4. A forged session cookie goes to `/login`.
5. A wrong password gets only "Access denied.".
6. A member signs in, gets a 404 on `/core/system`, and sees no login activity on `/core/security`.
7. After the login you're on the page you wanted; other sites and closed paths in `?next=` lead to `/core`.
8. The same when the address is changed inside the form.
9. The admin turns on 2FA (the test computes the 6-digit code itself, `tests/core/totp.ts`).
10. After that, the password alone only reaches the code step, a half-finished login doesn't open `/core`, and a wrong code is denied.
11. The right code gets in, and the log shows all the events above.
12. A backup code works once (and 2FA keeps the wanted page), the second time it's denied.
13. A password with 8 characters is refused without 2FA and works with it; 7 characters or someone else's password never.
14. `core:reset-2fa` refuses a short password. With a long one it turns 2FA off: the new password alone gets in, the old one doesn't, and the log shows the reset.
15. Too many failures lock the login, even for the right password.

`admin.spec.ts` checks the Accounts page and the lock, with its own users: members get a 404 and can't send an admin's request themselves, a wrong code changes nothing and five stop it, a lock ends open sessions and half-finished logins, the last admin is protected, a failed deletion in an app keeps the account, and only the right secret gets an answer about an account.

Two more files need no website: `next.spec.ts` (which addresses the login accepts) and `ids.spec.ts` (an old database is converted without losing anything, ids never come back, `core:delete` keeps the account when an app doesn't answer).

Run it on Windows: `npm run test:core`. Two runs side by side need different ports: `CORE_TEST_PORT=3101`. To test the Docker container instead, start it, add the two test users, and run `CORE_TEST_URL=http://localhost:3000 npx playwright test -c tests/core`.

---

## 13. Apps inside /core: Tracker behind Caddy

Tracker is its own program in its own Docker group, started from its own folder. The website shows it in a frame at `/core/tracker`, so the sidebar, login and 2FA exist only once. **Caddy**, a small web server between the tunnel and everything else, sends each request to the right program, and asks the website's gate before anything reaches Tracker.

How that works, what we learned building it, and the commands: [`TRACKER.md`](TRACKER.md).

---

## Status

| Phase | What | State |
| --- | --- | --- |
| 1 | Server mode, password-only multi-user login + 2FA + trusted devices, `/core` + sidebar, Docker | ✅ done |
| 2 | Security headers + CSP, login audit log, Playwright tests for the gate | ✅ done (section 12) |
| Apps | Caddy in front, Tracker in a frame at `/core/tracker` | ✅ runs in Docker on the PC ([`TRACKER.md`](TRACKER.md)) |
| 3 | Pi setup and tunnel ([`PI-HANDOFF.md`](PI-HANDOFF.md)) | next, when the Pi arrives |
| 4 | Switch `astridcore.dev` to the Pi, remove `wrangler.jsonc` | after 3 |
