import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { act } from 'react';
import type { ReactNode } from 'react';
import { router } from 'expo-router';

import { coachApprovalDoc, type CoachDraftResponse } from '@/domain/contracts';
import { CoachApiError, coachClient } from '@/services/coach-client';

import { createTranslator } from '@/i18n';

import { changeSummary } from './approval';
import { exampleReply, type CoachChat } from './chat';
import { CoachScreen } from './coach-screen';
import { DraftReviewScreen } from './draft-review-screen';
import { coachQueryClient } from './ui';

jest.mock('@/features/account/team', () => ({ useTeam: () => ({ coach: 0, pet: 0 }) }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
// The character has its own tests; here it only needs to render nothing (the Rive runtime is ESM-only in Jest).
jest.mock('@/components/characters/characters', () => ({ CoachCharacter: () => null, coachName: () => 'Marco' }));
let mockDesktop = false;
jest.mock('@/hooks/use-desktop', () => ({ useIsDesktop: () => mockDesktop }));
jest.mock('@react-native-community/netinfo', () => ({ useNetInfo: () => ({ isConnected: true }) }));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockUuid).padStart(12, '0')}`,
}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  router: { push: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ draftId: 'aaaaaaaa-0000-4000-8000-000000000001' }),
}));
jest.mock('@/features/account/account-provider', () => ({
  useAccount: () => ({ state: { kind: 'ready', userId: 'u1', account: { settings: { lengthUnit: 'cm' } } } }),
}));
jest.mock('./profile', () => ({
  ...jest.requireActual('./profile'),
  fetchTrainingProfile: jest.fn(async () => ({
    goal: 'strength', age: 30, heightCm: 180, experience: 'beginner', equipment: [],
    limitations: null, availableWeekdays: [1, 3], sessionMinutes: 45,
  })),
}));
jest.mock('@/services/coach-client', () => ({
  ...jest.requireActual('@/services/coach-client'),
  coachApiUrl: () => 'http://coach.test',
  coachClient: { createDraft: jest.fn(), getDraft: jest.fn(), cancelDraft: jest.fn() },
}));

const mockRepos = {
  programs: { active: jest.fn((): unknown => null), list: jest.fn((): unknown[] => []), applyCoachApproval: jest.fn() },
  routines: { get: jest.fn(() => null) },
  catalog: { get: jest.fn(() => ({ loadMode: 'bodyweight' })) },
};
jest.mock('@/db/repositories-context', () => ({
  useRepositories: () => mockRepos,
  useLocalQuery: (read: (r: unknown) => unknown) => read(mockRepos),
}));

const client = coachClient as jest.Mocked<typeof coachClient>;
const DRAFT_ID = 'aaaaaaaa-0000-4000-8000-000000000001';

const readyDraft: CoachDraftResponse = {
  draftId: DRAFT_ID,
  requestId: 'bbbbbbbb-0000-4000-8000-000000000001',
  status: 'ready',
  baseProgramId: null,
  baseProgramRevision: null,
  draft: {
    title: 'Two day plan',
    explanation: 'Full body twice a week.',
    assumptions: ['Choose a starting weight you can control.'],
    days: [
      {
        weekday: 1,
        routineName: 'Full body A',
        exercises: [
          { exerciseKey: 'catalog:0001', exerciseName: 'Push-up', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
          { exerciseKey: 'catalog:0003', exerciseName: 'Inverted Row', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
        ],
      },
    ],
  },
  clarification: null,
  error: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  coachQueryClient.clear();
  mockRepos.programs.active.mockReturnValue(null);
  mockRepos.programs.list.mockReturnValue([]);
});

describe('draft review (COACH-02)', () => {
  it('applies the draft only on explicit approval, once, with the base revision', async () => {
    client.getDraft.mockResolvedValue(readyDraft);
    await render(<DraftReviewScreen />);
    await screen.findByText('Approve and activate');
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.changeText(screen.getByLabelText('Push-up sets'), '4');
    await fireEvent.press(screen.getByLabelText('Remove Inverted Row'));
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Approve and activate'));
    expect(mockRepos.programs.applyCoachApproval).toHaveBeenCalledTimes(1);
    const doc = coachApprovalDoc.parse(mockRepos.programs.applyCoachApproval.mock.calls[0][0]);
    expect(doc.draftId).toBe(DRAFT_ID);
    expect(doc.baseProgramId).toBeNull();
    expect(doc.baseProgramRevision).toBeNull();
    expect(doc.program).toMatchObject({ active: true, origin: 'coach', coachDraftId: DRAFT_ID });
    expect(doc.routines[0].exercises).toHaveLength(1);
    expect(doc.routines[0].exercises[0].sets).toHaveLength(4);
    expect(doc.routines[0].exercises[0].sets.every((s) => s.targetLoadGrams === null && s.loadMode === 'bodyweight')).toBe(true);
    expect(await screen.findByText(/Pending sync/)).toBeTruthy();
    expect(screen.queryByText('Approve and activate')).toBeNull();
  });

  it('rejects invalid edits without applying anything', async () => {
    client.getDraft.mockResolvedValue(readyDraft);
    await render(<DraftReviewScreen />);
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.changeText(screen.getByLabelText('Push-up min reps'), '20');
    await fireEvent.press(screen.getByText('Approve and activate'));
    expect(screen.getByText(/minimum reps must not exceed maximum reps/)).toBeTruthy();
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
  });

  it('cancel calls the server and changes nothing locally', async () => {
    client.getDraft.mockResolvedValue(readyDraft);
    client.cancelDraft.mockResolvedValue({ ...readyDraft, status: 'cancelled' });
    await render(<DraftReviewScreen />);
    await fireEvent.press(await screen.findByText('Discard'));
    await waitFor(() => expect(client.cancelDraft).toHaveBeenCalledWith(DRAFT_ID));
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
  });

  it.each(['cancelled', 'failed', 'pending'] as const)('never offers approval for a %s draft', async (status) => {
    client.getDraft.mockResolvedValue({ ...readyDraft, status, error: null });
    if (status === 'pending') client.getDraft.mockResolvedValue({ ...readyDraft, status, draft: null });
    await render(<DraftReviewScreen />);
    const shown = { cancelled: 'This draft was cancelled. Nothing changed.', failed: 'This draft cannot be reviewed.', pending: null }[status];
    if (shown) expect(await screen.findByText(shown)).toBeTruthy();
    else expect(await screen.findByLabelText('Loading draft')).toBeTruthy();
    expect(screen.queryByText('Approve and activate')).toBeNull();
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
  });

  it('blocks approval of a stale draft', async () => {
    mockRepos.programs.active.mockReturnValue({ id: 'cccccccc-0000-4000-8000-000000000001', name: 'Mine', days: [], serverRevision: 4 });
    client.getDraft.mockResolvedValue({ ...readyDraft, baseProgramId: 'cccccccc-0000-4000-8000-000000000001', baseProgramRevision: 3 });
    await render(<DraftReviewScreen />);
    expect(await screen.findByText(/changed since this draft/)).toBeTruthy();
    expect(screen.queryByText('Approve and activate')).toBeNull();
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
  });
});

// The example chat without its delay: program requests go to the real draft flow, the rest get canned answers.
const instantChat: CoachChat = { reply: async ({ text, hasActiveProgram, locale }) => exampleReply(text, hasActiveProgram, locale) };

async function ask(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Write to Marco…'), text);
  await fireEvent.press(screen.getByLabelText('Send'));
}

describe('coach request (COACH-01)', () => {
  it('answers a free question with a labelled example and creates no draft', async () => {
    await render(<CoachScreen chat={instantChat} />);
    await ask('My knee hurts when I squat');
    expect(await screen.findByText('Example reply')).toBeTruthy();
    expect(screen.getByText(/stop that exercise/)).toBeTruthy();
    expect(client.createDraft).not.toHaveBeenCalled();
  });

  it('keeps the request after a failure and retries with a new request ID', async () => {
    client.createDraft.mockResolvedValue({
      ...readyDraft, status: 'failed', draft: null,
      error: { code: 'invalid_model_output', message: 'The coach could not produce a valid program.', retryable: true },
    });
    await render(<CoachScreen chat={instantChat} />);
    await ask('Build me a program with more back');
    expect(await screen.findByText(/could not produce a valid program/)).toBeTruthy();

    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledTimes(2));
    const [a, b] = client.createDraft.mock.calls.map((c) => c[0]);
    expect(a.preferencesText).toBe('Build me a program with more back');
    expect(b.preferencesText).toBe('Build me a program with more back');
    expect(a.requestId).not.toBe(b.requestId);
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
  });

  it('reuses the request ID after a network error so the server deduplicates', async () => {
    client.createDraft.mockRejectedValueOnce(new CoachApiError('network', 'Could not reach the coach.', true));
    client.createDraft.mockResolvedValueOnce(readyDraft);
    await render(<CoachScreen chat={instantChat} />);
    await ask('Build me a two day program');
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('Review and approve')).toBeTruthy();
    expect(screen.getByText('Two day plan')).toBeTruthy();
    const [a, b] = client.createDraft.mock.calls.map((c) => c[0]);
    expect(a.requestId).toBe(b.requestId);
    expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
  });

  it('stops polling a stuck pending draft and re-asks with the same request ID', async () => {
    jest.useFakeTimers();
    try {
      const pending = { ...readyDraft, status: 'pending' as const, draft: null };
      client.createDraft.mockResolvedValueOnce(pending);
      client.getDraft.mockResolvedValue(pending);
      client.createDraft.mockResolvedValueOnce(readyDraft);
      await render(<CoachScreen chat={instantChat} />);
      await ask('Build me a two day program');
      await act(async () => {
        jest.advanceTimersByTime(121_000);
      });
      await fireEvent.press(await screen.findByText('Check again'));
      const [a, b] = client.createDraft.mock.calls.map((c) => c[0]);
      expect(b.requestId).toBe(a.requestId);
      expect(mockRepos.programs.applyCoachApproval).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('reuses the request ID after a server timeout (504) and resets it after a 429 limit', async () => {
    client.createDraft.mockRejectedValueOnce(new CoachApiError('timeout', 'The coach took too long. Try again.', true, 504));
    client.createDraft.mockRejectedValueOnce(new CoachApiError('rate_limited', 'Too many coach requests.', true, 429));
    client.createDraft.mockResolvedValueOnce(readyDraft);
    await render(<CoachScreen chat={instantChat} />);
    await ask('Build me a two day program');
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText(/Too many coach requests/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Review and approve')).toBeTruthy();
    const [a, b, c] = client.createDraft.mock.calls.map((x) => x[0]);
    expect(a.requestId).toBe(b.requestId);
    expect(c.requestId).not.toBe(b.requestId);
    expect(c.preferencesText).toBe('Build me a two day program');
  });

  it('asks a clarification in the chat and sends the answer with the original request', async () => {
    client.createDraft.mockResolvedValue({
      ...readyDraft, status: 'needs_input', draft: null,
      clarification: { field: 'limitations', question: 'Which movements hurt your knee?' },
    });
    await render(<CoachScreen chat={instantChat} />);
    await ask('Build me a program for legs');
    expect(await screen.findByText('Which movements hurt your knee?')).toBeTruthy();
    expect(screen.getByText('Update profile')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Write to Marco…'), 'Lunges');
    await fireEvent.press(screen.getByLabelText('Send'));
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledTimes(2));
    expect(client.createDraft.mock.calls[1][0].preferencesText).toBe('Build me a program for legs\nWhich movements hurt your knee? Lunges');
  });
});

describe('desktop coach panel', () => {
  afterEach(() => {
    mockDesktop = false;
  });

  it('opens the ready proposal in the side panel without leaving the chat, and closes it', async () => {
    mockDesktop = true;
    client.createDraft.mockResolvedValueOnce(readyDraft);
    client.getDraft.mockResolvedValue(readyDraft);
    await render(<CoachScreen chat={instantChat} />);
    expect(screen.getByText("Marco's proposal")).toBeTruthy();
    await ask('Build me a program for legs');
    expect(await screen.findByText('Your new program')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    client.cancelDraft.mockResolvedValueOnce({ ...readyDraft, status: 'cancelled' });
    await fireEvent.press(screen.getByText('Discard'));
    await waitFor(() => expect(client.cancelDraft).toHaveBeenCalledWith(DRAFT_ID));
    expect(await screen.findByText("Marco's proposal")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('example chat routing', () => {
  it('sends program requests to the draft flow and adjusts only with an active program', () => {
    expect(exampleReply('Ármame un programa de 4 días', false, 'es')).toEqual({ kind: 'draft', mode: 'create' });
    expect(exampleReply('Ajusta mi programa', true, 'es')).toEqual({ kind: 'draft', mode: 'adjust' });
    expect(exampleReply('¿Cuánto le subo a la sentadilla?', true, 'es')).toMatchObject({ kind: 'answer', example: true });
  });
});

it('summarizes changes against the active program', () => {
  const lines = changeSummary(readyDraft.draft!, { id: 'p', name: 'Old', active: true, origin: 'manual', coachDraftId: null,
    days: [{ weekday: 1, routineId: 'r' }, { weekday: 4, routineId: 'r' }], serverRevision: 1, pendingOps: 0, conflict: false },
  () => ({ id: 'r', name: 'R', notes: '', archived: false, origin: 'manual',
    exercises: [{ id: 'e', position: 0, exerciseKey: 'catalog:0001', exerciseName: 'Push-up', notes: '', restSeconds: null, sets: [] }] }),
  createTranslator('en'), 'en');
  expect(lines).toEqual(['Replaces "Old".', 'Mon: adds Inverted Row.', 'Thu: becomes a rest day.']);
});
