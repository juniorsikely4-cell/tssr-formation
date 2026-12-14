#!/usr/bin/env python3
"""Exporte une version autonome (sans serveur) dans dist/ : index.html, app.js,
styles.css et data.json. Utile pour consulter l'application depuis une simple
page web ; la veille en direct et la pagination serveur n'y sont pas actives.

    python scripts/export_static.py
"""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app import db  # noqa: E402
from app.domains import DOMAINES, VEILLE_DOMAINES, SYSTEMES_CMD, REFERENTIEL  # noqa: E402


def main():
    con = db.connect()
    s = db.stats(con)
    terms = [{"slug": r["slug"], "name": r["name"], "domain": r["domain"], "acronym": r["acronym"],
              "synonyms": json.loads(r["synonyms"]), "simple": r["simple"], "technical": r["technical"],
              "situation": r["situation"], "related": json.loads(r["related"]), "commands": json.loads(r["commands"]),
              "letter": r["letter"], "demo": bool(r["demo"])}
             for r in con.execute("SELECT * FROM terms ORDER BY name_norm")]
    chapters = [{"id": r["id"], "title": r["title"], "domain": r["domain"], "summary": r["summary"],
                 "sections": json.loads(r["sections"]), "demo": r["demo"], "cp": r["cp"],
                 "objectifs": json.loads(r["objectifs"]), "module": r["module"], "extra": json.loads(r["extra"])}
                for r in con.execute("SELECT * FROM chapters ORDER BY module, cp, position")]
    links = [[r["slug"], r["chapter_id"]] for r in con.execute(
        "SELECT t.slug, tc.chapter_id FROM term_chapters tc JOIN terms t ON t.id=tc.term_id WHERE tc.verified=1")]
    # Veille : articles réels s'ils ont été récupérés (python -m app.veille), sinon démonstration
    from app import veille as veille_mod
    v = veille_mod.list_articles(con, size=50)
    veille = [{k: a[k] for k in ("title", "url", "published", "summary_fr", "tssr_note", "domain", "demo", "source_name")}
              for a in v["items"]]
    veille_meta = {"last_refresh": v["last_refresh"], "showing_demo": v["showing_demo"], "sources": v["sources"]}
    data = {"meta": {"domains": DOMAINES, "veille_domains": VEILLE_DOMAINES, "systems": SYSTEMES_CMD, "referentiel": REFERENTIEL,
                     "parcours": json.loads(db.get_meta(con, "parcours", "null")),
                     "chapters": s["chapters"], "chapters_demo": s["chapters_demo"],
                     "links": s["links"], "links_verified": s["links_verified"]},
            "terms": terms, "chapters": chapters, "links": links, "veille": veille, "veille_meta": veille_meta}
    out = os.path.join(ROOT, "dist")
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, ".nojekyll"), "w").close()  # GitHub Pages : servir les fichiers tels quels
    for f in ("index.html", "app.js", "styles.css"):
        shutil.copy(os.path.join(ROOT, "static", f), out)
    shutil.copytree(os.path.join(ROOT, "static", "fonts"), os.path.join(out, "fonts"), dirs_exist_ok=True)
    # Mesure d'audience facultative, sans cookies (GoatCounter) : data/site.json
    with open(os.path.join(ROOT, "data", "site.json"), encoding="utf-8") as fh:
        site = json.load(fh)
    code = (site.get("goatcounter") or "").strip()
    if code:
        if not code.replace("-", "").isalnum():
            sys.exit("Nom GoatCounter invalide dans data/site.json")
        idx = os.path.join(out, "index.html")
        html = open(idx, encoding="utf-8").read()
        tag = (f'<script data-goatcounter="https://{code}.goatcounter.com/count" '
               'data-goatcounter-settings=\'{"no_onload": true}\' async src="https://gc.zgo.at/count.js"></script>\n</body>')
        open(idx, "w", encoding="utf-8").write(html.replace("</body>", tag, 1))
        print(f"Compteur GoatCounter activé : https://{code}.goatcounter.com")
    with open(os.path.join(out, "data.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"Version autonome écrite dans {out} ({len(terms)} fiches, {len(links)} liens)")


if __name__ == "__main__":
    main()
