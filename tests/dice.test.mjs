import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HALF_DIE, topFace } from '../src/lib/cube.ts';
import { KULAY, randomStartingDice, rollDice } from '../src/lib/dice.ts';
import { createScene, project } from '../src/lib/scene.ts';
import {
  DIE_STRIDE,
  FRAME_STRIDE,
  STARTING_SPOT_HALF_SIZE,
  landOn,
  restingPose,
  simulateThrow,
  startingSpots,
} from '../src/lib/throw.ts';

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lastFrame = (frames) => frames.slice(-FRAME_STRIDE);
const colorsOnTop = (frame) =>
  [0, 1, 2].map((die) => {
    const q = frame.slice(die * DIE_STRIDE + 3, die * DIE_STRIDE + 7);
    return topFace(q).face.kulay;
  });

test('starting dice cover all six colors evenly across the random range', () => {
  const seen = KULAY.map((_, i) => randomStartingDice(() => (i + 0.5) / 6)[0]);
  assert.deepEqual(seen, [...KULAY]);
  assert.equal(randomStartingDice(() => 0.999999999)[2], 'pink');
});

test('rolls have 2.5% triples, 20% pairs and 77.5% distinct colors', () => {
  const counts = [0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const samples = [(i + 0.5) / 400, 0.42, 0.72, 0.26];
    const dice = rollDice(() => samples.shift());
    counts[new Set(dice).size - 1]++;
  }
  assert.deepEqual(counts, [10, 80, 310]);

  for (const [pattern, distinctColors] of [[0, 1], [0.025, 2], [0.225, 3], [0.999999999, 3]]) {
    const samples = [pattern, 0, 0, 0];
    assert.equal(new Set(rollDice(() => samples.shift())).size, distinctColors);
  }
});

test('each die position can hold the unmatched color in a pair', () => {
  for (let position = 0; position < 3; position++) {
    const samples = [0.1, 0, 0.99, (position + 0.5) / 3];
    const dice = rollDice(() => samples.shift());
    const expected = ['green', 'green', 'green'];
    expected[position] = 'pink';
    assert.deepEqual(dice, expected);
  }
});

test('the resting pose shows the requested colors', () => {
  for (const kulay of KULAY) {
    assert.deepEqual(colorsOnTop(restingPose([kulay, kulay, kulay], { x: 2.1, z: 3 })), [kulay, kulay, kulay]);
  }
});

test('dice launch from the top spots and travel down the tray', () => {
  for (const { width, height } of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
    const scene = createScene({ width, height, top: 0, bottom: 80, margin: 16 });
    const rest = restingPose(['red', 'yellow', 'blue'], scene.tray);
    const { frames } = simulateThrow({ tray: scene.tray, random: seeded(7) });
    const yAt = (frames, offset) => project(scene, frames.slice(offset, offset + 3)).y;
    for (let die = 0; die < FRAME_STRIDE; die += DIE_STRIDE) {
      const start = yAt(rest, die);
      const launch = yAt(frames, die);
      const inFlight = yAt(frames, 10 * FRAME_STRIDE + die);
      assert.ok(launch > start && launch < scene.centerY, 'liftoff stays in the top half');
      assert.ok(inFlight > launch, 'dice travel down after liftoff');
    }
  }
});

for (const tray of [
  { x: 2.1, z: 2.4 },
  { x: 2.1, z: 4 },
]) {
  test(`ready dice sit in the marked spots next to the top edge of a ${tray.x}x${tray.z} tray`, () => {
    const frame = restingPose(['red', 'yellow', 'blue'], tray);
    for (const [die, { x, z }] of startingSpots(tray).entries()) {
      const gap = tray.z + z - STARTING_SPOT_HALF_SIZE;
      assert.ok(gap > 0 && gap < 0.25, 'spot is inside and close to the back wall');
      assert.equal(frame[die * DIE_STRIDE], x);
      assert.equal(frame[die * DIE_STRIDE + 2], z);
    }
  });

  test(`throws land flat, apart and on the rolled colors in a ${tray.x}x${tray.z} tray`, () => {
    const random = seeded(7);
    for (let i = 0; i < 60; i++) {
      const dice = rollDice(random);
      const frames = landOn(dice, simulateThrow({ tray, random }));
      const end = lastFrame(frames);

      assert.ok(frames.length > FRAME_STRIDE * 30, 'the throw is animated');
      assert.ok(frames.every(Number.isFinite));
      assert.deepEqual(colorsOnTop(end), [...dice]);
      for (let a = 0; a < 3; a++) {
        const [x, y, z] = end.slice(a * DIE_STRIDE);
        assert.ok(Math.abs(y - HALF_DIE) < 0.04, `die rests on the floor, y=${y}`);
        assert.ok(Math.abs(x) < tray.x && Math.abs(z) < tray.z, 'die stays in the tray');
        for (let b = a + 1; b < 3; b++) {
          const [bx, , bz] = end.slice(b * DIE_STRIDE);
          assert.ok(Math.hypot(x - bx, z - bz) > 2 * HALF_DIE - 0.05, 'dice do not overlap');
        }
      }
    }
  });
}
