import { useWindowDimensions } from 'react-native';

import { layout } from '@/design/tokens';

/** Desktop layout (HANDOFF §2): from `layout.railBreakpoint` up, the rail shows and screens use their wide layouts. */
export function useIsDesktop(): boolean {
  return useWindowDimensions().width >= layout.railBreakpoint;
}
