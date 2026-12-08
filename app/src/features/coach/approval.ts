import {
  coachApprovalDoc,
  coachDraftContent,
  type CoachApprovalDoc,
  type CoachDraftContent,
  type CoachDraftResponse,
  type LoadMode,
  type ProgramDoc,
  type RoutineDoc,
} from '@/domain/contracts';
import type { SyncMeta } from '@/domain/repositories';
import type { Locale, Translate } from '@/i18n';

/** COACH-02: a draft becomes a program only through this explicit approval command. */

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** ISO weekday (1 = Monday) in the app language: 'short' "Mon"/"lun", 'narrow' "M"/"L", 'long' "Monday"/"lunes". */
export function weekdayName(w: number, locale: Locale, style: 'short' | 'narrow' | 'long' = 'short'): string {
  // 2024-01-01 is a Monday.
  const s = new Intl.DateTimeFormat(locale, { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, w)));
  return s.charAt(0).toUpperCase() + s.slice(1).replace('.', '');
}

/** ~minutes of one draft day: 45 s per set plus its rest (90 s when unset), like routineMinutes. */
export function dayMinutes(day: CoachDraftContent['days'][number]): number {
  const seconds = day.exercises.reduce((sum, e) => sum + e.sets * (45 + (e.restSeconds ?? 90)), 0);
  return Math.max(1, Math.round(seconds / 60));
}

/** Average ~minutes per training day of a draft. */
export function draftMinutes(content: CoachDraftContent): number {
  if (!content.days.length) return 0;
  return Math.round(content.days.reduce((sum, d) => sum + dayMinutes(d), 0) / content.days.length);
}

/** User edits are validated again against the frozen draft contract before approval. */
export function validateEdited(content: CoachDraftContent, t: Translate): string | null {
  const r = coachDraftContent.safeParse(content);
  if (r.success) {
    const bad = content.days.flatMap((d) => d.exercises).find((e) => e.repsMin > e.repsMax);
    return bad ? t('draft.errReps', { name: bad.exerciseName }) : null;
  }
  const issue = r.error.issues[0];
  if (issue.path.includes('exercises') && issue.code === 'too_small') return t('draft.errEmptyDay');
  return t('draft.errCheck', { path: issue.path.join(' › '), message: issue.message });
}

type Active = (ProgramDoc & SyncMeta) | null;

/** The local active program no longer matches what the draft was generated against (stale draft). */
export function isStale(draft: CoachDraftResponse, active: Active): boolean {
  return (active?.id ?? null) !== draft.baseProgramId || (active?.serverRevision ?? null) !== draft.baseProgramRevision;
}

export function buildApprovalDoc(
  approvalId: string,
  draft: CoachDraftResponse,
  content: CoachDraftContent,
  newId: () => string,
  loadModeOf: (exerciseKey: string) => LoadMode,
): CoachApprovalDoc {
  const routines: RoutineDoc[] = content.days.map((day) => ({
    id: newId(),
    name: day.routineName,
    notes: '',
    archived: false,
    origin: 'coach',
    exercises: day.exercises.map((e, position) => ({
      id: newId(),
      position,
      exerciseKey: e.exerciseKey,
      exerciseName: e.exerciseName,
      notes: e.repsMin === e.repsMax ? `${e.repsMax} reps` : `${e.repsMin}–${e.repsMax} reps`,
      restSeconds: e.restSeconds,
      // No invented loads: targets carry reps only; the user picks the weight (AI_COACH.md).
      sets: Array.from({ length: e.sets }, (_, i) => ({
        id: newId(),
        position: i,
        targetReps: e.repsMax,
        targetLoadGrams: null,
        loadMode: loadModeOf(e.exerciseKey),
      })),
    })),
  }));
  return coachApprovalDoc.parse({
    approvalId,
    draftId: draft.draftId,
    baseProgramId: draft.baseProgramId,
    baseProgramRevision: draft.baseProgramRevision,
    program: {
      id: newId(),
      name: content.title,
      active: true,
      origin: 'coach',
      coachDraftId: draft.draftId,
      days: content.days.map((d, i) => ({ weekday: d.weekday, routineId: routines[i].id })),
    },
    routines,
  });
}

/** Human-readable differences between the active program and the draft, per weekday. */
export function changeSummary(
  content: CoachDraftContent,
  active: Active,
  routineOf: (id: string) => RoutineDoc | null,
  t: Translate,
  locale: Locale,
): string[] {
  if (!active) return [t('draft.change.first')];
  const before = new Map(active.days.map((d) => [d.weekday, routineOf(d.routineId)?.exercises.map((e) => e.exerciseName) ?? []]));
  const after = new Map(content.days.map((d) => [d.weekday, d.exercises.map((e) => e.exerciseName)]));
  const lines: string[] = [t('draft.change.replaces', { name: active.name })];
  for (let w = 1; w <= 7; w++) {
    const day = weekdayName(w, locale);
    const b = before.get(w);
    const a = after.get(w);
    if (!b && !a) continue;
    if (!b) lines.push(t('draft.change.newDay', { day }));
    else if (!a) lines.push(t('draft.change.rest', { day }));
    else {
      const added = a.filter((n) => !b.includes(n));
      const removed = b.filter((n) => !a.includes(n));
      if (added.length || removed.length) {
        const changes = [
          added.length ? t('draft.change.adds', { list: added.join(', ') }) : '',
          removed.length ? t('draft.change.removes', { list: removed.join(', ') }) : '',
        ].filter(Boolean);
        lines.push(t('draft.change.diff', { day, changes: changes.join('; ') }));
      } else lines.push(t('draft.change.same', { day }));
    }
  }
  return lines;
}
