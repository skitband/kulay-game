import type { Vec3 } from './math3d';
import type { Tray } from './throw';

const ELEVATION = (66 * Math.PI) / 180;
const SIN = Math.sin(ELEVATION);
const COS = Math.cos(ELEVATION);
const DISTANCE = 15;

const TRAY_HALF_WIDTH = 2.1;
const TRAY_HALF_DEPTH = { min: 2.4, max: 3.8 };
export const RIM_WIDTH = 0.32;
export const RIM_HEIGHT = 0.45;

export const CAMERA: Vec3 = [0, SIN * DISTANCE, COS * DISTANCE];

export type Scene = {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  focal: number;
  /** Rough pixels per world unit, for blurs and strokes. */
  unit: number;
  tray: Tray;
};

type Screen = Pick<Scene, 'centerX' | 'centerY' | 'focal'>;

export function project(screen: Screen, p: Vec3): { x: number; y: number } {
  'worklet';
  const scale = screen.focal / (DISTANCE - p[1] * SIN - p[2] * COS);
  return {
    x: screen.centerX + p[0] * scale,
    y: screen.centerY - (p[1] * COS - p[2] * SIN) * scale,
  };
}

type Area = { width: number; height: number; top: number; bottom: number; margin: number };

/** Picks the deepest tray that fits between the top and bottom insets, then centers it. */
export function createScene({ width, height, top, bottom, margin }: Area): Scene {
  const flat: Screen = { centerX: 0, centerY: 0, focal: 1 };
  const x = TRAY_HALF_WIDTH + RIM_WIDTH;
  const roomX = width - margin * 2;
  const roomY = height - top - bottom - margin * 2;

  let z = TRAY_HALF_DEPTH.max;
  let focal = 0;
  let above = 0;
  let below = 0;
  for (; ; z -= 0.1) {
    const edge = z + RIM_WIDTH;
    above = project(flat, [0, RIM_HEIGHT, -edge]).y;
    below = project(flat, [0, 0, edge]).y;
    focal = roomX / (2 * project(flat, [x, RIM_HEIGHT, edge]).x);
    if ((below - above) * focal <= roomY) break;
    if (z - 0.1 < TRAY_HALF_DEPTH.min) {
      focal = roomY / (below - above);
      break;
    }
  }

  const screen: Screen = {
    centerX: width / 2,
    centerY: top + margin + roomY / 2 - ((above + below) / 2) * focal,
    focal,
  };
  return {
    ...screen,
    width,
    height,
    unit: focal / DISTANCE,
    tray: { x: TRAY_HALF_WIDTH, z },
  };
}
