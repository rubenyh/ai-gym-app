import { Asset } from 'expo-asset';
import {
  Fit,
  Layout,
  RuntimeLoader,
  useRive,
  useViewModel,
  useViewModelInstance,
  useViewModelInstanceBoolean,
  useViewModelInstanceNumber,
  useViewModelInstanceTrigger,
  type Rive,
  type ViewModelInstance,
} from '@rive-app/react-canvas';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { RiveCharacterProps } from './rive-character';

export type { RiveCharacterProps };

// Serve the runtime (and its fallback build) from this app's own origin. The defaults are public CDNs (unpkg,
// jsdelivr), and the web build must not load third-party code (the session lives in localStorage).
/* eslint-disable @typescript-eslint/no-require-imports */
RuntimeLoader.setWasmUrl(Asset.fromModule(require('@rive-app/canvas/rive.wasm')).uri);
RuntimeLoader.setWasmFallbackUrl(Asset.fromModule(require('@rive-app/canvas/rive_fallback.wasm')).uri);
/* eslint-enable @typescript-eslint/no-require-imports */
RuntimeLoader.setWasmThreadsUrl(null);

type Instance = ViewModelInstance | null;

function NumberBinding({ instance, path, value }: { instance: Instance; path: string; value: number }) {
  const { setValue } = useViewModelInstanceNumber(path, instance);
  useEffect(() => {
    if (instance) setValue(value);
  }, [instance, setValue, value]);
  return null;
}

function BooleanBinding({ instance, path, value }: { instance: Instance; path: string; value: boolean }) {
  const { setValue } = useViewModelInstanceBoolean(path, instance);
  useEffect(() => {
    if (instance) setValue(value);
  }, [instance, setValue, value]);
  return null;
}

/** Fires `path` once per increment of `signal` (never on mount). */
function SignalTrigger({ instance, path, signal }: { instance: Instance; path: string; signal: number }) {
  const { trigger } = useViewModelInstanceTrigger(path, instance);
  const last = useRef(signal);
  useEffect(() => {
    if (!instance || signal === last.current) return;
    const increased = signal > last.current;
    last.current = signal;
    if (increased) trigger();
  }, [instance, signal, trigger]);
  return null;
}

/**
 * The canvas runtime plays the artboard's first *linear animation* unless a state machine is named, and data
 * binding only reaches state machines that are running when it binds. Native plays the default state machine,
 * so do the same here: switch to the artboard's first state machine as soon as the file has loaded. This runs
 * in the commit where `rive` appears; the View Model is resolved (and bound) only in a later commit.
 */
function usePlayFirstStateMachine(rive: Rive | null) {
  useEffect(() => {
    const first = rive?.stateMachineNames[0];
    if (rive && first && !rive.playingStateMachineNames.includes(first)) {
      rive.stop();
      rive.play(first);
    }
  }, [rive]);
}

/** Web body: same file, artboard and View Model contract as native, drawn by the canvas runtime. */
export function RiveCharacter({
  file,
  artboard,
  viewModel,
  values,
  celebrateTrigger,
  celebrateSignal = 0,
  tapTrigger,
  label,
  size,
  testID,
  onFail,
}: RiveCharacterProps) {
  const { rive, RiveComponent } = useRive({
    src: Asset.fromModule(file).uri,
    artboard,
    autoplay: true,
    autoBind: false,
    enableRiveAssetCDN: false,
    layout: new Layout({ fit: Fit.Contain }),
    onLoadError: () => onFail('Rive file failed to load'),
  });
  usePlayFirstStateMachine(rive);
  // Only files that define view models are asked for one; otherwise the runtime logs an error per load.
  const vmSource = rive && rive.viewModelCount > 0 ? rive : null;
  const vm = useViewModel(vmSource, viewModel ? { name: viewModel } : { useDefault: true });
  const instance = useViewModelInstance(vm, { useDefault: true, rive });
  const [taps, setTaps] = useState(0);

  // Same rule as native: a named View Model that the file lacks is a contract error → static art.
  useEffect(() => {
    if (rive && viewModel && (rive.viewModelCount === 0 || !rive.viewModelByName(viewModel))) {
      onFail(`ViewModel '${viewModel}' not found`);
    }
  }, [rive, viewModel, onFail]);

  return (
    <Pressable
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onPress={tapTrigger ? () => setTaps((n) => n + 1) : undefined}
      style={size}>
      {Object.entries(values.numbers).map(([path, value]) => (
        <NumberBinding key={path} instance={instance} path={path} value={value} />
      ))}
      {Object.entries(values.booleans).map(([path, value]) => (
        <BooleanBinding key={path} instance={instance} path={path} value={value} />
      ))}
      {celebrateTrigger && <SignalTrigger instance={instance} path={celebrateTrigger} signal={celebrateSignal} />}
      {tapTrigger && <SignalTrigger instance={instance} path={tapTrigger} signal={taps} />}
      <View style={size}>
        <RiveComponent aria-hidden style={{ width: size.width, height: size.height }} />
      </View>
    </Pressable>
  );
}
