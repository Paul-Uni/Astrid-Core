import { CAMERA_PITCH, PX_PER_UNIT, STREAM, toWorldY } from "./streamSpec";
import { endBlend } from "./endBlend";

const DEG = Math.PI / 180;

/** Long lens: keeps every disk at the same ellipse ratio from top to bottom, like the flat Figma drawing. */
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
