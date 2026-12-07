import { Platform, Pressable, StyleSheet, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { borderWidth, radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

import { useFocusVisible } from './pressable-button';

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const web = Platform.OS === 'web';
  const { focusVisible, onFocus, onBlur } = useFocusVisible();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      // Web: a toggle button reports pressed rather than selected.
      {...(web ? { 'aria-pressed': selected } : {})}
      onPress={onPress}
      onFocus={onFocus}
      onBlur={onBlur}
      style={() => {
        return [
          styles.chip,
          {
            backgroundColor: selected ? theme.brand : theme.backgroundElement,
            borderColor: selected ? theme.brandDeep : theme.border,
          },
          web && ({ cursor: 'pointer' } as ViewStyle),
          web && focusVisible && ({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.brand, outlineOffset: 2 } as ViewStyle),
        ];
      }}>
      <ThemedText type="smallBold" style={{ color: selected ? theme.onBrand : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
