/**
 * Version « un seul fichier » : le code du worker est embarqué dans la page et lancé depuis un
 * blob, pour que le maillage et la génération restent hors du fil principal même quand la page
 * est ouverte en local, sans fichier à côté. Si le navigateur refuse, le service repasse sur le
 * fil principal (voir `meshService`).
 */
import InlineWorker from './mesh.worker.ts?worker&inline';

export function makeWorldWorker(): Worker {
  return new InlineWorker({ name: 'monde' });
}
