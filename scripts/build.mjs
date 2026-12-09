// Static build: copies the site's public files into dist/ for hosting (e.g. AWS Amplify).
// The site has no bundler; this only assembles the deployable folder.
import { rm, mkdir, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');

const files = ['index.html', 'main.js', 'styles.css', 'Saivinod_Kotipalli_Resume.pdf'];
const dirs = ['images'];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const f of files) {
  await cp(path.join(root, f), path.join(out, f));
}
for (const d of dirs) {
  await cp(path.join(root, d), path.join(out, d), { recursive: true });
}
console.log(`Built ${files.length} files and ${dirs.length} folder(s) into dist/`);
