"""Import de fiches dans le dictionnaire (format .fiches, .json ou .csv).

Format « .fiches » (texte, le plus simple à rédiger à la main) :

    ## APIPA
    dom: reseaux
    sigle: Automatic Private IP Addressing
    syn: adresse 169.254; auto-IP
    simple: Définition pour débutant.
    tech: Explication technique.
    cas: Situation concrète.
    cmd: windows | ipconfig /all | Affiche la configuration IP | Vérifie si l'adresse commence par 169.254
    voir: DHCP; Adresse IP
    cours: res-02

Une ligne « @dom reseaux » en tête de fichier fixe le domaine par défaut.
Plusieurs lignes « cmd: » sont permises. Les lignes vides et « # ... » sont ignorées.

JSON : liste d'objets {name, domain, acronym, synonyms[], simple, technical,
situation, related[], commands[{system,command,comment,verifies}], chapters[]}.
CSV : colonnes name;domain;acronym;synonyms;simple;technical;situation;related;chapters;commands
(listes séparées par « | », commandes « systeme>>>commande>>>commentaire>>>verifie » séparées par « ### »).
"""
import csv
import json

from .domains import DOMAINES, SYSTEMES_CMD

FIELD = {"dom": "domain", "sigle": "acronym", "syn": "synonyms", "simple": "simple", "tech": "technical",
         "cas": "situation", "voir": "related", "cours": "chapters", "cmd": "commands"}
REQUIRED = ("name", "domain", "simple", "technical", "situation")


class ImportErrorFiche(ValueError):
    pass


def _split(v, sep=";"):
    return [x.strip() for x in v.split(sep) if x.strip()]


def _cmd(v, sep=" | "):
    """système | commande | commentaire | ce que ça vérifie.
    La commande peut elle-même contenir des « | » (tubes shell) : on découpe
    le système à gauche et les deux derniers champs à droite."""
    parts = v.split(sep)
    if len(parts) < 4:
        raise ImportErrorFiche(f"commande mal formée (4 champs attendus) : {v}")
    return {"system": parts[0].strip(), "command": sep.join(parts[1:-2]).strip(),
            "comment": parts[-2].strip(), "verifies": parts[-1].strip()}


def parse_fiches(text, origin="?"):
    terms, cur, default_dom = [], None, None
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.rstrip()
        if not line.strip() or line.lstrip().startswith("# "):
            continue
        if line.startswith("@dom "):
            default_dom = line[5:].strip()
            continue
        if line.startswith("## "):
            cur = {"name": line[3:].strip(), "synonyms": [], "related": [], "chapters": [], "commands": [],
                   "_where": f"{origin}:{n}"}
            if default_dom:
                cur["domain"] = default_dom
            terms.append(cur)
            continue
        if cur is None or ":" not in line:
            raise ImportErrorFiche(f"{origin}:{n} ligne inattendue : {line[:60]}")
        key, val = line.split(":", 1)
        key, val = key.strip(), val.strip()
        if key not in FIELD:
            raise ImportErrorFiche(f"{origin}:{n} champ inconnu « {key} »")
        f = FIELD[key]
        if f in ("synonyms", "related", "chapters"):
            cur[f] += _split(val)
        elif f == "commands":
            cur[f].append(_cmd(val))
        else:
            cur[f] = val
    return terms


def parse_json(text):
    data = json.loads(text)
    return data["terms"] if isinstance(data, dict) else data


def parse_csv(text):
    out = []
    for row in csv.DictReader(text.splitlines(), delimiter=";"):
        out.append({
            "name": row["name"], "domain": row["domain"], "acronym": row.get("acronym", ""),
            "synonyms": _split(row.get("synonyms", ""), "|"), "simple": row["simple"],
            "technical": row["technical"], "situation": row["situation"],
            "related": _split(row.get("related", ""), "|"), "chapters": _split(row.get("chapters", ""), "|"),
            "commands": [_cmd(c, ">>>") for c in (row.get("commands") or "").split("###") if c.strip()],
        })
    return out


def parse_file(path):
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    if path.endswith(".json"):
        return parse_json(text)
    if path.endswith(".csv"):
        return parse_csv(text)
    return parse_fiches(text, origin=path.rsplit("/", 1)[-1])


def validate(terms, chapter_ids):
    """Renvoie la liste des erreurs (vide si tout est bon)."""
    errors = []
    for t in terms:
        where = t.get("_where", t.get("name", "?"))
        for f in REQUIRED:
            if not (t.get(f) or "").strip():
                errors.append(f"{where} : champ obligatoire manquant « {f} »")
        if t.get("domain") and t["domain"] not in DOMAINES:
            errors.append(f"{where} : domaine inconnu « {t['domain']} »")
        for c in t.get("chapters", []):
            if c not in chapter_ids:
                errors.append(f"{where} : chapitre inexistant « {c} »")
        for c in t.get("commands", []):
            if c["system"] not in SYSTEMES_CMD:
                errors.append(f"{where} : système de commande inconnu « {c['system']} »")
    return errors


def import_terms(con, terms, source="import"):
    """Écrit les fiches + leurs rattachements aux chapitres. Renvoie un bilan."""
    from . import db
    chapter_ids = {r["id"] for r in con.execute("SELECT id FROM chapters")}
    errors = validate(terms, chapter_ids)
    if errors:
        raise ImportErrorFiche("\n".join(errors))
    ids, links = [], 0
    for t in terms:
        tid = db.upsert_term(con, t, source=source)
        ids.append(tid)
        for c in t.get("chapters", []):
            db.link_chapter(con, tid, c, verified=0)  # validé ensuite par app/verification.py
            links += 1
    unresolved = db.resolve_relations(con)  # recalcule tout : un nouveau terme peut compléter d'anciennes fiches
    return {"terms": len(ids), "links": links, "unresolved_related": len(unresolved)}
