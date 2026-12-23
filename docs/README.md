# Docs: where to find what

| File | Read it when you want to know |
| --- | --- |
| [`PRODUCT.md`](PRODUCT.md) | Who the site is for, what it has to do, and the facts it may show |
| [`DESIGN.md`](DESIGN.md) | How it looks and moves: tokens, components, stations, the 3D stream, `/login` and `/core` |
| [`TECHNICAL-DESIGN.md`](TECHNICAL-DESIGN.md) | What it's built with and where each part lives (start here for the big picture) |
| [`CORE.md`](CORE.md) | How the private side works and why: login, 2FA, sessions, users, database, Docker, security |
| [`TRACKER.md`](TRACKER.md) | How Tracker runs inside `/core`, and what to type to start it or ship a new version |
| [`CONNECT-AN-APP.md`](CONNECT-AN-APP.md) | Connecting a new app to `/core`: a checklist |
| [`PI-HANDOFF.md`](PI-HANDOFF.md) | Setting up the Raspberry Pi and going online, step by step |

`screenshot.png` is the picture in the repo's main README.

Two guides live next to the code they describe:

- [`src/core/README.md`](../src/core/README.md): the `core:*` commands, and how to add a project to `/core`.
- [`public/materials/design-kit/GUIDE.md`](../public/materials/design-kit/GUIDE.md): the design kit that other apps (Tracker) use.

**One topic, one file.** Each fact is written down in one place and the other files link to it. When something changes, there's one place to update.
