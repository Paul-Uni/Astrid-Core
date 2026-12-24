# Pi handoff (phase 3)

Start here when the Raspberry Pi arrives. It says what to do on the Pi step by
step, and what only you (Paul) can do by hand.

None of this has been run on a real Pi yet, so expect a detail or two to differ.

---

## 1. Where we are

The website, the login and Tracker all run in Docker on the PC. How that works
is in [`CORE.md`](CORE.md) and [`TRACKER.md`](TRACKER.md).

**What does not exist yet:** the Pi itself, the Cloudflare Tunnel, the real
`.env` for production, backups, and the Impressum / privacy pages (section 4).

### How the pieces fit together on the Pi

```
visitor ──HTTPS──> Cloudflare ──tunnel (outgoing from the Pi)──> tunnel ──> caddy (:80) ──> web (:3000)
                                                                                              │
                                                                                     core-data volume
                                                                                      └─ /data/core.db
```

- The **web** container is the whole site (public orbit page + `/core`). It has
  no open port. Only Caddy talks to it.
- The **caddy** container hands each request to the website or to Tracker
  (rules in `Caddyfile`). It has no open port either: only the tunnel reaches it.
- The **tunnel** container (`cloudflared`) opens an *outgoing* connection to
  Cloudflare. Your FRITZ!Box needs no port forwarding at all.
- The **setup** container is only started by hand to run the `core:*` scripts
  against the same database.
- The database is one SQLite file in the Docker volume `core-data`. It survives
  rebuilds and updates. Deleting the volume deletes all users.

---

## 2. Step by step on the Pi

Each step says what you do and why. Commands run on the Pi over SSH unless
it says otherwise.

### Step 1. Install the system

1. Flash **Raspberry Pi OS Lite (64-bit)** with Raspberry Pi Imager. In the
   Imager settings set the hostname (e.g. `astrid-pi`), your user, and paste
   your **SSH public key**. Lite = no desktop, less to update and attack.
2. Optional but worth it: boot from a USB SSD. SD cards wear out under a
   database that writes all day.
3. FRITZ!Box: give the Pi a fixed IP ("Diesem Netzwerkgerät immer die gleiche
   IPv4-Adresse zuweisen"), so you always find it at the same address.
4. Log in: `ssh paul@astrid-pi` (or the IP).
5. Turn off password logins for SSH, so only your key works:
   in `/etc/ssh/sshd_config` set `PasswordAuthentication no`, then
   `sudo systemctl restart ssh`. Test a new SSH session *before* closing the old one.
6. Updates, and automatic security updates from now on:
   ```bash
   sudo apt update && sudo apt full-upgrade -y
   sudo apt install -y unattended-upgrades git
   sudo dpkg-reconfigure -plow unattended-upgrades
   ```

### Step 2. Install Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER     # lets you run docker without sudo
# log out and back in, then:
docker version && docker compose version
```

Then create the network that the website and its apps share. The website needs it even without any app:

```bash
docker network create astrid-core-apps
```

The official script installs Docker and the compose plugin for arm64.
No Node.js on the Pi is needed: Node lives inside the image.

### Step 3. Get the code

```bash
sudo mkdir -p /srv/astrid-core && sudo chown $USER /srv/astrid-core
git clone https://github.com/Paul-Uni/Astrid-Core.git /srv/astrid-core
cd /srv/astrid-core
```

If the repo is private by then, use a read-only **deploy key** (GitHub → repo
→ Settings → Deploy keys) instead of your own account.

### Step 4. Write the production `.env`

```bash
cp .env.example .env
chmod 600 .env            # only your user can read it
nano .env
```

| Key | Value on the Pi | Why |
|---|---|---|
| `BETTER_AUTH_SECRET` | a **new** one: `openssl rand -base64 32` | Signs cookies and encrypts the 2FA secrets. Never reuse the one from your PC. Losing it means everyone must set up 2FA again. |
| `BETTER_AUTH_URL` | `https://astridcore.dev` | The public address. Because it starts with `https`, the app also turns on HSTS and secure cookies. |
| `CORE_DB_PATH` | leave as is | compose overrides it with `/data/core.db` anyway. |
| `CORE_APP_SECRET` | a new one: `openssl rand -base64 32` | Caddy sends it to Tracker with every request, so Tracker knows the user name came through the login gate. Tracker's own `.env` needs the same value. |
| `CLOUDFLARE_TUNNEL_TOKEN` | fill in at step 7 | Lets the tunnel container log in to Cloudflare. |

Write `BETTER_AUTH_SECRET` down in your password manager. It is the one value
you cannot recreate.

### Step 5. Build the image on the Pi

```bash
docker compose build
```

This takes a few minutes on a Pi 4/5. It builds for arm64 automatically
because it runs on the Pi. `better-sqlite3` brings a ready-made arm64 binary,
so nothing gets compiled.

### Step 6. Create the database and your user

```bash
docker compose run --rm setup                              # creates the tables
docker compose run --rm setup npm run core:add paul admin  # Enter = generated password, shown once
docker compose run --rm setup npm run core:users           # check
```

All other scripts work the same way (`core:password`, `core:role`,
`core:delete`, `core:reset-2fa`, `core:lock`), see `src/core/README.md`.

Start the site without the tunnel first and check the logs:

```bash
docker compose up -d
docker compose logs -f web      # Ctrl+C to leave
docker compose ps               # "healthy" after ~10 s
```

### Step 7. Cloudflare Tunnel (the "online" moment)

In the Cloudflare dashboard:

1. **Zero Trust → Networks → Tunnels → Create tunnel**, type *Cloudflared*,
   name `astrid-pi`.
2. On the install page choose **Docker**. Do not run the command it shows;
   just copy the long token after `--token` into `CLOUDFLARE_TUNNEL_TOKEN` in `.env`.
3. **Public hostname**: `astridcore.dev`, service **HTTP**, URL **`caddy:80`**.
   (`caddy` is the container's name inside the compose network, not `localhost`.
   Caddy hands each request to the website or to Tracker, see `Caddyfile`.)
4. Optional: `www.astridcore.dev` → same service, plus a Redirect Rule to
   `astridcore.dev`.
5. Remove old DNS records for the domain that point to Cloudflare Pages or an
   IP. The tunnel creates its own CNAME.

Then on the Pi:

```bash
docker compose --profile tunnel up -d
docker compose logs -f tunnel    # look for "Registered tunnel connection"
```

The tunnel status in the dashboard should turn **Healthy**.

### Step 8. Cloudflare settings (by hand, in the dashboard)

- **SSL/TLS → Overview:** mode **Full**.
- **SSL/TLS → Edge Certificates:** Always Use HTTPS **on**, Minimum TLS
  Version **1.2** (switches off TLS 1.0 and 1.1), TLS 1.3 **on**.
- **Rules → Settings → Managed Transforms:** turn on **"Add visitor location
  headers"**. Without it the login activity on `/core/security` shows only the
  country, not the city.

### Step 9. Check it from outside

Use your phone on mobile data, not your WLAN:

1. `https://astridcore.dev` shows the orbit page.
2. `/core` sends you to `/login`.
3. Log in, set up 2FA, save the backup codes `.md` somewhere safe (not in the repo).
4. `/core/security` lists the login with country (and city if step 8 is done).
5. Optional: check the headers at securityheaders.com and TLS at
   ssllabs.com/ssltest.

### Step 10. Backups

Only the databases need backing up. Code is on GitHub, the secret is in your
password manager.

```bash
# copy the database file to the Pi's home folder
mkdir -p ~/backups
docker compose stop web
docker compose run --rm -v ~/backups:/backup setup \
  sh -c 'cp /data/core.db /backup/core-$(date +%F).db'
docker compose start web
```

Stop the website first, as above: while it runs, SQLite keeps the newest changes
in a second file (`core.db-wal`), and a copy of `core.db` alone would miss them.

If Tracker runs on the Pi too, back up its volume (`tracker_tracker-data`) the same way:
it holds everything you tracked, and `core.db` has none of it.

Copy the backups off the Pi from time to time (e.g. `scp` to your PC).

### Step 11. Updates later

```bash
cd /srv/astrid-core
git pull --ff-only
docker compose build
docker compose --profile tunnel up -d    # restarts only what changed
docker image prune -f                    # remove old images
```

Your users and logins stay, because they live in the volume, not the image.

### Step 12. Retire the old hosting

Once the Pi is live: check in the Cloudflare dashboard that the repo is no longer
connected to Pages/Workers, and delete `wrangler.jsonc` from the repo. The Worker
is already removed.

### Step 13. Add Tracker (optional)

The steps above start the website only; until this step, the Tracker page in `/core` says "Tracker is
currently out of service". Tracker is its own Docker group with its own folder:

**Bringing Tracker's data from the PC?** Then bring the website's `core.db` too, or start both empty: a new
website database gives out user numbers that the old Tracker data already uses
([why](TRACKER.md#a-new-empty-website-database)).

1. Clone the Tracker repo next to the website, for example to `/srv/tracker`.
2. In that folder, `cp .env.example .env`, `chmod 600 .env`, and fill in `CORE_APP_SECRET` with the same
   value as in the website's `.env`. For Tracker on the desktop, also set
   `CORE_ACCOUNT_CHECK_URL=http://caddy:8081/app-access/tracker`.
3. Still in that folder:

   ```bash
   docker compose up --build -d
   ```

To update Tracker later, run `git pull --ff-only` and the same command there. The website's update
commands (step 11) stay as they are. What each part does: [`TRACKER.md`](TRACKER.md).

---

## 3. What only you can do

- Buy and flash the Pi, set the fixed IP in the FRITZ!Box.
- Create the SSH key and keep `BETTER_AUTH_SECRET` and the backup codes in
  your password manager.
- Everything in the Cloudflare dashboard (steps 7 and 8).
- Decide on Impressum / Datenschutz (section 4).

A future Claude session can help with every other step, and can review the
Pi's `docker compose logs` if something fails.

---

## 4. Legal pages (Germany), before going live

Not legal advice. For the final text, use a generator (e.g. e-recht24) or ask
someone who knows.

- **Impressum** (§ 5 DDG): whether a personal CV page needs one is disputed;
  having one is the safer choice. The catch is that your home address becomes
  public. Alternatives: an Impressum service or a c/o address.
- **Datenschutzerklärung:** Cloudflare processes visitors' IP addresses (accept
  the data processing agreement in the dashboard), and the login log on
  `/core/security` stores IP and rough location for 180 days. The public page
  sets no cookies, so it needs no cookie banner.
- Both as their own pages (e.g. `/impressum`, `/privacy`), linked in the footer.

---

## 5. Open ideas (not needed to go live)

- **Build the image on GitHub Actions** for arm64 and pull it on the Pi, so
  the Pi never builds. Worth it if builds on the Pi feel slow.
- **Uptime check** from outside (e.g. UptimeRobot) and, later, the telemetry
  panel on the orbit page showing "Pi online".
- **Astrid chat module** in `/core` (talks to your local agent) and **file
  access** module. Both are new entries in `src/core/modules.ts`.
- Decide whether to test on a subdomain first (`beta.astridcore.dev`) before
  switching the main domain.
