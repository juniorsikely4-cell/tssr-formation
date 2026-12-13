#!/usr/bin/env python3
"""Vérifie la qualité du dictionnaire et des associations fiche ↔ chapitre.

    python scripts/verifier.py            # rapport
    python scripts/verifier.py --strict   # code retour 1 si un contrôle échoue

Contrôles :
1. chaque fiche contient tous les champs obligatoires (définition simple,
   explication technique, situation concrète) d'une longueur minimale ;
2. chaque association pointe vers une fiche et un chapitre existants ;
3. pertinence de chaque association, selon au moins un des critères :
   a) le chapitre traite du même domaine que la fiche ;
   b) le nom, le sigle ou un synonyme de la fiche apparaît dans le texte du chapitre ;
   c) le domaine du chapitre fait partie des domaines voisins déclarés ci-dessous
      (ex. « réseaux » ↔ « Windows : dépannage réseau du poste »).
   Les associations qui ne passent aucun critère sont listées pour relecture
   et marquées non vérifiées (verified=0) dans la base.
4. navigation dans les deux sens : chaque chapitre a au moins une fiche.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app import db  # noqa: E402
from app.textnorm import norm  # noqa: E402

VOISINS = {
    "reseaux": {"windows", "windows-server", "cybersecurite", "linux", "active-directory", "materiel", "support"},
    "windows": {"reseaux", "windows-server", "active-directory", "cybersecurite", "support", "materiel", "virtualisation",
                "automatisation", "linux", "sauvegarde", "stockage", "cloud"},
    "windows-server": {"active-directory", "reseaux", "virtualisation", "cybersecurite", "sauvegarde", "windows",
                       "stockage", "automatisation", "cloud"},
    "active-directory": {"windows-server", "cybersecurite", "cloud", "glpi", "support", "sauvegarde", "automatisation"},
    "linux": {"reseaux", "stockage", "automatisation", "glpi", "cybersecurite", "sauvegarde", "windows", "virtualisation"},
    "virtualisation": {"windows-server", "stockage", "sauvegarde", "devops", "cloud", "materiel"},
    "cloud": {"cybersecurite", "active-directory", "windows", "sauvegarde", "support", "automatisation", "virtualisation"},
    "cybersecurite": {"reseaux", "windows", "active-directory", "linux", "cloud", "sauvegarde", "support", "bdd",
                      "dev", "materiel", "devops"},
    "stockage": {"windows-server", "linux", "virtualisation", "sauvegarde", "materiel", "cloud"},
    "sauvegarde": {"stockage", "virtualisation", "cybersecurite", "bdd", "windows-server", "windows", "automatisation",
                   "active-directory", "cloud", "linux"},
    "support": {"glpi", "windows", "cybersecurite", "reseaux", "devops", "materiel", "cloud"},
    "glpi": {"support", "linux", "active-directory", "bdd"},
    "bdd": {"glpi", "sauvegarde", "cybersecurite", "dev"},
    "materiel": {"stockage", "windows", "reseaux", "windows-server", "cybersecurite", "support", "virtualisation"},
    "dev": {"automatisation", "devops", "cybersecurite", "bdd"},
    "automatisation": {"dev", "devops", "windows", "linux", "active-directory", "cloud", "windows-server"},
    "devops": {"automatisation", "dev", "virtualisation", "cybersecurite", "support", "reseaux"},
}
MIN_LEN = {"simple": 40, "technical": 60, "situation": 50}


def plurals(n):
    """« interruption planifiee » -> aussi « interruptions planifiees »."""
    words = n.split()
    return {n, " ".join(w + "s" for w in words), n + "s", n + "x"}


def main(strict=False, path=None):
    con = db.connect(path)
    problems = 0
    # 1. complétude des fiches
    incomplete = []
    for r in con.execute("SELECT slug, simple, technical, situation FROM terms"):
        for f, n in MIN_LEN.items():
            if len(r[f] or "") < n:
                incomplete.append((r["slug"], f))
    # 2 + 3. associations
    chapters = {r["id"]: r for r in con.execute("SELECT * FROM chapters")}
    ch_text = {cid: norm(c["title"] + " " + c["summary"] + " " + " ".join(
        s["title"] + " " + s["text"] + " " + s.get("code", "") for s in json.loads(c["sections"])))
               for cid, c in chapters.items()}
    stats = {"meme_domaine": 0, "cite_dans_le_chapitre": 0, "domaine_voisin": 0}
    rejected = []
    rows = con.execute("""SELECT tc.term_id, tc.chapter_id, t.slug, t.name, t.acronym, t.synonyms, t.domain
                          FROM term_chapters tc JOIN terms t ON t.id = tc.term_id""").fetchall()
    for r in rows:
        cid = r["chapter_id"]
        if cid not in chapters:
            rejected.append((r["slug"], cid, "chapitre inexistant"))
            continue
        cdom = chapters[cid]["domain"]
        words = [r["name"]] + ([r["acronym"]] if r["acronym"] else []) + json.loads(r["synonyms"])
        # le terme (ou son pluriel simple : « boucles », « switchs ») apparaît dans le texte du chapitre
        cited = any(len(norm(w)) >= 3 and any(f" {v} " in f" {ch_text[cid]} " for v in plurals(norm(w)))
                    for w in words)
        if cdom == r["domain"]:
            stats["meme_domaine"] += 1; ok = True
        elif cited:
            stats["cite_dans_le_chapitre"] += 1; ok = True
        elif cdom in VOISINS.get(r["domain"], ()):
            stats["domaine_voisin"] += 1; ok = True
        else:
            ok = False
            rejected.append((r["slug"], cid, f"{r['domain']} → {cdom}"))
        con.execute("UPDATE term_chapters SET verified=? WHERE term_id=? AND chapter_id=?",
                    (1 if ok else 0, r["term_id"], cid))
    con.commit()
    # 4. chapitres sans fiche
    empty = [cid for cid in chapters if not con.execute(
        "SELECT 1 FROM term_chapters WHERE chapter_id=?", (cid,)).fetchone()]
    # fiches sans chapitre
    orphans = [r[0] for r in con.execute(
        "SELECT slug FROM terms WHERE id NOT IN (SELECT term_id FROM term_chapters)")]

    s = db.stats(con)
    print("=== Vérification du dictionnaire ===")
    print(f"Fiches rédigées            : {s['terms']}  (dont fiches de démonstration : {s['terms_demo']})")
    n_cmd = con.execute("SELECT COUNT(*) FROM terms WHERE commands != '[]'").fetchone()[0]
    print(f"Fiches avec commande       : {n_cmd}")
    print(f"Fiches incomplètes         : {len(incomplete)}")
    print(f"Chapitres                  : {s['chapters']}  (dont démonstration : {s['chapters_demo']})")
    print(f"Associations totales       : {len(rows)}")
    print(f"Associations vérifiées     : {s['links_verified']}  "
          f"(même domaine {stats['meme_domaine']}, terme cité dans le chapitre {stats['cite_dans_le_chapitre']}, "
          f"domaine voisin {stats['domaine_voisin']})")
    print(f"Associations rejetées      : {len(rejected)}")
    for x in rejected:
        print("   -", *x)
    print(f"Chapitres sans fiche       : {len(empty)} {empty if empty else ''}")
    print(f"Fiches sans chapitre       : {len(orphans)}")
    problems = len(incomplete) + len(rejected) + len(empty)
    con.close()
    if strict and problems:
        sys.exit(1)
    return {"terms": s["terms"], "links": len(rows), "verified": s["links_verified"], "rejected": rejected,
            "incomplete": incomplete, "empty_chapters": empty}


if __name__ == "__main__":
    main(strict="--strict" in sys.argv)
