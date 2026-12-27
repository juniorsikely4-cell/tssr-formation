"use strict";
/* Rubrique Pratique : atelier infrastructure, appels d'utilisateurs, oral du jury, anglais technique.
 * Les contenus sont dans pratique.json. Chargé avant campus.js, academy.js et app.js, dont il
 * réutilise les fonctions (esc, table, codeBox, check, Prog…) au moment de l'affichage. */
const Pratique = (() => {
const names = ["pratique", "infra", "pannes", "oral", "anglais"];
let contenu = null;
async function load(k) {
  if (!contenu) { const r = await fetch("pratique.json"); if (!r.ok) throw new Error("Contenu indisponible. Vérifie ta connexion puis réessaie."); contenu = await r.json(); }
  return contenu[k];
}
/* Résultats gardés dans ce navigateur, dans une seule clé (incluse dans la sauvegarde de l'accueil). */
const KEY = "tssr-pratique";
const store = {
  all() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } },
  get(k, d) { return this.all()[k] ?? d; },
  set(k, v) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(this.all(), { [k]: v }))); } catch (e) {} },
};
function validate(p) {
  const rec = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!rec(p) || !Object.entries(p).every(([k, v]) => ["oral", "voc", "pannes"].includes(k) && rec(v) &&
    Object.values(v).every((n) => Number.isFinite(n) && n >= 0))) throw Error();
}
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const crumb = (h, t) => `<nav class="crumbs" aria-label="Fil d'Ariane"><a href="${h}">← ${t}</a></nav>`;
const bar = (n, t) => `<div class="row">${progBar(t ? Math.round(100 * n / t) : 0)}</div>`;
const TOOLS = [
  ["#/infra", "Infrastructure d'entreprise", "10 machines et tous les logiciels d'une entreprise, sur VMware Workstation.", "Atelier"],
  ["#/pannes", "Appels d'utilisateurs", "Un salarié t'appelle. Choisis tes tests et trouve la cause.", "Jeu"],
  ["#/oral", "Oral du jury", "Des questions, les points attendus et une simulation avec chrono.", "Examen"],
  ["#/anglais", "Anglais technique", "Lire une documentation, apprendre le vocabulaire, répondre en anglais.", "Langue"],
  ["#/cours/ia-01", "L'IA au service du technicien", "Installer sa propre IA, l'interroger et vérifier ses réponses.", "Cours"],
  ["#/cours/sec-03", "Piratage : comprendre pour arrêter", "Comment un pirate s'y prend, les traces qu'il laisse et comment le bloquer.", "Cours"],
  ["https://claude.ai/artifact/EChbuMZWXAmHkNMizj6Mri", "Solitaire TSSR", "Réviser le vocabulaire en jouant aux cartes. S'ouvre dans un nouvel onglet.", "Jeu"],
];
const cards = (l) => `<div class="course-list">${l.map(([h, t, d, b]) => `<a class="course" href="${h}"${h[0] === "#" ? "" : ' target="_blank" rel="noopener"'}><div class="row"><span class="badge badge-tool">${b}</span></div><h4>${esc(t)}</h4><p class="muted small">${esc(d)}</p></a>`).join("")}</div>`;
const menu = () => `<div class="section-title"><h2>Passe à la pratique</h2><a href="#/pratique">Tout voir</a></div>${cards(TOOLS.slice(0, 5))}`;
const vHub = () => `<h1>Pratique</h1><p class="lead">On apprend un métier en le faisant. Choisis une activité.</p>${cards(TOOLS)}`;
const TITRE = [
  ["1. Assurer le support aux utilisateurs", "Encadrer l'usage de l'IA ; déployer les équipements et accompagner aux outils collaboratifs ; dépanner", "ia-01 m01 m02 cp1-02 cp1-03 cld-01"],
  ["2. Exploiter les éléments de l'infrastructure", "Réseau IP ; serveurs Windows et Linux ; virtualisation ; accès et sécurité en environnement hybride", "m03 m04 m05 cp5-01 cp7-01"],
  ["3. Maintenir l'infrastructure en conditions opérationnelles", "Améliorer des scripts avec l'IA ; continuité et reprise ; mises à jour et supervision", "ia-01 cp6-02 m07 m12 m17 m18"],
];
function titre2026(items) {
  const nom = (id) => (items.find((c) => c.id === id) || { title: id }).title;
  return `<details class="block titre26"><summary>Le titre professionnel a changé en septembre 2026</summary>
    <p>Le titre TSSR (RNCP 42463) remplace celui de 2023 (RNCP 37682). Il compte 3 blocs au lieu de 2 et ajoute l'usage de l'intelligence artificielle. Demande à ton centre de formation quelle version tu passes.</p>
    ${TITRE.map(([b, c, l]) => `<h3>${esc(b)}</h3><p class="small">${esc(c)}.</p><p class="links">${l.split(" ").map((id) => `<a href="#/cours/${id}">${esc(nom(id))}</a>`).join("")}</p>`).join("")}
    <p class="small"><a href="https://www.francecompetences.fr/recherche/rncp/42463" target="_blank" rel="noopener noreferrer">Fiche officielle sur France compétences</a></p></details>`;
}
async function view(r) {
  if (r.name === "anglais" ? r.arg !== "mots" : true) Vo = null;
  const f = { pratique: vHub, infra: r.arg ? vInfraStep : vInfra, pannes: r.arg ? vPanne : vPannes, oral: vOral, anglais: vAnglais }[r.name];
  return `<div class="prat">${await f(r)}</div>`;
}
async function bind(r) {
  stopOral(r.name);
  const f = { pannes: r.arg && bPanne, oral: bOral, anglais: bAnglais }[r.name];
  if (f) f(r);
}

/* ---------------------------------------------------------------- atelier infrastructure */
const infraDone = (I) => I.etapes.filter((_, i) => Prog.get("infra-" + (i + 1))).length;
function infraSchema() {
  const box = (x, y, w, t, s, c = "") => `<g class="${c}"><rect x="${x}" y="${y}" width="${w}" height="36" rx="7"/><text x="${x + w / 2}" y="${y + 15}" class="n">${t}</text><text x="${x + w / 2}" y="${y + 28}" class="s">${s}</text></g>`;
  const zone = (x, y, w, h, t, ip) => `<rect class="z" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/><text class="zt" x="${x + 10}" y="${y + 17}">${t}</text><text class="zi" x="${x + w - 10}" y="${y + 17}">${ip}</text>`;
  return `<figure class="schema"><svg viewBox="0 0 360 456" role="img" aria-label="Schéma : Internet arrive sur le pare-feu FW-01, qui relie trois réseaux séparés : les serveurs, les postes et la DMZ.">
    <path class="l" d="M180 40V60M180 96V122M100 109V318M260 109V318M100 109H260"/>
    ${box(110, 4, 140, "Internet", "réseau NAT de VMware", "net")}${box(110, 60, 140, "FW-01", "pare-feu pfSense", "fw")}
    ${zone(6, 122, 348, 184, "Serveurs (LAB-LAN)", "192.168.10.0/24")}
    ${box(16, 148, 160, "SRV-DC01", ".10 · annuaire, DNS, DHCP")}${box(184, 148, 160, "SRV-DC02", ".11 · secours")}
    ${box(16, 188, 160, "SRV-FIC01", ".12 · fichiers, WSUS")}${box(184, 188, 160, "SRV-GLPI01", ".30 · tickets")}
    ${box(16, 228, 160, "SRV-MSG01", ".35 · messagerie")}${box(184, 228, 160, "SRV-SUP01", ".40 · supervision")}
    ${box(100, 264, 160, "SRV-SAV01", ".45 · sauvegardes")}
    ${zone(6, 318, 170, 76, "Postes", "192.168.20.0/24")}${box(16, 348, 150, "CLI-W11-01", "adresse automatique")}
    ${zone(184, 318, 170, 76, "DMZ", "192.168.50.0/24")}${box(194, 348, 150, "SRV-WEB01", ".30 · cloud")}
    <text class="cap" x="180" y="420">Tout échange entre deux réseaux passe par FW-01.</text>
    <text class="cap" x="180" y="438">La DMZ n'a pas le droit d'entrer chez les serveurs.</text>
  </svg></figure>`;
}
async function vInfra() {
  const I = await load("infra"), n = infraDone(I), next = I.etapes.findIndex((_, i) => !Prog.get("infra-" + (i + 1)));
  return `${crumb("#/pratique", "Pratique")}<h1>${esc(I.titre)}</h1><p class="lead">${esc(I.intro)}</p>
  <div class="card"><b>${n} étape${n > 1 ? "s" : ""} sur ${I.etapes.length}</b>${bar(n, I.etapes.length)}
    ${next >= 0 ? `<a class="btn btn-primary" href="#/infra/${next + 1}">${n ? "Continuer" : "Commencer"} : étape ${next + 1}</a>` : "<p><b>Bravo, ton infrastructure est complète.</b></p>"}</div>
  <h2 class="big-h">Ce que tu vas construire</h2>${infraSchema()}
  <h2 class="big-h">Les 15 étapes</h2>
  <ol class="etapes">${I.etapes.map((e, i) => `<li><a class="course" href="#/infra/${i + 1}"><span class="step ${Prog.get("infra-" + (i + 1)) ? "" : "step-off"}">${Prog.get("infra-" + (i + 1)) ? "✓" : i + 1}</span>
    <span><b>${esc(e.titre)}</b><span class="muted small">${esc(e.duree)}${e.logiciels ? " · " + esc(e.logiciels) : ""}</span></span></a></li>`).join("")}</ol>
  <h2 class="big-h">Les machines</h2>${table(["Nom", "Adresse", "Rôle", "Logiciels"], I.machines)}
  <h2 class="big-h">Les logiciels, dans le labo et en entreprise</h2>
  <p>Les idées sont les mêmes d'un produit à l'autre. Si tu sais faire avec le premier, tu apprendras vite le second.</p>
  ${table(["Besoin", "Dans ce labo", "Aussi rencontrés en entreprise"], I.catalogue)}
  <h2 class="big-h">Documentation officielle</h2><ul>${I.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a></li>`).join("")}</ul>`;
}
function machineHtml(m, key) {
  return `<details class="machine-d"><summary><b>${esc(m.nom)}</b> · ${esc(m.titre)}</summary>${m.notes ? `<p class="info small">${esc(m.notes)}</p>` : ""}
    ${table(["Réglage", "Valeur"], m.reglages)}<h4>Créer la VM</h4>${olist(m.creation)}<h4>Installer le système</h4>${olist(m.installation)}
    ${m.configuration && m.configuration.length ? `<h4>Configurer</h4>${olist(m.configuration)}` : ""}${codeBox(m.verification, "Vérifier " + m.nom)}${check(key, m.nom + " est prête")}</details>`;
}
async function vInfraStep(r) {
  const I = await load("infra"), n = +r.arg, e = I.etapes[n - 1];
  if (!e) throw Object.assign(new Error("Étape introuvable"), { status: 404 });
  let k = 0; const H = (t) => `<h2><span class="step">${++k}</span>${t}</h2>`;
  const nav = (i, l) => I.etapes[i - 1] ? `<a class="btn" href="#/infra/${i}">${l}<span class="small muted">${esc(I.etapes[i - 1].titre)}</span></a>` : "<span></span>";
  return `<article class="chapter">${crumb("#/infra", "Toutes les étapes")}
    <div class="row"><span class="badge badge-cp">Étape ${n} sur ${I.etapes.length}</span><span class="badge">Durée : ${esc(e.duree)}</span></div>
    <h1>${esc(e.titre)}</h1><p class="lead"><b>Résultat :</b> ${esc(e.but)}</p>
    <section class="block block-simple"><h2>Pourquoi cette étape</h2><p>${esc(e.pourquoi)}</p></section>
    ${e.allumer.length ? `<section class="block"><h2>Machines à allumer</h2><div class="links">${e.allumer.map((v) => `<span>${esc(v)} · ${I.ram[v]} Go</span>`).join("")}</div>
      <p class="small">Mémoire utilisée par les VM : <b>${e.ram} Go</b>.${e.ram > 10 ? " Si ton ordinateur a 16 Go, règle SRV-DC01 et SRV-FIC01 sur 2 ou 3 Go pendant cette étape et ferme tes autres logiciels." : ""}</p></section>` : ""}
    ${e.schema ? infraSchema() : ""}${e.plan ? table(["Nom", "Adresse", "Rôle", "Logiciels"], I.machines) : ""}
    ${e.segments ? `<section>${H("Crée les trois réseaux virtuels")}<p>Dans les paramètres d'une VM, carte réseau > « Segment LAN » > « Segments LAN… » > « Ajouter ». Crée ces trois segments :</p>
      ${table(["Segment", "Réseau", "Pour qui"], I.segments)}<p class="pq"><b>Pourquoi :</b> un segment LAN est un switch virtuel isolé. Les machines de deux segments ne se voient pas, sauf si le pare-feu les relie.</p><p class="small muted">${esc(I.nat)}</p></section>` : ""}
    ${e.machines ? `<section>${H(e.machines.length > 1 ? "Crée les machines" : "Crée la machine")}${e.machines.map((m) => machineHtml(m, "infra-vm-" + m.nom)).join("")}</section>` : ""}
    <section>${H("Fais les manipulations")}<ol class="manip">${e.etapes.map((x) => `<li><p>${esc(x.t)}</p>${codeBox(x.c)}<p class="pq"><b>Pourquoi :</b> ${esc(x.p)}</p></li>`).join("")}</ol>
      ${(e.tables || []).map((t) => `<h3>${esc(t.titre)}</h3>${table(t.tete, t.lignes)}`).join("")}</section>
    <section class="pratique"><h2>Vérifie</h2><p>${esc(e.verif.t)}</p>${codeBox(e.verif.c, "Vérification")}
      ${(e.recette || []).map((x, i) => check("infra-rec-" + i, x)).join("")}</section>
    ${e.pannes.length ? `<section>${H("Si ça ne marche pas")}${e.pannes.map(([s, c, a]) => `<details class="machine-d"><summary>${esc(s)}</summary><p><b>Cause probable :</b> ${esc(c)}.</p><p><b>Solution :</b> ${esc(a)}.</p></details>`).join("")}</section>` : ""}
    <section class="block"><p>Prends un snapshot de chaque VM modifiée, nommé <b>etape-${String(n).padStart(2, "0")}-ok</b>, et note tes changements dans ton cahier de labo.</p>${check("infra-" + n, "Étape terminée et vérifiée")}</section>
    <nav class="chap-nav" aria-label="Étapes">${nav(n - 1, "← Précédente")}${nav(n + 1, "Suivante →")}</nav></article>`;
}

/* ---------------------------------------------------------------- répare la panne */
let Pn = null;
async function vPannes() {
  const pannes = await load("pannes"), best = store.get("pannes", {});
  return `${crumb("#/pratique", "Pratique")}<h1>Répare la panne</h1><p class="lead">Lis l'appel, choisis tes tests, puis donne la cause. Moins tu fais de gestes inutiles, plus tu gagnes d'étoiles.</p>
  <div class="course-list">${pannes.map((p) => `<a class="course" href="#/pannes/${p.id}"><div class="row"><span class="badge">${esc(p.niveau)}</span>${best[p.id] ? `<span class="stars" aria-label="${best[p.id]} étoiles sur 3">${"★".repeat(best[p.id])}${"☆".repeat(3 - best[p.id])}</span>` : ""}</div><h4>${esc(p.titre)}</h4></a>`).join("")}</div>`;
}
async function vPanne(r) {
  const pannes = await load("pannes"), p = pannes.find((x) => x.id === r.arg);
  if (!p) throw Object.assign(new Error("Panne introuvable"), { status: 404 });
  Pn = { p, all: pannes, bad: 0, done: 0, end: false };
  return `<article class="chapter">${crumb("#/pannes", "Toutes les pannes")}<span class="badge">${esc(p.niveau)}</span><h1>${esc(p.titre)}</h1>
    <section class="block block-simple"><h2>L'appel</h2><p>${esc(p.appel)}</p></section>
    <section><h2>1. Fais tes tests</h2><div class="quiz-choix">${shuffle(p.tests.map((_, i) => i)).map((i) => `<div><button type="button" class="btn quiz-btn" data-test="${i}">${esc(p.tests[i][0])}</button><p class="res small" hidden></p></div>`).join("")}</div></section>
    <section><h2>2. Donne la cause</h2><p class="small muted" id="hint">Fais au moins deux tests avant de répondre.</p><div class="quiz-choix">${shuffle(p.causes.map((_, i) => i)).map((i) => `<button type="button" class="btn quiz-btn" data-cause="${i}" disabled>${esc(p.causes[i])}</button>`).join("")}</div></section>
    <div id="fin" role="status"></div></article>`;
}
function bPanne() {
  const m = $("#main"), { p } = Pn;
  m.querySelectorAll("[data-test]").forEach((b) => b.addEventListener("click", () => {
    const t = p.tests[+b.dataset.test], o = b.nextElementSibling; b.disabled = true; o.hidden = false;
    o.innerHTML = `${t[2] ? "" : '<b class="ko">Geste inutile.</b> '}${esc(t[1])}`;
    if (!Pn.end) { Pn.done++; if (!t[2]) Pn.bad++; }
    if (Pn.done >= 2 && !Pn.end) { $("#hint").textContent = "Tu peux répondre, ou continuer tes tests."; m.querySelectorAll("[data-cause]").forEach((c) => { if (!c.classList.contains("is-ko")) c.disabled = false; }); }
  }));
  m.querySelectorAll("[data-cause]").forEach((b) => b.addEventListener("click", () => {
    b.disabled = true;
    if (+b.dataset.cause !== p.bonne) { b.classList.add("is-ko"); Pn.bad++; $("#hint").textContent = "Ce n'est pas ça. Relis les résultats de tes tests."; return; }
    Pn.end = true; b.classList.add("is-ok"); m.querySelectorAll("[data-cause]").forEach((c) => (c.disabled = true));
    const s = Math.max(1, 3 - Pn.bad), best = store.get("pannes", {}); best[p.id] = Math.max(best[p.id] || 0, s); store.set("pannes", best);
    const nx = Pn.all[(Pn.all.indexOf(p) + 1) % Pn.all.length];
    $("#fin").innerHTML = `<section class="pratique"><h2>Trouvé ! <span class="stars">${"★".repeat(s)}${"☆".repeat(3 - s)}</span></h2><p><b>La réparation :</b> ${esc(p.solution)}</p><p><b>À retenir :</b> ${esc(p.lecon)}</p>
      <div class="row"><a class="btn btn-primary" href="#/pannes/${nx.id}">Panne suivante</a><a class="btn" href="#/cours/${p.chap}">Revoir le cours</a></div></section>`;
    $("#fin").scrollIntoView({ block: "nearest" });
  }));
}

/* ---------------------------------------------------------------- entraînement à l'oral */
let Or = null; // { mode: "libre" | "technique" | "final", qs, i, vu, coches: {id:[bool]}, fin, timer, t0, bloc, bilan }
const ORAL = { technique: { n: 8, min: 30, nom: "Entretien technique" }, final: { n: 5, min: 15, nom: "Entretien final" } };
const parle = (t, lang = "fr-FR") => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = lang; const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith(lang.slice(0, 2))); if (v) u.voice = v; speechSynthesis.speak(u); } catch (e) {} };
function stopOral(name) { if (Or && name !== "oral") { clearInterval(Or.timer); try { speechSynthesis.cancel(); } catch (e) {} Or = null; } }
const oScore = (q) => { const c = Or.coches[q.id] || []; return c.filter(Boolean).length / q.points.length; };
const oNiv = (s) => s >= 0.8 ? "Solide" : s >= 0.5 ? "À compléter" : "À revoir";
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
async function vOral() {
  const O = await load("oral"), sc = store.get("oral", {});
  if (!Or) {
    const vues = O.questions.filter((q) => sc[q.id] != null), ok = vues.filter((q) => sc[q.id] >= 0.8).length;
    return `${crumb("#/pratique", "Pratique")}<h1>Entraînement à l'oral</h1><p class="lead">Réponds à voix haute, comme devant le jury. Ensuite, compare avec les points attendus.</p>
      <p class="small muted">${ok} question${ok > 1 ? "s" : ""} solide${ok > 1 ? "s" : ""} sur ${O.questions.length}</p>${bar(ok, O.questions.length)}
      <section class="card"><h2>S'entraîner question par question</h2><p>Sans chrono imposé. Les questions les moins sûres reviennent en premier.</p><div class="quiz-choix">${Object.entries(O.blocs).map(([k, v]) => `<button type="button" class="btn quiz-btn" data-oral="${k}">${k === "F" ? "Entretien final" : "Bloc " + k} : ${esc(v)}</button>`).join("")}</div></section>
      <section class="card"><h2>Simuler l'entretien</h2><p>Les questions s'enchaînent, avec le temps réel de l'examen. Le bilan arrive à la fin.</p>
        <div class="quiz-choix">${Object.entries(ORAL).map(([k, v]) => `<button type="button" class="btn btn-primary" data-simu="${k}">${v.nom} : ${v.min} minutes, ${v.n} questions</button>`).join("")}</div></section>
      <section class="block"><h2>À quoi ressemble l'oral</h2><ul>
        <li><b>Entretien technique, 30 minutes.</b> Le jury t'interroge sur tes compétences, à partir de ton questionnaire écrit. Après l'écrit, note les questions où tu as hésité.</li>
        <li><b>Entretien final, 15 minutes</b>, pour le titre complet. Il porte sur ton dossier professionnel et ta vision du métier.</li>
        <li><b>Il y a aussi</b> une présentation orale de 30 minutes sur tes manipulations et, selon les blocs, un incident à traiter devant le jury.</li></ul>
        <p class="small muted">Durées du titre RNCP 42463. Les questions de cette page sont des entraînements écrits pour ce site, pas des sujets officiels.</p></section>
      <section class="block"><h2>Six réflexes qui rassurent un jury</h2><ul>
        <li><b>Réponds dans l'ordre :</b> ce que c'est, à quoi ça sert, un exemple vécu.</li><li><b>Dis « je » :</b> le jury évalue ton travail, pas celui du groupe.</li>
        <li><b>Prends trois secondes</b> avant de parler. Le silence montre que tu réfléchis.</li><li><b>Vise une à deux minutes</b> par réponse, puis laisse le jury relancer.</li>
        <li><b>Tu ne sais pas ?</b> Dis-le, puis explique comment tu chercherais : « Je ne connais pas cette option. Je regarderais la documentation, puis je testerais dans une VM. »</li><li><b>N'invente jamais.</b> Une réponse fausse coûte plus cher qu'un « je ne sais pas » suivi d'une méthode.</li></ul></section>`;
  }
  const simu = ORAL[Or.mode];
  if (Or.bilan) {
    const moy = Or.qs.reduce((a, q) => a + oScore(q), 0) / Or.qs.length, tri = Or.qs.slice().sort((a, b) => oScore(a) - oScore(b));
    return `${crumb("#/pratique", "Pratique")}<h1>Bilan : ${Math.round(moy * 100)} % des points</h1>${bar(Math.round(moy * 100), 100)}<p class="lead">${moy >= 0.8 ? "Très convaincant. Travaille maintenant les relances." : moy >= 0.5 ? "Bonne base. Reprends les réponses incomplètes à voix haute." : "Tu sais maintenant quoi préparer. Relis les cours ci-dessous, puis recommence."}</p>
      ${tri.map((q) => { const c = Or.coches[q.id] || [], m = q.points.filter((_, i) => !c[i]); return `<div class="block"><p><b>${esc(q.q)}</b></p><p><span class="badge">${oNiv(oScore(q))}</span></p>${m.length ? `<p class="small">Il manquait :</p><ul class="small">${m.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}<p class="small"><a href="#/cours/${q.chap}">Revoir le cours</a></p></div>`; }).join("")}
      <div class="row"><button type="button" class="btn btn-primary" id="or-re">Recommencer</button><button type="button" class="btn" id="or-quit">Choisir un autre entraînement</button></div>`;
  }
  const q = Or.qs[Or.i], last = Or.i === Or.qs.length - 1;
  return `<h1 class="sr-only">Entraînement à l'oral</h1><div class="exam-top"><b>Question ${Or.i + 1} / ${Or.qs.length}</b><span class="badge" id="or-chrono">${simu ? "--:--" : "0:00"}</span></div>${bar(Or.i, Or.qs.length)}
    <section class="block block-simple"><p class="small muted">${q.bloc === "F" ? "" : "Bloc " + q.bloc + " · "}${esc(O.blocs[q.bloc])}</p><p class="oral-q">${esc(q.q)}</p>${"speechSynthesis" in window ? '<button type="button" class="btn" id="or-parle">Écouter la question</button>' : ""}</section>
    ${Or.vu ? `<section class="block"><h2>Coche ce que tu as dit</h2><p class="small muted">Sois honnête : c'est pour toi.</p>${q.points.map((p, i) => `<div class="lu"><input type="checkbox" id="or-p${i}" data-pt="${i}" ${(Or.coches[q.id] || [])[i] ? "checked" : ""}><label for="or-p${i}">${esc(p)}</label></div>`).join("")}</section>
      <details class="machine-d"><summary>Exemple de réponse</summary><p>${esc(q.rep)}</p><p class="small muted">Ne l'apprends pas par cœur : garde les idées et dis-les avec tes mots.</p></details>
      <section class="pratique"><h2>Le jury te relance</h2><p>${esc(q.relance)}</p><p class="small">Réponds aussi à voix haute. <a href="#/cours/${q.chap}" ${simu ? 'target="_blank" rel="noopener"' : ""}>Le cours pour préparer cette relance</a></p></section>
      <div class="row"><button type="button" class="btn btn-primary" id="or-next">${last ? "Voir le bilan" : "Question suivante"}</button></div>`
    : `<p>Réponds à voix haute, une à deux minutes. Appuie quand tu as fini.</p><button type="button" class="btn btn-primary" id="or-voir">J'ai répondu</button>`}
    <p style="margin-top:22px"><button type="button" class="btn" id="or-quit">Arrêter</button></p>`;
}
function bOral() {
  const m = $("#main"), on = (id, f) => $(id)?.addEventListener("click", f);
  const lance = async (mode, bloc) => {
    const O = await load("oral"), sc = store.get("oral", {}); let qs;
    if (mode === "technique") { const by = (b) => shuffle(O.questions.filter((q) => q.bloc === b)); qs = shuffle([...by("1").slice(0, 3), ...by("2").slice(0, 3), ...by("3").slice(0, 2)]); }
    else if (mode === "final") { const f = O.questions.filter((q) => q.bloc === "F"); qs = [f[0], ...shuffle(f.slice(1)).slice(0, ORAL.final.n - 1)]; }
    else qs = shuffle(O.questions.filter((q) => q.bloc === bloc)).sort((a, b) => (sc[a.id] ?? 0) - (sc[b.id] ?? 0));
    if (Or) clearInterval(Or.timer);
    Or = { mode, bloc, qs, i: 0, vu: false, coches: {}, t0: Date.now(), fin: ORAL[mode] ? Date.now() + ORAL[mode].min * 60000 : 0 };
    Or.timer = setInterval(tic, 1000); render();
  };
  const note = () => { const q = Or.qs[Or.i], sc = store.get("oral", {}); sc[q.id] = oScore(q); store.set("oral", sc); };
  const finir = () => { clearInterval(Or.timer); Or.bilan = true; render(); };
  const tic = () => {
    if (!Or || Or.bilan) return; const c = $("#or-chrono");
    if (Or.fin) { const s = Math.max(0, Math.round((Or.fin - Date.now()) / 1000)); if (c) c.textContent = mmss(s); if (!s) finir(); }
    else if (c && !Or.vu) c.textContent = mmss(Math.round((Date.now() - Or.t0) / 1000));
    else if (c) c.textContent = mmss(Or.duree || 0);
  };
  m.querySelectorAll("[data-oral]").forEach((b) => b.addEventListener("click", () => lance("libre", b.dataset.oral)));
  m.querySelectorAll("[data-simu]").forEach((b) => b.addEventListener("click", () => lance(b.dataset.simu)));
  if (!Or) return; tic();
  on("#or-parle", () => parle(Or.qs[Or.i].q));
  on("#or-voir", () => { Or.duree = Math.round((Date.now() - Or.t0) / 1000); Or.vu = true; Or.coches[Or.qs[Or.i].id] = []; render(); });
  m.querySelectorAll("[data-pt]").forEach((x) => x.addEventListener("change", () => { Or.coches[Or.qs[Or.i].id][+x.dataset.pt] = x.checked; }));
  on("#or-next", () => { note(); if (Or.i === Or.qs.length - 1) return finir(); Or.i++; Or.vu = false; Or.t0 = Date.now(); render(); });
  on("#or-re", () => lance(Or.mode, Or.bloc));
  on("#or-quit", () => { clearInterval(Or.timer); Or = null; render(); });
}

/* ---------------------------------------------------------------- anglais technique */
let Vo = null; // séance de vocabulaire : { qs, i, ok, rep, rates }
const peutParler = () => "speechSynthesis" in window;
async function vAnglais(r) {
  const A = await load("anglais"), voc = store.get("voc", {});
  if (r.arg === "mots") return vVocab(A, voc);
  if (r.arg === "questions") return vOuvertes(A);
  if (r.arg) {
    const t = A.textes.find((x) => x.id === r.arg); if (!t) throw Object.assign(new Error("Texte introuvable"), { status: 404 });
    const nx = A.textes[(A.textes.indexOf(t) + 1) % A.textes.length];
    const marque = (p) => { const vus = marque.vus; let h = esc(p);
      t.mots.forEach(([w, f], i) => { if (vus.has(i)) return; const re = new RegExp(`(^|[^\\w-])(${esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![\\w-]|[^<]*</button>|[^<]*>)`); if (re.test(h)) { vus.add(i); h = h.replace(re, (m, a, b) => `${a}<button type="button" class="mot" aria-expanded="false" data-mot="${i}">${b}</button><span class="trad" lang="fr" hidden> (${esc(f)})</span>`); } }); return h; };
    marque.vus = new Set();
    return `<article class="chapter">${crumb("#/anglais", "Anglais technique")}<div class="row"><span class="badge">${esc(t.niveau)}</span><span class="badge">${esc(t.genre)}</span></div><h1>${esc(t.titre)}</h1>
      <p class="lead">Lis une première fois en entier, sans traduire. Ensuite, touche un mot souligné pour voir son sens.</p>
      <section class="block" lang="en">${t.en.map((p) => `<p>${marque(p)}</p>`).join("")}${peutParler() ? '<button type="button" class="btn" lang="fr" id="an-parle">Écouter le texte</button>' : ""}</section>
      <section class="block"><h2>As-tu compris ?</h2>${t.quiz.map((q, i) => `<div class="quiz" data-bonne="0"><p><b>${i + 1}. ${esc(q.q)}</b></p><div class="quiz-choix">${shuffle(q.choix.map((c, j) => [c, j])).map(([c, j]) => `<button type="button" class="btn quiz-btn" data-choix="${j}">${esc(c)}</button>`).join("")}</div><p class="quiz-fb small" role="status" hidden data-expl="${esc(q.explication)}"></p></div>`).join("")}</section>
      <section class="pratique"><h2>Résume le texte en français</h2><p>Écris deux ou trois phrases, comme à l'examen. <b>Pourquoi :</b> comprendre ne suffit pas, il faut savoir l'expliquer à un collègue.</p><label class="sr-only" for="an-res">Ton résumé</label><textarea id="an-res" rows="4" class="saisie"></textarea>
        <details class="machine-d"><summary>Voir les points attendus</summary><ul>${t.resume.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details><details class="machine-d"><summary>Voir la traduction</summary>${t.fr.map((p) => `<p>${esc(p)}</p>`).join("")}</details></section>
      <section class="block">${check("ang-" + t.id, "Texte lu et compris")}</section><nav class="chap-nav"><a class="btn btn-primary" href="#/anglais/${nx.id}">Texte suivant<span class="small"> ${esc(nx.titre)}</span></a></nav></article>`;
  }
  const n = A.textes.filter((t) => Prog.get("ang-" + t.id)).length, su = A.vocab.filter((v) => (voc[v[0]] || 0) >= 2).length;
  return `${crumb("#/pratique", "Pratique")}<h1>Anglais technique</h1><p class="lead">Pas besoin de parler couramment. Un technicien doit surtout savoir lire une documentation, un message d'erreur ou une alerte.</p>
    <section class="block"><h2>Pourquoi c'est utile</h2><p>Avec le titre RNCP 42463, l'épreuve écrite contient au moins une question sur une documentation ou une question technique en anglais. Et au travail, les meilleures réponses sont souvent en anglais.</p></section>
    <h2 class="big-h">1. Lire un texte technique</h2><p class="small muted">${n} texte${n > 1 ? "s" : ""} sur ${A.textes.length}</p>${bar(n, A.textes.length)}
    <div class="course-list">${A.textes.map((t) => `<a class="course" href="#/anglais/${t.id}"><div class="row"><span class="badge">${esc(t.niveau)}</span>${Prog.get("ang-" + t.id) ? '<span class="badge badge-tool">Lu</span>' : ""}</div><h4>${esc(t.titre)}</h4><p class="muted small">${esc(t.genre)}</p></a>`).join("")}</div>
    <h2 class="big-h">2. Apprendre le vocabulaire</h2><p class="small muted">${su} mot${su > 1 ? "s" : ""} connu${su > 1 ? "s" : ""} sur ${A.vocab.length}</p>${bar(su, A.vocab.length)}<p>Séances de 10 mots. Un mot est connu après deux bonnes réponses de suite. Les mots ratés reviennent plus souvent, et les faux amis sont expliqués.</p><p><a class="btn btn-primary" href="#/anglais/mots">Commencer une séance</a></p>
    <h2 class="big-h">3. Répondre à une question en anglais</h2><p>${A.ouvertes.length} questions, avec les idées attendues et une réponse simple.</p><p><a class="btn btn-primary" href="#/anglais/questions">Voir les questions</a></p>
    <section class="block"><h2>La méthode pour l'écrit</h2><ul><li><b>Lis d'abord la question</b> : tu sauras quoi chercher dans le texte.</li><li><b>Repère les mots connus</b> : commandes, chiffres, noms de services.</li><li><b>Surveille les petits mots</b> : not, only, before, unless, however. Ils changent tout le sens.</li><li><b>Ne traduis pas mot à mot</b> : cherche l'idée de la phrase.</li><li><b>Si tu dois écrire en anglais</b>, fais des phrases courtes : sujet, verbe, complément.</li></ul><p class="small muted">Ces textes ont été écrits pour ce site. Les produits cités sont inventés.</p></section>`;
}
function vVocab(A, voc) {
  if (!Vo) { const w = shuffle(A.vocab).sort((a, b) => (voc[a[0]] || 0) - (voc[b[0]] || 0)).slice(0, 10); Vo = { qs: shuffle(w).map((v) => ({ v, choix: shuffle([v[1], ...shuffle(A.vocab.filter((x) => x !== v)).slice(0, 3).map((x) => x[1])]) })), i: 0, ok: 0, rates: [] }; }
  if (Vo.i >= Vo.qs.length) return `${crumb("#/anglais", "Anglais technique")}<h1>${Vo.ok} sur ${Vo.qs.length}</h1>${bar(Vo.ok, Vo.qs.length)}${Vo.rates.length ? `<section class="block"><h2>À retenir</h2>${table(["Anglais", "Français"], Vo.rates.map((v) => [v[0], v[1]]))}</section>` : '<p class="lead">Tout est juste, bravo.</p>'}<button type="button" class="btn btn-primary" id="vo-re">Nouvelle séance</button>`;
  const q = Vo.qs[Vo.i], rep = Vo.rep;
  return `${crumb("#/anglais", "Anglais technique")}<h1 class="sr-only">Vocabulaire anglais</h1><div class="exam-top"><b>Mot ${Vo.i + 1} / ${Vo.qs.length}</b></div>${bar(Vo.i, Vo.qs.length)}
    <div class="flash"><p class="flash-q" lang="en">${esc(q.v[0])}</p>${peutParler() ? '<button type="button" class="btn" id="vo-parle">Écouter</button>' : ""}
      <div class="quiz-choix" style="margin-top:14px">${q.choix.map((c) => `<button type="button" class="btn quiz-btn ${rep ? (c === q.v[1] ? "is-ok" : c === rep ? "is-ko" : "") : ""}" data-voc="${esc(c)}" ${rep ? "disabled" : ""}>${esc(c)}</button>`).join("")}</div>
      ${rep ? `<p role="status"><b>${rep === q.v[1] ? "Bonne réponse." : "La bonne réponse : " + esc(q.v[1]) + "."}</b> ${esc(q.v[2])}</p><button type="button" class="btn btn-primary" id="vo-next">Continuer</button>` : ""}</div>`;
}
function vOuvertes(A) {
  return `${crumb("#/anglais", "Anglais technique")}<h1>Répondre en anglais</h1><p class="lead">Écris ta réponse sur papier ou dis-la à voix haute, avec des phrases courtes. Puis compare.</p>
    ${A.ouvertes.map((o, i) => `<section class="block"><p class="oral-q" lang="en">${i + 1}. ${esc(o.q)}</p><details class="machine-d"><summary>Traduction de la question</summary><p>${esc(o.fr)}</p></details><details class="machine-d"><summary>Les idées attendues</summary><ul lang="en">${o.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></details><details class="machine-d"><summary>Exemple de réponse</summary><p lang="en">${esc(o.rep)}</p>${peutParler() ? `<button type="button" class="btn" data-dit="${i}">Écouter</button>` : ""}</details><p class="small"><a href="#/cours/${o.chap}">Revoir le cours</a></p></section>`).join("")}`;
}
async function bAnglais(r) {
  const A = await load("anglais"), m = $("#main"), on = (id, f) => $(id)?.addEventListener("click", f), en = (t) => parle(t, "en-GB");
  m.querySelectorAll("[data-mot]").forEach((b) => b.addEventListener("click", () => { const t = b.nextElementSibling; t.hidden = !t.hidden; b.setAttribute("aria-expanded", String(!t.hidden)); }));
  on("#an-parle", () => en(A.textes.find((x) => x.id === r.arg).en.join(" ")));
  m.querySelectorAll("[data-dit]").forEach((b) => b.addEventListener("click", () => en(A.ouvertes[+b.dataset.dit].rep)));
  if (r.arg !== "mots" || !Vo) return;
  const re = () => render({ keepFocus: true });
  on("#vo-parle", () => en(Vo.qs[Vo.i].v[0]));
  m.querySelectorAll("[data-voc]").forEach((b) => b.addEventListener("click", () => { const v = Vo.qs[Vo.i].v, k = store.get("voc", {}); Vo.rep = b.dataset.voc; if (Vo.rep === v[1]) { Vo.ok++; k[v[0]] = (k[v[0]] || 0) + 1; } else { Vo.rates.push(v); k[v[0]] = 0; } store.set("voc", k); re(); }));
  on("#vo-next", () => { Vo.i++; Vo.rep = null; re(); }); on("#vo-re", () => { Vo = null; re(); });
}
return { names, view, bind, menu, titre2026, validate, shuffle };
})();
