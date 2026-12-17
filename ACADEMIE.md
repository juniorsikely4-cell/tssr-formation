# Académie TSSR

## Audit initial du commit 49f769e

81 chapitres dont 23 modules avec quiz, 463 fiches, 17 domaines et 1 086 associations acceptées par le vérificateur. Le filtre de proximité thématique ne garantit pas la justesse technique. Les cartes ont déjà un système de boîtes et les modules proposent un suivi déclaratif. L’export et le vérificateur échouent sans base préconstruite et créent alors une base vide.

## Plan de livraison

1. Fiabiliser le démarrage, contrôler les données exportées et les plans IP.
2. Relier cours, carnet, favoris, mesures de réussite et sauvegardes. Rendre l’export disponible hors ligne.
3. Proposer des simulations locales et des exercices corrigés, commencer par le diagnostic réseau en entreprise.
4. Valider chaque TP dans son environnement natif, enrichir les leçons par niveau et documenter les sources. Contrôler les vidéos, les flux et les référentiels datés.
5. Étendre les parcours avancés, le centre professionnel, les missions et les ressources. Valider les usages mobiles et les anciens liens avant publication.

## Livraison sur la branche academie

- Accueil personnel avec dernier cours, notes, favoris, parcours et résultats par domaine. Les neuf parcours utilisent les cours du catalogue et suggèrent en priorité les chapitres sous 70 % après trois réponses. La maîtrise pratique reste à apprécier séparément.
- Dans chaque chapitre, le sélecteur de niveau ouvre la définition, la situation ou le détail technique de chaque fiche associée. En grand écran, le sommaire est latéral. Les 58 cours complémentaires ont un quiz de vocabulaire aléatoire. Les erreurs des cartes influent sur l’ordre de révision.
- La nouvelle fiche Dépôt de paquets répare un renvoi vers la fiche elle-même. La base contient 464 fiches et 1 087 associations. L’audit détecte les mentions sans cible, les entrées incomplètes, les index de réponse invalides et les conflits d’adresses statiques dans les plans structurés. Il ne valide ni le contenu des commandes ni les instructions libres des TP.
- Veille enrichie de quatre flux RSS dont le format a été vérifié avec le lecteur du projet. Les dates absentes ne sont plus remplacées par l’heure de collecte. Les flux Atom peuvent indiquer une date de mise à jour. La disponibilité des sources reste externe.
- Les données personnelles restent dans le stockage du navigateur. Les sauvegardes JSON sont en clair. Le rétablissement remplace les données pédagogiques après confirmation. Les journaux de laboratoire et l’oral ont leurs propres téléchargements. Les simulations sont réinitialisées en quittant la rubrique.
- Le cache de l’export fonctionne sur HTTPS ou localhost après installation du service worker. Les vidéos, polices non mises en cache, liens externes et mises à jour de la veille nécessitent du réseau. Fermer les onglets précédents pour activer une nouvelle version. La version serveur avec API ne s’installe pas hors ligne.

## Recette

Depuis la racine du dépôt, avec Python 3.10+ et Node 18+ :

```sh
python scripts/build_db.py
python scripts/verifier.py --strict
python scripts/export_static.py
python scripts/audit.py
node tests/subnet.js
TSSR_CHROME=/usr/bin/chromium python -m unittest discover -v
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

La reconstruction remplace la base générée. Conserver les imports séparément. La suite navigateur requiert Playwright et Chromium. Le dernier serveur présente la version statique sur http://127.0.0.1:8000/ avec les articles de démonstration. La publication Pages conserve le workflow de la branche main.

### Scénarios de contrôle

1. Ouvrir un chapitre, enregistrer une note et un favori. Répondre à une question, revenir à l’accueil, exporter les données et restaurer la sauvegarde. Vérifier la note et le score.
2. Ouvrir #/labs. Sur INC-021, saisir help dans chaque console. Reproduire la panne par nslookup paie.lab, contrôler ipconfig /all, corriger via PowerShell, puis résoudre à nouveau le nom. Le barème vérifie cinq indicateurs dont la présence de trois éléments dans le compte rendu. Il ne juge pas la qualité rédactionnelle.
3. Dans Infrastructure, observer APIPA, puis affecter le VLAN 10 et activer DHCP. Corriger l’enregistrement A, la passerelle, le filtrage, le groupe et la portée de la stratégie. Comparer les messages d’échec et la validation finale. Il s’agit d’une simulation de paramètres, sans annuaire, serveur GLPI ou trafic réel.
4. Dans Espace pro, lancer l’oral, ouvrir la grille puis télécharger le cahier et la configuration. Les exemples IOS sont des fichiers texte de laboratoire à valider sur matériel ou dans Packet Tracer.

## Travaux ouverts avant publication générale

- Relecture technique de chaque notion, validation des configurations et des résultats sur les systèmes concernés. Compléter les leçons, analogies, illustrations, références primaires et exercices de niveau avancé.
- Étendre les parcours spécialisés et l’académie cyber, vérifier les référentiels TSSR et certifications, dater les contrôles vidéo et ajouter les questionnaires associés.
- Étendre le catalogue de commandes (huit exemples détaillés dans le nouvel atelier), les missions évolutives, les tests de restauration, les examens et les ressources PDF. Développer les fiches par besoins réels sans remplissage artificiel.
- Recette avec lecteurs d’écran, téléphones physiques et autres navigateurs. Vérification finale sur un environnement de préproduction avant fusion.

## Résultats de recette

43 tests Python réussis avec Chromium et Playwright. Le test statique vérifie entre autres le rendu HTML des 81 titres de cours, la présence de quiz, les 464 titres de fiches et les cibles des liens vers le dictionnaire. Il exerce les simulations à 390 pixels de large et la restauration hors connexion. Le téléchargement PDF hors connexion a été contrôlé lors d’une seconde exécution du test statique. Les contrôles Node couvrent les bornes CIDR et des sauvegardes invalides. Ces vérifications ne constituent pas une certification pédagogique.
