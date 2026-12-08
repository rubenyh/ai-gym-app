import { fireEvent, render, screen } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { rules } from '@/features/gamification/rules';
import { createTranslator } from '@/i18n';

import { COACH_ART, PET_ART, RIVE_FILES } from './assets';
import { CoachCharacter, PetCharacter, petStageName } from './characters';
import { clampPetStage, riveValues } from './contract';

const mockUseRiveFile = jest.fn();
const mockSetValue = jest.fn();
const mockTrigger = jest.fn();
const mockInstance = {};
jest.mock('@rive-app/react-native', () => {
  // jest.mock factories cannot reference imports; require is the documented pattern here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    Fit: { Contain: 'contain' },
    useRiveFile: (...args: unknown[]) => mockUseRiveFile(...args),
    useViewModelInstance: () => ({ instance: mockInstance, isLoading: false, error: null }),
    useRiveNumber: (path: string) => ({ value: undefined, setValue: (v: number) => mockSetValue(path, v), error: null }),
    useRiveBoolean: (path: string) => ({ value: undefined, setValue: (v: boolean) => mockSetValue(path, v), error: null }),
    useRiveTrigger: (path: string) => ({ trigger: () => mockTrigger(path), error: null }),
    RiveView: (props: { testID?: string }) => <View testID={props.testID} />,
  };
});
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));
jest.mock('./assets', () => ({ ...jest.requireActual('./assets'), RIVE_FILES: { coach: null, pet: null } }));

const loaded = { riveFile: {}, isLoading: false, error: null };

beforeEach(() => {
  mockUseRiveFile.mockReset();
  mockSetValue.mockReset();
  mockTrigger.mockReset();
  jest.mocked(useReducedMotion).mockReturnValue(false);
  RIVE_FILES.pet = null;
  RIVE_FILES.coach = null;
});

describe('PetCharacter', () => {
  it('shows labelled static art and never loads Rive while no pet.riv is registered', async () => {
    await render(<PetCharacter stage={2} />);
    expect(screen.getByTestId('pet-static')).toBeTruthy();
    expect(screen.getByLabelText(/stage 2/)).toBeTruthy();
    expect(mockUseRiveFile).not.toHaveBeenCalled();
  });

  it('names the chosen pet and its stage', async () => {
    await render(<PetCharacter who={1} stage={4} />);
    expect(screen.getByLabelText('Toby, stage 4: Champion')).toBeTruthy();
  });

  it('renders Rive and binds who, stage and mood when the file is registered', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue(loaded);
    await render(<PetCharacter who={2} stage={2} />);
    expect(screen.getByTestId('pet-rive')).toBeTruthy();
    expect(mockSetValue).toHaveBeenCalledWith('who', 2);
    expect(mockSetValue).toHaveBeenCalledWith('stage', 2);
    expect(mockSetValue).toHaveBeenCalledWith('mood', 0);
  });

  it('falls back to static art after a Rive error', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue({ riveFile: null, isLoading: false, error: new Error('bad file') });
    await render(<PetCharacter stage={3} />);
    expect(screen.getByTestId('pet-static')).toBeTruthy();
    expect(screen.queryByTestId('pet-rive')).toBeNull();
  });

  it('is static under reduced motion and on forceStatic', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue(loaded);
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await render(<PetCharacter stage={1} />);
    expect(screen.getByTestId('pet-static')).toBeTruthy();

    jest.mocked(useReducedMotion).mockReturnValue(false);
    await render(<PetCharacter stage={1} forceStatic />);
    expect(screen.queryByTestId('pet-rive')).toBeNull();
  });

  it('fires celebrate only when celebrateSignal increments, and tap on press', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue(loaded);
    const view = await render(<PetCharacter stage={2} celebrateSignal={0} />);
    expect(mockTrigger).not.toHaveBeenCalled();
    await view.rerender(<PetCharacter stage={2} celebrateSignal={1} />);
    expect(mockTrigger).toHaveBeenCalledWith('celebrate');
    expect(mockTrigger).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText(/stage 2/));
    expect(mockTrigger).toHaveBeenLastCalledWith('tap');
  });

  // Native shows a spinner until useRiveFile resolves, so the trigger binding mounts only after the load.
  it('fires a celebrate raised while pet.riv was loading exactly once after it loads', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue({ riveFile: null, isLoading: true, error: null });
    const view = await render(<PetCharacter stage={2} celebrateSignal={0} />);
    await view.rerender(<PetCharacter stage={2} celebrateSignal={1} />);
    expect(screen.queryByTestId('pet-rive')).toBeNull();
    expect(mockTrigger).not.toHaveBeenCalled();

    mockUseRiveFile.mockReturnValue(loaded);
    await view.rerender(<PetCharacter stage={2} celebrateSignal={1} />);
    expect(screen.getByTestId('pet-rive')).toBeTruthy();
    expect(mockTrigger).toHaveBeenCalledWith('celebrate');
    expect(mockTrigger).toHaveBeenCalledTimes(1);

    await view.rerender(<PetCharacter stage={3} celebrateSignal={1} />);
    expect(mockTrigger).toHaveBeenCalledTimes(1);
  });

  it('does not fire for a celebrate signal the screen already had when it mounted, even after a load', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue({ riveFile: null, isLoading: true, error: null });
    const view = await render(<PetCharacter stage={2} celebrateSignal={3} />);
    mockUseRiveFile.mockReturnValue(loaded);
    await view.rerender(<PetCharacter stage={2} celebrateSignal={3} />);
    expect(screen.getByTestId('pet-rive')).toBeTruthy();
    expect(mockTrigger).not.toHaveBeenCalled();
  });

  it('keeps the static art labelled through a celebrate pop', async () => {
    const view = await render(<PetCharacter stage={4} celebrateSignal={0} />);
    await view.rerender(<PetCharacter stage={4} celebrateSignal={1} />);
    expect(screen.getByTestId('pet-static')).toBeTruthy();
    expect(screen.getByLabelText(/stage 4/)).toBeTruthy();
  });
});

describe('CoachCharacter', () => {
  it('has its own accessible identity', async () => {
    await render(
      <>
        <CoachCharacter />
        <PetCharacter stage={1} />
      </>,
    );
    expect(screen.getByLabelText('Marco')).toBe(screen.getByTestId('coach-static'));
    expect(screen.getByTestId('pet-static').props.accessibilityLabel).not.toBe('Marco');
  });

  it('binds who and mood through the view model', async () => {
    RIVE_FILES.coach = 1;
    mockUseRiveFile.mockReturnValue(loaded);
    await render(<CoachCharacter who={2} mood="proud" />);
    expect(screen.getByTestId('coach-rive')).toBeTruthy();
    expect(screen.getByLabelText('Don Toño')).toBeTruthy();
    expect(mockSetValue).toHaveBeenCalledWith('who', 2);
    expect(mockSetValue).toHaveBeenCalledWith('mood', 3);
  });
});

describe('riveValues', () => {
  it('maps the pet and clamps the stage to the configured stages', () => {
    expect(riveValues({ kind: 'pet', who: 1, stage: 9, mood: 'happy' })).toEqual({ numbers: { who: 1, stage: 4, mood: 1 }, booleans: {} });
    expect(riveValues({ kind: 'pet', who: 0, stage: 0, mood: 'idle' }).numbers.stage).toBe(1);
    expect(clampPetStage(Number.NaN)).toBe(1);
    expect(clampPetStage(99)).toBe(rules.petStageLevels.length);
  });

  it('maps the coach and falls back to the first character for an unknown who', () => {
    expect(riveValues({ kind: 'coach', who: 1, mood: 'proud' })).toEqual({ numbers: { who: 1, mood: 3 }, booleans: {} });
    expect(riveValues({ kind: 'coach', who: 7, mood: 'idle' }).numbers.who).toBe(0);
  });
});

describe('stage names and art', () => {
  const stages = rules.petStageLevels.map((_, i) => i + 1);

  it.each(['en', 'es'] as const)('names every configured stage of every pet in %s', (locale) => {
    const t = createTranslator(locale);
    for (const who of [0, 1, 2]) {
      const names = stages.map((s) => petStageName(who, s, t));
      expect(names.every((n) => n.length > 0 && !n.startsWith('pet.'))).toBe(true);
      expect(new Set(names).size).toBe(stages.length);
      expect(petStageName(who, 99, t)).toBe(names[names.length - 1]);
    }
  });

  it('has static art for every coach pose and every pet stage and mood', () => {
    expect(COACH_ART.map((poses) => poses.length)).toEqual([5, 5, 5]);
    expect(PET_ART.map((byStage) => byStage.map((moods) => moods.length))).toEqual(Array(3).fill(Array(stages.length).fill(3)));
  });
});
