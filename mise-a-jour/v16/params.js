/* Catalogue des réglages internes du poêle (carte Fumis, Palazzetti Delphine 2) que l'appli permet de changer.
 *
 * RÈGLE : un réglage n'apparaît ici que si son effet est PROUVÉ, par la bibliothèque Palazzetti du module WPala (Domochip)
 * ou par une mesure sur un Delphine 2. Tout le reste est masqué : ni affiché, ni modifiable. Ne rien ajouter « par déduction »
 * ou d'après un tableau d'un autre modèle.
 *
 * Preuves :
 *  - P092 type de granulés : bibliothèque (PELLETTYPE), et temps de vis mesurés avec les types 2 et 3. Le type 1 n'a pas été mesuré : il n'est pas proposé ;
 *  - HPAR 57 dosage du type 3 : deux octets (% en force 1, % en force 5), temps de vis mesurés avant et après changement.
 *    Plage limitée à 94-100 % : plus bas, la flamme peut s'éteindre ;
 *  - P060 temps entre deux nettoyages : intervalle mesuré ;
 *  - P050 écart de rallumage en mode éco : la bibliothèque lit l'adresse 0x1C32 (0x1C00 + 50) comme SECO, en 0,1 °C ;
 *  - P094 rappel d'entretien, en jours de chauffe (1 jour = 24 h) : rappel observé à l'heure exacte du compteur, valeur changée puis relue ;
 *  - P076, HPAR 2 à 7 : lus par la bibliothèque (lecture seule).
 * Masqués malgré un indice :
 *  - P010 et P018 (durée de la vis en force 1 et 5) : valeurs confirmées, mais l'effet d'un changement sur les forces 2 à 4 n'est pas connu ;
 *  - P012, P014, P016 : ce ne sont PAS les durées des forces 2 à 4. P009, P011, P013, P015, P017, P089 : rôle inconnu ;
 *  - P079 : tolérance de dépression en % (bibliothèque). Contrôle de sécurité, 0 le désactive ;
 *  - P055, P057 : seuils de température des fumées, unité non établie. Ne jamais les modifier ;
 *  - P051 et P053 : consigne (× 5) et mode éco, déjà gérés par l'appli et le panneau. P084 : consigne des poêles à eau ;
 *  - P098 à P100, P105 : lus par la bibliothèque, mais effet d'un changement sur le poêle non vérifié ;
 *  - les autres : seulement décrits pour d'autres modèles (palazzetti-lola, palazzetti-martina).
 *
 * Champs : t = PARM ou HPAR, n = numéro, name, desc, unit, scale (valeur affichée = brute × scale),
 *          min / max (valeur brute), def (valeur de départ du mode démo, jamais affichée), ro = lecture seule,
 *          pack = deux valeurs dans un mot, opts = liste de choix { valeur brute: libellé }.
 */
'use strict';

const PARAM_GROUPS = [
  {
    id: 'pellet', icon: '🪵', title: 'Granulés',
    intro: 'Commencez par le type de granulés. Le dosage ne sert que si le type 3 est choisi.',
    items: [
      { t: 'PARM', n: 92, name: 'Type de granulés', def: 2, min: 1, max: 3,
        desc: 'Le type 2 envoie la quantité normale de granulés. Le type 3 applique le dosage réglé juste en dessous, en général un peu moins de granulés quand le feu est fort.',
        opts: { 2: 'Type 2 · quantité normale', 3: 'Type 3 · dosage réglable' } },
      { t: 'HPAR', n: 57, pack: true, min: 94, max: 100, def: 24164,
        name: 'Dosage des granulés du type 3', desc: 'Pourcentage de granulés envoyés avec le type 3, en force du feu 1 et en force du feu 5 (100 % = quantité normale). Un dosage trop bas peut éteindre la flamme : changez de 1 % à la fois.' },
    ],
  },
  {
    id: 'clean', icon: '🧹', title: 'Nettoyage du brasier',
    intro: 'Le poêle souffle fort régulièrement pour vider les cendres du brasier.',
    items: [
      { t: 'PARM', n: 60, name: 'Temps entre deux nettoyages', unit: 'min', scale: 1, min: 20, max: 60, def: 30, desc: 'Plus court = brasier plus propre, mais flamme interrompue plus souvent.' },
    ],
  },
  {
    id: 'eco', icon: '🌿', title: 'Mode éco',
    intro: 'Comportement quand la pièce a atteint la température demandée.',
    items: [
      { t: 'PARM', n: 50, name: 'Écart de rallumage en mode éco', unit: '°C', scale: 0.1, min: 5, max: 50, desc: 'En mode éco, le poêle se rallume quand la pièce descend de cet écart sous la consigne (« Delta de rallumage » du panneau, 0,5 à 5 °C). Le mode éco lui-même s\'active sur le panneau du poêle : voir la carte « Mode éco » plus haut.' },
    ],
  },
  {
    id: 'maint', icon: '🛠️', title: 'Entretien',
    intro: 'Rappel d\'entretien affiché par le poêle.',
    items: [
      { t: 'PARM', n: 94, name: 'Rappel d\'entretien', unit: 'jours de chauffe', scale: 1, min: 84, max: 143, def: 84, desc: 'Temps de marche avant le rappel d\'entretien. 1 jour = 24 heures de chauffe, pas un jour du calendrier (84 jours = 2016 heures). Retarder le rappel ne remplace pas l\'entretien.' },
    ],
  },
  {
    id: 'info', icon: 'ℹ️', title: 'Informations (lecture seule)',
    intro: 'Valeurs internes, à lire uniquement.',
    items: [
      { t: 'PARM', n: 76, name: 'Configuration du poêle', ro: true, desc: 'Code de configuration de la carte.' },
      { t: 'HPAR', n: 2, name: 'Version du logiciel du poêle', ro: true, desc: '' },
      { t: 'HPAR', n: 3, name: 'Modèle de carte', ro: true, desc: '' },
      { t: 'HPAR', n: 4, name: 'Version du cœur', ro: true, desc: '' },
      { t: 'HPAR', n: 5, name: 'Date du logiciel – jour', ro: true, desc: '' },
      { t: 'HPAR', n: 6, name: 'Date du logiciel – mois', ro: true, desc: '' },
      { t: 'HPAR', n: 7, name: 'Date du logiciel – année', ro: true, desc: '' },
    ],
  },
];
