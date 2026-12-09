# Astrid-Core materials

The astridcore.dev look as **plain CSS + HTML** (plus one tiny optional script), so other projects can wear the same theme. It isn't tied to React or Next.js: it works in **Blazor/Razor**, plain HTML, or anything else that renders HTML.

Open [`demo.html`](demo.html) in a browser to see everything at once.

| File | What it is |
| --- | --- |
| `astrid-core.css` | Tokens (colors, fonts, glows, timing) + all components. Every class starts with `ac-` |
| `chromatic-filters.svg` | The RGB-split (chromatic aberration) filters. Paste once into the page |
| `astrid-core.js` | Optional: switches `.ac-power` panels on when they scroll into view |
| `logo/` | The Astrid mark in three colours: `astrid-deep.svg` (default of `.ac-logo`), `astrid-blue.svg` (what the site uses), `astrid-cyan.svg`, plus 64 px PNGs. Pixel art, so scale it with `image-rendering: pixelated` |
| `SVGs/` | UI icons (Google Material Symbols, 24 px, Apache 2.0): home, widgets, settings, logout, menu, list, category, close. The /core sidebar uses them (`src/core/ui/icons.tsx`) |
| `demo.html` | Every piece in one page, also a copy-paste source for markup |

## Use it in Blazor

1. Copy this folder to `wwwroot/materials/` in the Blazor project.
2. In `App.razor` (or `wwwroot/index.html` for WebAssembly), inside `<head>`:
   ```html
   <link rel="stylesheet" href="materials/astrid-core.css" />
   <script src="materials/astrid-core.js" defer></script>
   ```
3. In `MainLayout.razor`: paste the `<svg>…</svg>` from `chromatic-filters.svg` once, and put `class="ac ac--private"` on the outer wrapper (or `<body>`).
4. Use the classes in your `.razor` files, e.g. a panel:
   ```razor
   <section class="ac-panel ac-brackets ac-power">
       <h2 class="ac-pixel-label">Status</h2>
       <dl class="ac-rows"><dt>build</dt><dd>@BuildNumber</dd></dl>
   </section>
   ```
5. Blazor renders new content without a page load, so after a page shows new `.ac-power` panels, call the script again: `await JS.InvokeVoidAsync("acPowerOn");` in `OnAfterRenderAsync`.

Tip: wrap pieces you use often in your own Razor components (`<AcPanel Title="…">@ChildContent</AcPanel>`), so the class names live in one place.

## What's in it

| Piece | Classes | Notes |
| --- | --- | --- |
| Tokens | `--ac-*` CSS variables | Change a color once, everything follows |
| Base | `ac`, `ac--private`, `ac-sky` | Dark background, ice text, cyan focus ring. `ac--private` = the darker core background. `ac-sky` = the public sky gradient |
| Type | `ac-display`, `ac-heading`, `ac-pixel-label`, `ac-mono-label`, `ac-mono-data`, `ac-section-label` | Pixelify Sans for headings, Space Grotesk for text, JetBrains Mono for data |
| Logo | `ac-logo` (+ `--blue`, `--cyan`), `ac-mark` (+ `--blue`, `--cyan`) | Astrid pixel mark + wordmark. Deep is the class default; the site uses blue (`ac-logo--blue`). `ac-mark` = the mark alone |
| Panel | `ac-panel`, `ac-brackets`, `ac-rows` | Glass panel, the four cyan corner brackets, key/value rows |
| Buttons | `ac-btn` + `ac-btn--ghost` / `ac-btn--core`, `ac-btn--compact` | Ghost = cyan, everyday actions. Core = magenta, **only** for the way into the core |
| Input | `ac-input` | The boxed login field |
| Sidebar | `ac-sidebar`, `ac-sidebar__group` (a `<details>`), `ac-sidebar__item`, `--planned`, `ac-with-sidebar` | Expandable sections with **no JavaScript**: `<details>`/`<summary>` does the open/close and keyboard. `aria-current="page"` marks the current page |
| Chromatic aberration | `ac-chromatic` (constant), `ac-glitch` (0.4s glitch) | Needs the SVG filters on the page |
| CRT power-on | `ac-power` (+ `is-on`) | Dot → line → panel, scanlines, RGB glitch. Needs `astrid-core.js` or add `is-on` yourself |

Everything respects `prefers-reduced-motion`: with it on, panels simply appear.

## Keeping it in sync

The values come from `docs/DESIGN.md` and `src/app/globals.css` of the website. When the site's look changes, update `astrid-core.css` too (same names, `--color-x` there = `--ac-x` here).
