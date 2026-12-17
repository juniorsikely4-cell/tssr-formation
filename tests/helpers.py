"""Outils communs aux tests : base temporaire, serveur de flux RSS factice, serveur de l'application."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIXTURES = os.path.join(ROOT, "tests", "fixtures")


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def start_feed_server():
    """Sert tests/fixtures en HTTP local (remplace les vrais flux RSS pendant les tests)."""
    port = free_port()
    srv = ThreadingHTTPServer(("127.0.0.1", port), partial(QuietHandler, directory=FIXTURES))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, port


def make_env(tmp, feed_port):
    db_path = os.path.join(tmp, "test.db")
    sources = [
        {"id": "test-fr", "name": "Flux FR de test", "url": f"http://127.0.0.1:{feed_port}/rss_fr.xml",
         "home": "http://exemple.test/", "domain": "systemes", "lang": "fr"},
        {"id": "test-en", "name": "Flux EN de test", "url": f"http://127.0.0.1:{feed_port}/atom_en.xml",
         "home": "http://exemple.test/", "domain": "reseaux", "lang": "en"},
        {"id": "test-panne", "name": "Source en panne", "url": f"http://127.0.0.1:{feed_port}/absent.xml",
         "home": "http://exemple.test/", "domain": "cloud", "lang": "fr"},
    ]
    src_path = os.path.join(tmp, "sources.json")
    with open(src_path, "w", encoding="utf-8") as fh:
        json.dump(sources, fh)
    env = dict(os.environ, TSSR_DB=db_path, TSSR_VEILLE_SOURCES=src_path, TSSR_QUIET="1",
               NO_PROXY="127.0.0.1,localhost", no_proxy="127.0.0.1,localhost")
    subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "build_db.py")], env=env, check=True,
                   capture_output=True)
    return env, db_path


def start_app(env):
    port = free_port()
    with open(os.path.join(os.path.dirname(env["TSSR_DB"]), "server.log"), "w") as log:
        proc = subprocess.Popen([sys.executable, os.path.join(ROOT, "server.py"), "--port", str(port), "--no-veille"],
                            env=env, stdout=subprocess.DEVNULL, stderr=log, cwd=ROOT)
    for _ in range(50):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/api/stats", timeout=1).close()
            break
        except Exception:
            time.sleep(0.1)
    return proc, f"http://127.0.0.1:{port}"


def get_json(url, method="GET"):
    req = urllib.request.Request(url, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def tempdir():
    return tempfile.mkdtemp(prefix="tssr-test-")
