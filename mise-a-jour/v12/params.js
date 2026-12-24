/* Catalogue des paramètres connus des poêles à carte Fumis (Palazzetti, Jotul, Godin…).
 *
 * Sources :
 *  - firmware WPalaControl et bibliothèque Palazzetti (Domochip) : P050, P076, P092, P098-P100, P105, HPAR 2-7, HPAR 57 ;
 *  - tableau « Paramètres usine Palazzetti » (palazzetti-lola.blogspot.com) : rôle et plage des paramètres communs aux cartes Palazzetti ;
 *  - forum Jeedom « Domotiser poêle Palazzetti » : effets du type de granulés ;
 *  - notes prises sur un Delphine 2 : HPAR 57 contient deux octets (% en force 1, % en force 5).
 * Aucune liste de valeurs d'usine du Delphine 2 n'est publiée : l'appli n'affiche donc pas de valeur « usine ».
 * Le champ def ne sert qu'au poêle simulé du mode démo ; la vraie référence est la valeur lue sur le poêle (« d'origine »).
 *
 * Champs : t = PARM ou HPAR, n = numéro, name, desc, unit, scale (valeur affichée = brute × scale),
 *          min / max (valeur brute), def (valeur de départ du mode démo, jamais affichée), sure : true = rôle confirmé (module WPala ou poêle Delphine 2), 'pal' = rôle documenté sur d'autres poêles Palazzetti, false = rôle déduit, ro = lecture seule,
 *          opts = liste de choix { valeur brute: libellé }.
 */
'use strict';

const AUGER = (n, power, work) => ({
  t: 'PARM', n, unit: 's', scale: 0.1, min: 0, max: 255,
  name: work ? `Granulés envoyés à chaque fois – force du feu ${power}` : `Pause entre deux envois de granulés – force du feu ${power}`,
  desc: work
    ? `Durée de marche de la vis à granulés en force du feu ${power}. Moins de temps = moins de granulés, flamme plus petite.`
    : `Temps d'attente entre deux envois de granulés en force du feu ${power}. Plus long = moins de granulés.`,
});

const PARAM_GROUPS = [
  {
    id: 'pellet', icon: '🪵', title: 'Granulés (quantité envoyée)',
    intro: 'Pour réduire ou augmenter la quantité de granulés. Commencez par le « type de granulés » : c\'est le réglage prévu pour ça. Les durées par force du feu sont plus fines.',
    items: [
      { t: 'PARM', n: 92, name: 'Type de granulés', def: 2, min: 1, max: 3, sure: true,
        desc: 'Adapte la quantité de granulés et d\'air à la qualité des granulés. Sur les firmwares récents : type 1 = normal, type 2 = environ +5 % de granulés, type 3 = environ −5 % de granulés et +10 % d\'air (et nettoyages plus fréquents). Les pourcentages exacts varient selon le modèle.',
        opts: { 1: 'Type 1 · normal', 2: 'Type 2 · plus de granulés', 3: 'Type 3 · moins de granulés' } },
      { t: 'HPAR', n: 55, pack: true, min: 50, max: 150, def: 25700, sure: false,
        name: 'Dosage des granulés du type 1', desc: 'Pourcentage de granulés appliqué avec le type 1, en force du feu 1 et en force du feu 5 (100 % = normal). Numéro déduit du paramètre 57.' },
      { t: 'HPAR', n: 56, pack: true, min: 50, max: 150, def: 26985, sure: false,
        name: 'Dosage des granulés du type 2', desc: 'Pourcentage de granulés appliqué avec le type 2, en force du feu 1 et en force du feu 5. Numéro déduit du paramètre 57.' },
      { t: 'HPAR', n: 57, pack: true, min: 50, max: 150, def: 24164, sure: true,
        name: 'Dosage des granulés du type 3', desc: 'Pourcentage de granulés appliqué avec le type 3, en force du feu 1 et en force du feu 5 (ex. 100 % et 94 %). Le poêle range les deux valeurs dans un seul paramètre.' },
      { ...AUGER(10, 1, true), def: 6, sure: 'pal' },
      { ...AUGER(9, 1, false), def: 30, sure: false },
      { ...AUGER(12, 2, true), sure: false },
      { ...AUGER(11, 2, false), def: 30, sure: false },
      { ...AUGER(14, 3, true), sure: false },
      { ...AUGER(13, 3, false), def: 30, sure: false },
      { ...AUGER(16, 4, true), sure: false },
      { ...AUGER(15, 4, false), def: 30, sure: false },
      { ...AUGER(18, 5, true), def: 25, sure: 'pal' },
      { ...AUGER(17, 5, false), def: 30, sure: false },
    ],
  },
  {
    id: 'ignition', icon: '🔥', title: 'Allumage',
    intro: 'Durées et granulés pendant le démarrage. Utile si le poêle s\'allume mal ou noie le brasier.',
    items: [
      { t: 'PARM', n: 70, name: 'Durée du préchauffage', unit: 'min', scale: 1, min: 30, max: 200, def: 48, sure: 'pal', desc: 'Phase « Fire Up 2 » : chauffe de la résistance avant d\'envoyer les granulés.' },
      { t: 'PARM', n: 0, name: 'Durée maximale de l\'allumage', unit: 'min', scale: 1, min: 1, max: 20, def: 17, sure: 'pal', desc: 'Phase « Fire Up 3 » : si la flamme n\'apparaît pas dans ce temps, le poêle passe en erreur d\'allumage.' },
      { t: 'PARM', n: 1, name: 'Durée du test d\'allumage', unit: 'min', scale: 1, min: 1, max: 10, def: 5, sure: 'pal', desc: 'Phase « Fire Up 4 » : vérification que le feu a bien pris.' },
      { t: 'PARM', n: 4, name: 'Granulés envoyés – préchauffage', unit: 's', scale: 0.1, min: 0, max: 255, def: 15, sure: 'pal', desc: 'Durée de marche de la vis pendant le préchauffage.' },
      { t: 'PARM', n: 3, name: 'Pause entre deux envois – préchauffage', unit: 's', scale: 0.1, min: 0, max: 255, def: 37, sure: 'pal', desc: 'Attente entre deux envois de granulés pendant le préchauffage.' },
      { t: 'PARM', n: 6, name: 'Granulés envoyés – allumage', unit: 's', scale: 0.1, min: 0, max: 255, def: 5, sure: 'pal', desc: 'Durée de marche de la vis pendant l\'allumage.' },
      { t: 'PARM', n: 5, name: 'Pause entre deux envois – allumage', unit: 's', scale: 0.1, min: 0, max: 255, def: 47, sure: 'pal', desc: 'Attente entre deux envois de granulés pendant l\'allumage.' },
      { t: 'PARM', n: 8, name: 'Granulés envoyés – test d\'allumage', unit: 's', scale: 0.1, min: 0, max: 255, def: 10, sure: 'pal', desc: 'Durée de marche de la vis pendant le test d\'allumage.' },
      { t: 'PARM', n: 7, name: 'Pause entre deux envois – test d\'allumage', unit: 's', scale: 0.1, min: 0, max: 255, def: 42, sure: 'pal', desc: 'Attente entre deux envois de granulés pendant le test d\'allumage.' },
      { t: 'PARM', n: 54, name: 'Température des fumées pour valider l\'allumage', unit: '°C', scale: 1, min: 80, max: 150, def: 110, sure: 'pal', desc: 'Le feu est considéré comme pris quand les fumées atteignent cette température.' },
      { t: 'PARM', n: 71, name: 'Durée du test de montée en température', unit: 's', scale: 5, min: 0, max: 10, def: 6, sure: 'pal', desc: 'Temps pendant lequel le poêle vérifie que les fumées chauffent.' },
      { t: 'PARM', n: 72, name: 'Hausse de température attendue', unit: '°C', scale: 1, min: 0, max: 4, def: 2, sure: 'pal', desc: 'Hausse minimale des fumées pendant ce test.' },
      { t: 'PARM', n: 79, name: 'Détecteur de flamme – réglage 1', unit: '', scale: 1, min: 0, max: 255, def: 10, sure: 'pal', desc: 'Sensibilité du détecteur de flamme pendant le test d\'allumage.' },
      { t: 'PARM', n: 80, name: 'Détecteur de flamme – réglage 2', unit: '', scale: 1, min: 0, max: 255, def: 30, sure: 'pal', desc: 'Second réglage du détecteur de flamme pendant le test d\'allumage.' },
    ],
  },
  {
    id: 'smoke', icon: '💨', title: 'Extracteur de fumées (air de combustion)',
    intro: 'Quantité d\'air envoyée au feu. Plus d\'air = flamme plus vive et plus propre, mais moins de rendement.',
    items: [
      ...[1, 2, 3, 4, 5].map((p, i) => ({ t: 'PARM', n: 24 + i, name: `Air de combustion – force du feu ${p}`, unit: '', scale: 1, min: 0, max: 255, def: [40, 111, 180, 190, 110][i], sure: 'pal',
        desc: `Vitesse de l'extracteur de fumées en force du feu ${p}.` })),
      { t: 'PARM', n: 22, name: 'Air de combustion – allumage', unit: '', scale: 1, min: 0, max: 255, def: 150, sure: 'pal', desc: 'Vitesse de l\'extracteur pendant l\'allumage.' },
      { t: 'PARM', n: 21, name: 'Air de combustion – préchauffage', unit: '', scale: 1, min: 0, max: 255, def: 110, sure: 'pal', desc: 'Vitesse de l\'extracteur pendant le préchauffage.' },
      { t: 'PARM', n: 23, name: 'Air de combustion – test d\'allumage', unit: '', scale: 1, min: 0, max: 255, def: 180, sure: 'pal', desc: 'Vitesse de l\'extracteur pendant le test d\'allumage.' },
      { t: 'PARM', n: 20, name: 'Air de combustion – essai du feu', unit: '', scale: 1, min: 0, max: 255, def: 140, sure: 'pal', desc: 'Vitesse de l\'extracteur pendant l\'essai du feu.' },
      { t: 'PARM', n: 19, name: 'Air de combustion – extinction', unit: '', scale: 1, min: 0, max: 255, def: 255, sure: 'pal', desc: 'Vitesse de l\'extracteur pendant l\'extinction.' },
      { t: 'PARM', n: 101, name: 'Durée de l\'extracteur à l\'extinction', unit: 's', scale: 1, min: 0, max: 255, def: 150, sure: 'pal', desc: 'Temps de fonctionnement de l\'extracteur après l\'arrêt.' },
      { t: 'PARM', n: 58, name: 'Arrêt de l\'extracteur sous', unit: '°C', scale: 1, min: 50, max: 100, def: 80, sure: 'pal', desc: 'Température des fumées sous laquelle l\'extracteur s\'arrête.' },
    ],
  },
  {
    id: 'roomfan', icon: '🌀', title: 'Ventilateur d\'air chaud (pièce)',
    intro: 'Vitesse du ventilateur qui souffle l\'air chaud dans la pièce, pour chaque force du feu.',
    items: [
      ...[1, 2, 3, 4, 5].map((p, i) => ({ t: 'PARM', n: 34 + i, name: `Ventilation – force du feu ${p}`, unit: '', scale: 1, min: 150, max: 230, def: [150, 160, 170, 180, 200][i], sure: 'pal',
        desc: `Vitesse du ventilateur d'ambiance en force du feu ${p}.` })),
      { t: 'PARM', n: 39, name: 'Ventilation – position Max', unit: '', scale: 1, min: 150, max: 230, def: 230, sure: 'pal', desc: 'Vitesse du ventilateur en position « Max ».' },
      { t: 'PARM', n: 30, name: 'Ventilation – extinction', unit: '', scale: 1, min: 0, max: 230, def: 190, sure: 'pal', desc: 'Vitesse du ventilateur pendant l\'extinction (pour refroidir le poêle).' },
      { t: 'PARM', n: 105, name: 'Écart ventilation / force du feu', unit: '', scale: 1, min: 0, max: 5, sure: true, desc: 'En mode automatique, niveau minimal de ventilation = force du feu moins cette valeur (0 = désactivé).' },
    ],
  },
  {
    id: 'fan3', icon: '🏠', title: 'Ventilateur 3 (air canalisé)',
    intro: 'Seulement si le poêle a un ventilateur pour d\'autres pièces.',
    items: [1, 2, 3, 4, 5].map((p, i) => ({ t: 'PARM', n: 45 + i, name: `Ventilateur 3 – force du feu ${p}`, unit: '', scale: 1, min: 0, max: 255, def: [110, 120, 130, 140, 150][i], sure: 'pal',
      desc: `Vitesse du ventilateur 3 en force du feu ${p}.` })),
  },
  {
    id: 'safety', icon: '🌡️', title: 'Températures des fumées',
    intro: 'Seuils de sécurité. À ne modifier qu\'avec l\'avis d\'un technicien.',
    items: [
      { t: 'PARM', n: 55, name: 'Température max des fumées (modulation)', unit: '°C', scale: 2, min: 0, max: 255, def: 110, sure: 'pal', desc: 'Au-dessus, le poêle baisse sa flamme tout seul.' },
      { t: 'PARM', n: 57, name: 'Température max des fumées (sécurité)', unit: '°C', scale: 2, min: 0, max: 255, def: 117, sure: 'pal', desc: 'Au-dessus, le poêle se met en sécurité.' },
      { t: 'PARM', n: 59, name: 'Température minimale en chauffe', unit: '°C', scale: 1, min: 50, max: 90, def: 70, sure: 'pal', desc: 'En dessous, le poêle considère que le feu s\'est éteint.' },
      { t: 'PARM', n: 56, name: 'Fin d\'extinction sous', unit: '°C', scale: 1, min: 50, max: 100, def: 70, sure: 'pal', desc: 'Température des fumées qui termine la phase d\'extinction.' },
    ],
  },
  {
    id: 'clean', icon: '🧹', title: 'Nettoyage du brasier',
    intro: 'Le poêle souffle fort régulièrement pour vider les cendres du brasier.',
    items: [
      { t: 'PARM', n: 60, name: 'Temps entre deux nettoyages', unit: 'min', scale: 1, min: 0, max: 60, def: 30, sure: 'pal', desc: 'Plus court = brasier plus propre, mais flamme interrompue plus souvent.' },
      { t: 'PARM', n: 61, name: 'Durée du nettoyage', unit: 's', scale: 1, min: 0, max: 120, def: 60, sure: 'pal', desc: 'Durée du soufflage de nettoyage.' },
      { t: 'PARM', n: 62, name: 'Force du soufflage', unit: '', scale: 1, min: 0, max: 255, def: 255, sure: 'pal', desc: 'Vitesse de l\'extracteur pendant le nettoyage.' },
    ],
  },
  {
    id: 'eco', icon: '🌿', title: 'Mode éco et maintien du feu',
    intro: 'Comportement quand la pièce a atteint la température demandée.',
    items: [
      { t: 'PARM', n: 50, name: 'Écart de rallumage en mode éco', unit: '°C', scale: 0.1, min: 5, max: 50, sure: true, desc: 'En mode éco, le poêle se rallume quand la pièce descend de cet écart sous la consigne (« Delta de rallumage » du panneau, 0,5 à 5 °C). Le mode éco lui-même s\'active sur le panneau du poêle : voir la carte « Mode éco » plus haut.' },
      { t: 'PARM', n: 102, name: 'Température de redémarrage', unit: '°C', scale: 1, min: 0, max: 255, def: 0, sure: 'pal', desc: 'Température de redémarrage en mode arrêt (0 = désactivé).' },
      { t: 'PARM', n: 87, name: 'Air de combustion en maintien du feu', unit: '', scale: 1, min: 0, max: 255, def: 160, sure: 'pal', desc: 'Vitesse de l\'extracteur quand le poêle garde juste une petite flamme.' },
      { t: 'PARM', n: 88, name: 'Granulés en maintien du feu', unit: '', scale: 1, min: 0, max: 255, def: 3, sure: false, desc: 'Réglage de la vis à granulés en maintien du feu.' },
      { t: 'PARM', n: 90, name: 'Répétitions en maintien du feu', unit: '', scale: 1, min: 0, max: 255, def: 20, sure: false, desc: 'Nombre de cycles du maintien du feu.' },
    ],
  },
  {
    id: 'maint', icon: '🛠️', title: 'Entretien, alarmes et capteurs',
    intro: 'Rappels d\'entretien et capteurs de sécurité.',
    items: [
      { t: 'PARM', n: 94, name: 'Rappel d\'entretien', unit: 'jours', scale: 1, min: 84, max: 255, def: 84, sure: 'pal', desc: 'Délai avant l\'alerte d\'entretien.' },
      { t: 'PARM', n: 78, name: 'Délai d\'alarme réservoir ouvert', unit: 's', scale: 1, min: 0, max: 255, def: 60, sure: 'pal', desc: 'Temps avant l\'alarme quand le couvercle du réservoir reste ouvert.' },
      { t: 'PARM', n: 82, name: 'Dépression minimale au démarrage', unit: '', scale: 1, min: 0, max: 255, def: 10, sure: 'pal', desc: 'Tirage minimal exigé au démarrage.' },
      { t: 'PARM', n: 83, name: 'Délai avant contrôle de la dépression', unit: 's', scale: 1, min: 0, max: 255, def: 30, sure: 'pal', desc: 'Attente avant de vérifier le tirage.' },
      { t: 'PARM', n: 89, name: 'Tolérance du capteur de dépression', unit: '%', scale: 1, min: 0, max: 255, sure: false, desc: 'Écart toléré entre dépression mesurée et cible avant alerte (selon le modèle, ce numéro peut avoir un autre rôle).' },
      { t: 'PARM', n: 98, name: 'Capteur de niveau de granulés – maximum', unit: '', scale: 1, min: 0, max: 255, sure: true, desc: 'Réglage du capteur de niveau (si le poêle en a un).' },
      { t: 'PARM', n: 99, name: 'Capteur de niveau de granulés – seuil d\'alerte', unit: '', scale: 1, min: 0, max: 255, sure: true, desc: 'Niveau sous lequel le poêle prévient que le réservoir est presque vide.' },
      { t: 'PARM', n: 100, name: 'Capteur de niveau de granulés – minimum', unit: '', scale: 1, min: 0, max: 255, sure: true, desc: 'Réglage du capteur de niveau (si le poêle en a un).' },
    ],
  },
  {
    id: 'info', icon: 'ℹ️', title: 'Informations (lecture seule)',
    intro: 'Valeurs internes, à lire uniquement.',
    items: [
      { t: 'PARM', n: 76, name: 'Configuration du poêle', ro: true, sure: true, desc: 'Code de configuration de la carte.' },
      { t: 'HPAR', n: 2, name: 'Version du logiciel du poêle', ro: true, sure: true, desc: '' },
      { t: 'HPAR', n: 3, name: 'Modèle de carte', ro: true, sure: true, desc: '' },
      { t: 'HPAR', n: 4, name: 'Version du cœur', ro: true, sure: true, desc: '' },
      { t: 'HPAR', n: 5, name: 'Date du logiciel – jour', ro: true, sure: true, desc: '' },
      { t: 'HPAR', n: 6, name: 'Date du logiciel – mois', ro: true, sure: true, desc: '' },
      { t: 'HPAR', n: 7, name: 'Date du logiciel – année', ro: true, sure: true, desc: '' },
    ],
  },
];

// Paramètres sans rôle connu : accessibles dans un dernier groupe, par numéro.
(function addUnknown() {
  const known = new Set();
  PARAM_GROUPS.forEach((g) => g.items.forEach((p) => known.add(p.t + p.n)));
  const other = { id: 'other', icon: '❔', title: 'Autres paramètres (rôle inconnu)', intro: 'Rôle non documenté. Ne les changez pas sans l\'avis d\'un technicien.', items: [] };
  for (let n = 0; n <= 105; n++) if (!known.has('PARM' + n)) other.items.push({ t: 'PARM', n, name: `Paramètre ${n}`, desc: '', scale: 1, min: 0, max: 255, unknown: true });
  for (let n = 0; n <= 110; n++) if (!known.has('HPAR' + n)) other.items.push({ t: 'HPAR', n, name: `Paramètre caché ${n}`, desc: '', scale: 1, min: 0, max: 65535, unknown: true });
  PARAM_GROUPS.push(other);
})();
