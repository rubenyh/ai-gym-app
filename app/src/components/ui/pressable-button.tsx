import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { haptic } from '@/design/haptics';
import { usePressSink } from '@/design/motion';
import { borderWidth, ledge, radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

export type PressableButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'lg';
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

const webOnly = (style: object): ViewStyle => (Platform.OS === 'web' ? (style as ViewStyle) : {});

/** 3D button: a face that sinks into a 4 px ledge. Presses are ignored while busy or disabled. */
export function PressableButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  busy = false,
  disabled = false,
  accessibilityLabel,
  testID,
}: PressableButtonProps) {
  const theme = useTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressSink();
  const inactive = busy || disabled;
  const minHeight = size === 'lg' ? 56 : 48;
  const ghost = variant === 'ghost';
  const primary = variant === 'primary';
  const faceColor = primary ? theme.brand : ghost ? 'transparent' : theme.backgroundElement;
  const ledgeColor = primary ? theme.brandDeep : theme.border;
  const textColor = primary ? theme.onBrand : ghost ? theme.link : theme.text;

  const handlePress = () => {
    if (inactive) return;
    if (primary) haptic('light');
    onPress();
  };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={handlePress}
      onPressIn={ghost ? undefined : onPressIn}
      onPressOut={ghost ? undefined : onPressOut}
      android_ripple={{ color: theme.backgroundSelected, foreground: true }}
      style={(state) => {
        const { hovered, focused } = state as PressState;
        return [
          styles.root,
          { minHeight, borderRadius: radii.md, opacity: inactive ? 0.5 : 1 },
          webOnly({ cursor: inactive ? 'default' : 'pointer' }),
          focused && webOnly({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.brand, outlineOffset: 2 }),
          hovered && !inactive && webOnly({ filter: 'brightness(1.08)' }),
        ];
      }}>
      {ghost ? null : <View style={[styles.ledge, { backgroundColor: ledgeColor, borderRadius: radii.md }]} />}
      <Animated.View
        style={[
          styles.face,
          {
            minHeight: minHeight - (ghost ? 0 : ledge),
            marginBottom: ghost ? 0 : ledge,
            backgroundColor: faceColor,
            borderRadius: radii.md,
          },
          variant === 'secondary' && { borderWidth, borderColor: theme.border },
          ghost ? null : animatedStyle,
        ]}>
        {busy ? <ActivityIndicator color={textColor} /> : icon}
        {busy ? null : (
          <ThemedText type="smallBold" style={[styles.label, { color: textColor }]}>
            {label}
          </ThemedText>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', overflow: 'visible' },
  ledge: { position: 'absolute', top: ledge, bottom: 0, left: 0, right: 0 },
  face: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  label: { textAlign: 'center', flexShrink: 1 },
});
