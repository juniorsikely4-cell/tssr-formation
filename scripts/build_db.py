#!/usr/bin/env python3
"""(Re)construit data/tssr.db à partir des données initiales :
chapitres (data/chapitres.json), fiches (data/fiches/*.fiches), veille de démo.

    python scripts/build_db.py
"""
import glob
import json
import urllib.parse
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app import db, importer, veille, verification  # noqa: E402


def load_chapters(con):
    """Chapitres de base + chapitres complémentaires organisés par CP du titre TSSR."""
    chapters = []
    for f in ("chapitres.json", "chapitres_complements.json"):
        with open(os.path.join(ROOT, "data", f), encoding="utf-8") as fh:
            chapters += json.load(fh)
    # Parcours pas à pas : modules, labos (création complète), pratique et enrichissements
    with open(os.path.join(ROOT, "data", "parcours.json"), encoding="utf-8") as fh:
        parcours = json.load(fh)
    lab_dir = os.path.join(ROOT, "data", "labos")
    load = lambda n: json.load(open(os.path.join(lab_dir, n), encoding="utf-8"))
    catalogue, specs, pratique = load("catalogue.json"), load("specs.json"), load("pratique.json")
    enrich = {}
    for f in sorted(glob.glob(os.path.join(lab_dir, "enrichissement-*.json"))):
        enrich.update(json.load(open(f, encoding="utf-8")))
    partie_of = {m: p["num"] for p in parcours["parties"] for m in p["modules"]}
    for m in parcours["modules"]:
        spec, en, pr = specs.get(m["id"]), enrich.get(m["id"], {}), pratique.get(m["id"])
        if not spec or not pr:
            sys.exit(f"Labo ou pratique manquant pour {m['id']}")
        if len(pr) != len(m["sections"]):
            sys.exit(f"{m['id']} : {len(pr)} exercices pratiques pour {len(m['sections'])} objectifs")
        for q in en.get("quiz", []):
            assert 0 <= q["bonne"] < len(q["choix"]), m["id"]
        m["extra"] = {"approfondir": m.get("approfondir", []), "partie": partie_of.get(m["id"]),
                      "labo": resolve_lab(spec, catalogue), "pratique": pr, **en}
    parcours["prerequis"] = catalogue["prerequis"]
    chapters += parcours["modules"]
    attach_videos(chapters, specs)
    for i, c in enumerate(chapters):
        con.execute("""INSERT OR REPLACE INTO chapters(id,title,domain,summary,sections,demo,position,cp,objectifs,module,extra)
                       VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                    (c["id"], c["title"], c["domain"], c["summary"], json.dumps(c["sections"], ensure_ascii=False),
                     0, i, c.get("cp"), json.dumps(c.get("objectifs", []), ensure_ascii=False),
                     c.get("module"), json.dumps(c.get("extra", {}), ensure_ascii=False)))
    meta = {k: v for k, v in parcours.items() if k != "modules"}
    db.set_meta(con, "parcours", json.dumps(meta, ensure_ascii=False))
    return chapters


def _yt(q):
    return "https://www.youtube.com/results?search_query=" + urllib.parse.quote_plus(q)


def attach_videos(chapters, specs):
    """Ajoute à chaque cours des vidéos YouTube : aide à l'installation du labo et chaînes de référence."""
    with open(os.path.join(ROOT, "data", "videos.json"), encoding="utf-8") as fh:
        v = json.load(fh)
    ch = v["chaines"]
    for c in chapters:
        if c["domain"] not in v["par_domaine"]:
            sys.exit(f"Aucune chaîne YouTube pour le domaine {c['domain']}")
        requete = v["cours"].get(c["id"], c["title"] + " tutoriel")
        mot = v["mots_cles_chaine"].get(c["id"], c["title"])
        chaines = [{"nom": ch[k]["nom"], "url": ch[k]["url"], "langue": ch[k]["langue"], "theme": ch[k]["theme"],
                    "recherche": ch[k]["url"] + "/search?query=" + urllib.parse.quote(mot)} for k in v["par_domaine"][c["domain"]]]
        installation = []
        spec = specs.get(c["id"])
        if spec:
            modeles = []
            for m in spec.get("machines", []):
                if m["modele"] not in modeles:
                    modeles.append(m["modele"])
            if spec.get("appareils") or "Packet Tracer" in spec.get("outil", ""):
                modeles.append("packet-tracer")
            for mo in modeles:
                i = v["installation"][mo]
                k = ch[i["chaine"]]
                installation.append({"titre": i["titre"], "recherche": _yt(i["requete"]), "chaine": k["nom"],
                                     "langue": k["langue"],
                                     "recherche_chaine": k["url"] + "/search?query=" + urllib.parse.quote(i["requete_chaine"])})
        c.setdefault("extra", {})["videos"] = {"requete": requete, "recherche": _yt(requete), "mot_cle": mot,
                                               "chaines": chaines, "installation": installation}


def _fill(text, values):
    for k, v in values.items():
        text = text.replace("{" + k + "}", str(v))
    return text


def resolve_lab(spec, catalogue):
    """Transforme la description courte d'un labo en instructions complètes de création,
    à partir des modèles de machines du catalogue (data/labos/catalogue.json)."""
    lab = {k: v for k, v in spec.items() if k not in ("machines", "appareils", "segments")}
    if spec.get("segments"):
        lab["segments"] = [{"nom": sg["nom"], "reseau": sg["reseau"],
                            "etapes": [_fill(e, sg) for e in catalogue["segments"]["etapes"]]} for sg in spec["segments"]]
        lab["nat"] = catalogue["segments"]["nat"]
    machines = []
    for mc in spec.get("machines", []):
        tpl = catalogue["vmware"][mc["modele"]]
        reseau = next((sg["reseau"] for sg in spec["segments"] if sg["nom"] == mc["segment"]), "192.168.10.0/24")
        base_ip, prefixe = reseau.split("/")
        gw = mc.get("passerelle") or base_ip.rsplit(".", 1)[0] + ".1"
        dhcp_ip = mc["ip"] == "dhcp"
        v = {"nom": mc["nom"], "nom_min": mc["nom"].lower(), "ip": "attribuée par DHCP" if dhcp_ip else mc["ip"],
             "prefixe": prefixe, "passerelle": gw, "segment": mc["segment"], "dhcp": mc.get("dhcp", "désactivé"),
             "dns": mc.get("dns", gw)}
        v["adressage"] = ("Adresse automatique : laisse la carte en DHCP (Paramètres > Réseau)" if dhcp_ip else
                          f"Adresse IP fixe : New-NetIPAddress -InterfaceAlias Ethernet0 -IPAddress {mc['ip']} "
                          f"-PrefixLength {prefixe} -DefaultGateway {gw}")
        if mc["modele"] == "win11" and not dhcp_ip:
            v["dns"] = f"Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses {mc.get('dns', gw)}"
        elif mc["modele"] == "win11":
            v["dns"] = f"fourni automatiquement (vérifie qu'il s'agit de {mc.get('dns', gw)})"
        machines.append({
            "nom": mc["nom"], "titre": tpl["titre"], "modele": mc["modele"], "notes": mc.get("notes"),
            "reglages": [["Image ISO", tpl["iso"]], ["Système invité (assistant VMware)", tpl["type_os"]],
                         ["Nom de la VM", mc["nom"]], ["Micrologiciel", tpl["firmware"]],
                         ["Processeurs", str(mc.get("cpu", tpl["cpu"]))], ["Mémoire", mc.get("ram", tpl["ram"])],
                         ["Disque", mc.get("disque", tpl["disque"]) + " (fichier unique)"],
                         ["Réseau", mc["segment"] + (" + NAT (WAN)" if mc["modele"] == "pfsense" else "")],
                         ["Adresse IP", v["ip"] + ("" if dhcp_ip else f"/{prefixe}")]],
            "creation": ["Fichier > Nouvelle machine virtuelle > Personnalisée (avancée)",
                         "Choisis « J'installerai le système d'exploitation plus tard », puis le système invité indiqué",
                         f"Nomme la VM {mc['nom']} et range-la dans un dossier du même nom",
                         "Règle processeurs, mémoire et disque comme dans le tableau",
                         "Termine l'assistant, puis Modifier les paramètres > CD/DVD : « Utiliser un fichier image ISO »"]
                        + [_fill(e, v) for e in tpl.get("creation", [])],
            "installation": [_fill(e, v) for e in tpl.get("installation", [])],
            "configuration": [_fill(e, v) for e in tpl.get("configuration", [])],
            "verification": _fill(tpl.get("verification", ""), v)})
    if machines:
        lab["machines"] = machines
    appareils = []
    for ap in spec.get("appareils", []):
        tpl = catalogue["packet-tracer"][ap["type"]]
        appareils.append({"nom": ap["nom"], "titre": tpl["titre"], "emplacement": tpl["emplacement"],
                          "base": _fill(tpl["base"], ap)})
    if appareils:
        lab["appareils"] = appareils
    return lab


def link_chapter_terms(con, chapters):
    """Rattachements déclarés côté chapitre (« termes »), résolus par nom, sigle ou synonyme."""
    from app.textnorm import norm
    n, missing = 0, []
    for c in chapters:
        for name in c.get("termes", []):
            hit = con.execute("SELECT term_id FROM aliases WHERE alias_norm=? ORDER BY kind='name' DESC LIMIT 1",
                              (norm(name),)).fetchone()
            if hit:
                db.link_chapter(con, hit["term_id"], c["id"], verified=0)
                n += 1
            else:
                missing.append(f"{c['id']} : {name}")
    if missing:
        sys.exit("Termes introuvables dans les chapitres :\n  " + "\n  ".join(missing))
    return n


def main(path=None):
    path = path or db.DB_PATH
    for ext in ("", "-wal", "-shm"):
        if os.path.exists(path + ext):
            os.remove(path + ext)
    con = db.connect(path)
    db.init(con)
    chapters = load_chapters(con)
    n_ch = len(chapters)
    terms = []
    for f in sorted(glob.glob(os.path.join(ROOT, "data", "fiches", "*.fiches"))):
        terms += importer.parse_file(f)
    names = {}
    for t in terms:
        key = t["name"].lower()
        if key in names:
            sys.exit(f"Doublon : « {t['name']} » ({names[key]} et {t['_where']})")
        names[key] = t["_where"]
    res = importer.import_terms(con, terms, source="seed")
    res["links"] += link_chapter_terms(con, chapters)
    veille.load_demo(con)
    con.commit()
    print(f"Base créée : {path}")
    print(f"  chapitres : {n_ch} | fiches : {res['terms']} | rattachements : {res['links']}")
    unresolved = db.resolve_relations(con)
    con.commit()
    if unresolved:
        print(f"  termes associés cités mais absents du dictionnaire : {len(unresolved)} (affichés sans lien)")
    con.close()
    print()
    verification.main(path=path)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
