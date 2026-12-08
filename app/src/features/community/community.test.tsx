import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import type { PostSnapshot } from '@/domain/contracts';
import { ids, sessionFixture } from '@/domain/fixtures';

import * as api from './api';
import { ProfileScreen } from './people-screens';
import { FeedScreen } from './feed-screen';
import { PostScreen } from './post-screen';
import { exerciseLine, initialsOf, postDay } from './session-post-card';
import { PublishScreen } from './publish-screen';
import { previewSnapshot, routineFromSnapshot } from './snapshot';
import { PostPhoto } from './ui';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => {} },
  useNetInfo: () => ({ isConnected: true }),
}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  router: { replace: jest.fn(), back: jest.fn() },
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockUuid).padStart(12, '0')}`,
}));
jest.mock('@/features/account/account-provider', () => ({
  useAccount: () => ({
    state: { kind: 'ready', userId: '11111111-1111-4111-8111-111111111111', account: { settings: { weightUnit: 'kg', timezone: 'UTC' }, profile: { displayName: 'Ana Ruiz' } } },
  }),
}));
const mockRepos = {
  sessions: { get: jest.fn(), history: jest.fn(() => [] as unknown[]) },
  rewardCache: { get: () => ({ level: 1 }) },
  routines: { save: jest.fn((d) => d) },
  catalog: { saveCustom: jest.fn((d) => ({ ...d, id: 'eeeeeeee-0000-4000-8000-000000000001' })) },
};
jest.mock('@/db/repositories-context', () => ({
  useRepositories: () => mockRepos,
  useLocalQuery: (read: (r: unknown) => unknown) => read(mockRepos),
}));
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  publishPost: jest.fn(),
  uploadPhoto: jest.fn(),
  getPost: jest.fn(),
  getComments: jest.fn(async () => []),
  getProfileCard: jest.fn(),
  getAuthorPosts: jest.fn(async () => []),
  blockUser: jest.fn(async () => undefined),
  signedPhotoUrl: jest.fn(),
  setLiked: jest.fn(),
  getMyPostsBySession: jest.fn(),
  getFeed: jest.fn(async () => []),
}));
jest.mock('@/features/account/team', () => ({ useTeam: () => ({ coach: 0, pet: 0 }) }));
jest.mock('@/components/characters/rive-character', () => ({ RiveCharacter: () => null }));
jest.mock('@/components/characters/assets', () => ({ ...jest.requireActual('@/components/characters/assets'), RIVE_FILES: { coach: null, pet: null } }));

const mocked = api as jest.Mocked<typeof api>;

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const snapshot: PostSnapshot = {
  version: 1,
  title: 'Push A',
  completedOn: '2026-11-23',
  durationMinutes: 60,
  exercises: [
    { exerciseKey: 'catalog:0025', exerciseName: 'Barbell Bench Press', loadMode: 'external', sets: [{ reps: 8, loadGrams: 60000 }] },
    { exerciseKey: null, exerciseName: 'My Cable Thing', loadMode: 'external', sets: [{ reps: 12, loadGrams: 20000 }] },
  ],
};

beforeEach(() => jest.clearAllMocks());

describe('publication', () => {
  const synced = { ...sessionFixture, serverRevision: 3, pendingOps: 0, conflict: false };

  it('preview shows only allowlisted fields and never session notes', async () => {
    mockRepos.sessions.get.mockReturnValue(synced);
    await wrap(<PublishScreen sessionId={ids.session} />);
    expect(screen.getByText('Push A')).toBeTruthy();
    expect(screen.getByText(/2026-11-23 · 60 min/)).toBeTruthy();
    expect(screen.getByText(/Set 1: 8 reps · 60 kg/)).toBeTruthy();
    expect(screen.queryByText(/private note/)).toBeNull();
    expect(screen.getByText(/Workout and exercise notes/)).toBeTruthy(); // listed as excluded
    expect(Object.keys(previewSnapshot(sessionFixture)).sort()).toEqual(['completedOn', 'durationMinutes', 'exercises', 'title', 'version']);
  });

  it('asks to sync first when the session has not reached the server', async () => {
    mockRepos.sessions.get.mockReturnValue({ ...synced, serverRevision: null });
    await wrap(<PublishScreen sessionId={ids.session} />);
    expect(screen.getByText(/Sync this workout first/)).toBeTruthy();
  });

  it('refuses to upload a picked file whose bytes are not an image, whatever its label', async () => {
    mockRepos.sessions.get.mockReturnValue(synced);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///x.png', mimeType: 'image/png', fileSize: 40, width: 1, height: 1 }],
    } as never);
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ arrayBuffer: async () => html.buffer } as Response);
    await wrap(<PublishScreen sessionId={ids.session} />);
    await fireEvent.press(screen.getByText('Add photo (optional)'));
    await fireEvent.press(await screen.findByText('Publish'));
    expect(await screen.findByText(/Choose a JPEG, PNG or WebP image\. Your workout is still saved/)).toBeTruthy();
    expect(mocked.uploadPhoto).not.toHaveBeenCalled();
    expect(mocked.publishPost).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('publish retry reuses the same post id', async () => {
    mockRepos.sessions.get.mockReturnValue(synced);
    mocked.publishPost.mockRejectedValueOnce(new Error('Network request failed')).mockResolvedValueOnce({});
    await wrap(<PublishScreen sessionId={ids.session} />);
    await fireEvent.press(screen.getByText('Publish'));
    await fireEvent.press(await screen.findByText('Retry publish'));
    await waitFor(() => expect(mocked.publishPost).toHaveBeenCalledTimes(2));
    const [first, second] = mocked.publishPost.mock.calls.map((c) => c[0].postId);
    expect(second).toBe(first);
  });
});

describe('copy', () => {
  it('creates an independent routine with new ids and origin copy', () => {
    const routine = routineFromSnapshot(snapshot, mockRepos.catalog.saveCustom);
    expect(routine.origin).toBe('copy');
    expect(routine.exercises[0].exerciseKey).toBe('catalog:0025');
    expect(routine.exercises[1].exerciseKey).toBe('custom:eeeeeeee-0000-4000-8000-000000000001');
    expect(mockRepos.catalog.saveCustom).toHaveBeenCalledWith(expect.objectContaining({ name: 'My Cable Thing' }));
    const allIds = [routine.id, ...routine.exercises.flatMap((e) => [e.id, ...e.sets.map((s) => s.id)])];
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(routine.exercises[1].sets[0]).toMatchObject({ targetReps: 12, targetLoadGrams: 20000 });
  });

  it('post screen saves the copy through the routine repository', async () => {
    mocked.getPost.mockResolvedValue({
      id: ids.draft, authorId: ids.userB, handle: 'bob', displayName: 'Bob', sessionId: null, snapshot,
      caption: null, photoPath: null, publishedAt: '2026-11-24T00:00:00Z', likeCount: 0, commentCount: 0, likedByMe: false,
    });
    await wrap(<PostScreen postId={ids.draft} />);
    await fireEvent.press(await screen.findByText('Copy to my routines'));
    expect(mockRepos.routines.save).toHaveBeenCalledWith(expect.objectContaining({ origin: 'copy', name: 'Push A' }));
    expect(await screen.findByText('Copied to your routines.')).toBeTruthy();
  });
});

describe('permissions', () => {
  it('inaccessible post shows the unavailable state', async () => {
    mocked.getPost.mockRejectedValue(new api.UnavailableError());
    await wrap(<PostScreen postId={ids.draft} />);
    expect(await screen.findByText(/This content is unavailable/)).toBeTruthy();
    expect(screen.queryByText('Copy to my routines')).toBeNull();
  });
});

describe('controls and failure states', () => {
  it('blocking asks for confirmation before calling the server', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mocked.getProfileCard.mockResolvedValue({ id: ids.userB, handle: 'bob', displayName: 'Bob', visibility: 'public', followStatus: 'none' } as never);
    await wrap(<ProfileScreen handle="bob" />);
    await fireEvent.press(await screen.findByText('Block'));
    expect(mocked.blockUser).not.toHaveBeenCalled();
    const block = alert.mock.calls[0][2]!.find((b) => b.text === 'Block')!;
    await block.onPress!();
    await waitFor(() => expect(mocked.blockUser).toHaveBeenCalledWith(ids.userB));
  });

  it('a photo whose signed URL cannot be created shows unavailable, not an endless placeholder', async () => {
    mocked.signedPhotoUrl.mockRejectedValue(new Error('Network request failed'));
    await render(<PostPhoto path="u/p.jpg" />);
    expect(await screen.findByText('Photo unavailable')).toBeTruthy();
  });
});

describe('history feed', () => {
  const done = { ...sessionFixture, serverRevision: 1, pendingOps: 0, conflict: false };

  it('marks unpublished sessions "Only you" with Publish… and published ones with See details', async () => {
    mockRepos.sessions.history.mockReturnValue([done]);
    mocked.getMyPostsBySession.mockResolvedValueOnce(new Map());
    const first = await wrap(<FeedScreen />);
    expect(await screen.findByText('Only you')).toBeTruthy();
    expect(screen.getByText('Publish…')).toBeTruthy();
    // Session notes are private: never shown on the card.
    expect(screen.queryByText(sessionFixture.notes)).toBeNull();
    await first.unmount();

    mocked.getMyPostsBySession.mockResolvedValueOnce(new Map([[done.id, { id: 'p1', caption: 'Chest day' }]]));
    const second = await wrap(<FeedScreen />);
    expect(await screen.findByText('Published')).toBeTruthy();
    expect(screen.getByText('See details')).toBeTruthy();
    expect(screen.getByText('Chest day')).toBeTruthy();
    await second.unmount();
    mockRepos.sessions.history.mockReturnValue([]);
  });

  it('shows no badge and no Publish… while the published state is unknown (offline)', async () => {
    mockRepos.sessions.history.mockReturnValue([done]);
    mocked.getMyPostsBySession.mockRejectedValueOnce(new Error('offline'));
    const view = await wrap(<FeedScreen />);
    await waitFor(() => expect(mocked.getMyPostsBySession).toHaveBeenCalled());
    expect(await screen.findByText('See details')).toBeTruthy();
    expect(screen.queryByText('Only you')).toBeNull();
    expect(screen.queryByText('Publish…')).toBeNull();
    await view.unmount();
    mockRepos.sessions.history.mockReturnValue([]);
  });

  it('Following hides your own posts, likes at once and copies a routine', async () => {
    const post = (id: string, authorId: string, displayName: string) => ({
      id, authorId, handle: 'h', displayName, sessionId: null, snapshot, caption: null, photoPath: null,
      publishedAt: '2026-11-24T10:00:00.000Z', likeCount: 2, commentCount: 1, likedByMe: false,
    });
    mocked.getMyPostsBySession.mockResolvedValue(new Map());
    mocked.getFeed.mockResolvedValue([post('p-mine', ids.userA, 'Ana Ruiz'), post('p-b', ids.userB, 'Luis M')]);
    mocked.setLiked.mockResolvedValue(undefined);
    const view = await wrap(<FeedScreen />);
    await fireEvent.press(screen.getByText('Following'));
    expect(await screen.findByText('Luis M')).toBeTruthy();
    expect(screen.queryByText('Ana Ruiz')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Like' }));
    expect(await screen.findByRole('button', { name: 'Unlike' })).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(mocked.setLiked).toHaveBeenCalledWith('p-b', true, ids.userA);
    await fireEvent.press(screen.getByText('Copy routine'));
    expect(mockRepos.routines.save).toHaveBeenCalledWith(expect.objectContaining({ origin: 'copy', name: 'Push A' }));
    await view.unmount();
    mocked.getFeed.mockResolvedValue([]);
  });

  it('formats days, exercise lines and initials', () => {
    expect(postDay('2026-12-07', '2026-12-07', 'es')).toBe('Hoy');
    expect(postDay('2026-12-06', '2026-12-07', 'es')).toBe('Ayer');
    expect(postDay('2026-12-04', '2026-12-07', 'es')).toBe('Viernes 4 dic');
    // Hermes on Android has no Intl.RelativeTimeFormat (the release APK crashed here).
    const rtf = Intl.RelativeTimeFormat;
    // @ts-expect-error simulate Hermes
    delete Intl.RelativeTimeFormat;
    try {
      expect(postDay('2026-12-07', '2026-12-07', 'es')).toBe('Hoy');
      expect(postDay('2026-12-06', '2026-12-07', 'en')).toBe('Yesterday');
    } finally {
      Object.defineProperty(Intl, 'RelativeTimeFormat', { value: rtf, configurable: true, writable: true });
    }
    expect(exerciseLine({ exerciseKey: null, exerciseName: 'Squat', loadMode: 'external', sets: [{ reps: 5, loadGrams: 80000 }, { reps: 5, loadGrams: 82500 }] }, 'kg')).toBe('2 × 82.5 kg');
    expect(exerciseLine({ exerciseKey: null, exerciseName: 'Plank', loadMode: 'bodyweight', sets: [{ reps: 12, loadGrams: null }] }, 'kg')).toBe('1 × 12');
    expect(initialsOf('Ana Ruiz')).toBe('AR');
  });
});
