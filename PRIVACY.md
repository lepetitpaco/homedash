# Confidentialité

**homedash ne collecte rien.** Pas de compte, pas de serveur homedash en ligne, pas de statistiques
d'usage, pas de pisteur, pas de publicité. Tout reste sur ta machine.

## Ce qui est stocké, et où

Dans le profil de l'appli : `~/Library/Application Support/homedash` (Mac), `%APPDATA%\homedash`
(Windows).

| Quoi | Où |
| --- | --- |
| Liens, notes, réglages, compteurs d'ouverture, historique de la cloche, stats Basecamp (effacées à la déconnexion) | `data/` |
| Jetons GitHub, Basecamp (et Trello) | `data/secrets.json`, lisible par toi seul ; jamais envoyés à la page ni mis dans une sauvegarde simple |
| Notifications de tes sites recopiées dans la cloche (appli de bureau) | **en mémoire seulement** : jamais écrites par homedash, ni au journal, ni envoyées ailleurs (le navigateur intégré garde, comme Chrome, les notifications d'un service worker dans les données du site) |
| Connexions de tes sites (cookies de Gmail, Chat…) | le profil de l'appli, comme dans un navigateur ; y compris les cookies « de session » (voir ci-dessous) |
| Sauvegardes automatiques | `data/backups/` |
| Journal d'erreurs, et journal de performance s'il est activé (30 jours) | `data/`, jamais envoyés |
| Dernières pages vues dans les vues Flux (une adresse par panneau, sans `#…` ni paramètre de jeton ou de code), pour reprendre où tu en étais ; *Repartir du début* les efface | `data/` et ses sauvegardes, jamais envoyées ailleurs |
| Extensions ajoutées (appli de bureau) et ce qu'elles enregistrent | le profil de l'appli (`Extensions/`), jamais dans `data/` ni dans une sauvegarde |

**Cookies « de session »** : un site les pose pour qu'ils disparaissent à la fermeture. L'appli de bureau les écrit
sur le disque avec une date à 90 jours (le délai repart quand le site repose son cookie), pour ne pas te
déconnecter à chaque redémarrage ou mise à jour. En contrepartie, ces connexions restent dans le profil, sans
chiffrement ajouté par homedash : quelqu'un qui peut lire tes fichiers peut les reprendre. *Effacer les données
de ce site* (clic droit) les retire.

L'**export complet** (pour changer de machine) emporte réglages, notes, jetons et cookies des sites,
**chiffrés** par le mot de passe que tu choisis (pas le reste du stockage des sites). Désinstaller l'appli et supprimer ce dossier efface tout.

## Ce qui sort de ta machine

Uniquement vers les services que tu branches, avec tes propres accès :

| Vers | Pourquoi |
| --- | --- |
| GitHub (`api.github.com`) | Tes repos, branches, PRs, workflows en cours, revues demandées, commentaires récents (leur texte n'est pas gardé) ; la création d'une issue quand tu la demandes ; la recherche de mises à jour (Releases de homedash) |
| Basecamp (`launchpad.37signals.com`, `*.basecampapi.com`) | Tes tâches, en lecture ; pour 📊 Stats, les tâches et cartes de tes projets (à l'ouverture du panneau, ou en arrière-plan si tu l'actives) ; le rapport que tu publies, au clic |
| Trello (`api.trello.com`), si branché | Tes tableaux, en lecture ; le rapport que tu publies, au clic |
| Le service d'icônes (Google Favicons par défaut) | Le nom de domaine de tes liens, pour afficher leur icône. Désactivable : *Réglages → Affichage → Icônes des sites* |
| jsDelivr (`cdn.jsdelivr.net`) | Les icônes des sites ajoutés depuis le catalogue, ou ceux auxquels tu appliques la configuration recommandée |
| Trello (`trello-members.s3.amazonaws.com`), si branché | Les photos de profil des membres de tes tableaux |
| Tes sites et tes liens | Comme un navigateur : quand tu les ouvres, ou pour le voyant d'un lien *surveillé* |

Rien d'autre : rien n'est envoyé à l'auteur de homedash, ni à personne en dehors de ce tableau. Seule
exception, ce que tu ajoutes toi-même : une **extension de navigateur** (*Réglages → Mes sites → Extensions*,
appli de bureau, aucune par défaut).

- Elle agit sur tes sites comme toi : elle voit et modifie ce qu'ils affichent, ce que tu y tapes (mots de passe
  compris), lit leurs **connexions** (cookies : ceux que la page voit, et tous si elle a la permission `cookies`), utilise
  ce qu'eux peuvent utiliser (presse-papiers, micro, caméra, notifications) et contacte ce qu'elle veut sur internet.
  Avec la permission `nativeMessaging`, elle peut parler à un programme installé sur ta machine qui l'accepte.
  N'ajoute que des extensions que tu connais.
- Elle ne touche ni la page homedash, ni son API et ses jetons, ni tes fichiers : depuis les sessions de sites, toute
  requête vers homedash est annulée (les fichiers de Mes sites s'ouvrent dans une session à part, sans extension).
- La fenêtre du Chrome Web Store est une page de Google, avec sa propre connexion, séparée de tes sites ; aucune
  extension n'y tourne. Le téléchargement et la recherche de mises à jour (au démarrage puis toutes les 5 h) passent
  par les serveurs de Google, en https seulement, qui reçoivent l'identifiant et la version de tes extensions. Sans
  extension, rien n'est demandé.

## Ta machine

- L'appli **n'ouvre aucun port** : rien n'écoute sur ta machine. Seule l'option *Accès depuis le
  navigateur* (désactivée par défaut) ouvre `localhost:7777`, joignable depuis ta machine seulement.
- L'onglet **Local lit** tes dossiers de code sans rien y écrire ni lancer de commande.
- L'option **Docker** (désactivée par défaut) lit la liste de tes containers sur ta machine, sans rien y changer ni l'envoyer ailleurs.
- Le code est ouvert : tout ceci se vérifie dans ce dépôt (`server/`, `desktop/`).

Une question : [ouvre une issue](https://github.com/lepetitpaco/homedash/issues/new).
