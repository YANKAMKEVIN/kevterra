/** Les cinq phares : offrande requise, éclat obtenu, faveur accordée. */
export interface PhareDef {
  nom: string;
  biome: string;
  offrande: string;
  eclat: string | null;
  couleur: string;
  faveur: string;
}

export const PHARES: readonly PhareDef[] = [
  { nom: 'Phare des Prairies', biome: 'Prairie', offrande: 'flamme_verte', eclat: 'eclat_vert', couleur: '#7be08a', faveur: 'Foulée légère : +15 % de vitesse.' },
  { nom: 'Phare du Désert ocre', biome: 'Désert ocre', offrande: 'flamme_ocre', eclat: 'eclat_ocre', couleur: '#f0a24b', faveur: "Main d'artisan : minage 35 % plus rapide." },
  { nom: 'Phare de la Toundra', biome: 'Toundra', offrande: 'flamme_givre', eclat: 'eclat_givre', couleur: '#a8e6ff', faveur: 'Plume : plus aucun dégât de chute.' },
  { nom: 'Phare du Marais', biome: 'Marais luminescent', offrande: 'flamme_emeraude', eclat: 'eclat_emeraude', couleur: '#2ee8b0', faveur: 'Œil de lune : nuits plus claires, brumes moins nombreuses.' },
  { nom: 'Phare du Sommet', biome: 'Montagnes', offrande: 'flamme_aurore', eclat: null, couleur: '#ff8ad8', faveur: "La Grande Aurore se lève sur l'archipel." },
];

export const enum Perk { Vitesse = 0, Minage = 1, Chute = 2, Nuit = 3, Aurore = 4 }
