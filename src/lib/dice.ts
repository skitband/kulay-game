export const KULAY = ['green', 'blue', 'red', 'yellow', 'white', 'pink'] as const;
export type Kulay = (typeof KULAY)[number];
export type Dice = readonly [Kulay, Kulay, Kulay];

export const STARTING_DICE: Dice = ['red', 'yellow', 'blue'];

export const DICE_COLORS: Record<Kulay, readonly [number, number, number]> = {
  green: [0.1, 0.74, 0.33],
  blue: [0.13, 0.42, 1],
  red: [0.93, 0.13, 0.2],
  yellow: [1, 0.82, 0.02],
  white: [1, 1, 1],
  pink: [1, 0.45, 0.75],
};

const TRIPLE_CHANCE = 0.025;
const PAIR_OR_TRIPLE_CHANCE = 0.225;

function pickColor(colors: readonly Kulay[], random: () => number): Kulay {
  return colors[Math.floor(random() * colors.length)];
}

export function randomStartingDice(random: () => number = Math.random): Dice {
  const face = () => pickColor(KULAY, random);
  return [face(), face(), face()];
}

export function rollDice(random: () => number = Math.random): Dice {
  const pattern = random();
  const first = pickColor(KULAY, random);
  if (pattern < TRIPLE_CHANCE) return [first, first, first];

  const otherColors = KULAY.filter((color) => color !== first);
  const second = pickColor(otherColors, random);
  if (pattern < PAIR_OR_TRIPLE_CHANCE) {
    const singleton = Math.floor(random() * 3);
    if (singleton === 0) return [second, first, first];
    if (singleton === 1) return [first, second, first];
    return [first, first, second];
  }

  const third = pickColor(otherColors.filter((color) => color !== second), random);
  return [first, second, third];
}
