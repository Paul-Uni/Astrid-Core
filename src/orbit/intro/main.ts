/**
 * The intro: draws the front page's stream from the first moment, long before React and three have
 * loaded. The beam builds from the bottom of the screen up, then the data disks switch on from top
 * to bottom. After that it simply keeps running (moving, following the scroll) until the full scene
 * is ready and fades in on top (handover.ts).
 *
 * Its own small WebGL 2 renderer, bundled by scripts/intro.mjs into one ~13 KB script. Shaders, disk
 * layout, cubes, dust and camera are the full scene's own files, so the two can't drift apart. Left
 * to the full scene: bloom, the floor with the lock, the contact ring and the core glow.
 *
 * Reduced motion: one still frame, no build-up.
 */
import type { Color, InstancedBufferGeometry, ShaderMaterial, Vector2, Vector3 } from "three";
import { readCalmZones } from "../scene/calmZones";
import { buildDiskGeometry } from "../scene/diskGeometry";
import { endUniforms } from "../scene/endBlend";
import { BEAM_PLANE, CUBE_COUNT, STREAM_FIELD, beamMaterial, makeCubes, makeDust } from "../scene/fields";
import { CAMERA_FOV, frameCamera } from "../scene/framing";
import {
  createDiskMaterial,
  createDustMaterial,
  createFragmentMaterial,
  createSilhouetteMaterial,
  createSkyMaterial,
} from "../scene/materials";
import { type Palette, readPalette } from "../scene/palette";
import { ALL_ON, revealUniforms } from "../scene/reveal";
import { MOBILE_BREAKPOINT, MOBILE_SCALE, STILL_TIME, STREAM } from "../scene/streamSpec";
import type { Intro } from "./handover";

/** The text's own power-on (crt-boot, globals.css) gets this long before the first frame, ms. */
const TEXT_FIRST = 350;
/** The build-up, seconds: beam up, then disks down, slightly overlapping (DESIGN.md "Intro"). */
const BEAM = { from: 0, length: 0.8 };
const DISKS = { from: 0.45, length: 1.45 };
/**
 * Resolution steps, best first. Three slow frames in a row move one step down. Still slow at the last
 * one: the picture holds still after the build-up, so the page and the full scene load undisturbed.
 */
const DPR_STEPS = [1.75, 1, 0.6] as const;
const SLOW_FRAME = 40;

type Attribute = { data: Float32Array; size: number; instanced?: boolean };
type Part = {
  material: ShaderMaterial;
  attributes: Record<string, Attribute>;
  count: number;
  mode?: "lines" | "points";
  index?: Uint16Array;
  instances?: number;
};
type Uniform = { name: string; type: number; location: WebGLUniformLocation };
type Drawable = Part & { program: WebGLProgram; vao: WebGLVertexArrayObject; uniforms: Uniform[] };

const QUAD_INDEX = new Uint16Array([0, 1, 2, 1, 3, 2]);
const QUAD_UV: Attribute = { data: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), size: 2 };
const quad = (x0: number, y0: number, x1: number, y1: number) => ({
  attributes: { position: { data: new Float32Array([x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0]), size: 3 }, uv: QUAD_UV },
  index: QUAD_INDEX,
  count: 6,
});

/** A unit cube as triangles with normals, or as its 12 edges. */
function cube(kind: "faces" | "edges") {
  const position: number[] = [];
  const normal: number[] = [];
  const put = (axis: number, a: number, b: number, c: number) => {
    const p = [0, 0, 0];
    p[axis] = a;
    p[(axis + 1) % 3] = b;
    p[(axis + 2) % 3] = c;
    position.push(...p);
  };
  const h = 0.5;
  for (let axis = 0; axis < 3; axis++) {
    if (kind === "edges") {
      for (const b of [-h, h]) for (const c of [-h, h]) for (const a of [-h, h]) put(axis, a, b, c);
      continue;
    }
    for (const side of [-h, h]) {
      const n = [0, 0, 0];
      n[axis] = side * 2;
      for (const [b, c] of [[-h, -h], [h, -h], [h, h], [-h, -h], [h, h], [-h, h]] as const) {
        put(axis, side, b, c);
        normal.push(...n);
      }
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), count: position.length / 3 };
}

/** Everything the intro draws, back to front. */
function buildParts(palette: Palette, mobile: boolean): Part[] {
  const dust = makeDust(mobile);
  const disks = buildDiskGeometry() as InstancedBufferGeometry;
  const diskAttributes: Record<string, Attribute> = {};
  for (const [name, a] of Object.entries(disks.attributes)) {
    diskAttributes[name] = { data: a.array as Float32Array, size: a.itemSize, instanced: "isInstancedBufferAttribute" in a };
  }
  const cubes = makeCubes(mobile ? CUBE_COUNT.mobile : CUBE_COUNT.desktop, STREAM_FIELD);
  const cubeAttributes = {
    aOrigin: { data: new Float32Array(cubes.flatMap((c) => c.origin)), size: 3, instanced: true },
    aSeed: { data: new Float32Array(cubes.flatMap((c) => c.seed)), size: 4, instanced: true },
    aOrbit: { data: new Float32Array(cubes.map((c) => c.orbit)), size: 1, instanced: true },
  };
  const faces = cube("faces");
  const edges = cube("edges");
  const diskColors = { cyan: palette["vex-cyan"], shade: palette["cyan-shade"], ice: palette.ice, magenta: palette["magenta-core"] };
  const cubeColors = { top: palette["indigo-raised"], side: palette.indigo, edge: palette["vex-cyan"] };

  /** Disks and cubes on one side of the beam. */
  const half = (side: "back" | "front"): Part[] => [
    {
      material: createDiskMaterial(side, diskColors),
      attributes: diskAttributes,
      index: disks.index!.array as Uint16Array,
      count: disks.index!.array.length,
      instances: disks.instanceCount,
    },
    {
      material: createFragmentMaterial(side, "faces", cubeColors),
      attributes: { position: { data: faces.position, size: 3 }, normal: { data: faces.normal, size: 3 }, ...cubeAttributes },
      count: faces.count,
      instances: cubes.length,
    },
    {
      material: createFragmentMaterial(side, "edges", cubeColors),
      attributes: { position: { data: edges.position, size: 3 }, ...cubeAttributes },
      count: edges.count,
      mode: "lines",
      instances: cubes.length,
    },
  ];

  const skyline = createSilhouetteMaterial({ void: palette.void, indigo: palette.indigo, duskPink: palette["dusk-pink"], ice: palette.ice });
  skyline.uniforms.uBoost!.value = mobile ? STREAM.silhouettes.mobileBoost : 1;
  const beamHalf = BEAM_PLANE.width / 200;
  return [
    {
      material: createSkyMaterial({
        void: palette.void,
        indigo: palette.indigo,
        skyMid: palette["sky-mid"],
        duskPink: palette["dusk-pink"],
        magenta: palette["magenta-core"],
      }),
      ...quad(-1, -1, 1, 1),
    },
    { material: skyline, ...quad(-1, -1, 1, 1) },
    {
      material: createDustMaterial({ ice: palette.ice, cyan: palette["vex-cyan"] }),
      attributes: { aSeed: { data: new Float32Array(dust.seed), size: 4 }, aLayer: { data: new Float32Array(dust.layer), size: 1 } },
      count: dust.layer.length,
      mode: "points",
    },
    ...half("back"),
    { material: beamMaterial(palette), ...quad(-beamHalf, BEAM_PLANE.bottom / 100, beamHalf, BEAM_PLANE.top / 100) },
    ...half("front"),
  ];
}

/** What three puts in front of every shader, as far as these need it. */
const HEAD = `#version 300 es
precision highp float;
precision highp int;
#define PI 3.141592653589793
#define PI2 6.283185307179586
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
`;
const strip = (glsl: string) => glsl.replace(/#include <\w+>/g, "");
const vertexSource = (glsl: string) =>
  `${HEAD}in vec3 position;\nin vec3 normal;\nin vec2 uv;\n${strip(glsl).replace(/\battribute\b/g, "in").replace(/\bvarying\b/g, "out")}`;
const fragmentSource = (glsl: string) =>
  `${HEAD}out vec4 outColor;\n${strip(glsl).replace(/\bvarying\b/g, "in").replace(/\bgl_FragColor\b/g, "outColor")}`;

/** Copies the finished picture to the screen, linear light → sRGB. */
const SCREEN_VERTEX = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";
const SCREEN_FRAGMENT = `uniform sampler2D uPicture;
void main() {
  vec3 c = texelFetch(uPicture, ivec2(gl_FragCoord.xy), 0).rgb;
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}`;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function start(canvas: HTMLCanvasElement, notBefore: number) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.innerWidth < MOBILE_BREAKPOINT;
  const scale = mobile ? MOBILE_SCALE : 1;
  const parallel = gl.getExtension("KHR_parallel_shader_compile");

  const compile = (vertex: string, fragment: string) => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource(vertex)], [gl.FRAGMENT_SHADER, fragmentSource(fragment)]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return program;
  };
  // All programs first: the driver compiles them side by side while the geometry is built.
  const parts = buildParts(readPalette(), mobile);
  const programs = parts.map((p) => compile(p.material.vertexShader, p.material.fragmentShader));
  const screenProgram = compile(SCREEN_VERTEX, SCREEN_FRAGMENT);

  const buffers = new Map<ArrayBufferView, WebGLBuffer>();
  const upload = (target: number, data: ArrayBufferView) => {
    const known = buffers.get(data);
    const buffer = known ?? gl.createBuffer()!;
    gl.bindBuffer(target, buffer);
    if (!known) gl.bufferData(target, data, gl.STATIC_DRAW);
    buffers.set(data, buffer);
  };
  const finish = (part: Part, program: WebGLProgram): Drawable => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link failed");
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    for (const [name, a] of Object.entries(part.attributes)) {
      const location = gl.getAttribLocation(program, name);
      if (location < 0) continue;
      upload(gl.ARRAY_BUFFER, a.data);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, a.size, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(location, a.instanced ? 1 : 0);
    }
    if (part.index) upload(gl.ELEMENT_ARRAY_BUFFER, part.index);
    const uniforms: Uniform[] = [];
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const info = gl.getActiveUniform(program, i)!;
      uniforms.push({ name: info.name.replace("[0]", ""), type: info.type, location: gl.getUniformLocation(program, info.name)! });
    }
    return { ...part, program, vao, uniforms };
  };

  let step = 0;
  // The picture is drawn into an sRGB texture first, so glows add up in linear light like in the full scene.
  const target = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  let picture: WebGLTexture | null = null;
  const size = { width: 0, height: 0, dpr: 1 };
  const resize = () => {
    size.width = window.innerWidth;
    size.height = window.innerHeight;
    size.dpr = Math.min(window.devicePixelRatio, DPR_STEPS[step]!);
    canvas.width = Math.floor(size.width * size.dpr);
    canvas.height = Math.floor(size.height * size.dpr);
    gl.deleteTexture(picture);
    picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, canvas.width, canvas.height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  };

  let drawables: Drawable[] = [];
  let screen: Drawable;
  let raf = 0;
  let timer = 0;

  const intro: Intro = {
    start: 0,
    end: 0,
    view: { theta: 0, progress: 0, streamScale: 1 },
    stop() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", redraw);
      canvas.style.display = "none";
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      delete window.astridIntro;
    },
  };

  /** Values that change per frame, by uniform name. Everything else comes from the material. */
  const frameValues = (time: number) => {
    const { view } = intro;
    const theta = still ? 0 : view.theta;
    const progress = still ? 0 : view.progress;
    const cam = frameCamera(still ? 0 : window.scrollY * view.streamScale, theta, size.height, scale);
    endUniforms.uEnd.value = cam.end;
    readCalmZones(size.dpr, size.width, size.height);

    const f = 1 / Math.tan((CAMERA_FOV * Math.PI) / 360);
    const [near, far] = [1, 600];
    const projection = [(f * size.height) / size.width, 0, 0, 0, 0, f, 0, 0, 0, 0, (near + far) / (near - far), -1, 0, 0, (2 * near * far) / (near - far), 0];
    const [st, ct, sp, cp] = [Math.sin(cam.theta), Math.cos(cam.theta), Math.sin(cam.pitch), Math.cos(cam.pitch)];
    const [x, y, z] = cam.position;
    // Camera axes in world space: right, up, back.
    const right = [ct, 0, -st] as const;
    const up = [-st * sp, cp, -ct * sp] as const;
    const back = [st * cp, sp, ct * cp] as const;
    const at = (a: readonly [number, number, number]) => -(a[0] * x + a[1] * y + a[2] * z);
    const view4 = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, at(right), at(up), at(back), 1];
    return {
      projectionMatrix: projection,
      viewMatrix: view4,
      // Only the beam uses it: turned to face the camera, like Billboard.
      modelMatrix: [ct, 0, -st, 0, 0, 1, 0, 0, st, 0, ct, 0, 0, 0, 0, 1],
      uTime: time,
      uToCamera: Math.atan2(z, x),
      uCamPos: [x, y, z],
      uResolution: [size.width, size.height],
      uDpr: size.dpr,
      uScale: scale,
      uHazeScale: scale,
      uScroll: still ? 0 : window.scrollY,
      uTheta: theta,
      uProgress: progress,
      uRoof: STREAM.silhouettes.roof.depth * sp,
    } as Record<string, number | number[]>;
  };

  const setUniform = ({ type, location }: Uniform, value: unknown) => {
    if (type === gl.FLOAT) gl.uniform1f(location, value as number);
    else if (type === gl.INT || type === gl.SAMPLER_2D) gl.uniform1i(location, (value as number) ?? 0);
    else {
      const flat = (v: unknown): number[] =>
        Array.isArray(v) ? v.flatMap(flat) : typeof v === "number" ? [v] : (v as Color | Vector2 | Vector3).toArray();
      const v = flat(value);
      if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(location, false, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, v);
      else gl.uniform4fv(location, v);
    }
  };

  const draw = (d: Drawable, values: Record<string, number | number[]>) => {
    gl.useProgram(d.program);
    gl.bindVertexArray(d.vao);
    for (const u of d.uniforms) setUniform(u, values[u.name] ?? d.material.uniforms?.[u.name]?.value);
    const mode = d.mode === "lines" ? gl.LINES : d.mode === "points" ? gl.POINTS : gl.TRIANGLES;
    if (d.index) gl.drawElementsInstanced(mode, d.count, gl.UNSIGNED_SHORT, 0, d.instances ?? 1);
    else gl.drawArraysInstanced(mode, 0, d.count, d.instances ?? 1);
  };

  const render = (time: number) => {
    const values = frameValues(time);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.depthFunc(gl.LEQUAL);
    for (const d of drawables) {
      const { transparent, blending, depthTest = true, depthWrite = true } = d.material;
      gl[depthTest ? "enable" : "disable"](gl.DEPTH_TEST);
      gl.depthMask(depthWrite);
      gl[transparent ? "enable" : "disable"](gl.BLEND);
      // Additive (2) adds light, everything else covers.
      gl.blendFuncSeparate(gl.SRC_ALPHA, blending === 2 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      draw(d, values);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    draw(screen, values);
  };

  /** Moves the build-up along: the beam's tip up the screen, then the disks' front down. */
  const build = (time: number) => {
    const height = (size.height / scale) * 1.1; // screen height in stream px, plus the camera's slant
    const top = window.scrollY * intro.view.streamScale;
    const beam = clamp01((time - BEAM.from) / BEAM.length);
    const disks = clamp01((time - DISKS.from) / DISKS.length);
    const rise = 1 - (1 - beam) ** 2.5;
    revealUniforms.uBeamRise.value = beam === 1 ? ALL_ON : -top - height + rise * (height + 200);
    // A disk takes 260px of front to switch on fully (createDiskMaterial).
    revealUniforms.uDiskFront.value = disks === 1 ? ALL_ON : top + (1 - (1 - disks) ** 1.4) * (height + 260);
  };

  let last = 0;
  let slow = 0;
  let holding = false;
  const loop = (now: number) => {
    slow = last && now - last > SLOW_FRAME ? slow + 1 : 0;
    last = now;
    if (slow === 3) {
      slow = 0;
      if (step < DPR_STEPS.length - 1) {
        step++;
        resize();
      } else if (now > intro.end) holding = true;
    }
    const time = Math.max(0, (now - intro.start) / 1000);
    build(time);
    render(time);
    if (!holding) raf = requestAnimationFrame(loop);
  };
  /** Something changed while the picture holds still: draw it once more. */
  const redraw = () => {
    if (still) render(STILL_TIME);
    else if (holding) {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    }
  };
  function onResize() {
    resize();
    redraw();
  }

  const begin = () => {
    drawables = parts.map((p, i) => finish(p, programs[i]!));
    screen = finish({ ...quad(-1, -1, 1, 1), material: {} as ShaderMaterial }, screenProgram);
    resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", redraw, { passive: true });
    intro.start = performance.now();
    intro.end = intro.start + (still ? 0 : Math.max(BEAM.from + BEAM.length, DISKS.from + DISKS.length) * 1000);
    window.astridIntro = intro;
    if (still) render(STILL_TIME);
    else loop(intro.start);
    canvas.style.visibility = "visible";
  };
  const wait = () => {
    const done = !parallel || [...programs, screenProgram].every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));
    if (done && performance.now() >= notBefore) begin();
    else timer = window.setTimeout(wait, 4);
  };
  wait();
}

/** The script loads in parallel with the page: wait for the canvas and the stylesheet (color tokens). */
function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-intro]");
  const styled = getComputedStyle(document.documentElement).getPropertyValue("--color-void");
  // The full scene got here first (script came very late, or from cache after a client navigation).
  if (document.querySelector("[data-stage]")) return;
  // The text comes first, always: wait until it has been switched on (BOOT script in layout.tsx) and
  // painted. The shaders compile meanwhile, the first frame waits until the text's animation is done.
  // Not armed under reduced motion: the text is simply there.
  const { power, boot: booted } = document.documentElement.dataset;
  if (canvas && styled && (booted || !power)) requestAnimationFrame(() => setTimeout(() => start(canvas, booted ? Number(booted) + TEXT_FIRST : 0)));
  else if (canvas || document.readyState !== "complete") requestAnimationFrame(boot);
}
boot();
