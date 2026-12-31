import { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DiceColors } from '@/components/dice-colors';
import { DiceStage } from '@/components/dice-stage';
import { randomStartingDice, rollDice, STARTING_DICE, type Dice } from '@/lib/dice';
import { createScene } from '@/lib/scene';

const BUTTON_HEIGHT = 64;
const MARGIN = 16;

export default function DiceScreen() {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [roll, setRoll] = useState<{
    id: number;
    dice: Dice;
    startingDice: Dice;
    phase: 'ready' | 'rolling' | 'result';
  }>({
    id: 0,
    dice: STARTING_DICE,
    startingDice: STARTING_DICE,
    phase: 'ready',
  });
  const ready = roll.phase === 'ready';
  const rolling = roll.phase === 'rolling';
  const trayDice = ready ? roll.startingDice : roll.dice;

  const buttonBottom = Math.max(insets.bottom, MARGIN);
  const trayTop = insets.top;
  const trayBottom = buttonBottom + BUTTON_HEIGHT;
  const scene = useMemo(
    () =>
      size.width > MARGIN * 2 && size.height > trayTop + trayBottom + MARGIN * 2
        ? createScene({
            ...size,
            top: trayTop,
            bottom: trayBottom,
            margin: MARGIN,
          })
        : null,
    [size, trayTop, trayBottom],
  );
  const rollDisabled = !ready || !scene;

  const settle = useCallback(() => {
    setRoll((current) =>
      current.phase === 'rolling' ? { ...current, phase: 'result' } : current,
    );
  }, []);

  function resetRound() {
    const startingDice = randomStartingDice();
    setRoll((current) =>
      // Keep the result colors in the popup while it fades out.
      current.phase === 'result' ? { ...current, id: 0, startingDice, phase: 'ready' } : current,
    );
  }

  return (
    <View
      className="flex-1 overflow-hidden bg-night"
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
    >
      <View
        pointerEvents="none"
        testID="dice"
        accessible
        accessibilityRole="image"
        accessibilityLiveRegion="polite"
        accessibilityLabel={
          rolling
            ? 'Rolling'
            : `${ready ? 'Dice in starting spots' : 'Dice show'} ${trayDice.join(', ')}`
        }
        className="absolute inset-0"
      >
        {scene && (
          <DiceStage
            scene={scene}
            dice={trayDice}
            rollId={roll.id}
            rolling={rolling}
            onSettled={settle}
          />
        )}
      </View>

      <View className="absolute inset-x-4 items-center" style={{ bottom: buttonBottom }}>
        <Pressable
          accessibilityRole="button"
          disabled={rollDisabled}
          onPress={() => {
            const dice = rollDice();
            setRoll((current) =>
              current.phase === 'ready'
                ? { ...current, id: current.id + 1, dice, phase: 'rolling' }
                : current,
            );
          }}
          style={{ height: BUTTON_HEIGHT }}
          className={`w-full max-w-md items-center justify-center rounded-3xl bg-gold active:opacity-80 ${
            rollDisabled ? 'opacity-40' : ''
          }`}
        >
          <Text className="font-display text-2xl text-gold-dark">Roll Dice!</Text>
        </Pressable>
      </View>

      <Modal
        transparent
        animationType="fade"
        visible={roll.phase === 'result'}
        onRequestClose={resetRound}
      >
        <View className="flex-1 items-center justify-center bg-black/70 px-4">
          <View
            testID="winning-combination"
            accessibilityViewIsModal
            className="w-full max-w-sm gap-5 rounded-3xl border border-[#66518C] bg-[#241548] p-5"
          >
            <Text accessibilityRole="header" className="text-center font-display text-2xl text-gold">
              Winning combination
            </Text>
            <DiceColors dice={roll.dice} />
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Returns the dice to their starting spots with random colors face up"
              onPress={resetRound}
              className="min-h-12 items-center justify-center rounded-2xl bg-gold px-4 py-2 active:opacity-80"
            >
              <Text className="font-display text-lg text-gold-dark">Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
