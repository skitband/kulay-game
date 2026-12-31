import { Canvas, Picture, useSVG } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef } from 'react';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Dice } from '@/lib/dice';
import { drawDice, drawTray } from '@/lib/draw';
import type { Scene } from '@/lib/scene';
import {
  DIE_STRIDE,
  FRAME_RATE,
  FRAME_STRIDE,
  landOn,
  restingPose,
  simulateThrow,
  type Throw,
} from '@/lib/throw';

const LAUNCH_FRAMES = 10;
const FRAME_MS = 1000 / FRAME_RATE;
const HARD_IMPACT = 7;

function reportLogoError(error: Error) {
  console.warn('Could not load the tray logo.', error);
}

export type DiceTableProps = {
  scene: Scene;
  dice: Dice;
  /** Increase to throw the dice again; zero restores the starting pose. */
  rollId: number;
  rolling: boolean;
  onSettled: () => void;
};

/** Reads a pose between two frames, so playback stays smooth on 90 and 120 Hz screens. */
function samplePose(frames: number[], time: number): number[] {
  'worklet';
  const lastFrame = frames.length / FRAME_STRIDE - 1;
  const clamped = Math.min(Math.max(time, 0), lastFrame);
  const from = Math.floor(clamped);
  const to = Math.min(from + 1, lastFrame);
  const t = clamped - from;
  const pose: number[] = [];
  for (let die = 0; die < 3; die++) {
    const a = from * FRAME_STRIDE + die * DIE_STRIDE;
    const b = to * FRAME_STRIDE + die * DIE_STRIDE;
    for (let i = 0; i < 3; i++) pose.push(frames[a + i] + (frames[b + i] - frames[a + i]) * t);

    let dot = 0;
    for (let i = 3; i < 7; i++) dot += frames[a + i] * frames[b + i];
    const sign = dot < 0 ? -1 : 1;
    const q = [3, 4, 5, 6].map((i) => frames[a + i] * (1 - t) + frames[b + i] * sign * t);
    const length = Math.hypot(q[0], q[1], q[2], q[3]);
    for (const value of q) pose.push(value / length);
  }
  return pose;
}

export default function DiceTable({ scene, dice, rollId, rolling, onSettled }: DiceTableProps) {
  const { tray } = scene;
  const nextThrow = useRef<Throw | null>(null);
  const playedRoll = useRef(0);

  const frames = useSharedValue(restingPose(dice, tray));
  // Negative time interpolates from the starting spots to the first simulated pose.
  const time = useSharedValue(0);

  // Simulate the next throw while nothing is moving, so pressing Roll responds at once.
  useEffect(() => {
    if (rolling) return;
    nextThrow.current = null;
    const idle = setTimeout(() => {
      nextThrow.current = simulateThrow({ tray });
    }, 50);
    return () => clearTimeout(idle);
  }, [rolling, tray]);

  useEffect(() => {
    if (rollId === 0) {
      playedRoll.current = 0;
      frames.set(restingPose(dice, tray));
      time.set(0);
      return;
    }

    // Layout changes must not replay the current roll.
    if (rollId === playedRoll.current) return;
    playedRoll.current = rollId;

    const thrown = nextThrow.current ?? simulateThrow({ tray });
    nextThrow.current = null;
    const path = landOn(dice, thrown);
    const lastFrame = path.length / FRAME_STRIDE - 1;
    const durationMs = (LAUNCH_FRAMES + lastFrame) * FRAME_MS;

    const timers = thrown.impacts.map(({ atMs, speed }) =>
      setTimeout(() => {
        const strength =
          speed > HARD_IMPACT ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
        Haptics.impactAsync(strength).catch(() => {});
      }, LAUNCH_FRAMES * FRAME_MS + atMs),
    );

    time.set(-LAUNCH_FRAMES);
    frames.set([...frames.get().slice(-FRAME_STRIDE), ...path]);
    time.set(
      withTiming(lastFrame, { duration: durationMs, easing: Easing.linear }, (done) => {
        if (done) scheduleOnRN(onSettled);
      }),
    );

    return () => timers.forEach(clearTimeout);
  }, [rollId, dice, tray, onSettled, frames, time]);

  const logo = useSVG(require('../../assets/images/tray-logo.svg'), reportLogoError);
  const trayPicture = useMemo(() => drawTray(scene, logo), [scene, logo]);
  const dicePicture = useDerivedValue(() => {
    const elapsed = time.get();
    const frame = elapsed < 0 ? 1 + elapsed / LAUNCH_FRAMES : 1 + elapsed;
    return drawDice(scene, samplePose(frames.get(), frame));
  });

  return (
    <Canvas style={{ width: scene.width, height: scene.height }}>
      <Picture picture={trayPicture} />
      <Picture picture={dicePicture} />
    </Canvas>
  );
}
