/* Aide « J'ai besoin d'aide » : problèmes possibles avec le poêle et comment y remédier.
 * Chaque question peut proposer des raccourcis :
 *   { p: 'PARM10' }            ouvre ce réglage interne (réglages avancés)
 *   { to: 'eco' | 'silent' | 'clock' | 'fan' | 'power' | 'prog' | 'info' | 'conn' }  ouvre l'endroit de l'appli
 * Le contenu est volontairement simple : on commence toujours par ce qu'on peut faire sans rien régler.
 * Sources : notices Palazzetti (fabricant du Delphine 2, gestion des alarmes), fiche ADEME poêle à granulés, retours d'utilisateurs Palazzetti.
 */
const FAQ_TIP_SETTINGS = 'Règle d\'or pour les réglages : <b>un seul changement à la fois</b>, par petits pas (1 ou 2 crans), puis observez le poêle pendant 2 ou 3 jours. Si c\'est moins bien, le bouton <b>« ↩︎ Revenir à l\'origine »</b> remet la valeur d\'avant.';

const FAQ = [
  {
    id: 'flame', icon: '🔥', title: 'La vitre et la flamme',
    items: [
      {
        id: 'glass-dirty', q: 'La vitre se salit trop vite (voile gris ou brun)',
        a: `<p>Un léger voile après quelques jours est normal. Si la vitre est sale en un ou deux jours, le feu manque d'air ou reçoit trop de granulés.</p>
<p><b>D'abord, sans rien régler :</b></p>
<ul><li>Videz et nettoyez le <b>brasier</b> (le petit panier où brûle le feu), poêle froid. Les trous doivent être bien dégagés, et le brasier bien remis à sa place, à plat.</li>
<li>Vérifiez les <b>granulés</b> : certifiés (DINplus ou ENplus A1), secs, peu de poussière au fond du sac. Des granulés humides ou de mauvaise qualité salissent beaucoup.</li>
<li>Faites tourner le poêle <b>en force 4 ou 5 au moins 30 minutes par jour</b> : un feu chaud nettoie la vitre. Un poêle qui reste toujours en force 1 s'encrasse plus vite.</li>
<li>Vérifiez que la <b>porte ferme bien</b> et que son joint n'est pas écrasé ou abîmé (une feuille de papier coincée dans la porte fermée doit résister quand on tire).</li>
<li>Si le dernier <b>ramonage</b> ou le nettoyage du conduit date de plus de 6 mois, faites-le faire.</li></ul>
<p><b>Ensuite, les réglages possibles</b>, dans cet ordre :</p>
<ol><li><b>Type de granulés → Type 3</b> (« moins de granulés ») : c'est le réglage prévu pour ça. Le poêle envoie moins de granulés et plus d'air.</li>
<li>Si ce n'est pas suffisant : <b>baisser le dosage</b> du type de granulés choisi, en force 1 (ou en force 5 si le poêle tourne surtout fort), de 2 à 4 % à la fois. C'est le réglage « Dosage des granulés du type… ».</li>
<li>Ou bien <b>augmenter un peu l'air de combustion</b> à la force la plus utilisée (5 à 10 unités de plus).</li>
<li>En dernier recours, la durée d'envoi des granulés en force 1 ou en force 5 (réglage plus brut ; les forces 2 à 4 n'ont pas de réglage connu).</li></ol>
<p>Avec le bon réglage, la flamme devient plus courte, plus jaune vif, et danse moins vers la vitre.</p>`,
        go: [{ p: 'PARM92' }, { p: 'HPAR57' }, { p: 'HPAR55' }, { p: 'PARM24' }, { p: 'PARM25' }, { p: 'PARM10' }, { p: 'PARM18' }, { to: 'power' }],
        tip: true,
      },
      {
        id: 'glass-black', q: 'La vitre est devenue noire (suie épaisse)',
        a: `<p>Une vitre noire, c'est de la suie : le feu brûle très mal. Ce n'est pas un simple réglage fin.</p>
<p><b>À faire :</b></p>
<ul><li>Éteignez le poêle et laissez-le refroidir.</li>
<li>Vérifiez le <b>brasier</b> : s'il est plein de granulés non brûlés ou d'une croûte dure, videz-le et débouchez les trous.</li>
<li>Vérifiez la <b>sortie de fumée</b> et le conduit : un conduit bouché donne une vitre noire très vite. Si le poêle a affiché une alarme « cheminée » ou « dépression », appelez le ramoneur ou le technicien.</li>
<li>Changez de <b>sac de granulés</b> si possible (humidité, mauvaise qualité).</li>
<li>Nettoyez la vitre à froid : papier journal ou chiffon humide trempé dans la cendre fine, puis rincez. Ou un produit spécial vitre de poêle.</li></ul>
<p>Si la vitre noircit de nouveau en quelques heures, <b>arrêtez le poêle</b> et faites intervenir un professionnel : le tirage ou l'extracteur de fumées peut être en cause.</p>
<p>Une fois la cause trouvée, les mêmes réglages que pour la vitre qui se salit vite peuvent aider : type de granulés, granulés envoyés, air de combustion.</p>`,
        go: [{ p: 'PARM92' }, { p: 'HPAR57' }, { p: 'PARM24' }],
        warn: true,
      },
      {
        id: 'flame-lazy', q: 'La flamme est haute, orange foncé, molle, et lèche la vitre',
        a: `<p>C'est le signe d'un <b>manque d'air</b> (ou de trop de granulés). Une bonne flamme est vive, jaune clair, avec des pointes nettes.</p>
<ul><li>Nettoyez le brasier et vérifiez qu'il est bien posé.</li>
<li>Vérifiez la porte et son joint.</li>
<li>Vérifiez que l'entrée d'air du poêle (souvent derrière, en bas) n'est pas obstruée.</li></ul>
<p><b>Réglages :</b> type de granulés → Type 3, puis si besoin un peu plus d'air de combustion à la force utilisée, ou un dosage de granulés un peu plus bas.</p>`,
        go: [{ p: 'PARM92' }, { p: 'PARM24' }, { p: 'PARM25' }, { p: 'HPAR57' }],
        tip: true,
      },
      {
        id: 'flame-blowtorch', q: 'La flamme est très vive « comme un chalumeau », ou des granulés sautent hors du brasier',
        a: `<p>Là, c'est l'inverse : <b>trop d'air</b> pour la quantité de granulés. Le poêle chauffe moins bien et consomme pour rien, et des braises peuvent tomber à côté du brasier.</p>
<p><b>Réglages :</b> remettre le type de granulés sur 1 (normal) s'il était sur 3, ou <b>baisser un peu l'air de combustion</b> à la force concernée (5 à 10 unités de moins).</p>
<p>Si cela arrive seulement après un ramonage ou par grand vent, c'est souvent passager.</p>`,
        go: [{ p: 'PARM92' }, { p: 'PARM24' }, { p: 'PARM28' }],
        tip: true,
      },
      {
        id: 'pot-overflow', q: 'Des granulés non brûlés s\'accumulent ou le brasier déborde',
        a: `<p>Le poêle envoie plus de granulés qu'il n'arrive à en brûler.</p>
<ul><li>Videz le brasier (poêle froid) et débouchez ses trous : un brasier encrassé brûle mal.</li>
<li>Vérifiez la qualité des granulés (granulés longs, durs ou humides brûlent moins vite).</li></ul>
<p><b>Réglages :</b> type de granulés → Type 3, puis si besoin <b>un dosage un peu plus bas</b> (2 à 4 %) à la force la plus utilisée. Vous pouvez aussi rapprocher les <b>nettoyages automatiques du brasier</b> (temps entre deux nettoyages plus court).</p>
<p>⚠️ Ne rallumez jamais le poêle avec un brasier plein de granulés : videz-le d'abord.</p>`,
        go: [{ p: 'PARM92' }, { p: 'HPAR57' }, { p: 'HPAR55' }, { p: 'PARM60' }],
        tip: true,
      },
      {
        id: 'clinker', q: 'Il se forme une croûte dure (mâchefer) dans le brasier',
        a: `<p>Le mâchefer vient surtout des <b>granulés</b> : certains contiennent trop d'écorce ou de minéraux. Changez de marque en priorité (choisissez ENplus A1 ou DINplus).</p>
<p>Grattez la croûte poêle froid. Si besoin, rapprochez les <b>nettoyages automatiques du brasier</b> ou choisissez le type de granulés 3, qui augmente l'air.</p>`,
        go: [{ p: 'PARM60' }, { p: 'PARM92' }],
      },
      {
        id: 'ash', q: 'Il y a beaucoup de cendres',
        a: `<p>La quantité de cendres dépend presque uniquement des <b>granulés</b>. De bons granulés laissent très peu de cendres (moins de 0,7 %). Si le bac se remplit en 2 ou 3 jours, essayez une autre marque.</p>
<p>Videz le cendrier régulièrement, poêle froid (cendres dans un seau en métal : elles peuvent rester chaudes longtemps).</p>`,
      },
      {
        id: 'black-smoke', q: 'De la fumée noire ou épaisse sort de la cheminée',
        a: `<p>Au démarrage, un peu de fumée est normale pendant quelques minutes. En pleine chauffe, une fumée noire signifie que le feu manque d'air.</p>
<p>Mêmes causes et mêmes réglages que la flamme orange et molle : brasier propre, joint de porte, type de granulés 3, un peu plus d'air de combustion. Si cela continue, faites vérifier le conduit.</p>`,
        go: [{ p: 'PARM92' }, { p: 'PARM24' }],
      },
    ],
  },
  {
    id: 'heat', icon: '🌡️', title: 'Il fait trop froid ou trop chaud',
    items: [
      {
        id: 'not-warm', q: 'Le poêle ne chauffe pas assez',
        a: `<ul><li>Regardez la <b>température demandée</b> sur l'écran « Mon poêle » : est-elle assez haute ?</li>
<li>Regardez la <b>force du feu</b> : en force 1 ou 2, le poêle chauffe doucement. Montez à 4 ou 5 pour chauffer plus vite.</li>
<li>Si le poêle est <b>en veille éco</b>, c'est qu'il pense qu'il fait assez chaud : sa sonde est peut-être placée dans un endroit chaud (voir « La température affichée n'est pas la bonne »).</li>
<li>Vérifiez la <b>ventilation</b> : sur « Arrêt » ou 1, l'air chaud reste dans le poêle.</li>
<li>Un poêle <b>encrassé</b> (brasier, échangeur, conduit) chauffe moins. Pensez à l'entretien.</li>
<li>Des <b>granulés de mauvaise qualité</b> chauffent moins.</li></ul>
<p>Si tout est bon mais qu'il fait toujours froid, le type de granulés 2 (« plus de granulés ») ou un dosage un peu plus haut donne un peu plus de chaleur, à condition que la vitre reste propre.</p>`,
        go: [{ to: 'power' }, { to: 'fan' }, { p: 'PARM92' }, { p: 'HPAR57' }],
      },
      {
        id: 'too-warm', q: 'Il fait trop chaud',
        a: `<p>Baissez la <b>température demandée</b> (bouton −) ou la <b>force du feu</b>. Si le mode éco est activé, le poêle s'éteindra tout seul une fois la pièce chaude, puis se rallumera quand elle refroidira.</p>
<p>S'il fait trop chaud le matin ou le soir, regardez la <b>programmation</b> : un programme a peut-être une température trop élevée.</p>`,
        go: [{ to: 'power' }, { to: 'prog' }, { to: 'eco' }],
      },
      {
        id: 'probe', q: 'La température affichée n\'est pas la même que mon thermomètre',
        a: `<p>Le poêle mesure la température avec sa propre sonde, souvent placée derrière lui ou sous lui. Elle peut lire 1 ou 2 °C de plus ou de moins qu'un thermomètre au milieu de la pièce.</p>
<p>Le plus simple : <b>régler la température demandée en conséquence</b> (par exemple 21 au lieu de 20). Vous pouvez aussi demander au technicien de déplacer la sonde ou d'en installer une plus loin du poêle.</p>`,
      },
      {
        id: 'stops-alone', q: 'Le poêle s\'éteint tout seul',
        a: `<p>Le plus souvent, c'est <b>normal</b>. Regardez l'encadré <b>Automatique</b> sur l'écran « Mon poêle », il donne la raison :</p>
<ul><li><b>Mode éco</b> : la pièce a atteint la température demandée, le poêle se met en veille et se rallumera tout seul.</li>
<li><b>Programmation</b> : une plage horaire vient de se terminer.</li>
<li><b>Minuteur</b> : une extinction avait été demandée.</li></ul>
<p>Si l'écran affiche une <b>alarme</b> (bandeau rouge), voyez la rubrique « Alarmes » plus bas. Une cause fréquente : le réservoir à granulés est vide.</p>`,
        go: [{ to: 'eco' }, { to: 'prog' }],
      },
      {
        id: 'starts-alone', q: 'Le poêle s\'allume tout seul',
        a: `<p>C'est la <b>programmation</b>, le <b>minuteur</b> ou le <b>mode éco</b> (rallumage quand la pièce a refroidi). L'encadré <b>Automatique</b> sur l'écran « Mon poêle » dit lequel. Pour l'empêcher, désactivez la programmation dans l'onglet « Programmes ».</p>`,
        go: [{ to: 'prog' }, { to: 'eco' }],
      },
      {
        id: 'auto-power', q: 'La force du feu change toute seule / Comment laisser le poêle la régler',
        a: `<p>C'est le <b>réglage automatique</b>. Le poêle choisit alors seul la force du feu et la ventilation selon la température de la pièce : il chauffe fort quand il fait froid, puis doucement en approchant de la température demandée. C'est le mode le plus simple et le plus économe.</p>
<p>Sur l'écran « Mon poêle », carte <b>Force du feu</b> : touchez <b>Automatique</b> pour l'activer. Pour choisir vous-même, touchez une flamme : le poêle repasse en réglage manuel. Sur le poêle, ce réglage s'appelle « Auto » dans le menu Ventilation.</p>`,
        go: [{ to: 'power' }, { to: 'fan' }],
      },
      {
        id: 'short-cycles', q: 'Le poêle s\'allume et s\'éteint trop souvent',
        a: `<p>Avec le mode éco, le poêle s'éteint quand il fait assez chaud et se rallume quand la température a baissé d'un certain <b>écart</b>. Si cet écart est petit (0,5 °C), le poêle redémarre très souvent, ce qui use la résistance d'allumage et salit la vitre.</p>
<p><b>Réglage :</b> augmentez l'<b>écart de rallumage</b> (1,5 à 2 °C est un bon compromis). Vous pouvez aussi baisser la force du feu : le poêle atteint la température plus doucement et s'arrête moins.</p>`,
        go: [{ to: 'eco' }, { to: 'power' }],
      },
      {
        id: 'pellet-use', q: 'Le poêle consomme trop de granulés',
        a: `<ul><li>Chaque degré en moins fait économiser environ 7 % : 19 à 20 °C suffisent souvent dans les pièces de vie.</li>
<li>Utilisez la <b>programmation</b> pour ne pas chauffer la nuit ou quand la maison est vide.</li>
<li>Un poêle <b>encrassé</b> ou des granulés de mauvaise qualité consomment plus.</li>
<li>Vérifiez les fuites de chaleur (fenêtres, portes) : le poêle compense.</li></ul>
<p>La quantité totale de granulés brûlés est dans l'onglet « Infos ».</p>`,
        go: [{ to: 'prog' }, { to: 'info' }],
      },
    ],
  },
  {
    id: 'start', icon: '🚦', title: 'Allumage et extinction',
    items: [
      {
        id: 'no-start', q: 'Le poêle ne s\'allume pas',
        a: `<ul><li>Le <b>réservoir</b> contient-il des granulés ?</li>
<li>Le <b>brasier</b> est-il propre, vide et bien en place ? Un brasier sale ou mal posé empêche l'allumage.</li>
<li>La <b>porte</b> et le couvercle du réservoir sont-ils bien fermés ?</li>
<li>Le poêle est-il en <b>alarme</b> (bandeau rouge) ? Il faut d'abord réinitialiser l'alarme.</li>
<li>Le poêle vient-il de s'éteindre ? Il doit d'abord <b>refroidir</b> (quelques minutes à un quart d'heure).</li></ul>
<p>Si l'allumage échoue plusieurs fois de suite alors que tout est propre, la <b>résistance d'allumage</b> est peut-être usée : appelez le technicien.</p>`,
      },
      {
        id: 'slow-start', q: 'L\'allumage est très long ou rate une fois sur deux',
        a: `<p>Causes habituelles : brasier encrassé, granulés humides, résistance d'allumage fatiguée, ou tirage trop fort par grand vent.</p>
<p><b>Réglages possibles</b> (à faire avec prudence) : un peu plus de <b>granulés envoyés pendant le préchauffage</b>, ou un <b>préchauffage un peu plus long</b>. Ne mettez pas trop de granulés : un brasier trop plein au démarrage fume beaucoup.</p>`,
        go: [{ p: 'PARM4' }, { p: 'PARM70' }, { p: 'PARM0' }],
        tip: true,
      },
      {
        id: 'smoke-start', q: 'Beaucoup de fumée dans le foyer au démarrage',
        a: `<p>Un peu de fumée blanche pendant les premières minutes est normale. Si le foyer se remplit de fumée épaisse, il y a trop de granulés avant que la flamme prenne.</p>
<p>Videz bien le brasier avant chaque allumage. <b>Réglage :</b> un peu moins de granulés pendant le préchauffage.</p>
<p>⚠️ Si une flamme apparaît brusquement dans un foyer plein de fumée (petite « explosion » ou bruit sourd), arrêtez le poêle et appelez le technicien.</p>`,
        go: [{ p: 'PARM4' }, { p: 'PARM6' }],
      },
      {
        id: 'long-stop', q: 'Après l\'extinction, le ventilateur continue de tourner',
        a: `<p>C'est <b>normal</b> : le poêle évacue la chaleur et les fumées restantes pour se refroidir en sécurité. Cela peut durer de 10 à 30 minutes. Ne débranchez jamais le poêle pendant ce temps.</p>`,
      },
      {
        id: 'cant-restart', q: 'Je n\'arrive pas à rallumer le poêle juste après l\'avoir éteint',
        a: `<p>C'est <b>normal</b> : le poêle doit finir de refroidir avant de redémarrer. L'appli l'indique (« Le poêle refroidit »). Patientez quelques minutes puis réessayez.</p>`,
      },
      {
        id: 'cleaning', q: 'Le poêle souffle fort de temps en temps',
        a: `<p>C'est le <b>nettoyage automatique du brasier</b> : le poêle souffle fort quelques secondes pour chasser les cendres. L'appli affiche alors « Le poêle nettoie son brasier ». C'est normal.</p>
<p>Si cela vous gêne, l'écart entre deux nettoyages peut être allongé, mais le brasier s'encrassera plus vite.</p>`,
        go: [{ p: 'PARM60' }, { p: 'PARM61' }],
      },
    ],
  },
  {
    id: 'alarm', icon: '🚨', title: 'Alarmes (bandeau rouge)',
    intro: 'Quand le poêle se met en alarme, il s\'éteint par sécurité. Une fois la cause réglée, appuyez sur « Réinitialiser l\'alarme » dans le bandeau rouge, puis rallumez. Si la même alarme revient plusieurs fois, appelez le technicien.',
    items: [
      {
        id: 'a253', codes: [253], q: 'Alarme « Plus de granulés »',
        a: `<p>Le réservoir est vide (ou les granulés ne descendent plus). Remplissez le réservoir, vérifiez qu'aucun corps étranger (morceau de sac, bout de bois) ne bloque la vis, <b>videz le brasier</b>, réinitialisez l'alarme puis rallumez.</p>
<p>Astuce : remplissez avant que le réservoir soit vide, et videz de temps en temps la poussière du fond.</p>`,
      },
      {
        id: 'a240', codes: [240], q: 'Alarme « Erreur de feu » (allumage raté ou feu éteint)',
        a: `<p>Le poêle n'a pas réussi à allumer le feu, ou le feu s'est éteint en route.</p>
<ul><li>Réservoir vide ? Remplissez.</li>
<li>Brasier sale, plein ou mal posé ? Videz-le poêle froid, débouchez les trous, remettez-le bien à plat.</li>
<li>Granulés humides ? Changez de sac.</li></ul>
<p>Réinitialisez l'alarme puis rallumez. Si cela se répète, voyez « L'allumage est très long ou rate » ou appelez le technicien (résistance d'allumage).</p>`,
        go: [{ p: 'PARM4' }, { p: 'PARM70' }],
      },
      {
        id: 'a241', codes: [241, 248], q: 'Alarme « Cheminée » ou « Dépression »',
        a: `<p>Le poêle détecte que les fumées sortent mal : conduit encrassé ou bouché, nid d'oiseau, vent très fort, porte ou cendrier mal fermé, ou tuyau du capteur bouché.</p>
<ul><li>Vérifiez la porte et le cendrier.</li>
<li>Nettoyez le brasier et l'intérieur du poêle.</li>
<li>Si le ramonage date de plus de 6 mois, faites-le faire.</li></ul>
<p>⚠️ Ne forcez pas le redémarrage plusieurs fois de suite : si l'alarme revient, appelez le ramoneur ou le technicien.</p>`,
        warn: true,
      },
      {
        id: 'a239', codes: [239, 247], q: 'Alarme « Porte » ou « Porte ouverte »',
        a: `<p>La porte du foyer, le cendrier ou le couvercle du réservoir est ouvert ou mal fermé. Refermez bien, puis réinitialisez l'alarme. Si la porte est bien fermée et que l'alarme revient, le contact de porte est peut-être déréglé : technicien.</p>`,
      },
      {
        id: 'a243', codes: [243], q: 'Alarme « Grille » (brasier ou grille bloqué)',
        a: `<p>Le système de nettoyage du brasier est bloqué, souvent par du mâchefer ou un corps étranger. Poêle froid : videz et nettoyez le brasier et la grille, puis réinitialisez l'alarme. Si cela recommence, appelez le technicien.</p>`,
      },
      {
        id: 'asondes', codes: [244, 245, 246, 249, 250], q: 'Alarme « Sonde » (NTC1, NTC2, NTC3, TC1, TC2)',
        a: `<p>Une sonde de température ne répond plus ou est débranchée. Il n'y a rien à régler soi-même : réinitialisez l'alarme une fois. Si elle revient, <b>appelez le technicien</b>.</p>`,
      },
      {
        id: 'a252', codes: [252], q: 'Alarme « Gaz » ou surchauffe',
        a: `<p>Le poêle a détecté une température de fumées trop élevée ou un problème de sécurité. Laissez-le refroidir complètement. Vérifiez que rien ne bouche les sorties d'air chaud. Si l'alarme revient, <b>appelez le technicien</b>.</p>
<p>⚠️ Ne modifiez jamais les réglages de températures de sécurité pour faire disparaître une alarme.</p>`,
        warn: true,
      },
      {
        id: 'a254', codes: [254], q: 'Alarme « Erreur de configuration »',
        a: `<p>La carte électronique du poêle a un problème de réglage. Seul le technicien peut le corriger. Si un réglage avancé vient d'être modifié, remettez-le à l'origine.</p>`,
      },
      {
        id: 'a-repeat', q: 'Une alarme revient sans arrêt',
        a: `<p>Ne réinitialisez pas l'alarme encore et encore : le poêle vous signale un vrai problème. Notez le nom de l'alarme (il est aussi dans l'onglet « Infos ») et appelez le technicien.</p>`,
        go: [{ to: 'info' }],
      },
    ],
  },
  {
    id: 'safety', icon: '⚠️', title: 'Odeurs, fumée et bruits',
    items: [
      {
        id: 'smoke-room', q: 'Odeur de fumée ou fumée dans la pièce',
        a: `<p><b>Sécurité d'abord :</b></p>
<ol><li><b>Éteignez le poêle</b> (sans le débrancher : son ventilateur doit continuer à évacuer les fumées).</li>
<li><b>Aérez</b> grand la pièce.</li>
<li>Si quelqu'un a mal à la tête, des nausées ou des vertiges : <b>sortez</b> et appelez le <b>15</b> ou le <b>112</b> (risque de monoxyde de carbone).</li></ol>
<p>Ne rallumez pas avant qu'un professionnel ait vérifié le conduit et les joints. Un <b>détecteur de monoxyde de carbone</b> près du poêle est vivement conseillé.</p>`,
        warn: true,
      },
      {
        id: 'paint-smell', q: 'Odeur de peinture ou de chaud',
        a: `<p>Lors des <b>premières chauffes</b> (poêle neuf ou après l'été), la peinture et la poussière brûlent : odeur et légère fumée sont normales pendant quelques heures. Aérez et faites chauffer en force élevée.</p>
<p>Si l'odeur persiste plusieurs jours ou sent le plastique brûlé, éteignez et appelez le technicien.</p>`,
      },
      {
        id: 'fan-noise', q: 'Le ventilateur est trop bruyant',
        a: `<ul><li>Activez le <b>mode silencieux</b> (onglet Réglages), surtout pour la nuit.</li>
<li>Baissez la <b>ventilation</b> sur l'écran « Mon poêle » (1 ou 2), ou mettez-la sur « Auto ».</li>
<li>Un ventilateur qui siffle ou frotte est sans doute encrassé : un nettoyage par le technicien règle souvent le problème.</li></ul>
<p><b>Réglage avancé :</b> on peut baisser un peu la vitesse de ventilation pour chaque force du feu.</p>`,
        go: [{ to: 'silent' }, { to: 'fan' }, { p: 'PARM34' }, { p: 'PARM35' }],
      },
      {
        id: 'clicks', q: 'Des petits claquements métalliques',
        a: `<p>C'est le métal qui se dilate en chauffant et se contracte en refroidissant. C'est <b>normal</b>, surtout à l'allumage et à l'extinction.</p>`,
      },
      {
        id: 'auger-noise', q: 'Un grincement ou un « tac tac » qui vient du réservoir',
        a: `<p>La vis qui amène les granulés tourne par à-coups : un petit bruit régulier est normal. Un grincement fort vient souvent de la <b>poussière</b> au fond du réservoir ou d'un granulé coincé.</p>
<p>Laissez le réservoir se vider presque entièrement, aspirez la poussière du fond (poêle éteint et débranché), puis remplissez. Si le bruit continue, technicien.</p>`,
      },
    ],
  },
  {
    id: 'care', icon: '🧽', title: 'Granulés et entretien',
    items: [
      {
        id: 'pellets', q: 'Quels granulés choisir ?',
        a: `<ul><li>Choisissez des granulés <b>certifiés ENplus A1 ou DINplus</b>.</li>
<li>Stockez les sacs <b>au sec</b>, surélevés, à l'abri de l'humidité.</li>
<li>Un sac qui contient beaucoup de poussière ou de granulés cassés salit le poêle.</li>
<li>Quand vous changez de marque, surveillez la vitre et le brasier quelques jours : le réglage « type de granulés » permet d'adapter le poêle.</li></ul>`,
        go: [{ p: 'PARM92' }],
      },
      {
        id: 'cleaning-plan', q: 'Que faut-il nettoyer, et quand ?',
        a: `<ul><li><b>Tous les jours ou tous les 2 jours</b> (poêle froid) : vider le brasier et dégager ses trous.</li>
<li><b>Chaque semaine</b> : vider le cendrier, aspirer le foyer avec un aspirateur à cendres, nettoyer la vitre.</li>
<li><b>Chaque mois</b> : nettoyer l'échangeur (les tiges ou le racloir s'il y en a) et le dessous du foyer.</li>
<li><b>Chaque année</b> : entretien complet par un technicien.</li>
<li><b>Ramonage</b> : <b>2 fois par an</b>, dont une pendant la saison de chauffe. C'est obligatoire et demandé par l'assurance.</li></ul>`,
      },
      {
        id: 'clean-glass', q: 'Comment nettoyer la vitre ?',
        a: `<p>Toujours <b>poêle froid</b>. Prenez un papier journal ou un chiffon humide, trempez-le dans la cendre fine, frottez, puis essuyez avec un chiffon propre. Ou utilisez un produit spécial vitre de poêle. Évitez les éponges qui rayent et ne mouillez jamais le joint.</p>`,
      },
      {
        id: 'maint-msg', q: 'Le poêle affiche un message d\'entretien',
        a: `<p>Le poêle compte ses heures de fonctionnement et rappelle quand l'entretien annuel est dû. Appelez votre technicien : c'est lui qui remet le compteur à zéro. Le temps depuis le dernier entretien est dans l'onglet « Infos ».</p>`,
        go: [{ to: 'info' }],
      },
      {
        id: 'power-cut', q: 'Après une coupure de courant',
        a: `<p>Si le poêle était allumé, il fait en général un cycle d'extinction puis redémarre ou reste éteint selon le modèle. Laissez-le faire. Si l'heure du poêle est fausse ensuite, mettez-la à l'heure depuis l'onglet Réglages (sinon la programmation se décale).</p>`,
        go: [{ to: 'clock' }],
      },
    ],
  },
  {
    id: 'app', icon: '📱', title: 'L\'application',
    items: [
      {
        id: 'unreachable', q: '« Poêle injoignable » ou « Hors ligne »',
        a: `<ul><li><b>Hors ligne</b> : votre téléphone n'a pas Internet. Vérifiez le Wi-Fi ou la 4G.</li>
<li><b>Poêle injoignable</b> : le petit boîtier WPala du poêle n'est pas connecté. Vérifiez que le poêle est bien branché au secteur et que la <b>box Internet</b> de la maison est allumée. Débrancher puis rebrancher la box règle souvent le problème.</li></ul>
<p>L'application réessaie toute seule. Touchez la pastille en haut à droite pour voir l'état de la connexion.</p>`,
        go: [{ to: 'conn' }],
      },
      {
        id: 'denied', q: '« Accès refusé »',
        a: `<p>Les informations de connexion ne sont plus bonnes (le compte du serveur a peut-être expiré). Demandez un <b>nouveau code de connexion</b> à la personne qui a installé l'application. Copiez-le, puis touchez <b>« Modifier la connexion »</b> sur l'écran de chargement (ou, dans Réglages, <b>« Coller un nouveau code »</b>) et touchez « Coller le code reçu ».</p>`,
      },
      {
        id: 'prog-wrong', q: 'La programmation ne se déclenche pas à la bonne heure',
        a: `<ul><li>Vérifiez que la programmation est <b>activée</b> (onglet Programmes).</li>
<li>Vérifiez l'<b>heure du poêle</b> (onglet Réglages) : après une coupure de courant ou un changement d'heure, elle peut être fausse.</li>
<li>Vérifiez les plages du jour : une fin à 00:00 veut dire minuit.</li></ul>`,
        go: [{ to: 'prog' }, { to: 'clock' }],
      },
      {
        id: 'nothing', q: 'J\'appuie sur un bouton et rien ne se passe',
        a: `<p>Chaque changement demande d'abord une <b>confirmation</b> (« Oui » / « Non »). Si la fenêtre ne s'affiche pas, regardez la pastille en haut : sans connexion, l'appli ne peut rien envoyer. Le poêle met aussi quelques secondes à répondre.</p>`,
      },
      {
        id: 'install', q: 'Comment mettre l\'application sur l\'écran d\'accueil ?',
        a: `<p><b>Appli Android (fichier APK)</b> : l'icône 🔥 Mon Poêle est ajoutée toute seule à l'installation. Si elle n'apparaît pas sur l'écran d'accueil, ouvrez la liste de toutes les applis, faites un appui long sur Mon Poêle, puis « Ajouter à l'écran d'accueil ».</p>
<p><b>Version web</b> : sur Android (Chrome), menu ⋮ puis « Ajouter à l'écran d'accueil ». Sur iPhone (Safari), bouton Partager puis « Sur l'écran d'accueil ».</p>`,
      },
    ],
  },
];
