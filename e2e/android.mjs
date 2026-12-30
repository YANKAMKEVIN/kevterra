/**
 * Parcours complet de l'appli Android de KEVTERRA sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, scène 3D
 * (WebGL), options au doigt, nouveau monde, déplacement au joystick tactile, minage au bouton,
 * bouton retour (options, sac, pause, titre), arrière-plan (monde enregistré, pause au retour),
 * paysage, cadence d'images, puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { back, check, diag, finish, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const etat = (page) => page.evaluate(() => window.__kevterra.state);
const position = (page) => page.evaluate(() => { const b = window.__kevterra.game.body; return { x: b.x, z: b.z }; });

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, attendu, libelle) {
  await back();
  if (await until(page, libelle, (e) => window.__kevterra.state === e, 8000, attendu)) check(true, libelle);
  else await diag(libelle);
}

/** Centre d'un élément, en pixels de l'écran du téléphone. */
async function centre(page, sel) {
  const r = await page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, h: b.height }; }, sel);
  return { ...(await screenPoint(page, r.x, r.y)), haut: (await screenPoint(page, r.x, r.y - r.h * 0.45)).y };
}

// Journal d'Android en continu dans un fichier : il reste lisible même si l'émulateur s'arrête net.
mkdirSync('e2e/out', { recursive: true });
const journal = createWriteStream('e2e/out/logcat-continu.txt');
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync('e2e/out/logcat-continu.txt', 'utf8').split('\n');
  const utiles = lignes.filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityManager|Capacitor|AndroidRuntime|DEBUG|libc|GL/i.test(l));
  console.log(`      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles.slice(-60).map((l) => '      | ' + l.trim()).join('\n')}`);
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  // Le titre s'affiche sous l'écran de chargement, qui reste tant que le paysage se construit.
  await until(page, 'le jeu démarre', () => window.__kevterra?.state === 'titre' && !!document.querySelector('#b-nouveau') && !document.getElementById('chargement'), 120000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['700 20px "Space Mono"', '600 20px "IBM Plex Sans"'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['Space Mono', 'IBM Plex Sans'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVTERRA natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => !navigator.serviceWorker?.controller), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => !!window.__kevterra.renderer && !document.querySelector('.ecran code')), 'scène 3D (WebGL) créée');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Options au doigt depuis le titre ; le retour les referme.
  await tapOn(page, 'text=Options');
  await until(page, 'options au toucher', () => window.__kevterra.state === 'menu');
  await retourVers(page, 'titre', 'retour depuis les options : titre');

  // Nouveau monde : génération, puis commandes tactiles.
  // Terrain reproductible : une graine aléatoire pouvait placer un arbre/relief devant le
  // joueur et faire passer une collision légitime pour une panne du joystick (0,4 bloc).
  await page.locator('.graine input').fill('42');
  await tapOn(page, '#b-nouveau');
  if (!(await until(page, 'le monde est généré', () => window.__kevterra.state === 'jeu' && !window.__kevterra.loading && !document.getElementById('chargement'), 90000))) throw new Error("le monde n'a pas fini de se générer");
  check(await page.evaluate(() => !document.getElementById('tactile')?.classList.contains('cache')), 'commandes tactiles affichées (joystick et boutons)');
  await sleep(1500);
  await shot('2-monde');

  // Joystick : le doigt posé en haut du joystick (poussé vers l'avant) et gardé appuyé fait
  // avancer le Faiseur. L'émulateur logiciel est lent et irrégulier (quelques images par
  // seconde, parfois une longue image quand le paysage se construit) : on garde le doigt
  // posé jusqu'à ce que le Faiseur ait avancé d'un demi-bloc, au plus 30 s, au lieu de juger
  // le déplacement après une durée fixe.
  const p0 = await position(page);
  const joy = await centre(page, '#joy');
  await sh(`input motionevent DOWN ${joy.x} ${joy.haut}`);
  let avance = false;
  try {
    check(await until(page, 'axe avant du joystick reçu', () => window.__kevterra.controls.read().forward > 0.5, 8000), 'joystick : axe avant transmis au jeu');
    avance = await page
      .waitForFunction(([x, z]) => { const b = window.__kevterra.game.body; return Math.hypot(b.x - x, b.z - z) > 0.5; }, [p0.x, p0.z], { timeout: 30000 })
      .then(() => true, () => false);
  } finally {
    const bouton = await page.evaluate(() => document.querySelector('#joy *')?.getAttribute('style') || 'repos').catch(() => '?');
    await sh(`input motionevent UP ${joy.x} ${joy.haut}`);
    console.log(`      joystick sous le doigt : ${bouton}`);
  }
  const p1 = await position(page);
  check(await until(page, 'joystick relâché', () => !window.__kevterra.controls.moving, 8000), 'joystick : axe remis au repos au relâchement');
  const d = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  if (!check(avance && d > 0.5, `joystick tactile : le Faiseur avance de ${d.toFixed(1)} blocs, doigt gardé posé`)) await diag('joystick');

  // MINER maintenu au doigt : le geste de minage démarre (barre de minage ou coup dans le vide).
  const miner = await centre(page, '#t-miner');
  void sh(`input swipe ${miner.x} ${miner.y} ${miner.x} ${miner.y} 1500`);
  check(await until(page, 'MINER tenu au doigt', () => document.getElementById('t-miner').classList.contains('actif'), 1400), 'bouton MINER : tenu au doigt');
  await sleep(1500);

  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en jeu : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Sac au bouton 🎒 ; le retour le referme.
  await tapOn(page, '#t-sac');
  await until(page, 'sac au toucher', () => window.__kevterra.state === 'menu');
  await shot('3-sac');
  await retourVers(page, 'jeu', 'retour sur le sac : on reprend');

  // Bouton retour en jeu : pause ; une deuxième fois : la pause se referme.
  await retourVers(page, 'pause', "retour en jeu : pause (l'appli ne se ferme pas)");
  await shot('4-pause');
  await retourVers(page, 'jeu', 'retour en pause : la partie reprend');

  // Arrière-plan (bouton accueil) : monde enregistré, pause au retour.
  await page.evaluate(() => localStorage.removeItem('kevterra.monde'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => (localStorage.getItem('kevterra.monde') || '').length > 20);
  const e = await etat(page);
  if (!check(sauve && e === 'pause', `après un passage en arrière-plan : monde enregistré (${sauve}) et en pause (${e})`)) await diag('après accueil');
  if (e !== 'pause') await back();

  // Paysage (téléphone tenu à l'horizontale), en pause : menu entier.
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const inside = (el) => { const b = el?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const btns = [...document.querySelectorAll('#pause button')];
    const c = document.getElementById('vue').getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, scene: c.width >= innerWidth - 1 && c.height >= innerHeight - 1, menu: btns.length === 4 && btns.every(inside) };
  });
  check(land.landscape && !land.overflow && land.scene && land.menu, `paysage : scène plein écran et menu de pause entier (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // « Sauvegarder et quitter » au doigt, « Continuer » proposé au titre, puis sortie.
  await tapOn(page, 'text=Sauvegarder et quitter');
  await until(page, 'titre après « Sauvegarder et quitter »', () => window.__kevterra.state === 'titre', 10000);
  check(await page.evaluate(() => !!document.querySelector('#b-continuer')), 'monde gardé : « Continuer » proposé au titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
  logcat.kill();
} catch (err) {
  error = err;
  finJournal();
}
await finish(error);
