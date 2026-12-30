# CLAUDE.md — règles du code

À lire avant toute modification (humain ou IA). Fichiers et routes : `ARCHITECTURE.md`.

## Fonctionnalités principales : prévenir avant d'y toucher

homedash sert à toute l'équipe, et ce qui est poussé sur `main` arrive chez chacun à sa prochaine mise à
jour. On peut tout améliorer, mais pas dénaturer ce qui suit.

1. **Accueil** : liens, tuiles des plus utilisés, notes, infos à copier, recherche.
2. **Mes sites** : les sites dans l'appli avec leurs non-lus, dossiers, plusieurs comptes par site ; la
   page marche aussi sans l'appli, dans un navigateur.
3. **GitHub** : branches, PRs, CI, Renovate, équipe, plusieurs comptes ; cache ETag (quota de l'API).
4. **Onglet Local** : lecture seule du disque, verdicts des branches, commandes à copier.
5. **Basecamp** (et **Trello**) : tâches/cartes en lecture seule ; tâche → issue GitHub → rapport publié (au clic seulement).
6. **Cloche et journal** : ce qui sonne, et quand.
7. **Réglages** : tout se règle dans la page, aucun fichier à éditer ; sauvegardes et restauration.
8. **Mise à jour** : version lue dans `CHANGELOG.md`, annonce (dernière Release GitHub), *Mettre à jour*
   de l'appli (téléchargement, empreinte vérifiée, sauvegarde avant), sauvegarde de `data/` avant migration.
9. **Données et sécurité** : `data/` jamais écrasé, format de config migré (jamais cassé), jetons côté
   serveur, accès local seulement (règles absolues ci-dessous).

**Y toucher**, c'est : retirer, renommer ou déplacer une de ces fonctionnalités ; changer son
comportement par défaut ; changer ce qui est écrit ou envoyé dehors (GitHub, Basecamp, disque) ;
changer un format de données, une fréquence de sondage ou la mise à jour ; ajouter une dépendance.

**Pour une IA** (Claude Code, Cursor…) : avant d'écrire un tel changement, **arrête-toi** et dis à la
personne, en une phrase, sans jargon :

> ⚠️ Attention : ceci change *<fonctionnalité principale>* : *<ce qui change pour les utilisateurs>*.
> Tout le monde l'aura à sa prochaine mise à jour. On continue ?

N'écris rien sans un « oui » explicite. Si c'est oui, le message de commit le dit (`Touche : <fonctionnalité>`).
Même chose si la demande contredit une règle absolue : la signaler, proposer une autre voie.

Un goût personnel (couleur, ordre, raccourci, texte) ne change pas le défaut de tout le monde : il
devient un réglage.

## Réglages et vocabulaire : ne pas recréer le désordre

**Un nouveau réglage**, seulement si deux vrais utilisateurs veulent des comportements différents et qu'aucun défaut
ne convient. Sinon : un bon défaut, sans réglage. Un choix qui se fait sur place (clic droit, glisser) ne crée pas de
page. Chaque page de Réglages tient sur un écran : le reste va sous *Plus de réglages* ou *Avancé* (`.set-more`).
Toute page ou réglage nouveau entre dans `src/lib/settingsIndex.ts` (la recherche le trouve) et dans le tableau
*Réglages* de `GUIDE.md`. Choisir parmi des modèles à miniature plutôt que taper des chiffres.

**Lexique** : un mot pour une chose, partout (page, menus, bulles, guide).

| Mot | Pour | Pas |
| --- | --- | --- |
| site | une icône de la barre de gauche (Gmail, ~/dev…) | onglet perso |
| onglet temporaire | une page ouverte par un lien, fermée au redémarrage | éphémère |
| compteur | le nombre de non-lus ou d'actions (barre, Dock, onglets) | pastille, badge |
| pastille | seulement le style « Pastilles » des onglets du haut | |
| tuiles | les liens épinglés et les plus utilisés de Raccourcis | (disposition de la barre) |
| compte | une connexion à part pour un même site (pro / perso) | compte de connexion, session |
| Activité | la zone jamais comptée de la cloche, et la page qui la détaille | événements, journal |
| À faire | la zone comptée de la cloche : un état qui attend une action | todo, tâches (celles de Basecamp) |
| Messages | la zone des notifications des sites | alertes |
| Local | l'onglet et ses réglages (les dépôts de ton disque) | Dépôts locaux |
| Raccourcis | la page d'accueil (⚡) | |
| vue scindée | plusieurs sites côte à côte, rangée dans la barre de gauche comme un site | split, multi-fenêtre |
| Flux, Messagerie | les deux types d'une vue scindée : Flux (doomscroll : copies, son au dernier geste, pause, table de mixage), Messagerie (vrais sites, tous les sons, aucune touche). Ne pas les confondre avec le groupe « Messageries » du catalogue ni avec « Messagerie LinkedIn » : ce sont des sites ; le type d'une vue ne s'écrit que dans sa fenêtre et ses réglages | Classic, Scroll (noms internes du code seulement) |
| copie | un panneau de vue Flux : une page de plus sur la connexion du site, sans toucher au site de la barre | onglet temporaire |
| Défilement synchronisé | une molette pour tous les panneaux | Scroll synchronisé |

Boutons : une majuscule au premier mot (« Déconnecter », « Restaurer »), le même verbe pour la même action d'un
service à l'autre (Basecamp, Trello).

**Une branche par sujet ; `preprod` les réunit ; `main` = une version.** Branches : `<qui>/<type>/<nom>` (ci-dessous),
sans toucher au `CHANGELOG.md` ni aux versions. Une fois la branche testée : pull request vers `preprod`, sans approbation
(chaque collaborateur fusionne), et la branche est supprimée toute seule. On teste l'ensemble sur `preprod`. Quand
tout est validé : sur `preprod`, **une** entrée de CHANGELOG et la version de `desktop/package.json`, puis pull
request vers `main`, **commit de fusion obligatoire** (jamais de squash), approuvée par le propriétaire
(CODEOWNERS). À la fusion, GitHub Actions pose le tag et publie la Release : aucun tag à la main. Du code sur `main`
sans nouvelle version fait échouer le run ; la doc seule ne publie rien. `main` et `preprod` ne sont jamais
supprimées. Branche refusée en preprod : `git revert` de sa fusion. Correctif urgent : branche depuis `main`, puis
`main` refusionnée dans `preprod`.

**Nom d'une branche : `<qui>/<type>/<nom>`**, par exemple `paco/feature/catalogue-sites` ou `paul/fix/pastille-trello`.
`<qui>` : ton prénom, en minuscules. `<nom>` : le sujet en quelques mots, minuscules et tirets. `<type>`, un seul :

| Type | Pour |
| --- | --- |
| `feature` | Une nouvelle possibilité |
| `fix` | Une correction de bug |
| `refactor` | Le code change, pas ce qu'on voit (performance comprise si rien d'autre ne bouge) |
| `docs` | La documentation seule |
| `chore` | L'outillage : CI, dépendances, scripts |

**Pour une IA** : crée toujours la branche sous ce format, avec le prénom de la personne qui te le demande (demande-le
s'il n'est pas connu), et jamais directement sur `main` ou `preprod`.

**Qui peut quoi.** Dépôt personnel : seul `lepetitpaco` peut être admin, et GitHub ne réserve pas le bouton Fusionner à des
comptes choisis. `lepetitpaco` est **le seul owner** (CODEOWNERS) et le seul administrateur : la règle « main protégée » exige une
approbation, mais l'administrateur passe outre en permanence, donc il fusionne vers `main` tout seul (`gh pr merge <n> --merge
--admin`, ou la case « Merge without waiting » de GitHub), sans second compte (GitHub n'autorise pas à approuver sa propre PR).
Les autres collaborateurs, `davidgennaoui` compris : branches, push, fusion vers `preprod` ; pas de validation vers `main`. Ne jamais
retirer l'approbation de `main` : ils pourraient publier. (Décision de Paco, 2026-11-21 : « je veux juste lepetitpaco pour l'approbation ».)

**Avant la pull request** (on ne pousse directement ni sur `main` ni sur `preprod`) :
- `git pull --rebase` et `git fetch --tags` d'abord : la version suivante se lit en tête du
  `CHANGELOG.md` **après** synchronisation, et un tag déjà pris ne se réutilise pas.
- Typecheck et tests au vert (commandes ci-dessous) ; page testée à la main si l'écran change.
- Jamais de `push --force`, de réécriture de l'historique de `main` ni de tag déplacé.

**Journal du dev** (`CHANGELOG-dev.md`) : chaque branche y note ce qu'elle apporte, sous le nom de sa branche,
dès son premier commit. C'est le seul journal qu'on touche sur une branche. À la version, ses lignes
deviennent l'entrée du `CHANGELOG.md` (écrite pour l'utilisateur) et quittent ce fichier.

**À chaque version, revue de toute la doc, avant la pull request vers `main`.** Relire chacun, le corriger si besoin, et dire dans la
pull request ce qui a changé ou « rien à changer » : `README.md`, `GUIDE.md`, `DEVELOPING.md`, `ARCHITECTURE.md`,
`PRIVACY.md`, `CLAUDE.md`, `AGENTS.md`, `.cursor/`, `aidd_docs/`, `docs/` (site GitHub Pages) et les captures
`docs/screenshots/` (refaites si l'écran a changé : `sh docs/demo/capture.sh`).

**À chaque livraison :**
- Ce qui change pour l'utilisateur → **entrée en tête de `CHANGELOG.md`** (`## X.Y.Z — AAAA-MM-JJ`
  puis des puces écrites pour l'utilisateur). Chaque nouvelle version déclenche « mise à jour
  disponible » chez tout le monde : on n'en crée que si ça vaut un `git pull`.

  | Changement | Version |
  | --- | --- |
  | Action requise de l'utilisateur, ou rupture (variable obligatoire, port, données non migrables) | majeure `2.0.0` |
  | Nouvelle capacité : on peut faire quelque chose qu'on ne pouvait pas | mineure `1.7.0` |
  | Ajustement visible (mise en page, texte, réglage d'un comportement existant) ou correction | patch `1.6.1` |
  | Doc, tests, refactor, commentaires (rien de visible) | **aucune** : pas d'entrée, pas de version |

  Depuis la 2.0, l'appli embarque tout : **chaque version** monte `desktop/package.json` à la même
  version que le CHANGELOG (le workflow de Release échoue si les deux diffèrent). Une nouvelle version
  arrivée sur `main` déclenche GitHub Actions, qui pose le tag `vX.Y.Z`, construit l'appli et publie la
  Release que les applis installées proposent.

  Plusieurs changements livrés ensemble (tout ce que `preprod` apporte à `main`) = une seule version.
- Comportement visible modifié → `GUIDE.md` à jour.
- Version mineure ou majeure → ses cartes dans `src/lib/whatsNew.ts` : la fenêtre « Quoi de neuf » s'ouvre une fois
  après la mise à jour (jamais à la première installation), puis à la demande. Sans carte, elle ne s'ouvre pas.
- Bug constaté ou feature faite → **une issue GitHub** qui le documente : le problème (ou le besoin), la
  cause, la solution et la version qui la livre ; fermée avec le hash du commit. Une issue déjà ouverte
  (collègue, utilisateur) sert de support : on y répond plutôt que d'en créer une autre.
- **Toute issue porte une étiquette** (`gh issue create --label …`), une seule, parmi celles du repo :
  `bug` (quelque chose ne marche pas comme prévu), `enhancement` (nouvelle possibilité ou ajustement),
  `documentation` (doc seulement). `accessibility` est réservée à l'accès des personnes en situation de
  handicap, pas à l'ergonomie. Une issue ouverte par quelqu'un d'autre sans étiquette : on la lui donne.

## Depuis la 1.x (transition 2.0)

La 1.x (serveur Python dans Docker, `backend/`, `tests/*.py`) **n'existe plus**. Une demande, une branche
ou une doc qui parle de `backend/*.py`, de `docker compose up` sur :7777 ou de `git pull` pour mettre à
jour vient de la 1.x : traduis-la vers la 2.0 au lieu de la recréer.

| 1.x | 2.0 |
| --- | --- |
| `backend/<x>.py` | `server/<x>.ts` (mêmes routes, mêmes fichiers dans `data/`) |
| `tests/test_<x>.py` | `tests-ts/<x>.test.ts` (Vitest) |
| `docker compose up` sur :7777 | dev : `docker-compose.dev.yml` sur :24000 ; utilisateurs : l'appli |
| `git pull` pour mettre à jour | tag `vX.Y.Z` → Release → mise à jour dans l'appli |

Exemple de portage : Trello (PR #65), du Python vers `server/trello.ts` sur le modèle de `server/basecamp.ts`.
L'historique de `main` a été réécrit (e-mails retirés) : une ancienne branche locale se reprend par
cherry-pick sur `origin/main`, jamais par merge. Un utilisateur qui ne développe pas n'a besoin que de
l'appli : [docs/MIGRATION-2.0.md](docs/MIGRATION-2.0.md).

## Commandes

Node n'est pas requis sur l'hôte, tout passe par Docker :

```bash
docker compose -f docker-compose.dev.yml up -d                            # dev : homedash-dev.localhost:24000, à chaud
docker run --rm -v "$PWD":/app -w /app node:24-alpine sh -c "apk add -q git; npm run typecheck && npm test"
sh desktop/build-local.sh [--install]                                     # l'appli, construite sur ce Mac
node scripts/parity.mjs <ancien> <nouveau>                                # compare deux serveurs (GET seulement)
```

Les tests (Vitest, `tests-ts/`) n'utilisent ni `data/` ni le réseau. Les tests `gitread` exigent git.
Les versions publiées sont construites par `.github/workflows/release.yml` (Mac arm64 + x64, Windows x64).

## Règles absolues

1. **Zéro dépendance au runtime** : Node seul côté serveur (`server/`, TypeScript « effaçable » : lancé
   tel quel en dev, compilé par `tsc` pour l'appli), React seul côté front, Electron seul pour l'appli
   (`desktop/`). **Exception, acceptée par l'utilisateur (#203)** : la coquille embarque `electron-chrome-extensions`
   et `electron-chrome-web-store` (MIT, versions exactes dans `desktop/package.json`, lockfile suivi), parce
   qu'installer et faire marcher des extensions du Chrome Web Store ne se réécrit pas soi-même ; chargés par
   `extensions.js` seulement, et seulement quand on s'en sert. Aucune autre sans le même accord. Rien du serveur ni du front ne dépend d'Electron : la page
   marche aussi dans un navigateur (dev, ou « Accès depuis le navigateur »).
2. **L'onglet Local n'écrit et n'exécute rien.** `gitread.ts` ne fait que des lectures (`readFileSync`,
   `readSync`, `lstat`), sans sous-processus ni commande git (même `git status` écrit). Les commandes
   affichées sont du texte à copier. Testé contre git (`tests-ts/gitread.test.ts`).
3. **« 🗑 à supprimer » exige `safety.level` dans `SAFE_LEVELS`** (contenu présent ailleurs). Jamais de
   suppression sur la branche courante ni une protégée. `localgit.commands()` filtre sur `delete`. Testé.
4. **Basecamp est en lecture seule, à une exception.** `basecamp.ts` lit par GET (`apiGet`) ; l'échange
   de jeton POSTe vers Launchpad ; seule écriture : `publishReport()`, le rapport d'une issue liée en
   commentaire de sa tâche, au clic, une fois par rapport, texte et tâche lus par le serveur (jamais
   fournis par la page). Jamais de tâche cochée ni de notif marquée lue. Testé.
   **Trello, pareil** (`trello.ts`) : GET seulement, scope `read,write` (jamais `account`), jeton en
   en-tête OAuth, jamais dans l'adresse ; seule écriture, `publishReport()`. Testé.
   GitHub : seule écriture, `GitHubAccount.createIssue()` (onglets Basecamp et Trello, à la demande, repos suivis
   et choisis pour l'outil : `basecamp.repos` / `trello.repos`, imposé par `/api/github/issue`). Testé.
5. **Les jetons ne sortent jamais de `data/secrets.json`** (600) : ni dans `config.json` (servi entier à
   la page, inclus dans les sauvegardes), ni dans une réponse d'API. Seule sortie : l'export complet
   (`fullexport.ts`), **chiffré** par un mot de passe (scrypt + AES-256-GCM). Testé. Un proxy d'image ne
   les envoie qu'à l'hôte du service (`trello.com`, `api.trello.com` ; pour Basecamp, les `blobs` du
   compte) et ne suit pas une redirection ailleurs.
6. **Toute requête passe par `app.handle()` → `refused()`** (Host connu, pas d'écriture intersite, corps
   JSON), quel que soit le transport (`http.ts` en dev, messages de l'appli). Toute écriture du front
   envoie `Content-Type: application/json` dès qu'elle a un corps.
7. **Un seul format de config.** `accounts.migrate()` convertit les anciens au chargement (y compris une
   sauvegarde restaurée). Aucun repli sur l'ancien format ailleurs.
8. **Écritures atomiques** via `store.write()` ; `store.validateConfig()` avant toute écriture.
   Lecture-modification-écriture de config **sans `await` entre la lecture et l'écriture** : Node n'a
   qu'un fil, c'est ce qui remplace le verrou de la 1.x.
9. **Pas de `window.confirm` / `alert`** : `confirmDialog()` (dit ce qui change et ce qui est conservé).
10. **Une mise à jour ne casse jamais les données des autres.** `data/` n'est jamais versionné ni écrasé
   par le code. Changer le format de `config.json` = une étape de plus dans `accounts.migrate()`
   (idempotente, testée), jamais un renommage ou une suppression de clé ailleurs. Une clé nouvelle a un
   défaut côté code : une config ancienne sans elle doit marcher telle quelle. Au démarrage d'une
   nouvelle version, `updates.onStart()` sauvegarde `data/` **avant** la migration ; l'appli sauvegarde
   aussi avant de se remplacer.

## Pièges connus

**GitHub**
- Une instance `GitHubAccount` **par compte** (`accounts.configure`) : pas d'état partagé entre
  comptes. `localgit` importe `accounts` sous le nom `github` (même API, agrégée).
- Repos écrits `propriétaire/repo` ; `configure()` les ramène au nom court (clé partout) et garde le
  propriétaire dans `owners`. Deux repos de même nom ne peuvent donc pas être suivis ensemble.
- Le cache ETag est vital : sans lui ~16 800 appels/h pour un plafond de 5 000. Les 304 sont gratuits.
- Attribution d'une branche : PR dont `head.ref` == branche, puis auteurs des commits propres, puis auteur
  du tip si déjà mergée. **Jamais** de filtrage par préfixe de nom.
- Dépôt en 404 : retiré de la config par `removeGoneRepos()` (`settleMissing`), après 2 passes de suite, jeton valide, jamais si tous les dépôts manquent ; instantané d'abord, ligne au journal. Testé.
- `applyToken()` vide caches et amorçage du journal : sinon le changement de jeton passe pour des nouveautés.

**Onglet Local**
- Verdict : GitHub (`on_github`) prime sur les `refs/remotes` locaux quand le repo est suivi ; c'est l'écart
  entre les deux qui révèle une branche supprimée en ligne.
- Branche squashée : seule la recherche de PR **par nom de branche** la distingue d'un travail jamais poussé.
- « Jamais poussée » ≠ « poussée puis supprimée » : témoin = `remote_ref or upstream or pr`.
- Trois axes à ne pas fusionner : `state`, `safety`, `action`.
- `gitread` gère les deltas `ofs` **et** `ref` (un clone frais met tout en packs).
- Surveillance par `stat` toutes les 2 s (pas de scan complet) ; `.git/index` temporisé ; en veille si la
  page n'a rien demandé depuis `watch_idle`.
- Dossiers stockés en `~/…` (ou chemin absolu : `C:/…`, `/Volumes/…`), traduits par `paths.resolve()`.
  Dans l'appli ce sont les vrais chemins ; en dev, le dossier personnel est monté `:ro` sur `/host`
  (`HOST_MOUNT`, `HOST_HOME`) et le disque sur `/hostdisk` (`DISK_MOUNT`, `HOST_DISK`). Chemins toujours
  écrits avec des `/`, Windows compris. `browse()` limité au dossier personnel et au disque après
  `realpath` ; choix de fichier (`files`, Mes sites) : dossier personnel seulement, comme `localfile`.
  Plus de `:ro` du système dans l'appli : ces garde-fous sont les seuls, et testés.

**Journal et cloche**
- `events.ts` est le **seul** endroit qui décide ce qui est un événement ; le front affiche.
- **Trois zones** (#204) : « À faire » vient de l'état courant (`todo.ts`, plus les non lues Basecamp / Trello), seule
  comptée ; « Activité » du journal, jamais comptée. Un nouveau type : sa famille dans `bellPrefs.ts` (`todo: true`
  s'il a une ligne « À faire »). `latestPerPr` se fait **avant** de masquer un type, sinon un état dépassé reparaît.
- « À faire » ne suit pas l'utilisateur observé dans l'onglet GitHub : mes PRs sortent de la liste complète (`myOpen`).
- **Illisible n'est pas vide** (401, 403, limite, panne) : les lectures passent par `list()`, qui rend `null` ; on garde les
  lignes d'avant (seulement celles lues avec ce jeton) et la zone le dit. Une liste jamais lue ne fait aucune
  nouveauté quand elle revient. Toute nouvelle lecture qui nourrit « À faire » ou le journal suit la même règle, les
  détails aussi (CI, commentaires d'un rapport : `unread` / `reportUnread`). Une copie en cache rendue pendant une panne
  compte comme illisible. Deux comptes sur le même dépôt : celui qui lit à jour l'emporte (`reads()`).
- Mes PRs se comparent à part (`mineFor`) : un collègue affiché ne doit pas faire taire mes échecs. `data.prs` et
  `data.merged` disent à qui ils sont par `shownUser`, fixé seulement à la fin d'une passe.
- « Ignorer » une ligne « À faire » (`todoIgnore.ts`, navigateur) vaut pour son `state` seulement.
- **Messages des sites** (`desktop/site-notif*.js`) : en mémoire seulement : homedash ne les écrit ni sur disque, ni au journal, ni en console (Chromium garde
  de son côté celles des service workers dans le profil : ne pas promettre « jamais sur disque »).
  Préchargement de session `frame` **et** `service-worker` (testé sous Electron 44) : sans le second, rien de ce qu'un
  service worker affiche seul. `Proxy` autour de `Notification` : la notification du système reste celle du site.
- `seq` (jamais réutilisé, même après `clear()`) et non `ts` pour repérer le nouveau.
- Amorçage : une section jamais vue ne produit rien (sinon le premier fetch déverse tout l'état).
- Front : `baseline` (en mémoire, rien notifié au chargement) ≠ `seen` (localStorage, le compteur).
- Notifications système en sourdine par défaut (`homedash:notif-v2`).

**Trello**
- `tr-*` et `bc-*` restent séparés. Une classe ne sert qu'à une chose : `tr-card-actions` sur les boutons d'une fenêtre
  les rendait invisibles, `tr-issue` sur une fenêtre et une ligne faisait passer la ligne en plein écran.
- Le tableau affiché vient de `GET /boards/{id}?lists=open&cards=visible` (toutes les cartes des listes
  ouvertes). `/members/me/cards` ne donne que les cartes du membre, y compris sur une liste archivée :
  ça ne sert qu'au drapeau `mine` (À traiter, compteur, cloche). `cards=visible` sur la collection
  `/members/me/boards` ne renvoie aucune carte.
- Le fond du tableau n'est gardé que s'il est `https` sur `trello-backgrounds.s3.amazonaws.com`. La page
  le charge en CSS. Jamais le proxy d'images : celui-ci envoie le jeton, et cet hôte n'est pas le sien.
- Le tableau suit le thème, avec les couleurs de Trello : variables `--tr-*` (`trello.css`), pas `--text` ni `--panel`.
- Photos de profil : `members()` ne garde que `https` sur l'hôte des photos Trello ; chargées par la page, jamais
  par le proxy d'images (qui envoie le jeton).
- Filtre « GitHub & Local » de la cloche : sources `github` et `local` seulement. Une source nouvelle a
  son propre filtre ; elle n'est pas « tout sauf Basecamp ».

**Appli de bureau (`desktop/`)**
- Connexions des sites (`desktop/session-keep.js`, #201) : l'API d'Electron ne dit pas qu'un cookie est **cloisonné**
  (CHIPS). Un cookie de session cloisonné reposé avec une date redevient un cookie commun. Toujours passer `sameSite`
  à `cookies.set` (`unspecified` compris), sinon Electron en choisit un autre.
- Elle embarque tout (2.0) : `server.js` lance `server/host.js` dans un utilityProcess, et intercepte
  `http://localhost:7777` dans ses sessions (`protocol.handle('http')`) : **aucun port ouvert**, et la page
  garde son origine de toujours (localStorage, connexions, contexte sûr pour notifications et
  presse-papiers). Les sessions des sites ne sont **jamais** interceptées (`webRequest` y annule tout ce qui vise homedash) ; les fichiers de Mes sites ont la leur (`persist:homedash-files`, qui affiche `GET /api/file` et rien d'autre). Mode dev : `HOMEDASH_URL`
  (ou `devUrl` dans desktop.json) charge une autre adresse, le serveur intégré ne démarre pas.
- Données : `<userData>/data` (`app.getPath('userData')`, dossier `homedash` : même que la 1.x, donc
  sessions des sites gardées). `HOMEDASH_PROFILE=/dossier` : profil à part (tests).
- Mise à jour (`updater.js`) : dernière Release, fichier de la machine d'après `latest-mac.yml` /
  `latest.yml`, sha512 vérifié, instantané des données, puis remplacement par un processus détaché (Mac :
  .app extrait par `ditto` ; Windows : installateur NSIS `/S --force-run`, étapes dans `update.log` de userData,
  échec dit au démarrage suivant par `afterStart()`). Jamais `detached` pour powershell.exe : il sort en code 0 sans
  rien exécuter (#82), d'où le relais et l'attente de la ligne `start`. Un code 0 de NSIS ne prouve rien (`Quit` en silencieux) :
  le script compare aussi la version de l'exe. Dépôt privé : jeton du premier compte GitHub connecté. Pas de signature : `identity: '-'` (ad hoc) dans electron-builder.yml.
- Identifiant d'appli `com.lepetitpaco.homedash` : **ne plus le changer** (autorisations, notifications,
  épingles de la barre des tâches y sont rattachées).
- Fermer la fenêtre la cache (Mac et Windows, icône près de l'horloge) ; seul *Quitter* arrête l'appli et
  son serveur.
- La page la détecte par `window.homedashDesktop` (`src/lib/desktop.ts`) et doit marcher sans : webview
  dans l'appli, iframe sinon.
- `will-attach-webview` : sans Node, seul preload `guest-preload.js` (monde isolé, boutons précédent /
  suivant de la souris, rien d'exposé au site) ; session `persist:homedash-tabs` ou
  `persist:homedash-tabs-<compte>` (`partitionOf()`), toute autre est remplacée ; le pont IPC n'écoute
  que la page homedash. Nouvelle capacité de la coquille = un mot dans `features` (preload.js) : la page
  doit savoir qu'une appli ancienne ne l'a pas. UA sans « Electron » : sinon Google refuse sa page de connexion.
- Comptes : `tab.session` = id de `tabSessions` ; partition `persist:homedash-tabs-<id>` (renommer ne
  déconnecte pas). Compte supprimé = `sessionOf()` vide = connexion commune.
- Extensions (#132, #203) : tout est dans `desktop/extensions.js`. Du Store seulement (`<profil>/Extensions/<id>/
  <version>_0`) ; l'ajout d'un dossier est retiré, la clé `extensions` de `desktop.json` n'est plus lue. Chargées dans
  chaque session de sites, **jamais** celle de homedash, avant la page au démarrage (`ready()`, 3 s au plus). Pièges :
  - `electron-chrome-web-store` vérifie l'origine par « commence par » : son préchargement ne va que sur la session
    `persist:homedash-store`, fenêtre verrouillée sur le Store. Jamais sur une session de sites. Son `autoUpdate` efface
    le dossier sous les autres sessions : laissé coupé, `update()` recharge tout.
  - **Sécurité, à ne pas défaire** (règles pures et testées dans `extension-rules.js`) : aucune extension ne tourne
    dans la session du Store (`storeShim`) ; `chrome.management.uninstall` est le nôtre (celui de la bibliothèque fait
    `rm -r` sur l'id reçu) ; les appels `chrome.*` sont comparés à l'appelant réel (`guardCalls`) ; téléchargements en
    https chez Google ; seuls les dossiers `<version>_0`. Les sessions de sites : `webRequest`
    annule tout ce qui vise le serveur (toute la boucle locale, `*.localhost` compris, ports 7777, 24000, accès
    navigateur). **Jamais de `protocol.handle` sur elles** : son `net.fetch` suit les redirections hors de
    `webRequest` et sans CORS (un site lisait alors n'importe quel service local). Les fichiers de Mes sites vont
    dans `persist:homedash-files`, sans extension : ils s'affichent, mais aucun script n'en lit d'autres
    (`isFileView` ; ni `fetch`, ni image ou feuille de style chargée depuis une page locale : `protocol.handle` n'a ni
    `Origin` ni CORS, une image se lisait au pixel ; un son ou une vidéo seulement pour son propre lecteur, WebAudio le lisait), et les adresses `http://` extérieures n'y chargent pas (une page locale qui en dépend l'affiche
    sans). Ne jamais charger d'extension dans cette session ni dans celle de la page.
  - Les fenêtres d'extension : la partie `webNavigation` de la bibliothèque y faisait planter le rendu à la fin du
    chargement (fenêtre figée) : `keepWindowsAlive` la retire. La première navigation d'une session dont les
    extensions se chargent encore se fige aussi : `main.js` la relance (`firstSrc`). Seule la popup de l'icône est
    une fenêtre enfant de homedash ; sans geste, seule la session commune ouvre une page d'extension (accueil).
  - Electron n'émet pas `runtime.onInstalled` et oublie les `contextMenus` au redémarrage : `extension-worker-preload.js`.
  - Le préchargement de la bibliothèque laisse un objet `electron` dans le service worker d'un **site** :
    `extension-site-worker-preload.js` (enregistré avant) l'en empêche ; « Unable to load preload script » au journal est
    alors attendu.
  - L'appli utilise `webRequest` : les `chrome.webRequest` des extensions ne reçoivent rien. `storage.sync` échoue dans
    un content script.
  - Jamais `enablePreferredSizeMode` (la `PopupView` de la bibliothèque comprise) : sous Electron 44 la fenêtre ne
    chargeait plus ou se figeait. Testé dans Electron (Docker + xvfb : `--shm-size=1g`, sinon Chromium plante). Page blanche
    au 2e lancement sous Linux/xvfb (service worker de la page) : vue pendant #203, non reproduite à la vérification ;
    si elle revient, effacer `<profil>/Service Worker`.
- **Electron 45 : pas sans décision** (#202, essayé avec 45.0.0 et 45.8.3 sous xvfb) : une webview garée hors écran
  (`.is-parked`) devient `visibilityState: 'hidden'` (minuteries à 1/s, plus de rAF) même fenêtre ouverte ; sous 44.13.4
  elle reste `visible`. Avant de monter : vérifier compteurs, notifications et médias des sites garés.
- Icônes de Mes sites : `SiteIcon` (recadrage canvas) via `/api/favicon?host=` ; le serveur ne
  contacte que le service de favicons, ou le site lui-même s'il est un onglet de la config. Jamais une
  adresse venue de la page.
- Pas de contrôle du système dans ces écrans (`<select>`, sélecteur de couleur) : `Pick`, `ColorSwatches`,
  `askNameColor()`.
- Ctrl+Tab : jamais de `preventDefault` dans `before-input-event` sur un appui : Chromium ignore ensuite les relâchements, celui de Ctrl compris. Le blocage se fait dans `preload.js` et `guest-preload.js`.
- Liens et clic droit des sites : main.js demande à la page (`window.__homedashRoute`,
  `window.__homedashMenu`, via `executeJavaScript`) ; absents (page ancienne) = navigateur / rien. Les
  actions reviennent par `homedash:guest`, limitées aux webviews connues (`guests`) et à une liste fixe.
- Webview masquée = garée hors écran (`.is-parked`), pas `display: none` : elle doit continuer à suivre
  son titre (les compteurs).
- Vue scindée (#160) : les sites déjà montés sont posés en grille par CSS (`.xtab.is-tiled`, `position: fixed` aux
  coordonnées de la case), **jamais reparentés** (une webview déplacée se recharge) ; hors grille ils restent garés.
  Le muet automatique se calcule là où `muted` est passé (`effectiveMuted`) : le muet manuel prime. Les touches sont
  décidées dans `guest-preload.js` (seul à voir si le focus est dans un champ), d'après la table que la page tire de
  `splitView.ts` (`interceptTable`) et envoie à `main.js` (`homedash:split-config`) ; table vide en Messagerie et vue
  fermée : rien retenu, rien relayé. Touches **physiques** (`event.code`, jamais `event.key` : Alt donne des symboles
  sur Mac, Maj des majuscules) ; la table a une liste avec Maj (`shift`) à part. Échap est relayé sans être retenu. Les sélecteurs des sites sont tous dans
  `site-adapters.js`.
- Vue scindée, touches envoyées par homedash à un site (`site-adapters.js`, `sendKey`) : le préload du site les
  retiendrait (L, flèches… sont dans sa table) et on tournerait en rond. `main.js` annonce donc la touche
  (`homedash:split-pass`) et **attend l'accusé** (`split-pass-ok`, 300 ms au plus) avant d'envoyer ; le préload laisse
  passer ce keydown une fois (500 ms). Cas limites : accusé perdu = la touche part quand même (au pire retenue, une fois,
  puis plus rien) ; rien n'est envoyé si le focus du site est dans un champ (le « j » irait dans un brouillon) ; une
  action envoyée en touche (X) renvoie toujours « faite » : homedash ne sait pas si le site l'a prise. La molette
  synchronisée (`createWheelSync`) pose son anti-écho **après** l'attente de la taille de la page (bornée à 100 ms).
- Vue scindée, molette (#177) : le préload signale **toute** molette vue ouverte (`{ dy, shift, sideways }`) ; `main.js`
  décide qui suit (`wheelTargets` : synchro, Maj qui l'inverse) et passe **toujours** par `createWheelSync`, même sans
  destinataire : c'est lui qui absorbe les échos. Quatre pièges : (1) un panneau gardait des échos en attente (pages lentes
  qui fusionnent les molettes) et sa vraie molette était avalée, d'où « un seul panneau pilote » : la souris qui **entre**
  dans un site (`mouseover` sans `relatedTarget`, `enter`) oublie ses échos (`forget`) ; (2) une molette envoyée par
  homedash pour une touche (J, N, Espace… repli `wheel()`) est notée d'avance comme écho (`hooks.wheel` → `expect`),
  sinon la synchro la recopiait et Maj + touche défilait les autres plusieurs fois ; (3) Maj + molette d'une souris arrive
  **horizontale** (Windows, et macOS) : `sideways`, la valeur horizontale sert de verticale et le panneau d'origine reçoit
  lui aussi la molette (`self`) ; vue ouverte (Flux **et** Messagerie : la trempe a vu le même retard dans les deux), la
  molette horizontale native est alors **bloquée** (`blockSideways`, écouteur non passif posé seulement vue ouverte,
  retiré à la fermeture : `blockWanted`), sinon elle freinait le panneau d'origine et les panneaux se désalignaient
  (trempe : 199 px au lieu de 600) ; une molette horizontale sans Maj (trackpad) n'est jamais touchée. (4) Un `mouseover` provoqué par le contenu qui défile sous une souris immobile n'est **pas** un geste
  (`pointerMoved` : même position d'écran que le dernier évènement de souris), sinon le son sautait de panneau après la
  molette et la vidéo active se mettait en pause. `forget` n'oublie rien moins de 150 ms après une vraie molette : l'élan d'un trackpad
  qui traverse un panneau ne doit pas libérer ses échos. Une vraie molette (pas un écho) est relayée à la page comme un
  survol, le son la suit ; seulement quand le panneau qui défile change (ou toutes les 500 ms), pas à chaque cran.
- Vue scindée, pause des vidéos (#168) : les `<video>` en lecture d'un panneau sans le son reçoivent `data-hd-paused`
  puis `pause()` ; `window.__hdHold` fait remettre en pause une vidéo que le site relance seul (écouteur `play`) ;
  la reprise ne relance que les vidéos marquées (une pause à la main n'est jamais défaite). Renvoyée à chaque chargement
  de page ; limite : une vidéo dans un shadow DOM fermé ou un iframe d'une autre origine n'est pas vue. À la fermeture,
  seul le site affiché reprend (`CLOSE_KEEPS_PARKED_PAUSED`, `splitView.ts`).
- Pause quand je n'y suis pas (#175) : clé **additive** `CustomTab.pauseHidden` (absente = défaut du code, **aucune étape
  `migrate()`**) : `pauseHiddenOf(t) = t.pauseHidden ?? !catalogBackground(t)` (`catalog.ts`), où le catalogue marque
  `background: true` les sites reconnus **par leur adresse** (`siteOf`, raccourcis compris). Décision de Paco : les apps
  de scroll (X, Instagram, TikTok…) ne doivent **pas** jouer en fond ; les lecteurs média (YouTube, Spotify, Twitch,
  Netflix, Plex…) et les appels / messageries (Meet, Zoom, Discord, WhatsApp…) **ne sont jamais coupés** (couper un
  appel est pire que le bruit). Comme `use` (veille, chargement), `catalogTab()` écrit le réglage sur un site créé et
  `adviceFor()` le propose aux existants (jamais appliqué tout seul). **Un seul mécanisme avec #168** : l'effet de
  `App.tsx` (« Pause des vidéos ») calcule `pauseWanted` (vue) OU `hiddenPauseWanted` (#175), mêmes `pause`/`resume` et
  même script (`PAUSE_SCRIPT`, maintenant `video` et `audio`) ; `pausedNow[k].view` garde la raison « vue » à part, sinon
  décocher la case ne relancerait pas un site que la vue a lâché. « Affiché » = la grille d'une vue ouverte, sinon l'onglet
  courant hors recherche ; une copie de vue n'est pas un site : elle n'a pas le réglage du site d'origine ; elle ne se cache que si un panneau agrandi la gare, et suit alors la règle de la vue (#168 : en pause tant qu'elle n'a pas le son). Fermer
  une vue ne relance pas un site garé dont #175 s'applique. Limites : média dans un shadow DOM fermé, iframe d'une autre
  origine, `new Audio()` hors du DOM, WebAudio : non vus ; un son court (notification) en cours au masquage reprend à
  l'affichage.
- Vues scindées enregistrées (#169) : clé **additive** `config.splitViews` (absente = aucune vue, défaut dans le
  code), donc **aucune étape dans `accounts.migrate()`** ; `store.validateConfig` la contrôle avant toute écriture
  (sauvegardes, restauration et export complet reprennent `config.json` en entier : testé). Une vue garde des **id de
  sites**, jamais un onglet temporaire ni un container Docker (« Enregistrer » le dit). Fichiers :
  `src/lib/splitViews.ts` (pur), `src/lib/splitView.ts` (modes, clavier, son), `SplitView.tsx` (barre et grille),
  `SetSplit.tsx` (Réglages).
- Vue scindée, Échap : il ferme la couche du dessus, jamais la vue en plus. Une couche flottante (menu, liste de choix,
  fenêtre) **porte `role="dialog"`, `"menu"` ou `"listbox"`** : c'est ce que `layerOpen()` cherche (`LAYER_SELECTOR`,
  `splitView.ts`), il n'y a pas de liste de classes à tenir à jour. Un Échap tapé dans un site arrive deux fois (la page
  ferme sa couche, puis le relais du site) : le 2e est ignoré 300 ms quand une couche était ouverte. `keepOnTab` : ouvrir
  une vue depuis Réglages ou Activité change de page, et ce changement ne doit pas refermer la vue qu'on ouvre.
- Principe de Paco : **homedash n'a pas vocation à devenir un navigateur web mais un dash avec les sites principaux.** La
  vue scindée est pensée d'abord pour doomscroller (TikTok / X / Instagram) et suivre plusieurs messageries (Instagram +
  Discord) ; elle peut servir ailleurs, mais ces deux usages priment. Ne pas diverger du but original : ni barre
  d'adresse, ni historique, ni navigation libre dans les panneaux. Chaque ajout doit servir ces deux usages, sinon on le
  signale dans l'issue au lieu de le faire.
- Vues enregistrées dans la barre (#172) : une vue est une entrée de la barre comme un site (`before` : devant quel site,
  `folder` : dans quel dossier, `ratios` : proportions ; clés additives, absentes = à la fin, hors dossier). Il n'y a **pas
  de vue jetable** : toute vue est enregistrée. Composition **fixe** (pas de sélecteur de site dans les panneaux) sauf en
  mode édition (« Modifier la vue… »). Agrandir = X (Z = « panneau 2 haut » en AZERTY, table de mixage).
- Les cases du menu Options d'une vue enregistrée ne sont **pas** gardées à la réouverture : voulu (décision de Paco). Le
  type et les cases d'une vue se changent par « Modifier la vue… », qui les enregistre dans `prefs`.
- **Le mode décide, deux cases restent** (#177, décision de Paco : trop d'options pour un comportement qui doit être
  évident). Flux = table de mixage et raccourcis toujours actifs, pause des panneaux sans le son toujours active, son au
  **dernier geste** (survol, molette, touche de mixage, chiffre, clic ; la souris qui sort ne coupe rien) ;
  Messagerie = tous les sons, jamais de pause, aucune touche. Cases : *Défilement synchronisé* (défaut **selon le mode**,
  `syncDefault` : cochée en Flux, c'est l'usage du doomscroll à plusieurs ; décochée en Messagerie, comme avant ; changer
  de mode, `withMode`, remet ce défaut) et *Actions par site* (un J'aime par erreur est le seul vrai risque, donc ça se
  coupe ; grisée en Messagerie, où elle est sans effet), les mêmes dans les deux modes. Plus de « Le son suit », raccourcis, mixage, pause, garder le son, ni
  « Personnalisé » : ne pas les recréer. Le clavier AZERTY / QWERTY est détecté ; le choix manuel reste **seulement**
  dans Réglages (`ui.split.keyboard`, lu par `normalizeKeyboard`) et ne change que les étiquettes : les touches sont
  physiques. **Vues d'avant**, sans migration : `normalizeSplit` garde `mode`, `sync` et `actions` (même sens) et
  ignore les clés disparues (`LEGACY_SPLIT_KEYS`, jamais renvoyées) ; l'ancien « Personnalisé » redevient Messagerie si
  le son était à tous, sinon Flux ; `store.validateConfig` accepte toujours les anciennes clés, sinon une config ancienne serait refusée à
  l'écriture.
- Modificateurs de la vue (#177, « layout à la gamer », identiques Mac et Windows) : **Maj = tous les panneaux**
  (touches de mixage dans leur sens, flèches ; Maj + molette inverse la synchro). Les flèches visent le
  panneau **sous la souris** (sinon l'actif) et lui donnent le son, une touche de mixage toujours son panneau (qui prend
  le son). Un **chiffre seul** (& é " ' en AZERTY ; `Digit1`..`4` et pavé numérique) choisit le panneau (#191, décision de
  Paco : « Alt ne sert à rien en doomscroll ») ; Alt+chiffre marche toujours, sans être mis en avant ; Maj+chiffre reste au
  site (en AZERTY c'est le chiffre à taper), jamais dans un champ de saisie ;
  **J K, N P et Espace ne sont plus pris** (#193, décision de Paco : « soit je fais A Q Z S E D R F, soit j'utilise la souris ;
  les flèches c'est intuitif, le reste pas vraiment » : J K doublonnaient les flèches, N P et Espace la souris) : ils vont au site
  (J K : tweet suivant sur X ; Espace : lecture / pause sur TikTok) ; ne pas les recréer. Le champ `page` de l'action `scroll`
  reste dans le type, plus aucune touche ne le pose. Ctrl et ⌘ jamais pris ; agrandir et les actions par site ne prennent
  pas Maj (pas de « J'aime » à tous). Les clics avec Maj ne sont pas interceptés.
- Vues Flux et Messagerie (#172) : le type est stocké dans la vue (`splitViews[].prefs`, absent = réglages du moment) ;
  Flux = copies (`copies[]`, une webview de plus sur la **même partition**, page à part, démarre sur `tab.url`, clé
  `copy:<case>`, fermée avec la vue ; ni compteur ni Activité ni onglet temporaire), Messagerie = vrais sites. La copie est
  posée en `position: fixed` sur l'emplacement de son panneau (comme un site réel), jamais recréée à l'agrandissement.
  Pas d'onglet temporaire dans un panneau ni de vue temporaire (principe « pas un navigateur », décision de Paco).
- **Flux = toujours des copies, Messagerie = toujours les vrais sites** (#179, décision de Paco : « mon onglet Instagram
  ne doit pas être synchronisé avec la tuile : un autre lien avec les mêmes cookies, c'est tout »). Le type décide seul
  (`copiesFor(viewMode(v, défaut de Réglages))`, `splitViews.ts`) ; le `copies[]` stocké n'est **plus lu** : une vue Flux
  d'avant #172 n'en avait pas et ouvrait les vrais sites, liés à leur onglet (même défilement, même vidéo). Sans migration ;
  il est encore écrit, à la même valeur, pour les applis d'avant. Plus de bascule « Copie / Site réel » par panneau ;
  changer le type (`onProfile`) remplace tout de suite les panneaux. **Le compteur d'une vue Flux vaut 0** (décision :
  une copie n'a ni compteur ni notification ; avant, une ancienne vue Flux comptait ses vrais sites). Hors de l'appli
  (navigateur), une copie est un `<iframe>` sur l'adresse du site (`copyFrame`, même bac à sable que `CustomTabView`) : la
  page doit marcher sans l'appli ; un site qui refuse d'être encadré le dit dans son panneau. Limite, comme #175 : après
  Messagerie → Flux, un site sans « pause quand je n'y suis pas » (YouTube, Discord…) garé continue de jouer derrière les
  copies.
- **Vue Flux : dernière adresse de chaque copie** (#180, décision de Paco : reprendre les reels là où il en était, sans
  garder les copies ouvertes, ~140 Mo chacune). Clé **additive** `splitViews[].last` (adresse http(s) ou `null` par
  panneau ; absente = rien de noté, jamais écrite vide), sans migration ; même borne (`LAST_MAX`, 2048) et même règle
  (`^https?://`) côté page (`isPageUrl`) et serveur (`store.validateConfig`), testé des deux côtés. **Vie privée** :
  `cleanUrl` retire `#…`, `user:pass@` et tout paramètre dont le nom contient token, auth, code, key, pass, secret, sig,
  session ou jwt (ligne dans `PRIVACY.md`). Notée sur `did-navigate` / `did-navigate-in-page` des copies (`CopyPane`,
  `navOk` : réponse HTTP ≥ 400 jamais notée ; `navFail` : un échec rend la dernière bonne adresse, sauf -3 chargement
  remplacé et -302 schéma inconnu) ; **une navigation qui n'est pas une page web (about:blank, page d'erreur, data:) ne
  note rien, pas même `null`** : avant de quitter, recharger (⇧⌘R) ou se mettre à jour, `unloadGuests` (main.js) charge
  about:blank dans **toutes** les webviews, copies comprises, et noter `null` effaçait toutes les adresses (trempe) ;
  seule une vraie page d'un autre site fait repartir de l'accueil ; même site au `www.` et à http/https près ; l'accueil n'est jamais noté (comparé au `/`
  final, au `www.` et à http → https près). À l'ouverture, `startUrl`, lue **à la création** de la copie seulement
  (`useState`) : changer `last` ne recharge jamais une copie ouverte.
  **Écriture** (`src/lib/lastKeeper.ts`, testé) : 5 s après la dernière navigation, **au plus tard 60 s après la première
  navigation non écrite**, jamais plus d'une fois par 30 s ; tout de suite à la fermeture, au changement de vue, avant
  d'ajouter une vue et quand la page est cachée ou quittée (`visibilitychange`, `pagehide`, `beforeunload` : au mieux, la
  requête peut ne pas partir si l'appli est tuée) ; seulement si les adresses changent. Toute écriture de config part de
  `latest` (`useConfigState` : la config la plus récente, écritures en cours comprises), jamais de l'état React du dernier
  rendu : sinon « Ajouter une vue » suivi de l'écriture des adresses en attente réécrivait l'ancienne config et effaçait
  la vue neuve. Écriture discrète (`persist(…, { quiet, rebase })`) : pas de toast ; sur un 409, relecture en silence et
  un seul nouvel essai, sans dialogue. **Côté serveur**, une écriture qui ne change **que** `last` (`onlyLastChanged`,
  décidé en comparant les deux configs aux clés triées, vues ramenées à 4 cases des deux côtés comme les écrit la page,
  jamais sur la foi de la page) est écrite sans `backupConfig()`
  (la sauvegarde d'avant reste celle d'un vrai réglage) ni `reloadAll()` (ni relecture GitHub ni scan Local pour une
  navigation). Pendant « Modifier la vue », rien n'est noté ; Annuler repart de l'enregistré (`open(…, { reset })`).
  Enregistrer : un panneau dont le site change perd son adresse (`keepLast` ; échanger deux sites oublie les deux,
  voulu : chaque adresse appartient à son site), passer en Messagerie les efface toutes. Clic droit → *Repartir du début*.
- **Mode focus d'une vue scindée** (#183, demande de Paco : « ya du blanc, c'est dommage » en ⌘⇧F). `canFocus(site, vue)`
  (`splitView.ts`) : permis sur un site ou une vue ouverte, même sur l'accueil ; le focus s'oublie à la fermeture de la vue
  (`App.tsx`). Les règles de masquage de la barre du haut sont sous `.app.is-focus`, **pas** `.app.is-site.is-focus` (une vue
  sur l'accueil n'a pas `is-site`). Pièges, tous mesurés : (1) `.split-root` se place sous `--strip-h`, hauteur **mesurée** de la
  barre, que le `transform` de focus ne change pas : en focus la racine est à `top: 0`, sinon bande vide ; (2) la racine devient
  **transparente, traversable** (`pointer-events: none`) et passe à `z-index: 6` : la barre de la vue, surcouche qui revient
  avec la barre du haut, doit être au-dessus des copies (`z-index: 5`, dans la **même** racine, donc la barre est à 8) ; un
  fond `.app.is-focus:has(.split-root)::before` (z-index 4, sous les copies) évite que la page du dessous se voie entre les panneaux ;
  (3) la barre de la vue se place sous la barre du haut grâce à `--focus-bar-top`, mesurée (`offsetHeight` ignore le
  `transform`) : `--topbar-h` n'est **jamais posée** (son repli 0 est partout), ne pas s'en servir ; (4) `:has()` ne
  s'imbrique pas dans `:has()` : la règle est ignorée en entier, sans erreur ; (5) l'en-tête de panneau reste (numéro, site, son,
  agrandir), compact, car le son et le panneau actif doivent rester lisibles ; (6) le pied de page de l'accueil (z-index 40) passait
  par-dessus le bas des panneaux : caché tant qu'une vue est ouverte ; (7) **la racine à `pointer-events: none` est héritée par
  les copies** (filles directes de la racine) et la grille, plein cadre, avalait la souris des vrais sites de Messagerie
  (dessous, z-index 5) : en focus, ni clic ni molette n'arrivaient aux pages (le vérificateur : 0 / 0, alors que la géométrie
  était parfaite). Seuls l'en-tête, la barre de la vue et les séparateurs captent la souris ; les copies la reprennent
  (`auto`) ; **toute règle qui pose `pointer-events: none` sur une racine se vérifie par de vrais clics et de vraie molette
  comptés dans les pages**, pas par des rectangles ; (8) l'espace entre deux panneaux est celui du séparateur (6 px) plus les bordures : 8 px en focus.
- **Revue UX/UI de la vue scindée** (#184). Décisions : l'état du son est une **icône SVG** (`SoundIcon`), jamais un emoji (un emoji
  ignore `color` : le vert « a le son » ne se voyait pas, et le contraste était de 3 à 3,8:1) ; un panneau Flux sans le son
  affiche **En pause** dans son en-tête, pas de voile (les copies sont au-dessus de la grille, un voile serait invisible) ;
  **Flux avant Messagerie** partout (`MODE_LABELS`, lexique) ; ⓘ est un bouton qui ouvre une bulle `role="dialog"`
  (`layerOpen()` la voit), jamais l'infobulle native (688 caractères). **Lancer une recherche ferme la vue** : voulu (#160),
  les résultats prennent la place. Pièges : (1) `.split-menu.split-bubble` (et non `.split-bubble` seul) : `.split-menu`
  est défini plus loin et écrasait la largeur ; (2) le menu Options et la bulle sont des portails dans `<body>` : sans
  `focus()` à l'ouverture et sans piège de Tab, ils étaient injoignables au clavier ; (3) la zone sensible d'un séparateur
  (16 px) est obtenue par une marge négative (le visuel et l'espace ne changent pas) ; (4) `.split-copy` a `background:
  var(--bg)`, pas `#fff` : un coin blanc perçait au bout d'une barre de défilement ; (5) les flèches d'un séparateur
  **n'écrivent pas la config à chaque appui** (une flèche tenue = une écriture + `reloadAll()` par répétition, mesuré : 5 PUT
  pour 5 appuis) : aperçu à chaque appui, écriture 600 ms après le dernier ou à la sortie du séparateur ; (6) la zone de prise
  d'un séparateur est une marge négative : il doit être **au-dessus des copies** (`z-index: 6` > 5), sinon elles la mangent
  (12 px réels au lieu de 16) ; (7) en mode focus, Échap dans Options **lâche** le focus au lieu de le rendre au bouton : un
  bouton gardé au focus clavier (`:focus-visible`) laisse les barres affichées sans fin ; (8) *En pause* ne s'affiche que dans
  l'appli (`desktop.splitDo`) : la pause n'existe pas dans un navigateur ; (9) la barre d'une vue ouverte est compacte (32 px),
  mais le composeur garde ses pastilles à 44 px (`.svc .split-chip`).
- Un lien s'ouvre en onglet **dans son espace** : le dash (`DASH` = `links`) ou un site (`x:<id>`),
  noté dans `tab.parent` (`openChild`, `spaceOf`). Barre du haut = l'espace affiché et ses onglets ;
  barre de gauche = sites et onglets temporaires **sans** espace. Espace disparu = onglet temporaire seul.

**Docker** (`docker.ts`)
- Le socket donne le contrôle de la machine : une seule requête, `GET /containers/json?all=1`, écrite en dur. Rien d'autre,
  ni démarrer ni arrêter. Contacté seulement si `docker.enabled`, ou `?probe=1` depuis Réglages. Testé.
- Les lignes sont calculées : jamais dans `tabs` de la config (ids `dk-…`). La place du dossier reste dans le navigateur
  (`homedash:rail-docker`), celle des autres dans `tabFolders[].before`.
- Éteints : seulement les projets Compose, sinon les restes de `docker run` envahiraient la liste.

**Performance** (revue du 2026-10-20)
- Chaque site chargé dans l'appli = un processus de 100 à 400 Mo : montés au démarrage, un par un, seulement si
  `preloads()` (sites à non-lus), sinon au premier clic ; `sleep` les décharge.
- Sondages : arrêt page cachée (`usePageVisible`), et `sameOr()` (pas de `setData` si rien n'a changé :
  sinon toute la page se redessine). GitHub sans page : `accounts.SLOW_EVERY` (3 min).
- CPU dans l'appli (#202) : `percentCPUUsage` est la moyenne depuis le **dernier appel** à `getAppMetrics()`, d'où
  qu'il vienne. Ne jamais la lire pour une mesure : `cpuMeter()` (`desktop/cpumeter.js`), un lecteur par usage, sur
  `cumulativeCPUUsage`.
- `accounts.remoteVersion()` ne bouge que si le distant change : chaque nouvelle version relance un
  scan Local complet du disque.
- Une écriture de config déclenche `reloadAll()` (relecture GitHub) : ne pas écrire à chaque
  navigation (cf. onglets temporaires gardés). Seule exception : une écriture qui ne change que `splitViews[].last`
  (#180, `onlyLastChanged`).

**Front**
- Erreurs : jamais de jargon à l'écran (nom de fichier, code HTTP, `Failed to fetch`). `shown(où, e)`
  (`src/lib/errors.ts`) donne la phrase lisible et note le détail au journal (`errlog.ts`,
  Réglages → Diagnostic). Serveur injoignable = passager : la page réessaie seule.
- `reloadAll()` est le seul chemin après une écriture de config côté serveur.
- Tout déclenchement manuel du polling relance la boucle (`pulse`), pas seulement `load()`.
- Couleurs de signal via `--sig-*` (lisibles en thème clair) ; pas de teinte claire en dur dans `color:`.
- Champs login/jeton : `autoComplete="off"` + `data-1p-ignore` / `data-bwignore` / `data-lpignore`.
- `navigator.clipboard` et `Notification` sont **absents** hors localhost/HTTPS : tester avant d'appeler.
- `src/styles/index.css` : l'ordre des imports **est** la cascade.
- Carte Repos : `repos.items[].in` (absent = `['github']`) dit dans quel onglet chaque repo apparaît.
  `normalizeConfig` met toujours `repos` dans les deux listes d'onglets et filtre par onglet ; une carte
  sans repo pour cet onglet n'est pas affichée. Ce sont les boutons GitHub / Accueil qui décident.
- Tailles d'affichage : `SIZE_LIMITS` (config.ts) — 0 ou vide = défaut, sinon bornées ; une taille à 0 px
  cassait la grille. Les défauts = le preset 49" (`DISPLAY_PRESETS`) ; la page ne descend jamais sous
  1 400 px (`base.css`), sinon 60 % rendrait un portable illisible.
- Barre du haut et pied de page ont un `backdrop-filter` : tout `position: fixed` déclenché depuis eux
  (modale) passe par `createPortal(…, document.body)`, sinon il se cale sur la barre et non sur l'écran.
- Recherche : une nouvelle source = un `kind` dans `Hit`, son `rank()` dans `useSearch`, sa ligne dans
  `SearchResults`, sa carte dans `SearchPreview` et sa portée dans `SEARCH_SCOPES` (sinon elle n'apparaît
  que dans « Partout »). Un dépôt local homonyme d'un repo suivi est montré
  dans la carte du repo, pas en doublon.
- Panneau Infos : groupes et infos désignés par **index** (`InfoRef`), donc `normalizeInfos()` garde les
  groupes vides — en filtrer décalerait les index et l'édition viserait la mauvaise ligne.
- Les valeurs « secrètes » du panneau Infos sont en clair dans `config.json` : le masquage n'est qu'à
  l'écran (et hors recherche). Ne jamais les journaliser ni les mettre dans un message d'erreur.
