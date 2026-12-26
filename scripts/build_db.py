#!/usr/bin/env python3
"""(Re)construit data/tssr.db à partir des données initiales :
chapitres (data/chapitres.json), fiches (data/fiches/*.fiches), veille de démo.

    python scripts/build_db.py
"""
import glob
import json
import re
import unicodedata
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app import db, importer, veille, verification  # noqa: E402


def load_chapters(con):
    """Chapitres de base + chapitres complémentaires organisés par CP du titre TSSR."""
    chapters = []
    for f in ("chapitres.json", "chapitres_complements.json", "chapitres_pratique.json"):
        with open(os.path.join(ROOT, "data", f), encoding="utf-8") as fh:
            chapters += json.load(fh)
    # Quiz de compréhension des cours complémentaires (ceux des modules sont dans data/labos)
    with open(os.path.join(ROOT, "data", "quiz_complements.json"), encoding="utf-8") as fh:
        quiz = json.load(fh)
    inconnus = set(quiz) - {c["id"] for c in chapters}
    if inconnus:
        sys.exit(f"quiz_complements.json : cours inconnus {sorted(inconnus)}")
    for c in chapters:
        if c["id"] in quiz:
            c.setdefault("extra", {})["quiz"] = quiz[c["id"]]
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
    attach_pedagogie(chapters, parcours["modules"], specs, pratique)
    attach_fiches(chapters)
    attach_cours(chapters)
    for i, c in enumerate(chapters):
        con.execute("""INSERT OR REPLACE INTO chapters(id,title,domain,summary,sections,demo,position,cp,objectifs,module,extra)
                       VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                    (c["id"], c["title"], c["domain"], c["summary"], json.dumps(c["sections"], ensure_ascii=False),
                     0, i, c.get("cp"), json.dumps(c.get("objectifs", []), ensure_ascii=False),
                     c.get("module"), json.dumps(c.get("extra", {}), ensure_ascii=False)))
    meta = {k: v for k, v in parcours.items() if k != "modules"}
    db.set_meta(con, "parcours", json.dumps(meta, ensure_ascii=False))
    return chapters


PEDA_CLES = ("pret", "analogies", "animations", "erreurs", "paliers", "pannes", "savoir", "situation", "jury",
             "pourquoi_module", "pourquoi_pratique", "videos")


def attach_pedagogie(chapters, modules, specs, pratique):
    """Ajoute à chaque module : test de prérequis, analogies, schémas animés, erreurs fréquentes,
    exercice en 3 paliers, labos en panne, savoir-faire, mise en situation, questions de jury,
    « pourquoi » de chaque étape du labo et repère des vidéos par partie du cours."""
    lab_dir = os.path.join(ROOT, "data", "labos")
    peda = {}
    for f in sorted(glob.glob(os.path.join(lab_dir, "pedagogie-*.json"))):
        peda.update(json.load(open(f, encoding="utf-8")))
    anims = json.load(open(os.path.join(lab_dir, "animations.json"), encoding="utf-8"))
    pq = json.load(open(os.path.join(lab_dir, "pourquoi.json"), encoding="utf-8"))
    ids = {c["id"] for c in chapters}
    for m in modules:
        mid, p = m["id"], peda.get(m["id"])
        if not p:
            sys.exit(f"Contenu pédagogique manquant pour {mid}")
        manque = [k for k in PEDA_CLES if k not in p]
        if manque:
            sys.exit(f"{mid} : rubriques manquantes {manque}")
        if len(p["pret"]) != 5:
            sys.exit(f"{mid} : le test « Es-tu prêt ? » doit avoir 5 questions")
        for q in p["pret"]:
            if not 0 <= q["bonne"] < len(q["choix"]) or q["revoir"] not in ids:
                sys.exit(f"{mid} : question de prérequis invalide ({q['q']})")
        for a in p["animations"]:
            if a not in anims:
                sys.exit(f"{mid} : schéma animé inconnu {a}")
        spec, pr = specs[mid], pratique[mid]
        if len(p["pourquoi_module"]) != len(spec.get("module", [])):
            sys.exit(f"{mid} : {len(p['pourquoi_module'])} « pourquoi » pour {len(spec.get('module', []))} étapes du labo")
        if len(p["pourquoi_pratique"]) != len(pr):
            sys.exit(f"{mid} : {len(p['pourquoi_pratique'])} « pourquoi » pour {len(pr)} exercices pratiques")
        ex = m["extra"]
        lab = ex["labo"]
        lab["module_pourquoi"] = p["pourquoi_module"]
        for x, w in zip(ex["pratique"], p["pourquoi_pratique"]):
            x["pourquoi"] = w
        for sg in lab.get("segments", []):
            sg["pourquoi"] = pq["segments"]
        for mc in lab.get("machines", []):
            t = pq["vmware"][mc["modele"]]
            mc["pourquoi"] = {"creation": pq["creation"] + t["creation"], "installation": t["installation"],
                              "configuration": t.get("configuration", [])}
            for k, v in mc["pourquoi"].items():
                if len(v) != len(mc[k]):
                    sys.exit(f"{mid} / {mc['nom']} : « pourquoi » incomplet pour l'étape {k}")
        for ap in lab.get("appareils", []):
            typ = next(a["type"] for a in spec["appareils"] if a["nom"] == ap["nom"])
            ap["pourquoi"] = pq["packet-tracer"][typ]
        cours_ids = [v["id"] for v in ex["videos"]["cours"]]
        for vid, sec in p["videos"].items():
            if vid not in cours_ids or not 0 <= sec < len(m["sections"]):
                sys.exit(f"{mid} : repère vidéo invalide {vid}")
        for v in ex["videos"]["cours"]:
            if v["id"] in p["videos"]:
                i = p["videos"][v["id"]]
                v["partie"] = {"num": i + 1, "titre": m["sections"][i]["title"]}
        ex["pedagogie"] = {k: p[k] for k in PEDA_CLES if not k.startswith("pourquoi") and k != "videos"}
        ex["pedagogie"]["animations"] = [dict(anims[a], id=a) for a in p["animations"]]


def attach_fiches(chapters):
    """Fiches visuelles : fiches de référence choisies pour chaque cours et commandes clés
    tirées des blocs de commandes du cours (décrites dans data/fiches/commandes.json)."""
    d = os.path.join(ROOT, "data", "fiches")
    refs = json.load(open(os.path.join(d, "references.json"), encoding="utf-8"))
    desc = json.load(open(os.path.join(d, "commandes.json"), encoding="utf-8"))
    refs.pop("_aide", None)
    ids = {c["id"] for c in chapters}
    for k, r in refs.items():
        for cid in r["cours"]:
            if cid not in ids:
                sys.exit(f"Fiche {k} : cours inconnu {cid}")
    for c in chapters:
        x = c.setdefault("extra", {})
        blocs = [s.get("code") for s in c["sections"]] + [p.get("code") for p in x.get("pratique", [])] \
            + [t.get("code") for t in x.get("travaux", [])]
        cmds, vus = [], set()
        for b in blocs:
            for ligne in (b or "").splitlines():
                ligne = ligne.strip()
                mots = ligne.split()
                if not mots or ligne.startswith("#"):
                    continue
                cle = mots[1] if mots[0] == "sudo" and len(mots) > 1 else mots[0]
                if cle in desc and cle not in vus and not cle.startswith("_"):
                    vus.add(cle)
                    cmds.append({"cmd": cle, "desc": desc[cle], "ex": ligne if len(ligne) <= 60 else ligne[:57] + "…"})
        x["fiches"] = {"references": [dict(r, id=k) for k, r in refs.items() if c["id"] in r["cours"]][:3],
                       "commandes": cmds[:12]}


BLOCS_COURS = {"p", "h", "liste", "etapes", "tableau", "exemple", "retenir", "attention", "code"}


def attach_cours(chapters):
    """Ajoute le cours détaillé (data/cours/<id>.json) à chaque partie d'un chapitre."""
    dossier = os.path.join(ROOT, "data", "cours")
    if not os.path.isdir(dossier):
        return
    par_id = {c["id"]: c for c in chapters}
    for nom in sorted(os.listdir(dossier)):
        if not nom.endswith(".json") or nom == "programmes.json":
            continue
        with open(os.path.join(dossier, nom), encoding="utf-8") as f:
            d = json.load(f)
        c = par_id.get(d.get("module") or nom[:-5])
        if not c:
            sys.exit(f"cours/{nom} : chapitre inconnu")
        if len(d["sections"]) != len(c["sections"]):
            sys.exit(f"cours/{nom} : {len(d['sections'])} parties pour {len(c['sections'])} dans le chapitre")
        for s, cs in zip(c["sections"], d["sections"]):
            if cs.get("titre") and cs["titre"] != s["title"]:
                sys.exit(f"cours/{nom} : partie « {cs['titre']} » au lieu de « {s['title']} »")
            for b in cs["blocs"]:
                if len(b) != 1 or next(iter(b)) not in BLOCS_COURS:
                    sys.exit(f"cours/{nom} : bloc inconnu {list(b)}")
                t = b.get("tableau")
                if t and any(len(l) != len(t["colonnes"]) for l in t["lignes"]):
                    sys.exit(f"cours/{nom} : tableau mal formé dans « {s['title']} »")
            for b in cs["blocs"]:
                if "h" in b:
                    b["id"] = "n-" + slug_notion(b["h"])
            s["cours"] = cs["blocs"]
    attach_programmes(chapters, dossier)


def slug_notion(texte):
    t = unicodedata.normalize("NFKD", texte.lower())
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def attach_programmes(chapters, dossier):
    """Programme d'un module (objectif + contenus), chaque contenu relié à la notion du cours qui l'explique."""
    chemin = os.path.join(dossier, "programmes.json")
    if not os.path.exists(chemin):
        return
    par_id = {c["id"]: c for c in chapters}
    with open(chemin, encoding="utf-8") as f:
        progs = json.load(f)["programmes"]
    for p in progs:
        contenus = []
        for ct in p["contenus"]:
            liens = []
            for cid, titre in ct["ou"]:
                c = par_id.get(cid)
                trouve = None
                for i, s in enumerate(c["sections"] if c else []):
                    for b in s.get("cours", []):
                        if b.get("h") == titre:
                            trouve = {"cours": cid, "module": c.get("module"), "id": b["id"], "partie": i + 1, "titre": titre}
                if not trouve:
                    sys.exit(f"programmes.json : notion « {titre} » introuvable dans {cid}")
                liens.append(trouve)
            contenus.append({"t": ct["t"], "ou": liens})
        for cid in p["modules"]:
            c = par_id.get(cid)
            if not c:
                sys.exit(f"programmes.json : module {cid} inconnu")
            c.setdefault("extra", {}).setdefault("programmes", []).append(
                {"titre": p["titre"], "objectif": p["objectif"], "contenus": contenus})


def attach_videos(chapters, specs):
    """Ajoute à chaque cours des vidéos YouTube vérifiées : installation du labo puis cours."""
    with open(os.path.join(ROOT, "data", "videos.json"), encoding="utf-8") as fh:
        v = json.load(fh)
    ch, vids = v["chaines"], v["videos"]

    def fiche(vid):
        x = vids[vid]
        k = ch[x["chaine"]]
        return {"id": vid, "titre": x["titre"], "playlist": bool(x.get("playlist")),
                "miniature": x.get("miniature", vid), "chaine": k["nom"], "langue": k["langue"],
                "chaine_url": k["url"], "abonnement": k["url"] + "?sub_confirmation=1", "site": k.get("site")}

    deja = {}
    for c in chapters:
        cours = v["cours"].get(c["id"])
        if not cours and c.get("sans_video"):
            continue  # aucune vidéo vérifiée pour ce cours : la rubrique n'est pas affichée
        if not cours:
            sys.exit(f"Aucune vidéo d'explication pour le cours {c['id']}")
        for x in cours:
            if x in deja:
                sys.exit(f"Vidéo {x} utilisée par {deja[x]} et {c['id']} : chaque cours doit avoir ses propres vidéos")
            deja[x] = c["id"]
        installation, spec = [], specs.get(c["id"])
        if spec:
            modeles = []
            if spec.get("machines"):
                modeles.append("vmware")
            for m in spec.get("machines", []):
                if m["modele"] not in modeles:
                    modeles.append(m["modele"])
            if spec.get("appareils") or "Packet Tracer" in spec.get("outil", ""):
                modeles.append("packet-tracer")
            for mo in modeles:
                installation += [fiche(x) for x in v["installation"][mo] if x not in [i["id"] for i in installation]]
        c.setdefault("extra", {})["videos"] = {"installation": installation, "cours": [fiche(x) for x in cours]}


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
            "segment": mc["segment"], "ip": v["ip"] + ("" if dhcp_ip else f"/{prefixe}"),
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
        appareils.append({"nom": ap["nom"], "type": ap["type"], "titre": tpl["titre"], "emplacement": tpl["emplacement"],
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
