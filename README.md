# KEVTERRA — Les Cinq Phares

Bac à sable voxel d'exploration, de récolte, d'artisanat et de construction, jouable dans le navigateur (ordinateur et mobile).

L'archipel s'est éteint : les cinq phares qui repoussaient les brumes ne brillent plus. Abats tes premiers arbres, creuse jusqu'aux veines d'azurite, façonne les cinq flammes et rallume chaque phare, de la Prairie jusqu'au Sommet.

**Acte II — La Lumière d'en haut.** La Grande Aurore révèle des îles flottantes au-dessus des plaines. Cultive ton blé, élève des lainards, descends dans les abysses chercher les cristaux violets, puis monte jusqu'aux îles du ciel pour rallumer le sixième phare.

## Contenu

- **Monde infini généré** à partir d'une graine : 6 biomes (prairie, forêt, désert ocre, toundra, marais luminescent, montagnes), océans, grottes, 4 minerais étagés en profondeur, arbres variés (chênes, sapins, saules), fleurs et plantes.
- **53 blocs, 57 objets, 26 recettes**, établi et four, 4 niveaux de pioche, houe.
- **Histoire en deux actes : 11 chapitres, 55 objectifs** (Carnet du Faiseur) + **14 défis** de bac à sable.
- **Jardin** : labour, semis, blé qui pousse en 4 stades (même loin des yeux), pain au four.
- **Lainards** : herbivores paisibles qui suivent le blé, donnent de la laine et des petits.
- **Abysses** : cavernes violettes sous l'altitude 12, lumimousse et cristaux d'abysse.
- **Îles du ciel** : îles flottantes de nuagine, veines d'astrélite, et le Phare céleste qui accorde le **planeur**.
- **Cycle jour/nuit** de 10 minutes ; la nuit, les **brumes** attaquent et fuient la lumière des lanternes.
- **6 phares** qui accordent chacun une faveur (vitesse, minage, pas de dégâts de chute, nuits claires) et un **voyage instantané** entre phares allumés.
- **Carte** des terres explorées, boussole vers le prochain phare.
- Éclairage par propagation (ciel + lanternes), occlusion ambiante, eau animée, nuages, étoiles, faisceaux des phares.
- Textures pixel art et icônes **entièrement procédurales** (aucun fichier image), sons et musique **synthétisés**.

## Identité : un atlas topographique

L'interface est un objet du monde du jeu : la carte d'état-major de l'archipel (version 1.5.0).

- **Matière** : papier de carte (`#F1EDE1`) parcouru de courbes de niveau vert forêt (`#2F5D50`), encre (`#1E1E1E`), surcharges orange (`#D9622B`). Les courbes sont générées au démarrage (`src/ui/atlas/courbes.ts` : relief périodique, isolignes chaînées et lissées, tuile sans couture), aucune image.
- **Lettrage** : Space Mono pour les titres, les cotes et les chiffres ; IBM Plex Sans pour le texte courant. Polices embarquées (`@fontsource`, sous-ensemble latin, graisses 400, 600 et 700).
- **Bouton** : une entrée de légende, angles vifs, filet d'encre, figuré hachuré à gauche du libellé. Une seule action par écran, en cartouche orange à double filet marqué d'un point géodésique.
- **Vocabulaire** : on ne « joue » pas, on **part en relevé** ; la pause est une **halte** ; le chargement est le **levé du terrain**.
- **Mouvement au repos** : les courbes de niveau dérivent très lentement et le cap de la rose des vents hésite (transform seulement, coupés par `prefers-reduced-motion`).
- **Écran titre** : cartouche calé à gauche, légende des phares (le symbole se teinte et rayonne quand le phare est allumé), lucarne sur le monde en relief, actions dans la marge du bas.
- **En jeu** : le HUD est la marge de la carte, sur papier opaque : cotes de cap et d'heure, case de légende des objectifs, barre rapide carroyée, fiches de notification, rapporteur pour marcher et bornes octogonales pour agir.
- Feuilles de style par écran dans `src/ui/styles/`, jetons en variables CSS dans `base.css`, symboles dans `src/ui/atlas/symboles.ts`.

## Prise en main

- **Accueil à un seul gros bouton** sous le pouce (« Partir en relevé », ou « Reprendre le relevé » quand un monde existe), centré à 75 % de la hauteur ; graine, nouveau monde et options en boutons discrets.
- **Un seul toucher avant de jouer.** Au premier monde, une main fantôme pousse le joystick (le reste de l'écran est assombri, le doigt passe à travers la main) ; dès les premiers pas, elle s'efface et ne revient plus (drapeau gardé sur l'appareil et dans la sauvegarde v3). Au clavier, une note donne les touches.
- **Bilan de fin d'acte** qui arrive en file (un élément toutes les 300 ms) : surtitre qui change d'une partie à l'autre, phrase qui nomme l'exploit, chiffres, puis la suite de l'aventure en dernier. Un évanouissement dit pourquoi (chute, vide, brumes) et le Faiseur se réveille de lui-même.

## Commandes

| Action | Clavier / souris | Manette | Tactile |
|---|---|---|---|
| Se déplacer | ZQSD ou WASD, flèches | Stick gauche | Joystick |
| Regarder | Souris (clic pour capturer) | Stick droit | Glisser à droite |
| Sauter / nager | Espace | A | SAUTER |
| Courir | Maj | Stick gauche à fond ou L3 | Joystick poussé à fond |
| Miner / frapper | Clic gauche maintenu | RT | MINER (maintenu) |
| Poser / utiliser / manger | Clic droit ou F | LT ou X | POSER |
| Barre rapide | 1-9, molette | LB / RB, croix gauche / droite | Toucher la case |
| Sac, artisanat | E | Y | 🎒 |
| Carnet / carte | J / M | Retour / croix haut | ☰ puis onglets |
| Pause | Échap | Start | ☰ |
| Dans les menus | Tab ou flèches, Entrée, Échap | Croix ou stick, A valider, B fermer, LB / RB onglets | Toucher |

Une touche maintenue n'ouvre et ne referme pas un menu en boucle ; le bouton de manette qui ferme un menu n'agit pas en jeu tant qu'il n'est pas relâché ; si le navigateur libère la souris (Échap, autre fenêtre), la partie se met en pause.

## Appli Android

APK installable (Capacitor), plein écran, icône et écran de démarrage tirés du paysage de l’écran titre. L’APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevterra/releases/latest/download/kevterra.apk> (l’ouvrir, puis autoriser l’installation).

- Bouton retour, comme Échap : en jeu il ouvre la pause, dans un menu (sac, carnet, carte, coffre, options, pause) il le referme, sur le bilan de fin il revient au monde ; au titre, il quitte l’appli.
- Quand l’appli passe derrière, le monde est enregistré, le son se coupe et la pause attend au retour.
- Tout est embarqué, polices comprises : l’appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l’APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : options, nouveau monde, joystick, minage, sac, pause, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevterra` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Développement

```bash
npm ci
npm run dev          # serveur de développement
npm run ci           # types + lint + taille + tests + build (identique à la CI)
npm run build && npm run grille    # grille top 10 sur téléphone debout : bouton d'accueil, premier geste guidé, contrastes, cibles, bilan
npm run build && npm run commandes # manette simulée, clavier (touches maintenues, flèches, pointeur), écran de fin, cibles de 44 px au doigt
npm run build && npm run smoke # fumée navigateur (~1 min) : WebGL, worker de maillage, chargement, marche, onglet caché, mobile, sans stockage
npm run build && npm run perf  # mesure de performance (génération, temps JS par image, images sur 5 s) → perf.json
npm run check:sizes  # garde de taille : aucun fichier de code au-delà de 400 lignes
npm run build && npm run e2e   # parcours complet dans Chromium + captures dans captures-e2e/
npm run build:single # version un seul fichier HTML (dist-single/index.html), worker embarqué
npm run build:single && npm run smoke:single   # cette version ouverte en local (file://), sans serveur
```

Les scripts navigateur (fumée, commandes, perf, parcours) tirent un port au hasard entre 5200 et 5999 (ou `PORT=…`), ne réutilisent jamais un serveur existant et vérifient que la page servie est bien KEVTERRA. La génération des tronçons et leur maillage tournent dans des Web Workers (aussi dans la version un seul fichier ouverte en local) ; si le navigateur n'en fournit pas ou qu'un worker tombe, le jeu repasse proprement sur le fil principal.

### Architecture

```
src/
  core/     aléatoire déterministe, bruit simplex
  world/    registre des blocs, terrain et biomes, abysses, îles du ciel, génération des tronçons, sites des phares, monde
  game/     simulation pure (physique, minage, artisanat, objectifs, brumes, phares, jardin, lainards) — sans DOM
  save/     sauvegarde versionnée : enveloppe + somme de contrôle, copie de secours, migrations, validation
  render/   Three.js : génération et maillage des tronçons dans des Web Workers (repli sur le fil principal), atlas procédural, ciel, effets, qualité adaptative
  ui/       HUD, sac/artisanat/carnet/carte/options, écrans
  input/    clavier, souris, tactile
  audio/    synthèse des sons et de la musique
  bot/      joueur automatique qui termine l'histoire en n'utilisant que l'API du jeu (acte I, acte II, navigation)
  app/      liaison navigateur : stockage et options, évènements du jeu → sons, effets, écrans
```

La simulation (`src/game`) ne dépend ni du DOM ni de Three.js : les tests, le bot et le navigateur exécutent exactement le même code.

### Qualité

- TypeScript strict, ESLint ; garde de taille bloquante en CI (400 lignes par fichier, `scripts/check-sizes.mjs`).
- 275 tests Vitest : identité atlas (courbes de niveau sans couture, vocabulaire, polices, composants, cibles de 48 px, mouvement réduit), palette (contraste 4,5:1 sur papier opaque, ΔE ≥ 10 en protanopie, deutéranopie et tritanopie), premier geste guidé et mots de la victoire et de l'échec, appli iOS (version, plein écran, retour), manette (zone morte, regard, appuis, menus, répétition, bouton absorbé à la fermeture d'un menu, débranchement) et navigation par flèches (case voisine), maillage en worker identique octet pour octet au maillage d'origine (empreintes figées sur 4 graines, workers simulés avec transfert, panne de worker), génération des tronçons en worker identique au fil principal (4 graines, le fil principal ne génère plus rien, panne en pleine génération, bloc posé pendant une génération), génération (empreintes figées par graine pour protéger les sauvegardes, ordre de génération, invariants, abysses, îles), apparition du joueur sur 120 graines, physique, minage et butin, inventaire, artisanat (chaîne complète depuis les ressources du monde), coffres, jardin, lainards, objectifs, brumes, sauvegarde (13 corruptions, secours, stockage interdit ou plein, taille, migrations), maillage et remaillage des tronçons, lumière, qualité adaptative, et **3 parcours complets des deux actes** par le bot sur 3 graines.
- Fumée navigateur (`scripts/smoke.mjs`) : contexte WebGL actif et image non vide, maillage et génération dans un vrai Web Worker comparés au fil principal, écran de chargement qui avance puis disparaît, marche au clavier, onglet caché (boucle figée + sauvegarde), aucun remaillage à l'arrêt, menus parcourus au clavier seul (Tab, Entrée, Échap), résolution plafonnée sur iPhone, tapotement bref sur SAUTER, démarrage sans localStorage, repli sans worker ou avec un worker qui ne se charge pas, zéro erreur console.
- Grille top 10 (`scripts/grille.mjs`, Pixel 7 et 360 × 640 debout) : bouton principal d'au moins 240 × 52 px centré entre 72 et 79 % de la hauteur, une seule couleur d'action, un toucher avant de jouer, main fantôme sur le joystick qui laisse passer le doigt, premier geste en moins de 10 s après « Jouer », main effacée pour de bon, textes à 4,5:1, cibles de 44 px, évanouissement expliqué, bilan en file avec la suite en dernier.
- Commandes (`scripts/commandes.mjs`) : manette simulée (titre, marche, regard, saut, barre rapide, sac à la croix, onglets, pause, curseur des options, aucun saut parasite en refermant un menu), clavier (touche maintenue, flèches dans le sac, pointeur libéré → pause), écran de fin (focus, Échap, annulé après retour au titre), cibles d'au moins 44 px et aucun recouvrement de l'écran de jeu sur iPhone SE et Pixel 7 couchés.
- Version un seul fichier (`scripts/single.mjs`) : ouverte en `file://`, le worker embarqué démarre, génère et maille à l'identique, une partie se lance.
- Parcours navigateur (`scripts/e2e.mjs`) : le bot termine les deux actes dans Chromium, puis on vérifie la reprise de sauvegarde et l'interface mobile tactile.
- Mesure de performance (`scripts/perf.mjs`) : génération initiale, temps JS par image, images sur 5 s de marche, avec des seuils larges qui bloquent une régression grossière.
- CI GitHub Actions bloquante (types, lint, taille, tests, build → fumée + version un seul fichier + performance → parcours navigateur) puis déploiement GitHub Pages.
- Non vérifié automatiquement : un vrai téléphone (la fumée simule un iPhone dans Chromium, rendu logiciel), une vraie manette (simulée dans les tests : disposition « standard » de l'API Gamepad), Safari et Firefox.

### Performances mobiles

- Distance de vue réduite sur mobile (4 tronçons contre 6), devicePixelRatio plafonné (1,5 sur mobile, 2 sur ordinateur), aucun antialiasing ni `preserveDrawingBuffer` en jeu.
- Qualité adaptative (`src/render/quality.ts`) : moyenne glissante sans allocation, pics ignorés ; baisse la résolution puis la distance si l'image ralentit, et remonte avec hystérésis jusqu'au choix du joueur quand elle redevient fluide.
- Maillage des tronçons dans un ou deux Web Workers (régions transférées sans copie et recyclées), repli automatique sur le fil principal si les workers sont indisponibles ; un bloc posé ou cassé est remaillé immédiatement sur le fil principal.
- Travail du fil principal limité par un budget en millisecondes par image ; à l'arrêt, plus aucun travail ni allocation : seuls les tronçons touchés par un bloc modifié sont remaillés (une fois par image, dédoublonnés).
- Déchargement des tronçons lointains.
- Onglet caché : boucle figée, son suspendu, sauvegarde immédiate, horloge réinitialisée au retour.

### Sauvegarde

Stockée dans `localStorage` (`kevterra.monde` + `kevterra.monde.secours`), automatique toutes les 30 s, à la mise en arrière-plan et à chaque phare. Seules les modifications du joueur sont enregistrées (le monde se régénère depuis la graine).

## À décider par Kevin

- **Nom public et icône** (grille top 10) : propositions dans la PR de la version 1.4.0.

- **Téléphone debout** : les 9 colonnes du sac et de la barre rapide ne tiennent pas en 44 px sur un écran de 375 px de large (cases de 36 px). Garder 9 colonnes un peu petites, ou passer le sac en 6 colonnes debout ?
- **Jouer au clavier seul** (sans souris) : regarder et miner demandent la souris. Ajouter des touches (par exemple I J K L pour regarder, une touche pour miner) ?
- **Disposition de la manette** : celle choisie suit les jeux de construction habituels (RT miner, LT poser, Y sac, Start pause). À ajuster si tu préfères une autre disposition.
