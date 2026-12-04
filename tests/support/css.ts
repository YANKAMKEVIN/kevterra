/** Feuilles de style de l'interface, lues depuis les sources (l'identité est répartie en plusieurs fichiers). */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(__dirname, '..', '..', 'src', 'ui', 'styles');

/** Noms des feuilles, triés. */
export const FEUILLES: string[] = readdirSync(DIR).filter((f) => f.endsWith('.css')).sort();

/** Toutes les feuilles mises bout à bout. */
export const CSS: string = FEUILLES.map((f) => readFileSync(join(DIR, f), 'utf8')).join('\n');

/** Le CSS sans ses commentaires (pour chercher une règle sans tomber sur une explication). */
export const CSS_NU: string = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

/** Corps de la première règle dont le sélecteur est exactement `selecteur`. */
export function regle(selecteur: string): string {
  const s = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = CSS_NU.match(new RegExp(`(?:^|[},])\\s*${s}\\s*(?:,[^{]*)?\\{([^}]*)\\}`, 'm'));
  if (!m) throw new Error(`règle introuvable : ${selecteur}`);
  return m[1]!;
}
