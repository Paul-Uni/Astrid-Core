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
| `server/accounts.ts` | Everything that changes an account (add, password, role, 2FA reset, lock, delete) and its rules. Used by the `core:*` scripts and the Accounts page |
| `server/stepUp.ts` | Asks a signed-in admin for a 2FA code before a change |
| `server/auditLog.ts` | The log's table and the function that writes to it, also for the scripts |
| `server/audit.ts` | Login audit log (SQLite table `audit_log`), shown on `/core/security` |
| `server/appData.ts` | Each connected app's secret, and whether it stores data per user (for deleting accounts) |
| `admin/` | The Accounts page: list, dialog and the one server action behind it |
| `server/securityHeaders.ts` | Security headers + the per-request Content Security Policy |
| `modules.ts` | The sidebar as data + who may see each entry (`allow`: role or user name; default admin-only) |
| `login/` | The login form (password → code), its server actions, and the check where the login may send you (`next.ts`) |
| `actions.ts` | Sign out, idle keep-alive ping, 2FA setup |
| `ui/` | Sidebar, panels, idle guard, 2FA setup screen |
| `../proxy.ts` | Every page: fresh CSP nonce. `/core`: first gate, no/expired session → `/login?next=…`; valid → refresh the idle timeout |
| `../app/(core)/` | The route files. Kept thin: they check access and render components from here |

The login page also uses a few shared building blocks from `src/orbit` (the button, the 3D backdrop). That's fine in this direction: Core may use Orbit building blocks, but nothing in `src/orbit` imports from `src/core`.

## Rules

1. **Every page and server action checks first.** `await requireAccess("/core/…")` in pages, `await requireSession()` in actions. The proxy and the sidebar are conveniences, not the lock.
2. **New pages are admin-only** until you add an `allow` list in `modules.ts`.
3. **Secrets live in `.env`**, never in code (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CORE_DB_PATH`).
4. **Accounts only change through `server/accounts.ts`**: with a `core:` command, or by an admin on `/core/admin` with a fresh 2FA code.

## Commands

```bash
npm run test:core                   # build + Playwright tests for the login gate (own test DB)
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

## Add a project to `/core`

A new app in the sidebar takes two small edits (three with a page). Line numbers are from December 2026 and move as the files grow, so search for the quoted text if they don't match.

**1. Give it an icon** in `ui/icons.tsx`, inside `const PATHS = { ... }` (line 10, the list ends at `} as const;`, line 24).
Open the icon's SVG file (a Material Symbol from fonts.google.com/icons, 24px, or one from `public/materials/design-kit/icons`), copy what stands in `d="..."` of its `<path>`, and add one line with a short name:

```ts
  notes: "M5,21q-0.82,0-1.41-0.59...",   // ← the d="..." from the SVG
```

Don't copy the SVG's `fill` color: the sidebar paints every icon itself (ice, cyan glow when it's the current page, pink on hover). If you skip this step, the app still works, it just has no icon (see step 2).

**2. Add it to the sidebar** in `modules.ts`, inside `CORE_GROUPS` (line 53), in the group's `items: [ ... ]`. The Projects group starts at `id: "projects"` (line 55); Astrid and Tracker are lines 58 and 59. Add a line below them:

```ts
      { label: "Notes", href: "/core/notes", icon: "notes", allow: ["kitty"] },
```

- `label`: the text in the sidebar.
- `href`: its address, always starting with `/core/`.
- `icon`: the name from step 1. With an icon the app also stays in the collapsed sidebar (the narrow rail) as its own icon. Without one, it only shows when the sidebar is open.
- `allow`: who may see it, a role (`"member"`) or a user name. Leave it out and only admins see it.
- Not built yet? Write `planned: true` instead of `href`: it shows dimmed with "soon" and isn't clickable.
- A separate program in its own container, like Tracker? Add `app: true` (see `docs/CORE.md`, Tracker section).

You don't touch `ui/Sidebar.tsx`: it draws whatever `modules.ts` lists. The order of the lines is the order in the sidebar.

**3. Create its page** `src/app/(core)/core/notes/page.tsx` (the folder name = the end of `href`):

```tsx
import { requireAccess } from "@/core/server/session";

export default async function Notes() {
  const { user } = await requireAccess("/core/notes");
  return <h1 className="font-pixel text-heading-m text-ice">Hi {user.name}</h1>;
}
```

The `requireAccess("/core/notes")` line is the real lock: it must match the `href` from step 2 exactly.

**4.** Put the app's own code (components, actions) in a folder under `src/core/`.
