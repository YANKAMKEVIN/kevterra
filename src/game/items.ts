/** Registre des objets (clés textuelles stables, utilisées dans la sauvegarde). */
import { BLOCKS, BlockDef } from '../world/blocks';

export type ItemKind = 'bloc' | 'outil' | 'matiere' | 'nourriture' | 'offrande';

export interface ItemDef {
  key: string;
  nom: string;
  kind: ItemKind;
  /** Bloc posé (si posable). */
  block?: number;
  /** Niveau d'outil (pioches). */
  tier?: number;
  stack: number;
  /** Couleur principale pour l'icône générée. */
  color: string;
  desc?: string;
  /** Points de vie rendus (nourriture). */
  soin?: number;
}

const items = new Map<string, ItemDef>();
const add = (d: ItemDef) => items.set(d.key, d);

const PLACEABLE = new Set([
  'terre', 'pierre', 'sable', 'tronc', 'planches', 'gravier', 'neige', 'glace', 'gres', 'brique', 'verre',
  'lanterne', 'etabli', 'four', 'tronc_saule', 'champignon', 'pierre_taillee', 'fleur', 'cactus',
  'gres_taille', 'fleur_bleue', 'basalte', 'coffre', 'pierre_abyssale', 'lumimousse', 'nuagine', 'laine',
]);
const BLOCK_COLORS: Record<string, string> = {
  terre: '#8a5a3b', pierre: '#8d8f98', sable: '#e8cf8f', tronc: '#7a5430', planches: '#c8955a', gravier: '#8b8580',
  neige: '#f2f6ff', glace: '#9fd6f2', gres: '#d9a86a', brique: '#b4553f', verre: '#cfefff', lanterne: '#ffcf5a',
  etabli: '#a8743f', four: '#6e6a70', tronc_saule: '#5d6b45', champignon: '#5ef0d0', pierre_taillee: '#a3a6b0',
  fleur: '#e8453c', cactus: '#4f9a43', gres_taille: '#e0b47a', fleur_bleue: '#7fb0ff', basalte: '#4a4653', coffre: '#a8743f',
  pierre_abyssale: '#2d2840', lumimousse: '#3aa58a', nuagine: '#eef3ff', laine: '#f6f0fb',
};
for (const b of BLOCKS as BlockDef[]) {
  if (!PLACEABLE.has(b.key)) continue;
  add({ key: b.key, nom: b.nom, kind: 'bloc', block: b.id, stack: 64, color: BLOCK_COLORS[b.key] ?? '#999' });
}

const mat = (key: string, nom: string, color: string, desc?: string) => add({ key, nom, kind: 'matiere', stack: 64, color, desc });
mat('baton', 'Bâton', '#b07b45');
mat('charbon', 'Charbon', '#2c2a30', 'Combustible pour le four.');
mat('cuivre_brut', 'Cuivre brut', '#d9774a', 'À fondre au four.');
mat('fer_brut', 'Fer brut', '#c9b8a8', 'À fondre au four.');
mat('lingot_cuivre', 'Lingot de cuivre', '#f08a4b');
mat('lingot_fer', 'Lingot de fer', '#dfe3ea');
mat('azurite', 'Azurite', '#3f7dff', 'Cristal des profondeurs (sous l’altitude 18).');
mat('essence_brume', 'Essence de brume', '#c7a8ff', 'Laissée par les brumes vaincues la nuit.');
add({ key: 'baie', nom: 'Baies sauvages', kind: 'nourriture', stack: 64, color: '#d6336c', desc: 'Rend 2 cœurs.', soin: 4 });
add({ key: 'pain', nom: 'Pain de blé', kind: 'nourriture', stack: 64, color: '#d9a04a', desc: 'Rend 5 cœurs.', soin: 10 });
mat('graine', 'Graines de blé', '#b5d65a', 'À semer sur de la terre labourée (utiliser).');
mat('ble', 'Gerbe de blé', '#f0cf5a', 'Nourrit les lainards ; 3 gerbes font un pain au four.');
mat('abyssite', "Cristal d'abysse", '#c26bff', 'Ne se forme que dans les abysses (sous l’altitude 12).');
mat('astrelite', 'Astrélite', '#ffd04a', 'Métal d’étoile des îles du ciel.');

const tool = (key: string, nom: string, tier: number, color: string) =>
  add({ key, nom, kind: 'outil', tier, stack: 1, color, desc: `Pioche de niveau ${tier}.` });
tool('pioche_bois', 'Pioche en bois', 1, '#c8955a');
tool('pioche_pierre', 'Pioche en pierre', 2, '#8d8f98');
tool('pioche_fer', 'Pioche en fer', 3, '#dfe3ea');
tool('pioche_azurite', "Pioche d'azurite", 4, '#3f7dff');
add({ key: 'houe', nom: 'Houe en fer', kind: 'outil', stack: 1, color: '#9aa36a', desc: 'Laboure l’herbe et la terre (utiliser).' });

const off = (key: string, nom: string, color: string, desc: string) => add({ key, nom, kind: 'offrande', stack: 8, color, desc });
off('flamme_verte', 'Flamme verte', '#7be08a', "Offrande pour l'autel des Prairies.");
off('flamme_ocre', 'Flamme ocre', '#f0a24b', "Offrande pour l'autel du Désert.");
off('flamme_givre', 'Flamme de givre', '#a8e6ff', "Offrande pour l'autel de la Toundra.");
off('flamme_emeraude', "Flamme d'émeraude", '#2ee8b0', "Offrande pour l'autel du Marais.");
off('flamme_aurore', "Flamme d'aurore", '#ff8ad8', "Offrande pour l'autel du Sommet.");
off('flamme_celeste', 'Flamme céleste', '#ffe68a', "Offrande pour l'autel des îles du ciel.");
mat('eclat_vert', 'Éclat vert', '#7be08a', 'Fragment du phare des Prairies.');
mat('eclat_ocre', 'Éclat ocre', '#f0a24b', 'Fragment du phare du Désert.');
mat('eclat_givre', 'Éclat de givre', '#a8e6ff', 'Fragment du phare de la Toundra.');
mat('eclat_emeraude', "Éclat d'émeraude", '#2ee8b0', 'Fragment du phare du Marais.');
mat('eclat_aurore', "Éclat d'aurore", '#ff8ad8', 'Fragment du phare du Sommet.');

export const ITEMS: ReadonlyMap<string, ItemDef> = items;
export function item(key: string): ItemDef {
  const d = items.get(key);
  if (!d) throw new Error(`Objet inconnu : ${key}`);
  return d;
}
export const isItem = (key: string): boolean => items.has(key);
export const MINING_SPEED = [1, 2, 3.4, 5.5, 8.5];
