/**
 * Registre des blocs. Les identifiants numériques sont stables (sauvegarde) :
 * ne jamais réordonner, seulement ajouter à la fin.
 */

export const enum B {
  Air = 0, Herbe = 1, Terre = 2, Pierre = 3, Sable = 4, Eau = 5, Tronc = 6, Feuilles = 7,
  Planches = 8, Gravier = 9, Charbon = 10, Cuivre = 11, Fer = 12, Azurite = 13, Neige = 14,
  Glace = 15, Gres = 16, Socle = 17, Brique = 18, Verre = 19, Lanterne = 20, Etabli = 21,
  Four = 22, TroncSaule = 23, Champignon = 24, Mousse = 25, PierreTaillee = 26, Autel = 27,
  PhareAllume = 28, Fleur = 29, HerbeHaute = 30, Buisson = 31, FeuillesSaule = 32, Cactus = 33,
  GresTaille = 34, NeigeHerbe = 35, FleurBleue = 36, Basalte = 37, Coffre = 38, DalleAutel = 39, PilierAutel = 40,
  // Acte II
  TerreLabouree = 41, Ble0 = 42, Ble1 = 43, Ble2 = 44, Ble3 = 45, Abyssale = 46, Abyssite = 47, Lumimousse = 48,
  Nuagine = 49, HerbeCeleste = 50, Astrelite = 51, Laine = 52,
}

export type Shape = 'cube' | 'cross' | 'liquid' | 'none';

export interface BlockDef {
  id: number;
  key: string;
  nom: string;
  shape: Shape;
  /** Tuiles de texture : [haut, côtés, bas]. */
  tex: [string, string, string];
  solid: boolean;
  /** Laisse passer la lumière et ne masque pas les faces voisines. */
  transparent: boolean;
  /** Secondes pour casser à mains nues. Infinity = incassable. */
  hardness: number;
  /** Niveau d'outil minimal pour obtenir un butin (0 = main). */
  tier: number;
  /** Objet obtenu (ou null). */
  drop: string | null;
  /** Lumière émise (0-15). */
  light: number;
}

const defs: BlockDef[] = [];
function def(
  id: number, key: string, nom: string, tex: string | [string, string, string],
  o: Partial<Omit<BlockDef, 'id' | 'key' | 'nom' | 'tex'>> = {},
): void {
  const t: [string, string, string] = typeof tex === 'string' ? [tex, tex, tex] : tex;
  defs[id] = {
    id, key, nom, tex: t,
    shape: o.shape ?? 'cube',
    solid: o.solid ?? true,
    transparent: o.transparent ?? false,
    hardness: o.hardness ?? 1,
    tier: o.tier ?? 0,
    drop: o.drop === undefined ? key : o.drop,
    light: o.light ?? 0,
  };
}

const plant = { shape: 'cross' as Shape, solid: false, transparent: true, hardness: 0.05 };

def(B.Air, 'air', 'Air', 'none', { shape: 'none', solid: false, transparent: true, hardness: 0, drop: null });
def(B.Herbe, 'herbe', 'Herbe', ['herbe_haut', 'herbe_cote', 'terre'], { hardness: 0.8, drop: 'terre' });
def(B.Terre, 'terre', 'Terre', 'terre', { hardness: 0.7 });
def(B.Pierre, 'pierre', 'Pierre', 'pierre', { hardness: 4, tier: 1 });
def(B.Sable, 'sable', 'Sable', 'sable', { hardness: 0.6 });
def(B.Eau, 'eau', 'Eau', 'eau', { shape: 'liquid', solid: false, transparent: true, hardness: Infinity, drop: null });
def(B.Tronc, 'tronc', 'Tronc', ['tronc_haut', 'tronc_cote', 'tronc_haut'], { hardness: 1.8 });
def(B.Feuilles, 'feuilles', 'Feuillage', 'feuilles', { transparent: true, hardness: 0.25, drop: null });
def(B.Planches, 'planches', 'Planches', 'planches', { hardness: 1.4 });
def(B.Gravier, 'gravier', 'Gravier', 'gravier', { hardness: 0.8 });
def(B.Charbon, 'charbon_minerai', 'Minerai de charbon', 'charbon', { hardness: 5, tier: 1, drop: 'charbon' });
def(B.Cuivre, 'cuivre_minerai', 'Minerai de cuivre', 'cuivre', { hardness: 6, tier: 2, drop: 'cuivre_brut' });
def(B.Fer, 'fer_minerai', 'Minerai de fer', 'fer', { hardness: 7, tier: 2, drop: 'fer_brut' });
def(B.Azurite, 'azurite_minerai', "Veine d'azurite", 'azurite', { hardness: 9, tier: 3, drop: 'azurite', light: 4 });
def(B.Neige, 'neige', 'Neige', 'neige', { hardness: 0.5 });
def(B.Glace, 'glace', 'Glace', 'glace', { hardness: 1.2, tier: 1, transparent: true });
def(B.Gres, 'gres', 'Grès', 'gres', { hardness: 2.5, tier: 1 });
def(B.Socle, 'socle', 'Socle', 'socle', { hardness: Infinity, drop: null });
def(B.Brique, 'brique', 'Briques', 'brique', { hardness: 4, tier: 1 });
def(B.Verre, 'verre', 'Verre', 'verre', { hardness: 0.5, transparent: true });
def(B.Lanterne, 'lanterne', 'Lanterne', 'lanterne', { hardness: 0.5, light: 14, transparent: true });
def(B.Etabli, 'etabli', 'Établi', ['etabli_haut', 'etabli_cote', 'planches'], { hardness: 1.5 });
def(B.Four, 'four', 'Four', ['four_haut', 'four_cote', 'four_haut'], { hardness: 3, light: 8 });
def(B.TroncSaule, 'tronc_saule', 'Tronc de saule', ['saule_haut', 'saule_cote', 'saule_haut'], { hardness: 1.8 });
def(B.Champignon, 'champignon', 'Lumicèpe', 'champignon', { ...plant, light: 11 });
def(B.Mousse, 'mousse', 'Mousse', ['mousse', 'mousse_cote', 'terre'], { hardness: 0.8, drop: 'terre' });
def(B.PierreTaillee, 'pierre_taillee', 'Pierre taillée', 'pierre_taillee', { hardness: 4, tier: 1 });
def(B.Autel, 'autel', 'Autel du phare', ['autel_haut', 'autel_cote', 'pierre_taillee'], { hardness: Infinity, drop: null, light: 3 });
def(B.PhareAllume, 'phare', 'Flamme du phare', 'phare', { hardness: Infinity, drop: null, light: 15, transparent: true });
def(B.Fleur, 'fleur', 'Coquelicot', 'fleur', { ...plant });
def(B.HerbeHaute, 'herbe_haute', 'Herbe haute', 'herbe_haute', { ...plant, drop: null });
def(B.Buisson, 'buisson', 'Buisson à baies', 'buisson', { ...plant, hardness: 0.2, drop: 'baie' });
def(B.FeuillesSaule, 'feuilles_saule', 'Feuillage de saule', 'feuilles_saule', { transparent: true, hardness: 0.25, drop: null });
def(B.Cactus, 'cactus', 'Cactus', ['cactus_haut', 'cactus_cote', 'cactus_haut'], { hardness: 0.6 });
def(B.GresTaille, 'gres_taille', 'Grès taillé', 'gres_taille', { hardness: 3, tier: 1 });
def(B.NeigeHerbe, 'neige_herbe', 'Herbe enneigée', ['neige', 'neige_cote', 'terre'], { hardness: 0.8, drop: 'terre' });
def(B.FleurBleue, 'fleur_bleue', 'Bleuet de givre', 'fleur_bleue', { ...plant });
def(B.Basalte, 'basalte', 'Basalte', ['basalte_haut', 'basalte', 'basalte_haut'], { hardness: 5, tier: 1 });
def(B.Coffre, 'coffre', 'Coffre', ['coffre_haut', 'coffre_cote', 'coffre_haut'], { hardness: 1.5 });
def(B.DalleAutel, 'dalle_autel', "Dalle d'autel", 'pierre_taillee', { hardness: Infinity, drop: null });
def(B.PilierAutel, 'pilier_autel', "Pilier d'autel", 'brique', { hardness: Infinity, drop: null });
// ——— Acte II : jardin, abysses, îles du ciel ———
def(B.TerreLabouree, 'terre_labouree', 'Terre labourée', ['labour', 'terre', 'terre'], { hardness: 0.7, drop: 'terre' });
def(B.Ble0, 'ble_0', 'Pousse de blé', 'ble_0', { ...plant, drop: 'graine' });
def(B.Ble1, 'ble_1', 'Blé en herbe', 'ble_1', { ...plant, drop: 'graine' });
def(B.Ble2, 'ble_2', 'Blé vert', 'ble_2', { ...plant, drop: 'graine' });
def(B.Ble3, 'ble_3', 'Blé mûr', 'ble_3', { ...plant, drop: 'ble' });
def(B.Abyssale, 'pierre_abyssale', 'Pierre abyssale', 'abyssale', { hardness: 6, tier: 1 });
def(B.Abyssite, 'abyssite_minerai', "Cristal d'abysse", 'abyssite', { hardness: 10, tier: 4, drop: 'abyssite', light: 9 });
def(B.Lumimousse, 'lumimousse', 'Lumimousse', ['lumimousse', 'lumimousse_cote', 'abyssale'], { hardness: 0.8, light: 10 });
def(B.Nuagine, 'nuagine', 'Nuagine', 'nuagine', { hardness: 0.6 });
def(B.HerbeCeleste, 'herbe_celeste', 'Herbe céleste', ['celeste_haut', 'celeste_cote', 'nuagine'], { hardness: 0.8, drop: 'nuagine' });
def(B.Astrelite, 'astrelite_minerai', "Veine d'astrélite", 'astrelite', { hardness: 8, tier: 3, drop: 'astrelite', light: 10 });
def(B.Laine, 'laine', 'Laine', 'laine', { hardness: 0.5 });

export const BLOCKS: readonly BlockDef[] = defs;
export const BLOCK_COUNT = defs.length;

const byKey = new Map(defs.map((d) => [d.key, d]));
export function blockByKey(key: string): BlockDef | undefined {
  return byKey.get(key);
}

/** Tables rapides pour les boucles chaudes (mesher, physique). */
export const SOLID = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
export const EMIT = new Uint8Array(256);
for (const d of defs) {
  SOLID[d.id] = d.solid ? 1 : 0;
  OPAQUE[d.id] = d.shape === 'cube' && !d.transparent ? 1 : 0;
  EMIT[d.id] = d.light;
}

/** Liste ordonnée des tuiles de l'atlas (index = position). */
export const TILES: string[] = (() => {
  const s = new Set<string>();
  for (const d of defs) for (const t of d.tex) if (t !== 'none') s.add(t);
  return [...s];
})();
export const TILE_INDEX = new Map(TILES.map((t, i) => [t, i]));
