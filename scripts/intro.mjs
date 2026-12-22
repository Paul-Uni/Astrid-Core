/**
 * Bundles the front page intro (src/orbit/intro/main.ts) into one small script:
 * public/intro/intro.<hash>.js, plus src/orbit/intro/script.generated.ts, which tells the page its
 * name. The hash changes with the content, so browsers can keep the file forever.
 *
 * Separate from Next's own build because it must run before React and three are there. It shares the
 * scene's shaders; `three` is swapped for a tiny stand-in (src/orbit/intro/threeLite.ts).
 *
 * Runs on its own before `npm run dev` and `npm run build`. Changed a shader while the dev server is
 * running? Run `npm run intro` once, or the intro keeps showing the old one.
 *
 * Everything this script writes is in .gitignore.
 */
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public/intro");

const { outputFiles } = await build({
  entryPoints: [join(root, "src/orbit/intro/main.ts")],
  alias: { three: join(root, "src/orbit/intro/threeLite.ts") },
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  write: false,
});
const code = outputFiles[0].contents;
const name = `intro.${createHash("sha256").update(code).digest("hex").slice(0, 10)}.js`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, name), code);
writeFileSync(
  join(root, "src/orbit/intro/script.generated.ts"),
  `// Written by scripts/intro.mjs. Don't edit.\nexport const INTRO_SRC = "/intro/${name}";\n`,
);
console.log(`intro: public/intro/${name} (${(code.length / 1024).toFixed(1)} KB)`);
