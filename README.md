# KEVTERRA — Les Cinq Phares

Bac à sable voxel d'exploration, de récolte, d'artisanat et de construction, jouable dans le navigateur (ordinateur et mobile).

L'archipel s'est éteint : les cinq phares qui repoussaient les brumes ne brillent plus. Abats tes premiers arbres, creuse jusqu'aux veines d'azurite, façonne les cinq flammes et rallume chaque phare, de la Prairie jusqu'au Sommet. Ensuite, le monde est à toi.

## Contenu

- **Monde infini généré** à partir d'une graine : 6 biomes (prairie, forêt, désert ocre, toundra, marais luminescent, montagnes), océans, grottes, 4 minerais étagés en profondeur, arbres variés (chênes, sapins, saules), fleurs et plantes.
- **41 blocs, 40 objets, 23 recettes**, établi et four, 4 niveaux de pioche.
- **Histoire en 7 chapitres, 39 objectifs** (Carnet du Faiseur) + **10 défis** de bac à sable.
- **Cycle jour/nuit** de 10 minutes ; la nuit, les **brumes** attaquent et fuient la lumière des lanternes.
- **5 phares** qui accordent chacun une faveur (vitesse, minage, pas de dégâts de chute, nuits claires) et un **voyage instantané** entre phares allumés.
- **Carte** des terres explorées, boussole vers le prochain phare.
- Éclairage par propagation (ciel + lanternes), occlusion ambiante, eau animée, nuages, étoiles, faisceaux des phares.
- Textures pixel art et icônes **entièrement procédurales** (aucun fichier image), sons et musique **synthétisés**.

## Commandes

| Action | Clavier / souris | Tactile |
|---|---|---|
| Se déplacer | ZQSD ou WASD, flèches | Joystick |
| Regarder | Souris (clic pour capturer) | Glisser à droite |
| Sauter / nager | Espace | SAUTER |
| Courir | Maj | Joystick poussé à fond |
| Miner / frapper | Clic gauche maintenu | MINER (maintenu) |
| Poser / utiliser / manger | Clic droit ou F | POSER |
| Barre rapide | 1-9, molette | Toucher la case |
| Sac, artisanat | E | 🎒 |
| Carnet / carte | J / M | ☰ puis onglets |
| Pause | Échap | ☰ |

## Développement

```bash
npm ci
npm run dev          # serveur de développement
npm run ci           # types + lint + tests + build (identique à la CI)
npm run build && npm run e2e   # parcours complet dans Chromium + captures dans captures-e2e/
npm run build:single # version un seul fichier HTML (dist-single/index.html)
```

### Architecture

```
src/
  core/     aléatoire déterministe, bruit simplex
  world/    registre des blocs, terrain et biomes, génération des tronçons, sites des phares, monde
  game/     simulation pure (physique, minage, artisanat, objectifs, brumes, phares) — sans DOM
  save/     sauvegarde versionnée : enveloppe + somme de contrôle, copie de secours, migrations, validation
  render/   Three.js : maillage avec lumière/AO (fonction pure), atlas procédural, ciel, effets, qualité adaptative
  ui/       HUD, sac/artisanat/carnet/carte/options, écrans
  input/    clavier, souris, tactile
  audio/    synthèse des sons et de la musique
  bot/      joueur automatique qui termine l'histoire en n'utilisant que l'API du jeu
```

La simulation (`src/game`) ne dépend ni du DOM ni de Three.js : les tests, le bot et le navigateur exécutent exactement le même code.

### Qualité

- TypeScript strict, ESLint (fichiers limités à 600 lignes).
- 56 tests Vitest : génération, physique, minage, artisanat, objectifs, brumes, sauvegarde (corruption, secours, migrations, version future), maillage et lumière, et **3 parcours complets** du bot sur 3 graines.
- Parcours navigateur (`scripts/e2e.mjs`) : le bot termine l'histoire dans Chromium, puis on vérifie la reprise de sauvegarde et l'interface mobile tactile.
- CI GitHub Actions bloquante (types, lint, tests, build, parcours navigateur) puis déploiement GitHub Pages.

### Performances mobiles

Distance de vue réduite sur mobile, maillage limité par un budget en millisecondes par image, déchargement des tronçons lointains, résolution et distance abaissées automatiquement si l'image ralentit, aucun antialiasing sur mobile.

### Sauvegarde

Stockée dans `localStorage` (`kevterra.monde` + `kevterra.monde.secours`), automatique toutes les 30 s, à la mise en arrière-plan et à chaque phare. Seules les modifications du joueur sont enregistrées (le monde se régénère depuis la graine).
