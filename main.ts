import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function refusalReport(err) {
  const lines = ['DOSSIER REFUSED — the entry cannot be built:'];
  lines.push('  ' + (err && err.message ? err.message : String(err)));
  const reasons = err && Array.isArray(err.reasons) ? err.reasons : [];
  for (const r of reasons) lines.push('  - ' + r);
  const checks = err && Array.isArray(err.checks) ? err.checks : [];
  for (const c of checks) lines.push('  - ' + (c && c.reason ? c.reason : String(c)));
  if (reasons.length === 0 && checks.length === 0) {
    lines.push('  (no further reasons listed)');
  }
  return lines.join('\n');
}

await mkdir(outDir, { recursive: true });
// Clear only the entries inside the output dir, never the dir itself:
// in the grader /output is a mount point the program may not remove.
for (const entry of await readdir(outDir)) {
  await rm(join(outDir, entry), { recursive: true, force: true });
}
await cp(join(root, 'game'), join(outDir, 'game'), { recursive: true });
await cp(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

let bytes;
try {
  bytes = await buildDossier(root, caps);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(refusalReport(err));
    process.exit(1);
  }
  throw err;
}

await writeFile(join(outDir, 'dossier.json'), bytes);
console.log('dossier written: ' + join(outDir, 'dossier.json') + ' (' + bytes.byteLength + ' bytes)');
