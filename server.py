#!/usr/bin/env python3
"""Serveur de l'application de formation TSSR (Python 3.10+, aucune dépendance).

    python server.py            -> http://localhost:8000
    python server.py --port 8080 --no-veille

API (JSON) :
  GET  /api/stats
  GET  /api/terms?q=&domain=reseaux,linux&letter=A&page=1&size=20
  GET  /api/terms/<slug>
  GET  /api/chapters            GET /api/chapters/<id>
  GET  /api/veille?domain=&order=desc&page=1
  POST /api/veille/refresh
"""
import argparse
import json
import mimetypes
import os
import sys
import urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

from app import db, veille
from app.domains import DOMAINES, VEILLE_DOMAINES, SYSTEMES_CMD, REFERENTIEL

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, "static")


class Handler(BaseHTTPRequestHandler):
    server_version = "TSSR/1.0"

    def log_message(self, fmt, *args):
        if os.environ.get("TSSR_QUIET") != "1":
            sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    # ------------------------------------------------------------ utilitaires
    def _json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False, default=lambda r: dict(r)).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _static(self, path):
        rel = path.lstrip("/") or "index.html"
        full = os.path.normpath(os.path.join(STATIC, rel))
        if not full.startswith(STATIC + os.sep) or not os.path.isfile(full):
            full = os.path.join(STATIC, "index.html")  # application monopage
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript",):
            ctype += "; charset=utf-8"
        with open(full, "rb") as fh:
            body = fh.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ------------------------------------------------------------ routes
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        qs = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if not u.path.startswith("/api/"):
            return self._static(u.path)
        con = db.connect()
        try:
            parts = u.path.strip("/").split("/")[1:]
            if parts == ["stats"]:
                s = db.stats(con)
                s.update({"domains": DOMAINES, "veille_domains": VEILLE_DOMAINES, "systems": SYSTEMES_CMD,
                          "referentiel": REFERENTIEL,
                          "parcours": json.loads(db.get_meta(con, "parcours", "null"))})
                return self._json(s)
            if parts == ["terms"]:
                doms = [d for d in qs.get("domain", "").split(",") if d in DOMAINES]
                res = db.search_terms(con, qs.get("q", ""), doms, qs.get("letter") or None,
                                      qs.get("page", 1), qs.get("size", 20))
                res["items"] = [db.term_summary(r) for r in res["items"]]
                shown = min(res["total"], res.get("max_results") or res["total"])
                res["pages"] = max(1, -(-shown // res["size"]))
                return self._json(res)
            if len(parts) == 2 and parts[0] == "terms":
                t = db.get_term(con, urllib.parse.unquote(parts[1]))
                return self._json(t) if t else self._json({"error": "Fiche introuvable"}, 404)
            if parts == ["chapters"]:
                return self._json({"items": db.list_chapters(con)})
            if len(parts) == 2 and parts[0] == "chapters":
                c = db.get_chapter(con, parts[1])
                return self._json(c) if c else self._json({"error": "Chapitre introuvable"}, 404)
            if parts == ["veille"]:
                dom = qs.get("domain") if qs.get("domain") in VEILLE_DOMAINES else None
                return self._json(veille.list_articles(con, dom, qs.get("order", "desc"), qs.get("page", 1)))
            return self._json({"error": "Route inconnue"}, 404)
        except ValueError as exc:
            return self._json({"error": str(exc)}, 400)
        except Exception as exc:  # erreur inattendue : réponse JSON plutôt qu'une connexion coupée
            sys.stderr.write(f"Erreur interne : {exc!r}\n")
            return self._json({"error": "Erreur interne du serveur"}, 500)
        finally:
            con.close()

    def do_POST(self):
        if self.path.rstrip("/") == "/api/veille/refresh":
            return self._json(veille.refresh())
        return self._json({"error": "Route inconnue"}, 404)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--no-veille", action="store_true", help="ne pas actualiser la veille automatiquement")
    a = ap.parse_args()
    if not os.path.exists(db.DB_PATH) or not os.path.getsize(db.DB_PATH):
        print("Première utilisation : création de la base à partir des données initiales…")
        sys.path.insert(0, os.path.join(ROOT, "scripts"))
        import build_db
        build_db.main()
    if not a.no_veille:
        veille.start_background()
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    print(f"Application TSSR : http://{a.host}:{a.port}  (Ctrl+C pour arrêter)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
