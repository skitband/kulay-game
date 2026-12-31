import type { Kulay } from './dice.ts';
import { rotate, type Quat, type Vec3 } from './math3d.ts';

export const HALF_DIE = 0.425;

type Face = { kulay: Kulay; n: Vec3; u: Vec3; v: Vec3 };

export const CUBE_FACES: readonly Face[] = [
  { kulay: 'red', n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { kulay: 'green', n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { kulay: 'yellow', n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { kulay: 'white', n: [-1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { kulay: 'blue', n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { kulay: 'pink', n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0] },
];

/** The face pointing most directly up, and how level it is (1 = perfectly flat). */
export function topFace(q: Quat): { face: Face; level: number } {
  let best = { face: CUBE_FACES[0], level: -1 };
  for (const face of CUBE_FACES) {
    const level = rotate(q, face.n)[1];
    if (level > best.level) best = { face, level };
  }
  return best;
}
