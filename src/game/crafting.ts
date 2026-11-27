/** Recettes d'artisanat. Les postes (établi, four) doivent être à portée. */
import { Inventory } from './inventory';

export type Station = 'main' | 'etabli' | 'four';

export interface Recipe {
  id: string;
  out: string;
  n: number;
  inputs: Record<string, number>;
  station: Station;
}

const R = (out: string, n: number, inputs: Record<string, number>, station: Station, id = out): Recipe =>
  ({ id, out, n, inputs, station });

export const RECIPES: readonly Recipe[] = [
  R('planches', 4, { tronc: 1 }, 'main'),
  R('planches', 4, { tronc_saule: 1 }, 'main', 'planches_saule'),
  R('baton', 4, { planches: 2 }, 'main'),
  R('etabli', 1, { planches: 4 }, 'main'),
  R('pioche_bois', 1, { planches: 3, baton: 2 }, 'etabli'),
  R('pioche_pierre', 1, { pierre: 3, baton: 2 }, 'etabli'),
  R('four', 1, { pierre: 8 }, 'etabli'),
  R('pierre_taillee', 4, { pierre: 4 }, 'etabli'),
  R('gres', 1, { sable: 4 }, 'etabli'),
  R('gres_taille', 4, { gres: 4 }, 'etabli'),
  R('lanterne', 2, { verre: 1, charbon: 1, baton: 1 }, 'etabli'),
  R('pioche_fer', 1, { lingot_fer: 3, baton: 2 }, 'etabli'),
  R('pioche_azurite', 1, { azurite: 3, lingot_fer: 2, baton: 2 }, 'etabli'),
  R('coffre', 1, { planches: 8 }, 'etabli'),
  R('verre', 2, { sable: 2, charbon: 1 }, 'four'),
  R('lingot_cuivre', 2, { cuivre_brut: 2, charbon: 1 }, 'four'),
  R('lingot_fer', 2, { fer_brut: 2, charbon: 1 }, 'four'),
  R('brique', 4, { gravier: 2, sable: 2, charbon: 1 }, 'four'),
  R('flamme_verte', 1, { lingot_cuivre: 4, lanterne: 2, fleur: 3 }, 'etabli'),
  R('flamme_ocre', 1, { gres_taille: 8, lingot_fer: 4, cactus: 2 }, 'etabli'),
  R('flamme_givre', 1, { glace: 8, lingot_fer: 2, fleur_bleue: 3, lanterne: 2 }, 'etabli'),
  R('flamme_emeraude', 1, { champignon: 6, azurite: 2, essence_brume: 4 }, 'etabli'),
  R('houe', 1, { lingot_fer: 2, baton: 2 }, 'etabli'),
  R('pain', 1, { ble: 3 }, 'four'),
  R('flamme_celeste', 1, { eclat_aurore: 1, abyssite: 4, astrelite: 6, pain: 4, laine: 4 }, 'etabli'),
  R('flamme_aurore', 1, { eclat_vert: 1, eclat_ocre: 1, eclat_givre: 1, eclat_emeraude: 1, azurite: 6, essence_brume: 6 }, 'etabli'),
];

export const recipeById = (id: string): Recipe | undefined => RECIPES.find((r) => r.id === id);

export function canCraft(inv: Inventory, r: Recipe, stations: ReadonlySet<Station>): boolean {
  if (r.station !== 'main' && !stations.has(r.station)) return false;
  return Object.entries(r.inputs).every(([k, n]) => inv.has(k, n));
}

/** Fabrique une fois ; renvoie vrai si réussi. */
export function craft(inv: Inventory, r: Recipe, stations: ReadonlySet<Station>): boolean {
  if (!canCraft(inv, r, stations)) return false;
  for (const [k, n] of Object.entries(r.inputs)) inv.remove(k, n);
  const left = inv.add(r.out, r.n);
  if (left > 0) {
    // Annule si l'inventaire est plein.
    inv.remove(r.out, r.n - left);
    for (const [k, n] of Object.entries(r.inputs)) inv.add(k, n);
    return false;
  }
  return true;
}
