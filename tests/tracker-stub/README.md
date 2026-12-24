# Tracker stub

A bare Blazor Server app (one button) that stands in for CAstrid.Web, so the
Caddy route to `/core/tracker` can be tested before the real app runs in
Docker. Explained in `docs/CORE.md` section 13. Not deployed anywhere.

What CAstrid.Web should copy from it:

- `Program.cs`: path base `/core/tracker/app`, 403 without the right
  `X-Core-Secret`, the user name from `X-Core-User`, its own CSP with
  `frame-ancestors 'self'`.
- `Components/App.razor`: `<base href="/core/tracker/app/">` and the
  `core:activity` message to the shell.
- `wwwroot/app.css`: `color-scheme: dark`, or the frame turns white.

## Run it

Stop the real Tracker first (`docker compose -p tracker stop`). Both answer to the name `tracker-web`, so
Caddy would switch between them.

```bash
# .env needs CORE_APP_SECRET (openssl rand -base64 32)
docker compose -f compose.yaml -f compose.local.yaml -f tests/tracker-stub/compose.yaml up --build
```

Then http://localhost:3000/core/tracker as an admin.

## Test it

The tests need the two test users from `tests/core/users.ts`, without 2FA:

```bash
docker compose run --rm setup npm run core:add gate-admin admin     # type test-admin-password-0001
docker compose run --rm setup npm run core:add gate-member member   # type test-member-password-0002
npx playwright test -c tests/tracker-stub
```

Delete them afterwards with `docker compose run --rm setup npm run core:delete gate-admin` (and
`gate-member`) while the stub is running: it also answers to `tracker-api` and confirms the delete. One admin has to stay, so
make sure there is another one first.
