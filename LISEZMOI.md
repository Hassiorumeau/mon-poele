# Mon Poêle : guide d'installation

Application pour téléphone (iPhone et Android) qui pilote un poêle Fumis (Palazzetti, Jotul, Godin…) équipé d'un module **WPalaControl**, sans Home Assistant. Elle fonctionne à la maison comme à l'extérieur.

## Comment ça marche

```
Téléphone ──(Internet, chiffré)──► serveur MQTT flespi.io ◄──(Internet)── module WPalaControl ── poêle
```

Le module ne sait pas parler directement à une page web : il n'a pas d'en-têtes CORS et son MQTT ne gère pas le TLS. L'application et le module passent donc par un petit serveur MQTT gratuit sur Internet (flespi.io). Il n'y a rien à ouvrir sur la box de la maison.

L'application envoie au module les mêmes commandes que son API HTTP (`GET ALLS`, `SET SETP 21`, `CMD ON`…) sur le sujet `<nom>/cmd` et lit les réponses sur `<nom>/result`. Ça marche quel que soit le « MQTT Type » choisi dans le module.

## 1. Créer le serveur MQTT (5 min, une seule fois)

1. Créez un compte gratuit sur <https://flespi.io>.
2. Menu **Tokens** : créez un jeton (token) de type ACL avec une seule règle : service **MQTT**, sujet `WpalaControl/#`, droits **publish** et **subscribe**. Laissez l'accès REST refusé (REST DENIED) : l'application et le module n'en ont pas besoin. Durée : mettez le **TTL** le plus long possible (par exemple 1 an, soit 31536000 secondes) et laissez **expire** vide. flespi n'accepte pas de jeton sans limite, mais le TTL repart à zéro à chaque utilisation.
3. Copiez le jeton : il fait 64 caractères.

> Le compte gratuit flespi est supprimé après deux mois d'inactivité. Connectez-vous à flespi.io une fois par mois (voir la partie 6).

## 2. Régler le module WPalaControl du poêle

Sur la page du module (<http://wpalacontrol.local>), allez dans **Settings → Home Automation** :

| Champ | Valeur |
| --- | --- |
| Type | MQTT |
| Hostname | `mqtt.flespi.io` |
| Port | `1883` |
| Username | le numéro (ID) du jeton flespi, affiché après le # sur sa page, à écrire sans le # |
| Password | le jeton flespi (64 caractères) |
| Base Topic | `WpalaControl` (exactement, voir l'encadré ci-dessous) |
| Home Assistant Discovery | désactivé (inutile ici) |

> **Majuscules : le nom doit être identique partout.** MQTT fait la différence entre majuscules et minuscules : `WpalaControl` (p minuscule) et `WPalaControl` sont deux noms différents. Écrivez `WpalaControl` à l'identique à trois endroits : la règle ACL du jeton flespi (`WpalaControl/#`), le champ **Base Topic** du module et le champ **Nom du module** de l'application (c'est la valeur par défaut). Si le jeton refuse le nom, l'application affiche « Nom du module refusé » au démarrage. Si seul le module est mal écrit, l'application se connecte mais le poêle ne répond jamais.

Cliquez sur **Save & apply**. La page d'accueil du module doit indiquer que MQTT est connecté. Si elle affiche « Bad Credentials », le Username n'est pas le numéro du jeton ou le jeton est mal collé : quand le jeton est dans Password, flespi refuse tout autre Username.

Dans **Settings → WiFi**, laissez **Static IP** désactivé.

Le module se connecte sans TLS : le jeton passe en clair entre la maison et flespi. Le risque est faible, et la règle ACL limite ce que ce jeton peut faire.

Pensez à faire la **mise à jour du firmware** du module (page *Firmware*). Le minuteur et la programmation « module » demandent une version récente. Avec un vieux firmware, l'application utilise seulement la programmation du poêle.

## 3. Installer l'appli Android (APK, sans hébergement)

L'appli est livrée en fichier **`MonPoele.apk`**. Toutes les pages sont dans le fichier : rien à mettre en ligne. Elle fonctionne sur Android 5 et plus (pas sur iPhone).

1. Envoyez `MonPoele.apk` sur le téléphone (WhatsApp, mail, câble USB ou Google Drive).
2. Sur le téléphone, ouvrez le fichier. Android demande d'**autoriser l'installation d'applis inconnues** pour l'appli qui l'ouvre (Fichiers, Chrome, WhatsApp…) : acceptez.
3. Si Play Protect affiche « Appli inconnue » ou « Appli non vérifiée », touchez **Plus de détails → Installer quand même**. C'est normal pour une appli qui ne vient pas du Play Store.
4. L'icône 🔥 **Mon Poêle** apparaît sur l'écran d'accueil.

**Installer une nouvelle version de l'APK** (rare, seulement si la partie Android change) : installez le nouvel APK par-dessus l'ancien, sans désinstaller. La connexion et les réglages sont gardés. Android demande toujours une confirmation pour un APK qui ne vient pas du Play Store : c'est la seule chose qui ne peut pas se faire à distance. Chaque APK doit être signé avec la même clé (`android/keystore.jks`, mot de passe dans `android/keystore.pass`) : ces deux fichiers ne sont pas dans le dépôt, gardez-les en lieu sûr et ne les partagez pas.

## 4. Première connexion (saisie à la main, une seule fois)

Au premier lancement, l'écran « Bienvenue » affiche directement les champs :

- Adresse du serveur : `wss://mqtt.flespi.io` (déjà rempli)
- Identifiant : le jeton flespi (64 caractères)
- Mot de passe : vide
- Nom du module : `WpalaControl` (déjà rempli, majuscules comprises)

Touchez **Se connecter** : « Enregistré sur le téléphone » s'affiche, puis l'appli s'ouvre dès que le poêle répond.

**Ce qui est enregistré, et où :** les informations de connexion et les choix faits dans l'appli (ventilation préférée, valeurs d'origine des réglages) sont gardés dans l'appli **et** en double dans la mémoire d'Android. Ils restent après un redémarrage du téléphone, une coupure de courant ou une mise à jour. Si Android efface les données de la page, l'appli les remet toute seule au démarrage. Ils ne sont perdus que si l'appli est désinstallée ou si l'on touche « Effacer les données » dans les paramètres Android.

Pour changer plus tard de jeton ou de serveur : **Réglages → Afficher les réglages avancés → 📡 Connexion**.

Le « code de connexion » (`monpoele:setup=…`) reste disponible si besoin (Réglages → Envoyer / Copier le code, et « J'ai reçu un code de connexion » au premier lancement), mais il n'est pas nécessaire.

Pour découvrir l'appli sans poêle : touchez **Essayer en mode démo** au premier lancement.

## 5. Mises à jour automatiques (GitHub)

Les pages de l'appli (écrans, textes, aide, réglages) se mettent à jour **toutes seules** depuis ce dépôt : <https://github.com/Hassiorumeau/mon-poele>, dossier `mise-a-jour/`. Il n'y a **rien à saisir sur le téléphone** : l'adresse est inscrite dans l'APK (l'APK d'essai 1.7 est gardé dans `anciens-apk/`).

Le dépôt doit rester **public** et garder son nom et sa branche `main` : l'appli le lit sans mot de passe.

**Comment ça se passe sur le téléphone :**
- La mise à jour se fait **uniquement au lancement de l'appli**, avant l'écran « Chargement en cours… ». L'appli lit `mise-a-jour/version.json` sur GitHub.
- S'il y a une nouvelle version, l'écran affiche **« Mise à jour en cours… »** avec une barre de progression en %, puis « Mise à jour terminée ✓ », et l'appli démarre directement sur la nouvelle version. Chaque fichier est vérifié par son empreinte : un fichier abîmé ou incomplet est refusé.
- S'il n'y a rien de nouveau, ou si le serveur est injoignable (GitHub en panne, pas d'Internet), l'appli démarre normalement, sans barre. Si le téléchargement échoue en cours de route, un message le dit et l'appli démarre avec la version actuelle.
- Une appli restée ouverte en arrière-plan plus d'une heure refait ce lancement complet quand on y revient.
- **Sécurité :** si la nouvelle version ne démarre pas dans les 25 secondes, l'appli revient toute seule à la version précédente et ne retélécharge pas la version défectueuse.
- Dans Réglages → 🔄 Mises à jour, « Vérifier maintenant » dit seulement si une version est disponible. Le bouton « Mettre à jour maintenant » relance l'appli pour l'installer tout de suite.
- Le dépôt ne contient aucun mot de passe : le jeton flespi reste seulement sur le téléphone, et la clé de signature de l'APK n'est pas dans le dépôt.
- GitHub garde les fichiers en cache environ 5 minutes : une nouvelle version peut mettre ce temps à être visible.

**Ce qui ne peut pas se mettre à jour tout seul :** la partie Android elle-même (l'APK). Android impose une confirmation sur le téléphone pour installer un APK hors Play Store. Cette partie est volontairement minuscule (elle affiche les pages et gère les mises à jour) : elle ne devrait presque jamais changer.

**Publier une mise à jour :**
1. `android/make-update.sh <numéro> <nom>` (par exemple `./make-update.sh 15 1.0.1`) écrit `mise-a-jour/version.json` et `mise-a-jour/v15/`. Le numéro doit toujours augmenter : c'est lui que les téléphones comparent, jamais le nom. La version officielle 1.0.0 porte le n° 14 ; les noms 1.7 à 1.8.2 (n° 8 à 13) sont les versions d'essai d'avant.
   Avant, ajouter dans `NEWS` (`app.js`) la ligne du nouveau numéro : 1 à 3 phrases courtes et simples. Elles s'affichent une seule fois sur chaque téléphone après la mise à jour. Le contrôle échoue si elles manquent.
2. `tests/verifier.sh` contrôle le code, les empreintes, l'absence de données personnelles, tous les écrans en mode démo et la mise à jour depuis la version précédente. **Ne rien pousser s'il n'affiche pas « TOUT EST BON ».**
3. Commit, puis push sur `main`.

**Revenir en arrière :** `android/retour.sh <numéro>` (par exemple `./retour.sh 9`) republie l'ancienne version sous un nouveau numéro, car les téléphones n'acceptent qu'un numéro plus grand. Refaire ensuite les étapes 2 et 3. Les téléphones reprennent l'ancienne version au lancement suivant. Les 5 dernières versions sont gardées dans `mise-a-jour/`, et toutes restent dans l'historique Git. Ce retour concerne les pages de l'appli, pas la partie Android (l'APK).

## 6. Pour ne pas avoir à y revenir

- **Module WPala :** les réglages sont enregistrés dans le module au moment de **Save & apply**, et gardés après une coupure de courant. Pour vérifier, débranchez le poêle, éteint et froid, 3 minutes (flespi met environ 1 min 30 à s'en apercevoir) puis rebranchez-le : l'appli doit se reconnecter seule en moins de 2 minutes.
- **Compte flespi :** le jeton doit avoir un TTL long et pas de date « expire » (voir la partie 1). Attention, flespi supprime un compte gratuit après **deux mois d'inactivité**, sans préciser si les messages du poêle comptent comme activité. Par prudence, connectez-vous au site flespi.io une fois par mois (un rappel dans votre agenda suffit). C'est le seul entretien régulier. Si le compte était supprimé, il faudrait recréer un jeton et le saisir dans le module et dans l'appli.
- **Téléphone :** ne désinstallez pas l'appli et n'effacez pas ses données. Le reste (redémarrage, mise à jour d'Android, coupure de courant) ne change rien.

**Fabriquer l'APK soi-même** (si besoin) : le dossier `android/` contient le code Android (une WebView qui affiche les pages et gère les mises à jour) et `build.sh`, qui utilise les outils Android de Debian ou Ubuntu (`aapt`, `dx`, `zipalign`, `apksigner`, `android-sdk-platform-23`). La clé de signature n'est pas dans le dépôt : indiquez son dossier avec `KEYS=/chemin ./build.sh`. Pensez à augmenter `versionCode` dans `AndroidManifest.xml`.

**Version web (facultatif) :** les mêmes fichiers peuvent aussi être ouverts dans un navigateur depuis une adresse https (pour un iPhone par exemple). Les mises à jour automatiques et la copie des réglages dans Android n'existent que dans l'APK.

## Ce que fait l'application

- **Compatible avec l'écran du poêle** : l'appli relit le poêle toutes les 10 secondes. Un changement fait directement sur le poêle (température, force du feu, ventilation, allumage ou extinction, mode éco) apparaît tout seul dans l'appli. Les réglages avancés et la programmation affichés sont relus toutes les 30 secondes. Avant chaque envoi, l'appli relit la valeur du poêle : si quelqu'un l'a changée sur le poêle entre-temps, elle n'écrase rien, affiche la nouvelle valeur et demande de refaire le réglage. Une programmation en cours de modification dans l'appli n'est jamais remplacée sous les doigts.

- **Écran de chargement** : à l'ouverture, l'application n'affiche rien tant que les infos du poêle ne sont pas lues. Les messages évoluent avec le temps : « Chargement en cours… », puis après 6 s « Le chargement met un peu plus de temps que prévu… », après 15 s « Le chargement est anormalement long… », et après 30 s « Le chargement n'a pas réussi. » avec la raison (pas d'Internet, boîtier débranché, accès refusé), un bouton Réessayer et un lien pour modifier la connexion. Si le poêle répond plus tard, l'application s'ouvre toute seule.
- **À propos** (bas des Réglages) : version, crédit et mentions légales (à relire si l'appli contacte un nouveau service).
- **📋 Bilan complet** : s'ouvre une seule fois par téléphone, dès que le poêle est lu (ou après 30 s d'échec), et se relance dans les réglages avancés (« Faire le bilan ») ou depuis l'écran d'échec. Il reprend le diagnostic, la connexion, les valeurs et les erreurs dans un message à transmettre par SMS. `bilanClean()` retire tout ce qui pourrait identifier quelqu'un.
- **🔍 Auto-diagnostic** (onglet Aide, et écran de chargement s'il échoue) : un diagnostic qui contrôle dans l'ordre Internet, le serveur, le boîtier, la liaison avec le poêle, les alarmes, puis les mesures et l'heure. Il ne fait que lire, dit quoi faire, et son résultat est ajouté au SMS d'aide. Test : `tests/diagnostic.js` (pannes simulées).
- **🆘 Aide** (« J'ai besoin d'aide ») : une FAQ de 46 questions en 7 thèmes (vitre et flamme, trop froid ou trop chaud, allumage et extinction, alarmes, odeurs et bruits, granulés et entretien, application), avec une recherche. Chaque réponse commence par ce qu'on peut faire sans rien régler, puis propose des boutons qui ouvrent directement le bon réglage (les réglages avancés demandent une confirmation). Le bandeau d'alarme a un bouton « ❓ Que faire ? » qui ouvre la bonne réponse. Le contenu est dans `faq.js`, facile à compléter. À la fin du diagnostic seulement, **« 📞 Appeler à l'aide »** prépare un SMS (la personne appuie elle-même sur Envoyer) ou téléphone. Le SMS contient un compte rendu complet, relu sur le poêle au moment de l'appui : état et mesures du poêle, connexion du téléphone et du module, erreurs des dernières 24 heures, compteurs et codes techniques. Le module ne garde pas d'historique : l'appli note les alarmes et les coupures quand elle est ouverte, et retrouve les allumages ratés et les surchauffes survenus entre deux ouvertures grâce aux compteurs du poêle. Un redémarrage récent du module est aussi signalé. Le texte évite « ê » et « ° », qui doublent le nombre de SMS. En mode démo, le SMS commence par « ESSAI : poêle simulé ». Le bandeau d'alarme a aussi un bouton « 🔍 Auto-diagnostic ». Le numéro se saisit dans les réglages avancés, « Personne à prévenir ».
- **Mon poêle** : une phrase simple dit ce que fait le poêle (« Le poêle chauffe pour atteindre 21 °C. Il fait 19,8 °C. »). Dessous, le thermostat circulaire avec, au centre, le **Delphine 2 animé** : la flamme suit l'état et la force lus sur le poêle (braises et granulés à l'allumage, flamme en chauffe, braises en veille, hublot noir à l'arrêt). L'animation s'arrête quand il n'y a rien à montrer, pour la batterie. Pour régler : glisser le rond ou toucher − / +, l'envoi se fait tout seul après 1 seconde. Les deux gros boutons montrent l'état (le bouton coloré) et l'action possible : « Éteint / Allumer », « Éteindre / Allumé ». L'extinction demande une confirmation. On y trouve aussi l'encadré **Automatique** (un A entouré de deux flèches), qui dit ce que le poêle fera tout seul (veille éco et seuil de rallumage, prochain allumage ou extinction programmé, minuteur), puis la force du feu de 1 à 5 en flammes et la ventilation. Le bouton **Automatique** (un A entouré de deux flèches) de la force du feu active le réglage « Auto » du poêle (menu Ventilation de la notice Delphine) : le poêle choisit seul la force du feu et la ventilation selon la température de la pièce. Toucher une flamme repasse en manuel, avec la dernière ventilation choisie (3 par défaut).
- **Alarmes et connexion** : un bandeau en haut explique le problème en mots simples (plus de granulés, porte ouverte, pas d'Internet, boîtier débranché, lien de connexion périmé). Le point de couleur en haut à droite ouvre une fenêtre qui dit quoi faire, avec un bouton « Réessayer ».
- **Programmes** : un minuteur (allumer ou éteindre dans 30 min à 8 h, ou à une heure précise), la programmation de la semaine activée ou désactivée, et les plages du jour. Un éditeur complet couvre :
  - la programmation du **module** : 8 programmes nommés (température, force du feu, ventilation), jusqu'à 8 plages par jour, copie d'un jour sur toute la semaine, extinction entre les plages ;
  - la programmation du **poêle** : 6 programmes et 3 par jour.
- **Infos** : températures, granulés brûlés, allumages, heures de chauffe, heures depuis l'entretien, extracteur, dépression, versions.
- **Réglages** (simples) : aide « Comment ça marche », **mode éco** (explication, état, écart de rallumage réglable, marche à suivre sur le panneau du poêle pour l'activer ou le désactiver), mise à l'heure du poêle (l'appli signale s'il n'est pas à l'heure), mode silencieux.
- **Réglages avancés** : cachés derrière un bouton et une confirmation, pour que la personne n'y tombe pas par hasard. Ils se referment à chaque lancement. On y trouve :
  - la couleur du poêle dessiné (anthracite, ivoire, bordeaux) ;
  - la **personne à prévenir** (prénom et numéro) pour « Appeler à l'aide » ;
  - le réglage fin 0,2 °C et les ventilateurs 3 et 4 ;
  - les **réglages du poêle** : tous les paramètres internes connus, avec leur nom et ce qu'ils changent, classés par thème (granulés, allumage, extracteur, ventilation, températures des fumées, nettoyage, mode éco, entretien). Chaque réglage montre sa valeur actuelle, et sa plage. Aucune valeur « usine » n'est affichée, car il n'existe pas de liste publiée pour le Delphine 2 : la référence est la valeur lue sur le poêle avant le premier changement. L'appli garde la valeur d'origine (« Revenir à l'origine ») et peut sauvegarder tous les paramètres ;
  - l'accès direct (paramètre par numéro, commande manuelle) ;
  - la connexion, avec le code de connexion à envoyer (ou à coller pour en changer).
  - Étiquette **connu** : rôle confirmé par le module WPala ou sur le Delphine 2. Étiquette **Palazzetti** : rôle documenté sur d'autres poêles Palazzetti (le Delphine 2 est fabriqué par Palazzetti), à confirmer en observant le poêle. Étiquette **déduit** : rôle supposé à partir des paramètres voisins. Une valeur hors de la plage attendue affiche « Valeur inhabituelle » : le rôle est peut-être différent, ne pas y toucher. Les valeurs d'origine sont gardées pour chaque poêle, jamais en mode démo. Les températures maximales des fumées (55 et 57), dont l'unité n'est pas établie, et les réglages des poêles à eau se lisent seulement. Un numéro sans rôle prouvé (par exemple 9, 11 à 17 et 89) est rangé dans « Autres paramètres (rôle inconnu) » : seules les durées d'envoi des granulés en force 1 (10) et en force 5 (18) sont confirmées. Sources : firmware WPalaControl et bibliothèque Palazzetti de Domochip, tableau des paramètres des cartes Palazzetti (palazzetti-lola.blogspot.com, pour le rôle des paramètres seulement), table des registres palazzetti-martina.blogspot.com, mesures sur un Delphine 2 (dosage par type de granulés, durées de la vis, nettoyage, entretien), forum Jeedom, notice Easy Touch. Les numéros peuvent différer selon le modèle.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html`, `style.css`, `app.js` | l'application |
| `params.js` | catalogue des paramètres du poêle (noms, rôles, plages) |
| `mqtt.min.js` | bibliothèque MQTT.js 5.18 (licence MIT, voir `mqtt-LICENSE.md`) |
| `manifest.webmanifest`, `sw.js`, `icons/` | installation sur l'écran d'accueil et démarrage hors ligne |
