# Journal du dev

Où en est le dev : ce qui est fait sur les branches et pas encore publié. Ce fichier n'est pas livré dans
l'appli et ne déclenche aucune version. Règles : `CLAUDE.md`, « À chaque livraison ».

## Sauvegardes, transfert et connexions (#201)

Branche `paco/feature/sauvegardes-connexions`, pas fusionnée.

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
