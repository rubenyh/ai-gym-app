import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type NativeSyntheticEvent, type TargetedEvent, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { haptic } from '@/design/haptics';
import { usePressSink } from '@/design/motion';
import { borderWidth, ledge, radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';

export type PressableButtonProps = {
  label: string;
  onPress: () => void;
  /** `warm` is for celebrations only (tokens.json `color.usage.warm`). */
  variant?: 'primary' | 'secondary' | 'warm' | 'ghost';
  size?: 'md' | 'lg';
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

type PressState = { pressed: boolean; hovered?: boolean };

const webOnly = (style: object): ViewStyle => (Platform.OS === 'web' ? (style as ViewStyle) : {});

/** Web-only `:focus-visible` tracking (keyboard focus, not mouse click). Native never touches `matches`. */
export function useFocusVisible() {
  const [focusVisible, setFocusVisible] = useState(false);
  const onFocus = useCallback((e: NativeSyntheticEvent<TargetedEvent>) => {
    if (Platform.OS !== 'web') return;
    const target = e.nativeEvent?.target as unknown as { matches?: (selector: string) => boolean } | undefined;
    let visible = false;
    try {
      visible = !!target?.matches?.(':focus-visible');
    } catch {
      // Selector unsupported: no outline rather than a crash.
    }
    setFocusVisible(visible);
  }, []);
  const onBlur = useCallback(() => setFocusVisible(false), []);
  return { focusVisible, onFocus, onBlur };
}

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
  const { focusVisible, onFocus, onBlur } = useFocusVisible();
  const inactive = busy || disabled;
  const minHeight = size === 'lg' ? 56 : 50;
  const ghost = variant === 'ghost';
  const primary = variant === 'primary';
  const warm = variant === 'warm';
  const faceColor = primary ? theme.brand : warm ? theme.warm : ghost ? 'transparent' : theme.backgroundElement;
  const ledgeColor = primary ? theme.brandDeep : warm ? theme.warmDeep : theme.border;
  const textColor = primary ? theme.onBrand : warm ? theme.onWarm : ghost ? theme.brand : theme.text;

  const handlePress = () => {
    if (inactive) return;
    if (primary || warm) haptic('light');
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
      onFocus={onFocus}
      onBlur={onBlur}
      android_ripple={{ color: theme.backgroundSelected, foreground: true }}
      style={(state) => {
        const { hovered } = state as PressState;
        return [
          styles.root,
          { minHeight, borderRadius: radii.md, opacity: inactive ? 0.5 : 1 },
          webOnly({ cursor: inactive ? 'default' : 'pointer' }),
          focusVisible && webOnly({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.brand, outlineOffset: 2 }),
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
          <ThemedText style={[styles.label, variant === 'secondary' && styles.secondaryLabel, { color: textColor }]}>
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
  face: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  // minWidth 0: a word wider than the button (200 % text) wraps inside it instead of being clipped at both edges.
  label: { fontFamily: 'Nunito_900Black', fontSize: 17, lineHeight: 22, textAlign: 'center', flexShrink: 1, minWidth: 0 },
  secondaryLabel: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
});
