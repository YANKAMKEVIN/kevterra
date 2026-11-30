/**
 * Bouton retour d'Android, sans dépendance au navigateur (testé tel quel). Il fait comme la touche
 * Échap : en jeu il ouvre la pause, dans un menu (sac, carnet, carte, coffre, options, pause) il
 * le referme ; sur le bilan de fin il revient au monde ; il ne quitte l'appli que depuis le titre.
 */
export type EtatJeu = 'titre' | 'jeu' | 'menu' | 'pause' | 'fin';
export type ActionRetour = 'quitter' | 'echap' | 'fin';

export function actionRetour(etat: EtatJeu): ActionRetour {
  if (etat === 'titre') return 'quitter';
  if (etat === 'fin') return 'fin';
  return 'echap';
}
