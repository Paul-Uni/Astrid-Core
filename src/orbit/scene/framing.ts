import { CAMERA_PITCH, PX_PER_UNIT, STREAM, toWorld, toWorldY } from "./streamSpec";
import { endBlend } from "./endBlend";

const DEG = Math.PI / 180;

/** Long lens: keeps every ring at the same ellipse ratio from top to bottom, like the flat Figma drawing. */
export const CAMERA_FOV = 8;

/**
 * Where the camera stands for a stream depth and orbit angle. Shared by the full scene (CameraRig)
 * and the intro (src/orbit/intro), so both show exactly the same picture.
 *
 * The distance makes 1 world unit = 100 CSS px × `scale` at the stream axis (beam exactly 88px wide
 * on desktop). The top of the viewport sits at stream depth `depthPx`.
 *
 * End of the descent (endBlend): the camera tilts down to STREAM.end.pitchDeg so the flat lock
 * reads. The look-at point shifts so the Core Gate anchor (STREAM.emitter.cy) stays at the same
 * spot on screen.
 */
export function frameCamera(depthPx: number, thetaDeg: number, viewportHeight: number, scale: number) {
  const halfHeight = viewportHeight / 2 / (PX_PER_UNIT * scale);
  const distance = halfHeight / Math.tan((CAMERA_FOV * DEG) / 2);
  const end = endBlend(thetaDeg);
  const pitch = CAMERA_PITCH + (STREAM.end.pitchDeg * DEG - CAMERA_PITCH) * end;
  // Vertical offsets on screen scale with cos(pitch): keep the anchor's offset from the center.
  const anchorY = toWorldY(STREAM.emitter.cy);
  const centerY = anchorY - (anchorY - (-depthPx / PX_PER_UNIT - halfHeight)) * (Math.cos(CAMERA_PITCH) / Math.cos(pitch));
  const theta = thetaDeg * DEG;
  const flat = Math.cos(pitch) * distance;
  return {
    end,
    pitch,
    theta,
    centerY,
    position: [Math.sin(theta) * flat, centerY + Math.sin(pitch) * distance, Math.cos(theta) * flat] as const,
  };
}

export type CameraFrame = ReturnType<typeof frameCamera>;

/** Turns a world point into CSS px on screen, for the camera `frame`. */
export function projector({ theta, pitch, position }: CameraFrame, width: number, height: number) {
  const [st, ct, sp, cp] = [Math.sin(theta), Math.cos(theta), Math.sin(pitch), Math.cos(pitch)];
  const focal = height / 2 / Math.tan((CAMERA_FOV * DEG) / 2);
  return (x: number, y: number, z: number) => {
    const [dx, dy, dz] = [x - position[0], y - position[1], z - position[2]];
    const px = focal / -(dx * st * cp + dy * sp + dz * ct * cp);
    return { x: width / 2 + (dx * ct - dz * st) * px, y: height / 2 - (dy * cp - (dx * st + dz * ct) * sp) * px };
  };
}

export const FLOOR_Y = toWorldY(STREAM.emitter.cy + STREAM.emitter.well.drop);

/**
 * How the skyline meets the floor: `rim` is the floor's far edge on screen, an ellipse through the far point and as
 * wide as the side points (center x, y, half width, half height, px), and `sink` how far the buildings have gone
 * down into it (0..1). Below that edge no skyline is drawn (createSilhouetteMaterial).
 */
export function skylineGround(frame: CameraFrame, width: number, height: number, progress: number) {
  const project = projector(frame, width, height);
  const r = toWorld(STREAM.emitter.floor.radius);
  const [st, ct] = [Math.sin(frame.theta) * r, Math.cos(frame.theta) * r];
  const center = project(0, FLOOR_Y, 0);
  const far = project(-st, FLOOR_Y, -ct);
  const side = project(ct, FLOOR_Y, -st);
  const { from, to } = STREAM.silhouettes.sink;
  const t = Math.min(1, Math.max(0, (progress - from) / (to - from)));
  return {
    rim: [center.x, center.y, Math.max(1, Math.abs(side.x - center.x)), center.y - far.y] as const,
    sink: t * t * (3 - 2 * t),
  };
}
