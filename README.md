# Kulay-game

Three color dice with a **Roll Dice!** button, for Android and iOS. The dice start in three
marked spots along the top edge and tumble down the tray when rolled. Once they settle, a popup
shows the three winning colors, including repeats. Tap **Done** to return the dice to their
starting spots with randomly chosen colors face up and enable the next roll.

## Run it

```bash
npm install
npx expo start
```

Scan the QR code with an Expo Go version that supports SDK 57, or press `a` for an Android emulator
or `w` for the browser.

## Check it

```bash
npm test
npm run typecheck
npm run lint
```

## How a roll works

1. `src/lib/dice.ts` picks a pattern: one pair (20%), three matching dice (2.5%), or three distinct
   colors (77.5%). Within each pattern, no color or die position is favored. Starting colors are
   chosen independently of the roll.
2. `src/lib/throw.ts` simulates a throw with cannon-es: gravity, bounces, walls and dice hitting
   each other. The next throw is simulated while the app is idle, so the button responds at once.
3. The dice are turned so the chosen colors end up on top. The motion itself is not changed.
4. `src/lib/draw.ts` draws each frame with Skia, and `src/components/dice-table.tsx` plays it back.

To change how the dice feel, edit `GRAVITY`, `friction`, `restitution` and the starting speeds in
`src/lib/throw.ts`. The dice colors are in `src/lib/dice.ts`.
The artwork on the tray is loaded from `assets/images/tray-logo.svg`.

Built with Expo SDK 57, NativeWind 4 (Tailwind CSS 3), Skia, Reanimated and cannon-es.
