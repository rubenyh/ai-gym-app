import { fireEvent, render, screen } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { rules } from '@/features/gamification/rules';
import { createTranslator } from '@/i18n';

import { RIVE_FILES } from './assets';
import { CoachCharacter, PetCharacter, petStageName } from './characters';
import { CoachArt, coachPose } from './coach-art';
import { clampPetStage, riveValues } from './contract';
import { petBuild } from './pet-art';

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
jest.mock('./assets', () => ({ RIVE_FILES: { coach: null, pet: null } }));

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

  it('renders Rive and binds stage and mood when the file is registered', async () => {
    RIVE_FILES.pet = 1;
    mockUseRiveFile.mockReturnValue(loaded);
    await render(<PetCharacter stage={2} />);
    expect(screen.getByTestId('pet-rive')).toBeTruthy();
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
    expect(screen.getByLabelText('Coach')).toBe(screen.getByTestId('coach-static'));
    expect(screen.getByTestId('pet-static').props.accessibilityLabel).not.toBe('Coach');
  });

  it('binds mood and talking through the view model', async () => {
    RIVE_FILES.coach = 1;
    mockUseRiveFile.mockReturnValue(loaded);
    await render(<CoachCharacter mood="proud" talking />);
    expect(screen.getByTestId('coach-rive')).toBeTruthy();
    expect(mockSetValue).toHaveBeenCalledWith('mood', 3);
    expect(mockSetValue).toHaveBeenCalledWith('talking', true);
  });
});

describe('CoachArt SVG ids', () => {
  // A duplicated id makes url(#…) resolve to the first match in the page (e.g. a hidden screen's copy).
  it('gives each instance its own clipPath id and references it', async () => {
    const { container } = await render(
      <>
        <CoachArt mood="idle" size={80} />
        <CoachArt mood="celebrating" size={80} />
      </>,
    );
    const ids = container.queryAll((n) => n.type === 'RNSVGClipPath').map((n) => n.props.name as string);
    const refs = container.queryAll((n) => n.type === 'RNSVGPath' && n.props.clipPath !== undefined).map((n) => n.props.clipPath);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(refs).toEqual(ids);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z][\w-]*$/);
  });
});

describe('riveValues', () => {
  it('maps the pet and clamps the stage to the configured stages', () => {
    expect(riveValues({ kind: 'pet', stage: 9, mood: 'happy' })).toEqual({ numbers: { stage: 4, mood: 1 }, booleans: {} });
    expect(riveValues({ kind: 'pet', stage: 0, mood: 'idle' }).numbers.stage).toBe(1);
    expect(clampPetStage(Number.NaN)).toBe(1);
    expect(clampPetStage(99)).toBe(rules.petStageLevels.length);
  });

  it('maps the coach', () => {
    expect(riveValues({ kind: 'coach', mood: 'proud', talking: true })).toEqual({
      numbers: { mood: 3 },
      booleans: { talking: true },
    });
  });
});

describe('stage names and art', () => {
  const stages = rules.petStageLevels.map((_, i) => i + 1);

  it.each(['en', 'es'] as const)('names every configured stage in %s', (locale) => {
    const t = createTranslator(locale);
    const names = stages.map((s) => petStageName(s, t));
    expect(names.every((n) => n.length > 0 && !n.startsWith('pet.'))).toBe(true);
    expect(new Set(names).size).toBe(stages.length);
    expect(petStageName(99, t)).toBe(names[names.length - 1]);
  });

  it('draws the pet bigger and stronger at each stage', () => {
    const builds = stages.map(petBuild);
    builds.slice(1).forEach((b, i) => expect(b.scale).toBeGreaterThan(builds[i].scale));
    expect(builds[0].arms).toBe(false);
    expect(builds[builds.length - 1]).toMatchObject({ arms: true, flex: true, belt: true });
  });

  it('gives the coach distinct idle, proud and celebrating poses', () => {
    expect(new Set([coachPose('idle'), coachPose('proud'), coachPose('celebrating')]).size).toBe(3);
  });
});
