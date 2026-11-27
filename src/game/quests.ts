/** Carnet du Faiseur : chapitres d'objectifs mesurés sur des statistiques cumulées. */
export interface Quest {
  id: string;
  titre: string;
  /** Statistiques additionnées pour mesurer la progression. */
  stats: string[];
  but: number;
  astuce: string;
}
export interface Chapter { titre: string; quetes: Quest[] }

const q = (id: string, titre: string, stats: string | string[], but: number, astuce: string): Quest =>
  ({ id, titre, stats: Array.isArray(stats) ? stats : [stats], but, astuce });

export const CHAPTERS: readonly Chapter[] = [
  {
    titre: 'I. Les premiers gestes',
    quetes: [
      q('bois', 'Abattre 6 troncs', ['recolte:tronc', 'recolte:tronc_saule'], 6, 'Maintiens le clic (ou le bouton Miner) sur un tronc.'),
      q('planches', 'Scier 8 planches', 'fabrique:planches', 8, 'Ouvre le sac (E) : 1 tronc donne 4 planches.'),
      q('etabli', 'Poser un établi', 'pose:etabli', 1, "L'établi débloque les recettes avancées à 4 blocs autour."),
      q('pioche_bois', 'Fabriquer une pioche en bois', 'fabrique:pioche_bois', 1, 'Près de l’établi : 3 planches + 2 bâtons.'),
      q('pierre', 'Extraire 12 pierres', 'recolte:pierre', 12, 'Creuse sous l’herbe ou dans une falaise.'),
      q('pioche_pierre', 'Fabriquer une pioche en pierre', 'fabrique:pioche_pierre', 1, 'Elle permet d’extraire le cuivre et le fer.'),
      q('baies', 'Cueillir 3 baies', 'recolte:baie', 3, 'Les buissons à baies poussent en prairie et en forêt.'),
    ],
  },
  {
    titre: 'II. Feu et lumière',
    quetes: [
      q('charbon', 'Extraire 8 charbons', 'recolte:charbon', 8, 'Les points noirs dans la pierre.'),
      q('four', 'Poser un four', 'pose:four', 1, '8 pierres à l’établi.'),
      q('verre', 'Fondre 4 verres', 'fabrique:verre', 4, 'Au four : 2 sables + 1 charbon.'),
      q('lanternes', 'Fabriquer 4 lanternes', 'fabrique:lanterne', 4, 'Verre + charbon + bâton.'),
      q('poser_lanternes', 'Poser 4 lanternes', 'pose:lanterne', 4, 'Les brumes fuient la lumière.'),
      q('nuit', 'Traverser une nuit', 'nuits', 1, 'Reste en vie jusqu’à l’aube.'),
      q('brumes', 'Dissiper 3 brumes', 'brumes', 3, 'Frappe-les avec ta pioche quand elles approchent.'),
    ],
  },
  {
    titre: 'III. Le Phare des Prairies',
    quetes: [
      q('cuivre', 'Extraire 8 cuivres bruts', 'recolte:cuivre_brut', 8, 'Veines orangées, sous l’altitude 48.'),
      q('lingots_cuivre', 'Fondre 6 lingots de cuivre', 'fabrique:lingot_cuivre', 6, 'Au four.'),
      q('fleurs', 'Cueillir 3 coquelicots', 'recolte:fleur', 3, 'Fleurs rouges des prairies.'),
      q('flamme_verte', 'Façonner la Flamme verte', 'fabrique:flamme_verte', 1, '4 lingots de cuivre, 2 lanternes, 3 coquelicots.'),
      q('phare0', 'Rallumer le Phare des Prairies', 'phare:0', 1, 'Suis la boussole et utilise la flamme sur l’autel.'),
    ],
  },
  {
    titre: 'IV. Le Désert ocre',
    quetes: [
      q('fer', 'Extraire 10 fers bruts', 'recolte:fer_brut', 10, 'Veines beiges, sous l’altitude 34.'),
      q('lingots_fer', 'Fondre 8 lingots de fer', 'fabrique:lingot_fer', 8, 'Au four.'),
      q('pioche_fer', 'Fabriquer une pioche en fer', 'fabrique:pioche_fer', 1, 'Indispensable pour l’azurite.'),
      q('gres_taille', 'Tailler 8 grès', 'fabrique:gres_taille', 8, 'Le grès se trouve sous le sable.'),
      q('cactus', 'Récolter 2 cactus', 'recolte:cactus', 2, 'Dans le désert.'),
      q('flamme_ocre', 'Façonner la Flamme ocre', 'fabrique:flamme_ocre', 1, '8 grès taillés, 4 lingots de fer, 2 cactus.'),
      q('phare1', 'Rallumer le Phare du Désert', 'phare:1', 1, 'Suis la boussole.'),
    ],
  },
  {
    titre: 'V. La Toundra',
    quetes: [
      q('glace', 'Récolter 8 glaces', 'recolte:glace', 8, 'Les lacs gelés de la toundra.'),
      q('bleuets', 'Cueillir 3 bleuets de givre', 'recolte:fleur_bleue', 3, 'Fleurs bleues de la toundra.'),
      q('flamme_givre', 'Façonner la Flamme de givre', 'fabrique:flamme_givre', 1, '8 glaces, 2 lingots de fer, 3 bleuets, 2 lanternes.'),
      q('phare2', 'Rallumer le Phare de la Toundra', 'phare:2', 1, 'Suis la boussole.'),
    ],
  },
  {
    titre: 'VI. Le Marais luminescent',
    quetes: [
      q('azurite', 'Extraire 8 azurites', 'recolte:azurite', 8, 'Cristaux bleus lumineux sous l’altitude 18.'),
      q('pioche_azurite', "Fabriquer une pioche d'azurite", 'fabrique:pioche_azurite', 1, 'La meilleure pioche de l’archipel.'),
      q('champignons', 'Cueillir 6 lumicèpes', 'recolte:champignon', 6, 'Champignons lumineux du marais.'),
      q('essences', 'Recueillir 10 essences de brume', 'recolte:essence_brume', 10, 'Les brumes en laissent en se dissipant.'),
      q('flamme_emeraude', "Façonner la Flamme d'émeraude", 'fabrique:flamme_emeraude', 1, '6 lumicèpes, 2 azurites, 4 essences.'),
      q('phare3', 'Rallumer le Phare du Marais', 'phare:3', 1, 'Suis la boussole.'),
    ],
  },
  {
    titre: "VII. L'Aurore",
    quetes: [
      q('altitude', 'Atteindre l’altitude 70', 'altitude', 70, 'Les montagnes touchent les nuages.'),
      q('flamme_aurore', "Façonner la Flamme d'aurore", 'fabrique:flamme_aurore', 1, 'Les 4 éclats, 6 azurites, 6 essences.'),
      q('phare4', 'Rallumer le Phare du Sommet', 'phare:4', 1, 'Le dernier phare, au plus haut sommet.'),
    ],
  },
  // ——— Acte II : la Lumière d'en haut ———
  {
    titre: 'VIII. Le Jardin',
    quetes: [
      q('houe', 'Fabriquer une houe', 'fabrique:houe', 1, '2 lingots de fer + 2 bâtons, à l’établi.'),
      q('graines', 'Récolter 6 graines de blé', 'recolte:graine', 6, 'Fauche l’herbe haute : une touffe sur trois en cache.'),
      q('labour', 'Labourer 8 terres', 'laboure', 8, 'Houe en main, utilise-la sur de l’herbe ou de la terre.'),
      q('semis', 'Semer 8 graines', 'seme', 8, 'Graines en main, utilise-les sur la terre labourée.'),
      q('moisson', 'Moissonner 16 gerbes de blé', 'recolte:ble', 16, 'Le blé mûrit en trois minutes : il devient doré.'),
      q('pain', 'Cuire 4 pains', 'fabrique:pain', 4, 'Au four : 3 gerbes de blé. Le pain rend 5 cœurs.'),
    ],
  },
  {
    titre: 'IX. Les Lainards',
    quetes: [
      q('nourrir', 'Nourrir 4 lainards', 'nourrit', 4, 'Ils paissent en prairie le jour. Tiens du blé : ils te suivent.'),
      q('laine', 'Recueillir 6 laines', 'recolte:laine', 6, 'Un lainard repu laisse une touffe de laine.'),
      q('naissance', 'Voir naître un petit lainard', 'naissances', 1, 'Nourris deux lainards adultes proches l’un de l’autre.'),
    ],
  },
  {
    titre: 'X. Les Abysses',
    quetes: [
      q('abysse', 'Descendre aux abysses (altitude 9)', 'abysse', 1, 'Sous la pierre, de vastes cavernes violettes.'),
      q('lumimousse', 'Récolter 4 lumimousses', 'recolte:lumimousse', 4, 'Le tapis lumineux du sol des abysses.'),
      q('abyssite', "Extraire 6 cristaux d'abysse", 'recolte:abyssite', 6, 'Pioche d’azurite requise. Ils luisent de violet.'),
    ],
  },
  {
    titre: 'XI. Les Îles du ciel',
    quetes: [
      q('altitude80', 'Atteindre l’altitude 80', 'altitude', 80, 'Empile des blocs sous tes pieds pour monter vers les îles.'),
      q('astrelite', 'Extraire 8 astrélites', 'recolte:astrelite', 8, 'Veines dorées au cœur des îles flottantes.'),
      q('flamme_celeste', 'Façonner la Flamme céleste', 'fabrique:flamme_celeste', 1, "Éclat d'aurore, 4 cristaux d'abysse, 6 astrélites, 4 pains, 4 laines."),
      q('phare5', 'Rallumer le Phare céleste', 'phare:5', 1, 'Sur la grande île que vise la boussole.'),
    ],
  },
];

/** Nombre de chapitres de l'acte I (la Grande Aurore clôt le chapitre VII). */
export const ACTE1_CHAPITRES = 7;

/** Défis libres (durée de vie après l'histoire). */
export const DEFIS: readonly Quest[] = [
  q('bati_100', 'Bâtisseur : poser 100 blocs', 'poses', 100, ''),
  q('bati_1000', 'Architecte : poser 1 000 blocs', 'poses', 1000, ''),
  q('mineur_500', 'Mineur : casser 500 blocs', 'casses', 500, ''),
  q('mineur_5000', 'Taupe légendaire : casser 5 000 blocs', 'casses', 5000, ''),
  q('profond', 'Toucher le socle (altitude 3)', 'profondeur', 1, ''),
  q('marcheur', 'Explorateur : parcourir 5 km', 'distance', 5000, ''),
  q('chasseur', 'Veilleur : dissiper 50 brumes', 'brumes', 50, ''),
  q('nuits_10', 'Insomniaque : traverser 10 nuits', 'nuits', 10, ''),
  q('azur_64', 'Collectionneur : 64 azurites extraites', 'recolte:azurite', 64, ''),
  q('lanternes_50', 'Allumeur de réverbères : 50 lanternes posées', 'pose:lanterne', 50, ''),
  q('fermier', 'Fermier : moissonner 100 gerbes', 'recolte:ble', 100, ''),
  q('berger', 'Berger : 10 naissances de lainards', 'naissances', 10, ''),
  q('astronome', 'Astronome : 32 astrélites extraites', 'recolte:astrelite', 32, ''),
  q('planeur', 'Planeur : une minute de vol plané', 'vol', 60, ''),
];

export const ALL_QUESTS: readonly Quest[] = CHAPTERS.flatMap((c) => c.quetes);

export function progress(stats: Readonly<Record<string, number>>, qu: Quest): number {
  let s = 0;
  for (const k of qu.stats) s += stats[k] ?? 0;
  return Math.min(qu.but, s);
}

/** Index du chapitre en cours (= premier chapitre incomplet). */
export function currentChapter(done: ReadonlySet<string>): number {
  for (let i = 0; i < CHAPTERS.length; i++) {
    if (CHAPTERS[i].quetes.some((x) => !done.has(x.id))) return i;
  }
  return CHAPTERS.length;
}
