# AGENTS.md — pour les IA (Cursor, Codex, Copilot…)

**Lis `CLAUDE.md` en entier avant toute modification** : c'est lui qui fait foi (règles du code,
fonctionnalités principales, livraison). `ARCHITECTURE.md` donne les fichiers et les routes.

L'essentiel, au cas où :

- homedash sert à toute l'équipe ; ce qui est poussé sur `main` arrive chez chacun à sa prochaine mise
  à jour.
- **Avant de toucher une fonctionnalité principale** (liste dans `CLAUDE.md`), arrête-toi et préviens :
  « ⚠️ Attention : ceci change *<fonctionnalité>* : *<effet pour les utilisateurs>*. Tout le monde
  l'aura à sa prochaine mise à jour. On continue ? » N'écris rien sans un « oui » explicite.
- Zéro dépendance au runtime (Node seul pour `server/`, React seul, Electron seul pour `desktop/`, à part les deux
  bibliothèques d'extensions, seule exception : voir `CLAUDE.md`) ; l'onglet Local n'écrit ni n'exécute rien ;
  les jetons ne quittent jamais `data/secrets.json` ; `data/` n'est jamais écrasé ni versionné.
- Branches : `<qui>/<type>/<nom>` (`paco/feature/catalogue-sites`), type parmi `feature`, `fix`, `refactor`, `docs`,
  `chore` (détail dans `CLAUDE.md`).
- Un sujet = une branche, fusionnée dans `preprod` sans approbation ; `preprod` vers `main` =
  **une** version (une entrée de `CHANGELOG.md`), le tag se pose tout seul à la fusion.
- Pas de push direct sur `main` ni `preprod` : une pull request, approuvée par le propriétaire pour `main`. Avant :
  `git pull --rebase`, `git fetch --tags`, typecheck et tests au vert ; jamais de `push --force`.
- La 1.x (Python, `backend/`, Docker sur :7777) n'existe plus : traduis vers `server/*.ts` au lieu de la
  recréer. Correspondances dans `CLAUDE.md` (« Depuis la 1.x ») et `docs/MIGRATION-2.0.md`.
