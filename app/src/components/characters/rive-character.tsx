import {
  Fit,
  RiveView,
  useRiveBoolean,
  useRiveFile,
  useRiveNumber,
  useRiveTrigger,
  useViewModelInstance,
  type ViewModelInstance,
} from '@rive-app/react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';

import type { RiveValues } from './contract';

export type RiveCharacterProps = {
  /** Bundled .riv asset id (`require('...riv')`). */
  file: number;
  /** Artboard to show; the file's default artboard when omitted. */
  artboard?: string;
  /** View Model to bind; the artboard's default View Model when omitted. */
  viewModel?: string;
  values: RiveValues;
  /** Trigger fired each time `celebrateSignal` increments. */
  celebrateTrigger?: string;
  celebrateSignal?: number;
  /** Trigger fired when the character is tapped. */
  tapTrigger?: string;
  label: string;
  size: { width: number; height: number };
  testID: string;
  /** Any load/bind/view error: the caller switches to static art. */
  onFail: (reason?: string) => void;
};

type Instance = ViewModelInstance | null | undefined;

function NumberBinding({ instance, path, value }: { instance: Instance; path: string; value: number }) {
  const { setValue } = useRiveNumber(path, instance);
  useEffect(() => {
    if (instance) setValue(value);
  }, [instance, setValue, value]);
  return null;
}

function BooleanBinding({ instance, path, value }: { instance: Instance; path: string; value: boolean }) {
  const { setValue } = useRiveBoolean(path, instance);
  useEffect(() => {
    if (instance) setValue(value);
  }, [instance, setValue, value]);
  return null;
}

/** Fires `path` once per increment of `signal` (never on mount). A missing trigger is ignored. */
function SignalTrigger({ instance, path, signal }: { instance: Instance; path: string; signal: number }) {
  const { trigger, error } = useRiveTrigger(path, instance);
  const last = useRef(signal);
  useEffect(() => {
    if (!instance || signal === last.current) return;
    const increased = signal > last.current;
    last.current = signal;
    if (increased && !error) trigger();
  }, [instance, signal, trigger, error]);
  return null;
}

/** Native runtime (`@rive-app/react-native`), driven only through View Model data binding. */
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
  const { riveFile, isLoading, error } = useRiveFile(file);
  const vm = useViewModelInstance(riveFile, viewModel ? { async: true, viewModelName: viewModel } : { async: true });
  const instance = vm.instance;
  const [taps, setTaps] = useState(0);

  const failure = error ?? vm.error;
  useEffect(() => {
    if (failure) onFail(failure.message);
  }, [failure, onFail]);

  if (failure) return null;
  if (isLoading || !riveFile) return <ActivityIndicator accessibilityLabel={label} style={size} />;
  return (
    <Pressable
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onPress={tapTrigger ? () => setTaps((n) => n + 1) : undefined}>
      {Object.entries(values.numbers).map(([path, value]) => (
        <NumberBinding key={path} instance={instance} path={path} value={value} />
      ))}
      {Object.entries(values.booleans).map(([path, value]) => (
        <BooleanBinding key={path} instance={instance} path={path} value={value} />
      ))}
      {celebrateTrigger && <SignalTrigger instance={instance} path={celebrateTrigger} signal={celebrateSignal} />}
      {tapTrigger && <SignalTrigger instance={instance} path={tapTrigger} signal={taps} />}
      <RiveView
        testID={testID}
        file={riveFile}
        artboardName={artboard}
        fit={Fit.Contain}
        dataBind={instance ?? undefined}
        onError={(e) => onFail(e.message)}
        style={size}
      />
    </Pressable>
  );
}
