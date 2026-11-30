/** Outils communs aux scripts navigateur : serveur de prévisualisation et Chromium en WebGL logiciel. */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('@playwright/test'); }
export const { chromium, devices } = pw;

/**
 * Lance `vite preview` et renvoie l'adresse. Machine partagée : port tiré au hasard entre 5200 et 5999
 * (ou `PORT`), jamais de serveur existant réutilisé (`--strictPort`), et on vérifie que la page servie
 * est bien KEVTERRA avant de lancer les tests.
 */
export async function startServer() {
  // Port imposé : une seule tentative. Port tiré au hasard : on en essaie un autre s'il est déjà pris.
  for (let essai = 1; ; essai++) {
    const port = Number(process.env.PORT ?? 5200 + Math.floor(Math.random() * 800));
    try { return await serveOn(port); } catch (e) {
      if (process.env.PORT || essai >= 6) throw e;
      console.warn(`${e.message} : autre port`);
    }
  }
}

async function serveOn(port) {
  // Lancé directement avec node (pas via npx) : `server.kill()` arrête bien le serveur.
  const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  const server = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes(String(port)) && resolve());
    server.on('exit', (code) => reject(new Error(`vite preview arrêté (code ${code}) : port ${port} occupé ?`)));
  });
  const base = `http://localhost:${port}/`;
  const html = await fetch(base).then((r) => r.text()).catch(() => '');
  if (!html.includes('KEVTERRA')) { server.kill(); throw new Error(`le port ${port} ne sert pas KEVTERRA`); }
  return { server, base };
}

export function launchBrowser() {
  const launch = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
  if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
  return chromium.launch(launch);
}

/** Ferme sans rester bloqué (Chromium logiciel met parfois longtemps à s'arrêter). */
export const closeSoon = (p) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);

/** Erreurs console sans les avertissements connus et bénins du rendu logiciel. */
export const realErrors = (errors) => errors.filter((e) => !/GPU stall|willReadFrequently|fonts\.g/.test(e));
