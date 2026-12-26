"use strict";
const Academy = (() => {
  const key = "tssr-academy";
  const fresh = () => ({notes:{}, stars:{}, scores:{}, last:""});
  let profile = fresh();
  try { profile = JSON.parse(localStorage.getItem(key)) || profile; } catch {}
  function save() {
    try { localStorage.setItem(key,JSON.stringify(profile)); }
    catch { $("#saveWarning")?.remove(); $("#main").insertAdjacentHTML("afterbegin",'<p role="alert" id="saveWarning">Stockage indisponible. Copiez vos notes avant de quitter.</p>'); }
  }
  function score(id, ok) {
    const s = profile.scores[id] ||= [0,0];
    s[+!ok]++;
    save();
  }
  const link = c => '<a href="#/cours/'+encodeURIComponent(c.id)+'">'+esc(c.title)+'</a>';
  const tracks=[
    ["Découverte et support","mat-01 win-01 m01 sup-01 glpi-01 m02 cp1-04","Rédige un ticket reproductible. Retire les données personnelles puis fais tester la procédure par un collègue."],
    ["Réseaux et Cisco","res-01 cp4-01 m03 res-03 cp4-02 res-04 m11 m14","Livre le plan IP, le relevé des VLAN et un test de bout en bout. Repère la première couche où la communication échoue."],
    ["Windows Server et annuaire","srv-01 cp2-01 cp2-04 cp2-02 ad-02 cp2-03 m04","Prépare deux comptes de test et prouve par un accès autorisé et un accès refusé que les permissions correspondent à la demande."],
    ["Linux et automatisation","lin-01 m05 cp3-02 cp3-03 cp6-02 cp6-01 m10 m22","Produis un inventaire en lecture seule. Documente les codes retour et vérifie que deux exécutions ne modifient pas les machines."],
    ["Cloud et virtualisation","vir-01 m09 cp5-01 cld-01 dvo-01 cp5-02 m23","Compare l’isolation, le coût d’arrêt et la restauration d’une VM et d’un conteneur avec volume persistant."],
    ["Cyber · fondamentaux","sec-01 cp7-04 ad-01 m08 cp7-01","Pour une application RH, distingue confidentialité, intégrité et disponibilité. Associe un contrôle et une preuve à chaque objectif."],
    ["Cyber · Blue Team","sec-02 m13 m16 m17 m19","Corrèle deux événements fictifs en UTC. Conserve la source, sépare faits et hypothèses et identifie la personne habilitée à isoler le poste."],
    ["Cyber · audit éthique","cp1-04 sec-01 cp2-03 cp9-02 m19","Sur le dossier fictif de l’oral uniquement, rédige le périmètre autorisé, le constat, l’impact, la preuve anonymisée, la recommandation et le test de clôture."],
    ["Cyber · gouvernance et continuité","cp1-04 sto-01 sav-01 cp8-02 m12 m18","Pour un RPO de 30 min et un RTO de 2 h, évalue une perte de 45 min et une reprise en 90 min. Seul l’objectif de délai est atteint."],
  ];
  function pathView(items) {
    const index=Number.isInteger(profile.track)&&tracks[profile.track]?profile.track:0;
    const [,ids,goal]=tracks[index];
    const list=ids.split(" ").map(id=>items.find(c=>c.id===id)).filter(Boolean);
    const status=c=>{
      const [good,bad]=profile.scores[c.id]||[0,0];
      return good+bad<3?"À évaluer":good/(good+bad)<.7?"À renforcer":"Acquis au quiz";
    };
    const next=list.find(c=>status(c)==="À renforcer") || list.find(c=>status(c)==="À évaluer");
    return `<details><summary>Mon parcours · ${tracks[index][0]}</summary>
      <select id="track" aria-label="Objectif">${tracks.map(([name],i)=>`<option value="${i}" ${index===i?"selected":""}>${name}</option>`).join("")}</select>
      <p>${next?"Prochaine étape · "+link(next):"Quiz validés. Passe à la mise en pratique."}</p>
      <ol>${list.map(c=>`<li>${link(c)} · ${status(c)}</li>`).join("")}</ol>
      <small>SEUIL · 70 % SUR AU MOINS TROIS RÉPONSES</small><p>${goal}</p></details>`;
  }
  function levels(c) {
    return `<details class="block levels"><summary>Explorer les notions par niveau</summary>
      <label>Notion <select id="topic">${c.terms.map(t=>`<option value="${esc(t.slug)}">${esc(t.name)}</option>`).join("")}</select></label>
      <label>Niveau <select id="depth"><option>Débutant</option><option>Intermédiaire</option><option>Avancé</option></select></label>
      <div id="reading" aria-live="polite"></div></details>`;
  }
  function bindLevels() {
    const topic=$("#topic"), depth=$("#depth"), reading=$("#reading");
    const show=async()=>{
      const slug=topic.value;
      try {
        const t=await Api.term(slug);
        if(slug!==topic.value) return;
        const texts=[t.simple,t.situation,t.technical];
        reading.innerHTML="<p>"+esc(texts[depth.selectedIndex])+"</p>";
        if(depth.selectedIndex===2) {
          for(const cmd of t.commands) {
            const pre=document.createElement("pre");
            pre.textContent=cmd.command+"\n"+cmd.comment+"\n"+cmd.verifies;
            reading.append(pre);
          }
        }
      } catch { reading.textContent="Fiche indisponible."; }
    };
    topic.onchange=depth.onchange=show;
    topic.closest("details").ontoggle=()=>{if(topic.closest("details").open) show();};
  }
  function skillCards(items){
    const skills=[
      ["cybersecurite","sec-01","Cybersécurité","M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 12L11 15L16 9"],
      ["reseaux","res-01","Réseaux & Cisco","M9 2H15V8H9ZM2 16H8V22H2ZM16 16H22V22H16ZM12 8V12M5 16V12H19V16"],
      ["cloud","cld-01","Cloud","M7 19H17A5 5 0 1 0 17 9A7 7 0 0 0 3 13A4 4 0 0 0 7 19"]
    ];
    return '<div class="skillCards">'+skills.map(([domain,first,name,path])=>{
      let good=0,total=0;
      for(const c of items.filter(c=>c.domain===domain)){
        const [right,wrong]=profile.scores[c.id]||[0,0];
        good+=right;total+=right+wrong;
      }
      const percent=total?Math.round(good*100/total):0;
      const course=items.find(c=>c.domain===domain&&c.id===profile.last)?.id||first;
      return `<a href="#/cours/${encodeURIComponent(course)}">
        <svg class="skillIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>
        <span><b>${name}</b><small>${total?"Réussite · "+total+" réponse"+(total>1?"s":""):"Découvrir le cours"}</small></span>
        <span class="meter"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23" stroke="var(--border)"/><circle cx="26" cy="26" r="23" pathLength="100" stroke="currentColor" stroke-dasharray="100" stroke-dashoffset="${100-percent}"/></svg>${total?percent+"%":"→"}</span>
      </a>`;
    }).join("")+"</div>";
  }
  function dashboard(items) {
    const last = items.find(c=>c.id===profile.last);
    const saved = items.filter(c=>profile.stars[c.id] || profile.notes[c.id]);
    const groups = Object.entries(S().domains).map(([domain,label])=>{
      const list = items.filter(c=>c.domain===domain);
      const results = list.map(c=>profile.scores[c.id]).filter(Boolean);
      const good = results.reduce((n,r)=>n+r[0],0);
      const count = good + results.reduce((n,r)=>n+r[1],0);
      return `<details><summary>${esc(label)} · ${count ? Math.round(100*good/count)+' % ('+count+')':'À évaluer'}</summary>
        ${list.map(c=>'<p>'+link(c)+'</p>').join('') || '<a href="'+dictHash({d:[domain]})+'">Explorer les fiches</a>'}</details>`;
    });
    return `${Campus.banner(last)}${skillCards(items)}<div class="tiles">
      <div><small>${last?'REPRENDRE':'PREMIER COURS'}</small><br>${link(last || items.find(c=>c.module===1) || items[0])}</div>
      <div><small>MISE EN SITUATION</small><br><a href="#/labs">Laboratoires et commandes →</a></div>
      <div><small>AUJOURD’HUI</small><br><a href="#/reviser">${Cartes.dues().length?Cartes.dues().length+" carte"+(Cartes.dues().length>1?"s":"")+" à revoir":"Révisions à jour"}</a></div></div>
      ${pathView(items)}<details><summary>Carte des compétences</summary><p>Réussite aux quiz par domaine · première réponse par question et par ouverture du cours. Nombre de réponses entre parenthèses.</p>
      <div class="tiles">${groups.join('')}</div></details>
      <details><summary>Favoris et carnet · ${saved.length}</summary>${saved.map(c=>`<p>${profile.stars[c.id]?'★ ':''}${link(c)}</p><pre class="note">${esc(profile.notes[c.id])}</pre>`).join('') || 'Ajoutez une note depuis un chapitre.'}</details>
      <details><summary>Sauvegarde locale</summary><p>Notes, favoris, scores, progression et cartes. Le fichier contient vos notes en clair. La restauration remplace ces données.</p>
      <button class="btn" id="backup">Exporter</button> <label>Restaurer <input type="file" id="importData" accept=".json"></label><p role="status" id="importStatus"></p></details>`;
  }
  const allowed = k => /^(tssr-(academy|campus|cartes|pratique|prog-[\w-]+))$/.test(k);
  function snapshot() {
    return Object.fromEntries(Object.keys(localStorage).filter(allowed).map(k=>[k,localStorage.getItem(k)]));
  }
  function validate(data) {
    const record = v=>v && typeof v==="object" && !Array.isArray(v);
    const int = n=>Number.isSafeInteger(n) && n>=0;
    if (!record(data)) throw Error();
    for (const [k,v] of Object.entries(data)) {
      if (!allowed(k) || typeof v!=="string") throw Error();
      const p=JSON.parse(v);
      if (k==="tssr-campus") Campus.validate(p);
      else if (k==="tssr-pratique") Pratique.validate(p);
      else if (k===key) {
        if ((p.track!==undefined && (!int(p.track)||!tracks[p.track])) || typeof p.last!=="string" || ![p.notes,p.stars,p.scores].every(record) ||
          !Object.values(p.notes).every(n=>typeof n==="string") ||
          !Object.values(p.stars).every(n=>typeof n==="boolean") ||
          !Object.values(p.scores).every(s=>Array.isArray(s)&&s.length===2&&s.every(int))) throw Error();
      } else if (k==="tssr-cartes") {
        if (!record(p) || !Object.values(p).every(c=>record(c)&&int(c.box)&&int(c.due)&&
          [c.n,c.s,c.m].every(s=>typeof s==="string"))) throw Error();
      } else if (v!=="1") throw Error();
    }
  }
  function replace(data) {
    Object.keys(snapshot()).forEach(k=>localStorage.removeItem(k));
    for (const [k,v] of Object.entries(data)) localStorage.setItem(k,v);
  }
  function notebook(c) {
    return `<div class="study no-print"><button class="btn" id="star" aria-pressed="${!!profile.stars[c.id]}">★ Favori</button>
    <details><summary>Mes notes</summary><textarea id="notes" rows="4" maxlength="16000" aria-label="Notes personnelles" placeholder="Diagnostic, commande, résultat…">${esc(profile.notes[c.id])}</textarea></details>
    <details id="outline"><summary>Dans ce chapitre</summary></details></div>`;
  }
  function bind(r,main) {
    if (r.name==="labs") return bindLabs();
    if ($("#backup")) {
      $("#track").onchange=async e=>{profile.track=Number(e.target.value);save();await render({keepFocus:true});if($("#track")){$("#track").closest("details").open=true;$("#track").focus();}};
      $("#backup").onclick=()=>telecharger("tssr.json",JSON.stringify({version:1,data:{[key]:JSON.stringify(profile),...snapshot()}}));
      $("#importData").onchange=async e=>{
        try {
          const file=e.target.files[0];
          if (!file) return;
          const {version,data}=JSON.parse(await file.text());
          if (version!==1 || !data || !Object.keys(data).length) throw Error();
          validate(data);
          if (!confirm("Remplacer la progression et les notes locales ?")) return;
          const before=snapshot();
          try { replace(data); } catch (error) { replace(before); throw error; }
          location.reload();
        } catch { $("#importStatus").textContent="Restauration impossible. Vérifiez le fichier et l’espace disponible."; }
      };
    }
    if (!$("#star")) return;
    bindLevels();
    const id=r.arg;
    profile.last=id;
    save();
    $("#star").onclick=e=>{
      profile.stars[id]=!profile.stars[id];
      e.currentTarget.setAttribute("aria-pressed",profile.stars[id]);
      save();
    };
    $("#notes").oninput=e=>{profile.notes[id]=e.target.value; save();};
    main.querySelectorAll("h2").forEach(h=>{
      const b=document.createElement("button");
      b.textContent=h.textContent;
      b.onclick=()=>{
        for(let p=h.parentElement;p && p!==main;p=p.parentElement) if(p.tagName==="DETAILS") p.open=true;
        h.tabIndex=-1; h.focus(); h.scrollIntoView();
      };
      $("#outline").append(b);
    });
    const hints=new Map();
    for(const a of main.querySelectorAll("a.termlink")) {
      const slug=decodeURIComponent(a.hash.split("/").pop());
      const show=async()=>{
        try {
          if(!hints.has(slug)) hints.set(slug,Api.term(slug));
          const t=await hints.get(slug);
          a.dataset.hint=t.simple;
          a.setAttribute("aria-label",t.name+" — "+t.simple);
        } catch {}
      };
      a.onfocus=a.onmouseenter=show;
    }
  }
  function subnet(value) {
    if(!/^(?:\d{1,3}\.){3}\d{1,3}\/(?:[0-9]|[12]\d|3[0-2])$/.test(value)) throw Error("Format attendu : 192.168.10.70/26");
    const [ip,p]=value.split("/");
    const bytes=ip.split(".");
    if(bytes.some(x=>+x>255 || String(+x)!==x)) throw Error("Octet IPv4 invalide");
    const n=bytes.reduce((a,b)=>a*256+Number(b),0);
    const size=2**(32-p), start=Math.floor(n/size)*size, end=start+size-1;
    const fmt=x=>[24,16,8,0].map(bits=>(x>>>bits)&255).join(".");
    return {network:fmt(start),mask:fmt(2**32-size),broadcast:size>2?fmt(end):"Sans diffusion",
      range:fmt(start+(size>2?1:0))+" – "+fmt(end-(size>2?1:0)),hosts:size>2?size-2:size,
      note:size===1?"Route hôte":size===2?"Lien point à point (RFC 3021)":"Deux adresses réservées"};
  }
  const commands=[
    ["Linux","df -h","Comparer les volumes montés et leur espace libre","-h adapte les unités","Utilisateur","/dev/vda1  40G  12G  28G  30%  /","Un volume peut manquer d’inodes même s’il reste de l’espace."],
    ["Linux","lsblk -f","Repérer les systèmes de fichiers et leurs UUID","-f affiche les métadonnées du système de fichiers","Utilisateur, parfois root pour tous les détails","vdb1 ext4 backup … /sauvegardes","L’ordre des disques peut changer au redémarrage."],
    ["Linux","journalctl -p err -b","Lire les erreurs du démarrage courant","-p err inclut les priorités plus graves, -b limite au boot courant","Groupe systemd-journal pour les journaux système complets","Exemple : Failed to start nginx.service","Les journaux peuvent contenir des données personnelles."],
    ["PowerShell","Get-Volume -DriveLetter E","Vérifier le volume de sauvegarde E","-DriveLetter attend la lettre sans deux-points","Lecture des volumes","E  Backup  NTFS  Healthy","Un volume sain ne garantit pas la validité des sauvegardes."],
    ["PowerShell","Get-Date -Format o","Horodater une preuve en format aller-retour ISO 8601","-Format o conserve la précision et le décalage local","Utilisateur","2026-03-10T09:30:00.0000000+01:00","Vérifier la synchronisation de l’horloge."],
    ["PowerShell","Resolve-DnsName paie.lab -Type A","Demander l’adresse IPv4 du portail RH","-Type A sélectionne les enregistrements IPv4","Utilisateur","paie.lab  A  192.168.10.40","La résolution ne prouve pas l’accès au service."],
    ["CMD","whoami /groups","Lister les groupes du jeton de session","/groups affiche les SID et attributs associés","Utilisateur","BUILTIN\\Utilisateurs … S-1-5-32-545","Après un changement de groupes, une nouvelle session peut être nécessaire."],
    ["CMD","gpresult /r","Résumer les stratégies de groupe appliquées","/r demande la sortie synthétique","Utilisateur pour son profil, élévation pour la vue ordinateur","Objets de stratégie de groupe appliqués : Verrouillage-RH","Distinguer stratégies utilisateur et ordinateur."],
    ["CMD","hostname","Afficher le nom court de la machine Windows","Sans argument","Utilisateur","CLI-ADM01","Le nom local ne garantit pas l’existence de l’enregistrement DNS."],
    ["Cisco IOS","show interfaces trunk","Contrôler le transport des VLAN sur les trunks","trunk limite la vue aux liens de transit actifs","EXEC selon autorisation","Gi0/1  on  802.1q  trunking  1","Un VLAN autorisé peut être absent ou bloqué par STP."],
    ["Cisco IOS","show ip interface brief","Résumer les interfaces IPv4 et leur état","brief affiche une ligne par interface","EXEC selon autorisation","Gi0/0  192.168.10.1  YES manual up up","up/up ne valide pas le chemin de bout en bout."],
    ["Cisco IOS","show ip route connected","Lister les routes directement connectées","connected filtre par origine","EXEC selon autorisation","C 192.168.10.0/24 is directly connected, GigabitEthernet0/0","Vérifier le contexte de routage utilisé."],
    ["Bash","pwd -P","Afficher le répertoire physique sans liens symboliques","-P résout les liens du chemin","Utilisateur","/srv/projets","Le chemin physique peut différer de la variable PWD."],
    ["Bash","type -a printf","Identifier toutes les implémentations de printf accessibles","-a inclut les fonctions, commandes internes et fichiers trouvés","Utilisateur","printf is a shell builtin","Le résultat dépend du shell et du PATH."],
    ["Bash","test -d /etc && echo présent","Afficher présent uniquement si /etc est un répertoire","-d teste le répertoire, && conditionne la suite","Utilisateur","présent","Une sortie vide peut indiquer un problème d’accès."],
    ["Git","git log --oneline -5","Résumer les cinq derniers commits accessibles","--oneline condense, -5 borne le nombre","Lecture du dépôt","a62cd87 Corrige le plan IP","Un clone superficiel peut avoir un historique incomplet."],
    ["Git","git diff --stat","Quantifier les changements suivis non indexés","--stat résume par fichier","Lecture du dépôt","1 file changed, 2 insertions(+)","Les fichiers non suivis sont absents."],
    ["Git","git branch --show-current","Connaître la branche courante","--show-current masque les autres branches","Lecture du dépôt","academie","En mode HEAD détachée, la sortie est vide."],
    ["Docker","docker logs --tail 50 web","Lire les cinquante dernières lignes de web","--tail limite la quantité de journaux","Accès au démon","GET / HTTP/1.1 200","Masquer les données sensibles avant partage."],
    ["Docker","docker image ls","Lister les images locales principales","ls affiche le catalogue local","Accès au démon","nginx  stable  …","Une étiquette seule ne fixe pas une version immuable."],
    ["Docker","docker compose ps","Vérifier les services du projet Compose actif","ps décrit les conteneurs du projet","Accès au démon et au projet","web  nginx  running","Un conteneur lancé peut être indisponible."],
    ["SQL","SELECT DISTINCT status FROM tickets;","Lister les états distincts des tickets","DISTINCT élimine les doublons","SELECT sur tickets","ouvert, clos","L’ordre est indéterminé sans ORDER BY."],
    ["SQL","SELECT MAX(id) FROM tickets;","Lire le plus grand identifiant de ticket","MAX ignore les valeurs NULL","SELECT sur tickets","82","Le plus grand identifiant ne représente pas le nombre de tickets."],
    ["SQL","SELECT status, COUNT(*) FROM tickets GROUP BY status;","Compter les tickets par état","GROUP BY regroupe les lignes sur status","SELECT sur tickets","ouvert 12 · clos 38","Un état NULL forme son propre groupe."],
    ["Linux","ip route","Afficher la table de routage IPv4 principale","route sélectionne les routes","Utilisateur","default via 192.168.10.1 dev eth0","Les routes révèlent la topologie."],
    ["PowerShell","Get-Service -Name Spooler","Contrôler le service d’impression par son nom interne","-Name cible un service","Lecture des services","Running  Spooler  Print Spooler","Running ne garantit pas que la file est vide."],
    ["CMD","ipconfig /all","Afficher la configuration détaillée des cartes Windows","/all inclut DHCP et DNS","Utilisateur","Serveurs DNS : 192.168.10.10","Masquer les adresses physiques avant partage."],
    ["Cisco IOS","show vlan brief","Lister les VLAN et leurs ports d’accès en résumé","brief réduit le détail","EXEC selon autorisation","10  POSTES  active  Fa0/1","Vérifier les trunks séparément."],
    ["Bash","printf '%s\\n' \"$HOME\"","Afficher le dossier personnel avec printf et un saut de ligne","%s insère la chaîne entre guillemets","Utilisateur","/home/lea","Garder le format constant si la valeur est externe."],
    ["Git","git status --short","Résumer les changements du dépôt local","--short compacte la sortie","Lecture du dépôt"," M README.md","Les fichiers ignorés sont masqués."],
    ["Docker","docker ps -a","Lister aussi les conteneurs arrêtés","-a inclut tous les états","Accès au démon","web   Exited (0)","Le groupe docker confère des droits très étendus."],
    ["SQL","SELECT COUNT(*) FROM tickets;","Compter toutes les lignes de tickets","* inclut les lignes contenant des valeurs NULL","SELECT sur tickets","50","Lecture potentiellement coûteuse sur une grande table."]
  ];
  function infrastructure() {
    return `<section class="block workshop" hidden>
      <small>ATELIER NORD · INC-022 · PRIORITÉ NORMALE</small>
      <h2>Ouvrir un accès au portail</h2>
      <p>Une recrue RH doit consulter paie.lab en HTTPS. Modèle simplifié du labo, indépendant du ticket précédent. Fais circuler la requête du poste vers le serveur en limitant les droits au strict nécessaire.</p>
      <form id="infra">
        <fieldset><legend>01 · Annuaire et GPO</legend>
        <label>Identifiant <input name="user" required pattern="[a-z]{3,16}" title="3 à 16 lettres minuscules" value="lea"></label>
        <label>Groupe <select name="group"><option>Salariés</option><option>RH-Lecture</option><option>Admins</option></select></label>
        <label>OU du poste <select name="ou"><option>Support</option><option>RH</option></select></label>
        <label><input type="checkbox" name="gpo"> Lier la GPO de verrouillage à RH (10 min)</label>
        <p>La stratégie ordinateur s’applique aux postes de l’OU liée après actualisation. Un groupe de lecture ne donne aucun droit de modification.</p></fieldset>
        <fieldset><legend>02 · Commutation, DHCP et DNS</legend>
        <label>VLAN d’accès <select name="port"><option>20</option><option>10</option></select></label>
        <label><input type="checkbox" name="dhcp"> Activer l’étendue VLAN 10 · 192.168.10.100–149/24</label>
        <label>Option 003 <select name="router"><option>192.168.10.254</option><option>192.168.10.1</option></select></label>
        <label>Enregistrement A de paie.lab <input name="address" value="192.168.20.44"></label>
        <p>DNS local 192.168.10.10. Le serveur a déménagé en 192.168.20.40/24. Le routeur relie les deux VLAN via .1 sur chaque réseau.</p></fieldset>
        <fieldset><legend>03 · Pare-feu inter-VLAN</legend>
        <label>Première règle depuis le poste vers 192.168.20.40
        <select name="acl"><option>Refuser tout</option><option>TCP 80</option><option>TCP 443</option><option>Tout autoriser</option></select></label>
        <p>Refus implicite ensuite. Le pare-feu autorise automatiquement les réponses aux connexions établies.</p></fieldset>
        <button class="btn btn-primary">Appliquer et tester</button>
      </form>
      <pre id="trace" role="status">En attente du renouvellement DHCP.</pre>
      <details><summary>Lire la capture simulée</summary>
      <p>DISCOVER est une diffusion limitée au VLAN. Sans serveur ni relais dans le VLAN, aucune offre ne revient. Si l’adresse de destination est hors du /24, le poste cherche la MAC de la passerelle par ARP. Une réponse DNS ne prouve donc pas que le routage fonctionne.</p>
      <p>SYN ouvre la connexion TCP. Un silence peut indiquer un filtrage ou une panne. HTTP 403 arrive après la connexion et oriente vers les droits applicatifs. Ici, la trace des événements est synthétique et présente aussi les décisions du pare-feu.</p></details>
      <h2>Encapsulation de la requête</h2>
      <label>Descendre les couches OSI <input type="range" min="1" max="7" value="7" id="osi"></label>
      <div id="layers" aria-live="polite"></div></section>`;
  }
  function bindInfra() {
    const layers=["Bits sur le support","Ethernet · MAC du poste → MAC de la passerelle","IPv4 · poste → 192.168.20.40","TCP · 51000 → 443","Session · dialogue établi","Présentation · données chiffrées par TLS","Application · GET / HTTP/1.1"];
    $("#osi").oninput=()=>{
      let out="";
      for(let i=7;i>=+$("#osi").value;i--) out=`<div class="layer">${i} · ${layers[i-1]}${out}</div>`;
      $("#layers").innerHTML=out+"<p>Modèle pédagogique. Les rôles 5 et 6 sont intégrés à la pile applicative dans ce scénario. À chaque saut routé, la trame est reconstruite.</p>";
    };
    $("#osi").oninput();
    $("#infra").onsubmit=e=>{
      e.preventDefault();
      const f=Object.fromEntries(new FormData(e.target));
      const lines=[f.user+" · "+f.group+" · GPO "+(f.ou==="RH"&&f.gpo?"appliquée":"absente"),"UDP 68 → 67 · DHCPDISCOVER VLAN "+f.port];
      const stop=msg=>{$("#trace").textContent=lines.concat(msg).join("\n");};
      if(f.port!=="10"||!f.dhcp) return stop("Aucune offre. Après expiration du délai : APIPA 169.254.8.11/16.");
      lines.push("OFFER → REQUEST → ACK · 192.168.10.100/24 · route par "+f.router);
      try {subnet(f.address+"/32");} catch {return stop("Enregistrement A invalide.");}
      lines.push("UDP → 53 · paie.lab A "+f.address);
      if(f.address!=="192.168.20.40") return stop("Cible inattendue. Arrêt avant envoi des identifiants.");
      if(f.router!=="192.168.10.1") return stop("ARP sans réponse pour "+f.router);
      lines.push("ARP · passerelle joignable","TCP 51000 → 443 · SYN");
      if(!["TCP 443","Tout autoriser"].includes(f.acl)) return stop("Paquet rejeté par le pare-feu.");
      lines.push("SYN-ACK → ACK · TLS établi");
      if(f.group==="Salariés") return stop("HTTP 403 · accès refusé");
      lines.push("HTTP 200 · accès accordé");
      if(f.group==="Admins"||f.acl==="Tout autoriser") return stop("Accès excessif. Réduire les autorisations avant clôture.");
      stop(f.ou==="RH"&&f.gpo?"Résolu · lecture seule, filtrage et verrouillage validés.":"Contrôler la portée de la GPO ordinateur.");
    };
  }
  const files={
    "plan.csv":"Segment;Reseau;Passerelle;Service\nPostes;192.168.10.0/24;192.168.10.1;DNS .10 et DHCP .100-.149\nServeurs;192.168.20.0/24;192.168.20.1;HTTPS .40",
    "procedure.md":"# Procédure\nResponsable et version :\nBut et périmètre :\nPrérequis et autorisation :\nSauvegarde vérifiée :\nÉtapes et résultats attendus :\nCritères de retour arrière :\nRetour arrière testé :\nValidation métier :",
    "intervention.md":"# Compte rendu\nTicket, heure et impact :\nSymptôme reproduit :\nHypothèses et preuves horodatées :\nAction autorisée :\nTests avant et après :\nConfirmation utilisateur :\nRisque résiduel et suivi :",
    "diagnostic.ps1":`# Lecture seule dans le réseau isolé INC-022
# Comparer la passerelle à 192.168.10.1
Get-NetIPConfiguration
# La réponse attendue est 192.168.20.40
Resolve-DnsName paie.lab -Type A
# Un succès TCP ne prouve pas les droits de lecture
Test-NetConnection paie.lab -Port 443`,
    "acces-ios.txt":`! Exemple pour un commutateur 2960 vierge de laboratoire
enable
configure terminal
vlan 10
 name POSTES
exit
vlan 20
 name SERVEURS
exit
interface FastEthernet0/1
 switchport mode access
 switchport access vlan 10
exit
interface FastEthernet0/2
 switchport mode access
 switchport access vlan 20
exit
interface GigabitEthernet0/1
 switchport mode trunk
 switchport trunk allowed vlan 10,20
end
show vlan brief
show interfaces trunk`,
    "cahier-vlan.md":`# Routage inter-VLAN dans Packet Tracer
Sur un projet vierge, poser un 2960, un 2911, un PC et un Server. Utiliser des câbles droits du PC vers Fa0/1, du Server vers Fa0/2 et du port G0/0 du routeur vers G0/1 du switch.
Appliquer acces-ios.txt sur le 2960. Sur le PC, Desktop > IP Configuration, choisir Static, 192.168.10.100, masque 255.255.255.0, passerelle 192.168.10.1. Sur le serveur, configurer 192.168.20.40, même masque et passerelle 192.168.20.1.
Depuis le PC, ping 192.168.20.40 doit échouer sans routeur configuré. Sur le 2911, refuser le dialogue initial puis saisir :
enable
configure terminal
interface g0/0
 no shutdown
exit
interface g0/0.10
 encapsulation dot1Q 10
 ip address 192.168.10.1 255.255.255.0
exit
interface g0/0.20
 encapsulation dot1Q 20
 ip address 192.168.20.1 255.255.255.0
end
show ip interface brief
show ip route connected

Attendre la convergence. Les deux sous-interfaces doivent être up/up. Vérifier le trunk sur le switch, puis tester la passerelle et le serveur depuis le PC. Répéter après résolution ARP. En mode Simulation, filtrer ARP et ICMP, comparer les adresses MAC avant et après routage. Ce TP isole le routage, sans DNS ni filtrage. Enregistrer une copie du projet. Pour revenir en arrière, rouvrir le projet vierge.`
  };
  function pro() {
    return `<section class="block workshop" hidden>
      <h2>Centre professionnel</h2>
      <p>Entraînement non officiel · oral de 5 minutes. Après restauration, le partage RH est accessible aux commerciaux. Explique comment protéger les données, conserver les preuves, rétablir les droits et faire valider le service.</p>
      <button class="btn" id="startOral">Lancer le chronomètre</button> <output id="time">05:00</output>
      <textarea rows="5" aria-label="Réponse à l’oral" id="answer"></textarea>
      <button class="btn" id="saveAnswer">Télécharger ma réponse</button>
      <details><summary>Grille d’autoévaluation · un point par étape justifiée</summary><ol>
      <li>Prévenir le responsable de l’incident et limiter immédiatement l’accès selon la procédure autorisée.</li>
      <li>Conserver journaux, horodatage et ACL avant modification. Ne pas copier de données RH dans le ticket.</li>
      <li>Comparer groupes, héritage NTFS et droits de partage à la référence approuvée.</li>
      <li>Tester avec deux comptes de labo. Vérifier à la fois l’accès RH et le refus Commercial.</li>
      <li>Documenter la période d’exposition et transmettre au référent protection des données pour évaluation.</li></ol></details>
      <h3>Entretien en anglais</h3><p lang="en">How did you verify the fix?</p>
      <details><summary>Exemple de réponse</summary><p lang="en">I tested access with two accounts. HR could open the folder, while Sales received an access denied message. I recorded both results in the ticket.</p></details>
      <h3>Projet de portfolio · cloisonner deux services</h3><p>Construis le TP VLAN avec les fichiers ci-dessous. Présente un schéma, la table de routage, les résultats avant et après, puis explique pourquoi le routage seul ne suffit pas à protéger le réseau RH.</p>
      <div class="row"><a class="btn" href="diagnostic.pdf" download>Fiche DNS · PDF</a>${Object.keys(files).map(name=>`<button class="btn" data-file="${name}">${name}</button>`).join("")}</div></section>`;
  }
  function bindPro() {
    document.querySelectorAll("[data-file]").forEach(b=>b.onclick=()=>telecharger(b.dataset.file,files[b.dataset.file]));
    const field=$("#answer"), timer=$("#time");
    $("#saveAnswer").onclick=()=>telecharger("oral.txt",field.value);
    $("#startOral").onclick=e=>{
      e.target.disabled=true;
      const end=Date.now()+300000;
      const id=setInterval(()=>{
        const n=Math.max(0,Math.ceil((end-Date.now())/1000));
        timer.textContent=[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,"0")).join(":");
        if(!n || !field.isConnected) {clearInterval(id);field.readOnly=true;}
      },500);
    };
  }
  function labs() {
    return `<small>ACADÉMIE / PRATIQUE</small><h1>Laboratoires</h1>
    <p>Simulations locales · aucune commande ne quitte le navigateur. Les états du laboratoire sont réinitialisés en quittant cette page.</p>
    <div class="row">${["Entreprise virtuelle","Calcul IPv4","Commandes","Ports","Infrastructure","Espace pro"].map((n,i)=>`<button class="btn" data-tab="${i}">${n}</button>`).join("")}</div>
    <section class="block workshop">
    <small>ATELIER NORD · 50 SALARIÉS</small>
    <h2>INC-021 · Portail RH inaccessible</h2>
    <p>Direction 3 · RH 5 · Comptabilité 6 · Commercial 20 · Informatique 6 · Support 10</p>
    <p>Urgence haute · Débutant. Après une migration, le poste RH ne trouve plus paie.lab. Le serveur DNS attendu est 192.168.10.10. La correction du DNS local est autorisée. Diagnostique, corrige puis vérifie le nom.</p>
    <div class="path"><span>RH-07<br>192.168.10.70</span>──<span>SW-01<br>VLAN 10</span>──<span>DNS-01<br>192.168.10.10</span></div>
    <label>Console simulée <select id="shell"><option>CMD</option><option>PowerShell</option><option>Linux</option><option>Cisco IOS</option></select></label>
    <pre id="log" role="log">Tapez help pour les commandes compatibles. CMD et PowerShell partagent le même poste.</pre>
    <form id="console"><input aria-label="Commande" autocomplete="off" required maxlength="200"><button class="btn btn-primary">Exécuter</button></form>
    <label>Compte rendu · cause, action et preuve<textarea id="report" rows="3"></textarea></label>
    <button class="btn" id="closeTicket">Évaluer le ticket</button> <button class="btn" id="exportTicket">Exporter le journal</button><p id="grade" role="status"></p></section>
    <section class="block workshop" hidden><h2>Découper un réseau IPv4</h2>
    <p>Le préfixe compte les bits du réseau. Avec /26, les 6 bits restants donnent 64 adresses par bloc. La première identifie le réseau et la dernière sert à la diffusion.</p>
    <form id="calc"><input aria-label="Adresse CIDR" value="192.168.10.70/26"><button class="btn">Calculer</button></form><pre role="status" id="result"></pre>
    <button class="btn" id="random">Exercice aléatoire</button><div id="exercise"></div><a href="#/cours/m03">Revoir le module réseau</a></section>
    <section class="block workshop" hidden><h2>Bibliothèque des commandes</h2><label>Filtrer les fiches <input id="commandFilter" type="search" placeholder="Système, rôle ou commande"></label> <output id="foundCmd"></output><div id="training"></div>
    ${commands.map(([os,cmd,role,args,rights,out,risk])=>`<details class="commandEntry"><summary>${os} · ${role}</summary><pre>${esc(cmd)}</pre><p>${args} · Droits : ${rights}</p>Exemple de sortie<pre>${out}</pre>Vigilance · ${risk}</details>`).join("")}</section>
    <section class="block workshop" hidden><h2>Ports de service</h2><div id="ports"></div></section>${infrastructure()}${pro()}`;
  }
  function drill(el, make) {
    const [question,answer,why]=make();
    el.innerHTML=`<form><label>${esc(question)} <input required autocomplete="off"></label> <button class="btn">Vérifier</button></form><p role="status"></p><button class="btn" hidden>Question suivante</button>`;
    $("form",el).onsubmit=e=>{
      e.preventDefault();
      const ok=$("input",el).value.trim()===answer;
      $("p",el).textContent=(ok?"Exact. ":"Réponse attendue : "+answer+". ")+why;
      el.lastElementChild.hidden=false;
      el.lastElementChild.onclick=()=>drill(el,make);
    };
  }
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  function bindLabs() {
    const tabs=document.querySelectorAll("[data-tab]");
    tabs.forEach((b,i)=>b.onclick=()=>{
      document.querySelectorAll(".workshop").forEach((el,j)=>{el.hidden=i!==j;tabs[j].setAttribute("aria-pressed",i===j);});
    });
    tabs[0].click();
    $("#calc").onsubmit=e=>{
      e.preventDefault();
      try {
        const s=subnet($("#calc input").value.trim());
        $("#result").textContent=`Réseau     ${s.network}\nMasque     ${s.mask}\nDiffusion  ${s.broadcast}\nHôtes      ${s.range} (${s.hosts})\n${s.note}`;
      } catch(err) {$("#result").textContent=err.message;}
    };
    $("#calc").requestSubmit();
    $("#random").onclick=()=>drill($("#exercise"),()=>{
      const p=pick([24,25,26,27,28,29,30]), cidr="10.0.0."+Math.floor(Math.random()*256)+"/"+p;
      return ["Adresse réseau de "+cidr+" sans préfixe ?",subnet(cidr).network,"Arrondir le dernier octet au multiple inférieur ou égal de "+2**(32-p)+"."];
    });
    const filterCommands=()=>{
      const entries=[...document.querySelectorAll(".commandEntry")];
      for(const row of entries)row.hidden=!norm(row.textContent).includes(norm($("#commandFilter").value));
      const count=entries.filter(row=>!row.hidden).length;
      $("#foundCmd").textContent=count+(count===1?" fiche":" fiches");
    };
    $("#commandFilter").oninput=filterCommands;filterCommands();
    drill($("#training"),()=>{
      const [os,cmd,role,args]=pick(commands);
      return [os+" · "+role+" (syntaxe exacte de la fiche)",cmd,args];
    });
    drill($("#ports"),()=>pick([
      ["DNS classique sur UDP ou TCP ?","53","TCP sert notamment aux réponses volumineuses après troncature UDP."],
      ["SSH sur TCP ?","22","Le canal chiffré transporte aussi SFTP."],
      ["HTTPS sur TCP par défaut ?","443","HTTP/3 utilise généralement UDP 443."],
      ["DHCPv4 côté serveur sur UDP ?","67","Le client écoute sur UDP 68."],
      ["LDAP sur TLS implicite ?","636","StartTLS peut utiliser le port LDAP 389."]
    ]));
    ticket();
    bindInfra();
    bindPro();
  }
  function ticket() {
    const target="192.168.10.10", log=$("#log");
    let dns="192.168.10.99", observed=false, failed=false, verified=false, vlan=10, mode=0;
    const healthy=()=>dns===target && vlan===10;
    function inspect() {
      if(dns!==target) observed=true;
      return "Ethernet (index 4) · IPv4 192.168.10.70/24 · Passerelle 192.168.10.1 · DNS "+dns;
    }
    function lookup() {
      if(healthy()) {verified=true; return "Serveur : "+dns+"\npaie.lab     A     192.168.10.40";}
      failed=true;
      return "DNS "+dns+" · délai dépassé";
    }
    function update(ip) {
      dns=ip; verified=false;
      return "Serveur DNS configuré : "+dns;
    }
    function change(next) {
      mode=next;
      return ["SW-01>","SW-01#","SW-01(config)#","SW-01(config-if)#"][next];
    }
    const consoles={
      CMD:{"ipconfig /all":inspect,"nslookup paie.lab":lookup,
        "ping 192.168.10.10":()=>vlan===10?"4 envoyés, 4 reçus":"4 envoyés, 0 reçu"},
      PowerShell:{"Get-DnsClientServerAddress -InterfaceIndex 4":inspect,
        "Resolve-DnsName paie.lab":lookup,
        "Set-DnsClientServerAddress -InterfaceIndex 4 -ServerAddresses 192.168.10.10":()=>update(target),
        "Set-DnsClientServerAddress -InterfaceIndex 4 -ServerAddresses 192.168.10.99":()=>update("192.168.10.99")},
      Linux:{"hostname":()=>"dns-01","ip route":()=>"default via 192.168.10.1 dev eth0\n192.168.10.0/24 dev eth0 src 192.168.10.10",
        "systemctl is-active bind9":()=>"active","dig +short paie.lab @127.0.0.1":()=>"192.168.10.40"}
    };
    function ios() {
      const show={"show vlan brief":()=>"10 POSTES active "+(vlan===10?"Fa0/1":"")+"\n20 TEST active "+(vlan===20?"Fa0/1":"")};
      if(!mode) return {enable:()=>change(1)};
      if(mode===1) return {...show,"configure terminal":()=>change(2),disable:()=>change(0)};
      const back={end:()=>change(1),exit:()=>change(mode-1)};
      if(mode===2) return {...back,"interface fa0/1":()=>change(3)};
      for(const id of [10,20]) back["switchport access vlan "+id]=()=>{
        vlan=id; verified=false; return "Fa0/1 → VLAN "+id;
      };
      return back;
    }
    $("#console").onsubmit=e=>{
      e.preventDefault();
      const field=$("#console input"), cmd=field.value.trim(), shell=$("#shell").value;
      const map=consoles[shell] || ios();
      const match=Object.keys(map).find(k=>shell==="Linux"?k===cmd:k.toLowerCase()===cmd.toLowerCase());
      const out=cmd==="help"?Object.keys(map).join("\n"):match?map[match]():"Commande non prise en charge dans ce mode. Tapez help.";
      log.textContent+="\n"+shell+"> "+cmd+"\n"+out;
      log.scrollTop=log.scrollHeight;
      field.value=""; field.focus();
      $("#grade").textContent="";
    };
    $("#closeTicket").onclick=()=>{
      const note=$("#report").value;
      const criteria=[
        [observed,"inspecter le DNS initial"],[failed,"reproduire l’échec de résolution"],
        [healthy(),"rétablir le DNS et la connectivité"],[verified,"vérifier le nom après correction"],
        [note.includes(target)&&/paie\.lab/i.test(note)&&note.includes("192.168.10.40"),"documenter le DNS, le nom et l’adresse obtenue"]
      ];
      const missed=criteria.filter(([ok])=>!ok);
      $("#grade").textContent=(5-missed.length)+"/5 · "+(missed.length?"À compléter : "+missed.map(c=>c[1]).join(", "):"Résolu. Mission suivante : comparez le résultat avec la réponse locale de DNS-01 sous Linux.");
    };
    $("#exportTicket").onclick=()=>telecharger("INC-021.txt",log.textContent+"\n"+$("#report").value+"\n"+$("#grade").textContent);
  }
  function review(c) {
    // Associations tirées du chapitre. Les distracteurs sont expliqués à partir des fiches.
    const pool=[...c.terms];
    for(let i=pool.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    const questions=pool.slice(0,3).map((t,i)=>{
      const choices=[t,pool[(i+1)%pool.length],pool[(i+2)%pool.length]];
      const pos=Math.floor(Math.random()*3);
      [choices[pos],choices[0]]=[choices[0],choices[pos]];
      return `<div class="quiz" data-quiz="${i}" data-bonne="${pos}"><p>${esc(t.simple)}</p>
      <div class="quiz-choix">${choices.map((v,j)=>`<button class="btn quiz-btn" data-choix="${j}" data-reason="${esc(v.simple)}">${esc(v.name)}</button>`).join("")}</div>
      <p role="status" hidden class="quiz-fb" data-expl="Fiche correspondante : ${esc(t.name)}. ${esc(t.simple)}"></p></div>`;
    });
    return `<section class="block"><h2>Quiz de vocabulaire</h2>À quelle fiche correspond cette définition ?
      ${questions.join("")}<a class="btn" href="#/reviser/${encodeURIComponent(c.id)}">Réviser avec les cartes</a></section>`;
  }
  return {levels,review,dashboard,notebook,bind,labs,score,subnet,validate};
})();
