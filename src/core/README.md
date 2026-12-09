# Core

Everything behind the login: who you are, what you may see, and the `/core` area.
The full walkthrough, with the *why* behind each part, is in [`docs/CORE.md`](../../docs/CORE.md).

## How a request to `/core` flows

```
browser ──▶ proxy.ts ──▶ (core)/core/layout.tsx ──▶ page.tsx
            │              │                          │
            │ no cookie /  │ requireSession()         │ requireAccess("/core/…")
            │ expired      │ builds the sidebar       │ no access → 404
            ▼              │ for this user            │
          /login           ▼                          ▼
```

## What's where

| Path | What it does |
| --- | --- |
| `server/auth.ts` | Better Auth setup: SQLite file, password hashing, sessions (30-min idle timeout), TOTP 2FA, trusted devices, `role` field |
| `server/users.ts` | Password-only login: finds the user whose password matches (checks every hash) |
| `server/session.ts` | `getSession()`, `requireSession()`, `requireAccess(href)`, `clientIp()`: call these in every page and action |
| `server/rateLimit.ts` | 5 failed logins per IP / 30 overall per 15 min |
| `server/audit.ts` | Login audit log (SQLite table `audit_log`), shown on `/core/security` |
| `server/securityHeaders.ts` | Security headers + the per-request Content Security Policy |
| `modules.ts` | The sidebar as data + who may see each entry (`allow`: role or user name; default admin-only) |
| `login/` | The login form (password → code) and its server actions |
| `actions.ts` | Sign out, idle keep-alive ping, 2FA setup |
| `ui/` | Sidebar, panels, idle guard, 2FA setup screen |
| `../proxy.ts` | Every page: fresh CSP nonce. `/core`: first gate, no/expired session → `/login`; valid → refresh the idle timeout |
| `../app/(core)/` | The route files. Kept thin: they check access and render components from here |

The login page also uses a few shared building blocks from `src/stream` (the button, the 3D backdrop). That's fine in this direction: Core may use Stream building blocks, but nothing in `src/stream` imports from `src/core`.

## Rules

1. **Every page and server action checks first.** `await requireAccess("/core/…")` in pages, `await requireSession()` in actions. The proxy and the sidebar are conveniences, not the lock.
2. **New pages are admin-only** until you add an `allow` list in `modules.ts`.
3. **Secrets live in `.env`**, never in code (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CORE_DB_PATH`).
4. **Users and roles only change on the command line**, never through the website.

## Commands

```bash
npm run test:core                   # build + Playwright tests for the login gate (own test DB)
npm run core:setup                  # create/update the database tables (safe to re-run)
npm run core:add paul admin         # new user (asks for a password, Enter = generate one)
npm run core:password paul          # new password for a user, signs them out everywhere
npm run core:role kitty admin       # change a user's role (admin | member)
npm run core:delete kitty           # delete a user (asks you to type the name again)
npm run core:reset-2fa paul         # turn 2FA off after a lost phone (asks you to type the name again)
npm run core:users                  # list users: id, name, role, 2FA
```

## Add a project to `/core`

1. `modules.ts`: add `{ label: "My project", href: "/core/my-project", allow: ["kitty"] }` to a group.
2. Create `src/app/(core)/core/my-project/page.tsx`:
   ```tsx
   import { requireAccess } from "@/core/server/session";

   export default async function MyProject() {
     const { user } = await requireAccess("/core/my-project");
     return <h1 className="font-pixel text-heading-m text-ice">Hi {user.name}</h1>;
   }
   ```
3. Put its own code (components, actions) in a folder under `src/core/`.
