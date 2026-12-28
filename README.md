# TSSR Formation : dictionnaire, cours et veille

Application responsive pour ordinateur et téléphone. Voir [le bilan, les limites et le plan de recette de l’académie](ACADEMIE.md). Les cinq entrées principales sont **Accueil**, **Dictionnaire**, **Cours**, **Laboratoires** et **Veille**.

- Serveur : Python 3.10 ou plus récent, **aucune bibliothèque à installer** (SQLite et son index plein texte FTS5 sont fournis avec Python).
- Interface : HTML, CSS et JavaScript sans framework.

## 1. Lancer l'application

```bash
# Windows : remplacez « python » par « py »
python server.py
```

Ouvrez ensuite **http://localhost:8000** dans le navigateur.

- Au premier lancement, la base `data/tssr.db` est créée automatiquement.
- Pour la reconstruire après une modification des fiches : `python scripts/build_db.py`
- Options : `--port 8080`, `--host 0.0.0.0` (pour y accéder depuis un téléphone du même réseau), `--no-veille`.

Pour y accéder depuis votre téléphone : lancez `python server.py --host 0.0.0.0`, puis ouvrez `http://ADRESSE-IP-DU-PC:8000` sur le téléphone (même Wi-Fi ; autorisez le port dans le pare-feu Windows).

### Publication sur GitHub Pages (sans serveur)

Le dépôt contient `.github/workflows/pages.yml`. Une fois le dépôt sur GitHub :
1. Settings > Pages > Source : **GitHub Actions**.
2. Chaque envoi sur la branche `main` reconstruit et publie le site.
3. Toutes les 6 heures, le workflow récupère les flux RSS de la veille et republie le site : la veille reste à jour sans serveur.

### Statistiques de visite (facultatif)

Crée un compte gratuit sur https://www.goatcounter.com, puis indique le nom choisi dans `data/site.json`
(`"goatcounter": "tssr-formation"`). La publication suivante ajoute un compteur sans cookies ; les visites
(pages vues, pays, appareils) se consultent sur `https://<nom>.goatcounter.com`.

### Version autonome, sans serveur

`python scripts/export_static.py` crée le dossier `dist/`, que n'importe quel hébergement de pages statiques peut servir.
Dans cette version, la recherche se fait dans le navigateur et la veille n'affiche que les articles de démonstration.

## 2. Ce qui est livré

| Élément | Contenu |
|---|---|
| Fiches rédigées | **476** fiches en français, sur 17 domaines (voir `data/fiches/*.fiches`) |
| Commandes commentées | 200 fiches avec au moins une commande (système, rôle de la commande, ce qu'elle permet de vérifier) |
| Chapitres du référentiel | **58 chapitres** répartis sur les 9 CP du titre TSSR (REAC 2023) (`data/chapitres.json` + `data/chapitres_complements.json`) |
| Leçons détaillées | **84 cours sur 85** ont une leçon complète, partie par partie (`data/cours/<id>.json`) ; `ia-01` est détaillé dans son propre texte |
| Parcours pas à pas | **23 modules** progressifs répartis en **7 parties** (`data/parcours.json`) |
| Labos et pratique | Chaque module commence par la **création complète de son labo**, sans dépendre des modules précédents : VMware Workstation (réseau virtuel, création et installation de chaque VM, configuration, vérification, snapshot) ou Packet Tracer (appareils, câblage, plan d'adressage, configuration de base). Les machines sont décrites à partir de modèles (`data/labos/catalogue.json`) et de fiches par module (`data/labos/specs.json`). Puis un exercice pratique par objectif, des travaux supplémentaires, un quiz et des sources officielles |
| Associations fiche ↔ chapitre | **1 086** associations, toutes validées par `scripts/verifier.py` |
| Veille | 5 sources officielles ou spécialisées (`data/sources_veille.json`) et 6 articles de démonstration marqués comme tels |

Chaque fiche contient : le nom, le domaine, les synonymes, la signification du sigle, une définition simple, une explication technique, une situation concrète, les termes associés et les liens vers les chapitres. Les commandes sont ajoutées quand c'est pertinent.

## 3. Recherche

- Elle trouve un terme par son nom, son sigle ou un synonyme, avec ou sans accents : « AD » renvoie Active Directory en premier, « rancongiciel » renvoie Rançongiciel.
- Ordre de pertinence :
  1. correspondance exacte du nom, du sigle ou d'un synonyme ;
  2. début du nom ou d'un synonyme ;
  3. mot entier dans le nom ou les synonymes ;
  4. texte des fiches, classé par score BM25.
- Les filtres sont cumulables : plusieurs domaines, une lettre de l'index A–Z et une recherche.
- La pagination se fait côté serveur : le navigateur ne reçoit qu'une page de 20 résultats.
- Si rien ne correspond, un message le dit clairement et propose de retirer les filtres.
- Raccourcis clavier : `/` place le curseur dans la recherche, `Échap` l'efface.

## 4. Veille technologique

- Les flux RSS et Atom déclarés dans `data/sources_veille.json` sont actualisés :
  - au démarrage, si les articles en mémoire datent de plus de 6 heures ;
  - toutes les 6 heures ;
  - quand on clique sur « Actualiser ».
- Chaque article affiche son titre, sa date, sa source et son lien d'origine.
- Le résumé en français est tiré de l'article quand la source est francophone. Pour une source en anglais, rien n'est traduit ni inventé : l'interface l'indique.
- La phrase « Utile pour un TSSR » est produite par des règles de mots-clés. Elle est marquée « note générée automatiquement ».
- Une source en panne est signalée, mais les autres continuent de fonctionner.
- Les articles de démonstration ne s'affichent que tant qu'aucun article réel n'a été récupéré.

Pour ajouter une source, ajoutez une ligne dans `sources_veille.json` (`id`, `name`, `url`, `home`, `domain` parmi `systemes`, `reseaux`, `cybersecurite`, `cloud`, `support`, et `lang`).

## 5. Enrichir le dictionnaire (import)

```bash
python import_termes.py nouveaux_termes.fiches --essai   # vérifie sans rien écrire
python import_termes.py nouveaux_termes.fiches           # importe
```

Formats acceptés : `.fiches` (texte), `.json` et `.csv` (séparateur `;`). Un terme qui existe déjà est mis à jour, sans doublon. Les rattachements aux cours se font avec la ligne `cours:`. Ils sont refusés si le chapitre n'existe pas, puis vérifiés automatiquement après l'import.

Exemple au format `.fiches` :

```
## APIPA
dom: reseaux
sigle: Automatic Private IP Addressing
syn: adresse 169.254; auto-IP
simple: Définition pour débutant.
tech: Explication technique.
cas: Situation concrète.
cmd: windows | ipconfig /all | Ce que fait la commande | Ce qu'elle permet de vérifier
voir: DHCP; Adresse IP
cours: res-02; win-02
```

- Systèmes possibles pour `cmd:` : `windows`, `powershell`, `linux`, `cisco`, `sql`, `git`, `docker`, `multi`, `glpi`, `esxi`, `pfsense`.
- Domaines possibles : voir `app/domains.py`.

### Remplacer les chapitres de démonstration par vos cours

1. Éditez `data/chapitres.json` ou `data/chapitres_complements.json` : même structure (`id`, `title`, `domain`, `cp`, `summary`, `objectifs`, `sections` avec `code` facultatif, `termes`) et `"demo": 0`.
2. Lancez `python scripts/build_db.py`.
3. Si vous gardez les mêmes identifiants (`res-02`…), les associations existantes restent valables. Sinon, rattachez les fiches avec la ligne `cours:` puis réimportez.

## 6. Tests

```bash
python -m unittest tests.test_api -v              # API, données, veille, import (aucune dépendance)
pip install playwright && playwright install chromium
python -m unittest tests.test_ui -v               # navigateur réel : thème, clavier, mobile, navigation
python scripts/verifier.py                        # contrôle des fiches et des associations
python scripts/bench_scale.py --n 1000000         # montée en charge sur une base séparée (~1,8 Go)
```

Les tests de veille utilisent des flux RSS et Atom locaux (`tests/fixtures`), dont une source volontairement en panne.

## 7. Capacité : prévue et réellement mesurée

- **Prévu :** jusqu'à 1 million de fiches, grâce à l'index plein texte FTS5, à la table d'alias indexée, aux index (domaine, lettre, nom) et à la pagination côté serveur.
- **Mesuré :** `bench_scale.py` a été lancé sur 1 000 000 de fiches (454 réelles et 999 546 générées). Le conteneur de test avait 2 cœurs. Résultats obtenus :
  - recherche par sigle : environ 1 ms ;
  - index A–Z et pagination : moins de 20 ms ;
  - mot très fréquent : 0,1 à 0,35 s ;
  - pire cas, recherche et filtres combinés : environ 0,6 à 0,8 s.

  Les fiches générées utilisent un vocabulaire volontairement très réduit, ce qui représente un pire cas.
- **Recherche très large :** quand plus de 20 000 fiches correspondent, seuls les 1 000 résultats les plus pertinents restent consultables. L'interface invite alors à affiner la recherche.
- **Limite de ce test :** il porte sur les performances. Il ne vérifie pas la qualité rédactionnelle d'un million de fiches, que seul un catalogue réel permettra d'évaluer.

### Rubrique Pratique

`static/pratique.js` affiche l'atelier Infrastructure (15 étapes), les appels d'utilisateurs, l'oral du jury et l'anglais technique. Tous les textes sont dans `static/pratique.json`. Les quiz des cours complémentaires sont dans `data/quiz_complements.json`, le cours sur l'IA dans `data/chapitres_pratique.json` et ses fiches dans `data/fiches/20-pratique.fiches`.

## 8. Structure

```
server.py              serveur HTTP + API JSON
import_termes.py       import de fiches (.fiches / .json / .csv)
app/db.py              schéma SQLite, recherche, pagination
app/importer.py        lecture et validation des fichiers d'import
app/veille.py          flux RSS/Atom, classement, note TSSR
app/verification.py    contrôles qualité et pertinence des associations
data/fiches/           les 454 fiches (17 fichiers, un par domaine)
data/chapitres*.json   chapitres de démonstration, classés par CP du titre TSSR
static/                interface (index.html, styles.css, app.js)
tests/                 tests automatisés
```

## Licence

- Code : **MIT** (voir `LICENSE`).
- Contenu pédagogique (`data/`) : **CC BY-SA 4.0** (voir `LICENSE-CONTENU.md`).

Les contributions (nouvelles fiches, corrections, labos) sont les bienvenues : ajoutez vos fiches au format `.fiches`,
vérifiez-les avec `python import_termes.py fichier.fiches --essai`, lancez les tests puis proposez une pull request.

## Pour bien comprendre chaque module

Chacun des 23 modules du parcours contient, en plus du cours, du labo et des vidéos :

- **Avant le cours** : un test « Es-tu prêt ? » de 5 questions (avec le cours à revoir en cas d'erreur) et le schéma du labo, dessiné automatiquement.
- **Pendant le cours** : des analogies de la vie courante, une lecture « l'essentiel » ou « en détail », des schémas animés pas à pas (DHCP, DNS, Kerberos, NAT, 802.1X…), le « pourquoi » de chaque étape du labo et de chaque exercice, et le repère de la partie du cours traitée par chaque vidéo.
- **Pendant le labo** : les erreurs fréquentes et leur solution, un exercice en 3 paliers (guidé, avec indices, seul), des labos « en panne » à réparer et le téléchargement de toutes les commandes du module.
- **Après le cours** : la liste « Ce que tu dois savoir faire », une mise en situation professionnelle avec corrigé, des questions type jury, une fiche mémo imprimable et des cartes de révision (rappel le lendemain, une semaine puis un mois après).
- **Sur tout le site** : le suivi de progression (gardé dans le navigateur, rien n'est envoyé), la lecture audio du cours et une police adaptée aux personnes dyslexiques (OpenDyslexic, licence libre fournie dans `static/fonts`).

Le contenu se trouve dans `data/labos/pedagogie-*.json`, `animations.json` et `pourquoi.json` ; la construction échoue si une rubrique manque ou si un lien est invalide.

## Fiches visuelles

À côté du bouton YouTube, chaque cours a un bouton « Fiches » : des infographies en français (la leçon en un coup d'œil, l'infrastructure du labo, les commandes clés, les sigles, et des fiches de référence comme les ports, le tableau CIDR, les droits Linux, les événements Windows, la règle 3-2-1…). Elles sont dessinées par le site à partir du contenu du cours et se téléchargent en PNG. Les fiches de référence sont dans `data/fiches/references.json`, les descriptions des commandes dans `data/fiches/commandes.json`.

## Vidéos YouTube

Chaque cours (sauf `ia-01`, `sec-03`, `ad-03` et `tech-01`, sans vidéo vérifiée pour l'instant) a ses propres vidéos d’explication YouTube vérifiées (aucune vidéo n’est reprise d’un cours à l’autre ; la construction échoue sinon). Un bouton « YouTube » à côté du badge du module mène directement à ces vidéos. Les vidéos d’installation des machines sont regroupées dans un menu repliable « Revoir comment installer les machines ». Lecteur sans cookies (youtube-nocookie), lancé au clic, avec le lien d’abonnement à la chaîne et le site de l’auteur. Pour remplacer une vidéo devenue obsolète : `data/videos.json` (rubrique `cours`).
