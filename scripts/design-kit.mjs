/**
 * Builds the generated parts of the design kit (public/materials/design-kit/).
 *
 * The website's tokens live once, in src/app/globals.css. This script copies
 * them into the kit's tokens.css, so the site and every app that loads the kit
 * (Tracker, later others) always use the same values. It also copies the logo
 * SVGs from public/logo/, so the kit never carries an old logo.
 *
 * Runs on its own before every `npm run dev` and `npm run build`
 * (see package.json). Run it by hand with `npm run kit`.
 *
 * Everything this script writes is in .gitignore: never edit those files, edit
 * globals.css (or public/logo/) and run the script again.
 *
 * Plain Node, no packages: it only reads and writes text files.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(root, "src/app/globals.css");
const KIT = join(root, "public/materials/design-kit");

// On the site, next/font loads the fonts and names them with these variables
// (src/app/layout.tsx). The kit has no next/font: it loads the same fonts from
// its own fonts/ folder by their real names (fonts.css).
const FONT_NAMES = {
  "--font-pixelify-sans": '"Pixelify Sans"',
  "--font-space-grotesk": '"Space Grotesk"',
  "--font-jetbrains-mono": '"JetBrains Mono"',
};

const LOGOS = ["astrid-deep.svg", "astrid-blue.svg", "astrid-cyan.svg"];

/** The text between `{` and its matching `}` for the first block that starts with `opener`. */
function blockBody(css, opener) {
  const start = css.indexOf(opener);
  if (start === -1) throw new Error(`design-kit: "${opener}" not found in globals.css`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`design-kit: "${opener}" has no closing brace`);
}

/** Re-indents a block body to two spaces and drops blank lines at both ends. */
function tidy(body) {
  const lines = body.replace(/^\s*\n|\n\s*$/g, "").split("\n");
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => (l.trim() ? "  " + l.slice(indent) : "")).join("\n");
}

const css = readFileSync(SOURCE, "utf8");

// 1. The two places globals.css keeps tokens: plain :root and Tailwind's @theme.
let tokens = [
  "  /* ---- From :root in globals.css ---- */",
  tidy(blockBody(css, ":root")),
  "",
  "  /* ---- From @theme in globals.css (colors, fonts, type ramp) ---- */",
  tidy(blockBody(css, "@theme")),
].join("\n");

// 2. Swap the next/font variables for the real font names.
for (const [variable, name] of Object.entries(FONT_NAMES)) {
  tokens = tokens.replaceAll(`var(${variable})`, name);
}

// 3. Safety check: every var(--x) a token uses must be defined in the file,
//    otherwise an app would silently get an empty value.
const defined = new Set([...tokens.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]));
const missing = [...new Set([...tokens.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].filter(
  (name) => !defined.has(name),
);
if (missing.length) {
  throw new Error(
    `design-kit: these tokens are used but not defined: ${missing.join(", ")}.\n` +
      "If a new next/font variable was added in layout.tsx, add it to FONT_NAMES in scripts/design-kit.mjs.",
  );
}

const today = new Date().toISOString().slice(0, 10);
const out = `/* Astrid-Core design kit: tokens.css
   GENERATED on ${today} by scripts/design-kit.mjs from src/app/globals.css.
   Don't edit this file: change globals.css and run \`npm run kit\`.
   The names are the website's own (--color-void, --glow-cyan, ...). */

:root {
${tokens}
}
`;
writeFileSync(join(KIT, "tokens.css"), out);

// 4. Logo: the kit gets the same files the site shows.
for (const file of LOGOS) copyFileSync(join(root, "public/logo", file), join(KIT, "logo", file));

console.log(`design-kit: ${defined.size} tokens → public/materials/design-kit/tokens.css`);
