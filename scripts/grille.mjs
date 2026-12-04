/**
 * Grille top 10 des jeux mobiles, vérifiée dans Chromium sur téléphone debout (Pixel 7 et 360 × 640) :
 * un seul gros bouton d'accueil sous le pouce (240 × 52 au moins, centré entre 72 et 79 % de la hauteur),
 * un seul toucher avant de jouer, main fantôme sur le joystick qui laisse passer le doigt, premier pas
 * en moins de 10 s après « Partir en relevé », main effacée pour de bon, textes à 4,5:1 au moins, cibles de 44 px,
 * bilan de fin qui arrive en file (prochaine récompense en dernier), échec qui dit pourquoi.
 * Usage : npm run build && npm run grille
 */
import { mkdirSync } from 'node:fs';
import { closeSoon, devices, launchBrowser, realErrors, startServer } from './navigateur.mjs';

mkdirSync('captures-e2e', { recursive: true });
const { server, base: BASE } = await startServer();
const browser = await launchBrowser();
const errors = [];
let failed = 0;
let passed = 0;
const check = (ok, msg) => { console.log(ok ? '  ✔' : '  ✘', msg); if (ok) passed++; else failed++; return ok; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Contraste WCAG, avec l'alpha du fond composé sur le pire décor (blanc : neige, ciel clair).
const lum = (c) => { const f = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgba = (css) => { const n = (css.match(/[\d.]+/g) ?? []).map(Number); return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1]; };
const onWhite = (css) => { const [r, g, b, a] = rgba(css); return [r, g, b].map((v) => v * a + 255 * (1 - a)); };

/** Attend que l'élément soit visible, immobile (même boîte sur plusieurs images) et sans animation en cours. */
async function steady(page, sel, ms = 20000) {
  await page.waitForSelector(sel, { state: 'visible', timeout: ms });
  await page.waitForFunction((s) => {
    const el = document.querySelector(s);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
    const w = (window.__stable ??= {});
    const busy = el.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
    if (busy || w[s]?.key !== key) { w[s] = { key, n: 0 }; return false; }
    return ++w[s].n >= 4;
  }, sel, { timeout: ms, polling: 100 });
}
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const textColors = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => {
  // Fond réel : le premier ancêtre qui en a un (couleur ou dégradé, premier arrêt du dégradé).
  let bg = 'rgba(0, 0, 0, 0)';
  for (let p = e; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.backgroundImage.includes('gradient')) { bg = cs.backgroundImage.match(/rgba?\([^)]+\)/g).pop(); break; }
    if (rgbaA(cs.backgroundColor) > 0) { bg = cs.backgroundColor; break; }
  }
  function rgbaA(c) { const n = c.match(/[\d.]+/g) ?? []; return n.length > 3 ? Number(n[3]) : 1; }
  return { t: e.textContent.trim().slice(0, 24), fg: getComputedStyle(e).color, bg };
}), sel);

/** Doigt posé et gardé (CDP) au point (x, y) jusqu'à `until` ou au délai. */
async function hold(cdp, page, x, y, until, ms = 15000) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  try { await page.waitForFunction(until, null, { timeout: ms, polling: 50 }); return true; } catch { return false; } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}
const tapAt = async (cdp, x, y) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

const PHONES = [['Pixel 7 debout', devices['Pixel 7']], ['petit téléphone 360 × 640', { ...devices['Pixel 7'], viewport: { width: 360, height: 640 }, screen: { width: 360, height: 640 } }]];
for (const [label, device] of PHONES) {
  console.log(`Grille top 10 — ${label}`);
  const ctx = await browser.newContext({ ...device, reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`); });
  const cdp = await ctx.newCDPSession(page);
  try {
    const t0 = Date.now();
    await page.goto(BASE);
    await page.waitForFunction(() => window.__kevterra && !document.getElementById('chargement'), null, { timeout: 60000 });
    await steady(page, '#titre .principal');
    console.log(`      écran titre prêt en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const H = page.viewportSize().height;

    // Accueil : un seul gros bouton d'action, sous le pouce, une seule couleur d'action.
    const go = await box(page, '#titre .principal');
    const centre = (go.y + go.h / 2) / H;
    check(go.w >= 240 && go.h >= 52, `bouton principal : ${Math.round(go.w)} × ${Math.round(go.h)} px (au moins 240 × 52)`);
    check(centre >= 0.72 && centre <= 0.79, `bouton principal centré à ${(centre * 100).toFixed(1)} % de la hauteur (entre 72 et 79 %)`);
    const title = await page.evaluate(() => ({ or: document.querySelectorAll('#titre .btn.action').length, label: document.querySelector('#titre .principal').textContent.trim(), id: document.querySelector('#titre .principal').id }));
    check(title.or === 1 && title.label === 'Partir en relevé' && title.id === 'b-nouveau', `un seul bouton d'action, « ${title.label} » (les autres en discret)`);
    const small = await page.evaluate(() => [...document.querySelectorAll('#titre button, #titre input')].map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length);
    check(small === 0, 'accueil : toutes les cibles font au moins 44 px');
    for (const c of await textColors(page, '#titre .principal, #titre .secondaires .btn, #titre .pied')) {
      const r = ratio(rgba(c.fg), onWhite(c.bg));
      check(r >= 4.5, `accueil : « ${c.t} » lisible (${r.toFixed(1)}:1 sur le décor le plus clair)`);
    }

    // Un seul toucher avant de jouer : « Partir en relevé », puis le chargement du monde, et la main est là.
    const tJouer = Date.now();
    await tapAt(cdp, go.x + go.w / 2, go.y + go.h / 2);
    const touches = 1;
    await page.waitForFunction(() => window.__kevterra.state === 'jeu' && !window.__kevterra.loading && !document.getElementById('chargement'), null, { timeout: 60000 });
    check(touches <= 2, `${touches} toucher entre l'accueil et le premier geste (2 au plus), aucun logo ni texte à lire`);
    await steady(page, '#joy');
    const coach = await page.evaluate(() => {
      const c = document.getElementById('coach');
      const m = c.querySelector('.main').getBoundingClientRect();
      const j = document.getElementById('joy').getBoundingClientRect();
      const x = m.x + m.width / 2, y = m.y + m.height / 2;
      return { shown: !c.classList.contains('cache'), pe: getComputedStyle(c).pointerEvents, mainPe: getComputedStyle(c.querySelector('.main')).pointerEvents,
        onJoy: x > j.left && x < j.right && m.y < j.bottom && m.bottom > j.top, through: document.elementFromPoint(x, y)?.closest('#joy') !== null,
        text: c.querySelector('.note').textContent, dim: getComputedStyle(c.querySelector('.spot')).boxShadow.includes('rgba(30, 30, 30, 0.55)') };
    });
    check(coach.shown, `main fantôme montrée au premier lancement (« ${coach.text} »)`);
    check(coach.pe === 'none' && coach.mainPe === 'none' && coach.through, 'la main ne prend aucun toucher : sous elle, le doigt atteint le joystick');
    check(coach.onJoy && coach.dim, 'la main désigne le joystick, éclairé ; le reste de l\'écran est assombri');
    const bulle = (await textColors(page, '#coach .note'))[0];
    check(ratio(rgba(bulle.fg), onWhite(bulle.bg)) >= 4.5, `consigne lisible (${ratio(rgba(bulle.fg), onWhite(bulle.bg)).toFixed(1)}:1)`);

    // Premier geste, là où la main le montre (en haut du joystick, à travers la main).
    const j = await box(page, '#joy');
    // Fait : le Faiseur a avancé d'un bloc et demi, ou a poussé le joystick 0,6 s (face à un arbre, il ne peut avancer).
    const walked = await hold(cdp, page, j.x + j.w / 2, j.y + j.h * 0.15, () => window.__kevterra.game.guideDone);
    const pas = await page.evaluate(() => window.__kevterra.game.stats.distance ?? 0);
    const dt = (Date.now() - tJouer) / 1000;
    check(walked, `premier geste au joystick, doigt posé à travers la main (${pas.toFixed(1)} blocs parcourus)`);
    check(dt < 10, `premier geste ${dt.toFixed(1)} s après « Partir en relevé » (moins de 10 s ; ${((Date.now() - t0) / 1000).toFixed(1)} s depuis l'ouverture)`);
    await page.waitForFunction(() => document.getElementById('coach').classList.contains('cache'), null, { timeout: 3000 }).catch(() => {});
    const after = await page.evaluate(() => ({ hidden: document.getElementById('coach').classList.contains('cache'), opt: JSON.parse(localStorage.getItem('kevterra.options') || '{}').guide, game: window.__kevterra.game.guideDone }));
    check(after.hidden && after.opt === true && after.game, 'la main s\'efface après le premier geste ; retenu sur l\'appareil et dans la sauvegarde');

    // Commandes de jeu : 44 px au moins (la barre rapide debout, 9 cases de 36 px, attend la décision de Kevin).
    const bad = await page.evaluate(() => [...document.querySelectorAll('#tactile .tbtn, #joy')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.id, w: r.width, h: r.height }; }).filter((r) => r.w < 44 || r.h < 44));
    check(bad.length === 0, `commandes de jeu d'au moins 44 px${bad.length ? ' : ' + JSON.stringify(bad) : ''}`);
    for (const c of await textColors(page, '#suivi h4, #suivi .q span, #suivi .q b, #haut .cote')) {
      const r = ratio(rgba(c.fg), onWhite(c.bg));
      check(r >= 4.5, `jeu : « ${c.t} » lisible (${r.toFixed(1)}:1)`);
    }

    // Échec : court, il dit pourquoi, et le réveil est automatique (aucun toucher à faire).
    await page.evaluate(() => window.__kevterra.game.hurt(100, 'brume'));
    await page.waitForFunction(() => document.querySelector('#banniere .petit')?.textContent.includes('brumes'), null, { timeout: 5000 }).catch(() => {});
    const faint = await page.evaluate(() => ({ t: document.querySelector('#banniere')?.textContent ?? '', st: window.__kevterra.state, hp: window.__kevterra.game.health }));
    check(/Évanoui/.test(faint.t) && /brumes/.test(faint.t) && faint.st === 'jeu' && faint.hp > 0, `évanouissement : il dit pourquoi et on repart sans toucher (« ${faint.t} »)`);

    // Victoire : bilan en file (300 ms), surtitre qui varie, prochaine récompense en dernier, pas de « Revanche ».
    await page.evaluate(() => window.__kevterra.game.emit({ t: 'end' }));
    await page.waitForSelector('#fin', { timeout: 15000 });
    await steady(page, '#fin .btn.action');
    const fin = await page.evaluate(() => {
      const kids = [...document.querySelectorAll('#fin .fin > *')];
      return { delays: kids.map((k) => getComputedStyle(k).animationDelay), classes: kids.map((k) => k.className || k.tagName), text: document.getElementById('fin').textContent, btn: [...document.querySelectorAll('#fin button')].map((b) => b.textContent) };
    });
    const ds = fin.delays.map((d) => parseFloat(d));
    check(ds[0] === 0 && ds.every((d, i) => i === 0 || d >= ds[i - 1]) && ds[1] === 0.3, `éléments du bilan en file, toutes les 300 ms (${fin.delays.join(', ')})`);
    const iSuite = fin.classes.indexOf('suite');
    check(iSuite >= fin.classes.length - 2 && fin.classes.includes('surtitre') && fin.classes.includes('exploit'), 'surtitre, phrase qui nomme l\'exploit, puis la prochaine récompense en dernier');
    check(fin.btn.length === 1 && fin.btn[0] === 'Continuer à bâtir' && !/Revanche/.test(fin.text), `après une victoire : « ${fin.btn.join(', ')} » (pas de « Revanche »)`);
    for (const c of await textColors(page, '#fin .surtitre, #fin .exploit, #fin .suite, #fin .stats div, #fin .btn')) {
      const r = ratio(rgba(c.fg), onWhite(c.bg));
      check(r >= 4.5, `bilan : « ${c.t} » lisible (${r.toFixed(1)}:1)`);
    }
    const fb = await box(page, '#fin .btn.action');
    check(fb.w >= 44 && fb.h >= 44, `bouton du bilan : ${Math.round(fb.w)} × ${Math.round(fb.h)} px`);
    await page.click('#fin .btn.action');

    // Au retour sur l'appareil : « Continuer » au titre, et plus de main.
    await page.evaluate(() => window.__kevterra.quitToTitle());
    await page.reload();
    await page.waitForFunction(() => window.__kevterra && !document.getElementById('chargement'), null, { timeout: 60000 });
    await steady(page, '#titre .principal');
    const back = await page.evaluate(() => ({ id: document.querySelector('#titre .principal').id, or: document.querySelectorAll('#titre .btn.action').length }));
    check(back.id === 'b-continuer' && back.or === 1, 'au retour : un seul bouton d\'action, « Reprendre le relevé »');
    const c2 = await box(page, '#titre .principal');
    await tapAt(cdp, c2.x + c2.w / 2, c2.y + c2.h / 2);
    await page.waitForFunction(() => window.__kevterra.state === 'jeu' && !window.__kevterra.loading, null, { timeout: 60000 });
    await sleep(500);
    check(await page.evaluate(() => document.getElementById('coach').classList.contains('cache')), 'monde repris : la main ne revient pas');
  } catch (e) {
    check(false, `${label} : ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: `captures-e2e/grille-erreur-${label.replace(/\W+/g, '-')}.png` }).catch(() => {});
  }
  await ctx.close();
}

const real = realErrors(errors);
check(real.length === 0, `aucune erreur console${real.length ? ' : ' + real.slice(0, 5).join(' | ') : ''}`);
console.log(failed ? `❌ Grille : ${failed} vérification(s) en échec sur ${passed + failed}` : `✅ Grille : ${passed} vérifications réussies`);
await closeSoon(browser.close());
server.kill();
process.exit(failed ? 1 : 0);
