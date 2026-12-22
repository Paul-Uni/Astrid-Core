/**
 * Stand-in for the `three` package inside the intro script (scripts/intro.mjs swaps it in).
 *
 * The intro draws with the same shaders and ring layout as the full scene, and those files import a
 * few small classes from three. three itself is far too big to have on the first paint, so these
 * versions only hold the values; intro/main.ts hands them to WebGL.
 */

const toLinear = (c: number) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export class Color {
  r = 0;
  g = 0;
  b = 0;
  /** The color tokens are hex (#rgb or #rrggbb), but the CSS build shortens some to names (#ff0000 → red): a canvas turns those back. */
  setStyle(style: string) {
    if (style[0] !== "#") {
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.fillStyle = style;
      style = canvas.fillStyle;
    }
    const hex = style.slice(1);
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    const n = parseInt(full, 16);
    this.r = toLinear(((n >> 16) & 255) / 255);
    this.g = toLinear(((n >> 8) & 255) / 255);
    this.b = toLinear((n & 255) / 255);
    return this;
  }
  toArray() {
    return [this.r, this.g, this.b];
  }
}

class Vector {
  private v: number[];
  constructor(...v: number[]) {
    this.v = v;
  }
  set(...v: number[]) {
    this.v = v;
    return this;
  }
  toArray() {
    return this.v;
  }
}
export class Vector2 extends Vector {
  constructor(x = 0, y = 0) {
    super(x, y);
  }
}
export class Vector3 extends Vector {
  constructor(x = 0, y = 0, z = 0) {
    super(x, y, z);
  }
}
export class Vector4 extends Vector {
  constructor(x = 0, y = 0, z = 0, w = 0) {
    super(x, y, z, w);
  }
}

export const DoubleSide = 2;
export const AdditiveBlending = 2;

export class ShaderMaterial {
  constructor(parameters: object) {
    Object.assign(this, parameters);
  }
}

export class BufferAttribute {
  constructor(
    public array: ArrayLike<number>,
    public itemSize: number,
  ) {}
}
export class InstancedBufferAttribute extends BufferAttribute {
  isInstancedBufferAttribute = true;
}
export class InstancedBufferGeometry {
  attributes: Record<string, BufferAttribute> = {};
  index: BufferAttribute | null = null;
  instanceCount = 1;
  setAttribute(name: string, attribute: BufferAttribute) {
    this.attributes[name] = attribute;
  }
  setIndex(index: BufferAttribute) {
    this.index = index;
  }
}
