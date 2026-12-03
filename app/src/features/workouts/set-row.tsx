import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { FormMessage } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { PerformedSet } from '@/domain/contracts';
import { formatWeight, parseWeight, type WeightUnit } from '@/domain/units';
import { haptic } from '@/design/haptics';
import { useEntering, usePressSink } from '@/design/motion';
import { radii } from '@/design/tokens';
import { useTheme } from '@/hooks/use-theme';
import { createTranslator, useT, type Translate } from '@/i18n';

import { confirmDestructive, parseReps } from './common';

export type SetRowHandlers = {
  onCommitReps: (reps: number | null) => void;
  onCommitLoad: (grams: number | null) => void;
  /** Returns false when the write failed (nothing changed); void/true otherwise. */
  onToggle: (completed: boolean) => boolean | void;
  onRemove: () => void;
};

/** Fixed-width columns (index, inputs, check) stop scaling here so values never clip at large system text. */
export const FONT_CAP = 1.4;

/**
 * Below this window width the one-line row (≈300 px plus screen and card padding) no longer fits, e.g. 375 px
 * phones or 200 % browser zoom (195 px): the row then wraps its controls and labels each field itself.
 */
export const COMPACT_SET_ROW_WIDTH = 380;

function useCompactSetRow() {
  return useWindowDimensions().width < COMPACT_SET_ROW_WIDTH;
}

const english = createTranslator('en');

export function loadLabel(mode: PerformedSet['loadMode'], unit: WeightUnit, t: Translate = english) {
  return t(mode === 'assisted' ? 'logger.assistance' : 'logger.weight', { unit });
}

export function targetText(targetReps: number | null, targetLoadGrams: number | null, unit: WeightUnit, t: Translate = english) {
  if (targetReps === null && targetLoadGrams === null) return null;
  const parts = [targetReps !== null ? t('logger.targetReps', { reps: targetReps }) : null, targetLoadGrams !== null ? formatWeight(targetLoadGrams, unit) : null];
  return t('logger.target', { parts: parts.filter(Boolean).join(' × ') });
}

/** Column header for the dense set rows; shares the row's column widths. */
export function SetHeader({ unit }: { unit: WeightUnit }) {
  const t = useT();
  // Compact rows label their own fields; header columns would not line up with wrapped controls.
  if (useCompactSetRow()) return null;
  // One line each: a header word never breaks mid-word; at very large text it ends in an ellipsis instead.
  return (
    <View style={styles.row} accessible={false}>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.index}>
        #
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.previous}>
        {t('logger.previous')}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={[styles.col, styles.center]}>
        {unit}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={[styles.col, styles.center]}>
        {t('logger.reps')}
      </ThemedText>
      <View style={styles.spacer} />
    </View>
  );
}

/**
 * One performed set. Text is committed on blur/submit and before completing, so a tap on "Complete"
 * while the keyboard is open never loses typed reps. Key the row by set id only: a commit must not remount it
 * (that dropped focus and the other field's typed text).
 */
export function SetRow({
  set,
  index,
  unit,
  previous = null,
  handlers,
}: {
  set: PerformedSet;
  index: number;
  unit: WeightUnit;
  /** Previous result for this set position, already formatted. */
  previous?: string | null;
  handlers: SetRowHandlers;
}) {
  const theme = useTheme();
  const t = useT();
  const pop = useEntering('pop');
  const sink = usePressSink();
  // Completion state requested by a press that has not landed in `set` yet; blocks a double tap.
  const requested = useRef<boolean | null>(null);
  useEffect(() => {
    requested.current = null;
  }, [set.completed]);
  const [repsText, setRepsText] = useState(set.reps === null ? '' : String(set.reps));
  const [loadText, setLoadText] = useState(formatWeight(set.loadGrams, unit, false));
  const [error, setError] = useState<string | null>(null);
  // Stored values changed outside this input (undo, server pull, unit switch): show them. A commit of the
  // field being typed into round-trips to the same value; the other field keeps its in-progress text.
  const [shown, setShown] = useState({ reps: set.reps, loadGrams: set.loadGrams, unit });
  if (shown.reps !== set.reps || shown.loadGrams !== set.loadGrams || shown.unit !== unit) {
    if (shown.reps !== set.reps) setRepsText(set.reps === null ? '' : String(set.reps));
    if (shown.loadGrams !== set.loadGrams || shown.unit !== unit) setLoadText(formatWeight(set.loadGrams, unit, false));
    setShown({ reps: set.reps, loadGrams: set.loadGrams, unit });
  }
  const n = index + 1;
  const showLoad = set.loadMode !== 'bodyweight';

  /** Returns the committed reps value, or undefined when the input is invalid. */
  function commitReps(): number | null | undefined {
    const reps = parseReps(repsText);
    if (Number.isNaN(reps)) {
      setError(t('logger.repsInvalid'));
      return undefined;
    }
    if (reps !== set.reps) handlers.onCommitReps(reps);
    setError(null);
    return reps;
  }

  function commitLoad(): boolean {
    if (!showLoad) return true;
    const grams = parseWeight(loadText, unit);
    if (grams !== null && (Number.isNaN(grams) || grams > 1_000_000)) {
      setError(t('logger.loadInvalid', { unit }));
      return false;
    }
    if (grams !== set.loadGrams) handlers.onCommitLoad(grams);
    setError(null);
    return true;
  }

  function toggle() {
    // A press while an earlier one has not landed yet is ignored (double tap = one toggle).
    if (requested.current !== null && requested.current !== set.completed) return;
    if (set.completed) {
      requested.current = false;
      if (handlers.onToggle(false) === false) requested.current = null;
      return;
    }
    const reps = commitReps();
    if (reps === undefined || !commitLoad()) return;
    if (reps === null || reps <= 0) {
      setError(t('logger.repsRequired'));
      return;
    }
    requested.current = true;
    if (handlers.onToggle(true) === false) {
      // The write failed: allow a retry and give no success feedback.
      requested.current = null;
      return;
    }
    // Feedback only after the write returned; it is never awaited.
    haptic('select');
  }

  function confirmRemove() {
    confirmDestructive(t('logger.removeSetTitle'), t('logger.removeSetBody', { n }), t('logger.remove'), handlers.onRemove, t('logger.cancel'));
  }

  const inputStyle = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.borderStrong }];
  const target = targetText(set.targetReps, set.targetLoadGrams, unit, t);
  const label = loadLabel(set.loadMode, unit, t);
  const web = Platform.OS === 'web';
  const compact = useCompactSetRow();
  const columnStyle = compact ? styles.fieldInput : styles.col;

  const indexText = (
    <ThemedText type="number" maxFontSizeMultiplier={FONT_CAP} style={styles.index}>
      {n}
    </ThemedText>
  );
  const previousText = (
    <ThemedText type="small" themeColor="textSecondary" style={styles.previous}>
      {compact ? t('logger.previousValue', { value: previous ?? '—' }) : (previous ?? '—')}
    </ThemedText>
  );
  const loadInput = showLoad ? (
    <TextInput
      accessibilityLabel={t('logger.setLoad', { n, label })}
      keyboardType="decimal-pad"
      value={loadText}
      onChangeText={setLoadText}
      onBlur={commitLoad}
      onSubmitEditing={commitLoad}
      placeholder={set.targetLoadGrams !== null ? formatWeight(set.targetLoadGrams, unit, false) : '—'}
      placeholderTextColor={theme.textSecondary}
      maxFontSizeMultiplier={FONT_CAP}
      style={[inputStyle, columnStyle, styles.numberInput]}
    />
  ) : (
    <ThemedText type="small" themeColor="textSecondary" accessibilityLabel={t('logger.bodyweight')} style={[columnStyle, styles.center]}>
      {t('logger.bodyweightShort')}
    </ThemedText>
  );
  const repsInput = (
    <TextInput
      accessibilityLabel={t('logger.setReps', { n })}
      keyboardType="number-pad"
      value={repsText}
      onChangeText={setRepsText}
      onBlur={commitReps}
      // Web: Enter in the last field completes the set. Native keeps commit-only (the keyboard "done" key).
      onSubmitEditing={web && !set.completed ? toggle : commitReps}
      placeholder={set.targetReps !== null ? String(set.targetReps) : '0'}
      placeholderTextColor={theme.textSecondary}
      maxFontSizeMultiplier={FONT_CAP}
      style={[inputStyle, columnStyle, styles.numberInput]}
    />
  );
  const buttons = (
    <View style={styles.row}>
      <Animated.View style={sink.animatedStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={set.completed ? t('logger.completedSet', { n }) : t('logger.completeSet', { n })}
          accessibilityState={{ selected: set.completed }}
          {...(web ? { 'aria-pressed': set.completed } : {})}
          onPress={toggle}
          onPressIn={sink.onPressIn}
          onPressOut={sink.onPressOut}
          style={[
            styles.check,
            {
              backgroundColor: set.completed ? theme.success : theme.backgroundElement,
              borderColor: set.completed ? theme.successDeep : theme.borderStrong,
            },
          ]}>
          {set.completed ? (
            <Animated.View entering={pop}>
              <ThemedText type="heading" maxFontSizeMultiplier={FONT_CAP} style={{ color: theme.onBrand }}>
                ✓
              </ThemedText>
            </Animated.View>
          ) : null}
        </Pressable>
      </Animated.View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('logger.removeSet', { n })} onPress={confirmRemove} style={styles.more}>
        <ThemedText type="heading" themeColor="textSecondary">
          …
        </ThemedText>
      </Pressable>
    </View>
  );

  return (
    <View style={styles.wrap}>
      {compact ? (
        <>
          <View style={styles.row}>
            {indexText}
            {previousText}
          </View>
          {/* Same DOM order as the wide row (weight → reps → complete → remove); lines wrap left to right. */}
          <View testID="set-controls" style={[styles.row, styles.wrapRow]}>
            <View style={styles.field}>
              <FieldLabel text={unit} />
              {loadInput}
            </View>
            <View style={styles.field}>
              <FieldLabel text={t('logger.reps')} />
              {repsInput}
            </View>
            {buttons}
          </View>
        </>
      ) : (
        <View testID="set-controls" style={styles.row}>
          {indexText}
          {previousText}
          {loadInput}
          {repsInput}
          {buttons}
        </View>
      )}
      {target ? (
        <ThemedText type="small" themeColor="textSecondary">
          {target}
        </ThemedText>
      ) : null}
      <FormMessage text={error} />
    </View>
  );
}

/** Visible field label in the compact row; the input keeps its full accessible name, so this is hidden from AT. */
function FieldLabel({ text }: { text: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" aria-hidden importantForAccessibility="no-hide-descendants">
      {text}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.half, paddingVertical: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  index: { width: 22, flexShrink: 0 },
  // Takes the leftover width and wraps (never truncates) so long copy cannot push the row sideways. Never
  // narrower than the header word ("Previous" 54.7 px, "Anterior" 52.7 px in Nunito SemiBold 14).
  previous: { flex: 1, minWidth: 58 },
  // 64 px when there is room; shrinks to 54 (still fits "102.5" at 16 px) so `previous` keeps its 58 px down to
  // the 380 px compact threshold: 22 + 58 + 2 × 54 + 92 + 4 gaps = 296 = 380 − screen, card padding and border.
  col: { flexBasis: 64, flexShrink: 1, minWidth: 54 },
  center: { textAlign: 'center' },
  spacer: { width: 44 + 44 + Spacing.one },
  wrapRow: { flexWrap: 'wrap' },
  // Compact field: grows to the wrapped line's width, never narrower than a 64 px input.
  field: { flexGrow: 1, flexBasis: 64, minWidth: 64, gap: Spacing.half },
  fieldInput: { alignSelf: 'stretch' },
  numberInput: { textAlign: 'center' },
  input: { minHeight: 44, borderRadius: radii.md, borderWidth: 1, paddingHorizontal: Spacing.one, fontFamily: 'Nunito_700Bold', fontSize: 16, fontVariant: ['tabular-nums'] },
  check: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
