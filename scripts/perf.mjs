/**
 * Mesure de performance dans Chromium (WebGL logiciel) :
 *  - temps de génération initiale d'une nouvelle partie (clic → monde prêt),
 *  - plus longue image pendant la génération (le fil principal reste-t-il réactif ?),
 *  - images dessinées en 5 s de marche.
 * Les seuils sont volontairement larges (machines de CI lentes, rendu logiciel) : ils ne
 * bloquent qu'une régression grossière. Résultats dans perf.json.
 * Usage : npm run build && npm run perf
 */
import { writeFileSync } from 'node:fs';
import { closeSoon, launchBrowser, realErrors, startServer } from './navigateur.mjs';

const SEUILS = {
  generationMs: Number(process.env.PERF_MAX_GEN_MS ?? 30000),
  imagesEn5s: Number(process.env.PERF_MIN_FRAMES ?? 10),
};
const RUNS = Number(process.env.PERF_RUNS ?? 2);

const { server, base } = await startServer(4183);
const browser = await launchBrowser();
const errors = [];
const results = [];

for (let run = 0; run < RUNS; run++) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base);
  await page.waitForSelector('#titre');
  await page.waitForFunction(() => window.__kevterra && !document.getElementById('chargement'), null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.fill('.graine input', `perf-${run}`);
  // Chronomètre et relevé des images démarrés dans la page, juste avant le clic.
  await page.evaluate(() => {
    const m = { t0: performance.now(), last: performance.now(), worst: 0, frames: 0, ready: 0, long: 0, over50: 0 };
    window.__perf = m;
    // Tâches longues (> 50 ms) du fil principal : ce que le joueur ressent comme des à-coups.
    // Temps JavaScript passé dans le rendu d'une image (tronçons compris), indépendant du rendu logiciel.
    const R = window.__kevterra.renderer;
    const frame = R.frame.bind(R);
    m.js = { sum: 0, max: 0, n: 0 };
    R.frame = (...args) => { const t = performance.now(); const r = frame(...args); const d = performance.now() - t; m.js.sum += d; m.js.max = Math.max(m.js.max, d); m.js.n++; return r; };
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!m.ready) m.long += e.duration; }).observe({ type: 'longtask' }); } catch { /* non pris en charge */ }
    const tick = () => {
      const now = performance.now();
      if (!m.ready) { m.worst = Math.max(m.worst, now - m.last); m.frames++; if (now - m.last > 50) m.over50++; }
      m.last = now;
      const a = window.__kevterra;
      if (!m.ready && a.state === 'jeu' && !a.loading) m.ready = now;
      if (!m.ready) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.click('#b-nouveau');
  await page.waitForFunction(() => window.__perf.ready > 0, null, { timeout: 120000 });
  const gen = await page.evaluate(() => {
    const m = window.__perf; const r = window.__kevterra.renderer.chunks;
    return { generationMs: Math.round(m.ready - m.t0), pireImageMs: Math.round(m.worst), imagesPendant: m.frames, imagesLentes: m.over50, tachesLonguesMs: Math.round(m.long),
      jsImageMoyenMs: +(m.js.sum / Math.max(1, m.js.n)).toFixed(1), jsImageMaxMs: Math.round(m.js.max), jsTotalMs: Math.round(m.js.sum), troncons: r.loaded, maillage: r.mesher?.mode ?? 'principal' };
  });
  // 5 s de marche : on compte les images réellement dessinées.
  await page.evaluate(() => { const j = window.__perf.js; j.sum = 0; j.max = 0; j.n = 0; });
  await page.keyboard.down('KeyW');
  const frames = await page.evaluate(() => new Promise((resolve) => {
    let n = 0, worst = 0, last = performance.now();
    const t0 = last;
    const tick = () => {
      const now = performance.now();
      worst = Math.max(worst, now - last); last = now; n++;
      const j = window.__perf.js;
      if (now - t0 < 5000) requestAnimationFrame(tick); else resolve({ imagesEn5s: n, pireImageMarcheMs: Math.round(worst), jsMarcheMaxMs: Math.round(j.max) });
    };
    requestAnimationFrame(tick);
  }));
  await page.keyboard.up('KeyW');
  const r = { run, ...gen, ...frames };
  console.log(JSON.stringify(r));
  results.push(r);
  await closeSoon(ctx.close());
}
await closeSoon(browser.close());
server.kill();

const median = (k) => { const v = results.map((r) => r[k]).sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]; };
const resume = {
  generationMs: median('generationMs'), pireImageGenerationMs: median('pireImageMs'), tachesLonguesMs: median('tachesLonguesMs'),
  jsImageMoyenMs: median('jsImageMoyenMs'), jsImageMaxMs: median('jsImageMaxMs'), jsTotalMs: median('jsTotalMs'), jsMarcheMaxMs: median('jsMarcheMaxMs'),
  imagesEn5s: median('imagesEn5s'), pireImageMarcheMs: median('pireImageMarcheMs'), maillage: results[0]?.maillage, seuils: SEUILS, mesures: results,
};
writeFileSync(process.env.PERF_OUT ?? 'perf.json', JSON.stringify(resume, null, 2));
let failed = 0;
const check = (ok, msg) => { console.log(ok ? '  ✔' : '  ✘', msg); if (!ok) failed++; };
check(resume.generationMs <= SEUILS.generationMs, `génération initiale ${resume.generationMs} ms (plafond ${SEUILS.generationMs})`);
check(resume.imagesEn5s >= SEUILS.imagesEn5s, `${resume.imagesEn5s} images en 5 s de marche (plancher ${SEUILS.imagesEn5s})`);
console.log(`  · génération : plus longue image ${resume.pireImageGenerationMs} ms ; JS par image ${resume.jsImageMoyenMs} ms en moyenne, ${resume.jsImageMaxMs} ms au pire (${resume.jsTotalMs} ms en tout) ; maillage : ${resume.maillage}`);
console.log(`  · marche : JS par image ${resume.jsMarcheMaxMs} ms au pire`);
const real = realErrors(errors);
check(real.length === 0, `aucune erreur console${real.length ? ' : ' + real.slice(0, 5).join(' | ') : ''}`);
console.log(failed ? `❌ ${failed} seuil(s) de performance dépassé(s)` : '✅ Performance dans les seuils');
process.exit(failed ? 1 : 0);
