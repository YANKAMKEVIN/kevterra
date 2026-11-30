/**
 * Pont avec l'appli Android (Capacitor). Dans le navigateur, rien ne change. Dans l'appli, le
 * bouton retour suit actionRetour() au lieu de fermer l'appli en pleine exploration, et le son se
 * coupe (partie enregistrée) quand l'appli passe derrière.
 */
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { actionRetour, type ActionRetour, type EtatJeu } from './retour';
import { VERSION } from './version';

/** Ce que le pont attend du jeu. */
export interface JeuNatif {
  etatRetour(): EtatJeu;
  retour(a: Exclude<ActionRetour, 'quitter'>): void;
  veille(active: boolean): void;
}

/** Vrai dans l'appli Android. */
export const isNative = (): boolean => Capacitor.isNativePlatform();

/** Branche le bouton retour et la mise en arrière-plan (sans effet dans le navigateur). */
export function initNatif(app: JeuNatif): void {
  if (!isNative()) return;
  document.documentElement.classList.add('natif');
  // Événements envoyés par MainActivity (voir pourquoi là-bas) : retour, arrière-plan, retour au premier plan.
  document.addEventListener('kevretour', () => {
    const a = actionRetour(app.etatRetour());
    console.info(`KEVTERRA retour : ${a}`);
    if (a === 'quitter') void CapApp.exitApp();
    else app.retour(a);
  });
  document.addEventListener('kevpause', () => app.veille(true));
  document.addEventListener('kevreprise', () => app.veille(false));
  console.info(`KEVTERRA natif prêt v${VERSION}`);
}
