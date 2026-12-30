# Architecture

Une appli Electron qui embarque tout : le front React compilé et le serveur TypeScript (Node seul,
aucune dépendance), lancé dans un utilityProcess. La page garde l'adresse http://localhost:7777, servie
par l'appli sans ouvrir de port. En dev, le même serveur tourne en HTTP dans Docker (:24000).

```
server/                   TypeScript « effaçable » : lancé tel quel en dev, compilé par tsc (dist-server/)
  app.ts                  handle(req) → res : toute l'API et les fichiers, indépendants du transport ;
                          contrôles Host/Origin (refused) ; démarrage des tâches de fond
  http.ts, main.ts        transport HTTP : dev (dans le container, :7779 derrière Vite :7778), accès navigateur
  host.ts                 dans l'appli : requêtes reçues par messages, accès navigateur facultatif
  store.ts                JSON dans data/ : écriture atomique, validation, secrets en 600
  paths.ts                chemins affichés (~/…, C:/…) ↔ lisibles (vrais dans l'appli, montages en dev)
  accounts.ts             comptes GitHub : une instance GitHubAccount par compte, migration de config
  github.ts               données GitHub d'un compte (cache ETag), seule écriture : createIssue ; repère les
                          dépôts disparus, que app.ts (removeGoneRepos) retire de la config
  basecamp.ts             Basecamp : OAuth, mes tâches, mes notifications (lecture), rapport d'issue
                          publié en commentaire (seule écriture) ; html.ts lit leur HTML ; 📊 Stats (tâches
                          et cartes créées, réserve d'un an dans data/bc_stats.json, 3 requêtes/s au plus)
  trello.ts               Trello : clé d'API + jeton collé, cartes ouvertes, notifications non lues
                          (lecture), rapport d'issue publié en commentaire (seule écriture)
  localfile.ts            Mes sites : un fichier du dossier personnel servi en lecture seule
  docker.ts               Docker (Réglages → Mes sites) : liste des containers lue sur le socket (une seule requête GET,
                          /containers/json?all=1)
  favicons.ts             icônes de Mes sites relayées (la page les recadre), en cache
  perflog.ts              journal de performance facultatif (ui.perfLog) : data/perf/, 30 jours
  perfreport.ts           ce journal résumé jour par jour (Réglages → Diagnostic, scripts/perf-report.mjs)
  events.ts               journal des événements (la cloche)
  todoline.ts             le type d'une ligne « À faire », partagé avec la page (types seulement)
  todo.ts                 la zone « À faire » de la cloche, calculée depuis l'état courant (jamais le journal)
  ghinbox.ts              revue demandée (liste des PRs déjà lue), commentaires et mentions (ETag, toutes les 2 min)
  gitread.ts              lecture des .git sans git ni écriture
  localgit.ts             onglet Local : verdicts et commandes proposées
  backup.ts               instantanés, export, restauration, réparation d'une config abîmée
  fullexport.ts           export complet chiffré (.homedash : scrypt + AES-256-GCM), aperçu, import
  errlog.ts               journal d'erreurs (data/logs/, 30 jours) : message vu + détail technique
  updates.ts              version installée (CHANGELOG.md), dernière Release GitHub, GUIDE.md servi,
                          version d'avant une mise à jour (data/version.json `from`, pour ✨ Quoi de neuf)
src/
  App.tsx                 assemblage : barre du haut, onglets, barre de gauche (Rail), vue courante
  hooks/                  état de la page (config, recherche, onglets, menus, préférences…)
  components/             une vue ou un bloc par fichier (Gh*, LocalRepos, Set*, EventBell, ExtensionBar, BcStats, WhatsNew…) ; IssueComposer :
                          la fenêtre d'une tâche ou d'une carte, et la création d'issue (IssueHost, TrIssueHost)
  lib/                    appels API et polling (ghboard, local, events, admin…), markdown (aide),
                          importPreview (aperçu avant import en listes), splitView (vue scindée : modes Flux / Messagerie et leurs deux cases, dispositions, son au dernier geste, pause, touches physiques et Maj, étiquettes AZERTY / QWERTY), splitViews (vues scindées gardées : `config.splitViews`, sans migration ; `last` = la dernière adresse de chaque copie), lastKeeper (écriture groupée de ces adresses : 5 s après la dernière navigation, au plus tard 60 s, jamais plus d'une fois par 30 s), SplitView.tsx / SplitViewComposer.tsx / SetSplit.tsx (la vue, sa fenêtre « Ajouter une vue scindée » et ses Réglages ; les copies du type Flux sont des webviews de plus sur la même partition, posées sur l'emplacement de leur panneau), tabCount (compteurs de Mes sites), railOrder (place des dossiers), siteSwitch (Ctrl+Tab),
                          dockerTabs (lignes Docker), settingsIndex (ce que la recherche trouve dans Réglages),
                          issueText (corps d'une issue liée), openTabs (↗ ouvrir les N), bcStats (📊 Stats),
                          bellPrefs (ce qui compte dans la cloche, une PR = une ligne), todoIgnore (lignes ignorées), siteMessages et useSiteMessages (les notifications des sites, en mémoire), unreadSites (non-lus près de la cloche),
                          ghDate (dates GitHub à l'heure locale), whatsNew (cartes « Quoi de neuf » par version)
  styles/                 index.css importe les feuilles dans l'ordre de la cascade
desktop/                  l'appli (Electron)
  site-notif.js           copie des notifications des sites vers la page (`homedash:site-notif`), rien sur disque ;
                          site-notif-preload.js l'écoute dans la page du site et dans son service worker
  main.js                 vue scindée (IPC `homedash:split-*` : config, touches, survol, molette, actions) ; fenêtre, webviews de Mes sites (guest-preload.js : souris, clavier, rien
                          d'exposé), badge du Dock / barre des tâches, icône près de l'horloge (Windows),
                          menus, connexion Basecamp interceptée, cookies de l'export complet,
                          reprise des données Docker au premier lancement, relais de
                          ⌘⇧F depuis un site vers le mode focus (watchFocusKey)
  extensions.js           extensions du Chrome Web Store dans les sessions des sites, jamais celle de la page :
                          chargement, installation, mise à jour, icônes, clic droit, fenêtres, IPC homedash:extensions.
                          Avec extension-rules.js (règles de sécurité, testées), extension-worker-preload.js et
                          extension-site-worker-preload.js
  site-adapters.js        vue scindée (annonce `split-pass` avant une touche, pause des vidéos, molette synchronisée) : touche native ou clic par site (X, TikTok, Instagram) ; le seul fichier à
                          reprendre quand un de ces sites change ses pages
  session-keep.js         avant de quitter : cookies de session datés (90 jours) et stockage des sites écrit sur disque
  server.js               lance le serveur, intercepte http://localhost:7777 (page homedash, et session
                          des fichiers de Mes sites ; jamais les sessions des sites)
  updater.js              mise à jour par la dernière Release (sha512 vérifié, données sauvegardées, journal Windows)
  cpumeter.js             CPU par processus pour le journal de performance (une moyenne par lecteur), sans Electron
  assemble.sh             assemble desktop/app/ (coquille + server/ + public/ + CHANGELOG, GUIDE)
  electron-builder.yml    .dmg / .zip Mac (arm64, x64), setup.exe Windows, latest*.yml
  build-local.sh          l'appli construite sur ce Mac pour l'essayer (Docker + codesign ad hoc)
.github/workflows/        release.yml : nouvelle version arrivée sur main → tag, appli construite, Release publiée
                          windows.yml : mise à jour Windows testée sur un vrai Windows (pull requests qui y touchent)
tests-ts/                 Vitest (gitread comparé à git, verdicts Local, Basecamp lecture seule, API…)
scripts/                  parity.mjs (compare deux serveurs), perf-report.mjs
docker-compose.dev.yml    le dev : Vite + serveur en --watch, homedash-dev.localhost:24000
CLAUDE.md                 règles du code et fonctionnalités principales (fait foi, pour humains et IA)
AGENTS.md, .cursor/rules/ les mêmes règles pour Cursor et les autres IA (renvoient à CLAUDE.md)
CHANGELOG.md              une entrée par version (un tag = une Release) ; la première = version installée
CHANGELOG-dev.md          ce qui est fait sur les branches, pas encore publié ; non livré dans l'appli
RELEASE.md                les étapes de livraison : flux, tests, preprod, version, prod
GUIDE.md                  mode d'emploi ; chaque `## ` = une partie de Réglages → Guide
docs/screenshots/         captures (instance de démo) : README, GUIDE, et servies sous /guide/
data/                     (non versionné, dev) ; dans l'appli : <userData>/data
                          config.json, secrets.json, notes, journal, backups/, version.json,
                          bc_stats.json (cache des 📊 Stats Basecamp)
```

## API

| Route | Méthode | Rôle |
| --- | --- | --- |
| `/api/config` | GET, PUT | Config de la page (validée, version précédente gardée) |
| `/api/notes`, `/api/usage` | GET, PUT/POST, DELETE | Notes, compteurs de clics |
| `/api/events` | GET, DELETE | Journal ; `?since=<seq>` pour la suite ; `todo` : les lignes « À faire » du moment, `todoErrors` : pourquoi elles ne sont pas à jour |
| `/api/github` | GET | Données d'un compte (`?account=`) |
| `/api/github/refresh`, `/api/github/user/{login}` | POST | Forcer un fetch, changer d'utilisateur affiché |
| `/api/github/accounts[/{id}]` | GET, POST, DELETE | Lister, ajouter, supprimer un compte |
| `/api/github/token` | PUT, DELETE | Connecter (jeton vérifié) / déconnecter |
| `/api/github/{auth,owners,repos/{owner},members/{org},users/{login}}` | GET | Pour Réglages |
| `/api/basecamp`, `/api/basecamp/refresh` | GET, POST | Tâches et notifs non lues, relecture |
| `/api/basecamp/{auth,app,authorize,code,token}` | GET, PUT, POST, DELETE | Réglages : appli Launchpad, connexion, déconnexion |
| `/api/basecamp/search?q=` | GET | Recherche dans tout Basecamp (barre de recherche), réponses gardées 1 min |
| `/api/basecamp/task?url=` | GET | Description et étapes d'une tâche (`text`), ses échanges à part (`comments`), ses images (`images`) : fiche et issue |
| `/api/basecamp/file?url=` | GET | Image jointe à une tâche, lue avec le jeton (adresse `…/blobs/…` du compte, formats d'image sûrs, sans SVG) |
| `/api/basecamp/stats?days=` | GET | 📊 Stats : tâches et cartes créées sur la période (projets dont on est membre), lues depuis `data/bc_stats.json` puis seulement ce qui a changé ; `&fresh=1` relit |
| `/api/basecamp/report` | POST | Publier le rapport d'une issue liée en commentaire de sa tâche (une fois) |
| `/api/basecamp/dismiss` | POST | Écarter une issue liée sans publier son rapport (`undo` : la rétablir) ; rien n'est envoyé |
| `/api/github/issue` | POST | Créer une issue liée à une tâche Basecamp ou une carte Trello (repos suivis, et choisis pour l'outil : `basecamp.repos` / `trello.repos`, absent = tous) |
| `/api/trello`, `/api/trello/refresh` | GET, POST | Cartes ouvertes et notifs non lues, relecture |
| `/api/trello/{auth,app,authorize,token}` | GET, PUT, POST, DELETE | Réglages : clé d'API, page d'autorisation, jeton collé, déconnexion |
| `/api/trello/search?q=` | GET | Recherche Trello (barre de recherche), réponses gardées 1 min |
| `/api/trello/card?url=` | GET | Description, listes et commentaires d'une carte |
| `/api/trello/file?url=` | GET | Image déjà vue sur une carte (formats sûrs, sans SVG, 15 Mo au plus, coupée pendant la lecture) |
| `/api/trello/report` | POST | Publier le rapport d'une issue liée en commentaire de sa carte (une fois) |
| `/api/trello/dismiss` | POST | Écarter une issue liée sans publier ; rien n'est envoyé |
| `/api/basecamp/callback` | GET | Retour d'autorisation Basecamp (`state` vérifié) |
| `/api/perf` | GET, POST, DELETE | Journal de performance : état et place prise, mesure de l'appli / action de la page, vider |
| `/api/favicon?host=` | GET | Icône d'un site, via le service de favicons (ou le site, s'il est dans Mes sites) |
| `/api/file?path=` | GET | Fichier / dossier de Mes sites (dossier personnel, sans caché ni `data/`) |
| `/api/local`, `/api/local/refresh` | GET, POST | Dépôts du disque, relecture |
| `/api/local/browse`, `/api/local/roots` | GET | Choix des dossiers (dossier personnel et disque monté ; `&files=1` liste aussi les fichiers, dossier personnel seulement) |
| `/api/backup`, `/api/backup/restore` | GET, POST | Export, restauration d'un fichier |
| `/api/backups[/{nom}[/restore]]` | GET, POST, DELETE | Instantanés |
| `/api/changelog`, `/api/changelog/check` | GET, POST | Changelog, version installée, mise à jour disponible, version d'avant la dernière mise à jour (`upgraded_from`, pour ✨ Quoi de neuf) |
| `/api/guide` | GET | Texte de GUIDE.md (Réglages → Aide) |
| `/api/errors` | GET, POST, DELETE | Journal d'erreurs : lire, noter une erreur de la page, vider |
| `/api/perf/report?days=` | GET | Journal de performance résumé, jour par jour (Réglages → Diagnostic) |
| `/api/config/repair` | POST | Config illisible : mise de côté, dernière sauvegarde valide restaurée |
| `/api/export/full` | POST | Export complet chiffré (mot de passe, cookies des sites fournis par l'appli) → fichier `.homedash` |
| `/api/import/preview`, `/api/import/apply` | POST | Export complet : aperçu sans secret, puis import (instantané avant, jetons remplacés gardés à part) ; l'aperçu lit aussi une sauvegarde `.json`, restaurée ensuite par `/api/backup/restore` |
| `/api/docker` | GET | Lignes Docker (projets et containers, en marche ou éteints) ; socket contacté seulement si `docker.enabled` (ou `?probe=1`, depuis Réglages) |
| `/api/health` | GET | État du serveur : fonctionnalités actives, Basecamp et Trello connectés, comptes GitHub, version, accès navigateur |

Toute requête doit venir d'un hôte local (ou de `HOMEDASH_HOSTS`) ; une écriture doit venir de la page
elle-même et envoyer du JSON.

## Choix structurants

- **Zéro dépendance au runtime.** Node seul pour le serveur, React seul pour la page, Electron seul pour
  l'appli : rien à mettre à jour, peu de surface d'attaque. Une exception, dans la coquille seulement :
  `electron-chrome-extensions` et `electron-chrome-web-store`, pour les extensions des sites.
- **Une appli, pas un container (2.0).** Une page web ne peut afficher un autre site que dans une
  iframe, que Gmail, Chat… refusent, ni lire ce qu'il affiche : Electron fournit des webviews, qui
  échappent aux deux. Electron embarquant déjà Node, le serveur y vit aussi, écrit en TypeScript : un
  seul langage, rien d'autre à installer. Le serveur ne dépend pas d'Electron (`app.handle()` sert aussi
  le HTTP du dev), et la page marche aussi dans un navigateur.
- **Aucun port.** L'appli sert http://localhost:7777 dans ses propres sessions (`protocol.handle`) :
  même origine qu'en 1.x (réglages de la page et connexions gardés, contexte sûr), mais aucun site ouvert
  dans le navigateur ne peut joindre l'API. Le port n'existe que si on l'active (« Accès depuis le
  navigateur »).
- **Mise à jour par les Releases.** Une nouvelle version sur `main` pose le tag et construit l'appli (Actions) ; l'appli télécharge son fichier,
  vérifie le sha512 publié, sauvegarde les données et se remplace. Sous Windows, un PowerShell lancé par un relais installe, note ses
  étapes dans `<userData>/update.log` et rouvre l'appli en cas d'échec ; le démarrage suivant le signale. L'appli ne quitte qu'une fois sa ligne `start` écrite. Sans signature : le compte GitHub est
  la seule protection (double authentification indispensable).
- **Le serveur tient le journal.** Il tourne en continu, voit tout même page fermée, et c'est le seul
  endroit qui décide ce qui est un événement : la cloche et les notifications ne font qu'afficher.
- **« À faire » est un état, pas un journal** (`todo.ts`) : une ligne disparaît quand le problème est réglé, sans
  que personne ait à l'effacer.
- **L'onglet Local relit les `.git` à la main** (`gitread.ts`). Aucune commande git n'est sans écriture
  (`git status` réécrit l'index) ; relire les fichiers garantit qu'on ne touche jamais un dépôt.
  Validé contre git dans `tests-ts/gitread.test.ts` (packs, deltas `ofs` et `ref`, aucune écriture).
- **Cache ETag GitHub.** ~220 appels au démarrage, puis 0 tant que rien ne change (les 304 sont gratuits).
- **Une instance `GitHubAccount` par compte.** Chaque compte a son jeton et ses caches, sans rien partager.
