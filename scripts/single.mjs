/**
 * Version « un seul fichier » ouverte en local (file://), sans serveur : le worker embarqué
 * démarre, génère et maille à l'identique du fil principal, et une partie se lance.
 * Usage : npm run build:single && npm run smoke:single
 */
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { closeSoon, launchBrowser, realErrors } from './navigateur.mjs';

const dir = fileURLToPath(new URL('../dist-single/', import.meta.url));
const file = `${dir}index.html`;
if (!existsSync(file)) { console.error('dist-single/index.html absent : lancer d’abord npm run build:single'); process.exit(1); }
let failed = 0;
const check = (ok, msg) => { console.log(ok ? '  ✔' : '  ✘', msg); if (!ok) failed++; };
check(readdirSync(dir).length === 1, `un seul fichier produit (${readdirSync(dir).join(', ')})`);

const browser = await launchBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`file://${file}`);
  await page.waitForSelector('#titre');
  await page.waitForFunction(() => window.__kevterra && !document.getElementById('chargement'), null, { timeout: 60000 });
  const mode = await page.evaluate(() => window.__kevterra.renderer.mesher.mode);
  check(mode === 'worker', `worker embarqué actif depuis file:// (mode ${mode})`);
  const mesh = await page.evaluate(() => window.__kevterra.renderer.checkMeshing(4));
  check(mesh === 0, `maillage identique au fil principal (${mesh} écart)`);
  const gen = await page.evaluate(() => window.__kevterra.renderer.checkGeneration(4));
  check(gen === 0, `génération identique au fil principal (${gen} écart)`);
  await page.fill('.graine input', 'local');
  await page.click('#b-nouveau');
  await page.waitForFunction(() => window.__kevterra?.state === 'jeu' && !window.__kevterra.loading, null, { timeout: 60000 });
  const n = await page.evaluate(() => window.__kevterra.renderer.chunks.loaded);
  check(n > 20, `partie lancée, ${n} tronçons construits`);
} catch (e) {
  check(false, e.message);
}
const real = realErrors(errors);
check(real.length === 0, `aucune erreur console${real.length ? ' : ' + real.slice(0, 5).join(' | ') : ''}`);
await closeSoon(browser.close());
console.log(failed ? `❌ ${failed} vérification(s) en échec` : '✅ Version un seul fichier : réussie');
process.exit(failed ? 1 : 0);
