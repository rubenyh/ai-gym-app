import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useRepositories } from '@/db/repositories-context';
import type { SessionDoc } from '@/domain/contracts';
import type { Repositories, SyncMeta } from '@/domain/repositories';
import { useAccount } from '@/features/account/account-provider';
import type { WeeklyGoal } from '@/features/progress/calc/consistency';
import { localDateIn } from '@/features/progress/calc/dates';
import { ALL_HISTORY, readRewardSummary, useFocusedLocalQuery } from '@/features/progress/use-progress-data';

import { confirmedWeek, pendingCelebrations, type Celebration } from './celebrations';

const readAllHistory = (r: Repositories) => r.sessions.history({ limit: ALL_HISTORY });
const readNoHistory = () => null;
const NO_SESSIONS: readonly (SessionDoc & Pick<SyncMeta, 'pendingOps'>)[] = [];
const NO_IDS: readonly string[] = [];
const readSeenKeys = (r: Repositories) => r.celebrations.seenKeys();

/** `step` is the item's 1-based place in this run of celebrations; `total` counts it plus those still waiting. */
type Shown = { repos: Repositories; item: Celebration; step: number; total: number };

/**
 * Next server-confirmed celebration for the focused screen (Home, workout summary). Reads re-run on focus
 * like the progress screens, so set saves in the logger cause no history reads here. An item is marked seen
 * the moment it is shown, so two screens never both show it; it stays `current` until `dismiss()`, which hands
 * over to the next item in the same update (no empty `current` in between, so the overlay's Modal stays open).
 * A screen that already loaded full history (Home's `useProgressData().sessions`) passes it as `sessions` so
 * focus does not trigger a second full-history read. Pass it always or never at a given call site.
 */
export function useCelebrationQueue(opts?: { sessions?: readonly (SessionDoc & Pick<SyncMeta, 'pendingOps'>)[] }): {
  current: Celebration | null;
  dismiss(): void;
  /** Place of `current` in this run (1-based) and the run's length so far, for the progress dots. */
  step: number;
  total: number;
} {
  const repos = useRepositories();
  const focused = useIsFocused();
  const { state } = useAccount();
  const account = state.kind === 'ready' ? state.account : null;
  const goals: WeeklyGoal[] = useMemo(() => account?.goals ?? [], [account]);
  const today = localDateIn(new Date(), account?.settings.timezone ?? 'UTC');

  const ownHistory = useFocusedLocalQuery(opts?.sessions ? readNoHistory : readAllHistory);
  const sessions = opts?.sessions ?? ownHistory ?? NO_SESSIONS;
  const summary = useFocusedLocalQuery(readRewardSummary);
  const seenKeys = useFocusedLocalQuery(readSeenKeys);
  const awarded = summary?.awardedSessionIds ?? NO_IDS;
  const week = useMemo(() => confirmedWeek(sessions, goals, today, awarded), [sessions, goals, today, awarded]);
  const hasWork = useMemo(() => {
    const r = pendingCelebrations({ summary, seen: new Set(seenKeys), week });
    return r.pending.length > 0 || r.markBaseline.length > 0;
  }, [summary, seenKeys, week]);

  // Keyed by account: an item shown for one account never carries over after an account switch.
  const [shown, setShown] = useState<Shown | null>(null);
  // Mirrors `shown` synchronously, so a second dismiss in the same tick sees the hand-over of the first.
  const shownRef = useRef<Shown | null>(null);
  const current = shown?.repos === repos ? shown.item : null;

  // Claims the next item: marks it seen and returns it. The snapshot may be stale (focus just returned, or another
  // screen took an item): decide on fresh reward/seen reads. Only the week comes from the focused history snapshot.
  const claimNext = useCallback((previous: Shown | null): Shown | null => {
    const fresh = pendingCelebrations({ summary: repos.rewardCache.get(), seen: new Set(repos.celebrations.seenKeys()), week });
    if (fresh.markBaseline.length) {
      repos.celebrations.markSeen(fresh.markBaseline);
      return null;
    }
    const item = fresh.pending[0];
    if (!item) return null;
    repos.celebrations.markSeen([item.key]);
    const before = previous?.step ?? 0;
    return { repos, item, step: before + 1, total: before + fresh.pending.length };
  }, [repos, week]);

  useEffect(() => {
    if (!focused || current || !hasWork) return;
    const next = claimNext(null);
    if (!next) return;
    shownRef.current = next;
    // Records the item this screen just claimed in SQLite (external write above). It cannot be derived during
    // render: once marked seen it leaves `pending`, yet must stay on screen until dismissed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown(next);
  }, [focused, current, hasWork, claimNext]);

  // Bound to the item on screen: a repeated call (double tap) or a late call from a previous item is a no-op.
  // The next item is claimed here, not in a later effect, so `current` never passes through null between items.
  const dismiss = useCallback(() => {
    if (!current || shownRef.current?.item !== current) return;
    const next = focused ? claimNext(shownRef.current) : null;
    shownRef.current = next;
    setShown(next);
  }, [current, focused, claimNext]);

  return { current, dismiss, step: current ? shown!.step : 0, total: current ? shown!.total : 0 };
}
