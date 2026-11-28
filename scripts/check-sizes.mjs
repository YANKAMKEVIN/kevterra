/**
 * Garde de taille (bloquante en CI) : aucun fichier de code ne dépasse 400 lignes.
 * Au-delà, on découpe en modules plutôt que de laisser grossir un fichier-dieu.
 * Usage : npm run check:sizes
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MAX = Number(process.env.MAX_LINES ?? 400);
const ROOTS = ['src', 'tests', 'scripts'];
const EXT = /\.(ts|mjs|js|css)$/;
const root = new URL('..', import.meta.url).pathname;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (EXT.test(name)) yield p;
  }
}

const sizes = [];
for (const r of ROOTS) for (const f of walk(join(root, r))) sizes.push([relative(root, f), readFileSync(f, 'utf8').split('\n').length]);
sizes.sort((a, b) => b[1] - a[1]);
const over = sizes.filter(([, n]) => n > MAX);
console.log(`Plus gros fichiers : ${sizes.slice(0, 5).map(([f, n]) => `${f} (${n})`).join(', ')}`);
if (over.length) {
  for (const [f, n] of over) console.error(`  ✘ ${f} : ${n} lignes (plafond ${MAX})`);
  process.exit(1);
}
console.log(`✅ ${sizes.length} fichiers, tous sous ${MAX} lignes`);
