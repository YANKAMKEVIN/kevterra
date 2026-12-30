/**
 * Commandes dans un vrai navigateur : manette simulée (jeu et menus), clavier (touche maintenue,
 * flèches dans le sac, perte du pointeur), écran de fin, et cibles au doigt sur petits téléphones.
 * Usage : npm run build && npm run commandes
 */
import { closeSoon, devices, launchBrowser, realErrors, startServer } from './navigateur.mjs';

const { server, base: BASE } = await startServer();
const browser = await launchBrowser();
const errors = [];
let failed = 0;
let passed = 0;
const check = (ok, msg) => { console.log(ok ? '  ✔' : '  ✘', msg); if (ok) passed++; else failed++; };
const step = async (name, fn) => {
  console.log(name);
  try { await fn(); } catch (e) { check(false, `${name} : ${e.message.split('\n')[0]}`); }
};
const watch = (page, label) => {
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`); });
};
const ready = (page) => page.waitForFunction(() => window.__kevterra && !document.getElementById('chargement'), null, { timeout: 60000 });
const playing = (page) => page.waitForFunction(() => window.__kevterra?.state === 'jeu' && !window.__kevterra.loading, null, { timeout: 60000 });
const st = (page) => page.evaluate(() => {
  const a = window.__kevterra; const el = document.activeElement;
  return { state: a.state, menu: !document.getElementById('menu').classList.contains('cache'), focus: !el || el === document.body ? '' : el.dataset?.focus ?? el.textContent?.trim() ?? '', pressed: el?.getAttribute?.('aria-pressed'), slot: a.controls.slot, tab: document.querySelector('#menu [role=tab][aria-selected=true]')?.dataset.focus };
});
/** Attend `n` images de la boucle du jeu (la manette est lue une fois par image). */
const frames = async (page, n = 3) => {
  const f0 = await page.evaluate(() => window.__images);
  await page.waitForFunction((x) => window.__images >= x, f0 + n, { timeout: 20000 });
};
/** Compteur d'images posé avant le chargement du jeu. */
const imageCounter = () => { window.__images = 0; const t = () => { window.__images++; requestAnimationFrame(t); }; requestAnimationFrame(t); };
const newContext = async (opts, ...inits) => {
  const ctx = await browser.newContext(opts);
  for (const f of [imageCounter, ...inits]) await ctx.addInitScript(f);
  return ctx;
};
async function newWorld(page, seed) {
  await page.goto(BASE);
  await page.waitForSelector('#titre');
  await ready(page);
  await page.fill('.graine input', seed);
  await page.click('#b-nouveau');
  await playing(page);
}

// ————— Manette simulée (API Gamepad standard) —————
const fakePad = () => {
  const b = () => ({ pressed: false, touched: false, value: 0 });
  window.__pad = { id: 'Manette de test (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, b) };
  navigator.getGamepads = () => [window.__pad, null, null, null];
};
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, HAUT: 12, BAS: 13, GAUCHE: 14, DROITE: 15 };
const setBtn = (page, i, v) => page.evaluate(([k, on]) => { const b = window.__pad.buttons[k]; b.pressed = on; b.value = on ? 1 : 0; window.__pad.timestamp++; }, [i, v]);
const setAxes = (page, axes) => page.evaluate((a) => { window.__pad.axes = a; window.__pad.timestamp++; }, axes);
/** Appui bref : enfoncé pendant quelques images puis relâché. */
const tap = async (page, i) => { await setBtn(page, i, true); await frames(page, 2); await setBtn(page, i, false); await frames(page, 2); };

await step('Manette : écran titre, partie, menus', async () => {
  const ctx = await newContext({ viewport: { width: 1280, height: 720 } }, fakePad);
  const page = await ctx.newPage();
  watch(page, 'manette');
  await page.goto(BASE);
  await page.waitForSelector('#titre');
  await ready(page);
  await page.fill('.graine input', 'manette');
  await page.evaluate(() => document.activeElement?.blur());
  // Écran titre : la croix déplace le focus jusqu'au bouton principal « Partir en relevé », A le choisit.
  for (let i = 0; i < 4 && (await st(page)).focus !== 'Partir en relevé'; i++) await tap(page, BTN.BAS);
  let s = await st(page);
  check(s.focus === 'Partir en relevé', `titre : la croix atteint « Partir en relevé » (focus « ${s.focus} »)`);
  await tap(page, BTN.A);
  await playing(page);
  check(true, 'titre : A lance la partie');

  // Jeu : stick gauche = marcher, stick droit = regarder, A = sauter, LB/RB = barre rapide.
  const d0 = await page.evaluate(() => window.__kevterra.game.stats.distance ?? 0);
  for (let k = 0; k < 4; k++) {
    await page.evaluate((yaw) => { window.__kevterra.controls.yaw = yaw; }, k * Math.PI / 2);
    await setAxes(page, [0, -1, 0, 0]);
    await page.waitForTimeout(600);
  }
  await setAxes(page, [0, 0, 0, 0]);
  const d1 = await page.evaluate(() => window.__kevterra.game.stats.distance ?? 0);
  check(d1 - d0 > 0.5, `stick gauche : le joueur marche (${(d1 - d0).toFixed(1)} m)`);
  const y0 = await page.evaluate(() => window.__kevterra.controls.yaw);
  await setAxes(page, [0, 0, 1, 0]);
  await frames(page, 6);
  await setAxes(page, [0, 0, 0, 0]);
  const y1 = await page.evaluate(() => window.__kevterra.controls.yaw);
  check(Math.abs(y1 - y0) > 0.02, `stick droit : la vue tourne (${(y1 - y0).toFixed(2)} rad)`);
  await page.waitForFunction(() => window.__kevterra.game.body.onGround, null, { timeout: 10000 });
  await page.evaluate(() => { const g = window.__kevterra.game; window.__saut = { y0: g.body.y, max: g.body.y }; const t = () => { window.__saut.max = Math.max(window.__saut.max, g.body.y); requestAnimationFrame(t); }; requestAnimationFrame(t); });
  await tap(page, BTN.A);
  await page.waitForTimeout(800);
  const saut = await page.evaluate(() => window.__saut.max - window.__saut.y0);
  check(saut > 0.3, `A : le joueur saute (+${saut.toFixed(2)} m)`);
  await tap(page, BTN.RB);
  s = await st(page);
  check(s.slot === 1, `RB : case suivante de la barre rapide (case ${s.slot + 1})`);
  await tap(page, BTN.LB);
  await tap(page, BTN.LB);
  s = await st(page);
  check(s.slot === 8, `LB : case précédente, en boucle (case ${s.slot + 1})`);

  // Menus : Y ouvre le sac, la croix se déplace de case en case, A choisit, LB/RB changent d'onglet, B referme.
  await page.evaluate(() => { const inv = window.__kevterra.game.inv; inv.slots[1] = { item: 'planches', n: 4 }; });
  await tap(page, BTN.Y);
  s = await st(page);
  check(s.menu && s.state === 'menu', `Y ouvre le sac (focus ${s.focus})`);
  for (let i = 0; i < 3 && !String(s.focus).startsWith('case-'); i++) { await tap(page, BTN.BAS); s = await st(page); }
  check(String(s.focus).startsWith('case-'), `croix bas : le focus entre dans la grille (${s.focus})`);
  const c0 = Number(String(s.focus).slice(5));
  await tap(page, BTN.DROITE);
  s = await st(page);
  check(s.focus === `case-${c0 + 1}`, `croix droite : case voisine (${s.focus})`);
  await tap(page, BTN.A);
  s = await st(page);
  check(s.focus === `case-${c0 + 1}` && s.pressed === 'true' && s.state === 'menu', `A sur une case pleine : l’objet est pris, le focus reste dessus (${s.focus}, aria-pressed=${s.pressed})`);
  await tap(page, BTN.RB);
  s = await st(page);
  check(s.tab === 'onglet-artisanat', `RB dans le menu : onglet suivant (${s.tab})`);
  await tap(page, BTN.LB);
  s = await st(page);
  check(s.tab === 'onglet-sac', `LB dans le menu : onglet précédent (${s.tab})`);
  await tap(page, BTN.B);
  s = await st(page);
  check(!s.menu && s.state === 'jeu', `B referme le menu (état ${s.state})`);

  // Pause : Start l'ouvre, A sur « Reprendre » relance sans faire sauter le joueur.
  await page.waitForFunction(() => window.__kevterra.game.body.onGround, null, { timeout: 10000 });
  await tap(page, BTN.START);
  s = await st(page);
  check(s.state === 'pause' && s.focus === 'Reprendre', `Start : pause, focus sur « Reprendre » (${s.focus})`);
  await page.evaluate(() => { const g = window.__kevterra.game; window.__saut = { y0: g.body.y, max: g.body.y }; });
  await setBtn(page, BTN.A, true);
  await frames(page, 8);
  s = await st(page);
  const leak = await page.evaluate(() => window.__saut.max - window.__saut.y0);
  await setBtn(page, BTN.A, false);
  await frames(page, 2);
  check(s.state === 'jeu' && leak < 0.2, `A sur « Reprendre » : la partie reprend sans saut parasite (état ${s.state}, +${leak.toFixed(2)} m)`);

  // Options à la manette : la croix règle un curseur.
  await tap(page, BTN.START);
  for (let i = 0; i < 4 && (await st(page)).focus !== 'Options'; i++) await tap(page, BTN.BAS);
  await tap(page, BTN.A);
  s = await st(page);
  check(s.tab === 'onglet-options', `pause → Options à la manette (${s.tab})`);
  const v0 = await page.evaluate(() => window.__kevterra.opts.volume);
  for (let i = 0; i < 6 && (await page.evaluate(() => document.activeElement?.type)) !== 'range'; i++) await tap(page, BTN.BAS);
  // Le premier curseur atteint est la distance de vue : on descend jusqu'au volume.
  for (let i = 0; i < 2; i++) await tap(page, BTN.BAS);
  await tap(page, BTN.GAUCHE);
  const v1 = await page.evaluate(() => window.__kevterra.opts.volume);
  check(v1 < v0, `croix gauche sur le curseur Volume : ${Math.round(v0 * 100)} % → ${Math.round(v1 * 100)} %`);
  await tap(page, BTN.B);
  s = await st(page);
  check(s.state === 'jeu', `B referme les options (état ${s.state})`);
  await ctx.close();
});

await step('Clavier : touches maintenues, flèches, pointeur, écran de fin', async () => {
  const ctx = await newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  watch(page, 'clavier');
  await newWorld(page, 'clavier2');
  // Une touche maintenue répète son appui : le sac ne doit pas s'ouvrir et se refermer en boucle.
  await page.keyboard.down('KeyE');
  for (let i = 0; i < 5; i++) await page.keyboard.down('KeyE');
  await page.keyboard.up('KeyE');
  let s = await st(page);
  check(s.menu && s.state === 'menu', `E maintenu (répétition) : le sac reste ouvert (état ${s.state})`);

  // Flèches dans le sac.
  await page.keyboard.press('Tab');
  for (let i = 0; i < 12 && !String(s.focus).startsWith('case-'); i++) { await page.keyboard.press('Tab'); s = await st(page); }
  const first = String(s.focus);
  await page.keyboard.press('ArrowRight');
  s = await st(page);
  check(s.focus === `case-${Number(first.slice(5)) + 1}`, `flèche droite dans le sac : ${first} → ${s.focus}`);
  await page.keyboard.press('ArrowDown');
  const down = await st(page);
  check(down.focus === `case-${Number(s.focus.slice(5)) + 9}`, `flèche bas : case de la rangée suivante (${s.focus} → ${down.focus})`);
  await page.keyboard.press('ArrowUp');
  s = await st(page);
  check(s.focus === `case-${Number(down.focus.slice(5)) - 9}`, `flèche haut : retour à la rangée du dessus (${s.focus})`);
  await page.keyboard.press('ArrowLeft');
  s = await st(page);
  check(s.focus === first, `flèche gauche : retour à la case de départ (${s.focus})`);
  await page.keyboard.press('Escape');

  await page.keyboard.down('Escape');
  for (let i = 0; i < 5; i++) await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  s = await st(page);
  check(s.state === 'pause', `Échap maintenu : la pause reste ouverte (état ${s.state})`);
  await page.keyboard.press('Enter');

  // Pointeur libéré par le navigateur (Échap avalé, changement de fenêtre) : la partie se met en pause.
  await page.evaluate(() => {
    const cv = document.getElementById('vue');
    let locked = cv;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => locked });
    document.dispatchEvent(new Event('pointerlockchange'));
    locked = null;
    document.dispatchEvent(new Event('pointerlockchange'));
  });
  s = await st(page);
  check(s.state === 'pause', `pointeur libéré en jeu : pause (état ${s.state})`);
  await page.keyboard.press('Enter');
  await page.evaluate(() => { delete document.pointerLockElement; });

  // Écran de fin : focus sur « Continuer à bâtir », Échap y revient au monde.
  await page.evaluate(() => window.__kevterra.game.emit({ t: 'end' }));
  await page.waitForSelector('#fin', { timeout: 15000 });
  await page.waitForTimeout(200);
  s = await st(page);
  check(/Continuer/.test(s.focus), `écran de fin : focus sur « Continuer à bâtir » (« ${s.focus} »)`);
  await page.keyboard.press('Escape');
  s = await st(page);
  const finGone = await page.evaluate(() => !document.getElementById('fin'));
  check(s.state === 'jeu' && finGone, `Échap sur l’écran de fin : retour au monde (état ${s.state})`);

  // Fin d'acte puis retour au titre avant l'écran de fin : il ne doit pas surgir sur le titre.
  await page.waitForFunction(() => window.__kevterra.state === 'jeu', null, { timeout: 5000 });
  await page.evaluate(() => window.__kevterra.game.emit({ t: 'end' }));
  await frames(page, 2);
  await page.evaluate(() => window.__kevterra.quitToTitle());
  await page.waitForTimeout(5500);
  s = await st(page);
  const fin = await page.evaluate(() => !!document.getElementById('fin'));
  check(s.state === 'titre' && !fin, `écran de fin annulé après retour au titre (état ${s.state}, écran de fin ${fin ? 'affiché' : 'absent'})`);
  await ctx.close();
});

for (const [label, device] of [['iPhone SE couché', { ...devices['iPhone SE'], viewport: { width: 667, height: 375 } }], ['Pixel 7 couché', devices['Pixel 7 landscape']]]) {
  await step(`Au doigt : cibles d’au moins 44 px (${label})`, async () => {
    const ctx = await newContext(device);
    const page = await ctx.newPage();
    watch(page, label);
    await newWorld(page, '42');
    // Même trajet dégagé que le contrôle Android, avec de vrais événements tactiles.
    const cdp = await ctx.newCDPSession(page);
    const joy = await page.locator('#joy').boundingBox();
    const before = await page.evaluate(() => ({ x: window.__kevterra.game.body.x, z: window.__kevterra.game.body.z }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joy.x + joy.width / 2, y: joy.y + 10 }] });
    try {
      await page.waitForFunction(() => window.__kevterra.controls.read().forward > 0.5);
      await page.waitForFunction(([x, z]) => Math.hypot(window.__kevterra.game.body.x - x, window.__kevterra.game.body.z - z) > 0.5, [before.x, before.z]);
      check(true, 'joystick tactile : axe avant reçu et déplacement supérieur à un demi-bloc');
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    check(await page.evaluate(() => !window.__kevterra.controls.moving), 'joystick tactile : retour au repos après relâchement');
    const small = (sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
      .map((e) => { const r = e.getBoundingClientRect(); return { k: e.dataset.focus ?? e.id ?? e.textContent.trim().slice(0, 14), w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter((r) => r.w > 0 && (r.w < 44 || r.h < 44)), sel);
    let bad = await small('#tactile .tbtn, #barre .case');
    check(bad.length === 0, `commandes de jeu et barre rapide${bad.length ? ' : ' + JSON.stringify(bad.slice(0, 4)) : ''}`);
    // Rien ne se recouvre : suivi des objectifs, boussole, boutons, joystick et barre rapide.
    const overlaps = await page.evaluate(() => {
      // Pire cas, indépendant du monde tiré : le nom de phare le plus long et une distance à quatre chiffres.
      const nom = document.querySelector('#boussole .cap-nom'), dist = document.querySelector('#boussole .cap-dist');
      if (nom && dist) { nom.textContent = 'Phare du Désert ocre'; dist.textContent = '9999 m'; }
      const els = [...document.querySelectorAll('#suivi, #haut, #barre, #joy, #tactile .tbtn')].filter((e) => e.getClientRects().length);
      const out = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${els[i].id} × ${els[j].id}`);
      }
      return out;
    });
    check(overlaps.length === 0, `aucun élément de l’écran de jeu n’en recouvre un autre${overlaps.length ? ' : ' + overlaps.join(', ') : ''}`);
    await page.tap('#t-sac');
    await page.waitForFunction(() => window.__kevterra.state === 'menu');
    bad = await small('#menu button, #menu [role=button]');
    check(bad.length === 0, `sac : onglets, cases et boutons${bad.length ? ' : ' + JSON.stringify(bad.slice(0, 4)) : ''}`);
    await page.tap('[data-focus=onglet-artisanat]');
    bad = await small('#menu button:not([disabled])');
    check(bad.length === 0, `artisanat : boutons Créer${bad.length ? ' : ' + JSON.stringify(bad.slice(0, 4)) : ''}`);
    await ctx.close();
  });
}

const real = realErrors(errors);
check(real.length === 0, `aucune erreur console${real.length ? ' : ' + real.slice(0, 5).join(' | ') : ''}`);
console.log(failed ? `❌ ${failed} vérification(s) en échec sur ${passed + failed}` : `✅ Commandes : ${passed} vérifications réussies`);
await closeSoon(browser.close());
server.kill();
process.exit(failed ? 1 : 0);
