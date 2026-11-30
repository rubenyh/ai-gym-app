import { DotLottie } from '@lottiefiles/dotlottie-react';
import { Asset } from 'expo-asset';

/* eslint-disable @typescript-eslint/no-require-imports */
// dotlottie loads its player wasm from a CDN by default; serve the bundled copy instead (no third-party requests).
DotLottie.setWasmUrl(Asset.fromModule(require('@lottiefiles/dotlottie-web/dist/dotlottie-player.wasm')).uri);
