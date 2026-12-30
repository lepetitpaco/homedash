# Journal du dev

Où en est le dev : ce qui est fait sur les branches et pas encore publié. Ce fichier n'est pas livré dans
l'appli et ne déclenche aucune version. Règles : `CLAUDE.md`, « À chaque livraison ».

## paco/fix/perf-entretien (#202)

- Journal de performance : CPU détaillé par processus (appli, affichage, serveur, page, sites…), fenêtre visible
  contre cachée, dans Réglages → Aide et dans le texte à copier. Sites qui ont du son notés.
- Mesure du CPU corrigée : elle ne couvrait que les dernières secondes avant le relevé, pas les 5 minutes. Les
  chiffres de CPU d'avant ne sont pas comparables.
- Contrôle de mise à jour : un GitHub injoignable au réveil est réessayé (10 s, 30 s, 1 min 30) avant d'être
  signalé.
- Electron 44.13.4 ; mises à jour mineures et correctives des dépendances. Electron 45 attendra : il change la façon
  dont les sites en arrière-plan sont vus (voir #202).
