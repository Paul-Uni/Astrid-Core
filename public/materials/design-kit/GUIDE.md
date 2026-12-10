# Astrid-Core design kit

The astridcore.dev look as **plain CSS + HTML**, for every app that belongs to Astrid-Core (Tracker first, later others). It isn't tied to React or Next.js: it works in **Blazor/Razor**, plain HTML, or anything else that renders HTML.

- Live at **`astridcore.dev/materials/design-kit/`** (that address opens the demo page).
- In the repo at `public/materials/design-kit/`. Next.js serves everything in `public/` as plain files, so the kit needs no server code of its own.
- The website's own design (stream, stations, login, /core sidebar) is in `docs/DESIGN.md`. This guide is the part the apps share.

## How it stays in sync (the important part)

Before, the kit had its own hand-typed copy of the colors and sizes, and it drifted away from the site. Now there is **one source**: `src/app/globals.css`.

```
src/app/globals.css ──(scripts/design-kit.mjs)──▶ public/materials/design-kit/tokens.css
public/logo/*.svg   ──(copied by the same script)──▶ public/materials/design-kit/logo/
```

- `npm run dev` and `npm run build` run the script first, every time. You can run it alone with `npm run kit`.
- The script copies every token from the `:root` and `@theme` blocks of `globals.css`, with the **same names** (`--color-void`, `--glow-cyan`, `--dur-hover` …). Only the three font variables change: on the site `next/font` loads the fonts, in the kit `fonts.css` does, so the script writes the real font names instead.
- If a token points at something that doesn't exist (`var(--something-missing)`), the script stops with an error instead of writing a broken file.
- `tokens.css` and the logo SVGs in the kit are **not in git** (see `.gitignore`). They're rebuilt from the source each time, so they can't be stale. Never edit them by hand.

**To change a color or size:** change it in `globals.css`. The site and every app that loads the kit pick it up on the next build. **To add a value an app needs:** add a token to `globals.css` first, then use it in the kit or the app.

## Files

| File | What it is | Who loads it |
| --- | --- | --- |
| `astrid-core.css` | The components. Pulls in `fonts.css` and `tokens.css` by itself | Every app: this is the one link you need |
| `tokens.css` | Generated: every color, size, glow and timing of the site | Through `astrid-core.css` |
| `fonts.css`, `fonts/` | The three fonts, self-hosted (no Google requests: works under the site's security rules and offline). License in `fonts/OFL.txt` | Through `astrid-core.css` |
| `effects.css` | RGB split and CRT power-on, plus the public sky gradient. **Website only**, apps don't use them | Showpiece pages |
| `chromatic-filters.svg` | The SVG filters behind the RGB split. Paste once into a page that uses `effects.css` | Showpiece pages |
| `astrid-core.js` | Switches `.ac-power` panels on when they scroll into view | Showpiece pages |
| `logo/` | The Astrid mark: deep (class default), blue (what the site uses), cyan, plus 64 px PNGs. Pixel art: scale with `image-rendering: pixelated` | Apps without the shell (MAUI) |
| `icons/` | UI icons (Google Material Symbols, 24 px, Apache 2.0). The /core sidebar uses them (`src/core/ui/icons.tsx`) | Anyone |
| `demo.html` | Every piece on one page; also the copy-paste source for markup | You, in the browser |

## Six rules

1. **Magenta means the core acts.** Login, Enter Core, and on the private side the one main action per screen (Tracker's `+ ADD ITEM`). Never two magenta buttons on one screen. Hot pink (`--color-hot-pink`) is for the hover glow and the category color, never for buttons.
2. **Pixels are earned.** Pixelify Sans for titles, buttons and the logo. Beyond that, at most one pixel-built graphic per screen (Tracker's LED donut is that one).
3. **Hard edges, one surface.** Radius 0. Panels are void with a cyan hairline. Glass (`.ac-panel--glass`) and corner brackets only where content floats over something that moves: inside /core that's the dock and pop-ups.
4. **Glow marks state, not decoration.** Current page (`--glow-current`), hover (`--glow-hover-pink`), the active period, the core button. Nothing else glows.
5. **Motion belongs to the frame.** The shell has the slow ambient motion (dust, breathing glow). Apps only use UI transitions (160–240 ms) and respect reduced motion.
6. **Tokens only.** A missing value becomes a token in `globals.css` first, then reaches every app through the kit.

### Who draws what

| Layer | Draws |
| --- | --- |
| Public website | Sky gradient, data stream, power-on, the full show |
| /core shell (Astrid-Core) | `core-void` background, dust, breathing core glow, sidebar, logo, page title |
| App inside the /core frame | **Content only:** panels, tables, forms, charts. Transparent background (`ac--framed`), no dust, no power-on, no logo |
| App without the frame (MAUI) | The same content, on `ac--private` (`core-void`) so it feels like the same place |

## What's in it

| Piece | Classes | Notes |
| --- | --- | --- |
| Base | `ac`, `ac--private`, `ac--framed` | Ice text, cyan focus ring. `ac--private` = the dark core background, `ac--framed` = no background (inside /core) |
| Type | `ac-display`, `ac-heading`, `ac-pixel-label`, `ac-mono-label`, `ac-mono-data` | Pixelify Sans for titles, Space Grotesk for reading, JetBrains Mono for labels and data. Sizes come from the `--text-*` tokens |
| Small text | `ac-section-label` (`// 03 PROJECTS`), `ac-meta-line`, `ac-link-line` (`↳ source ↗`), `ac-money` | `ac-money`: mono, digits line up, right-aligned |
| Panel | `ac-panel` (+ `ac-panel--glass`), `ac-brackets`, `ac-rows` | Panel, the four cyan corner brackets, key/value rows |
| Marker | `ac-marker` (+ `--on`, `--core`) | The 8 px rotated square: list marker or on/off state |
| Buttons | `ac-btn` + `--ghost` / `--core` / `--danger`, `--compact`, `--solid` | Ghost = cyan, every normal action. Core = magenta (rule 1). Danger: first click adds `is-armed` ("Confirm?"), second click deletes |
| Toggle | `ac-seg` with `<button aria-pressed>` | Segmented choice like day / month / year |
| Chips | `ac-chip`, `ac-chip--status`, `ac-chip--attention` | Tags, and status with a dot. Always keep the text, never color alone |
| Field | `ac-field`, `ac-field__label`, `ac-input`, `ac-field__error` | `aria-invalid="true"` on the input turns it dusk-pink |
| Dialog | `ac-dialog` (+ `ac-sheet`), `ac-backdrop` | Use the browser's `<dialog>` and `showModal()`; `ac-sheet` docks it to the bottom |
| Logo | `ac-logo` (+ `--blue`, `--cyan`), `ac-mark` | Mark + wordmark, or the mark alone |
| Effects | `ac-chromatic`, `ac-glitch`, `ac-power`, `ac-sky` | In `effects.css`, website only |

No sidebar: the /core shell owns it, apps inside the frame never draw their own. Hover styles only apply to mouse and trackpad, so they never "stick" on a phone. Everything respects `prefers-reduced-motion`.

## Use it in Blazor

**Inside the /core frame (Tracker Web).** Load the kit live from the site, so a token change reaches the app on its next load:

```html
<!-- App.razor, inside <head> -->
<link rel="stylesheet" href="/materials/design-kit/astrid-core.css" />
```

```razor
@* MainLayout.razor: no background, the shell shows through *@
<div class="ac ac--framed">
    <section class="ac-panel">
        <h2 class="ac-pixel-label">This month</h2>
        <dl class="ac-rows"><dt>total</dt><dd class="ac-money">@Total</dd></dl>
    </section>
</div>
```

The address starts with `/` on purpose: the app runs under `/core/tracker/app/`, but the kit lives at the site's root.

**Without the frame (MAUI on Windows/Android).** The app has no internet connection to the site guaranteed, so it carries a copy:

1. Run `npm run kit` in Astrid-Core (or just build), so `tokens.css` and the logos exist.
2. Copy the whole `public/materials/design-kit/` folder to `wwwroot/materials/design-kit/` in the MAUI project.
3. Link it as `materials/design-kit/astrid-core.css` and use `class="ac ac--private"` on the outer wrapper.

The first lines of `tokens.css` show the date it was generated, so an old copy is easy to spot.

**Tip:** wrap pieces you use often in your own Razor components (`<AcPanel Title="…">@ChildContent</AcPanel>`), so the class names live in one place.

## Not decided yet

- **Status colors** (ok / warning / error). Until then: cyan for ok, dusk-pink for attention (`ac-chip--attention`), always with a text label.
- `--color-beam-violet` has no job yet.
- No version numbers in the address. Paul owns every app that loads the kit, so a renamed class gets fixed in the app the same evening. Add a `v2/` folder only once someone else's app depends on it.
