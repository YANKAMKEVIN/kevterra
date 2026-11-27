/**
 * Captures de présentation de l'acte II (îles du ciel, jardin et lainards, abysses).
 * Usage : npm run build && node scripts/scenes.mjs [dossier]
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] ?? 'captures-e2e';
mkdirSync(OUT, { recursive: true });
const PORT = 4181;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));

const launch = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(launch);
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${PORT}/?graine=42`);
await page.waitForSelector('#titre');
await page.evaluate(() => window.__kevterra.newGame('42'));
await page.waitForFunction(() => !document.getElementById('chargement'), null, { timeout: 60000 });

/** Place la caméra, laisse les tronçons se construire, capture. */
async function scene(name, setup) {
  await page.evaluate(setup);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('📸', name);
}

// Île du ciel et Phare céleste, vus d'en dessous, en fin d'après-midi.
await scene('acte2_ile', () => {
  const a = window.__kevterra; const g = a.game; const s = g.world.gen.sites[5];
  g.time = 600 * 0.36; a.state = 'pause';
  g.inv.add('flamme_celeste', 1); g.lightPhare(5); g.drainEvents();
  g.teleport(s.x - 26, s.y - 14, s.z + 26);
  a.renderer.cinematic = { x: s.x - 26, y: s.y - 12, z: s.z + 26, yaw: Math.atan2(-26, 26), pitch: 0.22 };
});

// Jardin de blé à tous les stades et lainards, près du point de départ.
await scene('acte2_jardin', () => {
  const a = window.__kevterra; const g = a.game; const w = g.world; const sp = w.gen.spawn;
  g.time = 600 * 0.1; a.state = 'pause';
  const y = w.surfaceY(sp.x, sp.z, sp.y + 4);
  for (let dx = 0; dx < 7; dx++) for (let dz = 0; dz < 5; dz++) {
    const x = sp.x + dx, z = sp.z + dz;
    for (let k = 1; k < 5; k++) w.set(x, y + k, z, 0);
    w.set(x, y, z, 41);
    w.set(x, y + 1, z, 42 + Math.min(3, Math.floor((dx + dz) / 2)));
  }
  g.teleport(sp.x - 4.5, y + 1, sp.z - 3.5);
  for (const [dx, dz, age] of [[-3, 6, 300], [-1, 7.5, 300], [-4.5, 8.5, 60]]) {
    const l = g.herd.make(sp.x + dx, y + 1, sp.z + dz, age); l.yaw = 1.2 + dx * 0.4; g.herd.list.push(l);
  }
  a.renderer.cinematic = { x: sp.x - 6, y: y + 4.2, z: sp.z - 5, yaw: Math.atan2(-(sp.x + 2 - (sp.x - 6)), -(sp.z + 3 - (sp.z - 5))), pitch: -0.3 };
});

// Caverne abyssale : on cherche un grand vide tapissé de lumimousse.
await scene('acte2_abysses', () => {
  const a = window.__kevterra; const g = a.game; const w = g.world; const sp = w.gen.spawn;
  a.state = 'pause';
  let best = null, bestN = 0;
  for (let x = sp.x - 64; x < sp.x + 64; x += 4) for (let z = sp.z - 64; z < sp.z + 64; z += 4) {
    if (w.get(x, 3, z) !== 48 && w.get(x, 4, z) !== 48 && w.get(x, 5, z) !== 48) continue;
    let n = 0;
    for (let dx = -6; dx <= 6; dx += 2) for (let dz = -6; dz <= 6; dz += 2) if (w.get(x + dx, 8, z + dz) === 0) n++;
    if (n > bestN) { bestN = n; best = [x, z]; }
  }
  const [x, z] = best ?? [sp.x, sp.z];
  g.teleport(x + 0.5, 6, z + 0.5);
  a.renderer.cinematic = { x: x + 0.5, y: 8.2, z: z + 0.5, yaw: 0.8, pitch: -0.25 };
});

await browser.close();
server.kill();
process.exit(0);
