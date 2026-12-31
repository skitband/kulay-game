import { Text, View } from 'react-native';

import { DICE_COLORS, type Dice } from '@/lib/dice';

export function DiceColors({ dice }: { dice: Dice }) {
  return (
    <View className="flex-row flex-wrap justify-center gap-2">
      {dice.map((color, index) => {
        const rgb = DICE_COLORS[color].map((channel) => Math.round(channel * 255)).join(', ');
        return (
          <View key={index} className="flex-row items-center gap-2 rounded-full bg-[#362457] px-3 py-1">
            <View
              className="h-3.5 w-3.5 rounded-sm"
              style={{ backgroundColor: `rgb(${rgb})` }}
            />
            <Text className="font-display text-sm capitalize text-white">{color}</Text>
          </View>
        );
      })}
    </View>
  );
}
