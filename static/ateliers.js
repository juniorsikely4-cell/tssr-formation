"use strict";
// Environnements fictifs. Aucun appel réseau, aucune exécution système.
const Ateliers=(()=>{
  const names=["Mon PC","Ma maison","Bureau Windows","Terminal Linux","Panne de Sarah"];
  const goals=["Reconstruis le PC après démontage, démarre-le et branche les trois périphériques.","Relie les deux postes à la box. Échange un message et ouvre une page.","Installe Notes, crée un compte et connecte le poste.","Crée le dossier Stage dans ton espace et entre dedans.","Trouve la panne, rétablis le service et confirme avec Sarah."];
  const guides=[
    ["La carte mère relie les pièces. Le processeur calcule, la RAM garde le travail immédiat et le SSD conserve les fichiers.","Sans SSD, cette machine peut vérifier sa mémoire mais ne trouve plus son système.","Éteins, retire le courant et enlève les trois composants puis la carte. Remets la carte puis les composants. Branche le courant et allume. Associe le clavier à USB-A, l’écran à HDMI et le réseau à RJ45."],
    ["La box relie tes appareils entre eux. La fibre lui donne accès à Internet.","Débranche la fibre. Un message local passe encore, une recherche en ligne échoue.","Choisis PC A puis la box. Répète avec PC B. Envoie un message puis ouvre Google avec la fibre branchée."],
    ["Chaque appareil a besoin de son propre numéro. Le routeur est sa porte de sortie.","Le poste voisin a le numéro 20. Si tu choisis ce numéro aussi, la communication échoue.","Installe Notes depuis le catalogue. Dans Comptes, crée lea. Dans Réseau, entre 192.168.1.12 et 192.168.1.1 puis teste."],
    ["Le terminal est une conversation écrite. Une commande par ligne, puis Entrée.","Tape pwd pour lire ton emplacement et ls pour voir les dossiers présents.","Tape mkdir Stage puis ls, ensuite cd Stage et enfin pwd. Respecte le S majuscule."],
    ["Vérifie d’abord ce qui ne fonctionne plus, puis change une seule chose à la fois.","Quand le câble est débranché, le voyant reste éteint. Quand seul le nom échoue, examine le DNS, le répertoire des noms.","Observe la liaison. Teste ensuite la box, le serveur par adresse, puis par nom. Corrige seulement le défaut trouvé. Demande à Sarah de réessayer."]
  ];
  function coach(lines,alone=false){
    return `<div class="mentor${alone?" solo":""}"><div>${["Explique-moi plus simplement","Montre-moi un exemple","Montre-moi comment faire","Je veux essayer seul"].map((x,i)=>`<button type="button" aria-pressed="${alone&&i===3}" data-advice="${i}">${x}</button>`).join("")}</div><div aria-live="polite"></div></div>`;
  }
  function bindCoach(root,lines,onMode){
    const box=root.querySelector(".mentor");
    box.onclick=e=>{
      const b=e.target.closest("[data-advice]");
      if(!b)return;
      const i=+b.dataset.advice;
      box.querySelectorAll("button").forEach(el=>el.setAttribute("aria-pressed",String(el===b)));
      box.classList.toggle("solo",i===3);
      box.lastElementChild.textContent=i===3?"À toi de jouer. Les aides restent disponibles.":lines[i];
      onMode(i===3);
    };
  }
  const btn=(id,label,active=false)=>`<button type="button" data-do="${id}" class="${active?"chosen":""}">${label}</button>`;
  function computer(){
    const labels=["Carte mère","Processeur","RAM","SSD"];
    const details=["Le circuit qui relie toutes les pièces.","Le processeur exécute les instructions. Le refroidisseur est inclus ici.","La mémoire vive se vide à l’arrêt.","Ce disque contient le système et les fichiers."];
    const plugs=["USB-A","HDMI","RJ45"];
    const sockets=[
      '<rect x="7" y="12" width="46" height="20" rx="2"/><path d="M12 19h36"/>',
      '<path d="M5 11h50v16l-7 7H12l-7-7zM12 21h36"/>',
      '<path d="M12 9h36v23H38v6H22v-6H12zM18 10v8m5-8v8m5-8v8m5-8v8m5-8v8m5-8v8"/>'
    ];
    const cables=["Clavier USB","Écran HDMI","Câble Ethernet"];
    const plugged=[false,false,false];
    let cable=0;
    function connectors(){
      return `<details class="connect"><summary>Brancher les périphériques · ${plugged.filter(Boolean).length}/3</summary>
        <p>Choisis un câble puis la prise de même forme. Chaque dessin est vu de face et simplifié.</p>
        <div class="benchRow">${cables.map((name,i)=>btn("cable"+i,name+(plugged[i]?" ✓":""),i===cable)).join("")}</div>
        <div class="benchRow">${[2,0,1].map(i=>btn("socket"+i,`<svg viewBox="0 0 60 44" aria-hidden="true"><g fill="none" stroke="#8ff8e1" stroke-width="2">${sockets[i]}</g></svg>${plugs[i]}`,plugged[i])).join("")}</div></details>`;
    }
    const parts=[true,true,true,true];
    let powered=false,plug=false,bare=false;
    const chips=Array.from({length:6},(_,i)=>`<rect x="${204+i*14}" y="48" width="10" height="25" rx="2"/>`).join("");
    return {
      draw:()=>`<svg viewBox="0 0 340 212" role="img" aria-label="Intérieur du PC. ${labels.filter((_,i)=>parts[i]).join(", ")||"Boîtier vide"}">
        <rect x="4" y="4" width="332" height="204" rx="14" fill="#121832" stroke="#7186c9" stroke-width="3"/>
        <g opacity="${parts[0]?1:.16}"><rect x="18" y="18" width="294" height="173" rx="8" fill="#145859" stroke="#57c3ad"/>
        <path d="M95 82h68l29-29h108M100 92h75l30 30h92M55 90v40l35 35h160M65 90v35l30 30h155M28 105h130l32 32h92" fill="none" stroke="#69ad9e" stroke-width="3"/>
        <g fill="#a5bdd6"><rect x="9" y="34" width="29" height="37"/><rect x="9" y="84" width="29" height="29"/><rect x="9" y="130" width="29" height="37"/></g>
        <text x="50" y="181">Carte mère</text></g>
        <g opacity="${parts[1]?1:.22}"><rect x="54" y="34" width="95" height="95" rx="6" fill="#22294c" stroke="#e8c67b" stroke-width="4"/><circle cx="101" cy="81" r="37" fill="#404d80" stroke="#9cabdf"/><text x="84" y="86">CPU</text></g>
        <g opacity="${parts[2]?1:.22}"><rect x="198" y="42" width="94" height="37" fill="#4dd8a2"/><g fill="#10293e">${chips}</g><text x="228" y="96">RAM</text></g>
        <g opacity="${parts[3]?1:.22}"><rect x="184" y="110" width="106" height="51" rx="6" fill="#41438e" stroke="#a9aeff"/><text x="222" y="140">SSD</text></g>
        <circle cx="324" cy="28" r="5" fill="${powered?"#60ffd1":plug?"#ffc568":"#535575"}"/></svg>
        <div class="benchGrid">${labels.map((n,i)=>btn("part"+i,(parts[i]?"− Retirer ":"+ Poser ")+n)).join("")}</div>
        <div class="benchRow">${btn("plug",plug?"Débrancher":"Brancher le courant",plug)}${btn("power",powered?"Éteindre":"Allumer",powered)}</div>${connectors()}`,
      act(id,finish){
        if(id.startsWith("cable")){
          cable=Number(id.at(-1));
          return cables[cable]+" sélectionné. Choisis sa prise.";
        }
        if(id.startsWith("socket")){
          const i=Number(id.at(-1));
          if(i!==cable)return "Cette prise ne convient pas à ce câble. Ne force jamais une fiche. Essaie "+plugs[cable]+".";
          plugged[i]=!plugged[i];
          if(plugged.every(Boolean)){finish("ports");return "Les trois périphériques sont branchés.";}
          return cables[i]+(plugged[i]?" relié via ":" débranché de ")+plugs[i]+".";
        }
        if(id==="plug"){
          if(powered)return "Éteins proprement le PC avant de le débrancher.";
          plug=!plug;return plug?"Courant branché. Ne touche plus aux composants.":"Courant débranché. Manipulation possible dans cette simulation simplifiée.";
        }
        if(id==="power"){
          if(!plug)return "Aucun courant. Branche l’alimentation.";
          if(powered){powered=false;return "PC éteint. Débranche-le avant de retirer une pièce.";}
          if(!parts[0]||!parts[1])return "Démarrage impossible. Vérifie la carte mère et le processeur.";
          powered=true;
          if(!parts[2])return "Contrôle de démarrage interrompu. Mémoire absente.";
          if(!parts[3])return "Mémoire détectée. Aucun disque de démarrage.";
          if(bare)finish();
          return "Démarrage réussi · contrôle du matériel → lecture du SSD → système chargé."+(bare?"":" Essaie maintenant un démontage complet.");
        }
        const i=+id.slice(4);
        if(plug)return "Pour manipuler les pièces, éteins puis débranche le PC.";
        if(i===0&&parts.slice(1).some(Boolean))return "Dans cet atelier, retire les pièces de la carte avant de la sortir.";
        if(i!==0&&!parts[0])return "Pose la carte mère en premier.";
        parts[i]=!parts[i];
        if(!parts[0])bare=true;
        return labels[i]+(parts[i]?" en place. ":" dans le bac. ")+details[i];
      }
    };
  }
  function home(){
    let selected="",fiber=true,local=false,web=false,route="";
    const links={A:false,B:false};
    const pc=(id,x)=>`<g transform="translate(${x} 94)"><rect width="76" height="48" rx="5" fill="#202c50" stroke="${links[id]?"#64f4cb":"#91a1c9"}" stroke-width="3"/><path d="M38 48v12m-18 0h36" stroke="#b6c4e8" stroke-width="4"/><text x="22" y="30">PC ${id}</text></g>`;
    const line=(d,on)=>`<path d="${d}" fill="none" stroke="${on?"#7af2cd":"#586084"}" stroke-width="3" stroke-dasharray="${on?"none":"5 5"}"/>`;
    const ball=d=>`<circle class="travel" r="6" fill="#ffe384"><animateMotion dur="2.8s" fill="freeze" path="${d}"/></circle>`;
    return {
      draw:()=>`<svg viewBox="0 0 340 175" role="img" aria-label="Réseau domestique">
       ${line("M84 118H132",links.A)}${line("M208 118H256",links.B)}${line("M170 44V99",fiber)}
       ${pc("A",8)}${pc("B",256)}
       <rect x="132" y="100" width="76" height="36" rx="7" fill="#584bbb"/><text x="157" y="123">Box</text>
       <rect x="115" y="8" width="110" height="36" rx="18" fill="#136876"/><text x="143" y="31">Internet</text>
       ${route?ball(route):""}</svg>
       <p>Relie un PC à la box en le faisant glisser sur le bouton Box ou en touchant les deux boutons. Répète pour débrancher.</p>
       <div class="benchRow">${["A","box","B"].map(id=>btn(id,id==="box"?"Box":"PC "+id+(links[id]?" · relié":" · libre"),selected===id)).join("")}</div>
       <div class="benchRow">${btn("fiber",fiber?"Débrancher la fibre":"Brancher la fibre")}${btn("local","Message A → B")}${btn("web","Ouvrir Google sur A")}</div>`,
      bind(root,act){
        for(const id of ["A","B"]){
          const el=root.querySelector('[data-do="'+id+'"]');
          el.draggable=true;
          el.ondragstart=e=>e.dataTransfer.setData("text/plain",id);
        }
        const box=root.querySelector('[data-do="box"]');
        box.ondragover=e=>e.preventDefault();
        box.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData("text/plain");if(["A","B"].includes(id)){selected=id;act("box");}};
      },
      act(id,finish){
        route="";
        if(id==="fiber"){fiber=!fiber;return fiber?"Internet rétabli.":"Internet coupé. Essaie un message local.";}
        if(id==="A"||id==="B"){selected=id;return "PC "+id+" sélectionné. Choisis maintenant la box.";}
        if(id==="box"){
          if(!selected)return "Choisis d’abord un PC.";
          const pc=selected;selected="";links[pc]=!links[pc];
          return "PC "+pc+(links[pc]?" relié en Ethernet (fiche RJ45).":" déconnecté de la box.");
        }
        if(!links.A)return "PC A débranché. Aucun message ne quitte le poste.";
        if(id==="local"){
          if(!links.B)return "PC B est débranché. Le message ne peut pas arriver.";
          local=true;route="M84 118H256";
        }else{
          if(!fiber)return "La box répond mais Internet est indisponible. Vérifie la fibre.";
          web=true;route="M84 118H170V26V118H84";
        }
        if(local&&web)finish();
        return id==="local"?"A → commutateur intégré à la box → B. Message reçu sans passer par Internet.":"Trajet simplifié sans cache. Le DNS fournit l’adresse de Google. La box transmet la demande. Le navigateur vérifie le certificat, échange en HTTPS et affiche la réponse. Aucun site réel n’est contacté.";
      }
    };
  }
  function desktop(){
    let tab="apps",installed=false,ip="",gw="",tested=false,note="";
    const users=[];
    const input=(key,label,value="")=>`<label>${label}<input required name="${key}" value="${esc(value)}" maxlength="40" autocomplete="off"></label>`;
    return {
      draw:()=>`<div class="osPanel"><div class="benchRow">${[["apps","Applications"],["users","Comptes"],["ip","Réseau"]].map(([id,title])=>btn(id,title,tab===id)).join("")}</div>
        <div class="osWindow"><b>PC-01 · Windows simulé</b>
        ${tab==="apps"?installed?`<form>${input("note","Notes · écrire un mémo",note)}<button>Enregistrer</button></form>`:'<p>Catalogue approuvé · Notes</p>'+btn("install","Installer Notes"):
          tab==="users"?`<p>Utilisateurs locaux · ${["technicien",...users].map(esc).join(", ")}</p><form>${input("user","Nom du compte standard")}<button>Créer le compte</button></form>`:
          `<p>Réseau 192.168.1.0/24 · box .1 · voisin .20 · adresses libres de .10 à .19</p><form>${input("ip","IPv4 du poste",ip)}${input("gw","Passerelle",gw)}<button>Appliquer et tester</button></form>`}</div>
        <small>Notes ${installed?"✓":"—"} · Comptes créés ${users.length} · Réseau ${tested?"✓":"—"}</small></div>`,
      act(id,finish,data){
        let msg="";
        if(["users","ip","apps"].includes(id)){tab=id;return "Choisis une action dans la fenêtre.";}
        if(id==="install"){installed=true;msg="Notes est installée. Tu peux y écrire un mémo.";}
        if(id==="submit"){
          if(tab==="apps"){note=data.note;return "Mémo enregistré pour cette séance.";}
          if(tab==="users"){
            const name=data.user.trim().toLowerCase();
            if(!/^[a-z][a-z0-9._-]{0,19}$/.test(name))return "Choisis un nom simple de 1 à 20 caractères commençant par une lettre sans accent.";
            if(["technicien",...users].includes(name))return "Ce compte existe déjà.";
            users.push(name);msg="Compte standard créé, sans droit administrateur.";
          }
          if(tab==="ip"){
            ip=data.ip.trim();gw=data.gw.trim();tested=false;
            if(ip==="192.168.1.20"||ip==="192.168.1.1")return "Conflit détecté. Cette adresse est déjà utilisée.";
            if(!/^192\.168\.1\.1[0-9]$/.test(ip))return "Choisis une des dix adresses réservées à ce test.";
            if(gw!=="192.168.1.1")return "Le voisin répond, mais la sortie Internet échoue. Vérifie la passerelle.";
            tested=true;msg="Poste voisin accessible et page distante reçue.";
          }
        }
        if(installed&&users.length&&tested)finish();
        return msg;
      }
    };
  }
  function shell(){
    const base="/home/lea",dirs=new Set([base,base+"/Documents",base+"/Images"]);
    let cwd=base,log=["Linux simulé · tape help pour voir les commandes."];
    return {
      draw:()=>`<form class="tinyShell"><pre>${esc(log.slice(-14).join("\n"))}</pre><label>lea@labo ${esc(cwd)} $<input name="line" required autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80"></label><button>Exécuter</button></form>`,
      act(id,finish,data){
        const line=data.line.trim(),[cmd,arg,extra]=line.split(/\s+/);
        let out="",path=cwd;
        log.push("$ "+line);
        if(extra)out="Utilise un seul argument dans cet atelier.";
        else if(cmd==="help")out="pwd · ls · mkdir Nom · cd Nom · cd .. · cd ~ · whoami · clear";
        else if(cmd==="clear")log=[];
        else if(cmd==="whoami")out="lea";
        else if(cmd==="pwd"&&!arg){out=cwd;if(cwd===base+"/Stage")finish();}
        else if(cmd==="ls"&&!arg)out=[...dirs].filter(d=>d.slice(0,d.lastIndexOf("/"))===cwd).map(d=>d.split("/").pop()).join("  ")||"(vide)";
        else if(cmd==="mkdir"){
          if(!arg||!/^[a-zA-Z0-9_-]+$/.test(arg))out="Exemple accepté · mkdir Stage";
          else if(dirs.has(cwd+"/"+arg))out="Ce dossier existe déjà.";
          else dirs.add(cwd+"/"+arg);
        }else if(cmd==="cd"){
          if(!arg||arg==="~")path=base;
          else if(arg==="..")path=cwd===base?base:cwd.slice(0,cwd.lastIndexOf("/"));
          else path=arg.startsWith("/")?arg:cwd+"/"+arg;
          if(dirs.has(path))cwd=path;
          else out="Dossier introuvable. Vérifie avec ls et respecte les majuscules.";
        }else out="Commande hors simulation. Tape help.";
        if(out)log.push(out);
        return cwd===base+"/Stage"&&cmd!=="pwd"?"Vérifie ton emplacement avec pwd.":"Le terminal reste limité au dossier personnel fictif.";
      }
    };
  }
  function incident(){
    let fault="cable",identified=false,fixed=false,verified=false,errors=0;
    const cases={cable:["Câble","Rebrancher le câble"],gateway:["Passerelle","Corriger la passerelle"],dns:["DNS","Rétablir le DNS interne"]};
    const log=[];
    return {
      draw:()=>`<p>Sarah · « Je n’arrive plus à ouvrir le portail. Mes collègues y arrivent. »</p>
        <div class="benchRow">${Object.entries(cases).map(([k],i)=>btn("case"+k,"Cas "+(i+1),fault===k)).join("")}</div>
        <ol class="caseLog">${log.slice(-5).map(x=>"<li>"+x+"</li>").join("")}</ol>
        <b>Examiner</b><div class="benchGrid">${["Voyant du câble","Joindre la box","Serveur par IP","Serveur par nom"].map((v,i)=>btn("test"+i,v)).join("")}</div>
        <b>Intervenir</b><div class="benchGrid">${Object.entries(cases).map(([k,v])=>btn("fix"+k,v[1])).join("")}${btn("confirm","Faire tester Sarah")}</div>
        <small>Interventions sans diagnostic confirmé · ${errors}</small>`,
      act(id,finish){
        if(id.startsWith("case")){
          fault=id.slice(4);identified=fixed=verified=false;errors=0;log.length=0;
          return "Nouveau cas. Les autres postes fonctionnent.";
        }
        if(id.startsWith("test")){
          const i=+id.at(-1),fail=fixed?4:{cable:0,gateway:2,dns:3}[fault];
          const result=i<fail?["Voyant allumé","Box locale accessible","Serveur distant accessible par adresse","Nom correctement résolu"][i]:
            i===fail?["Voyant éteint · fiche sortie","", "Serveur distant inaccessible · aucune passerelle configurée","DNS configuré incorrect · nom introuvable"][i]:"Aucune réponse. Vérifie d’abord les étapes précédentes.";
          if(i===fail)identified=true;
          log.push(result);return "Résultat ajouté au journal.";
        }
        if(id.startsWith("fix")){
          if(fixed)return "La correction est appliquée. Demande à Sarah de tester.";
          if(!identified||id.slice(3)!==fault){
            errors++;log.push("Intervention suspendue · panne non justifiée par ce choix.");
            return "Sarah attend toujours. Examine les indices avant de modifier le poste.";
          }
          fixed=true;log.push(cases[fault][1]+" · effectué");return "Correction appliquée. Vérifie le résultat.";
        }
        if(!fixed){log.push("Sarah confirme que le portail reste inaccessible.");return "La panne est toujours présente.";}
        if(!verified){finish(fault);verified=true;}
        return "Sarah confirme l’accès au portail. Cause · "+cases[fault][0]+". "+(errors?"Rejoue le cas pour limiter les interventions inutiles.":"Diagnostic ciblé et résolution vérifiée.");
      }
    };
  }
  function start(root,state,save){
    const scenes=[computer,home,desktop,shell,incident],sessions=[];
    const wins=new Set(state.visual||[]);
    let active=0,alone=false;
    const render=(message="")=>{
      const scene=sessions[active]??=scenes[active]();
      const score=active===0?["0","ports"].filter(x=>wins.has(x)).length+"/2":active===4?["cable","gateway","dns"].filter(x=>wins.has(x)).length+"/3":wins.has(String(active))?"✓ Réussi":"À essayer";
      root.innerHTML=`<section class="bench"><div class="benchRow">${names.map((n,i)=>btn("tab"+i,n,i===active)).join("")}</div>
        <div class="benchPanel"><small>Simulation locale · ${score}</small><h2>${names[active]}</h2><p>${goals[active]}</p>
        <div class="benchBody">${scene.draw()}</div>
        <p role="status">${esc(message||"Tu peux essayer sans risque. Les manipulations restent dans cet atelier.")}</p>
        ${coach(guides[active],alone)}${btn("reset","Recommencer cet atelier")}</div>
        <small>Les réussites sont conservées. Les machines sont réinitialisées en quittant cette page.</small></section>`;
      function act(id,data){
        if(id.startsWith("tab")){active=Number(id.slice(3));render();return;}
        if(id==="reset"){sessions[active]=scenes[active]();render();return;}
        let success=false;
        const result=scene.act(id,(key=String(active))=>{wins.add(key);state.visual=[...wins];save();success=true;},data);
        render((success?"✓ Objectif atteint. ":"")+result);
        if(active===0&&/^(cable|socket)/.test(id))root.querySelector(".connect").open=true;
        const focus=active===3?root.querySelector("input"):root.querySelector('[data-do="'+id+'"]');
        focus?.focus({preventScroll:true});
        root.querySelector('[role="status"]').scrollIntoView({block:"nearest"});
      }
      root.querySelectorAll("[data-do]").forEach(b=>b.onclick=()=>act(b.dataset.do));
      const form=root.querySelector("form");
      if(form)form.onsubmit=e=>{e.preventDefault();act("submit",Object.fromEntries(new FormData(form)));};
      scene.bind?.(root,act);
      bindCoach(root,guides[active],value=>alone=value);
    };
    render();
  }
  return {start,coach,bindCoach};
})();
