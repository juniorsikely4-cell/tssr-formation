"""Tests de l'interface dans un vrai navigateur (Playwright + Chromium/Chrome).

    pip install playwright && playwright install chromium
    python -m unittest tests.test_ui -v

Variable facultative : TSSR_CHROME=/chemin/vers/chrome pour utiliser un Chrome déjà installé.
"""
import os
import re
import subprocess
import sys
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
import threading

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.helpers import ROOT, QuietHandler, free_port, make_env, start_app, start_feed_server, tempdir  # noqa: E402

try:
    from playwright.sync_api import sync_playwright, expect
except ImportError:  # pragma: no cover
    sync_playwright = None

SHOTS = os.environ.get("TSSR_SHOTS")  # dossier où enregistrer des captures (facultatif)


@unittest.skipIf(sync_playwright is None, "Playwright non installé")
class UiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.feed, port = start_feed_server()
        cls.tmp = tempdir()
        cls.env, cls.db = make_env(cls.tmp, port)
        cls.proc, cls.base = start_app(cls.env)
        cls.pw = sync_playwright().start()
        exe = os.environ.get("TSSR_CHROME")
        cls.browser = cls.pw.chromium.launch(executable_path=exe) if exe else cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.proc.terminate()
        cls.feed.shutdown()

    def page(self, **ctx):
        c = self.browser.new_context(**ctx)
        self.addCleanup(c.close)
        p = c.new_page()
        p.set_default_timeout(8000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        self.addCleanup(lambda: self.assertEqual(errors, [], "erreurs JavaScript"))
        return p

    def shot(self, p, name):
        if SHOTS:
            os.makedirs(SHOTS, exist_ok=True)
            p.screenshot(path=os.path.join(SHOTS, name + ".png"), full_page=False)

    # ------------------------------------------------------------ thème
    def test_theme_systeme_puis_memorise(self):
        ctx = self.browser.new_context(color_scheme="dark")
        self.addCleanup(ctx.close)
        p = ctx.new_page()
        p.goto(self.base + "/#/")
        expect(p.locator("html")).to_have_attribute("data-theme", "dark")      # préférence système
        self.shot(p, "accueil-sombre")
        p.click("#theme-btn")
        expect(p.locator("html")).to_have_attribute("data-theme", "light")
        expect(p.locator("#theme-btn")).to_have_attribute("aria-pressed", "false")
        p.reload()
        expect(p.locator("html")).to_have_attribute("data-theme", "light")     # choix mémorisé
        self.assertEqual(p.evaluate("localStorage.getItem('tssr-theme')"), "light")
        p2 = self.page(color_scheme="light")
        p2.goto(self.base + "/#/")
        expect(p2.locator("html")).to_have_attribute("data-theme", "light")
        self.shot(p2, "accueil-clair")

    # ------------------------------------------------------------ recherche
    def test_recherche_par_sigle_depuis_la_barre(self):
        p = self.page()
        p.goto(self.base + "/#/")
        p.fill("#q", "AD")
        expect(p).to_have_url(re.compile(r"#/dictionnaire\?q=AD"))
        expect(p.locator(".result h3").first).to_have_text("Active Directory")
        self.shot(p, "recherche-AD")

    def test_aucun_resultat(self):
        p = self.page()
        p.goto(self.base + "/#/dictionnaire?q=xqzwv")
        expect(p.locator(".empty h2")).to_have_text("Aucun résultat")

    def test_filtres_combines_et_index(self):
        p = self.page()
        p.goto(self.base + "/#/dictionnaire")
        p.click('[data-dom="sauvegarde"]')
        p.click('[data-dom="stockage"]')
        p.click('[data-letter="S"]')
        expect(p).to_have_url(re.compile(r"d=sauvegarde%2Cstockage|d=sauvegarde,stockage"))
        expect(p).to_have_url(re.compile(r"l=S"))
        expect(p.locator('[data-dom="sauvegarde"]')).to_have_attribute("aria-pressed", "true")
        expect(p.locator(".result h3").first).to_have_text(re.compile(r"^S", re.I))
        p.wait_for_load_state("networkidle")
        names = p.locator(".result h3").all_text_contents()
        self.assertTrue(names)
        self.assertTrue(all(n.upper().startswith("S") for n in names), names)
        badges = p.locator(".result .badge:has(.dot)").all_text_contents()   # badges de domaine
        self.assertEqual(len(badges), len(names))
        self.assertTrue(all(b in ("Sauvegarde", "Stockage") for b in badges), badges)
        self.shot(p, "filtres-combines")
        p.click('[data-action="reset"]')
        expect(p).to_have_url(re.compile(r"#/dictionnaire$"))
        p.click('[data-letter="K"]')
        expect(p.locator('[data-letter="K"]')).to_have_attribute("aria-pressed", "true")
        names = p.locator(".result h3").all_text_contents()
        self.assertTrue(names and all(n.upper().startswith("K") for n in names), names)

    def test_pagination(self):
        p = self.page()
        p.goto(self.base + "/#/dictionnaire")
        first = p.locator(".result h3").first.text_content()
        p.click("text=Suivant →")
        expect(p).to_have_url(re.compile(r"p=2"))
        expect(p.locator("#count")).to_be_visible()
        expect(p.locator(".pager span")).to_have_text(re.compile(r"Page 2 sur"))
        expect(p.locator(".result h3").first).not_to_have_text(first)

    # ------------------------------------------------------------ navigation
    def test_fiche_vers_cours_et_retour(self):
        p = self.page()
        p.goto(self.base + "/#/dictionnaire?q=apipa")
        p.click(".result >> nth=0")
        expect(p.locator("h1")).to_have_text("APIPA")
        expect(p.locator(".cmd pre").first).to_contain_text("ipconfig")
        self.shot(p, "fiche-apipa")
        p.click("text=Adressage IPv4, sous-réseaux et DHCP")
        expect(p.locator("h1")).to_have_text("Adressage IPv4, sous-réseaux et DHCP")
        self.shot(p, "chapitre-res02")
        p.locator(".block .links a", has_text="APIPA").click()
        expect(p.locator("h1")).to_have_text("APIPA")
        p.get_by_role("link", name="DHCP", exact=True).click()
        expect(p.locator("h1")).to_have_text("DHCP")

    def test_cours_par_cp(self):
        p = self.page()
        p.goto(self.base + "/#/cours?vue=referentiel")
        expect(p.locator("section.cp")).to_have_count(9)
        expect(p.locator("#cp-9 .course")).to_have_count(4)
        self.shot(p, "cours")
        p.click('[data-jump="cp-6"]')
        p.locator("#cp-6 .course", has_text="PowerShell pas à pas").click()
        expect(p.locator("h1")).to_have_text("PowerShell pas à pas")
        expect(p.locator(".badge-cp")).to_have_text("CP 6")
        expect(p.locator(".block-obj li").first).to_be_visible()
        expect(p.locator(".chapter .cmd pre").first).to_be_visible()
        self.shot(p, "chapitre-cp6")
        titre = p.locator("h1").text_content()
        p.locator(".chap-nav a", has_text="Suivant").click()
        expect(p.locator("h1")).not_to_have_text(titre)

    def test_parcours_pas_a_pas(self):
        p = self.page()
        p.goto(self.base + "/#/cours")
        expect(p.locator("section.periode")).to_have_count(11)
        expect(p.locator("#partie-1")).to_contain_text("Socle technique et méthodologique du TSSR")
        expect(p.locator("#complementaires .course")).to_have_count(58)
        expect(p.locator("section.periode .course")).to_have_count(23)
        self.shot(p, "parcours")
        p.locator("#partie-3 .course").first.click()
        expect(p.locator("h1")).to_have_text("Réseau IP et adressage")
        expect(p.locator(".badge-cp").first).to_have_text("Module 3")
        expect(p.locator(".block-obj li")).to_have_count(4)
        p.locator(".chap-nav a", has_text="Suivant").click()
        expect(p.locator("h1")).to_have_text("Services réseau et Active Directory")

    def test_labo_creation_complete(self):
        p = self.page()
        p.goto(self.base + "/#/cours/m04")
        expect(p.locator("#labo")).to_contain_text("Avant le cours : crée ton labo")
        expect(p.locator("#labo .badge-tool")).to_have_text("VMware Workstation")
        expect(p.locator("#labo .machine-d")).to_have_count(3)
        expect(p.locator("#labo")).to_contain_text("Segments LAN")
        expect(p.locator(".pratique")).to_have_count(4)
        p.locator('[data-prog="m04-labo"]').check()
        p.reload()
        expect(p.locator('[data-prog="m04-labo"]')).to_be_checked()
        q = p.locator(".quiz[data-quiz]").first
        q.locator(".quiz-btn").nth(1).click()
        expect(q.locator(".quiz-fb")).to_contain_text("Bonne réponse")
        self.shot(p, "module-labo-vmware")
        p.goto(self.base + "/#/cours/m03")
        expect(p.locator("#labo .badge-tool")).to_have_text("Cisco Packet Tracer")
        expect(p.locator("#labo")).to_contain_text("Câble les appareils")
        expect(p.locator("#labo table").nth(1).locator("tbody tr")).to_have_count(7)
        self.shot(p, "module-labo-pt")

    def test_videos_youtube(self):
        p = self.page()
        p.goto(self.base + "/#/cours/m15")
        bloc = p.locator(".block-videos")
        bouton_yt = p.locator(".chapter > .row .btn-yt")
        expect(bouton_yt).to_contain_text("YouTube")
        expect(p.locator(".chapter > .row .badge-cp", has_text="Module").first).to_be_visible()
        expect(bloc).to_contain_text("Formation WSUS - Module 1")
        install = bloc.locator("details.video-install")
        expect(install).to_contain_text("Revoir comment installer les machines")
        expect(install.locator(".video-card").first).to_be_hidden()
        install.locator("summary").click()
        expect(install.locator(".video-card").first).to_be_visible()
        bouton_yt.click()
        expect(bloc).to_be_in_viewport()
        abo = bloc.locator("a", has_text="S'abonner à la chaîne").first
        expect(abo).to_have_attribute("href", re.compile(r"^https://www\.youtube\.com/@.+\?sub_confirmation=1$"))
        expect(bloc.locator("a", has_text="Site de l'auteur").first).to_have_attribute("href", "https://www.it-connect.fr")
        self.shot(p, "module-videos")
        bouton = bloc.locator('.video-play[data-video="Yhfrq41M_24"]')
        bouton.click()
        expect(bloc.locator('iframe[src*="youtube-nocookie.com/embed/Yhfrq41M_24"]')).to_have_count(1)
        p.goto(self.base + "/#/cours/res-02")
        expect(p.locator(".block-videos .video-card").first).to_be_visible()

    def test_pedagogie_module(self):
        p = self.page()
        p.goto(self.base + "/#/cours/m04")
        # Es-tu prêt ? : une erreur indique le cours à revoir
        q1 = p.locator(".pret-q").first
        q1.locator(".quiz-btn").nth(1).click()
        expect(q1.locator(".quiz-fb a")).to_have_attribute("href", re.compile(r"#/cours/"))
        for i in range(1, 5):
            q = p.locator(".pret-q").nth(i)
            q.locator(f'.quiz-btn[data-choix="{q.get_attribute("data-bonne")}"]').click()
        expect(p.locator(".pret-res")).to_contain_text("4/5")
        # schéma du labo, pourquoi, erreurs fréquentes
        expect(p.locator(".lab-schema svg")).to_contain_text("SRV-DC01")
        expect(p.locator("#labo .why").first).to_contain_text("Pourquoi")
        expect(p.locator(".block-erreurs details")).to_have_count(5)
        # schéma animé pas à pas
        an = p.locator(".anim").first
        an.locator('[data-anim-act="next"]').click()
        expect(an.locator(".anim-expl")).to_contain_text("1.")
        expect(an.locator(".anim-count")).to_have_text(re.compile(r"^1 / \d+$"))
        # exercice en 3 paliers et indices
        pal = p.locator(".block-paliers")
        pal.locator('[data-palier="2"]').click()
        expect(pal.locator('.palier[data-p="2"]')).to_be_visible()
        expect(pal.locator('.palier[data-p="1"]')).to_be_hidden()
        pal.locator(".palier[data-p='2'] [data-indice]").first.click()
        expect(pal.locator(".palier[data-p='2'] .indices li").first).to_contain_text("A = comptes")
        # repère vidéo vers une partie du cours
        expect(p.locator(".video-card .vid-partie").first).to_contain_text("Partie 1")
        # lecture « l'essentiel » : le détail disparaît
        det = p.locator("#partie-1 .det").first
        expect(det).to_be_visible()
        p.click("button[data-lecture]")
        expect(det).to_be_hidden()
        expect(p.locator(".block-jury")).to_be_hidden()
        p.click("button[data-lecture]")
        # progression qui avance quand on coche
        avant = p.locator(".chapter-prog .prog").get_attribute("aria-valuenow")
        p.locator('[data-prog="m04-savoir-0"]').check()
        expect(p.locator(".chapter-prog .prog")).not_to_have_attribute("aria-valuenow", avant)
        # téléchargement des commandes
        with p.expect_download() as dl:
            p.click("[data-download]")
        self.assertEqual(dl.value.suggested_filename, "m04-commandes.txt")
        # page des cours : barre de progression du module
        p.goto(self.base + "/#/cours")
        expect(p.locator('a.course[href="#/cours/m04"] .prog')).to_be_visible()

    def test_fiches_visuelles(self):
        p = self.page(accept_downloads=True)
        p.goto(self.base + "/#/cours/m03")
        bouton = p.locator(".chapter > .row .btn-fiches")
        expect(bouton).to_contain_text("Fiches")
        bouton.click()
        sec = p.locator("#fiches")
        expect(sec.locator(".fiche-vue svg")).to_contain_text("Module 3")
        for nom, texte in (("infra", "SRV-DNS"), ("commandes", "nslookup"), ("ports", "443/TCP"), ("cidr", "255.255.255.192")):
            sec.locator(f'[data-fiche="{nom}"]').click()
            expect(sec.locator(".fiche-vue svg")).to_contain_text(texte)
        with p.expect_download() as dl:
            sec.locator("[data-fiche-png]").click()
        self.assertEqual(dl.value.suggested_filename, "m03-cidr.png")
        p.goto(self.base + "/#/cours/cp9-04")
        expect(p.locator('#fiches [data-fiche="licences"]')).to_be_visible()

    def test_memo_cartes_et_police(self):
        p = self.page()
        p.goto(self.base + "/#/memo/m04")
        expect(p.locator(".memo h1")).to_have_text("Services réseau et Active Directory")
        expect(p.locator(".memo")).to_contain_text("Je dois savoir")
        p.goto(self.base + "/#/reviser/m04")
        carte = p.locator(".carte")
        expect(carte).to_be_visible()
        premier = carte.get_attribute("data-slug")
        p.click("[data-retourner]")
        p.click("[data-carte='1']")
        expect(p.locator(".carte")).not_to_have_attribute("data-slug", premier)
        p.goto(self.base + "/#/")
        expect(p.locator(".suivi")).to_contain_text("carte")
        p.click("#font-btn")
        expect(p.locator("html")).to_have_attribute("data-police", "dys")
        p.reload()
        expect(p.locator("html")).to_have_attribute("data-police", "dys")
        expect(p.locator("#font-btn")).to_have_attribute("aria-pressed", "true")

    def test_lien_dans_le_texte_du_chapitre(self):
        p = self.page()
        p.goto(self.base + "/#/cours/res-02")
        lien = p.locator(".chapter section a.termlink").first
        expect(lien).to_be_visible()
        lien.click()
        expect(p).to_have_url(re.compile(r"#/terme/"))

    # ------------------------------------------------------------ veille
    def test_veille_actualisation(self):
        p = self.page()
        p.goto(self.base + "/#/veille")
        expect(p.locator(".info").first).to_contain_text("démonstration")
        p.click("#refresh")
        expect(p.locator('[role="alert"]')).to_contain_text("Source en panne")
        expect(p.locator("#veille-status")).not_to_contain_text("jamais")
        expect(p.locator(".article")).to_have_count(4)
        self.shot(p, "veille")
        p.click('[data-vdom="cybersecurite"]')
        expect(p.locator(".article")).to_have_count(1)
        p.goto(self.base + "/#/veille")
        p.select_option("#order", "asc")
        expect(p).to_have_url(re.compile(r"order=asc"))

    # ------------------------------------------------------------ clavier et mobile
    def test_clavier(self):
        p = self.page()
        p.goto(self.base + "/#/")
        p.keyboard.press("Tab")
        self.assertEqual(p.evaluate("document.activeElement.className"), "skip")
        p.locator("body").click(position={"x": 5, "y": 300})
        p.keyboard.press("/")
        self.assertEqual(p.evaluate("document.activeElement.id"), "q")
        p.keyboard.type("dhcp")
        p.keyboard.press("Enter")
        expect(p.locator(".result h3").first).to_have_text("DHCP")
        self.assertEqual(p.evaluate("document.activeElement.id"), "q")  # la saisie n'est pas interrompue

    def test_mobile(self):
        p = self.page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        p.goto(self.base + "/#/terme/active-directory")
        expect(p.locator(".tabbar")).to_be_visible()
        expect(p.locator(".mainnav")).to_be_hidden()
        expect(p.locator("#q")).to_be_visible()
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 390)
        self.shot(p, "mobile-fiche")
        p.goto(self.base + "/#/dictionnaire")
        expect(p.locator(".result").first).to_be_visible()
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 390)
        self.shot(p, "mobile-dictionnaire")


@unittest.skipIf(sync_playwright is None, "Playwright non installé")
class StaticModeTests(unittest.TestCase):
    """La version autonome (dist/) fonctionne sans serveur Python."""

    def test_mode_autonome(self):
        subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "export_static.py")], check=True, capture_output=True)
        port = free_port()
        srv = ThreadingHTTPServer(("127.0.0.1", port), partial(QuietHandler, directory=os.path.join(ROOT, "dist")))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.shutdown)
        with sync_playwright() as pw:
            exe = os.environ.get("TSSR_CHROME")
            b = pw.chromium.launch(executable_path=exe) if exe else pw.chromium.launch()
            p = b.new_page()
            p.goto(f"http://127.0.0.1:{port}/#/dictionnaire?q=AD")
            expect(p.locator("#mode-banner")).to_be_hidden()
            expect(p.locator(".result h3").first).to_have_text("Active Directory")
            p.goto(f"http://127.0.0.1:{port}/#/dictionnaire?q=rancongiciel&d=cybersecurite")
            expect(p.locator(".result h3").first).to_have_text("Rançongiciel")
            p.goto(f"http://127.0.0.1:{port}/#/cours/res-02")
            expect(p.locator(".block .links a", has_text="APIPA")).to_be_visible()
            p.goto(f"http://127.0.0.1:{port}/#/veille")
            expect(p.locator(".article").first).to_be_visible()
            expect(p.locator("#refresh")).to_have_count(0)
            b.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
