/**
 * Mots de la victoire et de l'échec, sans DOM : surtitres qui varient, phrase qui nomme
 * ce que le joueur a accompli, prochaine récompense, et raison d'un évanouissement.
 */
import type { HurtCause } from './events';
import { PHARES } from './phares';
import { CHAPTERS, DEFIS } from './quests';

/** Surtitres de victoire (fin d'acte, chapitre bouclé) : ils changent d'une fois à l'autre. */
export const WIN_TITLES = [
  'Bien joué, Faiseur !',
  'L’archipel s’illumine',
  'Les brumes reculent',
  'Quelle lumière !',
  'Œuvre accomplie',
  'Mains d’or',
  'Cap franchi',
  'Les phares te saluent',
] as const;

/** Surtitre choisi par une graine (monde, chapitre, acte) : stable pour une même occasion. */
export function winTitle(seed: number, n: number): string {
  const i = Math.abs(Math.imul((seed >>> 0) ^ 0x9e3779b9, 31) + n * 7) % WIN_TITLES.length;
  return WIN_TITLES[i];
}

const nf = (n: number) => Math.floor(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
const pl = (n: number, one: string, many: string) => `${nf(n)} ${n >= 2 ? many : one}`;

/** Durée lisible : « 42 min », « 3 h 05 ». */
export function duree(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Une phrase qui nomme la performance de l'acte : temps, puis le trait le plus marquant. */
export function performanceLine(stats: Record<string, number>, playSeconds: number, finale: boolean): string {
  const phares = finale ? 'Six phares rallumés' : 'Cinq phares rallumés';
  const brumes = stats.brumes ?? 0, casses = stats.casses ?? 0, poses = stats.poses ?? 0;
  const km = (stats.distance ?? 0) / 1000;
  let trait: string;
  if (finale && (stats['recolte:ble'] ?? 0) >= 10) trait = `${pl(stats['recolte:ble'] ?? 0, 'gerbe moissonnée', 'gerbes moissonnées')} en chemin`;
  else if (brumes >= 10) trait = `${pl(brumes, 'brume dissipée', 'brumes dissipées')} sans faiblir`;
  else if (poses >= casses && poses >= 50) trait = `${pl(poses, 'bloc posé', 'blocs posés')} : un vrai bâtisseur`;
  else if (km >= 3) trait = `${km.toFixed(1).replace('.', ',')} km parcourus`;
  else trait = `${pl(casses, 'bloc cassé', 'blocs cassés')}`;
  return `${phares} en ${duree(playSeconds)}, ${trait}.`;
}

/** Ce qui attend le joueur après la fin d'un acte : affiché en dernier sur le bilan. */
export function nextReward(done: ReadonlySet<string>, finale: boolean): string {
  if (!finale) return `À suivre : ${CHAPTERS.find((c) => !c.quetes.every((q) => done.has(q.id)))?.titre.replace(/^[IVX]+\.\s*/, '') ?? 'l’acte II'}, et le ${PHARES[PHARES.length - 1].nom} qui accorde le planeur.`;
  const left = DEFIS.filter((q) => !done.has(q.id)).length;
  return left ? `À suivre : encore ${pl(left, 'défi', 'défis')} du bac à sable dans ton carnet.` : 'Tous les défis sont relevés : l’archipel est entièrement à toi.';
}

/** Échec court : il dit pourquoi, et ce qui se passe ensuite (réveil automatique). */
export function faintLine(cause: HurtCause): { titre: string; pourquoi: string } {
  const pourquoi = {
    chute: 'Chute de trop haut.',
    vide: 'Tombé dans le vide.',
    brume: 'Les brumes t’ont eu : elles fuient les lanternes.',
  }[cause];
  return { titre: 'Évanoui…', pourquoi: `${pourquoi} Tu te réveilles près du dernier phare allumé.` };
}
