"use strict";
const Campus=(()=>{
  const key="tssr-campus";
  const fresh=()=>({reports:[],errors:[],history:[],exam:null,drafts:{},network:null});
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  const text=s=>typeof s==="string"&&s.length<=10000;
  const array=(a,fn)=>Array.isArray(a)&&a.every(fn);
  function validate(d){
    if(!d||!array(d.history,h=>integer(h.date)&&integer(h.n)&&integer(h.good)&&h.good<=h.n)||
       !array(d.errors,text)||!array(d.reports,h=>integer(h.date)&&integer(h.id)&&integer(h.score)&&text(h.note))||
       !d.drafts||Array.isArray(d.drafts)||typeof d.drafts!=="object"||!Object.values(d.drafts).every(text)) throw Error("Profil incorrect");
    if(d.basics!==undefined && (!integer(d.basics)||d.basics>steps.length)) throw Error("Progression incorrecte");
    if(d.passed!==undefined&&(!array(d.passed,n=>integer(n)&&n<steps.length)||new Set(d.passed).size!==d.passed.length))throw Error("Étapes invalides");
    if(d.visual!==undefined&&!array(d.visual,k=>["0","1","2","3","dns","cable","gateway","ports"].includes(k)))throw Error("Atelier invalide");
    if(d.resume!==undefined&&(!integer(d.resume)||d.resume>=steps.length))throw Error("Reprise invalide");
    const e=d.exam;
    if(e && (!integer(e.until)||!array(e.ids,text)||!e.ids.length||!array(e.answers,n=>integer(n)||n===null)||e.ids.length!==e.answers.length)) throw Error("Examen incorrect");
    if(d.network && !validNet(d.network)) throw Error("Réseau incorrect");
  }
  function save(){
    try {localStorage.setItem(key,JSON.stringify(state));}
    catch {if(!$("#campus-alert")) $("#main").insertAdjacentHTML("afterbegin",'<p id="campus-alert" role="alert">Stockage indisponible. Exportez votre travail avant de quitter.</p>');}
  }
  const modules=[
    ["missions","Entreprise virtuelle","Diagnostiquer un incident, choisir une intervention et rendre compte."],
    ["reseau","Atelier réseau","Construire une topologie et suivre le trajet d’un paquet."],
    ["examen","Examen blanc","Se chronométrer, comprendre les erreurs et refaire les questions difficiles."],
    ["parcours","Spécialisations","Approfondir les systèmes, les réseaux, le cloud et la défense."],
    ["portfolio","Portfolio","Relire ses interventions et exporter ses preuves de pratique."],
    ["entretien","Entretien technique","Préparer une réponse structurée et la comparer à une grille."]
  ];
  function shield(){
    const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join("");
function wire(d,col="#6effd8",delay=0){return `<path d="${d}" stroke="${col}" opacity=".28" stroke-width="2" fill="none"/><path class="cyberFlow" style="color:${col};animation-delay:-${delay}s" d="${d}" stroke="${col}" stroke-width="4" stroke-linecap="round" fill="none"/>`}
    return `<svg class="cyberArt" viewBox="0 0 500 300" aria-hidden="true">
      <defs><linearGradient id="cyberBlue" x2=".8" y2="1"><stop stop-color="#60beff"/><stop offset=".5" stop-color="#4751df"/><stop offset="1" stop-color="#312089"/></linearGradient></defs>
      <g fill="none" stroke="#8388ff">${repeat(5,i=>`<circle cx="250" cy="150" r="${42+i*27}" opacity=".42"/>`)}<circle class="cyberSpin" cx="250" cy="150" r="132" stroke-width="8" stroke-dasharray="1 9"/><circle class="cyberSpin" cx="250" cy="150" r="113" stroke="#5ee2ff" stroke-width="3" stroke-dasharray="50 80 22 203"/></g>
${repeat(8,i=>`<g transform="translate(250 150) scale(${i%2?1:-1} ${i%4<2?1:-1})">${wire(i<4?"M38 43H125L166 84H215":"M63 16H158L180 38H240",i<4?"#c78cff":"#60e8ff",i*.56)}<circle cx="215" cy="84" r="6" fill="#86ecff"/></g>`)}
<g class="cyberFloat" style="filter:drop-shadow(0 10px 20px #4110ce)"><path d="M250 45L331 79V142Q331 210 250 254Q169 210 169 142V79Z" fill="url(#cyberBlue)" stroke="#9befff" stroke-width="4"/><path d="M250 62L318 90V145Q313 201 250 237Z" fill="#251378" opacity=".7"/><path d="M250 62L318 90V145Q313 201 250 237Q187 201 182 145V90Z" fill="none" stroke="#c3bbff"/><path d="M215 144L241 170L290 117" stroke="#81fbff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g></svg>`;
  }
  // Chaque choix agit uniquement sur la scène affichée.
  const steps=[
    {
      title:"Écrire un message", intro:"Un ordinateur reçoit tes gestes et te montre le résultat. Le clavier sert à écrire, l’écran affiche le texte et la souris permet de pointer et de cliquer.",
      hint:"Imagine une machine à écrire. Les touches sont ton clavier et la feuille que tu regardes est ton écran.",
      task:"Quel outil utiliser pour taper « Bonjour » sur cet ordinateur ?",
      choices:[["mouse","Souris","Elle permet de choisir où écrire. Cherche les touches avec des lettres."],["keys","Clavier"],["screen","Écran","Cet écran affiche le message. Il faut encore le saisir avec des touches."]],
      result:"Bonjour !", why:"Tu as choisi le clavier. Sur un téléphone, il apparaît directement sur l’écran."
    },
    {
      title:"Garder ton texte", intro:"Une application est un outil qui réalise une tâche. Ici, tu écris dans une application de notes. Pour conserver le texte après avoir éteint l’ordinateur, enregistre-le dans un fichier.",
      hint:"Ton brouillon est sur une ardoise. Enregistrer, c’est le recopier dans un cahier avant d’effacer l’ardoise.",
      task:"La sauvegarde automatique est désactivée. Que fais-tu avant de fermer ta note ?",
      choices:[["file","Enregistrer sous Bonjour.txt"],["screen","Fermer sans enregistrer","Tu perdrais ce brouillon. Il est toujours là dans l’exercice, essaie de le conserver."]],
      result:"Bonjour.txt enregistré", why:"Le fichier a maintenant un nom. La fin « .txt » indique qu’il contient du texte simple."
    },
    {
      title:"Ranger et retrouver", intro:"Un dossier regroupe des fichiers. Il peut aussi contenir d’autres dossiers. Cet ensemble de branches s’appelle une arborescence.",
      hint:"Imagine une armoire appelée Documents. Dans son tiroir Cours, il y a une feuille appelée Bonjour.txt.",
      task:"Retrouve Bonjour.txt. Ouvre d’abord Documents, puis Cours et enfin le fichier.",
      folders:[["Documents","Images"],["Photos","Cours"],["Bonjour.txt","Planning.txt"]],
      result:"Bonjour !", why:"Documents → Cours → Bonjour.txt est le chemin que tu viens de suivre. C’est l’adresse de ta note dans cet ordinateur."
    },
    {
      title:"Se connecter au réseau", intro:"Un réseau relie des appareils pour qu’ils échangent des informations. Le Wi-Fi est une façon de les relier sans câble à une petite boîte, souvent appelée box.",
      hint:"La box est comme la porte de ta maison. Le Wi-Fi te permet de rejoindre la porte. Pour aller plus loin, il faut aussi que la route vers Internet soit ouverte.",
      task:"Ton ordinateur indique « Wi-Fi désactivé ». Le réseau de la maison est déjà enregistré. Comment le rejoindre sans câble ?",
      choices:[["file","Ouvrir Bonjour.txt","Ta note est sur l’ordinateur. L’ouvrir ne change rien à la connexion."],["wifi","Activer le Wi-Fi"],["mouse","Brancher une souris","La souris sert à pointer. Cherche le réglage de la connexion sans fil."]],
      result:"Connecté à Maison", why:"Ton ordinateur est relié à la box. Pour vérifier l’accès à Internet, essaie ensuite d’ouvrir un site."
    },
    {
      title:"Ouvrir une page web", intro:"Un navigateur, comme Firefox ou Safari, est une application qui affiche des sites. Tu écris l’adresse du site dans la barre en haut de sa fenêtre.",
      hint:"Un navigateur ressemble à un taxi. Tu lui donnes une adresse, il va chercher la page pour toi.",
      task:"Internet fonctionne. Où saisir l’adresse du site de ton école pour lire une annonce ?",
      choices:[["web","Dans le navigateur"],["file","Dans Bonjour.txt","Le fichier garderait l’adresse comme du texte. Choisis l’application qui affiche des sites."]],
      result:"École · Cours à 9 h", why:"Le navigateur a demandé la page à un autre ordinateur, le serveur, qui lui a envoyé l’annonce."
    },
    {
      title:"Protéger ton compte", intro:"Un compte est ton espace personnel. Un message prétend venir de l’école et menace de fermer ton compte si tu ne donnes pas ton mot de passe immédiatement.",
      hint:"Ton mot de passe est comme la clé de chez toi. Si une personne inconnue la réclame, vérifie son identité par un autre moyen.",
      task:"Comment vérifier ce message sans donner ton mot de passe ?",
      choices:[["web","Suivre le lien du message","Ce lien pourrait mener à une copie du site. Utilise un contact que tu connais déjà."],["keys","Répondre avec mon mot de passe","Même le service informatique n’a pas besoin de ton mot de passe. Garde-le secret."],["phone","Appeler le numéro habituel de l’école"]],
      result:"Compte protégé", why:"L’école confirme que le message est faux. Cette tentative de te tromper s’appelle l’hameçonnage. Signale le message à l’école."
    }
  ];
  steps.push(...simulations);
  const starts=workshops.map((w,i)=>workshops.slice(0,i).reduce((n,g)=>n+g[1],0));
  let state=fresh();
  try {
    const raw=localStorage.getItem(key);
    if(raw){const saved=JSON.parse(raw);validate(saved);state=saved;}
  } catch {}
  const passed=new Set(state.passed||Array.from({length:state.basics||0},(_,i)=>i));
  const done=()=>passed.size;
  const firstFree=()=>Math.max(0,steps.findIndex((_,i)=>!passed.has(i)));
  function remember(index){
    state.resume=index;
    state.passed=[...passed];
    state.basics=done();
    save();
  }
  const basicsLabel=()=>done()===steps.length?"Revoir les bases":done()?"Reprendre mes premiers pas":"Je pars de zéro";
  function invitation(){
    return `<a class="firstLink" href="#/campus/debut"><strong>${basicsLabel()} →</strong><span>Ordinateur, systèmes et réseaux · ${done()} sur ${steps.length} étapes réussies</span></a>`;
  }
  const drawings={
    mouse:'<rect x="7" y="2" width="10" height="20" rx="5"/><path d="M12 2v7M7 9h10"/>',
    keys:'<rect x="1" y="5" width="22" height="14" rx="2"/><path d="M5 9h.2M9 9h.2M13 9h.2M17 9h.2M5 12h.2M9 12h.2M13 12h.2M17 12h.2M8 15h8"/>',
    screen:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M7 21h10"/>',
    file:'<path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h4"/>',
    folder:'<path d="M2 5h8l2 3h10v12H2zM2 10h20"/>',
    wifi:'<path d="M2 8q10-9 20 0M5 12q7-7 14 0M8 16q4-4 8 0M12 20h.1"/>',
    web:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
    phone:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>'
  };
  const icon=id=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${drawings[id]}</svg>`;
  function lab(root,step,group,success){
    let pos=0;
    const history=[];
    const choices=root.querySelector(".firstChoices"),feedback=root.querySelector('[role="status"]');
    const order=shuffle(step.actions.map((_,i)=>i).concat(-1));
    const inputLabel=action=>{
      if(/^>\d+$/.test(action))return "Nombre attendu, sans unité";
      if(/^>\d+\./.test(action))return "Saisis les quatre nombres séparés par des points";
      if(action===">lea.martin"||action===">Stage")return "Nom à saisir";
      return "Commande à saisir dans le terminal simulé";
    };
    function draw(){
      const [action]=step.actions[pos];
      const typing=action.startsWith(">");
      const remaining=order.filter(i=>i===-1||i>=pos&&!step.actions[i][0].startsWith(">"));
      const previous=history.at(-1);
      choices.innerHTML=`<div class="labState" aria-live="polite">
        <small>Geste ${pos+1} sur ${step.actions.length}</small>
        <div class="labFlow">${icon(workshops[group][2])}<span></span>${icon(group===3||group===4||group===7?"wifi":"screen")}</div>
        ${previous?`<strong>${esc(previous)}</strong>`:""}
        </div>
        ${typing?`<form><label for="labEntry">${inputLabel(action)}</label><input id="labEntry" required autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="100"><button class="btn" type="submit">Valider</button></form>`:
        remaining.map(i=>`<button class="btn" data-act="${i}">${esc(i===-1?step.trap:step.actions[i][0])}</button>`).join("")}
        <details><summary>Indice pour ce geste</summary> ${esc(action.replace(/^>/,""))}</details>`;
      if(typing){
        const field=choices.querySelector("input");
        choices.querySelector("form").onsubmit=e=>{
          e.preventDefault();
          const normalize=s=>s.trim().replace(/\s+/g," ");
          const value=normalize(field.value),target=action.slice(1);
          if(value===target||([3,7].includes(group)&&value.toLowerCase()===target.toLowerCase()))advance();
          else{warn("Vérifie les chiffres, les espaces et les majuscules. Ouvre l’indice pour voir la saisie attendue.");field.focus();}
        };
      }else choices.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>{
        const i=Number(b.dataset.act);
        if(i===pos)advance();
        else warn(i===-1?step.reason:"Ce geste vient plus tard. Il faut d’abord effectuer l’action suivante : "+action+".");
      });
      if(pos){
        choices.querySelector("input,button").focus({preventScroll:true});
        choices.scrollIntoView({block:"nearest"});
      }
    }
    function warn(message){
      feedback.textContent=message;
      feedback.scrollIntoView({block:"nearest"});
    }
    function advance(){
      feedback.textContent="";
      history.push(step.actions[pos++][1]);
      if(pos===step.actions.length)success(history);
      else draw();
    }
    draw();
  }
  function basics(root){
    let alone=false;
    const levels=[["Découverte",[0]],["Initiation",[1,2]],["Apprenti",[3,4]],["Technicien",[5,6,7]],["Professionnel",[9]],["Cybersécurité",[8]]];
    function milestones(){
      return levels.map(([label,groups],i)=>{
        const ids=groups.flatMap(g=>Array.from({length:workshops[g][1]},(_,n)=>starts[g]+n));
        const count=ids.filter(n=>passed.has(n)).length;
        return `<button type="button" data-go="${ids.find(n=>!passed.has(n))??ids[0]}"><small>${i+1} · ${count}/${ids.length} ${count===ids.length?"✓":""}</small>${label}</button>`;
      }).join("");
    }
    let index=state.resume??firstFree();
    const jump=n=>{index=n;remember(n);show();};
    function catalog(){
      return workshops.map(([title,count],g)=>{
        const start=starts[g],list=steps.slice(start,start+count);
        const score=list.filter((_,k)=>passed.has(start+k)).length;
        return `<details><summary>${title} · ${score}/${count}</summary>${list.map((s,k)=>`<button type="button" data-go="${start+k}">${passed.has(start+k)?"✓ ":""}${start+k+1}. ${s.title}</button>`).join("")}</details>`;
      }).join("");
    }
    function show(depth=0){
      const group=starts.filter(n=>index>=n).length-1;
      const step=steps[index], path=["Ce PC","Documents","Cours"].slice(0,depth+1).join(" → ");
      const options=step.folders?step.folders[depth].map(name=>[
        depth===2?"file":"folder",name,name===["Documents","Cours","Bonjour.txt"][depth]?null:"Regarde le chemin demandé. Tu es encore dans "+path+"."
      ]):step.choices||[];
      root.innerHTML=`<div class="firstLesson">
        <details class="labMap"><summary>Choisir une simulation · ${done()}/60 réussies</summary>${catalog()}</details>
        <div class="milestones"><details><summary>Mes six niveaux</summary><div>${milestones()}</div></details></div>
        <small>${workshops[group][0]} · Simulation ${index+1}/60</small>
        <progress value="${done()}" max="${steps.length}" aria-label="Étapes réussies"></progress>
        <h2 tabindex="-1">${step.title}</h2><p>${step.intro}</p>
        ${Ateliers.coach(null,alone)}
        <h3>${step.task}</h3>
        <div class="miniPC"><div class="miniTitle"><i></i>${step.folders?path:step.actions?"Laboratoire isolé · simulation":"Mon ordinateur"}</div>
        <div class="firstChoices">${options.map(([id,label])=>`<button class="btn" type="button">${icon(id)}${label}</button>`).join("")}</div></div>
        <div role="status"></div>
        ${index?'<button class="btn" id="backStep">← Étape précédente</button>':""}
        </div>`;
      const choices=root.querySelector(".firstChoices"), feedback=root.querySelector('[role="status"]');
      const demo=step.actions?step.actions.map(([a])=>a.replace(/^>/,"")).join(" → "):
        step.folders?"Documents → Cours → Bonjour.txt":options.find(o=>!o[2])[1]+(index===0?" → tape Bonjour → Valider":"");
      const example=step.actions?step.actions[0][0].replace(/^>/,"")+" → "+step.actions[0][1]:step.result+" · "+step.why;
      Ateliers.bindCoach(root,[step.hint,example,demo],value=>alone=value);
      root.querySelector(".milestones").onclick=root.querySelector(".labMap").onclick=e=>{
        const target=e.target.closest("[data-go]");
        if(target)jump(Number(target.dataset.go));
      };
      if(index)root.querySelector("#backStep").onclick=()=>jump(index-1);
      if(step.actions)lab(root,step,group,success);
      else choices.querySelectorAll("button").forEach((button,i)=>button.onclick=()=>{
        const reason=options[i][2];
        if(reason){feedback.innerHTML=`<p>${reason} Tu peux réessayer.</p>`;return;}
        if(step.folders && depth<2){show(depth+1);return;}
        if(index===0){
          choices.innerHTML='<form><label for="greeting">Tape Bonjour avec ton clavier</label><input id="greeting" type="text" autocomplete="off" maxlength="20" required><button class="btn" type="submit">Valider</button></form>';
          feedback.textContent="";
          const field=choices.querySelector("input");
          field.focus();
          choices.querySelector("form").onsubmit=event=>{
            event.preventDefault();
            if(field.value.trim().toLowerCase()!=="bonjour"){
              feedback.textContent="Essaie encore. Recopie le mot Bonjour, sans ponctuation.";
              field.focus();
              return;
            }
            success();
          };
          return;
        }
        success();
      });
      function success(history){
        passed.add(index);
        const nextIndex=steps.findIndex((_,i)=>i>index&&!passed.has(i));
        const follow=nextIndex<0?firstFree():nextIndex;
        remember(done()===steps.length?0:follow);
        root.querySelector("progress").value=done();
        root.querySelector(".milestones details div").innerHTML=milestones();
        root.querySelector(".labMap").innerHTML=`<summary>Choisir une simulation · ${done()}/60 réussies</summary>${catalog()}`;

        choices.innerHTML=history?`<ol class="labTrace">${history.map(line=>"<li>"+esc(line)+"</li>").join("")}</ol>`:`<strong>✓ ${step.result}</strong>`;
        feedback.innerHTML=`<p>${step.why}</p>${done()===steps.length?
          '<h3>Tu as réussi les 60 simulations !</h3><a class="btn btn-primary" href="#/campus/missions">Entreprise virtuelle →</a>':
          '<button class="btn btn-primary" id="nextStep">Étape suivante → '+steps[follow].title+'</button>'}
          ${index===5?'<p><a href="#/cours/m01">Premier cours · Les outils du quotidien →</a></p>':""}`;
        const next=feedback.querySelector("#nextStep");
        if(next)next.onclick=()=>jump(follow);
        feedback.querySelector(".btn").focus();
      }
      if(depth) choices.querySelector("button").focus();
      else root.querySelector("h2").focus({preventScroll:true});
      if(depth===0)window.scrollTo(0,0);
    }
    show();
  }
  function banner(last){
    const latest=state.history.at(-1);
    const action=state.exam||state.errors.length?"examen":"missions";
    const guided=!last && done()<steps.length;
    const route=guided?"#/campus/debut":last?"#/cours/"+encodeURIComponent(last.id):"#/cours/m01";
    return `<div class="cyberHero">
      <div class="cyberCopy">
        <div class="cyberKicker"><i></i>TSSR Academy · ${last?"En cours":"Bienvenue"}</div>
        <h1>${last?"Reprendre<br><span>ma formation.</span>":guided?"L’informatique<br><span>pas à pas.</span>":"Prêt pour ton<br><span>premier cours ?</span>"}</h1>
        <p>${last?esc(last.title):guided?"60 simulations pour découvrir ton ordinateur, Windows, Linux et les réseaux. Tu peux te tromper et réessayer à ton rythme.":"Découvre les outils du quotidien."}</p>
      </div>
      ${shield()}
      <a class="btn cyberCTA" href="${route}">${guided?basicsLabel():last?"Continuer le cours":"Commencer ma formation"} <span aria-hidden="true">→</span></a>
      <button id="cyberMotion" type="button" aria-label="Animations de la bannière" aria-pressed="true">Pause</button>
    </div>
    ${guided?"":invitation()}
    ${guided && !latest && !state.exam && !state.reports.length ? `<div class="cyberSummary"><h2>À ton rythme</h2><a href="#/cours">Tous les cours →</a></div><p class="muted small">Chaque étape réussie est mémorisée dans ce navigateur.</p>` : `<div class="cyberSummary"><h2>Mon tableau de bord</h2>
      <a href="#/campus/${action}">${state.exam?"Reprendre l’examen":state.errors.length?"Revoir mes erreurs":"Prendre un ticket"} →</a>
    </div>
    <p class="muted small">${state.reports.length?state.reports.length+" intervention"+(state.reports.length>1?"s":""):"Première intervention à réaliser"} · ${latest?"Dernier examen "+latest.good+"/"+latest.n:"Premier examen à passer"}</p>`} `;
  }
  function bindMotion(){
    const toggle=$("#cyberMotion");
    if(!toggle)return;
    let enabled=!matchMedia("(prefers-reduced-motion: reduce)").matches;
    try{if(localStorage.getItem("tssr-motion")==="off")enabled=false;}catch{}
    function update(){
      toggle.closest(".cyberHero").classList.toggle("still",!enabled);
      toggle.setAttribute("aria-pressed",String(enabled));
      toggle.textContent=enabled?"Pause":"Animer";
    }
    toggle.onclick=()=>{
      enabled=!enabled;update();
      try{localStorage.setItem("tssr-motion",enabled?"on":"off");}catch{}
    };
    update();
  }
  const menu=()=>`<nav class="campusCards" aria-label="Ateliers">${modules.map(([id,title,desc],i)=>`<a href="#/campus/${id}"><small>0${i+1} &nbsp; / &nbsp; TSSR</small><h2>${title} ↗</h2><span>${desc}</span></a>`).join("")}</nav>`;
  function page(id){
    if(id==="visuel")return '<a href="#/campus/debut">← Mes premiers pas</a><h1>Ateliers visuels</h1><section id="studio"></section>';
    if(id==="debut")return '<a href="#/cours">← Tous les cours</a><h1>Mes premiers pas</h1><a class="visualLink" href="#/campus/visuel">Ateliers visuels → <span>Mon PC · Réseau · Windows · Linux · Dépannage</span></a><section id="studio"></section>';
    const m=modules.find(m=>m[0]===id);
    return m?`<a href="#/campus">← Tous les ateliers</a><h1>${m[1]}</h1><section class="workshop studio" id="studio"></section>`:
      `<h1>Campus</h1>${menu()}<div class="row"><a class="btn" href="#/labs">Laboratoires</a><a class="btn" href="#/reviser">Cartes du jour</a><a class="btn" href="#/cours">Catalogue de cours</a></div>`;
  }
  const shuffle=a=>{
    const out=[...a];
    for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
    return out;
  };
  let clock;
  async function exam(root){
    root.textContent="Chargement des questions…";
    const list=(await Api.chapters()).items; // modules et cours complémentaires
    const bank=new Map();
    for(const entry of list){
      if(!root.isConnected) return;
      const c=entry.extra?.quiz?entry:await Api.chapter(entry.id);
      (c.extra.quiz||[]).forEach((q,i)=>bank.set(c.id+"-"+i,{...q,course:c.id,title:c.title}));
    }
    if(!root.isConnected) return;
    if(state.exam?.ids.some(id=>!bank.has(id))) {state.exam=null;save();}
    const mistakes=state.errors.filter(id=>bank.has(id));
    function start(ids){
      const picks=shuffle(ids).slice(0,20);
      state.exam={ids:picks,answers:picks.map(()=>null),until:Date.now()+60000*picks.length};
      save();run();
    }
    function run(){
      const e=state.exam;
      const finish=()=>{
        clearInterval(clock);
        if(!state.exam) return;
        const wrong=e.ids.filter((id,i)=>e.answers[i]!==bank.get(id).bonne);
        const good=e.ids.length-wrong.length;
        state.errors=[...new Set([...state.errors.filter(id=>!e.ids.includes(id)),...wrong])];
        state.history.push({date:Date.now(),good,n:e.ids.length});
        state.exam=null;save();
        root.innerHTML=`<h2>Résultat · ${good}/${e.ids.length}</h2><p>${wrong.length} réponse(s) à revoir.</p>
         <button class="btn" id="again">Retour aux entraînements</button>
         ${e.ids.map((id,i)=>{
           const q=bank.get(id);
           return `<article class="correction"><h3>${e.answers[i]===q.bonne?"✓":"À revoir ·"} ${esc(q.q)}</h3>
             <p>Votre réponse · ${esc(q.choix[e.answers[i]]??"Sans réponse")}</p>
             <b>Réponse attendue · ${esc(q.choix[q.bonne])}</b><p>${esc(q.explication)}</p>
             <a href="#/cours/${q.course}">${esc(q.title)}</a></article>`;
         }).join("")}`;
        $("#again").onclick=()=>render();
        root.scrollIntoView();
      };
      root.innerHTML=`<div class="timer"><b id="remain"></b> <span id="answered"></span> <button class="btn" id="finish">Terminer</button></div>
        ${e.ids.map((id,i)=>{
          const q=bank.get(id);
          return `<fieldset><legend>${i+1}. ${esc(q.q)}</legend>${q.choix.map((a,j)=>`<label><input type="radio" name="q${i}" value="${j}" ${e.answers[i]===j?"checked":""}> ${esc(a)}</label>`).join("")}</fieldset>`;
        }).join("")}`;
      const tick=()=>{
        if(!root.isConnected){clearInterval(clock);return;}
        const n=Math.ceil((e.until-Date.now())/1000);
        if(n<=0) return finish();
        $("#remain").textContent=Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
        $("#answered").textContent=e.answers.filter(x=>x!==null).length+"/"+e.ids.length;
      };
      root.onchange=event=>{
        if(!state.exam||Date.now()>=e.until) return tick();
        const field=event.target;
        e.answers[Number(field.name.slice(1))]=Number(field.value);save();tick();
      };
      $("#finish").onclick=()=>{if(confirm("Remettre la copie ? Les réponses manquantes comptent comme erreurs."))finish();};
      clock=setInterval(tick,500);tick();
    }
    if(state.exam) return run();
    root.innerHTML=`<h2>Session TSSR · entraînement non officiel</h2><p>Une minute par question, une réponse par question. Le chronomètre continue si vous quittez la page. Les réponses sont enregistrées localement. Le corrigé apparaît après remise de la copie.</p>
      <div class="row"><button id="begin" class="btn btn-primary">Commencer · ${Math.min(bank.size,20)} questions</button>
      <button id="retry" class="btn" ${mistakes.length?"":"disabled"}>Mes erreurs · ${mistakes.length}</button></div>
      <h3>Historique</h3>${state.history.slice(-10).reverse().map(h=>`<p>${new Date(h.date).toLocaleString("fr-FR")} · ${h.good}/${h.n}</p>`).join("")||"Aucune session terminée."}`;
    $("#begin").onclick=()=>start(bank.keys());
    $("#retry").onclick=()=>start(mistakes);
  }
  // Sujet, priorité, cours, diagnostic, constat, action autorisée, erreur, conséquence, validation.
  const cases=[
    ["Support · Impossible d’imprimer","P3","win-02","Get-Service -Name Spooler","Spooler : Stopped. L’imprimante répond et les autres postes impriment.","Relancer le spouleur local après contrôle de la file","Réinstaller toutes les imprimantes","La file reste bloquée tant que le service est arrêté.","Page de test imprimée et file locale vide"],
    ["RH · Ouverture de session refusée","P2","cp2-02","Get-ADUser lea -Properties LockedOut","LockedOut=True. Identité confirmée. Un ancien appareil présente un mot de passe périmé.","Corriger la source des échecs puis déverrouiller le compte selon la procédure","Déverrouiller sans traiter les tentatives répétées","Les échecs continuent et provoquent un nouveau verrouillage.","Connexion réussie et absence de nouveaux verrouillages"],
    ["Commercial · Adresse 169.254.8.11","P2","cp2-04","Get-DhcpServerv4ScopeStatistics","Étendue active, 0 adresse libre. Une extension contiguë a été réservée et approuvée.","Étendre la plage autorisée puis renouveler le bail","Affecter au hasard une adresse dans la plage dynamique","Un bail actif peut entrer en conflit avec le poste.","ipconfig /all montre une adresse du plan et un bail valide"],
    ["Comptabilité · Partage en lecture seule","P2","cp2-03","Get-SmbShareAccess -Name Compta","Le groupe métier a Read sur le partage et Modification en NTFS. Écriture approuvée pour ce groupe.","Accorder Change sur le partage au groupe métier uniquement","Accorder le contrôle total NTFS à tout le monde","Le partage reste en lecture seule et les droits locaux sont excessifs.","Création puis suppression d’un fichier témoin et refus hors groupe"],
    ["Direction · Verrouillage non appliqué","P2","ad-02","gpresult /scope computer /r","La GPO manque. Le PC est dans une OU de transit au lieu de Direction.","Vérifier les autres stratégies puis déplacer le poste vers son OU approuvée","Lier la stratégie à tout le domaine","Tous les postes sont touchés, y compris les bornes en libre-service.","GPO visible dans gpresult et verrouillage après le délai prévu"],
    ["Informatique · VLAN 20 inaccessible","P1","res-03","show interfaces trunk","Le trunk transporte les VLAN 10 et 99. Le VLAN 20 existe des deux côtés et son transport est autorisé.","Ajouter le VLAN 20 à la liste existante sur le trunk concerné","Remplacer la liste des VLAN par 20","Les VLAN 10 et 99 perdent le transit et la gestion distante peut être coupée.","Les trois VLAN transitent et la gestion reste accessible"],
    ["Support · Portail indisponible","P1","lin-02","systemctl status nginx","Échec après changement de configuration. Le journal signale une directive inconnue.","Restaurer le fichier validé, contrôler avec nginx -t puis démarrer le service","Redémarrer la VM sans vérifier la configuration","La directive invalide persiste au redémarrage.","Test HTTP attendu et absence de nouvelle erreur dans le journal"],
    ["RH · Dossier supprimé à 14 h","P1","cp8-02","Consulter le catalogue des sauvegardes","Point sain à 13 h 50. Perte maximale acceptée de 15 minutes. Des fichiers récents existent encore.","Restaurer à part puis comparer le contenu et les ACL avant fusion validée","Écraser immédiatement tout le partage","Les modifications postérieures à 13 h 50 risquent de disparaître.","Fichiers témoins lisibles, droits vérifiés et validation RH"],
    ["SOC · Alerte sur un poste","P1","sec-02","Corréler la chronologie EDR et les journaux du poste","Exécution inattendue confirmée. La procédure autorise le confinement par le SOC.","Alerter le SOC, isoler selon procédure et préserver les traces","Réinstaller directement le système","Les traces utiles à l’enquête sont perdues.","Confinement confirmé et preuves horodatées remises au SOC"],
    ["Comptabilité · Volume Linux saturé","P2","lin-01","df -h /var","/var à 100 %. Des archives de journaux hors rétention sont identifiées et leur archivage est autorisé.","Déplacer les archives validées et rétablir la rotation","Effacer tous les journaux actifs","Des preuves disparaissent et les fichiers ouverts peuvent encore occuper le disque.","Espace libéré, écritures applicatives et rotation vérifiées"],
    ["Commercial · Alerte de certificat","P2","cp7-04","Comparer nom DNS, chaîne et dates du certificat","Nom correct, horloge juste, certificat expiré hier. Nouveau certificat approuvé disponible.","Installer la chaîne renouvelée puis recharger le service après validation","Désactiver la validation TLS des postes","Les utilisateurs ne peuvent plus vérifier correctement l’identité du serveur.","Chaîne approuvée et nouveau certificat présenté pour le bon nom"],
    ["Direction · Nouvelle collaboratrice","P3","cp2-02","Comparer la demande RH et la matrice des habilitations","Arrivée validée. Accès lecture Direction uniquement. Le poste du prédécesseur conserve des droits financiers.","Créer une identité nominative et affecter le groupe de lecture prévu","Copier tous les groupes du prédécesseur","La nouvelle recrue hérite d’autorisations financières injustifiées.","Lecture autorisée, modification et accès financier refusés"]
  ];
  const ticketName=i=>"INC-"+String(101+i);
  function missions(root){
    const renderQueue=()=>{
      root.innerHTML=`<small>ATELIER NORD · 50 SALARIÉS · SIMULATION</small><h2>File du support</h2>
      <p>P1 critique · P2 haute · P3 normale. Chaque action proposée s’applique uniquement au dossier fictif.</p>
      <label>Filtrer <select id="queue"><option value="">Toutes les priorités</option><option>P1</option><option>P2</option><option>P3</option></select></label>
      <div id="tickets"></div>`;
      const filter=()=>{
        $("#tickets").innerHTML=cases.map(([title,p],i)=>{
          const last=state.reports.filter(h=>h.id===i).at(-1);
          if($("#queue").value&&!$("#queue").value.includes(p))return "";
          return `<button data-case="${i}"><strong>${ticketName(i)} · ${p}</strong><span>${title}</span><small>${last?last.score===5?"Résolu":"À reprendre":"Nouveau"}</small></button>`;
        }).join("");
        root.querySelectorAll("[data-case]").forEach(b=>b.onclick=()=>open(Number(b.dataset.case)));
      };
      $("#queue").onchange=filter;filter();
    };
    function open(i){
      const [title,p,course,diagnosis,fact,fix,bad,impact,verify]=cases[i];
      const last=state.reports.filter(h=>h.id===i).at(-1);
      const project="ticket"+i;
      root.innerHTML=`<button id="backQueue" class="btn">← File du support</button>
        <h2>${ticketName(i)} · ${title}</h2><p>${p} · ${p==="P1"?"Avancé":p==="P2"?"Intermédiaire":"Débutant"}</p>
        ${last&&last.score<5?`<p class="alert">Reprise après intervention · ${last.actionFailed?impact:"La preuve ou la documentation est incomplète."}</p>`:""}
        <p>Identifie la cause avant de modifier le système. Les autorisations se limitent à la correction ciblée.</p>
        <div id="steps"></div><a href="#/cours/${course}">Consulter le cours associé</a>`;
      $("#backQueue").onclick=renderQueue;
      const steps=$("#steps");
      const results=[];
      const phases=[
        ["Choisir un contrôle initial",diagnosis,cases[(i+3)%cases.length][3],fact,"Ce contrôle ne permet pas de trancher. Le support transmet le résultat du contrôle pertinent. "+fact],
        ["Choisir l’intervention",fix,bad,"Changement ciblé appliqué.",impact+" L’équipe revient à l’état initial."],
        ["Choisir la preuve de résolution",verify,"Le changement apparaît dans le journal du technicien","Ce test mesure le service rendu.","Une trace d’intervention ne prouve pas le retour du service."]
      ];
      function step(k){
        const [label,correct,other]=phases[k];
        const block=document.createElement("fieldset");
        block.innerHTML=`<legend>${k+1} · ${label}</legend>`;
        for(const answer of shuffle([correct,other])){
          const b=document.createElement("button");
          b.className="btn";b.textContent=answer;
          b.onclick=()=>{
            const ok=answer===correct;results.push(ok);
            block.querySelectorAll("button").forEach(x=>x.disabled=true);
            b.setAttribute("aria-pressed","true");
            block.insertAdjacentHTML("beforeend",`<p role="status">${phases[k][ok?3:4]}</p>`);
            if(k<2)step(k+1);else documentCase();
          };
          block.append(b);
        }
        steps.append(block);
      }
      function documentCase(){
        steps.insertAdjacentHTML("beforeend",`<form id="documentCase">
          <label><input id="approval" type="checkbox"> J’ai contrôlé le périmètre et prévu un retour arrière.</label>
          <label>Compte rendu anonymisé · cause, action et contrôle<textarea required minlength="30" maxlength="4000" id="ticketNote">${esc(state.drafts[project])}</textarea></label>
          <button class="btn btn-primary">Soumettre mon intervention</button></form>`);
        $("#ticketNote").oninput=e=>{state.drafts[project]=e.target.value;save();};
        $("#documentCase").onsubmit=e=>{
          e.preventDefault();
          const note=$("#ticketNote").value.trim();
          const checks=[...results,$("#approval").checked,note.length>=30];
          const score=checks.filter(Boolean).length;
          state.reports.push({id:i,date:Date.now(),score,note,actionFailed:!results[1],checks});
          state.drafts[project]=note;save();
          e.target.outerHTML=`<article class="correction"><h3>${score}/5 · ${score===5?"Résolu":"À reprendre"}</h3>
            <p>${checks.map((v,j)=>(v?"✓ ":"× ")+["Diagnostic","Action","Vérification","Précautions déclarées","Note de 30 caractères"][j]).join(" · ")}</p>
            <p>Correction · ${diagnosis} → ${fix} → ${verify}.</p>
            <p>La qualité du texte doit être relue avec un formateur.</p>
            <a href="#/campus/portfolio">Voir le portfolio</a></article>`;
        };
      }
      step(0);
    }
    renderQueue();
  }
  function portfolio(root){
    const entries=state.reports.filter(h=>cases[h.id]);
    const lines=entries.map(h=>[ticketName(h.id)+" · "+cases[h.id][0],new Date(h.date).toLocaleString("fr-FR")+" · "+h.score+"/5",h.note].join("\n"));
    root.innerHTML=`<h2>${new Set(entries.filter(h=>h.score===5).map(h=>h.id)).size}/${cases.length} dossiers résolus au moins une fois</h2>
      <p>Exercices simulés. Relisez et anonymisez vos notes avant tout partage.</p>
      ${lines.length?'<button class="btn" id="reportExport">Exporter les interventions</button>':'<a href="#/campus/missions">Prendre un premier ticket</a>'}
      ${lines.reverse().map(s=>`<pre class="note">${esc(s)}</pre>`).join("")}`;
    if(lines.length)$("#reportExport").onclick=()=>telecharger("portfolio-tssr.txt","TSSR · interventions simulées\n\n"+lines.join("\n\n"));
  }
  // Un commutateur, ports d’accès, un routeur à deux interfaces et deux /24.
  function validNet(net){
    return typeof net.routing==="boolean"&&typeof net.allow==="boolean"&&Array.isArray(net.nodes)&&net.nodes.length>=2&&net.nodes.length<=8&&
      net.nodes.every(n=>[10,20].includes(n.vlan)&&[10,20].includes(n.subnet)&&integer(n.host)&&n.host>=2&&n.host<=254&&[0,10,20].includes(n.gateway)&&typeof n.up==="boolean");
  }
  function trace(net,from,to){
    const src=net.nodes[from],dst=net.nodes[to],path=[];
    const fail=reason=>({ok:false,path:[...path,reason]});
    if(from===to)return fail("Choisir deux machines différentes.");
    if(!src.up||!dst.up)return fail("Couche 1 · vérifier le câble des deux postes.");
    if([src,dst].some(a=>net.nodes.some(b=>a!==b&&b.up&&a.vlan===b.vlan&&a.subnet===b.subnet&&a.host===b.host)))return fail("Conflit IPv4 dans le même VLAN. Corriger le doublon avant le test.");
    path.push("PC"+(from+1)+" → SW1 · VLAN "+src.vlan);
    if(src.subnet===dst.subnet){
      if(src.vlan!==dst.vlan)return fail("ARP direct sans réponse. Les deux hôtes se croient voisins mais leurs domaines de diffusion sont séparés.");
      path.push("ARP direct · la destination est dans le même /24. SW1 apprend les adresses MAC.");
    } else {
      if(src.gateway!==src.subnet||src.vlan!==src.subnet)return fail("Passerelle source absente ou inaccessible sur ce port.");
      path.push("ARP pour 192.168."+src.gateway+".1 puis trame vers R1.");
      if(!net.routing)return fail("R1 ne transfère pas les paquets entre ses interfaces.");
      if(!net.allow)return fail("La règle inter-VLAN bloque ICMP.");
      path.push("R1 décrémente le TTL, choisit le /24 connecté et reconstruit la trame.");
      if(dst.vlan!==dst.subnet)return fail("ARP de R1 sans réponse sur le VLAN "+dst.subnet+".");
      if(dst.gateway!==dst.subnet)return fail("Requête livrée, mais aucune route de retour valide sur la destination.");
    }
    return {ok:true,path:[...path,"PC"+(to+1)+" répond · aller-retour ICMP simulé réussi."]};
  }
  function network(root){
    const node=(v,h)=>({vlan:v,subnet:v,host:h,gateway:v,up:true});
    const base=()=>({nodes:[node(10,11),node(20,12)],routing:true,allow:true});
    let net=state.network||base(),from=0,to=1;
    const select=(name,values,value,label,format=String)=>`<label>${label} <select name="${name}">${values.map(v=>`<option value="${v}" ${v===value?"selected":""}>${format(v)}</option>`).join("")}</select></label>`;
    function draw(){
      const ids=net.nodes.map((_,i)=>i);
      root.innerHTML=`<h2>Relier deux réseaux /24</h2><p>Modèle isolé · un commutateur SW1, deux VLAN et un routeur R1 avec les interfaces 192.168.10.1 et 192.168.20.1. Modifiez le câblage, les adresses et la politique ICMP puis testez les deux sens.</p>
      <div class="row"><button id="newPC" class="btn" ${ids.length>=8?"disabled":""}>Ajouter un poste</button><button class="btn" id="fault">Panne aléatoire</button><button class="btn" id="resetNet">Réinitialiser</button></div>
      <form id="networkForm">
      <div class="netmap"><b>R1 · ${net.routing?"routage actif":"routage arrêté"}</b><br>│<br><b>SW1</b>
      <div>${net.nodes.map((n,i)=>`<span class="${n.up?"":"down"}">PC${i+1} · ${n.up?"VLAN "+n.vlan:"débranché"}<br>192.168.${n.subnet}.${n.host}</span>`).join("")}</div></div>
      <div class="row"><label><input type="checkbox" name="routing" ${net.routing?"checked":""}> Routage</label>
      <label><input type="checkbox" name="allow" ${net.allow?"checked":""}> Autoriser ICMP entre VLAN</label></div>
      <div class="machineGrid">${net.nodes.map((n,i)=>`<fieldset><legend>PC${i+1} · Fa0/${i+1}</legend>
        <label><input name="up${i}" type="checkbox" ${n.up?"checked":""}> Câble branché</label>
        ${select("vlan"+i,[10,20],n.vlan,"VLAN")}
        ${select("subnet"+i,[10,20],n.subnet,"Réseau",v=>"192.168."+v+".0/24")}
        <label>Dernier octet <input type="number" required min="2" max="254" name="host${i}" value="${n.host}"></label>
        ${select("gateway"+i,[0,10,20],n.gateway,"Route par défaut",v=>v?"192.168."+v+".1":"Aucune")}
        </fieldset>`).join("")}</div>
        ${select("from",ids,from,"De",i=>"PC"+(i+1))}${select("to",ids,to,"Vers",i=>"PC"+(i+1))}
        <button class="btn btn-primary">Appliquer et tester</button></form>
        <ol id="packet" role="status"></ol><p>Les modifications sont enregistrées au moment du test. La panne aléatoire remplace la topologie par un exercice à deux postes.</p>`;
      $("#networkForm").onsubmit=e=>{
        e.preventDefault();const f=new FormData(e.target);
        net={routing:f.has("routing"),allow:f.has("allow"),nodes:ids.map(i=>({vlan:+f.get("vlan"+i),subnet:+f.get("subnet"+i),host:+f.get("host"+i),gateway:+f.get("gateway"+i),up:f.has("up"+i)}))};
        from=+f.get("from");to=+f.get("to");
        if(!validNet(net))return;
        persist();const result=trace(net,from,to);
        $("#packet").innerHTML=result.path.map(s=>"<li>"+esc(s)+"</li>").join("");
        $("#packet").scrollIntoView({block:"center"});
      };
      $("#newPC").onclick=()=>{net.nodes.push(node(10,11+ids.length));persist();};
      $("#resetNet").onclick=()=>{net=base();from=0;to=1;persist();};
      $("#fault").onclick=()=>{
        net=base();from=0;to=1;
        shuffle([()=>net.routing=false,()=>net.allow=false,()=>net.nodes[0].up=false,()=>net.nodes[1].gateway=0,()=>net.nodes[1].vlan=10])[0]();
        persist();
      };
    }
    function persist(){state.network=net;save();draw();}
    draw();
  }
  // Chaque atelier propose un cas, une preuve observable et un critère de décision.
  const paths=[
    ["Cisco · réseaux avancés","m14","Le trunk transporte plusieurs VLAN comme une voie commune où les trames portent des étiquettes. Les deux extrémités doivent être compatibles.","Sur deux commutateurs de labo, comparer show interfaces trunk et show vlan brief. A autorise 10,20,99 et B autorise 10,99. Tous existent et sont en état forwarding pour les VLAN admis.","Quel VLAN manque au transit de bout en bout ?","20","Seuls les VLAN communs peuvent passer. Vérifier également l’état STP et conserver le VLAN de gestion avant de modifier la liste."],
    ["Linux · services systemd","lin-02","Une unité décrit comment systemd pilote un service. L’activation au démarrage et l’état courant sont deux propriétés indépendantes.","Sur une VM, comparer systemctl is-enabled nginx à systemctl is-active nginx. Résultats simulés : enabled et failed. Consulter journalctl -u nginx -b.","Quel état indique que le processus a échoué ?","failed","Enabled programme le démarrage. La dernière tentative a échoué. Vérifier la configuration et les dépendances avant toute relance."],
    ["Windows Server · réplication AD","cp2-01","Deux contrôleurs conservent des copies de l’annuaire et échangent les changements. Un compte récent peut être absent sur un site en retard.","Dans une forêt isolée à deux contrôleurs, lire repadmin /replsummary puis repadmin /showrepl. DC-A affiche 0 échec et DC-B affiche 3 échecs entrants.","Quel contrôleur examiner pour les erreurs entrantes ?","DC-B","Comparer DNS, heure et connectivité au partenaire. Vérifier ensuite la convergence avec un objet témoin sans privilège."],
    ["PowerShell · pipeline","cp6-01","Le pipeline transporte des objets. Filtrer sur une propriété reste fiable même si le format d’affichage change.","Lire Get-Service | Where-Object Status -eq Running | Measure-Object. Jeu fictif : Spooler Running, BITS Stopped, W32Time Running.","Quelle valeur retourne Count ?","2","Deux objets ont le statut Running. Utiliser Select-Object avant l’export et réserver Format-Table à l’affichage."],
    ["Bash et Python · inventaire","cp6-02","Un script d’inventaire doit distinguer une sortie vide d’une commande en erreur. Le code de sortie décrit l’exécution.","Sur la VM, exécuter en Bash : test -d /etc && echo présent. En Python : from pathlib import Path puis print(Path('/etc').is_dir()). Supposer /etc présent.","Quelle valeur booléenne affiche Python ?","True","Bash renvoie zéro en cas de succès du test. Python utilise True. Consigner séparément les erreurs d’accès pour éviter un faux inventaire."],
    ["Azure et Entra ID · RBAC","cld-01","Une identité décrit qui agit. Un rôle Azure détermine quelles opérations sont permises sur une étendue donnée.","Sur papier, dessiner abonnement → groupe RG-A → VM1 et VM2. Affecter à Léa le rôle Reader sur RG-A uniquement. VM3 appartient à RG-B. Aucun autre rôle.","Combien de VM peut-elle consulter dans le plan de gestion ?","2","L’héritage couvre les ressources de RG-A. Reader ne donne pas une session dans le système invité. Contrôler les affectations héritées."],
    ["Microsoft 365 et Intune","cld-01","L’inscription d’un poste permet sa gestion. La conformité mesure ensuite son respect des règles. L’accès conditionnel exploite ce signal.","Faire un tableau de trois postes avec chiffrement obligatoire. A est chiffré et conforme, B non chiffré, C sans état. La règle exige explicitement un appareil conforme, sans exception.","Quel poste satisfait cette condition ?","A","Un état inconnu ne constitue pas une preuve de conformité. Prévoir un pilote et analyser les journaux de connexion avant tout élargissement."],
    ["Docker et Kubernetes · disponibilité","cp5-02","Un conteneur lancé peut ne pas être prêt à recevoir du trafic. Une sonde de disponibilité protège les clients pendant l’initialisation.","Comparer docker ps et kubectl get pods sur des environnements de labo. Un Service standard sélectionne trois pods dont deux Ready. La publication des adresses non prêtes est désactivée.","Combien de pods prêts peuvent recevoir le trafic du Service ?","2","Readiness retire une cible indisponible. Liveness peut provoquer un redémarrage. Vérifier les EndpointSlices et les événements du pod."],
    ["Ansible et Terraform · état désiré","dvo-01","Terraform compare une infrastructure décrite avec son état observé. Ansible applique des tâches sur les machines. Répéter une opération idempotente conserve le résultat.","Sur inventaire isolé, lire ansible-playbook site.yml --check --diff et terraform plan. Plan fictif : 1 ajout, 2 modifications et 1 destruction. Aucun changement à appliquer.","Combien de destructions faut-il faire examiner ?","1","Identifier la ressource et son propriétaire, exiger un retour arrière. Le mode check dépend du module et les différences peuvent exposer des secrets."],
    ["Proxmox · capacité de reprise","cp5-01","La haute disponibilité suppose que les charges puissent tenir sur les nœuds restants. Un instantané local ne remplace pas une copie indépendante.","Deux nœuds offrent chacun 48 Gio utilisables par les VM après réserve système. Trois VM réservent 20, 16 et 18 Gio. Exclure la surallocation.","Combien de Gio manquent après perte d’un nœud ?","6","54 moins 48 donne 6 Gio. Vérifier aussi quorum, stockage, réseau et accès aux sauvegardes avant un test de bascule."],
    ["Wireshark · lecture de flux","cp4-04","Une capture montre les paquets visibles à un point précis. L’absence de réponse sur une interface ne prouve pas une panne du serveur.","Sur une capture pédagogique, filtrer dns. À 1,120 s le client demande paie.lab. La réponse de même identifiant et même flux arrive à 1,158 s.","Quel est le délai en millisecondes ?","38","La différence de 0,038 s donne 38 ms. Contrôler nom, identifiant, adresses et ports. Anonymiser les traces avant partage."],
    ["pfSense et OPNsense · filtrage","cp7-01","Les règles d’interface ordinaires filtrent à l’entrée. Pour une nouvelle connexion, l’ordre des règles peut changer la décision.","Simuler deux règles rapides entrantes sur LAN, sans état existant ni règle flottante. 1 : refuser LAN vers Serveurs. 2 : autoriser LAN vers Serveurs TCP 443.","Quel numéro décide pour une nouvelle requête HTTPS ?","1","Le refus général masque l’exception. Placer l’autorisation ciblée avant le refus, tester les deux cas et conserver un accès de secours."],
    ["Téléphonie IP · VoIP","res-01","SIP négocie l’appel et les paramètres média. RTP transporte habituellement la voix. Une signalisation réussie ne garantit pas l’audio.","Lire une trace fictive : INVITE, 200 OK, ACK puis flux RTP uniquement de A vers B. B entend A. Les deux équipements décodent le même codec.","Quel poste ne reçoit pas de voix ?","A","Examiner le trajet B vers A, les adresses annoncées dans SDP et le filtrage des ports média négociés. Éviter une ouverture générale."],
    ["Fibre optique · budget de liaison","mat-01","La puissance disponible diminue avec la fibre, les connecteurs et les épissures. Une marge absorbe vieillissement et variations.","Budget de 12 dB. Compter 10 km à 0,3 dB/km, 4 connecteurs à 0,5 dB et 5 épissures à 0,2 dB. Réserver 3 dB de marge.","Combien de dB restent après la marge ?","3","12 − 3 − 2 − 1 − 3 = 3 dB. Vérifier la longueur d’onde et les seuils du récepteur. Ne jamais regarder dans une fibre."],
    ["Supervision · Zabbix, Centreon et Grafana","m17","Une série temporelle représente des mesures successives. Déclencher après plusieurs dépassements réduit les alertes sur les pics courts.","Tracer 72, 91, 94, 88, 92, 96, 95 %. Simuler une alerte après trois valeurs strictement supérieures à 90 %. Numéroter les points à partir de 1.","À quel point déclencher la première alerte ?","7","Le point 4 rompt la première série. Définir une règle de retour à la normale et comparer les données brutes aux agrégations du tableau de bord."],
    ["Blue Team · analyse de journaux","sec-02","Une chronologie fiable commence par la normalisation des fuseaux horaires. Un événement isolé reste un indice.","Comparer le journal A à 10 h 02 UTC+2 et B à 08 h 01 UTC le même jour. Les deux horloges sont synchronisées. Garder les originaux et consigner la conversion.","Quel journal contient l’événement le plus ancien ?","B","A correspond à 08 h 02 UTC. B précède A d’une minute. Valider le lien avec un identifiant de session avant d’avancer une hypothèse."],
    ["Audit éthique · revue des habilitations","cp2-03","Un contrôle d’accès vérifie que chaque rôle ne voit que les données autorisées. Le périmètre est ici limité au tableau fictif.","Règle écrite : seuls les RH voient les salaires. Extrait fourni : RH lecture, Commercial lecture, Support aucun droit. Rédiger un constat anonymisé sans accéder à un système.","Quel service a un accès injustifié ?","Commercial","Documenter règle, écart, impact potentiel et correction approuvée. Vérifier ensuite refus Commercial et maintien de l’accès RH."],
    ["Gouvernance · continuité","m18","Le RPO limite la perte de données dans le temps. Le RTO fixe un délai cible de reprise.","Panne à 15 h, dernier point exploitable à 14 h 20, reprise à 15 h 45. RPO de 30 min et RTO de 60 min.","Quel objectif est dépassé ?","RPO","Perte de 40 minutes et reprise en 45 minutes. Augmenter la fréquence des points et vérifier leur restauration."]
  ];
  function tracks(root){
    root.innerHTML=`<p>Ateliers d’introduction · configurations fictives et laboratoires isolés. Les réponses et notes restent sur cet appareil.</p>
    <label>Choisir une spécialisation <select id="pathPick">${paths.map(([title],i)=>`<option value="${i}">${esc(title)}</option>`).join("")}</select></label><div id="lesson"></div>`;
    function show(){
      const i=+$("#pathPick").value;
      const [title,course,intro,task,question,answer,why]=paths[i];
      const id="path"+i;
      $("#lesson").innerHTML=`<h2>${esc(title)}</h2><h3>01 · Comprendre</h3><p>${esc(intro)}</p>
       <h3>02 · Manipuler</h3><p>${esc(task)}</p><h3>03 · Vérifier</h3>
       <form id="solve"><label>${esc(question)} <input maxlength="100" required autocomplete="off"></label><button class="btn">Vérifier</button></form>
       <p id="feedback" role="status"></p><label>Décrire le raisonnement et la preuve à conserver<textarea maxlength="4000" id="pathNote">${esc(state.drafts[id])}</textarea></label>
       <div class="row"><a href="#/cours/${course}">Cours associé</a><button class="btn" id="pathDownload">Télécharger le cahier</button></div>`;
      $("#solve").onsubmit=e=>{
        e.preventDefault();
        const correct=$("#solve input").value.trim().toLowerCase()===answer.toLowerCase();
        $("#feedback").textContent=(correct?"Exact. ":"Réponse attendue · "+answer+". ")+why;
      };
      $("#pathNote").oninput=e=>{state.drafts[id]=e.target.value;save();};
      $("#pathDownload").onclick=()=>telecharger("atelier-"+(i+1)+".txt",[title,intro,task,question,$("#pathNote").value,"Correction · "+answer,why].join("\n\n"));
    }
    $("#pathPick").onchange=show;show();
  }
  function interview(root){
    const i=shuffle(cases.map((_,i)=>i))[0],c=cases[i];
    root.innerHTML=`<h2>${esc(c[0])}</h2><p>Le recruteur vous demande comment vous traitez cet incident. Expliquez vos premières vérifications, les risques et le critère de clôture. Terminez par une phrase compréhensible par la personne concernée.</p>
      <label>Ma réponse<textarea id="speech" maxlength="4000" rows="6">${esc(state.drafts["oral"+i])}</textarea></label>
      <details><summary>Comparer aux attendus</summary><ol>${[c[3],c[4],c[5],"Risque à éviter · "+c[7],c[8]].map(s=>"<li>"+esc(s)+"</li>").join("")}</ol>
      <p lang="en">How would you explain the impact and verify the service is back?</p></details>
      <p><a href="#/oral">S’entraîner aux questions du jury →</a></p>
      <button class="btn" id="nextCase">Autre situation</button> <button class="btn" id="saveSpeech">Exporter la réponse</button>`;
    $("#speech").oninput=e=>{state.drafts["oral"+i]=e.target.value;save();};
    $("#saveSpeech").onclick=()=>telecharger("entretien.txt",c[0]+"\n"+$("#speech").value);
    $("#nextCase").onclick=()=>interview(root);
  }
  function bind(r){
    clearInterval(clock);
    bindMotion();
    const root=$("#studio");
    if(!root)return;
    const action=new Map([["visuel",el=>Ateliers.start(el,state,save)],["debut",basics],["missions",missions],["examen",exam],["reseau",network],["parcours",tracks],["portfolio",portfolio],["entretien",interview]]).get(r.arg);
    Promise.resolve(action(root)).catch(()=>{root.textContent="Chargement impossible. Vérifiez la disponibilité des cours puis réessayez.";});
  }
  return {page,bind,banner,invitation,menu,validate,trace,validNet};
})();
