/** Outils communs aux scripts navigateur : serveur de prévisualisation et Chromium en WebGL logiciel. */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('@playwright/test'); }
export const { chromium, devices } = pw;

/** Lance `vite preview` sur le port demandé (variable PORT prioritaire) et renvoie l'adresse. */
export async function startServer(defaultPort) {
  const port = Number(process.env.PORT ?? defaultPort);
  // Lancé directement avec node (pas via npx) : `server.kill()` arrête bien le serveur.
  const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  const server = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes(String(port)) && resolve());
    server.on('exit', (code) => reject(new Error(`vite preview arrêté (code ${code}) : port ${port} occupé ?`)));
  });
  return { server, base: `http://localhost:${port}/` };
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
