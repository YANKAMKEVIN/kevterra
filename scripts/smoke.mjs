/**
 * Test de fumée navigateur (rapide, ~1 min) : le canvas WebGL démarre sans erreur console,
 * l'image n'est pas vide, on peut lancer une partie et marcher, l'onglet caché fige la boucle
 * et sauvegarde, le mobile plafonne la résolution, et le jeu démarre même sans localStorage.
 * Usage : npm run build && npm run smoke
 */
import { mkdirSync } from 'node:fs';
import { closeSoon, devices, launchBrowser, realErrors, startServer } from './navigateur.mjs';

const OUT = process.env.OUT ?? 'captures-e2e';
mkdirSync(OUT, { recursive: true });
const { server, base: BASE } = await startServer();
const browser = await launchBrowser();
const errors = [];
let failed = 0;
const done = async (code) => {
  await closeSoon(browser.close());
  server.kill();
  process.exit(code);
};
const check = (ok, msg) => { console.log(ok ? '  ✔' : '  ✘', msg); if (!ok) failed++; };
const watch = (page, label) => {
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`); });
};
const ready = (page) => page.waitForFunction(() => window.__kevterra && !document.getElementById('chargement'), null, { timeout: 60000 });
/** Partie en cours et monde généré. */
const playing = (page) => page.waitForFunction(() => window.__kevterra?.state === 'jeu' && !window.__kevterra.loading, null, { timeout: 60000 });
const step = async (name, fn) => {
  console.log(name);
  try { await fn(); } catch (e) { check(false, `${name} : ${e.message}`); }
};

await step('Bureau : démarrage WebGL', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  watch(page, 'bureau');
  await page.goto(`${BASE}?capture=1`);
  await page.waitForSelector('#titre');
  await ready(page);
  await page.waitForTimeout(1500);
  const gl = await page.evaluate(() => {
    const r = window.__kevterra.renderer;
    const ctx = r.three.getContext();
    return { webgl2: typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext, lost: ctx.isContextLost(), w: r.canvas.width, h: r.canvas.height };
  });
  check(!gl.lost && gl.w > 0 && gl.h > 0, `contexte WebGL actif (${gl.w}×${gl.h}, webgl2=${gl.webgl2})`);
  // L'image du titre n'est pas uniforme (le monde est bien dessiné).
  const spread = await page.evaluate(() => {
    const src = window.__kevterra.renderer.canvas;
    const c = document.createElement('canvas'); c.width = 64; c.height = 36;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data;
    let min = 765, max = 0;
    for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; if (v < min) min = v; if (v > max) max = v; }
    return max - min;
  });
  check(spread > 40, `l’image n’est pas vide (écart de luminance ${spread})`);

  // Maillage : les workers tournent et produisent exactement la géométrie du fil principal.
  const mode = await page.evaluate(() => window.__kevterra.renderer.mesher.mode);
  check(mode === 'worker', `maillage dans un Web Worker (mode ${mode})`);
  const diffs = await page.evaluate(() => window.__kevterra.renderer.checkMeshing(6));
  check(diffs === 0, `maillage du worker identique au fil principal sur 6 tronçons (${diffs} écart)`);
  const genDiffs = await page.evaluate(() => window.__kevterra.renderer.checkGeneration(4));
  check(genDiffs === 0, `génération des tronçons dans le worker, identique au fil principal sur 4 tronçons (${genDiffs} écart)`);

  // Nouvelle partie : l'écran de chargement s'affiche, avance, puis disparaît.
  await page.fill('.graine input', 'fumee');
  await page.click('#b-nouveau');
  const screen = await page.evaluate(() => {
    const el = document.getElementById('chargement');
    const bar = el?.querySelector('[role=progressbar]');
    return { shown: !!el, text: el?.querySelector('.texte')?.textContent, logo: el?.querySelector('.logo')?.textContent, lamps: el?.querySelectorAll('.phares i').length, bar: !!bar };
  });
  check(screen.shown && screen.bar && screen.logo === 'KEVTERRA' && screen.lamps === 6, `écran de chargement pendant la génération (« ${screen.text} », ${screen.lamps} phares, barre)`);
  await page.screenshot({ path: `${OUT}/00_chargement.png` });
  await page.waitForFunction(() => {
    const v = document.querySelector('#chargement [role=progressbar]')?.getAttribute('aria-valuenow');
    if (v) window.__progresMax = Math.max(window.__progresMax ?? 0, Number(v));
    return window.__kevterra?.state === 'jeu' && !window.__kevterra.loading;
  }, null, { timeout: 60000, polling: 50 });
  const end = await page.evaluate(() => ({ gone: !document.getElementById('chargement'), max: window.__progresMax ?? 0 }));
  check(end.max > 0, `la barre de chargement avance (jusqu’à ${end.max} %)`);
  check(end.gone, 'l’écran de chargement disparaît une fois le monde prêt');
  const st = await page.evaluate(() => window.__kevterra.state);
  check(st === 'jeu', `nouvelle partie lancée (état ${st})`);

  // Marcher : touches réelles ; on essaie les quatre directions (le départ peut faire face à un arbre).
  const d0 = await page.evaluate(() => window.__kevterra.game.stats.distance ?? 0);
  for (let k = 0; k < 4; k++) {
    await page.evaluate((yaw) => { window.__kevterra.controls.yaw = yaw; }, k * Math.PI / 2);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyW');
  }
  const d1 = await page.evaluate(() => window.__kevterra.game.stats.distance ?? 0);
  check(d1 - d0 > 0.5, `le joueur avance avec Z/W (${(d1 - d0).toFixed(1)} m)`);

  // Onglet caché : la simulation est figée et la partie est sauvegardée.
  await page.evaluate(() => localStorage.removeItem('kevterra.monde'));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const t1 = await page.evaluate(() => window.__kevterra.game.time);
  await page.waitForTimeout(800);
  const t2 = await page.evaluate(() => window.__kevterra.game.time);
  check(t1 === t2, `onglet caché : le temps de jeu est figé (${t1.toFixed(2)} → ${t2.toFixed(2)})`);
  const saved = await page.evaluate(() => !!localStorage.getItem('kevterra.monde'));
  check(saved, 'onglet caché : la partie est sauvegardée');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  // En rendu logiciel, la CI peut ne dessiner qu'une image toutes les quelques centaines de ms :
  // on attend que le temps reparte (5 s au plus) au lieu d'une durée fixe, puis on vérifie l'absence de saut.
  await page.waitForFunction((t) => window.__kevterra.game.time > t, t2, { timeout: 5000 }).catch(() => {});
  const t3 = await page.evaluate(() => window.__kevterra.game.time);
  check(t3 > t2 && t3 - t2 < 5, `retour au premier plan : le temps repart sans saut (${(t3 - t2).toFixed(2)} s)`);

  // Remaillage au repos : immobile, plus aucun tronçon n'est reconstruit.
  await page.waitForTimeout(1500);
  const m1 = await page.evaluate(() => window.__kevterra.renderer.chunks.meshedCount);
  await page.waitForTimeout(1500);
  const m2 = await page.evaluate(() => window.__kevterra.renderer.chunks.meshedCount);
  check(m1 === m2, `immobile : aucun remaillage (${m1} → ${m2})`);
  await ctx.close();
});

await step('Clavier : menus parcourables sans souris', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  watch(page, 'clavier');
  await page.goto(BASE);
  await page.waitForSelector('#titre');
  await ready(page);
  await page.fill('.graine input', 'clavier');
  await page.click('#b-nouveau');
  await playing(page);
  const focus = () => page.evaluate(() => ({ key: document.activeElement?.dataset?.focus ?? document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent, open: !document.getElementById('menu').classList.contains('cache'), state: window.__kevterra.state }));
  await page.keyboard.press('KeyE');
  let f = await focus();
  check(f.open && f.key === 'onglet-sac', `E ouvre le sac, focus sur l’onglet actif (${f.key})`);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  f = await focus();
  check(f.open, `Tab parcourt le menu sans le fermer (focus ${f.key})`);
  // Aller jusqu'à la première case du sac, la choisir au clavier.
  for (let i = 0; i < 12 && !String(f.key).startsWith('case-'); i++) { await page.keyboard.press('Tab'); f = await focus(); }
  check(String(f.key).startsWith('case-') && /Case 1 : /.test(f.label), `les cases du sac sont atteignables et annoncées (« ${f.label} »)`);
  await page.keyboard.press('Enter');
  const picked = await page.evaluate(() => ({ pressed: document.activeElement?.getAttribute('aria-pressed'), key: document.activeElement?.dataset.focus }));
  check(picked.key === f.key, `après Entrée, le focus reste sur la même case (${picked.key}, aria-pressed=${picked.pressed})`);
  await page.keyboard.press('Escape');
  f = await focus();
  check(!f.open && f.state === 'jeu', `Échap referme le menu et rend la main au jeu (état ${f.state})`);
  await page.keyboard.press('Escape');
  f = await focus();
  check(f.state === 'pause' && /Reprendre/.test(f.label ?? ''), `Échap en jeu : pause, focus sur « Reprendre » (${f.label})`);
  await page.keyboard.press('Enter');
  f = await focus();
  check(f.state === 'jeu', `Entrée sur « Reprendre » relance la partie (état ${f.state})`);
  await ctx.close();
});

await step('Mobile (iPhone 13, DPR 3)', async () => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  watch(page, 'mobile');
  await page.goto(BASE);
  await page.waitForSelector('#titre');
  await ready(page);
  const q = await page.evaluate(() => ({ ...window.__kevterra.renderer.quality, max: window.__kevterra.renderer.maxRadius }));
  check(q.pixelRatio <= 1.5, `résolution plafonnée (pixelRatio ${q.pixelRatio} pour un écran DPR 3)`);
  check(q.max <= 4, `distance de vue réduite (${q.max} tronçons)`);
  await page.fill('.graine input', 'fumee');
  await page.click('#b-nouveau');
  await playing(page);
  const touch = await page.evaluate(() => !document.getElementById('tactile')?.classList.contains('cache'));
  check(touch, 'commandes tactiles affichées');
  // Tapotement bref sur SAUTER (appui et relâchement immédiats) : le saut n'est pas perdu.
  await page.waitForTimeout(1500);
  const box = await page.locator('#t-sauter').boundingBox();
  await page.evaluate(() => {
    const g = window.__kevterra.game; window.__saut = { y0: g.body.y, max: g.body.y, sol: g.body.onGround };
    const t = () => { window.__saut.max = Math.max(window.__saut.max, g.body.y); requestAnimationFrame(t); };
    requestAnimationFrame(t);
  });
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(1200);
  const saut = await page.evaluate(() => window.__saut);
  check(saut.max - saut.y0 > 0.3, `un tapotement bref sur SAUTER fait sauter (+${(saut.max - saut.y0).toFixed(2)} m, au sol au départ : ${saut.sol})`);
  await ctx.close();
});

await step('Sans localStorage (navigation privée stricte)', async () => {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await ctx.addInitScript(() => {
    for (const k of ['getItem', 'setItem', 'removeItem']) Storage.prototype[k] = () => { throw new DOMException('refusé', 'SecurityError'); };
  });
  const page = await ctx.newPage();
  watch(page, 'sans-stockage');
  await page.goto(BASE);
  await page.waitForSelector('#titre');
  await ready(page);
  await page.click('#b-nouveau');
  await playing(page);
  const st = await page.evaluate(() => { window.__kevterra.save(); return window.__kevterra.state; });
  check(st === 'jeu', 'la partie se lance et la sauvegarde ne plante pas');
  await ctx.close();
});

// Repli : sans Web Worker, ou avec un worker qui ne se charge pas, le jeu passe sur le fil principal.
for (const [label, init] of [
  ['Sans Web Worker (navigateur ancien)', () => { window.Worker = undefined; }],
  ['Worker qui ne se charge pas', () => { const W = window.Worker; window.Worker = function (_u, o) { return new W('./absent-worker.js', o); }; }],
]) {
  await step(label, async () => {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
    await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const own = [];
    page.on('pageerror', (e) => own.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/absent-worker|404/.test(m.text())) own.push(m.text()); });
    await page.goto(BASE);
    await page.waitForSelector('#titre');
    await ready(page);
    await page.fill('.graine input', 'repli');
    await page.click('#b-nouveau');
    await playing(page);
    const r = await page.evaluate(() => ({ mode: window.__kevterra.renderer.mesher.mode, loaded: window.__kevterra.renderer.chunks.loaded, state: window.__kevterra.state }));
    check(r.mode === 'principal' && r.state === 'jeu' && r.loaded > 20, `repli sur le fil principal, partie lancée (${r.loaded} tronçons)`);
    const real = realErrors(own);
    check(real.length === 0, `aucune erreur${real.length ? ' : ' + real.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  });
}

const real = realErrors(errors);
check(real.length === 0, `aucune erreur console${real.length ? ' : ' + real.slice(0, 5).join(' | ') : ''}`);
console.log(failed ? `❌ ${failed} vérification(s) en échec` : '✅ Fumée navigateur réussie');
await done(failed ? 1 : 0);
