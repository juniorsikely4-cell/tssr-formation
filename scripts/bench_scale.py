#!/usr/bin/env python3
"""Test de montée en charge : crée une base séparée avec N fiches synthétiques
(les fiches réelles + des fiches générées) et mesure la recherche et la pagination.

    python scripts/bench_scale.py --n 1000000 --base /tmp/bench.db

Les fiches générées servent uniquement à mesurer les performances : elles ne
sont jamais mélangées à la base de l'application.
"""
import argparse
import json
import os
import random
import shutil
import statistics
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app import db  # noqa: E402
from app.domains import DOMAINES  # noqa: E402
from app.textnorm import norm, letter_of  # noqa: E402

SYLL = ["ra", "lo", "ki", "ne", "mu", "ta", "por", "vex", "sil", "dor", "qua", "zen", "bri", "fal", "gon", "tur",
        "mel", "pax", "ser", "vol", "cla", "dru", "nix", "ome"]
WORDS = ("serveur réseau poste utilisateur service sauvegarde disque domaine annuaire protocole paquet trame "
         "commande script image conteneur cluster stockage sécurité accès compte journal alerte ticket").split()


def fake(i, rnd):
    name = " ".join("".join(rnd.choice(SYLL) for _ in range(rnd.randint(2, 4))) for _ in range(rnd.randint(1, 3)))
    name = f"{name.capitalize()} {i}"
    txt = lambda k: " ".join(rnd.choice(WORDS) for _ in range(k)) + "."
    return (f"syn-{i}", name, norm(name), letter_of(name), rnd.choice(list(DOMAINES)), f"S{i % 9973}",
            "[]", txt(14), txt(30), txt(20), "[]", "[]", "bench", 1, 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1_000_000)
    ap.add_argument("--base", default="/tmp/tssr-bench.db")
    a = ap.parse_args()
    shutil.copy(db.DB_PATH, a.base)
    con = db.connect(a.base)
    con.execute("PRAGMA synchronous=OFF")
    existing = con.execute("SELECT COUNT(*) FROM terms").fetchone()[0]
    todo = a.n - existing
    rnd = random.Random(42)
    t0 = time.time()
    batch = 50_000
    for start in range(0, todo, batch):
        rows = [fake(i, rnd) for i in range(start, min(todo, start + batch))]
        con.executemany("""INSERT INTO terms(slug,name,name_norm,letter,domain,acronym,synonyms,simple,technical,situation,
                           related,commands,source,demo,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", rows)
        con.executemany("INSERT OR IGNORE INTO aliases(alias_norm,term_id,kind) SELECT ?, id, 'name' FROM terms WHERE slug=?",
                        [(r[2], r[0]) for r in rows])
        con.commit()
    con.execute("INSERT INTO terms_fts(terms_fts) VALUES('rebuild')")
    con.execute("ANALYZE")
    con.commit()
    build = time.time() - t0
    total = con.execute("SELECT COUNT(*) FROM terms").fetchone()[0]
    size = os.path.getsize(a.base) / 1e6

    cases = [("sigle AD", dict(q="AD")), ("mot avec accent", dict(q="sécurité")), ("sans accent", dict(q="securite")),
             ("2 mots", dict(q="sauvegarde disque")), ("nom généré", dict(q="ralo")),
             ("filtres combinés", dict(q="serveur", domains=["reseaux", "linux"], letter="R")),
             ("index A–Z lettre M", dict(letter="M")), ("A–Z page 500", dict(letter="M", page=500)),
             ("liste page 1", dict()), ("liste page 20 000", dict(page=20000)), ("aucun résultat", dict(q="xqzwv"))]
    print(f"Base : {total:,} fiches ({existing} réelles + {total - existing:,} générées), {size:,.0f} Mo, "
          f"construite en {build:,.0f} s".replace(",", " "))
    print(f"{'Cas':24} {'résultats':>10} {'médiane':>9} {'max':>8}")
    worst = 0
    for label, kw in cases:
        times = []
        for _ in range(5):
            t = time.perf_counter()
            r = db.search_terms(con, kw.get("q", ""), kw.get("domains"), kw.get("letter"), kw.get("page", 1), 20)
            times.append((time.perf_counter() - t) * 1000)
        worst = max(worst, max(times))
        first = r["items"][0]["name"] if r["items"] else "—"
        print(f"{label:24} {r['total']:>10,} {statistics.median(times):>7.0f}ms {max(times):>6.0f}ms  1er : {first}"
              .replace(",", " "))
    json.dump({"total": total, "worst_ms": worst}, open(a.base + ".json", "w"))


if __name__ == "__main__":
    main()
