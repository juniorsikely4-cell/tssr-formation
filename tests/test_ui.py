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
        cls.proc.wait(timeout=5)
        cls.feed.shutdown()
        cls.feed.server_close()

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
    def test_cyber_academy(self):
        p = self.page(color_scheme="dark", viewport={"width":390,"height":844})
        p.goto(self.base + "/")
        expect(p.locator(".cyberArt")).to_be_visible()
        expect(p.locator(".skillCards a")).to_have_count(3)
        p.click("#cyberMotion")
        p.reload()
        expect(p.locator("#cyberMotion")).to_have_attribute("aria-pressed","false")
        expect(p.locator(".cyberFloat")).to_have_css("animation-play-state","paused")
        p.click(".tiles a[href=\"#/cours/m01\"]")
        expect(p.locator("#star")).to_be_visible()
        p.click(".brand")
        expect(p.locator(".cyberCTA")).to_contain_text("Continuer")
        p.reload()
        start = p.locator(".quick .startHere")
        expect(start).to_have_text("Je pars de zéro")
        for width in [320,360,390,768,910,1366]:
            p.set_viewport_size({"width":width,"height":844})
            expect(start).to_be_in_viewport()
            self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),width)
        start.click()
        expect(p.locator(".firstLesson h2")).to_have_text("Écrire un message")

    def test_premiers_pas(self):
        p = self.page(viewport={"width":320,"height":740}, reduced_motion="reduce")
        p.goto(self.base + "/")
        expect(p.locator(".cyberCTA")).to_contain_text("Je pars de zéro")
        p.click(".cyberCTA")
        p.click('[data-advice="0"]')
        expect(p.locator(".mentor [aria-live]")).to_contain_text("machine à écrire")
        def choose(label):
            p.locator(".firstChoices").get_by_role("button", name=label, exact=True).click()
            self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),320)
        choose("Souris")
        expect(p.locator(".firstLesson [role=status]")).to_contain_text("réessayer")
        expect(p.locator("progress")).to_have_attribute("value","0")
        choose("Clavier")
        p.fill("#greeting","Bonjour")
        p.press("#greeting","Enter")
        expect(p.locator("#nextStep")).to_be_visible()
        p.reload()
        expect(p.locator(".firstLesson h2")).to_have_text("Garder ton texte")
        p.click("#backStep")
        choose("Clavier")
        p.fill("#greeting","Bonjour")
        p.press("#greeting","Enter")
        expect(p.locator("#nextStep")).to_be_visible()
        p.click("#nextStep")
        choose("Enregistrer sous Bonjour.txt")
        p.click("#nextStep")
        for label in ["Images","Documents","Cours","Bonjour.txt"]:
            choose(label)
        for label in ["Activer le Wi-Fi","Dans le navigateur","Appeler le numéro habituel de l’école"]:
            p.click("#nextStep")
            choose(label)
        expect(p.locator("progress")).to_have_attribute("value","6")
        p.click(".firstLesson a")
        expect(p.locator("#star")).to_be_visible()
        p.evaluate("location.hash='/cours'")
        expect(p.locator(".firstLink")).to_contain_text("6 sur 60")
        p.click(".firstLink")
        expect(p.locator(".firstLesson h2")).to_have_text("Identifier ton ordinateur")

    def test_simulations_systemes_reseaux(self):
        p = self.page(viewport={"width":320,"height":780})
        p.goto(self.base + "/#/campus/debut")
        p.locator(".labMap").wait_for()
        # Ancienne sauvegarde des six premiers exercices.
        p.evaluate("""() => {
          localStorage['tssr-campus']=JSON.stringify({basics:6,reports:[],errors:[],history:[],exam:null,drafts:{},network:null});
        }""")
        p.reload()
        expect(p.locator(".firstLesson h2")).to_have_text("Identifier ton ordinateur")
        p.click(".labMap > summary")
        p.locator(".labMap details summary").nth(4).click()
        p.click('[data-go="26"]')
        p.fill("#labEntry","incorrect")
        p.press("#labEntry","Enter")
        expect(p.locator("progress")).to_have_attribute("value","6")
        for value in ["ipconfig","192.168.10.24"]:
            p.fill("#labEntry",value)
            p.press("#labEntry","Enter")
        expect(p.locator("progress")).to_have_attribute("value","7")
        p.reload()
        expect(p.locator(".firstLesson h2")).to_have_text("Choisir une adresse libre")
        # Exercer chaque action, erreur et validation dans le DOM réel.
        p.evaluate("""() => {
          const check=(ok,msg)=>{if(!ok)throw Error(msg)};
          check(simulations.length===54,'volume');
          for(const [i,s] of simulations.entries()){
            const find=sel=>document.querySelector(sel);
            find('[data-go="'+(i+6)+'"]').click();
            check(find('.firstLesson h2').textContent===s.title,s.title);
            s.actions.forEach(([action],k)=>{
              if(action.startsWith('>')){
                const field=find('#labEntry');
                field.value='erreur';
                field.form.requestSubmit();
                check(find('#labEntry')===field,s.title);
                field.value=action.slice(1);
                field.form.requestSubmit();
              }else{
                find('[data-act="-1"]').click();
                check(find('.firstLesson [role=status]').textContent===s.reason,s.title);
                find('[data-act="'+k+'"]').click();
              }
              check(document.documentElement.scrollWidth<=320,s.title+' déborde');
            });
            check(find('.labTrace').textContent.includes(s.actions.at(-1)[1]),s.title);
          }
        }""")
        expect(p.locator("progress")).to_have_attribute("value","60")
        expect(p.locator(".firstLesson [role=status]")).to_contain_text("60 simulations")

    def test_ateliers_visuels(self):
        p = self.page(viewport={"width":320,"height":740})
        p.goto(self.base + "/#/campus/debut")
        p.click(".milestones summary")
        expect(p.locator(".milestones button")).to_have_count(6)
        p.locator(".milestones button").nth(2).click()
        expect(p.locator(".firstLesson h2")).to_have_text("Relier deux ordinateurs")
        for i in range(4):
            p.click(f'[data-advice="{i}"]')
            expect(p.locator(".mentor [aria-live]")).not_to_be_empty()
        expect(p.locator(".firstChoices details")).to_be_hidden()
        p.click(".visualLink")
        def click(*ids):
            for key in ids:
                p.click(f'[data-do="{key}"]')
                self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),320,key)
        def status(msg):
            expect(p.locator(".bench [role=status]")).to_contain_text(msg)
        def enter(name,value):
            p.fill(f'[name="{name}"]',value)
            p.press(f'[name="{name}"]',"Enter")
        click("part2","plug","power")
        status("Mémoire absente")
        click("power","plug","part1","part3","part0","part0","part1","part2","part3","plug","power")
        status("Objectif atteint")
        p.click(".connect summary")
        click("cable0","socket1")
        status("Ne force jamais")
        click("socket0","cable1","socket1","cable2","socket2")
        status("trois périphériques")
        click("tab1")
        p.drag_and_drop('[data-do="A"]','[data-do="box"]')
        click("B","box","fiber","local")
        status("Message reçu")
        click("web")
        status("indisponible")
        click("fiber","web")
        status("Objectif atteint")
        click("A","box","local")
        status("débranché")
        click("tab2","install","users")
        enter("user","lea")
        click("ip")
        p.fill('[name="gw"]',"192.168.1.1")
        enter("ip","192.168.1.20")
        status("Conflit")
        enter("ip","192.168.1.12")
        status("Objectif atteint")
        click("tab3")
        for line in ["mkdir Stage","ls","cd Stage","pwd"]:
            enter("line",line)
        status("Objectif atteint")
        expect(p.locator(".tinyShell pre")).to_contain_text("/home/lea/Stage")
        click("tab4","confirm","fixdns")
        status("attend")
        for case,test in [("cable","test0"),("gateway","test2"),("dns","test3")]:
            click("case"+case,test,"fix"+case,"confirm")
            status("Objectif atteint")
        p.reload()
        click("tab4")
        expect(p.locator(".benchPanel > small")).to_contain_text("3/3")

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
        expect(p.locator("#complementaires .course")).to_have_count(59)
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
        q.locator('.quiz-btn[data-choix="1"]').click()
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

    def test_pratique(self):
        p = self.page(viewport={"width": 390, "height": 844})
        p.goto(self.base + "/#/pratique")
        expect(p.locator(".prat .course")).to_have_count(6)
        # atelier infrastructure
        p.goto(self.base + "/#/infra")
        expect(p.locator(".etapes li")).to_have_count(15)
        p.goto(self.base + "/#/infra/1")
        p.locator("article input[type=checkbox]").last.check()
        p.goto(self.base + "/#/infra")
        expect(p.locator(".prat .card b").first).to_contain_text("1 étape sur 15")
        # appel d'utilisateur : on trouve la cause
        p.goto(self.base + "/#/pannes")
        p.locator(".prat .course").first.click()
        p.locator("[data-test]").nth(0).click()
        p.locator("[data-test]").nth(1).click()
        while p.locator("[data-cause]:not([disabled])").count():
            p.locator("[data-cause]:not([disabled])").first.click()
        expect(p.locator("#fin")).to_contain_text("La réparation")
        # oral : simulation de l'entretien final jusqu'au bilan
        p.goto(self.base + "/#/oral")
        p.click('[data-simu="final"]')
        for _ in range(5):
            p.click("#or-voir")
            p.locator("[data-pt]").first.check()
            p.click("#or-next")
        expect(p.locator("h1")).to_contain_text("Bilan")
        # anglais : un texte puis une séance de vocabulaire
        p.goto(self.base + "/#/anglais")
        p.locator(".prat .course").first.click()
        p.locator(".mot").first.click()
        expect(p.locator(".trad").first).to_be_visible()
        p.goto(self.base + "/#/anglais/mots")
        for _ in range(10):
            p.locator("[data-voc]").first.click()
            p.click("#vo-next")
        expect(p.locator("#vo-re")).to_be_visible()
        # les résultats sont dans la clé acceptée par la sauvegarde
        self.assertEqual(p.evaluate("Object.keys(JSON.parse(localStorage['tssr-pratique'])).sort()"), ["oral", "pannes", "voc"])
        p.evaluate("Pratique.validate(JSON.parse(localStorage['tssr-pratique']))")
        # cours sur l'IA et nouveau titre
        p.goto(self.base + "/#/cours/ia-01")
        expect(p.locator(".quiz[data-bonne]").first).to_be_visible()
        p.goto(self.base + "/#/cours")
        p.locator(".titre26 summary").click()
        expect(p.locator(".titre26")).to_contain_text("RNCP 42463")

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
        self.addCleanup(srv.server_close)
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
            p.set_viewport_size({"width":390,"height":844})
            p.set_default_timeout(4000)
            p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
            errors=p.evaluate("""async () => {
                const errors=[];
                const check=(html,expected,id)=>{
                    const dom=document.createElement('template');
                    dom.innerHTML=html;
                    if(dom.content.querySelector('h1')?.textContent!==expected) errors.push(id);
                    for(const a of dom.content.querySelectorAll('a[href^="#/terme/"]'))
                        if(!Local.bySlug.has(decodeURIComponent(a.getAttribute('href').split('/')[2]))) errors.push(a.href);
                };
                for(const t of Local.d.terms) check(await viewTerm(t.slug),t.name,t.slug);
                for(const c of Local.d.chapters) {
                    const html=await viewChapter(c.id);
                    check(html,c.title,c.id);
                    if(!html.includes("data-quiz=")) errors.push(c.id);
                }
                return errors;
            }""")
            self.assertEqual(errors,[])
            p.evaluate("location.hash='/'")
            p.locator("#track").wait_for(state="attached")
            p.locator(".hero > details").first.locator("summary").click()
            p.select_option("#track","5")
            expect(p.locator("#track")).to_have_value("5")
            p.evaluate("location.hash='/cours/sec-01'")
            p.click(".levels summary")
            p.select_option("#depth",label="Avancé")
            expect(p.locator("#reading p")).to_be_visible()
            p.locator(".quiz[data-quiz] .quiz-btn").first.click()
            expect(p.locator(".quiz-fb").first).to_be_visible()
            p.evaluate("location.hash='/veille'")
            expect(p.locator(".article").first).to_be_visible()
            p.context.set_offline(True)
            p.reload()
            expect(p.locator(".article").first).to_be_visible()
            p.click(".startHere")
            expect(p.locator(".firstLesson")).to_be_visible()
            p.click(".visualLink")
            expect(p.locator(".benchBody svg").first).to_be_visible()
            def campus(route, selector):
                p.evaluate("(r)=>location.hash='/campus/'+r", route)
                p.locator(selector).first.wait_for()
                self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),390,route)
            campus("missions","#tickets")
            expect(p.locator("[data-case]")).to_have_count(12)
            p.click('[data-case="0"]')
            for answer in ["Get-Service","Relancer le spouleur","Page de test"]:
                p.locator("#steps button",has_text=answer).click()
            p.check("#approval")
            p.fill("#ticketNote","Spouleur arrêté, service relancé et test imprimé.")
            p.click("#documentCase button")
            expect(p.locator(".correction")).to_contain_text("5/5")
            campus("portfolio","#reportExport")
            expect(p.locator(".note")).to_contain_text("Spouleur")
            campus("reseau","#networkForm")
            p.click("#networkForm button")
            expect(p.locator("#packet")).to_contain_text("réussi")
            p.select_option("[name=gateway1]","0")
            p.click("#networkForm button")
            expect(p.locator("#packet")).to_contain_text("retour")
            p.click("#newPC")
            expect(p.locator("#networkForm fieldset")).to_have_count(3)
            campus("parcours","#pathPick")
            expect(p.locator("#pathPick option")).to_have_count(18)
            for i in range(18):
                p.select_option("#pathPick",str(i))
                expect(p.locator("#lesson h2")).to_be_visible()
                self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),390)
            p.fill("#solve input","RPO")
            p.click("#solve button")
            expect(p.locator("#feedback")).to_contain_text("Exact")
            campus("entretien","#speech")
            p.fill("#speech","Vérifier le périmètre")
            campus("examen","#begin")
            p.click("#begin")
            p.locator("[name=q0]").first.check()
            p.reload()
            expect(p.locator("[name=q0]").first).to_be_checked()
            p.once("dialog",lambda d:d.accept())
            p.click("#finish")
            expect(p.locator(".correction")).to_have_count(20)
            p.click("#again")
            p.click("#retry")
            expect(p.locator("#remain")).to_be_visible()
            p.evaluate("""() => {
                const s=JSON.parse(localStorage['tssr-campus']);
                s.exam.until=1;
                localStorage['tssr-campus']=JSON.stringify(s);
            }""")
            p.reload()
            expect(p.locator(".correction").first).to_be_visible()
            p.evaluate("location.hash='/labs'")
            p.locator("#log").wait_for()
            self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),390)
            def command(shell, cmd):
                p.select_option("#shell", shell)
                p.fill("#console input", cmd)
                p.press("#console input","Enter")
            command("CMD","ipconfig /all")
            command("CMD","nslookup paie.lab")
            expect(p.locator("#log")).to_contain_text("délai dépassé")
            command("PowerShell","Set-DnsClientServerAddress -InterfaceIndex 4 -ServerAddresses 192.168.10.10")
            command("CMD","nslookup paie.lab")
            p.fill("#report","DNS corrigé 192.168.10.10, paie.lab donne 192.168.10.40")
            p.click("#closeTicket")
            expect(p.locator("#grade")).to_contain_text("5/5")
            command("Linux","systemctl is-active bind9")
            expect(p.locator("#log")).to_contain_text("active")
            for cmd in ("enable","configure terminal","interface fa0/1","switchport access vlan 20","end","show vlan brief"):
                command("Cisco IOS",cmd)
            expect(p.locator("#log")).to_contain_text("20 TEST active Fa0/1")
            p.click('[data-tab="1"]')
            expect(p.locator("#result")).to_contain_text("192.168.10.127")
            p.click("#random")
            p.fill("#exercise input","0")
            p.press("#exercise input","Enter")
            expect(p.locator("#exercise")).to_contain_text("multiple")
            for tab, selector in [(2,"#training"),(3,"#ports")]:
                p.click(f'[data-tab="{tab}"]')
                p.fill(selector+" input","test")
                p.press(selector+" input","Enter")
                expect(p.locator(selector)).to_contain_text("Réponse attendue")
            p.click('[data-tab="2"]')
            expect(p.locator("#foundCmd")).to_have_text("32 fiches")
            p.fill("#commandFilter","show interfaces trunk")
            expect(p.locator("#foundCmd")).to_have_text("1 fiche")
            p.click('[data-tab="4"]')
            p.click("#infra button")
            expect(p.locator("#trace")).to_contain_text("APIPA")
            for name,value in dict(port="10",router="192.168.10.1",ou="RH",group="RH-Lecture",acl="TCP 443").items():
                p.select_option(f"#infra [name={name}]",label=value)
            p.check("[name=gpo]")
            p.check("[name=dhcp]")
            p.fill("[name=address]","192.168.20.40")
            p.click("#infra button")
            expect(p.locator("#trace")).to_contain_text("Résolu")
            p.locator("#osi").press("Home")
            expect(p.locator("#layers")).to_contain_text("Bits")
            p.click('[data-tab="5"]')
            with p.expect_download() as pdf:
                p.click("a[download]")
            self.assertTrue(pdf.value.path().read_bytes().startswith(b"%PDF-"))
            p.click("#startOral")
            expect(p.locator("#startOral")).to_be_disabled()
            with p.expect_download() as tp:
                p.click('[data-file="cahier-vlan.md"]')
            self.assertIn("dot1Q",tp.value.path().read_text())
            p.evaluate("location.hash='/cours/m01'")
            p.click("#star")
            p.locator(".study details summary").first.click()
            p.fill("#notes","Mon test")
            p.locator(".quiz[data-quiz] .quiz-btn").first.click()
            p.evaluate("location.hash='/'")
            p.locator(".hero > details").last.locator("summary").click()
            with p.expect_download() as downloaded:
                p.click("#backup")
            p.evaluate("localStorage.clear()")
            p.once("dialog",lambda dialog:dialog.accept())
            with p.expect_navigation():
                p.set_input_files("#importData",downloaded.value.path())
            p.locator(".hero").wait_for()
            expect(p.locator(".note")).to_have_text("Mon test")
            self.assertTrue(p.evaluate("JSON.parse(localStorage['tssr-academy']).scores.m01"))
            self.assertEqual(p.evaluate("JSON.parse(localStorage['tssr-campus']).reports[0].score"),5)
            b.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
