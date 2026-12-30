# Journal du dev

Où en est le dev : ce qui est fait sur les branches et pas encore publié. Ce fichier n'est pas livré dans
l'appli et ne déclenche aucune version. Règles : `CLAUDE.md`, « À chaque livraison ».

## paco/feature/extensions-store

- Appli de bureau : extensions installées depuis le Chrome Web Store (fenêtre du Store ou lien collé), avec leur icône
  en haut, leurs entrées au clic droit, mises à jour et retrait depuis Réglages (#203).
- Retiré : l'ajout d'une extension depuis un dossier. Les dossiers ajoutés avant ne sont plus chargés (#203).

## paco/feature/cloche-a-faire (#204)

- Cloche en trois zones : « À faire » (seule comptée, les lignes partent quand c'est réglé), « Messages »
  (notifications des sites, appli de bureau, en mémoire seulement, coupables site par site), « Activité » (jamais comptée).
- Nettoyage local en une seule ligne ; une PR = une ligne avec son dernier état.
- Nouveau : revue demandée (À faire), commentaires sur mes PRs et mentions GitHub (Activité), sans droit de plus sur le jeton.
- Rapport à publier dans « À faire » (14 jours au plus).
- « GitHub illisible » couvre aussi la CI, les commentaires de rapport et les pannes servies par le cache ; réglages enregistrés, changement d'utilisateur ou compte expiré ne font plus rien réannoncer ni rester ; mes échecs sont annoncés même un collègue affiché ; barre du haut entière à 390 px.
- « Ignorer » par ligne « À faire », jusqu'à ce que son état change ; « GitHub illisible » dit quand la liste n'est plus à jour.
- Commentaires discrets par défaut ; 100 PRs ouvertes lues par dépôt ; panneau de la cloche entier sur écran étroit.
- Ouvrir la cloche ne remet plus le compteur à zéro ; « Discret » et « Masqué » valent aussi pour les non lues Basecamp / Trello.

## Sauvegardes, transfert et connexions (#201)

- *Changer de machine* est un bloc visible en bas de Réglages → Sauvegardes ; un seul bouton d'import pour
  `.json` et `.homedash`, avec un aperçu en listes (repris, remplacé, à reconnecter), Trello compris.
- Le nombre de sites connectés compte les sites de la barre.
- Sauvegarde automatique seulement si la config ou les notes ont changé.
- Appli : avant de quitter (et de se mettre à jour), les cookies de session reçoivent 90 jours et le stockage
  des sites est écrit sur disque (`desktop/session-keep.js`, à reconstruire avec l'appli).
  Aussi toutes les 5 minutes et quand la fenêtre se cache (plantage, extinction de Windows).
- **Décidé** : l'export complet n'emporte pas le localStorage ni l'IndexedDB des sites. Ce sont des bases
  que Chromium écrit en continu, sans API pour les lire ou les remettre site par site, à la taille sans borne
  (des centaines de Mo pour une messagerie) : une copie de fichiers ne serait pas fiable. L'écran le dit.

## paco/fix/perf-entretien (#202)

- Journal de performance : CPU détaillé par processus (appli, affichage, serveur, page, sites…), fenêtre visible
  contre cachée, dans Réglages → Aide et dans le texte à copier. Sites qui ont du son notés.
- Mesure du CPU corrigée : elle ne couvrait que les dernières secondes avant le relevé, pas les 5 minutes. Les
  chiffres de CPU d'avant ne sont pas comparables.
- Contrôle de mise à jour : un GitHub injoignable au réveil est réessayé (10 s, 30 s, 1 min 30) avant d'être
  signalé.
- Electron 44.13.4 ; mises à jour mineures et correctives des dépendances. Electron 45 attendra : il change la façon
  dont les sites en arrière-plan sont vus (voir #202).

## paco/fix/extensions-securite

- Sécurité des extensions (#203) : aucune extension dans la session du Store et retrait vérifié (un identifiant forgé
  pouvait effacer un autre dossier) ; les sites et leurs extensions n'atteignent plus ni les fichiers du disque ni
  l'API (les fichiers de Mes sites ont leur session à part) ; appelant vérifié, téléchargements chez Google en https.

## paco/fix/icones-messages (#204)

- « Messages des sites » : l'icône d'un site choisie par adresse s'affichait en texte.

## paco/feature/menu-extensions (#203)

- Bouton 🧩 dans la barre du haut : ouvrir et régler chaque extension, les gérer, aller au Store.

## paco/fix/extensions-securite-2

- Sécurité (#203) : un site ne contourne plus le refus par une redirection (accès navigateur) et ne lit plus les
  services locaux sans leur accord ; toute la boucle locale est refusée ; une page HTML de Mes sites n'en lit plus
  d'autres. Dans ces fichiers locaux, les adresses `http://` extérieures, les images, sons et vidéos appelés par
  `?path=` ne chargent plus.
- Extensions : la page ouverte par une extension (accueil de Ghostery) ne reste plus figée, ne revient plus à chaque
  démarrage et ne reste plus devant homedash ; le premier site d'un compte ne reste plus bloqué au chargement.
