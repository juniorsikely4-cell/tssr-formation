/* Application TSSR Formation – interface (JavaScript sans dépendance).
 * Mode serveur : toutes les données viennent de l'API (pagination côté serveur).
 * Mode autonome : si l'API est absente (page publiée seule), les données sont
 * lues dans data.json et filtrées dans le navigateur. Le mode actif est affiché. */
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, " ").trim();
const fmtDate = (ts, withTime) => ts ? new Date(ts * 1000).toLocaleString("fr-FR",
  withTime ? { dateStyle: "long", timeStyle: "short" } : { dateStyle: "long" }) : "—";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").concat(["#"]);
const PAGE_SIZE = 20;

/* ------------------------------------------------------------------ thème */
const Theme = {
  get() { return document.documentElement.dataset.theme; },
  set(t, save = true) {
    document.documentElement.dataset.theme = t;
    if (save) { try { localStorage.setItem("tssr-theme", t); } catch (e) { /* stockage indisponible */ } }
    const btn = $("#theme-btn");
    btn.setAttribute("aria-pressed", String(t === "dark"));
    $("#theme-label").textContent = t === "dark" ? "Activer le mode clair" : "Activer le mode sombre";
    btn.title = $("#theme-label").textContent;
  },
  init() {
    this.set(this.get(), false);
    $("#theme-btn").addEventListener("click", () => this.set(this.get() === "dark" ? "light" : "dark"));
    // Tant que l'utilisateur n'a rien choisi, on suit la préférence du système.
    const mq = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
    if (mq && mq.addEventListener) mq.addEventListener("change", (e) => {
      let saved = null; try { saved = localStorage.getItem("tssr-theme"); } catch (err) {}
      if (!saved) this.set(e.matches ? "dark" : "light", false);
    });
  },
};

/* ------------------------------------------------------------------ données */
const Api = {
  mode: "serveur",
  _stats: null,
  async init() {
    try {
      const r = await fetch("api/stats", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      this._stats = await r.json();
      this.mode = "serveur";
    } catch (e) {
      await Local.load();
      this.mode = "autonome";
      this._stats = Local.stats();
      const b = $("#mode-banner");
      b.hidden = false;
      b.hidden = true;
    }
  },
  async get(path) {
    const r = await fetch(path, { cache: "no-store" });
    const data = await r.json();
    if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status });
    return data;
  },
  stats() { return this._stats; },
  terms(p) {
    if (this.mode === "autonome") return Local.search(p);
    const qs = new URLSearchParams({ q: p.q || "", domain: (p.d || []).join(","), letter: p.l || "", page: p.p || 1, size: PAGE_SIZE });
    return this.get("api/terms?" + qs);
  },
  term(slug) { return this.mode === "autonome" ? Local.term(slug) : this.get("api/terms/" + encodeURIComponent(slug)); },
  chapters() { return this.mode === "autonome" ? Local.chapters() : this.get("api/chapters"); },
  chapter(id) { return this.mode === "autonome" ? Local.chapter(id) : this.get("api/chapters/" + encodeURIComponent(id)); },
  veille(p) {
    if (this.mode === "autonome") return Local.veille(p);
    const qs = new URLSearchParams({ domain: p.dom || "", order: p.order || "desc", page: p.p || 1 });
    return this.get("api/veille?" + qs);
  },
  async refresh() {
    if (this.mode === "autonome") throw new Error("L'actualisation nécessite le serveur.");
    const r = await fetch("api/veille/refresh", { method: "POST" });
    return r.json();
  },
};

/* Moteur local (mode autonome) : même logique de pertinence que le serveur. */
const Local = {
  async load() {
    const r = await fetch("data.json");
    this.d = await r.json();
    this.bySlug = new Map(this.d.terms.map((t) => [t.slug, t]));
    this.alias = new Map();
    for (const t of this.d.terms) {
      t._n = norm(t.name);
      t._blob = norm([t.name, t.acronym, t.synonyms.join(" "), t.simple, t.technical, t.situation].join(" ")).split(" ");
      t._head = norm([t.name, t.acronym, t.synonyms.join(" ")].join(" ")).split(" ");
      const add = (a, k) => { a = norm(a); if (!a) return; if (!this.alias.has(a)) this.alias.set(a, []); this.alias.get(a).push([t, k]); };
      add(t.name, 1000); if (t.acronym) add(t.acronym, 950); t.synonyms.forEach((s) => add(s, 900));
    }
  },
  stats() {
    const by_domain = {}, by_letter = {};
    for (const t of this.d.terms) { by_domain[t.domain] = (by_domain[t.domain] || 0) + 1; by_letter[t.letter] = (by_letter[t.letter] || 0) + 1; }
    return Object.assign({}, this.d.meta, { by_domain, by_letter, terms: this.d.terms.length });
  },
  search({ q = "", d = [], l = "", p = 1 }) {
    const qn = norm(q), toks = qn ? qn.split(" ") : [];
    let rows = this.d.terms.filter((t) => (!d.length || d.includes(t.domain)) && (!l || t.letter === l));
    if (qn) {
      const scored = [];
      for (const t of rows) {
        let s = 0;
        for (const [tt, k] of this.alias.get(qn) || []) if (tt === t) s = Math.max(s, k);
        if (!s && qn.length >= 3 && [t.name, t.acronym, ...t.synonyms].some((a) => a && norm(a).startsWith(qn) && norm(a) !== qn)) s = 575;
        if (!s && toks.every((tk) => t._head.includes(tk))) s = 300;
        if (!s && toks.every((tk) => t._blob.some((w) => w.startsWith(tk)))) {
          s = 100 + toks.filter((tk) => t._head.some((w) => w.startsWith(tk))).length * 20;
        }
        if (s) scored.push([s, t]);
      }
      scored.sort((a, b) => b[0] - a[0] || a[1]._n.localeCompare(b[1]._n));
      rows = scored.map((x) => x[1]);
    } else rows.sort((a, b) => a._n.localeCompare(b._n));
    const total = rows.length, page = Math.max(1, +p || 1);
    return { total, page, size: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), query: q,
      items: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
  },
  term(slug) {
    const t = this.bySlug.get(slug);
    if (!t) throw Object.assign(new Error("Fiche introuvable"), { status: 404 });
    const chapters = this.d.links.filter((x) => x[0] === slug).map((x) => this.d.chapters.find((c) => c.id === x[1]));
    const related = [], unlinked = [];
    for (const n of t.related) {
      const hit = (this.alias.get(norm(n)) || []).find(([tt]) => tt !== t);
      if (hit) related.push(hit[0]); else unlinked.push(n);
    }
    return Object.assign({}, t, { chapters, related, related_unlinked: unlinked });
  },
  chapters() {
    return { items: this.d.chapters.map((c) => Object.assign({}, c, { outil: ((c.extra || {}).labo || {}).outil,
      nb_termes: this.d.links.filter((x) => x[1] === c.id).length })) };
  },
  chapter(id) {
    const c = this.d.chapters.find((x) => x.id === id);
    if (!c) throw Object.assign(new Error("Chapitre introuvable"), { status: 404 });
    const terms = this.d.links.filter((x) => x[1] === id).map((x) => this.bySlug.get(x[0])).sort((a, b) => a._n.localeCompare(b._n));
    const all = this.d.chapters.filter((x) => (x.module == null) === (c.module == null));
    const i = all.indexOf(c);
    const approfondir = ((c.extra || {}).approfondir || []).map((id) => this.d.chapters.find((x) => x.id === id)).filter(Boolean);
    return Object.assign({}, c, { terms, approfondir, prev: all[i - 1] || null, next: all[i + 1] || null });
  },
  veille({ dom = "", order = "desc" }) {
    let items = this.d.veille.filter((a) => !dom || a.domain === dom);
    items.sort((a, b) => order === "asc" ? a.published - b.published : b.published - a.published);
    const m = this.d.veille_meta || {};
    return { items, total: items.length, page: 1, size: 50, showing_demo: m.showing_demo !== false,
             last_refresh: m.last_refresh || null, sources: m.sources || [], statique: true };
  },
};

/* ------------------------------------------------------------------ routeur */
function parseRoute() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, query] = raw.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || "accueil", arg: parts[1], params: new URLSearchParams(query || "") };
}
function dictHash({ q = "", d = [], l = "", p = 1 }) {
  const s = new URLSearchParams();
  if (q) s.set("q", q); if (d.length) s.set("d", d.join(",")); if (l) s.set("l", l); if (p > 1) s.set("p", p);
  const str = s.toString();
  return "#/dictionnaire" + (str ? "?" + str : "");
}
function dictState(params) {
  return { q: params.get("q") || "", d: (params.get("d") || "").split(",").filter(Boolean),
           l: params.get("l") || "", p: +(params.get("p") || 1) };
}
let renderToken = 0;
let keepFocusOnce = false; // vrai quand la navigation vient de la saisie dans la barre de recherche
async function render(opts = {}) {
  if (keepFocusOnce) { opts = Object.assign({ keepFocus: true, keepSearch: true }, opts); keepFocusOnce = false; }
  const r = parseRoute();
  const token = ++renderToken;
  const navKey = { labs:"labs", pratique:"labs", infra:"labs", pannes:"labs", oral:"labs", anglais:"labs", accueil: "accueil", dictionnaire: "dictionnaire", terme: "dictionnaire", cours: "cours", labo: "cours", memo: "cours", reviser: "cours", veille: "veille" }[r.name] || "";
  document.querySelectorAll("[data-nav]").forEach((a) => a.toggleAttribute("aria-current", false));
  document.querySelectorAll(`[data-nav="${navKey}"]`).forEach((a) => a.setAttribute("aria-current", "page"));
  if (r.name !== "dictionnaire" && !opts.keepSearch) $("#q").value = "";
  const main = $("#main");
  try {
    let html;
    if (r.name === "accueil") html = await viewHome();
    else if (r.name === "dictionnaire") html = await viewDict(dictState(r.params));
    else if (r.name === "terme") html = await viewTerm(r.arg);
    else if (r.name === "cours" && r.arg) html = await viewChapter(r.arg);
    else if (r.name === "cours") html = await viewCourses();
    else if (r.name === "campus") html = Campus.page(r.arg);
    else if (r.name === "labs") html = Academy.labs();
    else if (Pratique.names.includes(r.name)) html = await Pratique.view(r);
    else if (r.name === "veille") html = await viewVeille(r.params);
    else if (r.name === "memo" && r.arg) html = await viewMemo(r.arg);
    else if (r.name === "reviser") html = await viewReviser(r.arg);
    else html = `<div class="card empty"><h1>Page introuvable</h1><p><a href="#/">Retour à l'accueil</a></p></div>`;
    if (token !== renderToken) return; // une navigation plus récente a eu lieu
    main.innerHTML = html;
    bindView(r);
    Academy.bind(r, main);
    Campus.bind(r);
    Pratique.bind(r);
    if (!opts.keepFocus) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    const notion = r.params.get("n");
    if (notion) allerNotion(notion);
    document.title = (main.querySelector("h1")?.textContent || "TSSR Formation") + " – TSSR Academy";
    // Mesure d'audience sans cookies (GoatCounter), si elle est activée à la publication
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: "/" + (location.hash || "#/").slice(1).split("?")[0], title: document.title }); } catch (e) {}
  } catch (e) {
    if (token !== renderToken) return;
    main.innerHTML = `<div class="card empty"><h1>${e.status === 404 ? "Introuvable" : "Erreur"}</h1>
      <p>${esc(e.message)}</p><p><a href="#/dictionnaire">Revenir au dictionnaire</a></p></div>`;
  }
}

/* ------------------------------------------------------------------ vues */
const S = () => Api.stats();
const domLabel = (d) => (S().domains || {})[d] || d;
const domBadge = (d) => `<span class="badge"><span class="dot" aria-hidden="true"></span>${esc(domLabel(d))}</span>`;

async function viewHome() {
  const s = S();
  let veille = "";
  try {
    const v = await Api.veille({ order: "desc" });
    veille = v.items.slice(0, 3).map(articleHtml).join("") || `<p class="muted">Aucun article pour le moment.</p>`;
  } catch (e) { veille = `<p class="alert">Veille indisponible : ${esc(e.message)}</p>`; }
  let suivi = "";
  try {
    const mods = (await Api.chapters()).items.filter((c) => c.module != null && aSuivi(c));
    const pcts = mods.map(progPct), moy = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
    const enCours = mods.filter((c, i) => pcts[i] > 0 && pcts[i] < 100).slice(0, 3);
    const dues = Cartes.dues().length;
    suivi = `<section class="block suivi"><h2>Ta progression</h2>
      <div class="row">${progBar(moy, "Progression dans la formation")}<span class="small muted">sur les ${mods.length} modules du parcours</span></div>
      ${enCours.length ? `<p class="small">Reprendre : ${enCours.map((c) => `<a href="#/cours/${encodeURIComponent(c.id)}">Module ${c.module} · ${esc(c.title)}</a>`).join(" · ")}</p>` : `<p class="small"><a href="#/cours">Commencer le parcours</a></p>`}
      ${dues ? `<p><a class="btn btn-primary btn-sm" href="#/reviser">${dues} carte${dues > 1 ? "s" : ""} de révision à revoir aujourd'hui</a></p>` : ""}
      <p class="small muted">Ta progression reste dans ce navigateur : rien n'est envoyé sur Internet.</p></section>`;
  } catch (e) { /* le suivi est facultatif */ }
  const doms = Object.entries(s.domains).map(([k, v]) =>
    `<a class="chip" href="${dictHash({ d: [k] })}">${esc(v)} <span class="n">${s.by_domain[k] || 0}</span></a>`).join("");
  return `
  <section class="hero">
    ${Academy.dashboard((await Api.chapters()).items)}
    <form class="hero-search" id="hero-search" role="search">
      <label class="sr-only" for="hq">Rechercher dans le dictionnaire</label>
      <input id="hq" type="search" placeholder="Ex. : clavier, Wi-Fi, mot de passe…" autocomplete="off">
      <button class="btn btn-primary" type="submit">Rechercher</button>
    </form>
  </section>
  ${Campus.menu()}
  ${Pratique.menu()}
  ${suivi}
  <div class="stats" role="list">
    <div class="stat" role="listitem"><b>${s.terms}</b><span class="muted">fiches rédigées</span></div>
    <div class="stat" role="listitem"><b>${Object.keys(s.domains).length}</b><span class="muted">domaines</span></div>
    <div class="stat" role="listitem"><b>${s.chapters}</b><span class="muted">chapitres${s.chapters_demo ? " (démo)" : ""}</span></div>
    <div class="stat" role="listitem"><b>${s.links_verified}</b><span class="muted">liens fiche ↔ cours vérifiés</span></div>
  </div>
  <div class="section-title"><h2>Accès rapide par domaine</h2><a href="#/dictionnaire">Tout le dictionnaire</a></div>
  <nav class="chips" aria-label="Domaines du dictionnaire">${doms}</nav>
  <div class="section-title"><h2>Dernières nouvelles</h2><a href="#/veille">Toute la veille</a></div>
  <div class="grid">${veille}</div>`;
}

async function viewDict(st) {
  const s = S();
  const res = await Api.terms(st);
  $("#q").value = st.q;
  const doms = Object.entries(s.domains).map(([k, v]) => {
    const on = st.d.includes(k);
    return `<button type="button" class="chip" data-dom="${k}" aria-pressed="${on}">${esc(v)} <span class="n">${s.by_domain[k] || 0}</span></button>`;
  }).join("");
  const az = LETTERS.map((L) => `<button type="button" data-letter="${L}" aria-pressed="${st.l === L}"
      ${s.by_letter[L] ? "" : "disabled"} aria-label="${L === "#" ? "Chiffres et symboles" : "Lettre " + L}">${L === "#" ? "0-9" : L}</button>`).join("");
  const active = [];
  if (st.q) active.push(`<span class="badge">Recherche : « ${esc(st.q)} »</span>`);
  st.d.forEach((d) => active.push(`<span class="badge">${esc(domLabel(d))}</span>`));
  if (st.l) active.push(`<span class="badge">Lettre ${esc(st.l)}</span>`);
  const list = res.items.map((t) => `
    <a class="result" href="#/terme/${encodeURIComponent(t.slug)}">
      <h3>${esc(t.name)}</h3>
      <div class="row">${domBadge(t.domain)}${t.acronym ? `<span class="badge">${esc(t.acronym)}</span>` : ""}</div>
      <p>${esc(t.simple)}</p>
    </a>`).join("");
  const empty = `
    <div class="card empty" role="status">
      <h2>Aucun résultat</h2>
      <p>Aucune fiche ne correspond à ${st.q ? `« <b>${esc(st.q)}</b> »` : "cette sélection"}${st.d.length || st.l ? " avec les filtres choisis" : ""}.</p>
      <p class="muted small">Vérifiez l'orthographe, essayez un sigle (DHCP), un synonyme ou retirez des filtres.</p>
      ${st.d.length || st.l ? `<button class="btn" type="button" data-action="clear-filters">Retirer les filtres</button>` : ""}
    </div>`;
  const pager = res.pages > 1 ? `
    <nav class="pager" aria-label="Pagination des résultats">
      <a class="btn" ${res.page <= 1 ? 'aria-disabled="true" tabindex="-1"' : `href="${dictHash(Object.assign({}, st, { p: res.page - 1 }))}"`}>← Précédent</a>
      <span>Page ${res.page} sur ${res.pages}</span>
      <a class="btn" ${res.page >= res.pages ? 'aria-disabled="true" tabindex="-1"' : `href="${dictHash(Object.assign({}, st, { p: res.page + 1 }))}"`}>Suivant →</a>
    </nav>` : "";
  return `
  <h1>Dictionnaire technique</h1>
  <div class="filters-head">
    <h2 class="small muted" style="margin:0">Domaines (cumulables)</h2>
    ${st.d.length || st.l || st.q ? `<button class="btn" type="button" data-action="reset">Tout réinitialiser</button>` : ""}
  </div>
  <div class="chips" role="group" aria-label="Filtrer par domaine">${doms}</div>
  <div class="az" role="group" aria-label="Index alphabétique">${az}</div>
  <div class="active-filters">${active.join("")}</div>
  <p class="muted small" role="status" id="count">${res.total} fiche${res.total > 1 ? "s" : ""}${st.q ? " – les plus pertinentes en premier" : " – ordre alphabétique"}</p>
  ${res.capped ? `<p class="info small">Recherche très large : seuls les ${res.max_results} résultats les plus pertinents sont consultables. Ajoutez un mot ou un filtre pour affiner.</p>` : ""}
  <div class="results">${res.total ? list : empty}</div>
  ${pager}`;
}

function cmdHtml(c) {
  const sysName = (S().systems || {})[c.system] || c.system;
  return `<div class="cmd">
    <div class="cmd-head"><span>${esc(sysName)}</span><button type="button" class="copy" data-copy="${esc(c.command)}">Copier</button></div>
    <pre><code>${esc(c.command)}</code></pre>
    <dl><dt>Ce que fait la commande</dt><dd>${esc(c.comment)}</dd><dt>Ce qu'elle permet de vérifier</dt><dd>${esc(c.verifies)}</dd></dl>
  </div>`;
}

async function viewTerm(slug) {
  const t = await Api.term(slug);
  const back = sessionStorage.getItem("tssr-last-dict") || "#/dictionnaire";
  const rel = t.related.map((r) => `<a href="#/terme/${encodeURIComponent(r.slug)}">${esc(r.name)}</a>`).join("")
    + (t.related_unlinked || []).map((n) => `<span title="Pas encore dans le dictionnaire">${esc(n)}</span>`).join("");
  const ch = t.chapters.map((c) => `<a href="#/cours/${encodeURIComponent(c.id)}">${esc(c.title)}${c.demo ? " (démo)" : ""}</a>`).join("");
  return `
  <article class="fiche">
    <nav class="crumbs" aria-label="Fil d'Ariane"><a href="${back}">← Retour aux résultats</a></nav>
    <header>
      <h1>${esc(t.name)}</h1>
      ${t.acronym ? `<p class="acr">Signification du sigle : <b>${esc(t.acronym)}</b></p>` : ""}
      <div class="row">${domBadge(t.domain)}${t.demo ? '<span class="badge badge-demo">Fiche de démonstration</span>' : ""}</div>
      ${t.synonyms.length ? `<p class="small muted">Aussi appelé : ${t.synonyms.map(esc).join(" · ")}</p>` : ""}
    </header>
    <section class="block block-simple"><h2>En bref (pour débuter)</h2><p>${esc(t.simple)}</p></section>
    <section class="block block-tech"><h2>Explication technique</h2><p>${esc(t.technical)}</p></section>
    <section class="block block-cas"><h2>Situation concrète</h2><p>${esc(t.situation)}</p></section>
    ${t.commands.length ? `<section class="block"><h2>Commande${t.commands.length > 1 ? "s" : ""} commentée${t.commands.length > 1 ? "s" : ""}</h2>${t.commands.map(cmdHtml).join("")}</section>` : ""}
    <section class="block"><h2>Dans les cours</h2>${ch ? `<div class="links">${ch}</div>` : '<p class="muted">Aucun chapitre associé.</p>'}</section>
    <section class="block"><h2>Termes associés</h2>${rel ? `<div class="links">${rel}</div>` : '<p class="muted">Aucun.</p>'}</section>
  </article>`;
}

async function viewCourses() {
  const { items } = await Api.chapters();
  const parcours = S().parcours;
  const mods = items.filter((c) => c.module != null), autres = items.filter((c) => c.module == null);
  return `<h1>Cours</h1>
  ${Campus.invitation()}
  <nav class="chips" aria-label="Aller à">
    <button type="button" class="chip" data-jump="parcours">Parcours (${mods.length} modules)</button>
    <button type="button" class="chip" data-jump="complementaires">Cours complémentaires (${autres.length})</button>
  </nav>
  <section id="parcours" tabindex="-1">${parcours ? coursesFormation(items, parcours) : ""}</section>
  <section id="complementaires" class="complementaires" tabindex="-1">
    <h2 class="big-h">Cours complémentaires</h2>
    ${coursesReferentiel(autres, items)}
  </section>`;
}

function coursesFormation(items, parcours) {
  const byId = new Map(items.map((c) => [c.id, c]));
  const card = (c) => `
    <a class="course" href="#/cours/${encodeURIComponent(c.id)}">
      <div class="row"><span class="badge badge-cp">Module ${c.module}</span>${c.outil ? `<span class="badge badge-tool">${esc(c.outil)}</span>` : ""}</div>
      <h4>${esc(c.title)}</h4>
      <p class="muted small">${esc(c.summary)}</p>
      <p class="small"><b>${c.nb_termes}</b> définition${c.nb_termes > 1 ? "s" : ""} utiles</p>
      ${aSuivi(c) ? `<div class="row card-prog">${progBar(progPct(c), "Progression dans le module " + c.module)}</div>` : ""}
    </a>`;
  const parts = parcours.parties.map((p) => `
    <section class="periode" id="partie-${p.num}" tabindex="-1">
      <h2><span class="bloc-num">Partie ${p.num}</span>${esc(p.titre)}</h2>
      ${p.description ? `<p class="small muted">${esc(p.description)}</p>` : ""}
      <div class="course-list">${p.modules.map((id) => byId.get(id)).filter(Boolean).map(card).join("")}</div>
    </section>`).join("");
  return `
  <h2 class="big-h">${esc(parcours.nom)}</h2>
  <p>${esc(parcours.description)}</p>
  ${parts}`;
}

function coursesReferentiel(items, tous) {
  const ref = S().referentiel;
  const card = (c) => `
    <a class="course" href="#/cours/${encodeURIComponent(c.id)}">
      <div class="row">${domBadge(c.domain)}${c.demo ? '<span class="badge badge-demo">Démo</span>' : ""}</div>
      <h4>${esc(c.title)}</h4>
      <p class="muted small">${esc(c.summary)}</p>
      <p class="small"><b>${c.nb_termes}</b> définition${c.nb_termes > 1 ? "s" : ""} utiles</p>
    </a>`;
  const jump = Object.entries(ref.cp).map(([n]) =>
    `<button type="button" class="chip" data-jump="cp-${n}">CP ${n} <span class="n">${items.filter((c) => String(c.cp) === n).length}</span></button>`).join("");
  const blocs = Object.entries(ref.blocs).map(([b, titre]) => `
    <section class="bloc">
      <h2><span class="bloc-num">Activité type ${b}</span>${esc(titre)}</h2>
      ${Object.entries(ref.cp).filter(([, cp]) => cp.bloc === b).map(([n, cp]) => {
        const list = items.filter((c) => String(c.cp) === n);
        return `<section class="cp" id="cp-${n}" tabindex="-1">
          <h3><span class="cp-num">CP ${n}</span> ${esc(cp.titre)} <span class="muted small">· ${list.length} chapitre${list.length > 1 ? "s" : ""}</span></h3>
          <div class="course-list">${list.map(card).join("")}</div></section>`;
      }).join("")}
    </section>`).join("");
  return `
  ${Pratique.titre2026(tous)}
  <p>Ces cours sont classés selon le référentiel du titre professionnel TSSR (version 2023) :
     ${Object.keys(ref.blocs).length} activités types et ${Object.keys(ref.cp).length} compétences professionnelles (CP).
     <b>${items.length} chapitres</b>.</p>
  <nav class="chips" aria-label="Aller à une compétence">${jump}</nav>
  ${blocs}`;
}

function linkTerms(text, terms, done = new Set()) {
  // Transforme la première occurrence de chaque terme associé en lien vers sa fiche.
  let html = esc(text);
  const sorted = terms.slice().sort((a, b) => b.name.length - a.name.length);
  for (const t of sorted) {
    if (t.name.length < 3 || done.has(t.slug)) continue;
    const pat = esc(t.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|[^\\p{L}\\p{N}>/-])(${pat})(?![\\p{L}\\p{N}]|[^<]*</a>)`, "iu");
    if (re.test(html)) {
      html = html.replace(re, (m, pre, w) => `${pre}<a class="termlink" href="#/terme/${encodeURIComponent(t.slug)}">${w}</a>`);
      done.add(t.slug);
    }
  }
  return html;
}

/* ---- progression mémorisée dans le navigateur (facultative) ---- */
const Prog = {
  get(k) { try { return localStorage.getItem("tssr-prog-" + k) === "1"; } catch (e) { return false; } },
  set(k, v) { try { v ? localStorage.setItem("tssr-prog-" + k, "1") : localStorage.removeItem("tssr-prog-" + k); } catch (e) {} },
};
const check = (key, label) => `<label class="check"><input type="checkbox" data-prog="${esc(key)}" ${Prog.get(key) ? "checked" : ""}> ${esc(label)}</label>`;
const codeBox = (code, title) => code ? `<div class="cmd"><div class="cmd-head"><span>${esc(title || "Commandes")}</span><button type="button" class="copy" data-copy="${esc(code)}">Copier</button></div><pre><code>${esc(code)}</code></pre></div>` : "";

const olist = (arr, whys) => arr && arr.length ? `<ol class="labo-steps">${arr.map((e, i) => `<li>${esc(e)}${whys && whys[i] ? `<span class="why"><b>Pourquoi ?</b> ${esc(whys[i])}</span>` : ""}</li>`).join("")}</ol>` : "";
const table = (head, rows) => `<div class="scroll"><table class="tbl"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
  <tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

/* ---- cours détaillé d'une partie : paragraphes, étapes, tableaux, exemples ---- */
function coursHtml(blocs, terms) {
  if (!blocs || !blocs.length) return "";
  const done = new Set();
  const lk = (t) => linkTerms(t, terms || [], done);
  const html = blocs.map((b) => {
    if (b.p) return `<p>${lk(b.p)}</p>`;
    if (b.h) return `<h3 class="cours-h"${b.id ? ` id="${esc(b.id)}" tabindex="-1"` : ""}>${esc(b.h)}</h3>`;
    if (b.liste) return `<ul class="cours-liste">${b.liste.map((x) => `<li>${lk(x)}</li>`).join("")}</ul>`;
    if (b.etapes) return `<ol class="cours-etapes">${b.etapes.map((x) => `<li>${lk(x)}</li>`).join("")}</ol>`;
    if (b.tableau) return table(b.tableau.colonnes, b.tableau.lignes);
    if (b.exemple) return `<div class="cours-ex"><b>💡 ${esc(b.exemple.titre)}</b><p>${lk(b.exemple.texte)}</p></div>`;
    if (b.attention) return `<div class="cours-attention"><b>⚠️ Attention</b><p>${lk(b.attention)}</p></div>`;
    if (b.retenir) return `<div class="cours-retenir"><b>À retenir</b><ul>${b.retenir.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
    if (b.code) return codeBox(b.code.code, b.code.titre);
    return "";
  }).join("");
  return `<div class="cours det">${html}</div>`;
}
function coursTexte(blocs) {
  return (blocs || []).map((b) => b.p || b.h || b.attention || (b.exemple && `${b.exemple.titre}. ${b.exemple.texte}`)
    || (b.etapes || b.liste || b.retenir || []).join(". ")).filter(Boolean).join(". ");
}

/* ---- programme d'un module : objectif et contenus, chacun relié à la notion qui l'explique ---- */
function allerNotion(id) {
  const t = document.getElementById(id);
  if (!t) return;
  const cible = t.offsetParent ? t : t.closest("section") || t; // en lecture « l'essentiel », le détail est masqué
  cible.scrollIntoView({ block: "start" });
  if (cible === t) { t.classList.add("notion-vue"); t.focus({ preventScroll: true }); setTimeout(() => t.classList.remove("notion-vue"), 2500); }
}
function blocProgrammes(c) {
  const progs = ((c.extra || {}).programmes) || [];
  return progs.map((p) => `<section class="block programme"><h2>Au programme</h2>
    <p><b>Objectif :</b> ${esc(p.objectif)}</p>
    <details><summary>Les ${p.contenus.length} notions du programme et où les apprendre</summary>
    <ol class="programme-liste">${p.contenus.map((ct) => `<li><span>${esc(ct.t)}</span> ${ct.ou.map((o) => {
      const ici = o.cours === c.id;
      const lib = ici ? `Partie ${o.partie}` : `Module ${o.module || o.cours}, partie ${o.partie}`;
      return `<a class="programme-lien" href="#/cours/${encodeURIComponent(o.cours)}?n=${encodeURIComponent(o.id)}">${esc(lib)} →</a>`;
    }).join(" ")}</li>`).join("")}</ol></details></section>`).join("");
}

/* ================================================================== pédagogie des modules */
const P = (c) => ((c.extra || {}).pedagogie) || null;
const why = (t) => t ? `<span class="why"><b>Pourquoi ?</b> ${esc(t)}</span>` : "";

/* ---- préférences de lecture : l'essentiel ou en détail ---- */
const Lecture = {
  get() { try { return localStorage.getItem("tssr-lecture") || "detail"; } catch (e) { return "detail"; } },
  set(v) { try { localStorage.setItem("tssr-lecture", v); } catch (e) {} document.documentElement.dataset.lecture = v; },
  init() { document.documentElement.dataset.lecture = this.get(); },
};
/* La première phrase d'un paragraphe forme « l'essentiel », le reste est le détail. */
function splitEssentiel(text) {
  const m = String(text).match(/^(.+?[.!?])(\s+)(.+)$/s);
  return m ? [m[1], m[3]] : [text, ""];
}

/* ---- police adaptée à la dyslexie ---- */
const Police = {
  init() {
    const b = $("#font-btn"); if (!b) return;
    const sync = () => b.setAttribute("aria-pressed", String(document.documentElement.dataset.police === "dys"));
    sync();
    b.addEventListener("click", () => {
      const on = document.documentElement.dataset.police !== "dys";
      if (on) document.documentElement.dataset.police = "dys"; else delete document.documentElement.dataset.police;
      try { on ? localStorage.setItem("tssr-police", "dys") : localStorage.removeItem("tssr-police"); } catch (e) {}
      sync();
    });
  },
};

/* ---- progression d'un module : toutes les cases à cocher qui le composent ---- */
function progKeys(c) {
  const x = c.extra || {}, p = P(c);
  const sv = c.suivi || (p ? { machines: ((x.labo || {}).machines || []).map((m) => m.nom), pratique: (x.pratique || []).length,
    travaux: (x.travaux || []).length, pannes: p.pannes.length, savoir: p.savoir.length } : null);
  if (!sv) return [];
  const k = [c.id + "-pret", c.id + "-labo"];
  sv.machines.forEach((m) => k.push(`${c.id}-vm-${m}`));
  for (let i = 0; i < sv.pratique; i++) k.push(`${c.id}-pratique-${i}`);
  for (let i = 0; i < sv.travaux; i++) k.push(`${c.id}-travail-${i}`);
  ["1", "2", "3"].forEach((n) => k.push(`${c.id}-palier-${n}`));
  for (let i = 0; i < sv.pannes; i++) k.push(`${c.id}-panne-${i}`);
  for (let i = 0; i < sv.savoir; i++) k.push(`${c.id}-savoir-${i}`);
  k.push(c.id + "-situation", c.id + "-quiz");
  return k;
}
const aSuivi = (c) => !!(c.suivi || P(c));
function progPct(c) {
  const k = progKeys(c);
  return k.length ? Math.round(100 * k.filter((x) => Prog.get(x)).length / k.length) : 0;
}
const progBar = (pct, label) => `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(label || "Progression")}">
  <span class="prog-fill" style="width:${pct}%"></span></div><span class="small prog-txt">${pct} %</span>`;

/* ---- cartes de révision (répétition espacée : le lendemain, une semaine, un mois) ---- */
const Cartes = {
  JOURS: [1, 7, 30],
  all() { try { return JSON.parse(localStorage.getItem("tssr-cartes") || "{}"); } catch (e) { return {}; } },
  save(d) { try { localStorage.setItem("tssr-cartes", JSON.stringify(d)); } catch (e) {} },
  today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); },
  ajouter(c) {
    const d = this.all();
    for (const t of c.terms) if (!d[t.slug]) d[t.slug] = { n: t.name, s: t.simple || "", m: c.id, box: 0, due: this.today() };
    this.save(d);
  },
  dues(mod) { const t = this.today(); return Object.entries(this.all()).filter(([, v]) => v.due <= t && (!mod || v.m === mod)).sort((a,b) => (b[1].errors || 0) - (a[1].errors || 0)); },
  repondre(slug, ok) {
    const d = this.all(), v = d[slug]; if (!v) return;
    if (!ok) v.errors = (v.errors || 0) + 1;
    v.box = ok ? Math.min(v.box + 1, this.JOURS.length) : 0;
    const next = new Date(this.today());
    v.due = next.setDate(next.getDate() + (ok ? this.JOURS[v.box - 1] : 1));
    this.save(d);
  },
};

/* ---- lecture audio du cours (synthèse vocale du navigateur) ---- */
const Lecteur = {
  ok: "speechSynthesis" in window,
  lire(texte, btn) {
    if (!this.ok) return;
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); btn.setAttribute("aria-pressed", "false"); btn.querySelector(".lbl").textContent = "Écouter le cours"; return; }
    const voix = speechSynthesis.getVoices().find((v) => /^fr/i.test(v.lang));
    const morceaux = texte.match(/[^.!?]+[.!?]*/g) || [texte];
    morceaux.forEach((m, i) => {
      const u = new SpeechSynthesisUtterance(m.trim());
      u.lang = "fr-FR"; if (voix) u.voice = voix; u.rate = 0.95;
      if (i === morceaux.length - 1) u.onend = () => { btn.setAttribute("aria-pressed", "false"); btn.querySelector(".lbl").textContent = "Écouter le cours"; };
      speechSynthesis.speak(u);
    });
    btn.setAttribute("aria-pressed", "true"); btn.querySelector(".lbl").textContent = "Arrêter la lecture";
  },
};
function texteAudio(c) {
  const ess = Lecture.get() === "essentiel";
  return [c.title, c.summary, ...(c.sections || []).map((s) => `${s.title}. ${ess ? splitEssentiel(s.text)[0] : s.text}${!ess && s.cours ? ". " + coursTexte(s.cours) : ""}`)].join(". ");
}

/* ---- schéma du labo, dessiné à partir de sa description ---- */
function labSchema(lab) {
  const W = 760;
  const box = (x, y, w, h, t1, t2, cls) => `<g class="sch-node ${cls || ""}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>
    <text x="${x + w / 2}" y="${y + 20}" text-anchor="middle" class="sch-t1">${esc(t1)}</text>
    ${t2 ? `<text x="${x + w / 2}" y="${y + 38}" text-anchor="middle" class="sch-t2">${esc(t2)}</text>` : ""}</g>`;
  const line = (x1, y1, x2, y2, dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="sch-line${dash ? " dash" : ""}"/>`;
  let svg = "", H = 0;
  if (lab.machines) {
    const fw = lab.machines.find((m) => m.modele === "pfsense");
    const segs = lab.segments || [];
    svg += `<g class="sch-node sch-cloud"><ellipse cx="${W / 2}" cy="30" rx="70" ry="22"/><text x="${W / 2}" y="35" text-anchor="middle" class="sch-t1">Internet</text></g>`;
    let y = 70;
    if (fw) { svg += line(W / 2, 52, W / 2, y) + box(W / 2 - 80, y, 160, 46, fw.nom, "Pare-feu · " + fw.ip, "sch-fw"); y += 46; }
    const pos = {};
    if (fw) pos[fw.nom] = [W / 2 + 70, 116];
    segs.forEach((sg, si) => {
      const ms = lab.machines.filter((m) => m.segment === sg.nom && m !== fw);
      const by = y + 40 + si * 150;
      svg += `<line x1="40" y1="${by}" x2="${W - 40}" y2="${by}" class="sch-bus"/><text x="44" y="${by - 8}" class="sch-t2">${esc(sg.nom)} · ${esc(sg.reseau)}</text>`;
      const pont = si === 0 ? fw : lab.machines.find((m) => m.segment !== sg.nom && (m.notes || "").includes(sg.nom));
      if (si === 0 && fw) svg += line(W / 2, y, W / 2, by);
      else if (pont && pos[pont.nom]) svg += line(pos[pont.nom][0], pos[pont.nom][1], pos[pont.nom][0], by, true) + `<text x="${pos[pont.nom][0] + 6}" y="${by - 8}" class="sch-t2">carte réseau de ${esc(pont.nom)}</text>`;
      const n = ms.length, w = Math.min(150, (W - 80) / Math.max(n, 1) - 12);
      ms.forEach((m, i) => {
        const cx = 40 + (W - 80) * (i + 0.5) / n;
        svg += line(cx, by, cx, by + 30) + box(cx - w / 2, by + 30, w, 50, m.nom, m.ip, "sch-" + m.modele);
        pos[m.nom] = [cx, by + 80];
      });
      H = by + 100;
    });
    if (!segs.length) H = y + 20;
  } else if (lab.appareils) {
    const rang = { router: 0, "switch-l3": 1, switch: 2, server: 3, pc: 3, laptop: 3, ap: 3 };
    const rows = [[], [], [], []];
    lab.appareils.forEach((a) => rows[rang[a.type] ?? 3].push(a));
    const pos = {}; let y = 20;
    const noms = (s) => String(s).split(",").map((t) => t.trim().split(" ")[0]).filter(Boolean);
    const liens = [];
    (lab.cablage || []).forEach(([a, b]) => noms(a).forEach((x) => noms(b).forEach((z) => liens.push([x, z, false]))));
    const ap = lab.appareils.find((a) => a.type === "ap");
    if (ap) lab.appareils.filter((a) => a.type === "laptop").forEach((l) => liens.push([l.nom, ap.nom, true]));
    const voisin = (a) => { for (const [x, z] of liens) { if (x === a.nom && pos[z]) return pos[z][0]; if (z === a.nom && pos[x]) return pos[x][0]; } return 9999; };
    rows.filter((r) => r.length).forEach((r) => {
      r.sort((a, b) => voisin(a) - voisin(b));
      const w = Math.min(120, (W - 40) / r.length - 10);
      r.forEach((a, i) => { pos[a.nom] = [20 + (W - 40) * (i + 0.5) / r.length, y, w]; });
      y += 100;
    });
    liens.forEach(([a, b, sansFil]) => {
      const p1 = pos[a], p2 = pos[b];
      if (p1 && p2) svg += line(p1[0], p1[1] + 23, p2[0], p2[1] + 23, sansFil);
    });
    lab.appareils.forEach((a) => { const [cx, yy, w] = pos[a.nom]; svg += box(cx - w / 2, yy, w, 46, a.nom, a.titre.replace(/^(Routeur|Switch|Serveur|PC|Point d'accès).*/, "$1").replace(/^Ordinateur portable.*/, "Portable Wi-Fi"), "sch-pt-" + a.type); });
    H = y;
  }
  if (!svg) return "";
  return `<figure class="lab-schema"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Schéma du labo">${svg}</svg>
    <figcaption class="small muted">Schéma de ton labo : chaque boîte est une machine ou un appareil, les traits sont les liaisons réseau.</figcaption></figure>`;
}

/* ---- schémas animés : messages échangés pas à pas ---- */
function animHtml(a, idx) {
  const n = a.acteurs.length, W = 760, col = (i) => 95 + (W - 190) * i / Math.max(n - 1, 1);
  const aw = Math.min(180, (W - 190) / Math.max(n - 1, 1) - 12);
  const H = 70 + a.etapes.length * 46;
  const tetes = a.acteurs.map((t, i) => `<g class="an-actor"><rect x="${col(i) - aw / 2}" y="6" width="${aw}" height="34" rx="8"/><text x="${col(i)}" y="28" text-anchor="middle">${esc(t)}</text></g>
    <line x1="${col(i)}" y1="40" x2="${col(i)}" y2="${H}" class="an-life"/>`).join("");
  const msgs = a.etapes.map((e, k) => {
    const y = 70 + k * 46, x1 = col(e.de), x2 = col(e.vers);
    const self = e.de === e.vers;
    const path = self ? `<path d="M${x1} ${y - 8} h40 v16 h-40" class="an-arrow" marker-end="url(#fl-${idx})"/>`
      : `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="an-arrow" marker-end="url(#fl-${idx})"/>`;
    const tx = self ? x1 + 48 : (x1 + x2) / 2, anchor = self ? "start" : "middle";
    return `<g class="an-step" data-k="${k}">${path}<text x="${tx}" y="${y - 6}" text-anchor="${anchor}" class="an-msg">${k + 1}. ${esc(e.msg)}</text></g>`;
  }).join("");
  return `<div class="anim" data-anim="${idx}" data-n="${a.etapes.length}" data-k="0">
    <h3>${esc(a.titre)}</h3>
    <div class="scroll"><svg viewBox="0 0 ${W} ${H + 10}" role="img" aria-label="${esc(a.titre)}">
      <defs><marker id="fl-${idx}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="an-head"/></marker></defs>
      ${tetes}${msgs}</svg></div>
    <p class="anim-expl" aria-live="polite"></p>
    <div class="row anim-ctrl">
      <button type="button" class="btn" data-anim-act="prev">← Étape précédente</button>
      <button type="button" class="btn btn-primary" data-anim-act="play">▶ Lecture</button>
      <button type="button" class="btn" data-anim-act="next">Étape suivante →</button>
      <span class="small muted anim-count"></span>
    </div>
    <script type="application/json" class="anim-data">${JSON.stringify(a.etapes.map((e) => ({ t: e.de === e.vers ? `${a.acteurs[e.de]} : ${e.msg}` : `${a.acteurs[e.de]} → ${a.acteurs[e.vers]} : ${e.msg}`, x: e.explication }))).replace(/</g, "\\u003c")}</script>
  </div>`;
}
function animShow(el, k) {
  const n = +el.dataset.n; k = Math.max(0, Math.min(n, k)); el.dataset.k = k;
  el.querySelectorAll(".an-step").forEach((s) => s.classList.toggle("on", +s.dataset.k < k));
  el.querySelectorAll(".an-step").forEach((s) => s.classList.toggle("cur", +s.dataset.k === k - 1));
  const ex = JSON.parse(el.querySelector(".anim-data").textContent);
  const box = el.querySelector(".anim-expl");
  if (k) { box.innerHTML = `<b>${k}. ${esc(ex[k - 1].t)}</b><br>${esc(ex[k - 1].x)}`; }
  else box.textContent = "Appuie sur « Lecture » ou « Étape suivante » pour dérouler les échanges.";
  el.querySelector(".anim-count").textContent = `${k} / ${n}`;
}

/* ---- blocs du module ---- */
function blocPret(c, p) {
  return `<section class="block block-pret" id="pret"><h2>Es-tu prêt ? <span class="small muted">5 questions avant de commencer</span></h2>
    <p class="small">Vérifie que tu as les bases. En cas d'erreur, un lien t'indique quel cours revoir.</p>
    <ol class="pret-list">${p.pret.map((q, i) => `<li class="quiz pret-q" data-bonne="${q.bonne}" data-revoir="${esc(q.revoir)}">
      <p><b>${esc(q.q)}</b></p><div class="quiz-choix">${q.choix.map((ch, j) => `<button type="button" class="btn quiz-btn" data-choix="${j}">${esc(ch)}</button>`).join("")}</div>
      <p class="quiz-fb small" role="status" hidden data-expl=""></p></li>`).join("")}</ol>
    <p class="pret-res small" role="status" aria-live="polite"></p>
  </section>`;
}
function blocAnalogies(p) {
  return `<section class="block block-analogies"><h2>Pour bien comprendre : des images de la vie courante</h2>
    <dl class="analogies">${p.analogies.map((a) => `<div><dt>${esc(a.notion)}</dt><dd>${esc(a.image)}</dd></div>`).join("")}</dl></section>`;
}
function blocAnimations(p) {
  return p.animations.length ? `<section class="block block-anim" id="anim"><h2>Voir comment ça marche</h2>
    <p class="small muted">Des schémas animés pour voir ce qui se passe « dans les câbles », étape par étape.</p>
    ${p.animations.map(animHtml).join("")}</section>` : "";
}
function blocErreurs(p) {
  return `<section class="block block-erreurs bloc-detail"><h2>Erreurs fréquentes et solutions</h2>
    <p class="small muted">Les pannes que rencontrent le plus souvent les débutants sur ce labo. Ouvre celle qui correspond à ce que tu vois.</p>
    ${p.erreurs.map((e) => `<details class="erreur"><summary><b>Symptôme :</b> ${esc(e.symptome)}</summary>
      <p><b>Cause :</b> ${esc(e.cause)}</p><p><b>Solution :</b> ${esc(e.solution)}</p>${codeBox(e.code, "Commandes utiles")}</details>`).join("")}</section>`;
}
function blocPaliers(c, p) {
  const x = p.paliers;
  return `<section class="block block-paliers" id="paliers"><h2>Exercice en 3 paliers : ${esc(x.titre)}</h2>
    <p><b>Objectif :</b> ${esc(x.objectif)}</p>
    <div class="paliers" role="tablist" aria-label="Choisis ton palier">
      <button type="button" role="tab" class="chip" aria-selected="true" data-palier="1">Palier 1 · Guidé</button>
      <button type="button" role="tab" class="chip" aria-selected="false" data-palier="2">Palier 2 · Avec indices</button>
      <button type="button" role="tab" class="chip" aria-selected="false" data-palier="3">Palier 3 · Seul</button>
    </div>
    <div class="palier" data-p="1"><p class="small muted">Suis chaque étape. Quand c'est facile, refais l'exercice au palier 2 sur un labo propre.</p>${olist(x.guide)}${check(c.id + "-palier-1", "Palier 1 réussi")}</div>
    <div class="palier" data-p="2" hidden><p class="small muted">Tu as seulement l'objectif. Si tu bloques, dévoile un indice à la fois.</p>
      <ol class="indices">${x.indices.map((h, i) => `<li><button type="button" class="btn btn-sm" data-indice>Voir l'indice ${i + 1}</button><span hidden>${esc(h)}</span></li>`).join("")}</ol>
      ${check(c.id + "-palier-2", "Palier 2 réussi")}</div>
    <div class="palier" data-p="3" hidden><p class="small muted">Aucune aide : comme en entreprise. Vérifie ton résultat avec les commandes ci-dessous.</p>
      ${codeBox(x.verif, "Vérification")}${check(c.id + "-palier-3", "Palier 3 réussi : je sais le faire seul")}</div>
  </section>`;
}
function blocPannes(c, p) {
  return `<section class="block block-pannes" id="pannes"><h2>Labos en panne : trouve et répare</h2>
    <p class="small muted">Crée la panne toi-même, ou mieux : demande à quelqu'un de la créer sans te dire laquelle. Puis diagnostique comme un technicien.</p>
    ${p.pannes.map((x, i) => `<div class="panne"><h3>${esc(x.titre)}</h3>
      <details><summary>Créer la panne (ne regarde pas si quelqu'un le fait pour toi)</summary><p>${esc(x.sabotage)}</p>${codeBox(x.code_sabotage, "Sabotage")}</details>
      <p><b>Ce que tu constates :</b> ${esc(x.symptome)}</p>
      <ol class="indices">${x.indices.map((h, j) => `<li><button type="button" class="btn btn-sm" data-indice>Indice ${j + 1}</button><span hidden>${esc(h)}</span></li>`).join("")}</ol>
      <details><summary>Voir la solution</summary><p>${esc(x.solution)}</p>${codeBox(x.code_solution, "Réparation")}</details>
      ${check(`${c.id}-panne-${i}`, "Panne trouvée et réparée")}</div>`).join("")}
  </section>`;
}
function blocSavoir(c, p) {
  return `<section class="block block-savoir" id="savoir"><h2>Ce que tu dois savoir faire</h2>
    <p class="small muted">Coche chaque point quand tu sais le faire sans regarder le cours.</p>
    ${p.savoir.map((s, i) => check(`${c.id}-savoir-${i}`, s)).join("")}</section>`;
}
function blocSituation(c, p) {
  const s = p.situation;
  return `<section class="block block-situation" id="situation"><h2>Mise en situation professionnelle</h2>
    <div class="ticket"><span class="badge">Ticket</span><p>${esc(s.ticket)}</p></div>
    <p class="small"><b>Contexte :</b> ${esc(s.contexte)}</p>
    <p><b>Ce qu'on attend de toi :</b></p><ul>${s.attendu.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
    <details><summary>Voir le corrigé (après avoir traité le ticket)</summary><ol>${s.corrige.map((a) => `<li>${esc(a)}</li>`).join("")}</ol></details>
    ${check(c.id + "-situation", "Ticket traité")}</section>`;
}
function blocJury(p) {
  return `<section class="block block-jury bloc-detail"><h2>Questions type jury</h2>
    <p class="small muted">Réponds à voix haute, en 1 minute, puis compare avec les éléments de réponse.</p>
    ${p.jury.map((j, i) => `<details class="jury"><summary>${i + 1}. ${esc(j.q)}</summary><p>${esc(j.reponse)}</p></details>`).join("")}</section>`;
}
function outilsModule(c) {
  return `<div class="row outils">
    <button type="button" class="btn btn-sm" data-lecture aria-pressed="${Lecture.get() === "essentiel"}">${Lecture.get() === "essentiel" ? "Lecture : l'essentiel" : "Lecture : en détail"}</button>
    ${Lecteur.ok ? `<button type="button" class="btn btn-sm" data-audio aria-pressed="false"><span aria-hidden="true">🔊</span> <span class="lbl">Écouter le cours</span></button>` : ""}
    ${P(c) ? `<a class="btn btn-sm" href="#/memo/${encodeURIComponent(c.id)}">Fiche mémo à imprimer</a>` : ""}
    ${c.terms && c.terms.length ? `<a class="btn btn-sm" href="#/reviser/${encodeURIComponent(c.id)}">Cartes de révision (${c.terms.length})</a>` : ""}
  </div>`;
}

/* ---- fichiers à télécharger : toutes les commandes du module ---- */
function fichierCommandes(c) {
  const x = c.extra || {}, lab = x.labo || {}, out = [`# ${c.title} — commandes du module`, `# TSSR Formation · ${location.origin}${location.pathname}`, ""];
  const add = (titre, code) => { if (code) out.push(`## ${titre}`, code, ""); };
  (lab.machines || []).forEach((m) => add(`Vérifier ${m.nom}`, m.verification));
  (lab.appareils || []).filter((a) => !/^Desktop|^Onglet/.test(a.base)).forEach((a) => add(`Configuration de base de ${a.nom} (à coller dans la CLI)`, a.base));
  if (lab.verification) add("Vérification du labo", lab.verification.code);
  (x.pratique || []).forEach((p, i) => add(`Pratique ${i + 1} : ${p.consigne}`, p.code));
  (x.travaux || []).forEach((t) => add(`Travail : ${t.titre}`, t.code));
  const p = P(c);
  if (p) { p.erreurs.forEach((e) => add(`Dépannage : ${e.symptome}`, e.code)); add(`Exercice : ${p.paliers.titre}`, p.paliers.verif); }
  return out.join("\n");
}
function telecharger(nom, texte) {
  const url = URL.createObjectURL(new Blob([texte], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---- vues : fiche mémo et révision ---- */
async function viewMemo(id) {
  const c = await Api.chapter(id), p = P(c), x = c.extra || {};
  const cmds = (x.pratique || []).filter((q) => q.code).map((q) => `<li><span class="small">${esc(q.consigne)}</span><pre><code>${esc(q.code)}</code></pre></li>`).join("");
  return `<article class="memo">
    <nav class="crumbs no-print"><a href="#/cours/${encodeURIComponent(c.id)}">← Retour au cours</a> <button type="button" class="btn btn-primary btn-sm" data-print>Imprimer ou enregistrer en PDF</button></nav>
    <p class="small muted">Fiche mémo · ${c.module != null ? "Module " + c.module : "Cours"}</p>
    <h1>${esc(c.title)}</h1><p class="lead">${esc(c.summary)}</p>
    ${p ? `<h2>Je dois savoir</h2><ul>${p.savoir.map((s) => `<li>☐ ${esc(s)}</li>`).join("")}</ul>
    <h2>Les images à retenir</h2><dl class="analogies">${p.analogies.map((a) => `<div><dt>${esc(a.notion)}</dt><dd>${esc(a.image)}</dd></div>`).join("")}</dl>` : ""}
    <h2>L'essentiel du cours</h2><ul>${c.sections.map((s) => `<li><b>${esc(s.title)} :</b> ${esc(splitEssentiel(s.text)[0])}</li>`).join("")}</ul>
    ${cmds ? `<h2>Commandes clés</h2><ul class="memo-cmd">${cmds}</ul>` : ""}
    ${p ? `<h2>Pannes classiques</h2><ul>${p.erreurs.map((e) => `<li><b>${esc(e.symptome)}</b> → ${esc(e.solution)}</li>`).join("")}</ul>` : ""}
    <h2>Vocabulaire</h2><dl class="memo-voc">${c.terms.map((t) => `<div><dt>${esc(t.name)}</dt><dd>${esc(t.simple || "")}</dd></div>`).join("")}</dl>
  </article>`;
}
async function viewReviser(id) {
  let titre = "Toutes tes cartes", back = "#/";
  if (id) { const c = await Api.chapter(id); Cartes.ajouter(c); titre = c.title; back = "#/cours/" + encodeURIComponent(id); }
  const dues = Cartes.dues(id), total = Object.values(Cartes.all()).filter((v) => !id || v.m === id).length;
  if (!dues.length) return `<div class="card empty"><h1>Révision terminée pour aujourd'hui</h1>
    <p>${total} carte${total > 1 ? "s" : ""} suivie${total > 1 ? "s" : ""}. Elles reviendront demain, dans une semaine puis dans un mois, selon tes réponses.</p>
    <p><a class="btn" href="${back}">Retour</a></p></div>`;
  const [slug, v] = dues[0];
  return `<section class="revision"><nav class="crumbs"><a href="${back}">← Retour</a></nav>
    <h1>Cartes de révision</h1><p class="small muted">${esc(titre)} · ${dues.length} carte${dues.length > 1 ? "s" : ""} à revoir aujourd'hui</p>
    <div class="carte" data-slug="${esc(slug)}">
      <p class="carte-q">${esc(v.n)}</p>
      <p class="small muted">Explique cette notion à voix haute, puis retourne la carte.</p>
      <button type="button" class="btn btn-primary" data-retourner>Voir la réponse</button>
      <div class="carte-r" hidden><p>${esc(v.s)}</p><p><a href="#/terme/${encodeURIComponent(slug)}">Fiche complète</a></p>
        <div class="row"><button type="button" class="btn" data-carte="0">À revoir demain</button><button type="button" class="btn btn-primary" data-carte="1">Je savais</button></div></div>
    </div></section>`;
}

function bindPedagogie(main, r) {
  main.querySelectorAll(".anim").forEach((el) => {
    animShow(el, 0);
    let timer = null;
    el.querySelectorAll("[data-anim-act]").forEach((b) => b.addEventListener("click", () => {
      const k = +el.dataset.k, act = b.dataset.animAct;
      if (act === "next") animShow(el, k + 1);
      if (act === "prev") animShow(el, k - 1);
      if (act === "play") {
        if (timer) { clearInterval(timer); timer = null; b.textContent = "▶ Lecture"; return; }
        if (k >= +el.dataset.n) animShow(el, 0);
        b.textContent = "⏸ Pause";
        timer = setInterval(() => {
          const kk = +el.dataset.k + 1; animShow(el, kk);
          if (kk >= +el.dataset.n) { clearInterval(timer); timer = null; b.textContent = "▶ Lecture"; }
        }, 2600);
      }
    }));
  });
  main.querySelectorAll("[data-palier]").forEach((b) => b.addEventListener("click", () => {
    const sec = b.closest(".block-paliers");
    sec.querySelectorAll("[data-palier]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    sec.querySelectorAll(".palier").forEach((x) => (x.hidden = x.dataset.p !== b.dataset.palier));
  }));
  main.querySelectorAll("[data-indice]").forEach((b) => b.addEventListener("click", () => { b.nextElementSibling.hidden = false; b.remove(); }));
  // Test « Es-tu prêt ? »
  const pret = main.querySelector(".block-pret");
  if (pret) {
    const id = r.arg;
    const maj = () => {
      const qs = [...pret.querySelectorAll(".pret-q")], rep = qs.filter((q) => q.dataset.rep);
      if (rep.length < qs.length) return;
      const ok = rep.filter((q) => q.dataset.rep === "ok").length;
      Prog.set(id + "-pret", ok >= 4);
      pret.querySelector(".pret-res").innerHTML = ok >= 4 ? `<b>${ok}/5 : tu es prêt.</b> Lance-toi dans le labo.`
        : `<b>${ok}/5.</b> Revois d'abord les cours indiqués sous les questions ratées, puis reviens.`;
    };
    pret.querySelectorAll(".pret-q").forEach((q) => q.querySelectorAll(".quiz-btn").forEach((b) => b.addEventListener("click", () => {
      if (q.dataset.rep) return;
      const ok = b.dataset.choix === q.dataset.bonne;
      q.dataset.rep = ok ? "ok" : "ko";
      b.classList.add(ok ? "is-ok" : "is-ko"); b.setAttribute("aria-pressed", "true");
      const fb = q.querySelector(".quiz-fb");
      fb.hidden = false;
      fb.innerHTML = ok ? "Bonne réponse." : `Pas tout à fait : la bonne réponse est « ${esc(q.querySelectorAll(".quiz-btn")[+q.dataset.bonne].textContent)} ». <a href="#/cours/${encodeURIComponent(q.dataset.revoir)}">Cours à revoir</a>`;
      maj();
    })));
  }
  // Quiz de fin : mémorise la réussite (au moins 70 %)
  const quizs = [...main.querySelectorAll(".block .quiz[data-quiz]")];
  if (quizs.length && r.name === "cours") {
    quizs.forEach((q) => q.querySelectorAll(".quiz-btn").forEach((b) => b.addEventListener("click", () => {
      if (!q.dataset.rep) q.dataset.rep = b.dataset.choix === q.dataset.bonne ? "ok" : "ko";
      if (quizs.every((x) => x.dataset.rep)) Prog.set(r.arg + "-quiz", quizs.filter((x) => x.dataset.rep === "ok").length / quizs.length >= 0.7);
    })));
  }
  main.querySelector("[data-lecture]")?.addEventListener("click", (e) => {
    Lecture.set(Lecture.get() === "essentiel" ? "detail" : "essentiel");
    e.currentTarget.setAttribute("aria-pressed", String(Lecture.get() === "essentiel"));
    e.currentTarget.textContent = Lecture.get() === "essentiel" ? "Lecture : l'essentiel" : "Lecture : en détail";
  });
  main.querySelector("[data-audio]")?.addEventListener("click", async (e) => {
    const c = await Api.chapter(r.arg); Lecteur.lire(texteAudio(c), e.currentTarget);
  });
  main.querySelector("[data-download]")?.addEventListener("click", async () => {
    const c = await Api.chapter(r.arg); telecharger(`${c.id}-commandes.txt`, fichierCommandes(c));
  });
  main.querySelector("[data-print]")?.addEventListener("click", () => window.print());
  main.querySelector("[data-retourner]")?.addEventListener("click", (e) => { e.currentTarget.hidden = true; main.querySelector(".carte-r").hidden = false; main.querySelector("[data-carte='1']").focus(); });
  main.querySelectorAll("[data-carte]").forEach((b) => b.addEventListener("click", () => {
    Cartes.repondre(main.querySelector(".carte").dataset.slug, b.dataset.carte === "1"); render({ keepFocus: true });
  }));
  // progression : met à jour la barre du module sans recharger
  main.querySelectorAll("[data-prog]").forEach((cb) => cb.addEventListener("change", majProg));
  majProg();
}
async function majProg() {
  const bar = $("#main .chapter-prog");
  if (!bar) return;
  const c = await Api.chapter(parseRoute().arg);
  bar.innerHTML = progBar(progPct(c), "Progression dans ce module");
}
if (typeof speechSynthesis !== "undefined") window.addEventListener("hashchange", () => speechSynthesis.cancel());

/* ================================================================== fiches visuelles */
const FV = { W: 1080, font: "Segoe UI, Roboto, Helvetica, Arial, sans-serif", mono: "Consolas, Menlo, monospace", ink: "#111827", muted: "#4b5563" };
const xesc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function fvWrap(text, max, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean), lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (maxLines && lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…"; }
  return lines;
}
const fvText = (x, y, lines, o = {}) => {
  const size = o.size || 18, lh = o.lh || Math.round(size * 1.3);
  return `<text x="${x}" y="${y}" font-family="${o.mono ? FV.mono : FV.font}" font-size="${size}" font-weight="${o.weight || 400}" fill="${o.fill || FV.ink}" text-anchor="${o.anchor || "start"}">${
    [].concat(lines).map((l, i) => `<tspan x="${x}" dy="${i ? lh : 0}">${xesc(l)}</tspan>`).join("")}</text>`;
};
function fvCadre(titre, sousTitre, couleur, corps, hCorps, cours) {
  const W = FV.W, H = 150 + hCorps + 70;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${xesc(titre)}">
    <style>.sch-node rect,.sch-node ellipse{fill:#f3f4f6;stroke:#111827;stroke-width:1.2}.sch-fw rect,.sch-pt-router rect{fill:#dcfce7;stroke:#15803d}
    .sch-winsrv rect,.sch-debian rect,.sch-proxmox rect,.sch-pt-server rect{fill:#fffbeb;stroke:#b45309;stroke-width:1.6}.sch-cloud ellipse{fill:#fff;stroke-dasharray:4 3}
    .sch-t1{font:700 13px ${FV.font};fill:#111827}.sch-t2{font:12px ${FV.mono};fill:#4b5563}.sch-line{stroke:#6b7280;stroke-width:1.6}.sch-line.dash{stroke-dasharray:5 4}.sch-bus{stroke:${couleur};stroke-width:4;stroke-linecap:round}</style>
    <rect width="${W}" height="${H}" fill="#ffffff"/>
    <rect x="16" y="16" width="${W - 32}" height="120" rx="22" fill="${couleur}"/>
    ${fvText(W / 2, 72, titre, { size: 42, weight: 800, fill: "#ffffff", anchor: "middle" })}
    ${fvText(W / 2, 112, sousTitre, { size: 22, fill: "#ffffff", anchor: "middle" })}
    <g transform="translate(0,150)">${corps}</g>
    <line x1="140" y1="${H - 44}" x2="${W - 140}" y2="${H - 44}" stroke="${couleur}" stroke-width="2" opacity=".5"/>
    ${fvText(W / 2, H - 16, "TSSR Formation · " + cours, { size: 17, fill: FV.muted, anchor: "middle" })}
  </svg>`;
}
/* Grille de cartes : titre (t), valeur (v), description (d) */
function fvCartes(cartes, couleur) {
  const cols = cartes.length >= 9 ? 3 : 2, gap = 16, x0 = 30, w = (FV.W - 2 * x0 - gap * (cols - 1)) / cols;
  const cw = Math.floor(w / (cols === 3 ? 10.5 : 10));
  const prep = cartes.map((c) => ({ t: fvWrap(c.t, cw - 2, 2), v: fvWrap(c.v, cw, 2), d: fvWrap(c.d, cw + 4, 3) }));
  let y = 10, out = "";
  for (let i = 0; i < prep.length; i += cols) {
    const row = prep.slice(i, i + cols);
    const h = Math.max(...row.map((p) => 24 + p.t.length * 28 + p.v.length * 24 + p.d.length * 22 + 14));
    row.forEach((p, j) => {
      const x = x0 + j * (w + gap);
      out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${couleur}" fill-opacity=".07" stroke="${couleur}" stroke-opacity=".35"/>
        <rect x="${x}" y="${y}" width="8" height="${h}" rx="4" fill="${couleur}"/>
        ${fvText(x + 22, y + 32, p.t, { size: 24, weight: 800, fill: couleur })}
        ${fvText(x + 22, y + 32 + p.t.length * 28, p.v, { size: 19, weight: 700, lh: 24 })}
        ${fvText(x + 22, y + 32 + p.t.length * 28 + p.v.length * 24, p.d, { size: 17, fill: FV.muted, lh: 22 })}`;
    });
    y += h + gap;
  }
  return { svg: out, h: y };
}
function fvTableau(colonnes, lignes, couleur) {
  const x0 = 30, W = FV.W - 60, n = colonnes.length;
  const poids = colonnes.map((c, i) => Math.max(c.length, ...lignes.map((l) => String(l[i]).length)) + 4);
  const tot = poids.reduce((a, b) => a + b, 0), larg = poids.map((p) => W * p / tot);
  const xs = larg.map((_, i) => x0 + larg.slice(0, i).reduce((a, b) => a + b, 0));
  let y = 10, out = `<rect x="${x0}" y="${y}" width="${W}" height="50" rx="12" fill="${couleur}"/>`;
  colonnes.forEach((c, i) => { out += fvText(xs[i] + 14, y + 32, c, { size: 19, weight: 700, fill: "#fff" }); });
  y += 56;
  lignes.forEach((l, k) => {
    const cells = l.map((v, i) => fvWrap(v, Math.floor(larg[i] / 10.5), 3));
    const h = 18 + Math.max(...cells.map((c) => c.length)) * 24;
    out += `<rect x="${x0}" y="${y}" width="${W}" height="${h}" rx="8" fill="${couleur}" fill-opacity="${k % 2 ? ".04" : ".11"}"/>`;
    cells.forEach((c, i) => { out += fvText(xs[i] + 14, y + 29, c, { size: 18, weight: i ? 400 : 700, fill: i ? FV.ink : couleur, lh: 24 }); });
    y += h + 4;
  });
  return { svg: out, h: y + 6 };
}
function fvNote(note, y, couleur) {
  if (!note) return { svg: "", h: 0 };
  const lines = fvWrap(note, 82);
  const h = 30 + lines.length * 26;
  return { svg: `<rect x="30" y="${y}" width="${FV.W - 60}" height="${h}" rx="${h / 2 > 30 ? 18 : h / 2}" fill="#0f172a"/>
    <circle cx="64" cy="${y + h / 2}" r="16" fill="${couleur}"/>${fvText(64, y + h / 2 + 7, "i", { size: 20, weight: 800, fill: "#fff", anchor: "middle" })}
    ${fvText(96, y + 32, lines, { size: 19, weight: 600, fill: "#ffffff", lh: 26 })}`, h: h + 10 };
}
function fvReference(r, cours) {
  const b = r.type === "tableau" ? fvTableau(r.colonnes, r.lignes, r.couleur) : fvCartes(r.cartes, r.couleur);
  const n = fvNote(r.note, b.h, r.couleur);
  return fvCadre(r.titre, r.sous_titre, r.couleur, b.svg + n.svg, b.h + n.h, cours);
}
function fvCommandes(c) {
  const cmds = ((c.extra || {}).fiches || {}).commandes || [], couleur = "#1e3a8a";
  const cols = 2, gap = 16, w = (FV.W - 60 - gap) / cols, cw = Math.floor(w / 10.5);
  let y = 10, out = "";
  for (let i = 0; i < cmds.length; i += cols) {
    const row = cmds.slice(i, i + cols).map((m) => ({ m, d: fvWrap(m.desc, cw, 2), ex: fvWrap(m.ex, Math.floor((w - 60) / 10), 2) }));
    const h = Math.max(...row.map((p) => 64 + p.d.length * 22 + p.ex.length * 22 + 26));
    row.forEach((p, j) => {
      const x = 30 + j * (w + gap), k = i + j + 1;
      out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="#f8fafc" stroke="#cbd5e1"/>
        <circle cx="${x + 34}" cy="${y + 36}" r="20" fill="${["#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c", "#0891b2"][k % 6]}"/>
        ${fvText(x + 34, y + 43, String(k), { size: 20, weight: 800, fill: "#fff", anchor: "middle" })}
        ${fvText(x + 66, y + 44, p.m.cmd, { size: 24, weight: 800, fill: couleur, mono: true })}
        ${fvText(x + 20, y + 76, p.d, { size: 17, fill: FV.muted, lh: 22 })}
        <rect x="${x + 16}" y="${y + h - 26 - p.ex.length * 22}" width="${w - 32}" height="${p.ex.length * 22 + 14}" rx="8" fill="#0f172a"/>
        ${fvText(x + 28, y + h - 26 - p.ex.length * 22 + 22, p.ex.map((l, q) => (q ? "  " : "$ ") + l), { size: 16, fill: "#e2e8f0", mono: true, lh: 22 })}`;
    });
    y += h + gap;
  }
  return fvCadre("Les commandes clés", c.title, couleur, out, y, c.title);
}
function fvSigles(c) {
  const t = c.terms.filter((x) => x.acronym).slice(0, 12);
  const g = fvCartes(t.map((x) => ({ t: x.acronym, v: x.name, d: (x.simple || "").length > 110 ? x.simple.slice(0, 107) + "…" : x.simple })), "#0f766e");
  return fvCadre("Les sigles du cours", "Le nom complet et ce que ça veut dire", "#0f766e", g.svg, g.h, c.title);
}
function fvInfra(c) {
  const lab = (c.extra || {}).labo; if (!lab) return "";
  const sch = labSchema(lab).match(/<svg viewBox="0 0 (\d+) (\d+)"[^>]*>([\s\S]*)<\/svg>/);
  if (!sch) return "";
  const [, sw, sh, inner] = sch, scale = (FV.W - 60) / +sw, h = +sh * scale;
  let out = `<g transform="translate(30,0) scale(${scale})">${inner}</g>`;
  const rows = (lab.machines || []).map((m) => [m.nom, m.titre, m.ip, m.segment]).concat((lab.appareils || []).map((a) => [a.nom, a.titre, "", ""]));
  const tb = fvTableau(["Machine", "Système / appareil", "Adresse", "Réseau"].slice(0, lab.machines ? 4 : 2), rows.map((r) => r.slice(0, lab.machines ? 4 : 2)), "#166534");
  out += `<g transform="translate(0,${h + 10})">${tb.svg}</g>`;
  const n = fvNote("Objectif : " + lab.objectif, h + 10 + tb.h, "#166534");
  return fvCadre("L'infrastructure du labo", lab.outil + " · " + lab.duree, "#166534", out + n.svg, h + 10 + tb.h + n.h, c.title);
}
function fvLecon(c) {
  const p = P(c), x = c.extra || {}, couleur = "#1e40af";
  const boites = [{ t: "C'est quoi ?", l: [c.summary] }];
  c.sections.slice(0, 6).forEach((s) => boites.push({ t: s.title, l: [splitEssentiel(s.text)[0]] }));
  const cm = ((x.fiches || {}).commandes || []).slice(0, 4);
  if (cm.length) boites.push({ t: "Commandes", l: cm.map((m) => "✓ " + m.ex), mono: true });
  if (p) boites.push({ t: "Bonnes pratiques", l: p.savoir.slice(0, 5).map((s) => "✓ " + s.replace(/^Je sais /, "")) });
  const q = (x.quiz || [])[0];
  if (q) boites.push({ t: "Quiz", l: [q.q, ...q.choix.map((ch, i) => `${"ABC"[i]}. ${ch}`)], rep: `Réponse : ${"ABC"[q.bonne]}` });
  if (c.objectifs && c.objectifs.length) boites.push({ t: "Résumé", l: c.objectifs.map((o) => "✓ " + o) });
  const w = (FV.W - 60 - 18) / 2, cw = Math.floor(w / 10), colY = [10, 10];
  let out = "";
  boites.forEach((b, i) => {
    const lignes = b.l.flatMap((l) => fvWrap(l, b.mono ? cw - 4 : cw, 4));
    const h = 64 + lignes.length * 24 + (b.rep ? 26 : 0) + 10;
    const col = colY[0] <= colY[1] ? 0 : 1, X = 30 + col * (w + 18), Y = colY[col];
    const label = `${i + 1}. ${b.t.length > 34 ? b.t.slice(0, 33) + "…" : b.t}`;
    out += `<rect x="${X}" y="${Y}" width="${w}" height="${h}" rx="16" fill="#ffffff" stroke="${couleur}" stroke-width="2"/>
      <rect x="${X + 14}" y="${Y + 12}" width="${Math.min(w - 28, 30 + label.length * 12.5)}" height="38" rx="12" fill="${couleur}" fill-opacity=".1" stroke="${couleur}" stroke-opacity=".4"/>
      ${fvText(X + 28, Y + 38, label, { size: 20, weight: 800, fill: couleur })}
      ${fvText(X + 22, Y + 78, lignes, { size: 17, lh: 24, mono: !!b.mono })}
      ${b.rep ? fvText(X + w - 22, Y + h - 14, b.rep, { size: 15, weight: 700, fill: "#15803d", anchor: "end" }) : ""}`;
    colY[col] += h + 16;
  });
  return fvCadre(c.module != null ? `Module ${c.module} : l'essentiel` : "L'essentiel du cours", c.title, couleur, out, Math.max(...colY), c.title);
}
function fichesDe(c) {
  const f = (c.extra || {}).fiches || {}, l = [{ id: "lecon", nom: "La leçon", make: () => fvLecon(c) }];
  if ((c.extra || {}).labo) l.push({ id: "infra", nom: "Le labo", make: () => fvInfra(c) });
  if ((f.commandes || []).length >= 3) l.push({ id: "commandes", nom: "Commandes", make: () => fvCommandes(c) });
  if (c.terms.filter((x) => x.acronym).length >= 4) l.push({ id: "sigles", nom: "Sigles", make: () => fvSigles(c) });
  (f.references || []).forEach((r) => l.push({ id: r.id, nom: r.titre, make: () => fvReference(r, c.title) }));
  return l;
}
function fichesBlock(c) {
  const l = fichesDe(c);
  return `<section class="block block-fiches" id="fiches" tabindex="-1"><h2><span aria-hidden="true">🖼️</span> Fiches visuelles</h2>
    <p class="small muted">Des fiches à regarder, à enregistrer dans ta galerie ou à imprimer. Choisis une fiche :</p>
    <div class="chips fiche-chips" role="tablist" aria-label="Fiches visuelles">${l.map((f, i) => `<button type="button" role="tab" class="chip" data-fiche="${esc(f.id)}" aria-selected="${i === 0}">${esc(f.nom)}</button>`).join("")}</div>
    <figure class="fiche-vue" aria-live="polite"></figure>
    <p class="row"><button type="button" class="btn btn-primary btn-sm" data-fiche-png>Télécharger l'image (PNG)</button></p>
  </section>`;
}
function fichesButton(c) {
  return `<button type="button" class="btn btn-fiches" data-goto="fiches" aria-label="Aller aux fiches visuelles du cours"><span aria-hidden="true">🖼️</span> Fiches · ${fichesDe(c).length}</button>`;
}
async function svgVersPng(svg, nom) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement("canvas"); cv.width = img.naturalWidth * 2; cv.height = img.naturalHeight * 2;
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/png"));
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  } finally { URL.revokeObjectURL(url); }
}
async function bindFiches(main, r) {
  const sec = main.querySelector(".block-fiches"); if (!sec) return;
  const c = await Api.chapter(r.arg), l = fichesDe(c), vue = sec.querySelector(".fiche-vue");
  let cur = l[0];
  const show = (f) => {
    cur = f;
    sec.querySelectorAll("[data-fiche]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.fiche === f.id)));
    vue.innerHTML = f.make(); vue.dataset.vue = f.id;
  };
  sec.querySelectorAll("[data-fiche]").forEach((b) => b.addEventListener("click", () => show(l.find((f) => f.id === b.dataset.fiche))));
  sec.querySelector("[data-fiche-png]").addEventListener("click", () => svgVersPng(cur.make(), `${c.id}-${cur.id}.png`));
  show(cur);
}

function moduleLab(c) {
  const lab = (c.extra || {}).labo;
  if (!lab) return "";
  const pre = (S().parcours || {}).prerequis || {};
  let n = 0;
  const step = (title, body) => `<div class="lab-step"><h3><span class="lab-n">${++n}</span>${esc(title)}</h3>${body}</div>`;
  const prereq = [].concat(lab.outil.includes("VMware") ? pre.vmware || [] : [], lab.outil.includes("Packet") ? pre["packet-tracer"] || [] : []);
  let body = `<details class="lab-pre"><summary>Ce qu'il te faut avant de commencer</summary><ul>${prereq.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`;
  if (lab.segments) body += step("Crée le réseau virtuel", lab.segments.map((sg) => `<p><b>${esc(sg.nom)}</b> – ${esc(sg.reseau)}</p>${olist(sg.etapes, sg.pourquoi)}`).join("") + `<p class="small muted">${esc(lab.nat || "")}</p>`);
  if (lab.machines) body += step(`Crée et installe les ${lab.machines.length} machines virtuelles`, `<p class="small muted">Crée-les dans cet ordre : le pare-feu d'abord, puis les serveurs, puis les postes.</p>` +
    lab.machines.map((m, i) => `<details class="machine-d" ${i === 0 ? "open" : ""}><summary><b>${esc(m.nom)}</b> · ${esc(m.titre)}</summary>
      ${m.notes ? `<p class="info small">${esc(m.notes)}</p>` : ""}
      ${table(["Réglage", "Valeur"], m.reglages)}
      <h4>Créer la VM</h4>${olist(m.creation, (m.pourquoi || {}).creation)}
      <h4>Installer le système</h4>${olist(m.installation, (m.pourquoi || {}).installation)}
      ${m.configuration && m.configuration.length ? `<h4>Configurer</h4>${olist(m.configuration, (m.pourquoi || {}).configuration)}` : ""}
      ${codeBox(m.verification, "Vérifier " + m.nom)}
      ${check(`${c.id}-vm-${m.nom}`, m.nom + " est prête")}</details>`).join(""));
  if (lab.appareils) body += step("Place les appareils", `<p>Nouveau fichier Packet Tracer : <b>${esc(lab.fichier || "")}</b></p>` + table(["Nom", "Appareil", "Où le trouver"], lab.appareils.map((a) => [a.nom, a.titre, a.emplacement])) +
    `<p class="small">Renomme chaque appareil (clic sur l'appareil > onglet Config > Display Name) avec le nom du tableau.</p>`);
  if (lab.cablage) body += step("Câble les appareils", `<p class="small">Outil « Connections » (éclair), choisis le type de câble indiqué puis les ports.</p>` + table(["Depuis", "Vers", "Câble"], lab.cablage));
  if (lab.adressage) body += step("Note le plan d'adressage", table(["Élément", "Adresse", "Remarque"], lab.adressage));
  if (lab.appareils) body += step("Applique la configuration de base", lab.appareils.filter((a) => !/^Desktop|^Onglet/.test(a.base)).map((a) =>
    `<details class="machine-d"><summary><b>${esc(a.nom)}</b> · ${esc(a.titre)}</summary>${codeBox(a.base, "CLI de " + a.nom)}${why(a.pourquoi)}</details>`).join("") +
    `<p class="small">PC et serveurs : ${esc((lab.appareils.find((a) => a.base.startsWith("Desktop")) || {}).base || "Desktop > IP Configuration")}.</p>`);
  if (lab.module && lab.module.length) body += step("Prépare ce module", olist(lab.module, lab.module_pourquoi));
  body += step("Vérifie que tout fonctionne", `<p>${esc(lab.verification.text)}</p>${codeBox(lab.verification.code, "Vérification")}`);
  body += step("Sauvegarde le point de départ", `<p>${lab.outil.includes("Packet") && !lab.outil.includes("VMware") ? "" : "Prends un snapshot de chaque VM nommé "}<b>${esc(lab.snapshot)}</b> : tu pourras revenir à ce labo propre à tout moment.</p>`);
  return `<section class="block block-labo" id="labo">
    <h2><span class="step step-0">0</span>Avant le cours : crée ton labo</h2>
    <div class="row"><span class="badge badge-tool">${esc(lab.outil)}</span><span class="badge">Durée : ${esc(lab.duree)}</span></div>
    <p><b>Objectif :</b> ${esc(lab.objectif)}</p>
    <p class="small muted">Ce labo se construit entièrement à partir de zéro : tu n'as besoin d'aucun module précédent.</p>
    ${labSchema(lab)}
    ${body}
    <p class="row"><button type="button" class="btn btn-sm" data-download>Télécharger toutes les commandes du module (.txt)</button>
      ${lab.outil.includes("Packet") ? `<span class="small muted">Le fichier .pkt ne peut être créé que dans Packet Tracer : les configurations de départ du fichier sont prêtes à coller dans la CLI de chaque appareil.</span>` : ""}</p>
    ${check(c.id + "-labo", "Mon labo est prêt, je peux commencer le cours")}
  </section>`;
}

function videoCard(v) {
  const thumb = `https://i.ytimg.com/vi/${encodeURIComponent(v.miniature)}/hqdefault.jpg`;
  const watch = v.playlist ? `https://www.youtube.com/playlist?list=${encodeURIComponent(v.id)}` : `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`;
  const ext = (url, txt) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${txt}</a>`;
  return `<figure class="video-card">
    <button type="button" class="video-play" data-video="${esc(v.id)}" data-playlist="${v.playlist ? 1 : 0}" aria-label="Lire la vidéo : ${esc(v.titre)}">
      <img src="${thumb}" alt="" loading="lazy" width="480" height="360"><span class="video-btn" aria-hidden="true">▶</span>
    </button>
    <figcaption>${v.partie ? `<button type="button" class="vid-partie" data-goto="partie-${v.partie.num}">📍 Partie ${v.partie.num} : ${esc(v.partie.titre)}</button>` : ""}<b>${esc(v.titre)}</b>
      <span class="small">${esc(v.chaine)} <span class="badge badge-lang">${esc(v.langue)}</span></span>
      <span class="small video-links">${ext(v.abonnement, "S'abonner à la chaîne")} · ${ext(watch, "Voir sur YouTube")}${v.site ? " · " + ext(v.site, "Site de l'auteur") : ""}</span>
    </figcaption></figure>`;
}

function videosBlock(c) {
  const v = (c.extra || {}).videos;
  if (!v) return "";
  const grid = (list) => `<div class="video-grid">${list.map(videoCard).join("")}</div>`;
  return `<section class="block block-videos" id="videos-cours" tabindex="-1"><h2><span class="yt-logo" aria-hidden="true">▶</span> Vidéos d'explication du cours</h2>
    <p class="small muted">Des vidéos choisies pour ce cours uniquement, de créateurs reconnus. Regarde-les ici même et soutiens-les en t'abonnant à leur chaîne.</p>
    ${grid(v.cours)}
    ${v.installation && v.installation.length ? `<details class="video-install"><summary>Revoir comment installer les machines (${v.installation.length} vidéo${v.installation.length > 1 ? "s" : ""})</summary>${grid(v.installation)}</details>` : ""}
  </section>`;
}

function videoButton(c) {
  const v = (c.extra || {}).videos;
  if (!v || !v.cours || !v.cours.length) return "";
  return `<button type="button" class="btn btn-yt" data-goto="videos-cours" aria-label="Aller aux vidéos YouTube du cours"><span class="yt-logo" aria-hidden="true">▶</span> YouTube · ${v.cours.length} vidéos</button>`;
}

document.addEventListener("click", (e) => {
  const g = e.target.closest && e.target.closest("[data-goto]");
  if (!g) return;
  const t = document.getElementById(g.dataset.goto);
  if (t) { t.scrollIntoView({ behavior: "smooth", block: "start" }); t.focus({ preventScroll: true }); }
});

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".video-play");
  if (!b) return;
  const id = encodeURIComponent(b.dataset.video);
  const src = b.dataset.playlist === "1" ? `https://www.youtube-nocookie.com/embed/videoseries?list=${id}&autoplay=1`
    : `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
  const f = document.createElement("iframe");
  f.src = src; f.title = b.getAttribute("aria-label"); f.loading = "lazy";
  f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
  f.allowFullscreen = true; f.className = "video-frame";
  b.replaceWith(f);
});

function moduleExtras(c) {
  const x = c.extra || {};
  let html = "";
  if (x.approfondissement && x.approfondissement.length) html += `<section class="block bloc-detail"><h2>Pour aller plus loin</h2>
    ${x.approfondissement.map((a) => `<h3>${esc(a.titre)}</h3><p>${esc(a.texte)}</p>`).join("")}</section>`;
  if (x.travaux && x.travaux.length) html += `<section class="block"><h2>Travaux supplémentaires</h2>
    ${x.travaux.map((t, i) => `<div class="travail"><div class="row"><b>${esc(t.titre)}</b><span class="badge">${esc(t.niveau)}</span></div>
      <p>${esc(t.consigne)}</p>${codeBox(t.code)}<p class="small"><b>Résultat attendu :</b> ${esc(t.attendu)}</p>
      ${check(`${c.id}-travail-${i}`, "Travail réalisé")}</div>`).join("")}</section>`;
  if (x.quiz && x.quiz.length) html += `<section class="block"><h2>Quiz de révision</h2>
    ${x.quiz.map((q, i) => `<div class="quiz" data-quiz="${i}" data-bonne="${q.bonne}"><p><b>${i + 1}. ${esc(q.q)}</b></p>
      <div class="quiz-choix">${Pratique.shuffle(q.choix.map((ch, j) => [ch, j])).map(([ch, j]) => `<button type="button" class="btn quiz-btn" data-choix="${j}">${esc(ch)}</button>`).join("")}</div>
      <p class="quiz-fb small" role="status" hidden data-expl="${esc(q.explication)}"></p></div>`).join("")}</section>`;
  if (x.sources && x.sources.length) html += `<section class="block bloc-detail"><h2>Sources officielles</h2><ul>
    ${x.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}</a></li>`).join("")}</ul></section>`;
  return html;
}

async function viewChapter(id) {
  const c = await Api.chapter(id);
  const ref = S().referentiel || { cp: {} };
  const cp = ref.cp[String(c.cp)];
  const isModule = c.module != null;
  const riche = isModule || !!(c.extra && c.extra.labo); // cours avec labo complet
  const par = S().parcours;
  const per = isModule && par ? par.parties.find((p) => p.modules.includes(c.id)) : null;
  const navLink = (x, label) => x ? `<a class="btn" href="#/cours/${encodeURIComponent(x.id)}">${label}<span class="small muted"> ${esc(x.title)}</span></a>` : "<span></span>";
  return `
  <article class="chapter">
    <nav class="crumbs" aria-label="Fil d'Ariane"><a href="#/cours">← Tous les cours</a></nav>
    <div class="row">${isModule ? `<span class="badge badge-cp">Module ${c.module}</span>` : ""}${cp ? `<span class="badge badge-cp">CP ${c.cp}</span>` : ""}${domBadge(c.domain)}${!isModule && c.demo ? '<span class="badge badge-demo">Chapitre de démonstration</span>' : ""}${videoButton(c)}${fichesButton(c)}</div>
    <h1>${esc(c.title)}</h1>
    ${P(c) ? `<div class="row chapter-prog-row"><span class="small">Ta progression</span><span class="chapter-prog">${progBar(progPct(c), "Progression dans ce module")}</span></div>` : ""}
    ${Academy.notebook(c)}
    ${Academy.levels(c)}
    ${outilsModule(c)}
    ${per ? `<p class="small muted">Partie ${per.num} : ${esc(per.titre)}</p>` : ""}
    ${cp ? `<p class="small muted">Compétence : ${esc(cp.titre)}</p>` : ""}
    <p class="lead">${esc(c.summary)}</p>
    ${c.objectifs && c.objectifs.length ? `<section class="block block-obj"><h2>Objectifs</h2><ul>${c.objectifs.map((o) => `<li>${esc(o)}</li>`).join("")}</ul></section>` : ""}
    ${blocProgrammes(c)}
    ${P(c) ? blocPret(c, P(c)) : ""}
    ${riche ? moduleLab(c) : ""}
    ${P(c) ? blocErreurs(P(c)) : ""}
    ${videosBlock(c)}
    ${fichesBlock(c)}
    ${P(c) ? blocAnalogies(P(c)) + blocAnimations(P(c)) : ""}
    ${c.sections.map((s, i) => {
      const pr = riche && c.extra && c.extra.pratique ? c.extra.pratique[i] : null;
      const [ess, det] = splitEssentiel(s.text);
      const vids = (((c.extra || {}).videos || {}).cours || []).filter((v) => v.partie && v.partie.num === i + 1);
      return `<section class="${pr ? "objectif" : ""}" id="partie-${i + 1}" tabindex="-1"><h2><span class="step">${i + 1}</span>${esc(s.title)}</h2>
      ${pr ? `<h3 class="part">Théorie</h3>` : ""}<p${s.cours ? ` class="cours-bref"` : ""}>${s.cours ? `<b>En bref :</b> ` : ""}<span class="ess">${linkTerms(ess, c.terms)}</span>${det ? ` <span class="det">${linkTerms(det, c.terms)}</span>` : ""}</p>${s.cours ? coursHtml(s.cours, c.terms) : `<div class="det">${codeBox(s.code)}</div>`}
      ${vids.length ? `<p class="small"><button type="button" class="vid-partie" data-goto="videos-cours">🎬 Vidéo conseillée pour cette partie : ${esc(vids.map((v) => v.titre).join(" · "))}</button></p>` : ""}
      ${pr ? `<div class="pratique"><h3 class="part">Pratique</h3><p>${linkTerms(pr.consigne,c.terms)}</p>${pr.pourquoi ? `<p class="small why"><b>Pourquoi cet exercice ?</b> ${esc(pr.pourquoi)}</p>` : ""}${codeBox(pr.code, "Dans ton labo")}
        <p class="small"><b>Résultat attendu :</b> ${linkTerms(pr.attendu,c.terms)}</p>${check(`${c.id}-pratique-${i}`, "Exercice réalisé")}</div>` : ""}
      </section>`; }).join("")}
    ${P(c) ? blocPaliers(c, P(c)) + blocPannes(c, P(c)) : ""}
    ${moduleExtras(c)}${isModule ? "" : Academy.review(c)}
    ${P(c) ? blocSituation(c, P(c)) + blocJury(P(c)) + blocSavoir(c, P(c)) : ""}
    <section class="block"><h2>Définitions utiles pour ce chapitre (${c.terms.length})</h2>
      <div class="links">${c.terms.map((t) => `<a href="#/terme/${encodeURIComponent(t.slug)}">${esc(t.name)}</a>`).join("")}</div>
    </section>
    ${c.approfondir && c.approfondir.length ? `<section class="block"><h2>Pour approfondir</h2><div class="links">${c.approfondir.map((x) => `<a href="#/cours/${encodeURIComponent(x.id)}">${esc(x.title)}</a>`).join("")}</div></section>` : ""}
    <nav class="chap-nav" aria-label="Chapitres précédent et suivant">${navLink(c.prev, "← Précédent")}${navLink(c.next, "Suivant →")}</nav>
  </article>`;
}

function articleHtml(a) {
  const vd = (S().veille_domains || {})[a.domain] || a.domain;
  return `<article class="article">
    <div class="row small">
      <span class="badge">${esc(vd)}</span>
      ${a.demo ? '<span class="badge badge-demo">Article de démonstration</span>' : ""}
      <span class="muted">${esc(a.source_name || "Source")} · ${a.published ? `<time datetime="${new Date(a.published * 1000).toISOString()}">${fmtDate(a.published)}</time>` : "Date indisponible"}</span>
    </div>
    <h3><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)}<span class="sr-only"> (ouvre la source dans un nouvel onglet)</span></a></h3>
    ${a.summary_fr ? `<p>${esc(a.summary_fr)}</p>` : `<p class="muted small">Résumé en français indisponible pour cette source : consultez l'article d'origine.</p>`}
    ${a.tssr_note ? `<p class="tssr"><b>Utile pour un TSSR :</b> ${esc(a.tssr_note)} <span class="muted small">(note générée automatiquement)</span></p>` : ""}
  </article>`;
}

async function viewVeille(params) {
  const dom = params.get("dom") || "", order = params.get("order") || "desc";
  const v = await Api.veille({ dom, order });
  const vds = S().veille_domains || {};
  const chips = [["", "Tout"]].concat(Object.entries(vds)).map(([k, l]) =>
    `<button type="button" class="chip" data-vdom="${k}" aria-pressed="${dom === k}">${esc(l)}</button>`).join("");
  const errors = (v.sources || []).filter((s) => s.status === "erreur");
  const srcs = (v.sources || []).map((s) => `<div class="source">
      <span class="badge ${s.status === "ok" ? "badge-ok" : s.status === "erreur" ? "badge-err" : ""}">${s.status === "ok" ? "Disponible" : s.status === "erreur" ? "Indisponible" : "Jamais actualisée"}</span>
      <a href="${esc(s.home || "#")}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>
      <span class="muted small">${s.status === "ok" ? s.last_count + " article(s)" : esc(s.error || "")}</span>
    </div>`).join("");
  return `
  <h1>Veille technologique</h1>
  <div class="veille-tools">
    <p class="muted small" style="margin:0" role="status" id="veille-status">
      Dernière actualisation : <b>${v.last_refresh ? fmtDate(+v.last_refresh, true) : "jamais"}</b>
    </p>
    <div class="row">
      <label class="small" for="order">Tri</label>
      <select id="order"><option value="desc" ${order === "desc" ? "selected" : ""}>Plus récent d'abord</option>
        <option value="asc" ${order === "asc" ? "selected" : ""}>Plus ancien d'abord</option></select>
      ${Api.mode === "autonome" ? "" : `<button class="btn btn-primary" type="button" id="refresh">Actualiser</button>`}
    </div>
  </div>
  ${Api.mode === "autonome" ? (v.showing_demo ? `<p class="info">Aucun article réel n'a encore été récupéré : les articles affichés sont des exemples de démonstration.</p>`
     : `<p class="muted small">La veille est actualisée automatiquement plusieurs fois par jour.</p>`) : ""}
  ${errors.length ? `<div class="alert" role="alert"><b>${errors.length} source${errors.length > 1 ? "s" : ""} indisponible${errors.length > 1 ? "s" : ""}</b> lors de la dernière actualisation : ${errors.map((e) => esc(e.name)).join(", ")}. Les articles déjà récupérés restent affichés.</div>` : ""}
  ${v.showing_demo && Api.mode !== "autonome" ? `<p class="info">Aucun article réel n'a encore été récupéré : les articles ci-dessous sont des <b>exemples de démonstration</b>. Cliquez sur « Actualiser ».</p>` : ""}
  <div class="chips" role="group" aria-label="Filtrer la veille par domaine">${chips}</div>
  <p class="muted small">${v.total} article${v.total > 1 ? "s" : ""}</p>
  <div class="grid">${v.items.map(articleHtml).join("") || `<div class="card empty" role="status"><h2>Aucun article</h2><p>Aucun article dans ce domaine pour le moment.</p></div>`}</div>
  ${srcs ? `<details class="card" style="margin-top:18px"><summary><b>État des sources</b></summary><div class="sources">${srcs}</div></details>` : ""}`;
}

/* ------------------------------------------------------------------ interactions */
function go(hash, replace) {
  if (replace) { history.replaceState(null, "", hash); render({ keepSearch: true, keepFocus: true }); }
  else location.hash = hash;
}
function bindView(r) {
  const main = $("#main");
  if (r.name === "dictionnaire") {
    const st = dictState(r.params);
    sessionStorage.setItem("tssr-last-dict", location.hash || "#/dictionnaire");
    main.querySelectorAll("[data-dom]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.dom, d = st.d.includes(k) ? st.d.filter((x) => x !== k) : st.d.concat(k);
      go(dictHash(Object.assign({}, st, { d, p: 1 })));
    }));
    main.querySelectorAll("[data-letter]").forEach((b) => b.addEventListener("click", () => {
      const L = b.dataset.letter;
      go(dictHash(Object.assign({}, st, { l: st.l === L ? "" : L, p: 1 })));
    }));
    main.querySelector('[data-action="reset"]')?.addEventListener("click", () => go("#/dictionnaire"));
    main.querySelector('[data-action="clear-filters"]')?.addEventListener("click", () => go(dictHash({ q: st.q })));
  }
  if (r.name === "accueil") {
    $("#hero-search")?.addEventListener("submit", (e) => { e.preventDefault(); go(dictHash({ q: $("#hq").value.trim() })); });
  }
  if (r.name === "veille") {
    const p = r.params;
    const set = (k, v) => { const n = new URLSearchParams(p); v ? n.set(k, v) : n.delete(k); go("#/veille" + (n.toString() ? "?" + n : "")); };
    main.querySelectorAll("[data-vdom]").forEach((b) => b.addEventListener("click", () => set("dom", b.dataset.vdom)));
    $("#order")?.addEventListener("change", (e) => set("order", e.target.value === "desc" ? "" : e.target.value));
    $("#refresh")?.addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      $("#veille-status").innerHTML = '<span class="spinner" aria-hidden="true"></span> Actualisation en cours…';
      try { await Api.refresh(); } catch (err) { /* l'état des sources affichera l'erreur */ }
      render({ keepFocus: true });
    });
  }
  main.querySelectorAll("[data-prog]").forEach((cb) => cb.addEventListener("change", () => Prog.set(cb.dataset.prog, cb.checked)));
  bindPedagogie(main, r);
  if (r.name === "cours" && r.arg) bindFiches(main, r);
  main.querySelectorAll(".quiz:not(.pret-q)").forEach((qz) => qz.querySelectorAll(".quiz-btn").forEach((b) => b.addEventListener("click", () => {
    const ok = b.dataset.choix === qz.dataset.bonne, fb = qz.querySelector(".quiz-fb");
    if (!qz.dataset.scored) { Academy.score(r.arg, ok); qz.dataset.scored = "1"; }
    qz.querySelectorAll(".quiz-btn").forEach((x) => { x.classList.remove("is-ok", "is-ko"); x.setAttribute("aria-pressed", "false"); });
    b.classList.add(ok ? "is-ok" : "is-ko"); b.setAttribute("aria-pressed", "true");
    const reason = !ok && b.dataset.reason ? b.textContent + " : " + b.dataset.reason + " " : "";
    fb.hidden = false; fb.textContent = reason + (ok ? "Bonne réponse. " : "Pas tout à fait. ") + fb.dataset.expl;
  })));
  main.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => {
    const t = document.getElementById(b.dataset.jump);
    if (t) { t.scrollIntoView({ block: "start" }); t.focus({ preventScroll: true }); }
  }));
  main.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copié ✓"; }
    catch (e) { b.textContent = "Copie impossible"; }
    setTimeout(() => (b.textContent = "Copier"), 1800);
  }));
}

function initSearch() {
  const input = $("#q");
  let timer;
  const run = (replace) => {
    const r = parseRoute();
    const st = r.name === "dictionnaire" ? dictState(r.params) : { d: [], l: "" };
    const h = dictHash({ q: input.value.trim(), d: st.d, l: st.l, p: 1 });
    if (r.name === "dictionnaire") go(h, replace); else { keepFocusOnce = true; go(h); }
  };
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => run(parseRoute().name === "dictionnaire"), 250); });
  $("#global-search").addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(timer); run(false); });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") { input.value = ""; run(true); } });
  document.addEventListener("keydown", (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(tag)) { e.preventDefault(); input.focus(); input.select(); }
  });
}

(async function start() {
  Theme.init();
  Lecture.init();
  Police.init();
  await Api.init();
  if (Api.mode === "autonome" && navigator.serviceWorker) navigator.serviceWorker.register("./sw.js").catch(console.warn);
  initSearch();
  window.addEventListener("hashchange", () => render());
  render({ keepFocus: true });
})();
