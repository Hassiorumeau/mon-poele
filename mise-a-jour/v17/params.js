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
 *  - HPAR 55, 56 et 58 (granulés et air du type 2, air du type 3) : table de la bibliothèque (lecture seule) ;
 *  - P076, HPAR 2 à 7 : lus par la bibliothèque (lecture seule).
 * La table commentée de la bibliothèque (Palazzetti.h) donne le rôle de presque tous les numéros, mais beaucoup dépendent des options du poêle
 * (HPAR 25 + 2 × P076, soit HPAR 27 pour la configuration 1). Masqués, donc :
 *  - P009 à P018, vis à granulés : impairs = pause, pairs = marche, forces 1 à 5. Avec l'option +16384, le poêle calcule les temps
 *    entre la force 1 et la force 5 : P012, P014 et P016 ne servent pas ;
 *  - P019 à P028, air de combustion. Avec l'option +1 (extracteur réglé en tours par minute), ce sont P040 à P049 qui servent
 *    (× 11,74 tr/min, P045 à P049 = forces 1 à 5). P045 à P049 ne sont PAS un ventilateur 3 ;
 *  - P055 et P057, seuils des fumées : × 3 °C (Palazzetti) ou × 2 (Fumis) selon le poêle. Ne jamais les modifier ;
 *  - P079 et P080 : contrôle de la dépression (écart en %, 0 = pas de contrôle, et délai). Sécurité ;
 *  - P051 et P053 : consigne (× 5) et écart d'arrêt du mode éco (0 = coupé), gérés par l'appli et le panneau ;
 *  - HPAR 53 et 54 : granulés et air du type 1. L'air du type 1 peut être réglé très bas : ce type n'est pas proposé.
 *
 * Champs : t = PARM ou HPAR, n = numéro, name, desc, unit, scale (valeur affichée = brute × scale),
 *          min / max (valeur brute), def (valeur de départ du mode démo, jamais affichée), ro = lecture seule,
 *          pack = deux valeurs dans un mot, opts = liste de choix { valeur brute: libellé }.
 */
'use strict';

const PARAM_GROUPS = [
  {
    id: 'pellet', icon: '🪵', title: 'Granulés',
    intro: 'Commencez par le type de granulés. Le dosage réglable ne sert que si le type 3 est choisi.',
    items: [
      { t: 'PARM', n: 92, name: 'Type de granulés', def: 2, min: 1, max: 3,
        desc: 'Chaque type a son propre dosage de granulés et d\'air, enregistré dans le poêle et affiché juste en dessous. En général, le type 3 envoie un peu moins de granulés et plus d\'air.',
        opts: { 2: 'Type 2', 3: 'Type 3 · granulés réglables' } },
      { t: 'HPAR', n: 57, pack: true, min: 94, max: 100, def: 24164,
        name: 'Dosage des granulés du type 3', desc: 'Pourcentage de granulés envoyés avec le type 3, en force du feu 1 et en force du feu 5 (100 % = quantité normale). Un dosage trop bas peut éteindre la flamme : changez de 1 % à la fois.' },
      { t: 'HPAR', n: 58, pack: true, ro: true, def: 28270, name: 'Air du type 3', desc: 'Air envoyé au feu avec le type 3 (100 % = normal). À lire seulement.' },
      { t: 'HPAR', n: 55, pack: true, ro: true, def: 25700, name: 'Dosage des granulés du type 2', desc: 'À lire seulement.' },
      { t: 'HPAR', n: 56, pack: true, ro: true, def: 25700, name: 'Air du type 2', desc: 'À lire seulement.' },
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
