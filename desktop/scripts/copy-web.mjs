// Copies the Expo web export (app/dist, built with `npx expo export -p web`) into desktop/web.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(here, '..', 'app', 'dist');
const target = join(here, 'web');

if (!existsSync(join(source, 'index.html'))) {
  console.error(`No web export at ${source}. Run \`npx expo export -p web\` in app/ first.`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true });
// Netlify-only files: the desktop shell sets the same headers and SPA fallback itself (main.js).
rmSync(join(target, '_headers'), { force: true });
rmSync(join(target, '_redirects'), { force: true });
console.log(`Copied ${source} -> ${target}`);
