/** Création du fil de travail du monde (fichier séparé, chargé par le navigateur). */
export function makeWorldWorker(): Worker {
  return new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module', name: 'monde' });
}
