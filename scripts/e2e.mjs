/**
 * Parcours complet dans un vrai navigateur : le bot joue toute l'histoire en accéléré,
 * on vérifie l'état du jeu, la sauvegarde/reprise, l'interface mobile, et on capture des images.
 * Usage : npm run build && npm run e2e  (sortie : captures-e2e/)
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('@playwright/test'); }
const { chromium, devices } = pw;

const OUT = process.env.OUT ?? 'captures-e2e';
const SEED = process.env.SEED ?? '42';
const PORT = 4179;
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes(String(PORT)) && r()));
const BASE = `http://localhost:${PORT}/`;

const errors = [];
const launch = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(launch);
const fail = async (msg) => { console.error('ÉCHEC :', msg); await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 10000))]); server.kill(); process.exit(1); };

const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
};
const app = (page, fn, arg) => page.evaluate(fn, arg);
const shot = async (page, name) => { await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('📸', name); };

// ——— Bureau : parcours complet par le bot ———
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
watch(page);
await page.goto(BASE);
await page.waitForSelector('#titre');
await page.waitForFunction(() => !document.getElementById('chargement'), null, { timeout: 60000 });
await page.waitForTimeout(2500);
await shot(page, '01_titre');

await page.goto(`${BASE}?bot=1&graine=${SEED}&vitesse=24`);
await page.waitForFunction(() => !document.getElementById('chargement'), null, { timeout: 60000 });
await page.waitForTimeout(1500);
await shot(page, '02_debut');

const state = () => app(page, () => {
  const a = window.__kevterra; const g = a.game;
  return { t: g.time, lit: g.lit.filter(Boolean).length, done: g.done.size, ended: g.ended, night: g.isNight(), brumes: g.brumes.length,
    etabli: (g.stats['pose:etabli'] ?? 0) > 0, fourOk: (g.stats['pose:four'] ?? 0) > 0, st: a.state, phase: a.bot?.phase, botDone: a.bot?.done, ok: a.bot?.success };
});
const pause = (tab) => app(page, (t) => window.__kevterra.toggleMenu(t), tab);
const resume = () => app(page, () => window.__kevterra.resume());

const shots = new Set();
const t0 = Date.now();
let lastLit = 0;
for (;;) {
  const s = await state();
  if (s.st === 'fin' || (s.botDone && !s.ok)) break;
  if (Date.now() - t0 > 25 * 60 * 1000) await fail('délai dépassé ' + JSON.stringify(s));
  if (s.fourOk && !shots.has('menus')) {
    shots.add('menus');
    for (const [tab, name] of [['sac', '03_sac'], ['carnet', '05_carnet'], ['carte', '06_carte']]) {
      await pause(tab); await shot(page, name); await resume();
    }
    await app(page, () => { window.__kevterra.toggleMenu('sac'); window.__kevterra.menu.show('artisanat'); });
    await shot(page, '04_artisanat'); await resume();
  }
  if (s.night && s.brumes >= 2 && !shots.has('nuit')) { shots.add('nuit'); await shot(page, '07_nuit_brumes'); }
  if (s.lit > lastLit) {
    lastLit = s.lit;
    // Plan de coupe : orbite autour du phare fraîchement allumé.
    await app(page, (i) => {
      const a = window.__kevterra; const site = a.game.world.gen.sites[i];
      a.state = 'pause';
      a.renderer.cinematic = { x: site.x + 18, y: site.y + 12, z: site.z + 18, yaw: Math.atan2(-(-18), -(-18)), pitch: -0.25 };
    }, s.lit - 1);
    await page.waitForTimeout(2500);
    await shot(page, `08_phare_${s.lit}`);
    await app(page, () => { const a = window.__kevterra; a.renderer.cinematic = null; a.state = 'jeu'; });
  }
  await page.waitForTimeout(500);
}
const fin = await state();
console.log('Fin du bot :', JSON.stringify(fin));
if (!fin.ended || fin.lit !== 5) await fail('le bot n’a pas terminé l’histoire');
await page.waitForSelector('#fin');
await shot(page, '09_fin');
const quests = await app(page, () => window.__kevterra.game.done.size);
if (quests < 39) await fail(`objectifs incomplets : ${quests}`);
await app(page, () => window.__kevterra.save());

// ——— Reprise de sauvegarde ———
await page.goto(BASE);
await page.waitForSelector('#b-continuer');
await page.click('#b-continuer');
await page.waitForFunction(() => !document.getElementById('chargement'), null, { timeout: 60000 });
const lit = await app(page, () => window.__kevterra.game.lit.filter(Boolean).length);
if (lit !== 5) await fail(`reprise : ${lit} phares au lieu de 5`);
console.log('Reprise OK : 5 phares');
await Promise.race([ctx.close().catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);

// ——— Mobile ———
const mctx = await browser.newContext({ ...devices['iPhone 13'] });
const m = await mctx.newPage();
watch(m);
await m.goto(BASE);
await m.waitForSelector('#titre');
await m.waitForTimeout(2500);
await shot(m, '10_mobile_titre');
await m.fill('.graine input', SEED);
await m.click('#b-nouveau');
await m.waitForFunction(() => !document.getElementById('chargement'), null, { timeout: 60000 });
await m.waitForTimeout(1500);
const touch = await m.evaluate(() => !document.getElementById('tactile')?.classList.contains('cache'));
if (!touch) await fail('commandes tactiles absentes');
await shot(m, '11_mobile_jeu');
const closeSoon = (p) => Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);
await closeSoon(mctx.close());
await closeSoon(browser.close());
server.kill();
const real = errors.filter((e) => !/GPU stall|willReadFrequently|fonts\.g/.test(e));
if (real.length) { console.error('Erreurs console :', real.slice(0, 10)); process.exit(1); }
console.log('✅ Parcours navigateur complet réussi');
process.exit(0);
