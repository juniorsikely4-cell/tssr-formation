"""Tests de l'API et des données (python -m unittest discover -s tests -v)."""
import json
import re
import os
import sqlite3
import subprocess
import sys
import unittest
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.helpers import ROOT, get_json, make_env, start_app, start_feed_server, tempdir  # noqa: E402

os.environ.setdefault("NO_PROXY", "127.0.0.1,localhost")


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.feed, cls.feed_port = start_feed_server()
        cls.tmp = tempdir()
        cls.env, cls.db = make_env(cls.tmp, cls.feed_port)
        cls.proc, cls.base = start_app(cls.env)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=5)
        cls.feed.shutdown()
        cls.feed.server_close()

    def terms(self, **p):
        st, d = get_json(self.base + "/api/terms?" + urllib.parse.urlencode(p))
        self.assertEqual(st, 200)
        return d

    # ---------- volume et qualité
    def test_volume_minimum(self):
        st, s = get_json(self.base + "/api/stats")
        self.assertGreaterEqual(s["terms"], 426)
        self.assertGreaterEqual(s["links_verified"], 324)
        self.assertEqual(len(s["by_domain"]), 17)

    def test_toutes_les_fiches_completes(self):
        con = sqlite3.connect(self.db)
        n = con.execute("""SELECT COUNT(*) FROM terms WHERE length(simple)<40 OR length(technical)<60
                           OR length(situation)<50""").fetchone()[0]
        self.assertEqual(n, 0)

    # ---------- recherche
    def test_sigle_AD_remonte_active_directory(self):
        self.assertEqual(self.terms(q="AD")["items"][0]["name"], "Active Directory")
        self.assertEqual(self.terms(q="ad")["items"][0]["name"], "Active Directory")

    def test_autres_sigles(self):
        for q, attendu in [("DHCP", "DHCP"), ("GPO", "GPO"), ("RPO", "RPO"), ("NAS", "NAS"), ("VM", "Machine virtuelle"),
                           ("Automatic Private IP Addressing", "APIPA"), ("CVE", "CVE")]:
            self.assertEqual(self.terms(q=q)["items"][0]["name"], attendu, q)

    def test_synonyme(self):
        self.assertEqual(self.terms(q="ransomware")["items"][0]["name"], "Rançongiciel")
        self.assertEqual(self.terms(q="stratégie de groupe")["items"][0]["name"], "GPO")

    def test_sans_accents(self):
        self.assertEqual(self.terms(q="rancongiciel")["items"][0]["name"], "Rançongiciel")
        self.assertEqual(self.terms(q="cybersecurite")["items"][0]["name"], "Cybersécurité")
        self.assertEqual(self.terms(q="sauvegarde incrementielle")["items"][0]["name"], "Sauvegarde incrémentielle")

    def test_aucun_resultat(self):
        d = self.terms(q="xqzwv")
        self.assertEqual(d["total"], 0)
        self.assertEqual(d["items"], [])

    # ---------- filtres et index
    def test_filtres_combines(self):
        d = self.terms(q="sauvegarde", domain="sauvegarde,stockage", letter="S", size=100)
        self.assertGreater(d["total"], 0)
        for t in d["items"]:
            self.assertIn(t["domain"], ("sauvegarde", "stockage"))
            self.assertEqual(t["letter"], "S")
        seul = self.terms(q="sauvegarde", domain="sauvegarde", size=100)["total"]
        self.assertLessEqual(seul, self.terms(q="sauvegarde", domain="sauvegarde,stockage", size=100)["total"])

    def test_index_az(self):
        d = self.terms(letter="K", size=100)
        self.assertTrue(all(t["name"].upper().startswith("K") for t in d["items"]))
        noms = [t["name"] for t in self.terms(letter="R", size=100)["items"]]
        self.assertEqual(noms, sorted(noms, key=lambda n: __import__("app.textnorm", fromlist=["norm"]).norm(n)))

    def test_pagination_serveur(self):
        p1, p2 = self.terms(page=1, size=20), self.terms(page=2, size=20)
        self.assertEqual(len(p1["items"]), 20)
        self.assertEqual(p1["pages"], -(-p1["total"] // 20))
        self.assertFalse({t["slug"] for t in p1["items"]} & {t["slug"] for t in p2["items"]})

    # ---------- navigation fiche <-> chapitre
    def test_fiche_vers_chapitre_et_retour(self):
        st, t = get_json(self.base + "/api/terms/apipa")
        self.assertEqual(st, 200)
        self.assertTrue(t["commands"])
        self.assertIn("ipconfig", t["commands"][0]["command"])
        ch_ids = [c["id"] for c in t["chapters"]]
        self.assertIn("res-02", ch_ids)
        st, ch = get_json(self.base + "/api/chapters/res-02")
        self.assertIn("apipa", [x["slug"] for x in ch["terms"]])
        self.assertTrue(any(r["slug"] == "dhcp" for r in t["related"]))

    def test_chaque_chapitre_a_des_definitions(self):
        st, d = get_json(self.base + "/api/chapters")
        self.assertTrue(all(c["nb_termes"] > 0 for c in d["items"]))

    def test_cours_couvrent_les_9_cp(self):
        st, d = get_json(self.base + "/api/chapters")
        ref = [c for c in d["items"] if c["module"] is None]
        self.assertGreaterEqual(len(ref), 50)
        par_cp = {}
        for c in ref:
            par_cp.setdefault(c["cp"], []).append(c)
        self.assertEqual(sorted(par_cp), list(range(1, 10)))
        self.assertTrue(all(len(v) >= 2 for v in par_cp.values()))
        st, ch = get_json(self.base + "/api/chapters/cp9-01")
        self.assertEqual(ch["cp"], 9)
        self.assertTrue(ch["objectifs"])
        self.assertTrue(any(sec.get("code") for sec in ch["sections"]))
        self.assertIn("sysprep", [t["slug"] for t in ch["terms"]])
        self.assertIsNotNone(ch["prev"])
        st, t = get_json(self.base + "/api/terms/sysprep")
        self.assertIn("cp9-01", [c["id"] for c in t["chapters"]])

    def test_parcours_pas_a_pas(self):
        st, s = get_json(self.base + "/api/stats")
        par = s["parcours"]
        self.assertNotIn("periodes", par)
        self.assertEqual(len(par["parties"]), 11)
        st, d = get_json(self.base + "/api/chapters")
        mods = [c for c in d["items"] if c["module"] is not None]
        self.assertEqual([c["module"] for c in mods], list(range(1, 24)))
        self.assertEqual(sorted(m for p in par["parties"] for m in p["modules"]), sorted(c["id"] for c in mods))
        st, m = get_json(self.base + "/api/chapters/m01")
        self.assertIsNone(m["prev"])
        self.assertEqual(m["next"]["id"], "m02")
        for c in mods:
            st, m = get_json(self.base + "/api/chapters/" + c["id"])
            lab = m["extra"]["labo"]
            self.assertEqual(len(m["extra"]["pratique"]), len(m["sections"]), c["id"])
            self.assertTrue(m["extra"].get("quiz") and m["extra"].get("sources"), c["id"])
            # création complète : soit des VM détaillées, soit des appareils Packet Tracer câblés
            self.assertTrue(lab.get("machines") or (lab.get("appareils") and lab.get("cablage")), c["id"])
            for vm in lab.get("machines", []):
                self.assertTrue(vm["creation"] and vm["installation"] and vm["reglages"], (c["id"], vm["nom"]))
                self.assertNotIn("{", " ".join(vm["installation"] + vm["configuration"]), (c["id"], vm["nom"]))

    def test_aucune_reference_personnelle(self):
        st, d = get_json(self.base + "/api/chapters")
        blob = json.dumps([get_json(self.base + "/api/chapters/" + c["id"])[1] for c in d["items"]], ensure_ascii=False)
        st, s = get_json(self.base + "/api/stats")
        blob += json.dumps(s, ensure_ascii=False)
        for mot in ("EEDN", "SIK", "2026-12", "formateur", "Période"):
            self.assertFalse(mot in blob, f"référence trouvée : {mot}")

    def test_quiz_dans_chaque_cours(self):
        for c in get_json(self.base + "/api/chapters")[1]["items"]:
            quiz = get_json(self.base + "/api/chapters/" + c["id"])[1]["extra"].get("quiz", [])
            self.assertGreaterEqual(len(quiz), 1, c["id"])
            if c.get("module") is None:
                self.assertGreaterEqual(len(quiz), 3, c["id"])

    def test_videos_youtube_chaque_cours(self):
        st, d = get_json(self.base + "/api/chapters")
        ids = re.compile(r"^([A-Za-z0-9_-]{11}|PL[A-Za-z0-9_-]{16,})$")
        vus = {}
        self.assertEqual(len(d["items"]), 85)
        for c in d["items"]:
            if c["id"] in ("ia-01", "sec-03", "ad-03", "tech-01"):
                continue  # aucune vidéo vérifiée pour ce cours
            v = get_json(self.base + "/api/chapters/" + c["id"])[1]["extra"]["videos"]
            self.assertGreaterEqual(len(v["cours"]), 2, c["id"])
            for x in v["cours"]:
                self.assertNotIn(x["id"], vus, f"{x['id']} déjà utilisée par {vus.get(x['id'])} et {c['id']}")
                vus[x["id"]] = c["id"]
            for x in v["cours"] + v["installation"]:
                self.assertRegex(x["id"], ids)
                self.assertTrue(x["titre"] and x["chaine"], c["id"])
                self.assertTrue(x["abonnement"].startswith("https://www.youtube.com/") and x["abonnement"].endswith("?sub_confirmation=1"))
            if c.get("module") is not None:
                self.assertGreaterEqual(len(v["installation"]), 1, c["id"])
        m15 = get_json(self.base + "/api/chapters/m15")[1]["extra"]["videos"]
        self.assertEqual([x["id"] for x in m15["cours"]][:2], ["Yhfrq41M_24", "72zGvBsfkMk"])
        self.assertIn("cmR_tbf_A04", [x["id"] for x in m15["installation"]])
        m03 = get_json(self.base + "/api/chapters/m03")[1]["extra"]["videos"]
        self.assertEqual([x["id"] for x in m03["installation"]], ["ev1MVHD8NPA"])

    def test_pedagogie_de_chaque_module(self):
        st, d = get_json(self.base + "/api/chapters")
        mods = [c for c in d["items"] if c["module"] is not None]
        self.assertEqual(len(mods), 23)
        ids = {c["id"] for c in d["items"]}
        for m in mods:
            self.assertTrue(m["suivi"] and m["suivi"]["savoir"] >= 5, m["id"])
            c = get_json(self.base + "/api/chapters/" + m["id"])[1]
            p, x = c["extra"]["pedagogie"], c["extra"]
            self.assertEqual(len(p["pret"]), 5, m["id"])
            for q in p["pret"]:
                self.assertIn(q["revoir"], ids)
                self.assertTrue(0 <= q["bonne"] < len(q["choix"]))
            self.assertGreaterEqual(len(p["analogies"]), 3, m["id"])
            self.assertGreaterEqual(len(p["erreurs"]), 4, m["id"])
            self.assertGreaterEqual(len(p["pannes"]), 2, m["id"])
            self.assertGreaterEqual(len(p["jury"]), 5, m["id"])
            self.assertTrue(p["paliers"]["guide"] and p["paliers"]["indices"] and p["paliers"]["objectif"])
            self.assertTrue(p["situation"]["ticket"] and p["situation"]["corrige"])
            for a in p["animations"]:
                self.assertGreaterEqual(len(a["etapes"]), 4)
                for e in a["etapes"]:
                    self.assertTrue(0 <= e["de"] < len(a["acteurs"]) and 0 <= e["vers"] < len(a["acteurs"]) and e["explication"])
            self.assertTrue(all(q.get("pourquoi") for q in x["pratique"]), m["id"])
            self.assertEqual(len(x["labo"].get("module_pourquoi", [])), len(x["labo"].get("module", [])))
            for mc in x["labo"].get("machines", []):
                self.assertEqual(len(mc["pourquoi"]["creation"]), len(mc["creation"]))
                self.assertEqual(len(mc["pourquoi"]["installation"]), len(mc["installation"]))
            self.assertTrue(all(v.get("partie") for v in x["videos"]["cours"]), m["id"])

    def test_cours_detaille_m03(self):
        import glob
        for f in [g for g in glob.glob(os.path.join(ROOT, "data", "cours", "*.json")) if not g.endswith("programmes.json")]:
            cid = os.path.basename(f)[:-5]
            st, ch = get_json(self.base + f"/api/chapters/{cid}")
            self.assertEqual(st, 200)
            for s in ch["sections"]:
                self.assertTrue(s.get("cours"), f"{cid} : partie sans cours détaillé")
                mots = sum(len(str(b).split()) for b in s["cours"])
                self.assertGreater(mots, 250 if cid in ("m03", "m15", "m20") else 140, f"{cid} / {s['title']} trop court")
                for b in s["cours"]:
                    if "tableau" in b:
                        self.assertTrue(all(len(l) == len(b["tableau"]["colonnes"]) for l in b["tableau"]["lignes"]), f"{cid} / {s['title']} : tableau")
                self.assertTrue(any("retenir" in b for b in s["cours"]))

    def test_chaque_cours_a_sa_lecon(self):
        # Seul ia-01 n'a pas de leçon séparée : son texte et son labo sont déjà détaillés.
        st, d = get_json(self.base + "/api/chapters")
        sans = {c["id"] for c in d["items"] if not os.path.exists(os.path.join(ROOT, "data", "cours", c["id"] + ".json"))}
        self.assertLessEqual(sans, {"ia-01"})

    def test_programme_relie_aux_notions(self):
        for cid in ("m15", "m20"):
            st, ch = get_json(self.base + f"/api/chapters/{cid}")
            progs = ch["extra"]["programmes"]
            self.assertEqual(len(progs[0]["contenus"]), 24)
            ids = {b["id"] for s in ch["sections"] for b in s.get("cours", []) if "id" in b}
            for ct in progs[0]["contenus"]:
                for o in ct["ou"]:
                    if o["cours"] == cid:
                        self.assertIn(o["id"], ids)

    def test_fiches_visuelles_chaque_cours(self):
        st, d = get_json(self.base + "/api/chapters")
        for c in d["items"]:
            f = get_json(self.base + "/api/chapters/" + c["id"])[1]["extra"]["fiches"]
            self.assertGreaterEqual(len(f["references"]), 1, c["id"])
            for r in f["references"]:
                self.assertTrue(r["titre"] and (r.get("cartes") or r.get("lignes")))
            for m in f["commandes"]:
                self.assertTrue(m["cmd"] and m["desc"] and m["ex"])

    def test_fiche_inconnue_404(self):
        st, d = get_json(self.base + "/api/terms/nexiste-pas")
        self.assertEqual(st, 404)

    # ---------- veille
    def test_veille_actualisation_et_source_en_panne(self):
        st, avant = get_json(self.base + "/api/veille")
        self.assertTrue(avant["showing_demo"])
        self.assertTrue(all(a["demo"] == 1 for a in avant["items"]))
        st, rep = get_json(self.base + "/api/veille/refresh", method="POST")
        etats = {s["id"]: s["status"] for s in rep["sources"]}
        self.assertEqual(etats, {"test-fr": "ok", "test-en": "ok", "test-panne": "erreur"})
        st, v = get_json(self.base + "/api/veille")
        self.assertFalse(v["showing_demo"])
        self.assertEqual(v["total"], 4)
        self.assertIsNotNone(v["last_refresh"])
        dates = [a["published"] for a in v["items"]]
        self.assertEqual(dates, sorted(dates, reverse=True))
        st, asc = get_json(self.base + "/api/veille?order=asc")
        self.assertEqual([a["published"] for a in asc["items"]], sorted(dates))
        par_titre = {a["title"]: a for a in v["items"]}
        cve = par_titre["Vulnérabilité critique dans un serveur VPN (CVE-2026-0001)"]
        self.assertEqual(cve["domain"], "cybersecurite")
        self.assertTrue(cve["summary_fr"])
        self.assertIn("correctif", cve["tssr_note"])
        en = par_titre["New Wi-Fi 7 switch and router firmware released"]
        self.assertIsNone(en["summary_fr"])  # pas de résumé inventé pour une source anglaise
        st, cy = get_json(self.base + "/api/veille?domain=cybersecurite")
        self.assertTrue(all(a["domain"] == "cybersecurite" for a in cy["items"]))
        panne = [s for s in v["sources"] if s["id"] == "test-panne"][0]
        self.assertEqual(panne["status"], "erreur")
        self.assertTrue(panne["error"])


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.feed, port = start_feed_server()
        self.tmp = tempdir()
        self.env, self.db = make_env(self.tmp, port)

    def tearDown(self):
        self.feed.shutdown()
        self.feed.server_close()

    def run_import(self, path, *extra):
        return subprocess.run([sys.executable, os.path.join(ROOT, "import_termes.py"), path, "--base", self.db, *extra],
                              env=self.env, capture_output=True, text=True)

    def test_import_fiches_json_csv(self):
        fiches = os.path.join(self.tmp, "n.fiches")
        with open(fiches, "w", encoding="utf-8") as fh:
            fh.write("""## Terme de test A
dom: reseaux
sigle: TTA
syn: essai alpha
simple: Définition simple du terme de test A pour vérifier l'import.
tech: Explication technique du terme A, assez longue pour passer le contrôle de qualité.
cas: Situation concrète du terme A utilisée par les tests automatiques de l'application.
cmd: linux | ip -br a | grep UP | Liste les interfaces actives | Vérifie qu'une interface est UP
voir: DHCP
cours: res-02
""")
        jsn = os.path.join(self.tmp, "n.json")
        with open(jsn, "w", encoding="utf-8") as fh:
            json.dump([{"name": "Terme de test B", "domain": "linux", "simple": "Définition simple du terme B pour l'import JSON.",
                        "technical": "Explication technique du terme B, suffisamment détaillée pour le contrôle.",
                        "situation": "Situation concrète du terme B utilisée par les tests automatiques.",
                        "chapters": ["lin-01"], "related": ["SSH"]}], fh)
        csvp = os.path.join(self.tmp, "n.csv")
        with open(csvp, "w", encoding="utf-8") as fh:
            fh.write("name;domain;acronym;synonyms;simple;technical;situation;related;chapters;commands\n"
                     "Terme de test C;glpi;;essai gamma;Définition simple du terme C pour l'import CSV.;"
                     "Explication technique du terme C, suffisamment détaillée pour le contrôle.;"
                     "Situation concrète du terme C utilisée par les tests automatiques.;GLPI;glpi-01;"
                     "linux>>>ls -l /var/www | grep glpi>>>Liste le dossier>>>Vérifie la présence de GLPI\n")
        for p in (fiches, jsn, csvp):
            r = self.run_import(p)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        con = sqlite3.connect(self.db)
        con.row_factory = sqlite3.Row
        for name, ch in (("Terme de test A", "res-02"), ("Terme de test B", "lin-01"), ("Terme de test C", "glpi-01")):
            row = con.execute("""SELECT tc.verified FROM terms t JOIN term_chapters tc ON tc.term_id=t.id
                                 WHERE t.name=? AND tc.chapter_id=?""", (name, ch)).fetchone()
            self.assertIsNotNone(row, name)
            self.assertEqual(row["verified"], 1, name)
        cmd = json.loads(con.execute("SELECT commands FROM terms WHERE name='Terme de test A'").fetchone()[0])[0]
        self.assertEqual(cmd["command"], "ip -br a | grep UP")  # le tube dans la commande est conservé
        # recherche par sigle et par synonyme du terme importé (index plein texte à jour)
        sys.path.insert(0, ROOT)
        from app import db
        c2 = db.connect(self.db)
        self.assertEqual(db.search_terms(c2, "TTA")["items"][0]["name"], "Terme de test A")
        self.assertEqual(db.search_terms(c2, "essai gamma")["items"][0]["name"], "Terme de test C")

    def test_import_refuse_donnees_invalides(self):
        bad = os.path.join(self.tmp, "bad.fiches")
        with open(bad, "w", encoding="utf-8") as fh:
            fh.write("## Terme incomplet\ndom: inconnu\nsimple: x\ncours: chapitre-absent\n")
        r = self.run_import(bad)
        self.assertEqual(r.returncode, 1)
        self.assertIn("domaine inconnu", r.stdout)
        self.assertIn("chapitre inexistant", r.stdout)

    def test_mise_a_jour_sans_doublon(self):
        p = os.path.join(self.tmp, "maj.fiches")
        with open(p, "w", encoding="utf-8") as fh:
            fh.write("## DHCP\ndom: reseaux\nsimple: Nouvelle définition simple du DHCP pour le test de mise à jour.\n"
                     "tech: Nouvelle explication technique du DHCP pour vérifier la mise à jour sans doublon.\n"
                     "cas: Nouvelle situation concrète pour vérifier que la fiche est remplacée.\ncours: res-02\n")
        con = sqlite3.connect(self.db)
        avant = con.execute("SELECT COUNT(*) FROM terms").fetchone()[0]
        self.assertEqual(self.run_import(p).returncode, 0)
        self.assertEqual(con.execute("SELECT COUNT(*) FROM terms").fetchone()[0], avant)
        self.assertIn("Nouvelle définition", con.execute("SELECT simple FROM terms WHERE slug='dhcp'").fetchone()[0])


if __name__ == "__main__":
    unittest.main(verbosity=2)
