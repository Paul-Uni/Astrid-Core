/**
 * Bundles the front page intro (src/orbit/intro/main.ts) into one small script:
 * public/intro/intro.<hash>.js, plus src/orbit/intro/script.generated.ts, which tells the page its
 * name. The hash changes with the content, so browsers can keep the file forever.
 *
 * Separate from Next's own build because it must run before React and three are there. It shares the
 * scene's shaders; `three` is swapped for a tiny stand-in (src/orbit/intro/threeLite.ts).
 *
 * `npm run intro` runs it once, also before `npm run dev` and `npm run build`. While the dev server
 * runs, next.config.ts calls `watch()`: every change to the intro or the scene's shaders rebuilds it,
 * reload the page to see it.
 *
 * Everything this script writes is in .gitignore.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build, context } from "esbuild";

// No top-level await here: next.config.ts loads this file with require().
// npm and next both run from the project root.
const root = process.cwd();
const OUT = join(root, "public/intro");

const options = {
  entryPoints: [join(root, "src/orbit/intro/main.ts")],
  alias: { three: join(root, "src/orbit/intro/threeLite.ts") },
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  write: false,
};

function save(code) {
  const name = `intro.${createHash("sha256").update(code).digest("hex").slice(0, 10)}.js`;
  mkdirSync(OUT, { recursive: true });
  const old = readdirSync(OUT).filter((file) => file !== name);
  writeFileSync(join(OUT, name), code);
  writeFileSync(
    join(root, "src/orbit/intro/script.generated.ts"),
    `// Written by scripts/intro.mjs. Don't edit.\nexport const INTRO_SRC = "/intro/${name}";\n`,
  );
  for (const file of old) rmSync(join(OUT, file));
  console.log(`intro: public/intro/${name} (${(code.length / 1024).toFixed(1)} KB)`);
}

export async function watch() {
  // Next reads its config more than once per process.
  if (globalThis.introWatch) return;
  globalThis.introWatch = true;
  const onEnd = ({ outputFiles }) => outputFiles?.[0] && save(outputFiles[0].contents);
  const plugin = { name: "save", setup: (b) => b.onEnd(onEnd) };
  await (await context({ ...options, plugins: [plugin] })).watch();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) build(options).then((r) => save(r.outputFiles[0].contents));
