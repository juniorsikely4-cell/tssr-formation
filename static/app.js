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
  const navKey = { accueil: "accueil", dictionnaire: "dictionnaire", terme: "dictionnaire", cours: "cours", labo: "cours", veille: "veille" }[r.name] || "";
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
    else if (r.name === "veille") html = await viewVeille(r.params);
    else html = `<div class="card empty"><h1>Page introuvable</h1><p><a href="#/">Retour à l'accueil</a></p></div>`;
    if (token !== renderToken) return; // une navigation plus récente a eu lieu
    main.innerHTML = html;
    bindView(r);
    if (!opts.keepFocus) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    document.title = (main.querySelector("h1")?.textContent || "TSSR Formation") + " – TSSR Formation";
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
  const doms = Object.entries(s.domains).map(([k, v]) =>
    `<a class="chip" href="${dictHash({ d: [k] })}">${esc(v)} <span class="n">${s.by_domain[k] || 0}</span></a>`).join("");
  return `
  <section class="hero">
    <h1>Votre boîte à outils TSSR</h1>
    <p>Un dictionnaire technique expliqué simplement, des chapitres de cours reliés aux définitions et une veille
       sur les systèmes, réseaux, cybersécurité, cloud et support.</p>
    <form class="hero-search" id="hero-search" role="search">
      <label class="sr-only" for="hq">Rechercher dans le dictionnaire</label>
      <input id="hq" type="search" placeholder="Ex. : APIPA, AD, sauvegarde incrémentielle…" autocomplete="off">
      <button class="btn btn-primary" type="submit">Rechercher</button>
    </form>
  </section>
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
  <nav class="chips" aria-label="Aller à">
    <button type="button" class="chip" data-jump="parcours">Parcours (${mods.length} modules)</button>
    <button type="button" class="chip" data-jump="complementaires">Cours complémentaires (${autres.length})</button>
  </nav>
  <section id="parcours" tabindex="-1">${parcours ? coursesFormation(items, parcours) : ""}</section>
  <section id="complementaires" class="complementaires" tabindex="-1">
    <h2 class="big-h">Cours complémentaires</h2>
    ${coursesReferentiel(autres)}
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

function coursesReferentiel(items) {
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
  <p>Ces cours sont classés selon le référentiel officiel du titre professionnel TSSR (version 2023) :
     ${Object.keys(ref.blocs).length} activités types et ${Object.keys(ref.cp).length} compétences professionnelles (CP).
     <b>${items.length} chapitres</b>.</p>
  <nav class="chips" aria-label="Aller à une compétence">${jump}</nav>
  ${blocs}`;
}

function linkTerms(text, terms) {
  // Transforme la première occurrence de chaque terme associé en lien vers sa fiche.
  let html = esc(text);
  const done = new Set();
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

const olist = (arr) => arr && arr.length ? `<ol class="labo-steps">${arr.map((e) => `<li>${esc(e)}</li>`).join("")}</ol>` : "";
const table = (head, rows) => `<div class="scroll"><table class="tbl"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
  <tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

function moduleLab(c) {
  const lab = (c.extra || {}).labo;
  if (!lab) return "";
  const pre = (S().parcours || {}).prerequis || {};
  let n = 0;
  const step = (title, body) => `<div class="lab-step"><h3><span class="lab-n">${++n}</span>${esc(title)}</h3>${body}</div>`;
  const prereq = [].concat(lab.outil.includes("VMware") ? pre.vmware || [] : [], lab.outil.includes("Packet") ? pre["packet-tracer"] || [] : []);
  let body = `<details class="lab-pre"><summary>Ce qu'il te faut avant de commencer</summary><ul>${prereq.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`;
  if (lab.segments) body += step("Crée le réseau virtuel", lab.segments.map((sg) => `<p><b>${esc(sg.nom)}</b> – ${esc(sg.reseau)}</p>${olist(sg.etapes)}`).join("") + `<p class="small muted">${esc(lab.nat || "")}</p>`);
  if (lab.machines) body += step(`Crée et installe les ${lab.machines.length} machines virtuelles`, `<p class="small muted">Crée-les dans cet ordre : le pare-feu d'abord, puis les serveurs, puis les postes.</p>` +
    lab.machines.map((m, i) => `<details class="machine-d" ${i === 0 ? "open" : ""}><summary><b>${esc(m.nom)}</b> · ${esc(m.titre)}</summary>
      ${m.notes ? `<p class="info small">${esc(m.notes)}</p>` : ""}
      ${table(["Réglage", "Valeur"], m.reglages)}
      <h4>Créer la VM</h4>${olist(m.creation)}
      <h4>Installer le système</h4>${olist(m.installation)}
      ${m.configuration && m.configuration.length ? `<h4>Configurer</h4>${olist(m.configuration)}` : ""}
      ${codeBox(m.verification, "Vérifier " + m.nom)}
      ${check(`${c.id}-vm-${m.nom}`, m.nom + " est prête")}</details>`).join(""));
  if (lab.appareils) body += step("Place les appareils", `<p>Nouveau fichier Packet Tracer : <b>${esc(lab.fichier || "")}</b></p>` + table(["Nom", "Appareil", "Où le trouver"], lab.appareils.map((a) => [a.nom, a.titre, a.emplacement])) +
    `<p class="small">Renomme chaque appareil (clic sur l'appareil > onglet Config > Display Name) avec le nom du tableau.</p>`);
  if (lab.cablage) body += step("Câble les appareils", `<p class="small">Outil « Connections » (éclair), choisis le type de câble indiqué puis les ports.</p>` + table(["Depuis", "Vers", "Câble"], lab.cablage));
  if (lab.adressage) body += step("Note le plan d'adressage", table(["Élément", "Adresse", "Remarque"], lab.adressage));
  if (lab.appareils) body += step("Applique la configuration de base", lab.appareils.filter((a) => !/^Desktop|^Onglet/.test(a.base)).map((a) =>
    `<details class="machine-d"><summary><b>${esc(a.nom)}</b> · ${esc(a.titre)}</summary>${codeBox(a.base, "CLI de " + a.nom)}</details>`).join("") +
    `<p class="small">PC et serveurs : ${esc((lab.appareils.find((a) => a.base.startsWith("Desktop")) || {}).base || "Desktop > IP Configuration")}.</p>`);
  if (lab.module && lab.module.length) body += step("Prépare ce module", olist(lab.module));
  body += step("Vérifie que tout fonctionne", `<p>${esc(lab.verification.text)}</p>${codeBox(lab.verification.code, "Vérification")}`);
  body += step("Sauvegarde le point de départ", `<p>${lab.outil.includes("Packet") && !lab.outil.includes("VMware") ? "" : "Prends un snapshot de chaque VM nommé "}<b>${esc(lab.snapshot)}</b> : tu pourras revenir à ce labo propre à tout moment.</p>`);
  return `<section class="block block-labo" id="labo">
    <h2><span class="step step-0">0</span>Avant le cours : crée ton labo</h2>
    <div class="row"><span class="badge badge-tool">${esc(lab.outil)}</span><span class="badge">Durée : ${esc(lab.duree)}</span></div>
    <p><b>Objectif :</b> ${esc(lab.objectif)}</p>
    <p class="small muted">Ce labo se construit entièrement à partir de zéro : tu n'as besoin d'aucun module précédent.</p>
    ${body}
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
    <figcaption><b>${esc(v.titre)}</b>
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
  if (x.approfondissement && x.approfondissement.length) html += `<section class="block"><h2>Pour aller plus loin</h2>
    ${x.approfondissement.map((a) => `<h3>${esc(a.titre)}</h3><p>${esc(a.texte)}</p>`).join("")}</section>`;
  if (x.travaux && x.travaux.length) html += `<section class="block"><h2>Travaux supplémentaires</h2>
    ${x.travaux.map((t, i) => `<div class="travail"><div class="row"><b>${esc(t.titre)}</b><span class="badge">${esc(t.niveau)}</span></div>
      <p>${esc(t.consigne)}</p>${codeBox(t.code)}<p class="small"><b>Résultat attendu :</b> ${esc(t.attendu)}</p>
      ${check(`${c.id}-travail-${i}`, "Travail réalisé")}</div>`).join("")}</section>`;
  if (x.quiz && x.quiz.length) html += `<section class="block"><h2>Quiz de révision</h2>
    ${x.quiz.map((q, i) => `<div class="quiz" data-quiz="${i}" data-bonne="${q.bonne}"><p><b>${i + 1}. ${esc(q.q)}</b></p>
      <div class="quiz-choix">${q.choix.map((ch, j) => `<button type="button" class="btn quiz-btn" data-choix="${j}">${esc(ch)}</button>`).join("")}</div>
      <p class="quiz-fb small" role="status" hidden data-expl="${esc(q.explication)}"></p></div>`).join("")}</section>`;
  if (x.sources && x.sources.length) html += `<section class="block"><h2>Sources officielles</h2><ul>
    ${x.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}</a></li>`).join("")}</ul></section>`;
  return html;
}

async function viewChapter(id) {
  const c = await Api.chapter(id);
  const ref = S().referentiel || { cp: {} };
  const cp = ref.cp[String(c.cp)];
  const isModule = c.module != null;
  const par = S().parcours;
  const per = isModule && par ? par.parties.find((p) => p.modules.includes(c.id)) : null;
  const navLink = (x, label) => x ? `<a class="btn" href="#/cours/${encodeURIComponent(x.id)}">${label}<span class="small muted"> ${esc(x.title)}</span></a>` : "<span></span>";
  return `
  <article class="chapter">
    <nav class="crumbs" aria-label="Fil d'Ariane"><a href="#/cours">← Tous les cours</a></nav>
    <div class="row">${isModule ? `<span class="badge badge-cp">Module ${c.module}</span>` : ""}${cp ? `<span class="badge badge-cp">CP ${c.cp}</span>` : ""}${domBadge(c.domain)}${!isModule && c.demo ? '<span class="badge badge-demo">Chapitre de démonstration</span>' : ""}${videoButton(c)}</div>
    <h1>${esc(c.title)}</h1>
    ${per ? `<p class="small muted">Partie ${per.num} : ${esc(per.titre)}</p>` : ""}
    ${cp ? `<p class="small muted">Compétence : ${esc(cp.titre)}</p>` : ""}
    <p class="lead">${esc(c.summary)}</p>
    ${c.objectifs && c.objectifs.length ? `<section class="block block-obj"><h2>Objectifs</h2><ul>${c.objectifs.map((o) => `<li>${esc(o)}</li>`).join("")}</ul></section>` : ""}
    ${isModule ? moduleLab(c) : ""}
    ${videosBlock(c)}
    ${c.sections.map((s, i) => {
      const pr = isModule && c.extra && c.extra.pratique ? c.extra.pratique[i] : null;
      return `<section class="${pr ? "objectif" : ""}"><h2><span class="step">${i + 1}</span>${esc(s.title)}</h2>
      ${pr ? `<h3 class="part">Théorie</h3>` : ""}<p>${linkTerms(s.text, c.terms)}</p>${codeBox(s.code)}
      ${pr ? `<div class="pratique"><h3 class="part">Pratique</h3><p>${esc(pr.consigne)}</p>${codeBox(pr.code, "Dans ton labo")}
        <p class="small"><b>Résultat attendu :</b> ${esc(pr.attendu)}</p>${check(`${c.id}-pratique-${i}`, "Exercice réalisé")}</div>` : ""}
      </section>`; }).join("")}
    ${isModule ? moduleExtras(c) : ""}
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
      <span class="muted">${esc(a.source_name || "Source")} · <time datetime="${new Date((a.published || 0) * 1000).toISOString()}">${fmtDate(a.published)}</time></span>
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
  main.querySelectorAll(".quiz").forEach((qz) => qz.querySelectorAll(".quiz-btn").forEach((b) => b.addEventListener("click", () => {
    const ok = b.dataset.choix === qz.dataset.bonne, fb = qz.querySelector(".quiz-fb");
    qz.querySelectorAll(".quiz-btn").forEach((x) => { x.classList.remove("is-ok", "is-ko"); x.setAttribute("aria-pressed", "false"); });
    b.classList.add(ok ? "is-ok" : "is-ko"); b.setAttribute("aria-pressed", "true");
    fb.hidden = false; fb.textContent = (ok ? "Bonne réponse. " : "Pas tout à fait. ") + fb.dataset.expl;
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
  await Api.init();
  initSearch();
  window.addEventListener("hashchange", () => render());
  render({ keepFocus: true });
})();
