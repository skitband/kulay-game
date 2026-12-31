import { Body, Box, ContactMaterial, Material, Plane, Vec3 as CannonVec3, World } from 'cannon-es';

import { CUBE_FACES, HALF_DIE, topFace } from './cube.ts';
import type { Dice } from './dice.ts';
import { multiply, turnBetweenAxes, type Quat } from './math3d.ts';

export const FRAME_RATE = 60;
/** Each die takes x, y, z then a quaternion x, y, z, w. */
export const DIE_STRIDE = 7;
export const FRAME_STRIDE = DIE_STRIDE * 3;
export const STARTING_SPOT_HALF_SIZE = 0.6;
const STARTING_SPOT_X = [-1.28, 0, 1.28] as const;
const STARTING_SPOT_BACK_GAP = 0.14;

const STEPS_PER_FRAME = 2;
const MAX_FRAMES = FRAME_RATE * 4;
const STILL_FRAMES = 8;
const MAX_ATTEMPTS = 12;
const GRAVITY = 32;
/** Keeps dice clear of the near rim, which would otherwise hide their base. */
const NEAR_RIM_GAP = 0.25;

/** Half the inner width (x) and depth (z) of the tray. */
export type Tray = { x: number; z: number };

export function startingSpots(tray: Tray) {
  const z = -tray.z + STARTING_SPOT_HALF_SIZE + STARTING_SPOT_BACK_GAP;
  return STARTING_SPOT_X.map((x) => ({ x, z }));
}

export type Impact = { atMs: number; speed: number };

export type Throw = {
  /** Flat list of poses, FRAME_STRIDE numbers per frame. */
  frames: number[];
  impacts: Impact[];
};

type ThrowOptions = {
  tray: Tray;
  random?: () => number;
};

function createWorld(tray: Tray) {
  const world = new World({ gravity: new CannonVec3(0, -GRAVITY, 0), allowSleep: true });
  const wood = new Material('wood');
  const plastic = new Material('plastic');
  world.addContactMaterial(new ContactMaterial(wood, plastic, { friction: 0.22, restitution: 0.58 }));
  world.addContactMaterial(new ContactMaterial(plastic, plastic, { friction: 0.12, restitution: 0.4 }));

  const wall = (x: number, z: number, yaw: number) => {
    const body = new Body({ type: Body.STATIC, material: wood, shape: new Plane() });
    body.position.set(x, 0, z);
    body.quaternion.setFromAxisAngle(new CannonVec3(0, 1, 0), yaw);
    return body;
  };
  const floor = new Body({ type: Body.STATIC, material: wood, shape: new Plane() });
  floor.quaternion.setFromAxisAngle(new CannonVec3(1, 0, 0), -Math.PI / 2);
  world.addBody(floor);
  world.addBody(wall(0, -tray.z, 0));
  world.addBody(wall(-tray.x, 0, Math.PI / 2));
  world.addBody(wall(tray.x, 0, -Math.PI / 2));

  world.addBody(wall(0, tray.z - NEAR_RIM_GAP, Math.PI));

  return { world, plastic };
}

function attempt({ tray, random = Math.random }: ThrowOptions) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const { world, plastic } = createWorld(tray);

  const bodies = startingSpots(tray).map(({ x, z }) => {
    const body = new Body({
      mass: 1,
      material: plastic,
      shape: new Box(new CannonVec3(HALF_DIE, HALF_DIE, HALF_DIE)),
      linearDamping: 0.08,
      angularDamping: 0.12,
      sleepSpeedLimit: 0.15,
      sleepTimeLimit: 0.1,
    });
    // Enter physics just after liftoff and aim down the tray.
    const height = between(1.1, 1.6);
    const up = between(1, 3.5);
    const from = z + between(1, 1.2);
    const target = tray.z * between(0.3, 0.85);
    const flight = (up + Math.sqrt(up * up + 2 * GRAVITY * (height - HALF_DIE))) / GRAVITY;
    body.position.set(x, height, from);
    body.quaternion.setFromEuler(between(0, 6.28), between(0, 6.28), between(0, 6.28));
    body.velocity.set(between(-2, 2), up, (target - from) / flight);
    body.angularVelocity.set(between(8, 20), between(-9, 9), between(-10, 10));
    world.addBody(body);
    return body;
  });

  const impacts: Impact[] = [];
  let frame = 0;
  for (const body of bodies) {
    body.addEventListener('collide', (event: { contact: { getImpactVelocityAlongNormal(): number } }) => {
      const speed = Math.abs(event.contact.getImpactVelocityAlongNormal());
      const atMs = (frame / FRAME_RATE) * 1000;
      const last = impacts[impacts.length - 1];
      if (speed > 2.5 && (!last || atMs - last.atMs >= 70)) impacts.push({ atMs, speed });
    });
  }

  const frames: number[] = [];
  let still = 0;
  for (; frame < MAX_FRAMES && still < STILL_FRAMES; frame++) {
    for (const { position: p, quaternion: q } of bodies) {
      frames.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w);
    }
    for (let i = 0; i < STEPS_PER_FRAME; i++) world.step(1 / (FRAME_RATE * STEPS_PER_FRAME));
    const quiet = bodies.every((b) => b.velocity.length() < 0.06 && b.angularVelocity.length() < 0.1);
    still = quiet ? still + 1 : 0;
  }

  const landedFlat = bodies.every(({ position: p, quaternion: q }) => {
    const { level } = topFace([q.x, q.y, q.z, q.w]);
    return (
      level > 0.998 &&
      Math.abs(p.y - HALF_DIE) < 0.04 &&
      Math.abs(p.x) < tray.x &&
      Math.abs(p.z) < tray.z
    );
  });
  return { frames, impacts, settled: still >= STILL_FRAMES && landedFlat };
}

/**
 * Simulates one throw. This is slow enough to stutter on a phone, so run it
 * ahead of time. The colors are decided later, by `landOn`.
 */
export function simulateThrow(options: ThrowOptions): Throw {
  // Dice sometimes end up stacked or leaning on each other. Throw again, as you would by hand.
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const { frames, impacts, settled } = attempt(options);
    if (settled) return { frames, impacts };
  }
  return { frames: restingPose(['red', 'red', 'red'], options.tray), impacts: [] };
}

/**
 * Turns each die, for the whole throw, so the chosen color is the one that ends
 * up on top. A cube looks the same to the physics after a quarter turn, so the
 * motion stays valid without changing the chosen result.
 */
export function landOn(dice: Dice, thrown: Throw): number[] {
  const frames = thrown.frames.slice();
  const last = frames.length - FRAME_STRIDE;
  dice.forEach((kulay, die) => {
    const start = die * DIE_STRIDE + 3;
    const read = (i: number): Quat => [frames[i], frames[i + 1], frames[i + 2], frames[i + 3]];
    const chosen = CUBE_FACES.find((face) => face.kulay === kulay)!;
    const turn = turnBetweenAxes(chosen.n, topFace(read(last + start)).face.n);
    for (let i = start; i < frames.length; i += FRAME_STRIDE) {
      multiply(read(i), turn).forEach((value, k) => (frames[i + k] = value));
    }
  });
  return frames;
}
/** A single frame with the dice in their marked starting spots. */
export function restingPose(dice: Dice, tray: Tray): number[] {
  const spots = startingSpots(tray);
  return dice.flatMap((kulay, die) => {
    const { x, z } = spots[die];
    const chosen = CUBE_FACES.find((face) => face.kulay === kulay)!;
    const q = turnBetweenAxes(chosen.n, [0, 1, 0]);
    return [x, HALF_DIE, z, ...q];
  });
}
