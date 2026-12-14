"""Accès à la base SQLite : schéma, écriture et requêtes du dictionnaire.

Conception pour la montée en charge (objectif 1 million de fiches) :
- index plein texte FTS5 (insensible aux accents) pour la recherche ;
- table `aliases` indexée (nom, sigle, synonymes normalisés) pour les
  correspondances exactes et par préfixe, quel que soit le volume ;
- index composites (domaine, lettre, nom) pour l'index A–Z et les filtres ;
- pagination côté serveur (LIMIT/OFFSET) : le navigateur ne reçoit
  jamais plus d'une page.
"""
import json
import os
import sqlite3
import time

from .textnorm import norm, tokens, slugify, letter_of

DB_PATH = os.environ.get("TSSR_DB", os.path.join(os.path.dirname(__file__), "..", "data", "tssr.db"))

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS terms(
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  letter TEXT NOT NULL,
  domain TEXT NOT NULL,
  acronym TEXT,
  synonyms TEXT NOT NULL DEFAULT '[]',
  simple TEXT NOT NULL,
  technical TEXT NOT NULL,
  situation TEXT NOT NULL,
  related TEXT NOT NULL DEFAULT '[]',
  commands TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT 'seed',
  demo INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS ix_terms_letter ON terms(letter, name_norm);
CREATE INDEX IF NOT EXISTS ix_terms_domain ON terms(domain, letter, name_norm);
CREATE INDEX IF NOT EXISTS ix_terms_name ON terms(name_norm);

CREATE TABLE IF NOT EXISTS aliases(
  alias_norm TEXT NOT NULL,
  term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,            -- name | acronym | synonym | expansion
  PRIMARY KEY(alias_norm, term_id, kind)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ix_aliases_term ON aliases(term_id);

CREATE VIRTUAL TABLE IF NOT EXISTS terms_fts USING fts5(
  name, acronym, synonyms, simple, technical, situation,
  content='terms', content_rowid='id',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3 4'
);

CREATE TABLE IF NOT EXISTS chapters(
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  domain TEXT NOT NULL,
  summary TEXT NOT NULL,
  sections TEXT NOT NULL DEFAULT '[]',
  demo INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  cp INTEGER,
  objectifs TEXT NOT NULL DEFAULT '[]',
  module INTEGER,              -- numéro du module dans le parcours de formation (NULL sinon)
  extra TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS term_chapters(
  term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  verified INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(term_id, chapter_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ix_tc_chapter ON term_chapters(chapter_id, term_id);

CREATE TABLE IF NOT EXISTS relations(
  term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  related_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  PRIMARY KEY(term_id, related_id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS veille_sources(
  id TEXT PRIMARY KEY, name TEXT, url TEXT, home TEXT, domain TEXT, lang TEXT,
  status TEXT DEFAULT 'jamais', error TEXT, last_fetch INTEGER, last_count INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS veille_articles(
  id INTEGER PRIMARY KEY,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  published INTEGER,
  summary_fr TEXT,
  tssr_note TEXT,
  domain TEXT NOT NULL,
  lang TEXT,
  demo INTEGER NOT NULL DEFAULT 0,
  fetched_at INTEGER
);
CREATE INDEX IF NOT EXISTS ix_veille_pub ON veille_articles(demo, published DESC);
CREATE INDEX IF NOT EXISTS ix_veille_dom ON veille_articles(demo, domain, published DESC);

CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
"""


def connect(path: str | None = None) -> sqlite3.Connection:
    con = sqlite3.connect(path or DB_PATH, timeout=30, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    return con


def init(con: sqlite3.Connection) -> None:
    con.executescript(SCHEMA)


def set_meta(con, key, value):
    con.execute("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, str(value)))


def get_meta(con, key, default=None):
    r = con.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
    return r["value"] if r else default


# --------------------------------------------------------------- écriture
def upsert_term(con, t: dict, source="seed") -> int:
    """Insère ou met à jour une fiche (clé : slug dérivé du nom)."""
    name = t["name"].strip()
    slug = t.get("slug") or slugify(name)
    syn = [s.strip() for s in t.get("synonyms", []) if s.strip()]
    row = (slug, name, norm(name), letter_of(name), t["domain"], (t.get("acronym") or "").strip() or None,
           json.dumps(syn, ensure_ascii=False), t["simple"].strip(), t["technical"].strip(),
           t["situation"].strip(), json.dumps(t.get("related", []), ensure_ascii=False),
           json.dumps(t.get("commands", []), ensure_ascii=False), source, int(t.get("demo", 0)), int(time.time()))
    old = con.execute("SELECT id FROM terms WHERE slug=?", (slug,)).fetchone()
    if old:
        tid = old["id"]
        _fts_delete(con, tid)
        con.execute("""UPDATE terms SET slug=?,name=?,name_norm=?,letter=?,domain=?,acronym=?,synonyms=?,simple=?,
                       technical=?,situation=?,related=?,commands=?,source=?,demo=?,updated_at=? WHERE id=?""",
                    row + (tid,))
        con.execute("DELETE FROM aliases WHERE term_id=?", (tid,))
    else:
        tid = con.execute("""INSERT INTO terms(slug,name,name_norm,letter,domain,acronym,synonyms,simple,technical,
                             situation,related,commands,source,demo,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                          row).lastrowid
    _fts_insert(con, tid)
    aliases = {(norm(name), "name")}
    # sigle court éventuellement contenu dans le nom : « DHCP », « VLAN »...
    if t.get("acronym"):
        aliases.add((norm(t["acronym"]), "expansion"))
    for s in syn:
        aliases.add((norm(s), "synonym"))
    for a, kind in aliases:
        if a:
            con.execute("INSERT OR IGNORE INTO aliases(alias_norm,term_id,kind) VALUES(?,?,?)", (a, tid, kind))
    return tid


def _fts_row(con, tid):
    r = con.execute("SELECT name,acronym,synonyms,simple,technical,situation FROM terms WHERE id=?", (tid,)).fetchone()
    syn = " ".join(json.loads(r["synonyms"]))
    return (tid, r["name"], r["acronym"] or "", syn, r["simple"], r["technical"], r["situation"])


def _fts_insert(con, tid):
    con.execute("INSERT INTO terms_fts(rowid,name,acronym,synonyms,simple,technical,situation) VALUES(?,?,?,?,?,?,?)",
                _fts_row(con, tid))


def _fts_delete(con, tid):
    con.execute("INSERT INTO terms_fts(terms_fts,rowid,name,acronym,synonyms,simple,technical,situation) "
                "VALUES('delete',?,?,?,?,?,?,?)", _fts_row(con, tid))


def link_chapter(con, term_id, chapter_id, verified=1):
    con.execute("INSERT OR IGNORE INTO term_chapters(term_id,chapter_id,verified) VALUES(?,?,?)",
                (term_id, chapter_id, verified))


def resolve_relations(con, term_ids=None):
    """Transforme les noms de « termes associés » en liens réels entre fiches."""
    q = "SELECT id, related FROM terms" + ("" if term_ids is None else
                                           f" WHERE id IN ({','.join('?' * len(term_ids))})")
    rows = con.execute(q, list(term_ids or [])).fetchall()
    unresolved = []
    for r in rows:
        con.execute("DELETE FROM relations WHERE term_id=?", (r["id"],))
        for name in json.loads(r["related"]):
            hit = con.execute("SELECT term_id FROM aliases WHERE alias_norm=? ORDER BY kind='name' DESC LIMIT 1",
                              (norm(name),)).fetchone()
            if hit and hit["term_id"] != r["id"]:
                con.execute("INSERT OR IGNORE INTO relations VALUES(?,?)", (r["id"], hit["term_id"]))
            elif not hit:
                unresolved.append((r["id"], name))
    return unresolved


# --------------------------------------------------------------- lecture
RANK_LIMIT = 20_000  # au-delà, classement BM25 limité aux correspondances du nom/sigle/synonymes
CAP = 1_000          # nombre maximal de résultats consultables pour une recherche très large


def _filters(domains, letter, alias="t"):
    where, args = [], []
    if domains:
        where.append(f"{alias}.domain IN ({','.join('?' * len(domains))})")
        args += list(domains)
    if letter:
        where.append(f"{alias}.letter=?")
        args.append(letter.upper() if letter != "#" else "#")
    return where, args


def search_terms(con, q="", domains=None, letter=None, page=1, size=20):
    """Recherche paginée. Ordre de pertinence :
    1. nom / sigle / synonyme identique à la saisie (« AD » -> Active Directory)
    2. nom / sigle / synonyme commençant par la saisie
    3. correspondance plein texte (BM25, le nom pèse plus que la définition)
    Sans saisie : ordre alphabétique (index A–Z)."""
    page = max(1, int(page))
    size = min(100, max(1, int(size)))
    off = (page - 1) * size
    where, args = _filters(domains, letter)
    qn = norm(q)
    if not qn:
        w = ("WHERE " + " AND ".join(where)) if where else ""
        total = con.execute(f"SELECT COUNT(*) FROM terms t {w}", args).fetchone()[0]
        rows = con.execute(f"SELECT t.*, 0 AS score FROM terms t {w} ORDER BY t.name_norm LIMIT ? OFFSET ?",
                           args + [size, off]).fetchall()
        return {"total": total, "page": page, "size": size, "items": rows, "query": q}

    toks = tokens(q)
    fts = " ".join(f'"{t}"*' if len(t) >= 2 else f'"{t}"' for t in toks)
    # mots entiers dans le nom, le sigle ou les synonymes (ex. « AD » dans « AD DS »)
    head = "{name acronym synonyms} : " + " ".join(f'"{t}"' for t in toks)
    hi = qn + "\uffff"
    w = (" AND " + " AND ".join(where)) if where else ""

    # Nombre de fiches correspondant au texte (avec filtres) : sert au total affiché
    # et à choisir la stratégie de classement.
    if where:
        n_fts = con.execute(f"SELECT COUNT(*) FROM terms_fts f JOIN terms t ON t.id=f.rowid "
                            f"WHERE terms_fts MATCH ? {w}", [fts] + args).fetchone()[0]
    else:
        n_fts = con.execute("SELECT COUNT(*) FROM terms_fts WHERE terms_fts MATCH ?", [fts]).fetchone()[0]
    large = n_fts > RANK_LIMIT

    if not large:
        # Cas courant : classement BM25 complet de toutes les correspondances, total exact.
        # Les filtres sont appliqués avant le calcul du score BM25 (moins de lignes à classer).
        body = (f"SELECT f.rowid, 100 - bm25(terms_fts, 10.0, 8.0, 6.0, 1.0, 0.8, 0.5) FROM terms_fts f "
                f"JOIN terms t ON t.id=f.rowid WHERE terms_fts MATCH ? {w}", [fts] + args)
    else:
        # Très gros volume (mots très fréquents) : on ne classe que les correspondances dans le
        # nom / sigle / synonymes, puis on complète avec des correspondances non classées.
        # Seuls les CAP premiers résultats sont consultables (« affinez votre recherche »).
        body = (f"""SELECT * FROM (SELECT f.rowid, 100 - bm25(terms_fts, 10.0, 8.0, 6.0, 1.0, 0.8, 0.5)
                     FROM terms_fts f JOIN terms t ON t.id=f.rowid WHERE terms_fts MATCH ? {w}
                     ORDER BY 2 DESC LIMIT {CAP})
                   UNION ALL
                   SELECT * FROM (SELECT f.rowid, 50 FROM terms_fts f JOIN terms t ON t.id=f.rowid
                     WHERE terms_fts MATCH ? {w} LIMIT {CAP})""",
                ["{name acronym synonyms} : " + fts] + args + [fts] + args)
    cand = f"""
      WITH cand(term_id, score) AS (
        SELECT term_id, CASE kind WHEN 'name' THEN 1000 WHEN 'expansion' THEN 950 ELSE 900 END
          FROM aliases WHERE alias_norm = ?
        UNION ALL
        SELECT * FROM (SELECT term_id, CASE kind WHEN 'name' THEN 600 ELSE 550 END
          FROM aliases WHERE length(?) >= 3 AND alias_norm > ? AND alias_norm < ? LIMIT {CAP})
        UNION ALL
        SELECT * FROM (SELECT rowid, 300 FROM terms_fts WHERE terms_fts MATCH ? LIMIT {CAP})
        UNION ALL
        {body[0]}
      ), best AS (SELECT term_id, MAX(score) AS score FROM cand GROUP BY term_id)
    """
    base_args = [qn, qn, qn, hi, head] + body[1]
    filt_args = [] if large else args  # en mode « gros volume », les filtres sont déjà dans body
    if large:
        total = n_fts
        rows = con.execute(cand + f"""SELECT t.*, b.score AS score FROM best b JOIN terms t ON t.id=b.term_id
                                     WHERE 1=1 {w} ORDER BY b.score DESC, t.name_norm LIMIT ? OFFSET ?""",
                           base_args + args + [size, min(off, CAP)]).fetchall()
        return {"total": total, "page": page, "size": size, "items": rows, "query": q,
                "capped": True, "max_results": CAP}
    # Une seule exécution : on récupère tous les candidats (au plus RANK_LIMIT + alias),
    # on trie en mémoire puis on ne charge que les fiches de la page demandée.
    cands = con.execute(cand + f"""SELECT b.term_id, b.score, t.name_norm FROM best b JOIN terms t ON t.id=b.term_id
                                  WHERE 1=1 {w}""", base_args + filt_args).fetchall()
    cands.sort(key=lambda r: (-r[1], r[2]))
    total = len(cands)
    page_ids = [r[0] for r in cands[off:off + size]]
    score = {r[0]: r[1] for r in cands[off:off + size]}
    by_id = {r["id"]: r for r in con.execute(
        f"SELECT * FROM terms WHERE id IN ({','.join('?' * len(page_ids))})", page_ids)} if page_ids else {}
    rows = [by_id[i] for i in page_ids]
    return {"total": total, "page": page, "size": size, "items": rows, "query": q}


def term_summary(r):
    return {"slug": r["slug"], "name": r["name"], "domain": r["domain"], "acronym": r["acronym"],
            "synonyms": json.loads(r["synonyms"]), "simple": r["simple"], "letter": r["letter"],
            "demo": bool(r["demo"])}


def get_term(con, slug):
    r = con.execute("SELECT * FROM terms WHERE slug=?", (slug,)).fetchone()
    if not r:
        return None
    d = term_summary(r)
    d.update({"technical": r["technical"], "situation": r["situation"],
              "commands": json.loads(r["commands"]), "source": r["source"]})
    rel = con.execute("""SELECT t.slug, t.name, t.domain FROM relations x JOIN terms t ON t.id=x.related_id
                         WHERE x.term_id=? ORDER BY t.name_norm""", (r["id"],)).fetchall()
    linked = {norm(x["name"]) for x in rel}
    d["related"] = [dict(x) for x in rel]
    # termes cités mais pas (encore) dans le dictionnaire : affichés sans lien
    d["related_unlinked"] = [n for n in json.loads(r["related"]) if norm(n) not in linked
                             and not con.execute("SELECT 1 FROM aliases WHERE alias_norm=?", (norm(n),)).fetchone()]
    d["chapters"] = [dict(x) for x in con.execute(
        """SELECT c.id, c.title, c.domain, c.demo, tc.verified FROM term_chapters tc JOIN chapters c ON c.id=tc.chapter_id
           WHERE tc.term_id=? ORDER BY c.position""", (r["id"],))]
    return d


def suivi_chapitre(extra):
    """Ce qu'il faut pour calculer la progression d'un module sans envoyer tout son contenu."""
    p = extra.get("pedagogie")
    if not p:
        return None
    return {"machines": [m["nom"] for m in extra.get("labo", {}).get("machines", [])],
            "pratique": len(extra.get("pratique", [])), "travaux": len(extra.get("travaux", [])),
            "pannes": len(p["pannes"]), "savoir": len(p["savoir"])}


def list_chapters(con):
    rows = []
    for r in con.execute(
        """SELECT c.id, c.title, c.domain, c.summary, c.demo, c.cp, c.module, c.extra,
                  json_extract(c.extra, '$.labo.outil') AS outil,
                  (SELECT COUNT(*) FROM term_chapters tc WHERE tc.chapter_id=c.id) AS nb_termes
           FROM chapters c ORDER BY c.module, c.cp, c.position"""):
        d = dict(r)
        d["suivi"] = suivi_chapitre(json.loads(d.pop("extra") or "{}"))
        rows.append(d)
    return rows


def get_chapter(con, cid):
    c = con.execute("SELECT * FROM chapters WHERE id=?", (cid,)).fetchone()
    if not c:
        return None
    d = dict(c)
    d["sections"] = json.loads(c["sections"])
    d["objectifs"] = json.loads(c["objectifs"])
    d["extra"] = json.loads(c["extra"])
    d["approfondir"] = [dict(r) for r in con.execute(
        f"SELECT id, title, cp FROM chapters WHERE id IN ({','.join('?' * len(d['extra'].get('approfondir', [])))})",
        d["extra"].get("approfondir", []))]
    # navigation précédent / suivant : dans le parcours de formation ou dans le référentiel (CP)
    if c["module"] is not None:
        order = [r["id"] for r in con.execute("SELECT id FROM chapters WHERE module IS NOT NULL ORDER BY module")]
    else:
        order = [r["id"] for r in con.execute("SELECT id FROM chapters WHERE module IS NULL ORDER BY cp, position")]
    i = order.index(cid)
    nav = lambda j: dict(con.execute("SELECT id, title, cp, module FROM chapters WHERE id=?", (order[j],)).fetchone())
    d["prev"] = nav(i - 1) if i > 0 else None
    d["next"] = nav(i + 1) if i < len(order) - 1 else None
    d["terms"] = [dict(r) for r in con.execute(
        """SELECT t.slug, t.name, t.domain, t.acronym, t.simple FROM term_chapters tc JOIN terms t ON t.id=tc.term_id
           WHERE tc.chapter_id=? ORDER BY t.name_norm""", (cid,))]
    return d


def stats(con):
    dom = {r["domain"]: r["n"] for r in con.execute("SELECT domain, COUNT(*) n FROM terms GROUP BY domain")}
    let = {r["letter"]: r["n"] for r in con.execute("SELECT letter, COUNT(*) n FROM terms GROUP BY letter")}
    return {
        "terms": con.execute("SELECT COUNT(*) FROM terms").fetchone()[0],
        "terms_demo": con.execute("SELECT COUNT(*) FROM terms WHERE demo=1").fetchone()[0],
        "chapters": con.execute("SELECT COUNT(*) FROM chapters").fetchone()[0],
        "chapters_demo": con.execute("SELECT COUNT(*) FROM chapters WHERE demo=1").fetchone()[0],
        "links": con.execute("SELECT COUNT(*) FROM term_chapters").fetchone()[0],
        "links_verified": con.execute("SELECT COUNT(*) FROM term_chapters WHERE verified=1").fetchone()[0],
        "by_domain": dom, "by_letter": let,
    }
