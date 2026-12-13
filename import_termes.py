#!/usr/bin/env python3
"""Enrichir le dictionnaire et rattacher de nouveaux termes aux cours.

    python import_termes.py mes_termes.fiches           # import
    python import_termes.py mes_termes.csv --essai      # vérifie sans rien écrire
    python import_termes.py export.json

Formats acceptés : .fiches (texte), .json, .csv (séparateur « ; »).
Un terme dont le nom existe déjà est mis à jour (pas de doublon).
Les chapitres cités dans « cours: » doivent exister (voir /api/chapters).
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app import db, importer, verification  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("fichier")
    ap.add_argument("--essai", action="store_true", help="valider sans écrire dans la base")
    ap.add_argument("--base", default=None, help="chemin de la base (défaut : data/tssr.db)")
    a = ap.parse_args()
    terms = importer.parse_file(a.fichier)
    con = db.connect(a.base)
    chapter_ids = {r["id"] for r in con.execute("SELECT id FROM chapters")}
    errors = importer.validate(terms, chapter_ids)
    if errors:
        print("Import refusé, corrigez ces points :")
        print("\n".join("  - " + e for e in errors))
        sys.exit(1)
    if a.essai:
        print(f"OK : {len(terms)} fiche(s) valides, rien n'a été écrit (mode essai).")
        return
    res = importer.import_terms(con, terms, source=os.path.basename(a.fichier))
    con.commit()
    print(f"Import terminé : {res['terms']} fiche(s), {res['links']} rattachement(s) aux chapitres.")
    con.close()
    print()
    verification.main(path=a.base)


if __name__ == "__main__":
    main()
