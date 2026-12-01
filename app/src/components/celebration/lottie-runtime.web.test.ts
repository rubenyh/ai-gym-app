import { execFileSync } from 'node:child_process';

// Jest resolves '@lottiefiles/dotlottie-react' to its ESM build, so the real runtime exports are read in a
// plain Node process (what the web bundler gets). A named import missing from this list is undefined on web.
const realExports: string[] = JSON.parse(
  execFileSync(
    process.execPath,
    ['-e', "console.log(JSON.stringify(Object.keys(require('@lottiefiles/dotlottie-react'))))"],
    { cwd: process.cwd(), encoding: 'utf8' },
  ),
);

jest.mock('expo-asset', () => ({ Asset: { fromModule: () => ({ uri: '/assets/dotlottie-player.wasm' }) } }));
jest.mock('@lottiefiles/dotlottie-web/dist/dotlottie-player.wasm', () => 1, { virtual: true });

describe('lottie-runtime.web', () => {
  it('real dotlottie-react exports the standalone setWasmUrl (and not DotLottie)', () => {
    expect(realExports).toContain('setWasmUrl');
    expect(realExports).not.toContain('DotLottie');
  });

  it('points setWasmUrl at the bundled wasm exactly once, using only real exports', () => {
    const setWasmUrl = jest.fn();
    // The mock has exactly the real module's runtime keys, so importing any other name yields undefined.
    const fake = Object.fromEntries(realExports.map((k) => [k, k === 'setWasmUrl' ? setWasmUrl : jest.fn()]));
    jest.doMock('@lottiefiles/dotlottie-react', () => fake);
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./lottie-runtime.web');
    });
    expect(setWasmUrl).toHaveBeenCalledTimes(1);
    expect(setWasmUrl).toHaveBeenCalledWith('/assets/dotlottie-player.wasm');
  });
});
