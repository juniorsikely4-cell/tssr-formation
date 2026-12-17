# Académie TSSR · version 2

Branche locale academie. Cette livraison inclut la version précédente. Le site public reste inchangé.

## Accès

Décompresser l’archive Pages puis lancer dans son dossier :

    python -m http.server 8000 --bind 127.0.0.1

Ouvrir http://127.0.0.1:8000/ puis Campus. Le mode hors connexion nécessite une première visite sur localhost ou HTTPS. Les notes et résultats sont locaux. Exporter sa progression depuis l’accueil avant de changer de navigateur ou d’adresse.

## Nouveautés

- 12 dossiers de support à choix guidés, reprise et portfolio. Les deux simulations précédentes restent dans Laboratoires. Le barème automatisé contrôle la présence du texte, sa qualité demande une relecture.
- Atelier réseau avec deux VLAN, jusqu’à huit postes, routage, filtrage ICMP et pannes. Simulateur pédagogique simplifié.
- Examen non officiel de 20 questions tirées de 58 questions avec reprise, corrigé et révision des erreurs.
- 18 ateliers introductifs, 32 fiches de commandes, entraînement aux entretiens et installation web sur navigateur compatible.
- 476 fiches, 81 chapitres, 1 102 associations internes. Révision des consignes de vérification des 23 laboratoires, notamment DNS, WSUS et contrôle de montage.

## Préparation aux certifications

Repères non officiels à compléter par les programmes des organismes.

- [CCNA](https://www.cisco.com/site/us/en/learn/training-certifications/exams/ccna.html) · suivre le parcours réseaux, pratiquer VLAN et routage, puis réviser les services IP, la sécurité et l’automatisation.
- [Network+](https://www.comptia.org/en-us/certifications/network/) · revoir OSI et IPv4, documenter la topologie puis diagnostiquer cinq pannes.
- [Security+](https://www.comptia.org/en-us/certifications/security/) · revoir les fondamentaux, le filtrage, les incidents et la gouvernance.
- [LPIC-1](https://www.lpi.org/our-certifications/lpic-1-overview/) · travailler Linux, le stockage, Bash et les services pour les deux examens.
- [AZ-900](https://learn.microsoft.com/fr-fr/credentials/certifications/resources/study-guides/az-900) · concepts cloud, architecture, services et gouvernance.
- [SC-900](https://learn.microsoft.com/fr-fr/credentials/certifications/resources/study-guides/sc-900) · identités, Entra, sécurité et conformité.

## Limites

43 tests Python réussis et contrôles Node. Rendu vérifié sous Chromium, y compris les 81 chapitres à 360 pixels. Les TP ne sont pas tous exécutés dans VMware ou Packet Tracer. Restent la relecture technique intégrale, les formations longues, les examens propres aux certifications, la vérification exhaustive des vidéos et l’extension vers 1 000 fiches et 100 missions. Le document ACADEMIE.md décrit le premier lot.
