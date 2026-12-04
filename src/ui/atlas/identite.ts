/**
 * Identité « atlas topographique » : polices embarquées (hors ligne), feuilles de style,
 * et courbes de niveau générées une fois puis posées en variables CSS.
 */
import '@fontsource/space-mono/latin-400.css';
import '@fontsource/space-mono/latin-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '../styles/base.css';
import '../styles/titre.css';
import '../styles/menus.css';
import '../styles/bilan.css';
import '../styles/hud.css';
import '../styles/tactile.css';
import '../styles/chargement.css';
import { fondCourbes, tracerCourbes } from './courbes';

/** Vert forêt de la palette (trait des courbes). */
const FORET = '#2F5D50';

/** Pose `--courbes` (papier du titre et du chargement) et `--courbes-pales` (sous les textes). */
export function poserIdentite(doc: Document = document): void {
  const c = tracerCourbes();
  const s = doc.documentElement.style;
  s.setProperty('--courbes', fondCourbes(c, FORET));
  s.setProperty('--courbes-pales', fondCourbes(c, FORET, 0.45));
  s.setProperty('--tuile', `${c.taille}px`);
}
