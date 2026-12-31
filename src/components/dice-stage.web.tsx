import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { DiceTableProps } from './dice-table';

/** In the browser, Skia is a WebAssembly file that has to load before the table can be imported. */
export function DiceStage(props: DiceTableProps) {
  return <WithSkiaWeb getComponent={() => import('./dice-table')} componentProps={props} />;
}
