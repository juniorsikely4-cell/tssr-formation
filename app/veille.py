"""Veille technologique : récupération de flux RSS/Atom, classement et stockage.

- Les sources sont déclarées dans data/sources_veille.json (modifiable).
- Chaque source est récupérée indépendamment : une source en panne n'empêche
  pas les autres, et son erreur est mémorisée pour être affichée.
- Le résumé français est tiré de l'article quand la source est en français.
  Pour une source en anglais, aucun résumé n'est inventé : l'interface
  l'indique clairement.
- La phrase « utilité TSSR » est produite par des règles simples (mots-clés),
  et signalée comme telle dans l'interface.
"""
import email.utils
import html
import json
import os
import re
import threading
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime

from . import db

HERE = os.path.dirname(__file__)
SOURCES_PATH = os.environ.get("TSSR_VEILLE_SOURCES", os.path.join(HERE, "..", "data", "sources_veille.json"))
DEMO_PATH = os.path.join(HERE, "..", "data", "veille_demo.json")
UA = "TSSR-Formation-Veille/1.0 (+usage pedagogique)"
_lock = threading.Lock()

ATOM = "{http://www.w3.org/2005/Atom}"
TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")

# --- classement par mots-clés (normalisés sans accents) --------------------
RULES = [
    ("cybersecurite", r"\b(cve|vulnerabilit|faille|ransomware|rancongiciel|malware|phishing|hameconnage|cert|anssi|"
                      r"patch|correctif|zero.?day|exploit|cyberattaque|intrusion|compromission|nis ?2|chiffrement|mfa)"),
    ("cloud", r"\b(cloud|azure|aws|amazon web services|google cloud|gcp|saas|iaas|paas|microsoft 365|m365|entra|kubernetes)"),
    ("reseaux", r"\b(reseau|switch|commutateur|routeur|wi.?fi|vlan|vpn|firewall|pare.?feu|dns|dhcp|ipv6|ipv4|bgp|sd.?wan|"
                r"fibre|5g|cisco|fortinet|ethernet)"),
    ("support", r"\b(support|helpdesk|service desk|glpi|ticket|poste de travail|itsm|itil|utilisateur|teams|outlook|"
                r"imprimante|deploiement de postes|intune)"),
    ("systemes", r"\b(windows|linux|debian|ubuntu|red hat|server|serveur|active directory|vmware|hyper.?v|proxmox|"
                 r"virtualisation|powershell|sauvegarde|backup|stockage|nas|san)"),
]

NOTES = {
    "cybersecurite": "Vérifiez si les versions utilisées dans votre parc sont concernées (inventaire GLPI), "
                     "puis planifiez le correctif ou la mesure de contournement.",
    "cloud": "Utile pour anticiper l'impact sur les services cloud de l'entreprise (comptes, coûts, "
             "disponibilité) et adapter les procédures d'administration.",
    "reseaux": "À rapprocher de la configuration des équipements réseau que vous administrez : "
               "versions, règles de filtrage et documentation du réseau.",
    "support": "Peut faire évoluer les procédures du support : tickets, réponses types aux utilisateurs "
               "et base de connaissances.",
    "systemes": "Concerne l'administration des serveurs et des postes : à tester en maquette avant tout "
                "déploiement en production.",
}
NOTE_CVE = ("Faille de sécurité : identifiez les équipements concernés, appliquez le correctif publié "
            "et tracez l'intervention dans un ticket.")


def _norm(t):
    from .textnorm import norm
    return norm(t)


def classify(title, text, default):
    blob = _norm(f"{title} {title} {text}")
    for dom, rx in RULES:
        if re.search(rx, blob):
            return dom
    return default


def tssr_note(domain, title, text):
    if re.search(r"\b(cve|vulnerabilit|faille|zero.?day)", _norm(f"{title} {text}")):
        return NOTE_CVE
    return NOTES.get(domain)


def clean(text):
    return WS_RE.sub(" ", html.unescape(TAG_RE.sub(" ", text or ""))).strip()


def short_summary(text, limit=260):
    text = clean(text)
    if len(text) <= limit:
        return text or None
    cut = text[:limit]
    dot = cut.rfind(". ")
    return (cut[: dot + 1] if dot > 80 else cut.rsplit(" ", 1)[0] + " …")


def parse_date(value):
    if not value:
        return None
    try:
        return int(email.utils.parsedate_to_datetime(value).timestamp())
    except (TypeError, ValueError):
        pass
    try:
        return int(datetime.fromisoformat(value.strip().replace("Z", "+00:00")).timestamp())
    except ValueError:
        return None


def parse_feed(xml_bytes):
    """Renvoie [{title, url, published, text}] pour un flux RSS 2.0 ou Atom."""
    root = ET.fromstring(xml_bytes)
    items = []
    if root.tag == f"{ATOM}feed":
        for e in root.findall(f"{ATOM}entry"):
            link = next((l.get("href") for l in e.findall(f"{ATOM}link") if l.get("rel") in (None, "alternate")), None)
            items.append({"title": clean(e.findtext(f"{ATOM}title")), "url": link,
                          "published": parse_date(e.findtext(f"{ATOM}published") or e.findtext(f"{ATOM}updated")),
                          "text": e.findtext(f"{ATOM}summary") or e.findtext(f"{ATOM}content") or ""})
    else:
        for it in root.iter("item"):
            items.append({"title": clean(it.findtext("title")), "url": (it.findtext("link") or "").strip(),
                          "published": parse_date(it.findtext("pubDate") or it.findtext(
                              "{http://purl.org/dc/elements/1.1/}date")),
                          "text": it.findtext("description") or ""})
    return [i for i in items if i["title"] and i["url"] and i["url"].startswith(("https://", "http://"))]


def load_sources():
    with open(SOURCES_PATH, encoding="utf-8") as fh:
        return [s for s in json.load(fh) if s.get("enabled", True)]


def fetch_source(src, timeout=12):
    req = urllib.request.Request(src["url"], headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, */*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return parse_feed(resp.read(5_000_000))


def refresh(con=None, timeout=12):
    """Actualise toutes les sources. Renvoie le bilan par source."""
    own = con is None
    con = con or db.connect()
    report = []
    with _lock:
        now = int(time.time())
        for src in load_sources():
            con.execute("""INSERT INTO veille_sources(id,name,url,home,domain,lang) VALUES(?,?,?,?,?,?)
                           ON CONFLICT(id) DO UPDATE SET name=excluded.name,url=excluded.url,home=excluded.home,
                           domain=excluded.domain,lang=excluded.lang""",
                        (src["id"], src["name"], src["url"], src.get("home"), src["domain"], src.get("lang", "fr")))
            try:
                items = fetch_source(src, timeout)
                n = 0
                for it in items[:40]:
                    dom = classify(it["title"], clean(it["text"]), src["domain"])
                    fr = src.get("lang", "fr") == "fr"
                    con.execute("""INSERT INTO veille_articles(source_id,title,url,published,summary_fr,tssr_note,domain,
                                   lang,demo,fetched_at) VALUES(?,?,?,?,?,?,?,?,0,?)
                                   ON CONFLICT(url) DO UPDATE SET published=excluded.published, title=excluded.title, summary_fr=excluded.summary_fr,
                                   tssr_note=excluded.tssr_note, domain=excluded.domain""",
                                (src["id"], it["title"], it["url"], it["published"],
                                 short_summary(it["text"]) if fr else None,
                                 tssr_note(dom, it["title"], clean(it["text"])), dom, src.get("lang", "fr"), now))
                    n += 1
                con.execute("UPDATE veille_sources SET status='ok', error=NULL, last_fetch=?, last_count=? WHERE id=?",
                            (now, n, src["id"]))
                report.append({"id": src["id"], "status": "ok", "articles": n})
            except Exception as exc:  # source indisponible : on note l'erreur et on continue
                msg = f"{type(exc).__name__}: {exc}"[:200]
                con.execute("UPDATE veille_sources SET status='erreur', error=?, last_fetch=? WHERE id=?",
                            (msg, now, src["id"]))
                report.append({"id": src["id"], "status": "erreur", "error": msg})
        # purge : on garde 90 jours
        con.execute("DELETE FROM veille_articles WHERE demo=0 AND COALESCE(published,fetched_at) < ?", (now - 90 * 86400,))
        db.set_meta(con, "veille_last_refresh", now)
        con.commit()
    if own:
        con.close()
    return {"refreshed_at": now, "sources": report}


def load_demo(con):
    """Charge les articles de démonstration (marqués demo=1)."""
    with open(DEMO_PATH, encoding="utf-8") as fh:
        demo = json.load(fh)
    for a in demo:
        con.execute("""INSERT OR REPLACE INTO veille_articles(source_id,title,url,published,summary_fr,tssr_note,domain,
                       lang,demo,fetched_at) VALUES(?,?,?,?,?,?,?,'fr',1,?)""",
                    ("demo", a["title"], a["url"], parse_date(a["published"]), a["summary_fr"], a["tssr_note"],
                     a["domain"], int(time.time())))


def list_articles(con, domain=None, order="desc", page=1, size=20, include_demo=None):
    real = con.execute("SELECT COUNT(*) FROM veille_articles WHERE demo=0").fetchone()[0]
    # Les articles de démonstration ne s'affichent que s'il n'y a aucun article réel
    # (ou si on le demande explicitement).
    demo = (real == 0) if include_demo is None else include_demo
    where, args = ["a.demo=?"], [1 if demo else 0]
    if domain:
        where.append("a.domain=?")
        args.append(domain)
    w = " AND ".join(where)
    direction = "ASC" if order == "asc" else "DESC"
    page, size = max(1, int(page)), min(50, max(1, int(size)))
    total = con.execute(f"SELECT COUNT(*) FROM veille_articles a WHERE {w}", args).fetchone()[0]
    rows = con.execute(f"""SELECT a.*, COALESCE(s.name,'Démonstration') AS source_name, s.home AS source_home
                           FROM veille_articles a LEFT JOIN veille_sources s ON s.id=a.source_id
                           WHERE {w} ORDER BY a.published {direction}, a.id LIMIT ? OFFSET ?""",
                       args + [size, (page - 1) * size]).fetchall()
    sources = [dict(r) for r in con.execute("SELECT id,name,home,domain,lang,status,error,last_fetch,last_count "
                                            "FROM veille_sources ORDER BY name")]
    return {"total": total, "page": page, "size": size, "showing_demo": demo,
            "last_refresh": db.get_meta(con, "veille_last_refresh"),
            "items": [dict(r) for r in rows], "sources": sources}


def start_background(interval_h=6):
    """Actualise au démarrage si le cache a plus de `interval_h` heures, puis périodiquement."""
    def loop():
        while True:
            con = db.connect()
            last = int(db.get_meta(con, "veille_last_refresh", 0) or 0)
            con.close()
            if time.time() - last > interval_h * 3600:
                try:
                    refresh()
                except Exception:
                    pass
            time.sleep(600)
    threading.Thread(target=loop, daemon=True).start()


if __name__ == "__main__":  # python -m app.veille : actualise la veille une fois (utilisé par GitHub Actions)
    print(refresh())
