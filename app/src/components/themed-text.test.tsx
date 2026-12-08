import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';

describe('ThemedText typography', () => {
  it('maps subtitle to the Nunito extra-bold title face without a fontWeight', async () => {
    await render(<ThemedText type="subtitle">x</ThemedText>);
    const style = StyleSheet.flatten(screen.getByText('x').props.style);
    expect(style.fontFamily).toBe('Nunito_800ExtraBold');
    expect(style.fontWeight).toBeUndefined();
  });

  it('maps title to the display face', async () => {
    await render(<ThemedText type="title">x</ThemedText>);
    expect(StyleSheet.flatten(screen.getByText('x').props.style).fontFamily).toBe('Nunito_900Black');
  });

  it('uses tabular numerals for type="number"', async () => {
    await render(<ThemedText type="number">12</ThemedText>);
    const style = StyleSheet.flatten(screen.getByText('12').props.style);
    expect(style.fontVariant).toContain('tabular-nums');
    expect(style.fontFamily).toBe('Nunito_700Bold');
  });

  it('supports type="heading"', async () => {
    await render(<ThemedText type="heading">x</ThemedText>);
    expect(StyleSheet.flatten(screen.getByText('x').props.style).fontFamily).toBe('Nunito_800ExtraBold');
  });
});
