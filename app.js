
(function(){
  "use strict";

  /* ============================
     HEVAE PORTAL V5 — data layer
     ============================
     The browser uses the Supabase Publishable key. The real protection for
     student records/documents must be enforced by Supabase RLS policies.
  */
  var SUPABASE_CONFIG = window.HEVAE_SUPABASE || {};
  var SUPABASE_URL = SUPABASE_CONFIG.url || "";
  var SUPABASE_PUBLISHABLE_KEY = SUPABASE_CONFIG.publishableKey || "";
  if(!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.indexOf("COLLER_ICI") === 0){
    throw new Error("Configuration Supabase manquante : renseignez supabase-config.js avec la clé Publishable.");
  }
  var supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  var loginScreen=document.getElementById("screen-login");
  var appShell=document.getElementById("appShell");
  var authTitle=document.getElementById("authTitle");
  var authLead=document.getElementById("authLead");
  var loginError=document.getElementById("loginError");
  var loginSuccess=document.getElementById("loginSuccess");
  var loginNote=document.getElementById("loginNote");
  var pendingEmail="", pendingResetEmail="", currentUserId=null, currentUser=null;
  var DOCS_BUCKET="documents";
  var AVATAR_BUCKET="profile-avatars";
  var MAX_FILE_SIZE=10*1024*1024;
  var MAX_AVATAR_SIZE=2*1024*1024;
  var NOTIFICATIONS_LIMIT=20;
  var NOTIFICATION_READ_PREFIX="hevae_notification_read_";
  var lastNotificationsRows=[];
  var pendingDocumentRequests=[];
  var lastDossierLoadUserId=null;
  var APP_URL=(window.location.origin||"")+window.location.pathname;
  var pendingRecoveryTokenHash="";

  var STEP_COPY={
    login:{title:"Espace Étudiant",lead:"Suivez votre procédure, vos documents et les prochaines actions au même endroit.",note:"Besoin d'aide ? Contactez votre conseiller HEVAE sur WhatsApp."},
    signup:{title:"Créer un compte",lead:"Renseignez vos informations pour démarrer votre espace étudiant.",note:"Utilisez l'email communiqué à votre conseiller HEVAE."},
    verify:{title:"Vérification",lead:"",note:"Le code arrive généralement en quelques minutes. Pensez à vérifier vos spams."},
    "forgot-email":{title:"Mot de passe oublié",lead:"",note:"Vous souvenez-vous finalement de votre mot de passe ?"},
    "forgot-reset":{title:"Nouveau mot de passe",lead:"",note:"Choisissez un mot de passe que vous n'utilisez pas ailleurs."}
  };

  var VIEWS={
    dashboard:["VUE D'ENSEMBLE","Bonjour 👋"],
    dossier:["MON DOSSIER","Mon parcours"],
    documents:["DOCUMENTS","Mes documents"],
    opportunities:["OPPORTUNITÉS","Bourses & opportunités"],
    guide:["GUIDE RUSSIE","Les bons repères"],
    support:["SUPPORT","Besoin d'aide ?"],
    notifications:["MES NOTIFICATIONS","Vos notifications"],
    profile:["MON PROFIL","Mon compte"]
  };
  var STEPS=["Orientation","Choix de filière","Préparation du dossier","Admission","Visa & formalités","Préparation du voyage","Départ","Arrivée en Russie","Installation"];

  function qs(s,r){return (r||document).querySelector(s)}
  function qsa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
  function escapeHtml(str){var d=document.createElement("div");d.textContent=str==null?"":String(str);return d.innerHTML}
  function clearMessages(){if(loginError){loginError.hidden=true;loginError.textContent=""}if(loginSuccess){loginSuccess.hidden=true;loginSuccess.textContent=""}}
  function showError(msg){clearMessages();if(loginError){loginError.textContent=msg;loginError.hidden=false}}
  function showSuccess(msg){clearMessages();if(loginSuccess){loginSuccess.textContent=msg;loginSuccess.hidden=false}}
  function setBusy(form,busy,label,idle){
    var btn=qs(".login-submit",form), lab=qs(".login-submit-label",form);
    if(btn)btn.disabled=busy;
    if(lab)lab.textContent=busy?label:idle;
  }
  function goToStep(step){
    qsa(".auth-step").forEach(function(el){el.classList.toggle("is-active",el.getAttribute("data-step")===step)});
    qsa(".auth-tab").forEach(function(el){el.classList.toggle("is-active",el.getAttribute("data-goto")===step || (step==="forgot-reset"&&el.getAttribute("data-goto")==="login"))});
    var copy=STEP_COPY[step];
    if(copy){
      if(authTitle)authTitle.textContent=copy.title;
      if(authLead){authLead.textContent=copy.lead;authLead.hidden=!copy.lead}
      if(loginNote)loginNote.innerHTML='<i class="fa-solid fa-circle-info"></i> '+copy.note;
    }
    clearMessages();
    var input=qs('.auth-step[data-step="'+step+'"] input');
    if(input)setTimeout(function(){try{input.focus()}catch(e){}},40);
  }
  qsa("[data-goto]").forEach(function(el){el.addEventListener("click",function(){goToStep(el.getAttribute("data-goto"))})});
  qsa("[data-toggle-password]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var input=document.getElementById(btn.getAttribute("data-toggle-password"));
      if(!input)return;
      var show=input.type==="password"; input.type=show?"text":"password";
      btn.innerHTML=show?'<i class="fa-regular fa-eye-slash"></i>':'<i class="fa-regular fa-eye"></i>';
    });
  });
  function readCode(input){return (input.value||"").replace(/[^0-9]/g,"").trim()}
  function showAppShell(){loginScreen.hidden=true;appShell.hidden=false}
  function showLoginScreen(){appShell.hidden=true;loginScreen.hidden=false;goToStep("login")}
  function stableHash(value){var h=2166136261,s=String(value||"");for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(16)}

  /* ============================ AUTH ============================ */
  var loginForm=qs("#loginForm");
  if(loginForm)loginForm.addEventListener("submit",function(e){
    e.preventDefault();
    var email=qs("#loginEmail").value.trim(), password=qs("#loginPassword").value;
    if(!email||!password)return;
    setBusy(loginForm,true,"Connexion…","Se connecter");
    supabase.auth.signInWithPassword({email:email,password:password}).then(function(r){
      setBusy(loginForm,false,"Connexion…","Se connecter");
      if(r.error){showError("Email ou mot de passe incorrect. Vérifiez vos identifiants ou contactez HEVAE.");return}
      qs("#loginPassword").value="";
      currentUser=r.data.user;
      showAppShell();
      loadStudentData(currentUser);
    }).catch(function(){setBusy(loginForm,false,"Connexion…","Se connecter");showError("Connexion impossible pour le moment. Vérifiez votre connexion internet et réessayez.")});
  });

  function authErrorMessage(error, fallback){
    var msg=(error&&error.message||"").toLowerCase();
    if(msg.indexOf("email address not authorized")>-1 || msg.indexOf("not authorized")>-1) return "Supabase bloque l'envoi vers cette adresse. Ajoutez une adresse de test autorisée ou configurez un SMTP personnalisé (recommandé pour la production).";
    if(msg.indexOf("rate limit")>-1 || msg.indexOf("too many")>-1) return "Trop de demandes d'email. Attendez un moment avant de réessayer.";
    if(msg.indexOf("smtp")>-1 || msg.indexOf("email")>-1 && msg.indexOf("send")>-1) return "Le compte a peut-être été créé, mais l'email n'a pas pu être délivré. Vérifiez la configuration SMTP de Supabase.";
    if(msg.indexOf("already registered")>-1 || msg.indexOf("already")>-1) return "Un compte existe déjà avec cet email. Essayez de vous connecter.";
    return fallback;
  }

  var signupForm=qs("#signupForm");
  if(signupForm)signupForm.addEventListener("submit",function(e){
    e.preventDefault();
    var name=qs("#signupName").value.trim(),email=qs("#signupEmail").value.trim(),password=qs("#signupPassword").value,filiere=(qs("#signupFiliere")&&qs("#signupFiliere").value)||"";
    if(!name||!email||!password||!filiere){showError("Renseignez votre nom, votre email, votre mot de passe et sélectionnez votre filière.");return;}
    setBusy(signupForm,true,"Création…","Continuer");
    supabase.auth.signUp({email:email,password:password,options:{data:{full_name:name,filiere:filiere},emailRedirectTo:APP_URL}}).then(function(r){
      setBusy(signupForm,false,"Création…","Continuer");
      if(r.error){showError(authErrorMessage(r.error,"Impossible de créer le compte. Vérifiez vos informations et réessayez."));return}
      pendingEmail=email;
      if(r.data&&r.data.session&&r.data.user){
        currentUser=r.data.user;
        showSuccess("Compte créé. Votre espace étudiant va s'ouvrir.");
        setTimeout(function(){showAppShell();loadStudentData(currentUser)},250);
        return;
      }
      if(qs("#verifyEmailLabel"))qs("#verifyEmailLabel").textContent=email;
      goToStep("verify");
      showSuccess("Compte créé. Vérifiez votre boîte email et vos spams.");
    }).catch(function(err){setBusy(signupForm,false,"Création…","Continuer");showError(authErrorMessage(err,"Connexion impossible pour le moment. Réessayez."))});
  });

  var verifyForm=qs("#verifyForm");
  if(verifyForm)verifyForm.addEventListener("submit",function(e){
    e.preventDefault();
    var code=readCode(qs("#verifyCode"));
    if(code.length<4){showError("Entrez le code reçu par email.");return}
    setBusy(verifyForm,true,"Vérification…","Vérifier");
    supabase.auth.verifyOtp({email:pendingEmail,token:code,type:"signup"}).then(function(r){
      if(r.error){return supabase.auth.verifyOtp({email:pendingEmail,token:code,type:"email"})}
      return r;
    }).then(function(r){
      setBusy(verifyForm,false,"Vérification…","Vérifier");
      if(r.error){showError("Code incorrect ou expiré. Vérifiez le code ou demandez-en un nouveau.");return}
      currentUser=(r.data&&r.data.user)||currentUser;showAppShell();loadStudentData(currentUser);
    }).catch(function(){setBusy(verifyForm,false,"Vérification…","Vérifier");showError("Vérification impossible pour le moment. Réessayez.")});
  });

  var resend=qs("#resendCodeBtn");
  if(resend)resend.addEventListener("click",function(){
    if(!pendingEmail)return;
    resend.disabled=true;
    supabase.auth.resend({type:"signup",email:pendingEmail}).then(function(r){
      resend.disabled=false;
      if(r.error){showError("Impossible de renvoyer le code pour le moment.");return}
      showSuccess("Un nouveau code a été envoyé.");
    }).catch(function(){resend.disabled=false;showError("Impossible de renvoyer le code pour le moment.")});
  });

  var changeVerifyEmailBtn=qs("#changeVerifyEmailBtn");
  if(changeVerifyEmailBtn)changeVerifyEmailBtn.addEventListener("click",function(){goToStep("signup");});

  var forgotEmailForm=qs("#forgotEmailForm");
  if(forgotEmailForm)forgotEmailForm.addEventListener("submit",function(e){
    e.preventDefault();
    var email=qs("#forgotEmail").value.trim();if(!email)return;
    setBusy(forgotEmailForm,true,"Envoi…","Envoyer le code");
    supabase.auth.resetPasswordForEmail(email,{redirectTo:APP_URL}).then(function(r){
      setBusy(forgotEmailForm,false,"Envoi…","Envoyer le code");
      if(r.error){showError("Impossible d'envoyer le code pour le moment. Réessayez.");return}
      pendingResetEmail=email;goToStep("forgot-reset");
    }).catch(function(){setBusy(forgotEmailForm,false,"Envoi…","Envoyer le code");showError("Connexion impossible pour le moment. Réessayez.")});
  });

  var resetForm=qs("#forgotResetForm");
  if(resetForm)resetForm.addEventListener("submit",function(e){
    e.preventDefault();
    var code=readCode(qs("#resetCode")),pass=qs("#newPassword").value;
    if(pass.length<6){showError("Le mot de passe doit contenir au moins 6 caractères.");return}
    if(code.length<4 && pendingRecoveryTokenHash!=="verified"){showError("Saisissez le code reçu ou ouvrez le lien de réinitialisation depuis votre email.");return}
    setBusy(resetForm,true,"Mise à jour…","Réinitialiser");
    var verification=code.length>=4 ? supabase.auth.verifyOtp({email:pendingResetEmail,token:code,type:"recovery"}) : Promise.resolve({error:null});
    verification.then(function(r){
      if(r.error)throw r.error;
      return supabase.auth.updateUser({password:pass});
    }).then(function(r){
      setBusy(resetForm,false,"Mise à jour…","Réinitialiser");
      if(r.error){showError("Impossible de mettre à jour le mot de passe. Réessayez.");return}
      pendingRecoveryTokenHash="";
      return supabase.auth.getUser().then(function(x){currentUser=x.data.user;showAppShell();loadStudentData(currentUser)});
    }).catch(function(){setBusy(resetForm,false,"Mise à jour…","Réinitialiser");showError("Code ou lien incorrect/expiré. Demandez un nouvel email.")});
  });

  function cleanAuthUrl(){
    try{window.history.replaceState({},document.title,window.location.pathname)}catch(e){}
  }
  function handleAuthCallback(){
    var params=new URLSearchParams(window.location.search);
    var tokenHash=params.get("token_hash");
    var type=params.get("type")||"email";
    var errorDesc=params.get("error_description");
    if(errorDesc){cleanAuthUrl();showError(errorDesc);return Promise.resolve(false)}
    if(!tokenHash)return Promise.resolve(false);
    return supabase.auth.verifyOtp({token_hash:tokenHash,type:type}).then(function(r){
      cleanAuthUrl();
      if(r.error){showError("Le lien de confirmation est invalide ou expiré. Demandez un nouvel email de confirmation.");return false;}
      if(type==="recovery"){
        pendingRecoveryTokenHash="verified";
        goToStep("forgot-reset");
        showSuccess("Votre email est confirmé. Choisissez maintenant votre nouveau mot de passe.");
        return true;
      }
      if(r.data&&r.data.user){currentUser=r.data.user;showAppShell();loadStudentData(currentUser);return true;}
      return false;
    }).catch(function(){cleanAuthUrl();showError("Impossible de valider le lien de confirmation. Demandez un nouvel email.");return false});
  }

  handleAuthCallback().then(function(){
    supabase.auth.getSession().then(function(r){
      var session=r&&r.data&&r.data.session;
      if(session&&session.user){currentUser=session.user;showAppShell();loadStudentData(currentUser)}
    }).catch(function(){});
  });

  var logout=qs("#logoutBtn");
  if(logout)logout.addEventListener("click",function(){
    logout.disabled=true;
    supabase.auth.signOut().finally(function(){logout.disabled=false;currentUser=null;currentUserId=null;showLoginScreen()});
  });

  var refreshDataBtn=qs("#refreshDataBtn");
  if(refreshDataBtn)refreshDataBtn.addEventListener("click",function(){
    if(!currentUser)return;
    refreshDataBtn.disabled=true;
    refreshDataBtn.classList.add("is-refreshing");
    var icon=qs("i",refreshDataBtn);if(icon)icon.classList.add("fa-spin");
    var sync=qs("#syncStatus");if(sync)sync.classList.add("is-syncing");
    Promise.allSettled([loadDossier(currentUser),loadNotifications(currentUser.id),loadDocuments(currentUser.id)]).finally(function(){
      markSynced();
      if(sync)sync.classList.remove("is-syncing");
      setTimeout(function(){refreshDataBtn.disabled=false;refreshDataBtn.classList.remove("is-refreshing");if(icon)icon.classList.remove("fa-spin")},350);
    });
  });

  /* ============================ DOSSIER ============================ */
  function getStep(user,dossier,steps){
    var rows=Array.isArray(steps)?steps:[];
    var current=rows.find(function(row){return row&&row.status==="current"});
    var n=parseInt(current&&current.step_no,10);
    if(!n)n=parseInt(dossier&&dossier.current_step,10);
    return Math.min(Math.max(n||1,1),9);
  }
  function setText(id,val){
    var el=document.getElementById(id);if(el)el.textContent=val==null||val===""?"—":String(val)
  }
  function markSynced(){
    var el=qs("#syncStatus span");if(!el)return;
    var now=new Date();
    try{el.textContent="Mis à jour à "+now.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})}catch(e){el.textContent="À jour"}
  }
  function animateNumber(el,target,duration){
    if(!el||!isFinite(target))return;
    var start=Number(el.getAttribute("data-number")||0);
    if(start===target){el.textContent=String(target);return;}
    el.setAttribute("data-number",String(target));
    var startTime=performance.now();
    function tick(now){
      var p=Math.min(1,(now-startTime)/duration),e=1-Math.pow(1-p,3),value=Math.round(start+(target-start)*e);
      el.textContent=String(value);
      if(p<1)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function setMetricNumber(id,value){
    var el=document.getElementById(id);if(!el)return;
    var n=Number(value);
    if(isFinite(n))animateNumber(el,n,520);else setText(id,value);
  }
  function animatePercent(id,value){
    var el=document.getElementById(id);if(!el)return;
    var n=Number(value);
    if(!isFinite(n)){el.textContent="—";el.removeAttribute("data-number");return;}
    var start=Number(el.getAttribute("data-number")||0);
    if(start===n){el.textContent=Math.round(n)+"%";return;}
    el.setAttribute("data-number",String(n));
    var startTime=performance.now();
    function tick(now){
      var p=Math.min(1,(now-startTime)/650),e=1-Math.pow(1-p,3),valueNow=Math.round(start+(n-start)*e);
      el.textContent=valueNow+"%";
      if(p<1)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function prepDashboardMotion(){
    var root=qs("#view-dashboard");if(!root)return;
    qsa(".timeline-step",root).forEach(function(el,i){el.style.setProperty("--motion-i",i)});
    qsa(".notification",root).forEach(function(el,i){el.style.setProperty("--motion-i",i)});
    var timeline=qs("#dashboardTimeline",root);
    if(timeline){
      var steps=qsa(".timeline-step",timeline),current=qsa(".timeline-step.current",timeline).length?Array.prototype.indexOf.call(steps,qs(".timeline-step.current",timeline)):0;
      var pct=steps.length>1?Math.max(0,Math.min(100,(current/(steps.length-1))*100)):0;
      timeline.style.setProperty("--timeline-progress",(0.86*pct)+"%");
      timeline.classList.toggle("has-progress",steps.length>1 && current>0);
    }
  }
  function initials(name){
    var parts=(name||"Étudiant").trim().split(/\s+/).filter(Boolean);
    if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
    return (parts[0][0]+parts[parts.length-1][0]).toUpperCase();
  }
  function renderTimeline(containerId,step,detailed,rows){
    var el=document.getElementById(containerId);if(!el)return;
    var persisted={};(Array.isArray(rows)?rows:[]).forEach(function(row){persisted[row.step_no]=row;});
    el.innerHTML=STEPS.map(function(label,i){
      var n=i+1,row=persisted[n],state=row&&row.status?row.status:(n<step?"done":(n===step?"current":""));
      if(state==="completed")state="done";
      var statusLabel=state==="blocked"?"Bloquée":state==="done"?"Terminée":state==="current"?"En cours":"À venir";
      var icon=state==="done"?'<i class="fa-solid fa-check"></i>':state==="current"?'<i class="fa-solid fa-hourglass-half"></i>':state==="blocked"?'<i class="fa-solid fa-triangle-exclamation"></i>':'<i class="fa-regular fa-circle"></i>';
      if(detailed){
        return '<div class="detail-step '+state+'"><span class="detail-dot">'+icon+'</span><div><strong>'+escapeHtml((row&&row.title)||label)+'</strong><small>'+statusLabel+'</small></div></div>';
      }
      return '<div class="timeline-step '+state+'"><span class="timeline-dot">'+icon+'</span><strong>'+escapeHtml((row&&row.title)||label)+'</strong><small>'+statusLabel+'</small></div>';
    }).join("");
  }
  function getFocusGuide(step){
    return ({1:"etudes",2:"etudes",3:"documents",4:"documents",5:"visa",6:"transport",7:"transport",8:"arrivee",9:"arrivee"})[step]||"etudes";
  }
  function getFocusPhase(step){
    return ({1:"Orientation",2:"Choix de filière",3:"Préparation du dossier",4:"Admission",5:"Visa & formalités",6:"Préparation du voyage",7:"Départ",8:"Arrivée en Russie",9:"Installation"})[step]||"Parcours";
  }
  function getPersonalTip(filiere,step){
    var f=(filiere||"").toLowerCase();
    var base={
      1:"Clarifiez votre niveau, votre filière et la ville avant de lancer les démarches.",
      2:"Confirmez la filière qui correspond à votre projet et gardez cette information à jour.",
      3:"Rassemblez les pièces demandées et conservez des copies numériques lisibles.",
      4:"Suivez la réponse de l'établissement et réagissez rapidement aux demandes complémentaires.",
      5:"Vérifiez la cohérence du dossier avant le dépôt et suivez les consignes de l'autorité compétente.",
      6:"Organisez billet, bagages, adresse d'arrivée et contacts utiles dans un seul endroit.",
      7:"Gardez vos documents de voyage accessibles et confirmez vos informations de départ.",
      8:"Sécurisez votre arrivée, votre logement et vos premiers repères dès les premières heures.",
      9:"Finalisez votre installation et gardez les contacts, informations et documents utiles à portée de main."
    };
    var tip=base[step]||base[1];
    if(f.indexOf("médec")>-1||f.indexOf("pharm")>-1){tip+=" Pour une filière de santé, demandez à HEVAE si des pièces ou contrôles supplémentaires sont requis pour votre établissement.";}
    else if(f.indexOf("informat")>-1){tip+=" Pensez également à préparer vos outils numériques et vos accès utiles avant le départ.";}
    else if(f.indexOf("ingén")>-1||f.indexOf("génie")>-1||f.indexOf("architecture")>-1){tip+=" Vérifiez aussi les éventuels besoins spécifiques liés à votre programme.";}
    return tip;
  }
  var CHECKLIST_STAGE_ITEMS={
    1:[
      {id:"identity",icon:"fa-passport",title:"Vérifier mon identité",text:"Contrôlez votre passeport et les informations utilisées pour le dossier."},
      {id:"project",icon:"fa-compass",title:"Clarifier mon projet",text:"Confirmez votre niveau, votre objectif et votre ville cible."},
      {id:"sources",icon:"fa-link",title:"Repérer les sources officielles",text:"Enregistrez les portails utiles pour votre candidature."},
      {id:"advisor",icon:"fa-comments",title:"Faire le point avec HEVAE",text:"Préparez les questions à poser avant les démarches."}
    ],
    2:[
      {id:"field-choice",icon:"fa-graduation-cap",title:"Confirmer ma filière",text:"Vérifiez que la filière de votre profil correspond à votre projet."},
      {id:"city-choice",icon:"fa-location-dot",title:"Choisir ma ville cible",text:"Identifiez la ville souhaitée selon votre projet et les options disponibles."},
      {id:"budget-target",icon:"fa-wallet",title:"Définir mon budget",text:"Cadrez les frais d'études, de vie et de voyage à anticiper."},
      {id:"advisor-field",icon:"fa-comments",title:"Valider mon orientation",text:"Demandez à HEVAE de confirmer la prochaine action utile."}
    ],
    3:[
      {id:"docs",icon:"fa-file-circle-check",title:"Préparer mes pièces",text:"Rassemblez diplômes, relevés et pièces demandées."},
      {id:"translations",icon:"fa-language",title:"Identifier les traductions",text:"Confirmez quelles pièces doivent être traduites et selon quelle procédure."},
      {id:"backup",icon:"fa-cloud-arrow-up",title:"Conserver une copie numérique",text:"Gardez une version lisible de chaque pièce dans votre espace."},
      {id:"naming",icon:"fa-file-signature",title:"Nommer mes fichiers",text:"Utilisez des noms simples pour retrouver rapidement les documents."}
    ],
    4:[
      {id:"application",icon:"fa-paper-plane",title:"Suivre ma candidature",text:"Conservez les références et les échéances communiquées par l'établissement."},
      {id:"response",icon:"fa-envelope-open-text",title:"Surveiller la réponse",text:"Vérifiez régulièrement les informations transmises par l'établissement."},
      {id:"complement",icon:"fa-list-check",title:"Répondre aux compléments",text:"Ajoutez rapidement toute pièce réellement demandée."},
      {id:"admission-copy",icon:"fa-folder-open",title:"Archiver la décision",text:"Conservez la confirmation ou les documents d'admission reçus."}
    ],
    5:[
      {id:"visa-docs",icon:"fa-passport",title:"Vérifier mon dossier visa",text:"Contrôlez la cohérence des informations et des pièces avant le dépôt."},
      {id:"appointment",icon:"fa-calendar-check",title:"Suivre mon rendez-vous",text:"Gardez la date, le lieu et les instructions de votre démarche."},
      {id:"originals",icon:"fa-folder-open",title:"Séparer originaux et copies",text:"Préparez un jeu de documents pratique à emporter."},
      {id:"visa-source",icon:"fa-building-columns",title:"Vérifier la source officielle",text:"Confirmez les modalités applicables auprès de l'autorité compétente."}
    ],
    6:[
      {id:"ticket",icon:"fa-ticket",title:"Vérifier mon billet",text:"Contrôlez horaires, escales, référence et franchise bagages."},
      {id:"arrival",icon:"fa-location-dot",title:"Sécuriser mon arrivée",text:"Conservez l'adresse du logement et le contact de réception."},
      {id:"cabin",icon:"fa-suitcase-rolling",title:"Préparer mon bagage cabine",text:"Gardez passeport, visa et documents essentiels avec vous."},
      {id:"budget",icon:"fa-wallet",title:"Prévoir mon budget de départ",text:"Anticipez les premières dépenses et une petite réserve."}
    ],
    7:[
      {id:"departure-docs",icon:"fa-passport",title:"Garder mes documents accessibles",text:"Passeport, visa, billet et informations d'arrivée doivent rester accessibles."},
      {id:"departure-check",icon:"fa-plane-departure",title:"Vérifier les horaires",text:"Contrôlez l'heure de départ, les escales et le lieu d'embarquement."},
      {id:"contacts",icon:"fa-address-book",title:"Conserver mes contacts",text:"Gardez les contacts utiles hors ligne avant le départ."},
      {id:"offline",icon:"fa-cloud-arrow-down",title:"Préparer mes copies hors ligne",text:"Conservez une copie du billet et des informations importantes sur votre téléphone."}
    ],
    8:[
      {id:"housing",icon:"fa-house",title:"Rejoindre mon logement",text:"Vérifiez l'adresse et les modalités d'accès prévues."},
      {id:"arrival-check",icon:"fa-circle-check",title:"Confirmer mon arrivée",text:"Informez votre référent selon le protocole prévu."},
      {id:"campus",icon:"fa-building-columns",title:"Repérer mon campus",text:"Identifiez l'administration, les bâtiments essentiels et les trajets utiles."},
      {id:"first-72",icon:"fa-clock",title:"Organiser mes 72 premières heures",text:"Regroupez vos premières priorités au même endroit."}
    ],
    9:[
      {id:"installation",icon:"fa-house-circle-check",title:"Finaliser mon installation",text:"Vérifiez logement, accès et informations pratiques."},
      {id:"administrative",icon:"fa-clipboard-check",title:"Suivre les formalités restantes",text:"Notez uniquement les démarches réellement communiquées par votre établissement."},
      {id:"campus-routine",icon:"fa-calendar-days",title:"Installer ma routine",text:"Repérez cours, trajets, services utiles et contacts du quotidien."},
      {id:"support",icon:"fa-comments",title:"Garder un canal de suivi",text:"Utilisez votre espace HEVAE pour les demandes qui restent ouvertes."}
    ]
  };
  var CHECKLIST_FIELD_EXTRAS={
    "health":[{id:"health-check",icon:"fa-kit-medical",title:"Vérifier les exigences de santé",text:"Demandez à HEVAE si votre programme impose des pièces ou contrôles particuliers."}],
    "tech":[{id:"digital",icon:"fa-laptop",title:"Préparer mes outils numériques",text:"Vérifiez les appareils, accès et sauvegardes utiles pour votre formation."}],
    "engineering":[{id:"program",icon:"fa-screwdriver-wrench",title:"Vérifier les besoins du programme",text:"Demandez si votre établissement recommande un matériel ou logiciel spécifique."}],
    "language":[{id:"language",icon:"fa-language",title:"Préparer mon adaptation linguistique",text:"Identifiez le vocabulaire utile pour le campus, le logement et les démarches."}]
  };
  function checklistFieldKey(filiere){
    var f=(filiere||"").toLowerCase();
    if(/médec|pharm|odont/.test(f))return"health";
    if(/informat|numérique|logiciel/.test(f))return"tech";
    if(/ingén|génie|architecture/.test(f))return"engineering";
    if(/langue|lingu/.test(f))return"language";
    return"";
  }
  function getChecklistItems(filiere,step){
    var items=(CHECKLIST_STAGE_ITEMS[step]||CHECKLIST_STAGE_ITEMS[1]).slice(0);
    var key=checklistFieldKey(filiere), extra=CHECKLIST_FIELD_EXTRAS[key];
    if(extra)items.push(extra[0]);
    return items.slice(0,5);
  }
  function checklistStorageKey(user){return "hevae_checklist_"+(user&&user.id||"guest");}
  function readChecklistState(user){
    try{return JSON.parse(localStorage.getItem(checklistStorageKey(user))||"{}");}catch(e){return {}}
  }
  function writeChecklistState(user,state){
    try{localStorage.setItem(checklistStorageKey(user),JSON.stringify(state||{}));}catch(e){}
  }
  function renderChecklist(user,dossier,step){
    var filiere=(user&&user.user_metadata&&user.user_metadata.filiere)||(dossier&&dossier.filiere)||"";
    var items=getChecklistItems(filiere,step),state=readChecklistState(user),done=items.filter(function(item){return state[item.id]===true}).length;
    var pct=items.length?Math.round((done/items.length)*100):0;
    var phase=getFocusPhase(step);
    setText("checklistTitle","Votre checklist · "+phase);
    setText("checklistSubtitle",filiere?"Une courte liste adaptée à « "+filiere+" ».":"Une courte liste adaptée à l’étape actuelle.");
    setText("checklistProgress",pct+"%");
    var fill=qs("#checklistProgressFill");if(fill)fill.style.width=pct+"%";
    var scope=qs("#checklistScope");
    if(scope){scope.innerHTML=done===items.length?'<i class="fa-solid fa-circle-check"></i> Tout est coché pour cette phase.':'<i class="fa-solid fa-circle-info"></i> Repères indicatifs · votre dossier HEVAE reste la référence.';}
    setText("documentsChecklistTitle","Checklist · "+phase);
    setText("documentsChecklistSubtitle",filiere?"Adaptée à votre phase et à « "+filiere+" ».":"Adaptée à votre phase actuelle.");
    setText("documentsChecklistBadge",done+" / "+items.length);
    var dashboardList=qs("#dashboardChecklistList"),docList=qs("#documentsChecklistList");
    var render=function(limit){return items.slice(0,limit||items.length).map(function(item){
      var checked=state[item.id]===true;
      return '<label class="checklist-item '+(checked?"is-done":"")+'"><input type="checkbox" data-checklist-id="'+escapeHtml(item.id)+'" '+(checked?"checked":"")+'><span class="checkmark"><i class="fa-solid fa-check"></i></span><span class="checklist-item-copy"><strong>'+escapeHtml(item.title)+'</strong><small>'+escapeHtml(item.text)+'</small></span></label>';
    }).join("");};
    if(dashboardList)dashboardList.innerHTML=render(3);
    if(docList)docList.innerHTML=render(items.length);
    qsa("[data-checklist-id]").forEach(function(input){input.addEventListener("change",function(){
      state[input.getAttribute("data-checklist-id")]=input.checked;writeChecklistState(user,state);renderChecklist(user,dossier,step);
    });});
  }
  function renderGuideContext(user,dossier,step){
    var filiere=(user&&user.user_metadata&&user.user_metadata.filiere)||(dossier&&dossier.filiere)||"";
    var phase=getFocusPhase(step),key=getFocusGuide(step),titleMap={documents:"Documents à préparer",visa:"Visa & formalités",budget:"Budget & paiements",logement:"Logement & campus",sante:"Santé & assurance",transport:"Voyage & bagages",quotidien:"Climat & vie quotidienne",etudes:"Études & adaptation",arrivee:"Les 72 premières heures"};
    setText("guideContextTitle",titleMap[key]||"Votre repère du moment");
    setText("guideContextText",filiere?"Phase « "+phase+" » · repères utiles pour votre projet « "+filiere+" ». ":"Phase « "+phase+" » · ouvrez la rubrique correspondant à votre prochaine action.");
    var btn=qs("#guideContextBtn");
    if(btn){btn.setAttribute("data-guide-focus",key);btn.setAttribute("data-view","guide");}
  }

  function renderPersonalFocus(user,dossier,step){
    var filiere=(user&&user.user_metadata&&user.user_metadata.filiere)||(dossier&&dossier.filiere)||"Votre filière";
    var phase=getFocusPhase(step), key=getFocusGuide(step);
    setText("dashboardStudyTitle",filiere&&filiere!=="—"?filiere:"Votre projet d’études");
    setText("dashboardPersonalTip",getPersonalTip(filiere,step));
    setText("dashboardFocusField","Filière · "+(filiere&&filiere!=="—"?filiere:"à préciser"));
    setText("dashboardFocusPhase","Phase · "+phase);
    var btn=qs("#dashboardGuideFocus");
    if(btn){btn.setAttribute("data-guide-focus",key);}
    renderChecklist(user,dossier,step);
    renderGuideContext(user,dossier,step);
  }

  function renderDossier(user,dossier,steps,loadError){
    window.__hevaeLastDossier=dossier||null;
    var name=(dossier&&dossier.full_name)||((user&&user.user_metadata&&user.user_metadata.full_name))||(user&&user.email)||"Étudiant";
    var step=getStep(user,dossier,steps);
    var pct=Math.round((step/9)*100);
    var avatar=initials(name);
    currentUserId=user.id;
    setText("studentNameDisplay",name.split(/\s+/)[0]||"Étudiant");
    setText("sidebarName",name);setText("sidebarEmail",user.email);
    setText("dashboardProfileName",name);setText("dashboardProfileEmail",user.email);
    setText("profileName",name);setText("profileEmail",user.email);
    if(user.user_metadata&&user.user_metadata.avatar_path){
      applyAvatarUrl("",user);
      loadAvatar(user);
    }else{
      ["sidebarAvatar","topbarAvatar","dashboardAvatar","profileAvatar"].forEach(function(id){var el=document.getElementById(id);if(el)el.textContent=avatar});
    }
    renderStudentProfile(user,dossier);

    ["dossierLoading"].forEach(function(id){var el=document.getElementById(id);if(el)el.hidden=true});
    var empty=qs("#dossierEmpty"),content=qs("#dossierContent"),errorBox=qs("#dossierError");
    if(errorBox)errorBox.hidden=!loadError;
    if(!dossier){
      if(empty)empty.hidden=!!loadError;if(content)content.hidden=true;
      setText("dashboardStepLabel",loadError?"Synchronisation":"Dossier à activer");setText("dashboardPercent","—");
      var percentEl=qs("#dashboardPercent");if(percentEl)percentEl.removeAttribute("data-number");
      setText("dashboardNextAction","Votre dossier sera activé par l'équipe HEVAE.");
      setText("metricStep","Activation");
      setText("dashboardFiliere","Filière : —");setText("dashboardDestination","Destination : —");
      setText("dossierFiliereHero","—");setText("dossierDestinationHero","—");
      setText("dashboardProfileField",(user.user_metadata&&user.user_metadata.filiere)||"—");
      setText("dashboardProfileDestination","—");
      setText("profileFiliere",(user.user_metadata&&user.user_metadata.filiere)||"—");setText("profileDestination","—");setText("profileConseiller","—");setText("profileCreatedAt",formatDate(user.created_at));
      renderPersonalFocus(user,dossier,1);
      renderTimeline("dashboardTimeline",1,false,[]);
      renderPersistedStepSummary([],1);
      prepDashboardMotion();
      return;
    }
    if(empty)empty.hidden=true;if(content)content.hidden=false;if(errorBox)errorBox.hidden=true;

    setText("dashboardStepLabel","Étape "+step+" sur 9");
    setText("metricStep","Étape "+step+"/9");
    animatePercent("dashboardPercent",pct);
    setText("dashboardNextAction",dossier.next_action||"Aucune action en attente pour le moment.");
    setText("dossierProgressLabel","Étape "+step+" sur 9");
    setText("dossierNextAction",dossier.next_action||"Aucune action en attente.");
    var profileFiliere=(user.user_metadata&&user.user_metadata.filiere)||dossier.filiere||"—";
    setText("dossierFiliereHero",dossier.filiere||profileFiliere||"Filière non renseignée");
    setText("dossierDestinationHero",dossier.destination||"Destination non renseignée");
    setText("profileFiliere",profileFiliere);setText("profileDestination",dossier.destination||"—");setText("profileConseiller",dossier.conseiller||"—");setText("profileCreatedAt",formatDate(user.created_at));
    setText("dashboardProfileField",profileFiliere);setText("dashboardProfileDestination",dossier.destination||"—");
    renderPersonalFocus(user,dossier,step);

    var filiereEl=qs("#dashboardFiliere"),destEl=qs("#dashboardDestination");
    if(filiereEl)filiereEl.innerHTML='<i class="fa-solid fa-graduation-cap"></i> '+escapeHtml(dossier.filiere||profileFiliere||"—");
    if(destEl)destEl.innerHTML='<i class="fa-solid fa-location-dot"></i> '+escapeHtml(dossier.destination||"—");

    var fill=qs("#dashboardProgressFill"),big=qs("#dossierProgressFill");
    if(fill)fill.style.width=pct+"%";if(big)big.style.width=pct+"%";
    var ring=qs("#progressRing");if(ring){ring.style.setProperty("--progress",pct+"%");ring.setAttribute("aria-label","Progression "+pct+" pour cent");}
    renderTimeline("dashboardTimeline",step,false,steps);
    renderTimeline("detailTimeline",step,true,steps);
    renderPersistedStepSummary(steps,step);
    prepDashboardMotion();
  }

  function renderPersistedStepSummary(rows,currentStep){
    var map=Array.isArray(rows)?rows:[];
    var current=map.find(function(r){return r.step_no===currentStep});
    setText("dashboardCurrentStepTitle",(current&&current.title)||STEPS[currentStep-1]||"Étape en cours");
    var stepCount=map.length||9;
    setText("dossierStepCount",stepCount+" étapes persistées");
  }

  function formatDate(value){try{return value?new Date(value).toLocaleDateString("fr-FR",{day:"2-digit",month:"long",year:"numeric"}):"—"}catch(e){return"—"}}
  function renderStudentProfile(user,dossier){
    var value=(user&&user.user_metadata&&user.user_metadata.filiere)||((dossier&&dossier.filiere)||"");
    var input=qs("#profileFiliereInput");
    if(input){input.value=value; if(input.value!==value)input.value="Autre";}
  }

  var saveProfileFiliere=qs("#saveProfileFiliere");
  if(saveProfileFiliere)saveProfileFiliere.addEventListener("click",function(){
    if(!currentUser)return;
    var input=qs("#profileFiliereInput"),status=qs("#profileEditStatus"),value=input&&input.value||"";
    if(!value){if(status){status.hidden=false;status.className="profile-edit-status error";status.textContent="Sélectionnez une filière avant d’enregistrer.";}return;}
    saveProfileFiliere.disabled=true;
    if(status){status.hidden=false;status.className="profile-edit-status loading";status.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Enregistrement…';}
    supabase.auth.updateUser({data:{filiere:value}}).then(function(r){
      if(r.error)throw r.error;
      currentUser=r.data.user||currentUser;
      setText("profileFiliere",value);setText("dashboardProfileField",value);
      return syncStudentProfile(currentUser,window.__hevaeLastDossier).then(function(){
        if(status){status.className="profile-edit-status success";status.innerHTML='<i class="fa-solid fa-circle-check"></i> Filière enregistrée dans votre profil.';}
        setTimeout(function(){if(status)status.hidden=true;},2800);
      });
    }).catch(function(err){
      if(status){status.hidden=false;status.className="profile-edit-status error";status.textContent="Impossible d’enregistrer la filière pour le moment.";}
    }).finally(function(){saveProfileFiliere.disabled=false;});
  });

  /* ============================ PROFILE AVATAR ============================ */
  function setAvatarElement(id,url,name){
    var el=document.getElementById(id);if(!el)return;
    el.innerHTML="";
    if(url){
      var img=document.createElement("img");img.src=url;img.alt="Photo de profil de "+(name||"l'étudiant");img.loading="lazy";img.decoding="async";
      img.addEventListener("error",function(){el.innerHTML=escapeHtml(initials(name));});
      el.appendChild(img);
    }else{el.textContent=initials(name);}
  }
  function applyAvatarUrl(url,user){
    var name=(user&&user.user_metadata&&user.user_metadata.full_name)||(user&&user.email)||"Étudiant";
    ["sidebarAvatar","topbarAvatar","dashboardAvatar","profileAvatar"].forEach(function(id){setAvatarElement(id,url,name);});
  }
  function loadAvatar(user){
    var path=user&&user.user_metadata&&user.user_metadata.avatar_path;
    if(!path){applyAvatarUrl("",user);return Promise.resolve("");}
    return supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path,3600).then(function(r){
      var url=(r.data&&r.data.signedUrl)||"";applyAvatarUrl(url,user);return url;
    }).catch(function(){applyAvatarUrl("",user);return"";});
  }
  function syncStudentProfile(user,dossier){
    if(!user||!user.id)return Promise.resolve();
    var meta=user.user_metadata||{},name=meta.full_name||(dossier&&dossier.full_name)||"Étudiant";
    return supabase.from("student_profiles").upsert({
      user_id:user.id,email:user.email||null,full_name:name,field:meta.filiere||((dossier&&dossier.filiere)||null),
      avatar_path:meta.avatar_path||null,country:"Mali"
    },{onConflict:"user_id"}).then(function(r){if(r.error)throw r.error;return r;}).catch(function(){return null;});
  }
  function readAvatar(file){
    return new Promise(function(resolve,reject){
      var reader=new FileReader();reader.onload=function(){resolve(reader.result)};reader.onerror=reject;reader.readAsDataURL(file);
    });
  }
  function prepareAvatarFile(file){
    return readAvatar(file).then(function(dataUrl){
      return new Promise(function(resolve){
        var img=new Image();
        img.onload=function(){
          try{
            var max=720,scale=Math.min(1,max/Math.max(img.width,img.height)),canvas=document.createElement("canvas");
            canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
            var ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,canvas.width,canvas.height);
            canvas.toBlob(function(blob){resolve(blob||file);},"image/jpeg",0.86);
          }catch(e){resolve(file)}
        };
        img.onerror=function(){resolve(file)};img.src=dataUrl;
      });
    });
  }
  function setAvatarStatus(state,text){
    var status=qs("#avatarStatus");if(!status)return;
    status.hidden=false;status.className="profile-avatar-status "+state;status.textContent=text;
    if(state!=="loading")setTimeout(function(){if(status)status.hidden=true;},3200);
  }
  function uploadProfileAvatar(file){
    if(!currentUser||!file)return;
    if(!/^image\/(jpeg|png|webp)$/.test(file.type||"")){setAvatarStatus("error","Format accepté : JPG, PNG ou WebP.");return}
    if(file.size>MAX_AVATAR_SIZE){setAvatarStatus("error","La photo doit faire 2 Mo maximum.");return}
    var oldPath=currentUser.user_metadata&&currentUser.user_metadata.avatar_path;
    setAvatarStatus("loading","Préparation de la photo…");
    var path=currentUser.id+"/avatar-"+Date.now()+".jpg",uploaded=false,metadataUpdated=false;
    prepareAvatarFile(file).then(function(blob){
      return supabase.storage.from(AVATAR_BUCKET).upload(path,blob,{upsert:false,contentType:"image/jpeg",cacheControl:"3600"}).then(function(r){
        if(r.error)throw r.error; uploaded=true;
        return supabase.auth.updateUser({data:{avatar_path:path}}).then(function(ur){
          if(ur.error)throw ur.error;
          metadataUpdated=true; currentUser=ur.data.user||currentUser;
          applyAvatarUrl("",currentUser);
          return syncStudentProfile(currentUser,window.__hevaeLastDossier);
        });
      });
    }).then(function(){
      if(oldPath&&oldPath!==path){supabase.storage.from(AVATAR_BUCKET).remove([oldPath]).catch(function(){});}
      return supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path,3600).then(function(sr){
        applyAvatarUrl((sr.data&&sr.data.signedUrl)||"",currentUser);
      }).catch(function(){
        // The photo is already saved. Keep it and retry the signed URL on next load.
        applyAvatarUrl("",currentUser);
      });
    }).then(function(){
      setAvatarStatus("success","Photo de profil mise à jour.");
    }).catch(function(err){
      if(uploaded&&!metadataUpdated){supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(function(){});}
      setAvatarStatus("error","Impossible de modifier la photo. Vérifiez votre connexion et les droits du coffre d’avatars.");
      loadAvatar(currentUser);
    });
  }
  function removeProfileAvatar(){
    if(!currentUser)return;var path=currentUser.user_metadata&&currentUser.user_metadata.avatar_path;if(!path){applyAvatarUrl("",currentUser);return;}
    if(!window.confirm("Retirer votre photo de profil ?"))return;
    setAvatarStatus("loading","Suppression…");
    supabase.auth.updateUser({data:{avatar_path:""}}).then(function(r){
      if(r.error)throw r.error; currentUser=r.data.user||currentUser; applyAvatarUrl("",currentUser);
      return syncStudentProfile(currentUser,window.__hevaeLastDossier);
    }).then(function(){
      return supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(function(){});
    }).then(function(){setAvatarStatus("success","Photo de profil retirée.");}).catch(function(){setAvatarStatus("error","Impossible de retirer la photo pour le moment.");loadAvatar(currentUser);});
  }
  var avatarInput=qs("#avatarInput"),removeAvatarBtn=qs("#removeAvatarBtn");
  if(avatarInput)avatarInput.addEventListener("change",function(){var file=avatarInput.files&&avatarInput.files[0];avatarInput.value="";uploadProfileAvatar(file)});
  if(removeAvatarBtn)removeAvatarBtn.addEventListener("click",removeProfileAvatar);

  var resetChecklistBtn=qs("#resetChecklistBtn");
  if(resetChecklistBtn)resetChecklistBtn.addEventListener("click",function(){
    if(!currentUser)return;
    if(!window.confirm("Réinitialiser les coches de votre checklist personnelle ?"))return;
    writeChecklistState(currentUser,{});
    var dossierHint=window.__hevaeLastDossier||null;
    var step=getStep(currentUser,dossierHint);
    renderChecklist(currentUser,dossierHint,step);
  });

  function loadDossier(user){
    var load=qs("#dossierLoading"),empty=qs("#dossierEmpty"),content=qs("#dossierContent"),errorBox=qs("#dossierError");
    lastDossierLoadUserId=user.id;
    if(load)load.hidden=false;if(empty)empty.hidden=true;if(content)content.hidden=true;if(errorBox)errorBox.hidden=true;
    return supabase.from("dossiers").select("*").eq("user_id",user.id).maybeSingle().then(function(r){
      if(r.error)throw r.error;
      window.__hevaeLastDossier=r.data||null;
      return supabase.from("dossier_steps").select("*").eq("user_id",user.id).order("step_no",{ascending:true}).then(function(sr){
        var steps=(sr&&sr.error)?[]:(sr.data||[]);
        lastDossierSteps=steps;
        renderDashboardDeadlines();
        if(load)load.hidden=true;
        renderDossier(user,r.data||null,steps,false);
        return {dossier:r.data||null,steps:steps};
      });
    }).catch(function(){
      window.__hevaeLastDossier=null;
      lastDossierSteps=[];renderDashboardDeadlines();
      if(load)load.hidden=true;
      renderDossier(user,null,[],true);
      throw new Error("Dossier unavailable");
    });
  }

  /* ============================ DASHBOARD DEADLINES ============================ */
  var lastDossierSteps=[], lastDocumentRequestRows=[];
  function deadlineStateClient(dateValue){
    if(!dateValue)return"future";
    var now=new Date();now.setHours(0,0,0,0);
    var d=new Date(dateValue+"T00:00:00");
    if(d<now)return"overdue";
    if(d.getTime()===now.getTime())return"today";
    var week=new Date(now);week.setDate(week.getDate()+7);
    if(d<=week)return"week";
    return"future";
  }
  function deadlineLabelClient(state){return state==="overdue"?"En retard":state==="today"?"Aujourd'hui":state==="week"?"Cette semaine":"À venir"}
  function renderDashboardDeadlines(){
    var host=qs("#dashboardDeadlinesList"),empty=qs("#dashboardDeadlinesEmpty"),err=qs("#dashboardDeadlinesError");
    if(!host)return;
    if(err)err.hidden=true;
    var rows=[];
    (lastDossierSteps||[]).forEach(function(r){
      if(!r||!r.due_date||r.status==="completed"||r.status==="blocked")return;
      rows.push({date:r.due_date,label:r.title||STEPS[Math.max(0,Math.min(8,Number(r.step_no||1)-1))]||"Étape",detail:r.next_action||"Échéance de votre parcours",kind:"step",priority:deadlineStateClient(r.due_date)});
    });
    (lastDocumentRequestRows||[]).forEach(function(r){
      if(!r||!r.due_date||r.status!=="pending")return;
      rows.push({date:r.due_date,label:r.title||"Document demandé",detail:r.description||"Pièce à fournir à HEVAE",kind:"document",priority:deadlineStateClient(r.due_date)});
    });
    var rank={overdue:0,today:1,week:2,future:3};
    rows=rows.filter(function(x){return x.priority!=="future"}).sort(function(a,b){return rank[a.priority]-rank[b.priority]||new Date(a.date)-new Date(b.date)}).slice(0,3);
    if(!rows.length){host.innerHTML="";if(empty)empty.hidden=false;return;}
    if(empty)empty.hidden=true;
    host.innerHTML=rows.map(function(x){var d=new Date(x.date+"T00:00:00");var tone=x.priority;var month=d.toLocaleDateString("fr-FR",{month:"short"}).replace(".","");return '<button type="button" class="dashboard-deadline-item" data-view="'+(x.kind==="document"?"documents":"dossier")+'"><span class="dashboard-deadline-date '+tone+'"><strong>'+d.getDate()+'</strong><small>'+escapeHtml(month)+'</small></span><span class="dashboard-deadline-copy"><strong>'+escapeHtml(x.label)+'</strong><small>'+escapeHtml(deadlineLabelClient(x.priority)+" · "+x.detail)+'</small></span><i class="fa-solid fa-chevron-right"></i></button>'}).join("");
  }
  function updateNotificationNavBadge(count){
    qsa("#notificationsNavBadge,#notificationsNavBadgeMobile").forEach(function(b){var n=Number(count||0);b.hidden=n<=0;b.textContent=n>99?"99+":String(n);b.setAttribute("aria-label",n+" notification"+(n>1?"s":"")+" non lue"+(n>1?"s":""));});
  }

  /* ============================ NOTIFICATIONS ============================ */
  function notificationCategory(n){
    var raw=String((n&&n.category)|| (n&&n.type)||"").toLowerCase();
    if(/document|piece|fichier/.test(raw))return"document";
    if(/dossier|admission|visa|procedure/.test(raw))return"dossier";
    if(/rappel|reminder|deadline|echeance|échéance/.test(raw))return"reminder";
    if(/message|hevae|conseiller/.test(raw))return"message";
    var text=String((n&&n.title)||"")+" "+String((n&&n.message)||"");
    text=text.toLowerCase();
    if(/document|passeport|relevé|releve|dipl[oô]me|fichier/.test(text))return"document";
    if(/visa|admission|dossier|universit/.test(text))return"dossier";
    if(/rappel|demain|bient[oô]t|échéance|echeance|urgent/.test(text))return"reminder";
    if(/message|conseiller|hevae/.test(text))return"message";
    return"information";
  }
  function notificationLabel(cat){return ({document:"Document",dossier:"Dossier",reminder:"Rappel",message:"HEVAE",information:"Information"})[cat]||"Information"}
  function notificationIcon(cat){return ({document:"fa-file-lines",dossier:"fa-folder-open",reminder:"fa-clock",message:"fa-message",information:"fa-circle-info"})[cat]||"fa-circle-info"}
  function notificationKey(n,index){return stableHash([n&&n.id,n&&n.created_at,n&&n.title,n&&n.message,index].join("|"))}
  function readNotificationState(userId){try{return JSON.parse(localStorage.getItem(NOTIFICATION_READ_PREFIX+userId)||"{}")}catch(e){return {}}}
  function writeNotificationState(userId,state){try{localStorage.setItem(NOTIFICATION_READ_PREFIX+userId,JSON.stringify(state||{}))}catch(e){}}
  function markNotificationRead(userId,key){var state=readNotificationState(userId);state[key]=true;writeNotificationState(userId,state);renderNotifications(lastNotificationsRows)}
  function renderNotificationItem(n,userId,index){
    var cat=notificationCategory(n),key=notificationKey(n,index),read=readNotificationState(userId)[key]===true,date="";
    try{date=n.created_at?new Date(n.created_at).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"}):""}catch(e){}
    return '<article class="notification '+(read?"is-read":"is-unread")+'" data-notification-key="'+key+'" data-notification-category="'+cat+'" tabindex="0" role="button" aria-label="'+(read?"Notification lue":"Notification non lue")+'">'+
      '<i class="fa-solid '+notificationIcon(cat)+'"></i><div class="notification-copy"><div class="notification-heading"><strong>'+escapeHtml(n.title||"Notification")+'</strong><span class="notification-category">'+notificationLabel(cat)+'</span></div><p>'+escapeHtml(n.message||"")+'</p>'+(date?'<time>'+date+'</time>':"")+'</div><span class="notification-dot" aria-hidden="true"></span></article>';
  }
  function bindNotificationInteractions(){
    [qs("#feedList"),qs("#notificationsHistoryList")].forEach(function(list){if(!list||list.getAttribute("data-bound")==="1")return;list.setAttribute("data-bound","1");list.addEventListener("click",function(e){var item=e.target.closest(".notification");if(!item)return;markNotificationRead(currentUserId,item.getAttribute("data-notification-key"));});list.addEventListener("keydown",function(e){if(e.key!=="Enter"&&e.key!==" ")return;var item=e.target.closest(".notification");if(!item)return;e.preventDefault();markNotificationRead(currentUserId,item.getAttribute("data-notification-key"));});});
  }
  function renderNotifications(rows){
    rows=rows||[];lastNotificationsRows=rows;var userId=currentUserId||"guest",state=readNotificationState(userId);
    var unread=rows.reduce(function(n,row,i){return n+(state[notificationKey(row,i)]?0:1)},0);
    setMetricNumber("metricNotifications",unread);updateNotificationNavBadge(unread);
    var feed=qs("#feedList"),feedEmpty=qs("#feedEmpty"),feedError=qs("#feedError");
    if(feedError)feedError.hidden=true;
    if(feed){feed.innerHTML=rows.slice(0,5).map(function(n,i){return renderNotificationItem(n,userId,i)}).join("");}
    if(feedEmpty)feedEmpty.hidden=rows.length>0;
    var hist=qs("#notificationsHistoryList"),histEmpty=qs("#notificationsHistoryEmpty"),histErr=qs("#notificationsHistoryError");
    if(hist)hist.innerHTML=rows.map(function(n,i){return renderNotificationItem(n,userId,i)}).join("");
    if(histEmpty)histEmpty.hidden=rows.length>0;
    if(histErr)histErr.hidden=true;
    bindNotificationInteractions();
    filterNotifications();
  }
  function loadNotifications(userId){
    var histLoad=qs("#notificationsHistoryLoading"),histErr=qs("#notificationsHistoryError"),feedErr=qs("#feedError");
    if(histLoad)histLoad.hidden=false;if(histErr)histErr.hidden=true;if(feedErr)feedErr.hidden=true;
    return supabase.from("notifications").select("*").eq("user_id",userId).order("created_at",{ascending:false}).limit(NOTIFICATIONS_LIMIT).then(function(r){
      if(r.error)throw r.error;
      if(histLoad)histLoad.hidden=true;
      renderNotifications(r.data||[]);
      return r.data||[];
    }).catch(function(){
      if(histLoad)histLoad.hidden=true;if(histErr)histErr.hidden=false;if(feedErr)feedErr.hidden=false;
      lastNotificationsRows=[];setMetricNumber("metricNotifications",0);if(qs("#feedList"))qs("#feedList").innerHTML="";if(qs("#notificationsHistoryList"))qs("#notificationsHistoryList").innerHTML="";if(qs("#feedEmpty"))qs("#feedEmpty").hidden=true;if(qs("#notificationsHistoryEmpty"))qs("#notificationsHistoryEmpty").hidden=true;
      throw new Error("Notifications unavailable");
    });
  }
  function filterNotifications(){
    var filter=qs("#notificationFilter"),value=filter&&filter.value||"all",items=qsa("#notificationsHistoryList .notification"),shown=0;
    items.forEach(function(item){var show=value==="all"||item.getAttribute("data-notification-category")===value;item.hidden=!show;if(show)shown++});
    var empty=qs("#notificationsHistoryEmpty");if(empty&&lastNotificationsRows.length)empty.hidden=shown>0;
    var title=qs("#notificationsHistoryTitle");if(title)title.textContent=value==="all"?"Dernières notifications":"Notifications · "+notificationLabel(value);
  }
  function markAllNotificationsRead(){
    if(!currentUserId||!lastNotificationsRows.length)return;var state=readNotificationState(currentUserId);lastNotificationsRows.forEach(function(n,i){state[notificationKey(n,i)]=true});writeNotificationState(currentUserId,state);renderNotifications(lastNotificationsRows);
  }
  bindNotificationInteractions();
  var notificationFilter=qs("#notificationFilter");if(notificationFilter)notificationFilter.addEventListener("change",filterNotifications);
  var markAllNotificationsReadBtn=qs("#markAllNotificationsRead");if(markAllNotificationsReadBtn)markAllNotificationsReadBtn.addEventListener("click",markAllNotificationsRead);
  qsa("[data-retry-notifications]").forEach(function(btn){btn.addEventListener("click",function(){if(currentUserId)loadNotifications(currentUserId).catch(function(){})});});

  /* ============================ DOCUMENTS ============================ */
  function humanSize(bytes){
    if(bytes===0)return"0 o";if(!bytes)return"";
    var u=["o","Ko","Mo","Go"],i=0,n=bytes;
    while(n>=1024&&i<u.length-1){n/=1024;i++}
    return (n<10&&i? n.toFixed(1):Math.round(n))+" "+u[i];
  }
  function fileIcon(name){
    var ext=(name.split(".").pop()||"").toLowerCase();
    if(ext==="pdf")return"fa-file-pdf";
    if(["jpg","jpeg","png"].indexOf(ext)>-1)return"fa-file-image";
    return"fa-file";
  }
  function documentReviewStatusMeta(status){var s=String(status||"").toLowerCase();if(s==="validated")return {label:"Validé",className:"status-ok"};if(s==="needs_correction")return {label:"À corriger",className:"status-danger"};if(s==="in_review")return {label:"En vérification",className:"status-review"};if(s==="requested")return {label:"À fournir",className:"status-review"};return {label:"En attente",className:"status-neutral"}}
  function documentStatusMeta(file){var status=String(file&&file.metadata&&file.metadata.status||"").toLowerCase();if(status==="validated"||status==="approved")return {label:"Validé",className:"status-ok"};if(status==="rejected"||status==="needs_correction")return {label:"À corriger",className:"status-danger"};if(status==="in_review"||status==="pending_review")return {label:"En vérification",className:"status-review"};return {label:"Déposé",className:"status-neutral"}}
  function renderDocumentSkeleton(){return [1,2,3].map(function(){return'<div class="document-skeleton"><span></span><span></span><span></span></div>'}).join("")}
  function renderDocumentRequestSelect(rows){
    var select=qs("#documentRequestSelect");
    if(!select)return;
    pendingDocumentRequests=(rows||[]).filter(function(r){return r&&r.status==="pending"});
    var value=select.value||"";
    select.innerHTML='<option value="">Aucune demande sélectionnée</option>'+pendingDocumentRequests.map(function(r){
      var due=r.due_date?" · "+new Date(r.due_date+"T00:00:00").toLocaleDateString("fr-FR",{day:"2-digit",month:"short"}):"";
      return '<option value="'+escapeHtml(r.id)+'">'+escapeHtml(r.title||"Document demandé")+escapeHtml(due)+"</option>";
    }).join("");
    if(value && pendingDocumentRequests.some(function(r){return r.id===value}))select.value=value;
  }
  function loadDocumentRequests(userId){
    var list=qs("#documentRequestsList"),empty=qs("#documentRequestsEmpty"),errorBox=qs("#documentRequestsError");
    if(!list)return Promise.resolve([]);
    if(empty)empty.hidden=true;if(errorBox)errorBox.hidden=true;list.innerHTML='<div class="loading-inline"><i class="fa-solid fa-circle-notch fa-spin"></i> Chargement des demandes…</div>';
    return supabase.from("document_requests").select("*").eq("user_id",userId).order("created_at",{ascending:false}).then(function(r){
      if(r.error)throw r.error;
      var rows=r.data||[];
      lastDocumentRequestRows=rows;
      renderDashboardDeadlines();
      renderDocumentRequestSelect(rows);
      if(!rows.length){list.innerHTML="";if(empty)empty.hidden=false;return rows;}
      list.innerHTML=rows.map(function(row){
        var due="";try{due=row.due_date?" · pour le "+new Date(row.due_date+"T00:00:00").toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"}):""}catch(e){}
        var label=row.status==="fulfilled"?"Reçu":row.status==="cancelled"?"Annulée":"À fournir";
        var cls=row.status==="fulfilled"?"status-ok":row.status==="cancelled"?"status-neutral":"status-review";
        var note=row.status==="fulfilled"?' <small class="request-received-note"><i class="fa-solid fa-check"></i> Document reçu par HEVAE</small>':'';
        return '<div class="document-request-item"><span class="request-icon"><i class="fa-solid fa-file-circle-plus"></i></span><div><strong>'+escapeHtml(row.title||"Document demandé")+'</strong><small>'+escapeHtml((row.description||"Une pièce a été demandée par HEVAE.")+due)+'</small>'+note+'</div><span class="document-status '+cls+'">'+label+'</span></div>';
      }).join("");
      return rows;
    }).catch(function(){pendingDocumentRequests=[];lastDocumentRequestRows=[];renderDashboardDeadlines();renderDocumentRequestSelect([]);list.innerHTML="";if(empty)empty.hidden=true;if(errorBox)errorBox.hidden=false;return[];});
  }
  function loadDocuments(userId){
    var list=qs("#documentsList"),empty=qs("#documentsEmpty"),errorBox=qs("#documentsError");if(!list||!empty)return Promise.resolve([]);
    if(errorBox)errorBox.hidden=true;if(empty)empty.hidden=true;if(list)list.innerHTML=renderDocumentSkeleton();
    return Promise.all([
      supabase.storage.from(DOCS_BUCKET).list(userId,{sortBy:{column:"created_at",order:"desc"}}),
      supabase.from("document_reviews").select("*").eq("user_id",userId)
    ]).then(function(result){
      var sr=result[0];if(sr.error)throw sr.error;
      var rr=result[1],reviews=(rr&&rr.error)?[]:(rr.data||[]),reviewMap={};
      reviews.forEach(function(x){reviewMap[x.path]=x;});
      var files=(sr.data||[]).filter(function(f){return f&&f.name&&f.id});
      setMetricNumber("metricDocuments",files.length);
      if(!files.length){list.innerHTML="";empty.hidden=false;if(errorBox)errorBox.hidden=true;return files}
      empty.hidden=true;if(errorBox)errorBox.hidden=true;
      list.innerHTML=files.map(function(f){
        var date="";try{date=f.created_at?new Date(f.created_at).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"}):""}catch(e){}
        var size=f.metadata&&f.metadata.size?humanSize(f.metadata.size):"",path=userId+"/"+f.name,review=reviewMap[path]||null,status=review?documentReviewStatusMeta(review.status):documentStatusMeta(f);
        var note=review&&review.reviewer_note?' <small class="document-review-note">'+escapeHtml(review.reviewer_note)+'</small>':'';
        return '<div class="document-item" data-path="'+escapeHtml(path)+'"><span class="doc-icon"><i class="fa-solid '+fileIcon(f.name)+'"></i></span><button class="doc-info" type="button" data-open-doc><strong>'+escapeHtml(f.name)+'</strong><span>'+escapeHtml(date+(size?" · "+size:""))+'</span>'+note+'</button><span class="document-status '+status.className+'">'+status.label+'</span><button class="doc-action" type="button" data-open-doc aria-label="Ouvrir le document"><i class="fa-solid fa-arrow-up-right-from-square"></i></button><button class="doc-action danger" type="button" data-delete-doc aria-label="Supprimer le document"><i class="fa-regular fa-trash-can"></i></button></div>';
      }).join("");
      return files;
    }).catch(function(){setMetricNumber("metricDocuments",0);list.innerHTML="";empty.hidden=true;if(errorBox)errorBox.hidden=false;throw new Error("Documents unavailable")});
  }
  var docInput=qs("#documentInput"),uploadStatus=qs("#uploadStatus"),uploadDropzone=qs("#uploadDropzone");
  function handleDocument(file){
    if(!file||!currentUserId)return;
    var typeOk=["application/pdf","image/jpeg","image/png"].indexOf(file.type)>-1 || /\.(pdf|jpe?g|png)$/i.test(file.name);
    if(!typeOk){if(uploadStatus){uploadStatus.hidden=false;uploadStatus.textContent="Format non accepté. PDF, JPG ou PNG uniquement.";uploadStatus.style.color="#b23d43"}return}
    if(file.size>MAX_FILE_SIZE){if(uploadStatus){uploadStatus.hidden=false;uploadStatus.textContent="Ce fichier dépasse 10 Mo.";uploadStatus.style.color="#b23d43"}return}
    var requestSelect=qs("#documentRequestSelect"),requestId=requestSelect&&requestSelect.value||null;
    if(uploadStatus){uploadStatus.hidden=false;uploadStatus.style.color="#557089";uploadStatus.textContent='Envoi de "'+file.name+'"…'}
    var safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=currentUserId+"/"+Date.now()+"_"+safe;
    var uploadedPath=null;
    supabase.storage.from(DOCS_BUCKET).upload(path,file,{upsert:false,contentType:file.type||undefined,metadata:{status:"pending_review"}}).then(function(r){
      if(r.error)throw r.error;
      uploadedPath=path;
      return supabase.rpc("hevae_register_document_upload",{p_path:path,p_request_id:requestId});
    }).then(function(r){
      if(r.error)throw r.error;
      if(uploadStatus){uploadStatus.textContent=requestId?"Document envoyé et relié à la demande. Il est maintenant en vérification.":"Document ajouté et placé en vérification.";uploadStatus.style.color="#247449"}
      if(requestSelect)requestSelect.value="";
      return Promise.all([loadDocuments(currentUserId),loadDocumentRequests(currentUserId)]);
    }).catch(function(err){
      console.warn("Document upload workflow error",err);
      var cleanup=uploadedPath?supabase.storage.from(DOCS_BUCKET).remove([uploadedPath]).catch(function(){return null}):Promise.resolve();
      cleanup.finally(function(){
        if(uploadStatus){uploadStatus.hidden=false;uploadStatus.textContent="Le dépôt n’a pas pu être finalisé. Aucun fichier incomplet n’a été conservé.";uploadStatus.style.color="#b23d43"}
        loadDocuments(currentUserId).catch(function(){});loadDocumentRequests(currentUserId).catch(function(){});
      });
    });
  }
  if(docInput)docInput.addEventListener("change",function(){var file=docInput.files&&docInput.files[0];docInput.value="";handleDocument(file)});
  if(uploadDropzone){
    ["dragenter","dragover"].forEach(function(name){uploadDropzone.addEventListener(name,function(e){e.preventDefault();uploadDropzone.classList.add("is-dragover")})});
    ["dragleave","drop"].forEach(function(name){uploadDropzone.addEventListener(name,function(e){e.preventDefault();uploadDropzone.classList.remove("is-dragover")})});
    uploadDropzone.addEventListener("drop",function(e){var file=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];handleDocument(file)});
  }

  var docsList=qs("#documentsList");
  if(docsList)docsList.addEventListener("click",function(e){
    var item=e.target.closest(".document-item");if(!item)return;
    var path=item.getAttribute("data-path");if(!path)return;
    if(e.target.closest("[data-delete-doc]")){
      if(!window.confirm("Supprimer ce document ?"))return;
      supabase.storage.from(DOCS_BUCKET).remove([path]).then(function(r){if(!r.error)loadDocuments(currentUserId)});return;
    }
    if(e.target.closest("[data-open-doc]")){
      supabase.storage.from(DOCS_BUCKET).createSignedUrl(path,60).then(function(r){
        if(r.data&&r.data.signedUrl)window.open(r.data.signedUrl,"_blank","noopener");
      });
    }
  });

  /* ============================ SUPPORT TICKETS ============================ */
  var lastTicketsRows=[],activeTicketId=null;
  function ticketLabel(status){return ({open:"Ouvert",in_progress:"En cours",waiting_student:"En attente de vous",resolved:"Résolu",closed:"Fermé"})[status]||status||"Ouvert";}
  function ticketCategoryLabel(cat){return ({dossier:"Dossier",document:"Documents",visa:"Visa",travel:"Voyage",account:"Compte",other:"Autre"})[cat]||"Autre";}
  function loadTickets(userId){
    var list=qs("#ticketsList"),empty=qs("#ticketsEmpty"),errorBox=qs("#ticketsError");if(!list)return Promise.resolve([]);
    if(empty)empty.hidden=true;if(errorBox)errorBox.hidden=true;list.innerHTML='<div class="loading-inline"><i class="fa-solid fa-circle-notch fa-spin"></i> Chargement de vos demandes…</div>';
    return supabase.from("support_tickets").select("*").eq("user_id",userId).order("updated_at",{ascending:false}).then(function(r){
      if(r.error)throw r.error;lastTicketsRows=r.data||[];
      renderTicketList(lastTicketsRows);
      if(lastTicketsRows.length&&!activeTicketId)openTicket(lastTicketsRows[0].id);
      if(activeTicketId&&lastTicketsRows.find(function(t){return t.id===activeTicketId}))openTicket(activeTicketId);
      return lastTicketsRows;
    }).catch(function(){lastTicketsRows=[];list.innerHTML="";if(empty)empty.hidden=true;if(errorBox)errorBox.hidden=false;return[];});
  }
  function renderTicketList(rows){
    var list=qs("#ticketsList"),empty=qs("#ticketsEmpty");if(!list)return;if(!rows.length){list.innerHTML="";if(empty)empty.hidden=false;return;}if(empty)empty.hidden=true;
    list.innerHTML=rows.map(function(t){var active=t.id===activeTicketId;var urgent=t.priority==="urgent";var date="";try{date=t.updated_at?new Date(t.updated_at).toLocaleDateString("fr-FR",{day:"2-digit",month:"short"}):""}catch(e){}return '<button type="button" class="ticket-list-item '+(active?"is-active":"")+'" data-ticket-id="'+escapeHtml(t.id)+'"><span class="ticket-status-dot '+(urgent?"urgent":"")+'"></span><span class="ticket-list-copy"><strong>'+escapeHtml(t.subject)+'</strong><small>'+escapeHtml(ticketCategoryLabel(t.category))+" · "+escapeHtml(ticketLabel(t.status))+" · "+escapeHtml(date)+'</small></span><i class="fa-solid fa-chevron-right"></i></button>';}).join("");
    qsa("[data-ticket-id]",list).forEach(function(btn){btn.addEventListener("click",function(){openTicket(btn.getAttribute("data-ticket-id"));});});
  }
  function openTicket(id){
    if(!id)return;activeTicketId=id;renderTicketList(lastTicketsRows);
    var ticket=lastTicketsRows.find(function(t){return t.id===id});if(!ticket)return;
    setText("supportTicketSubject",ticket.subject);setText("supportTicketMeta",ticketCategoryLabel(ticket.category)+" · "+ticketLabel(ticket.status)+(ticket.priority==="urgent"?" · Urgent":""));
    var thread=qs("#ticketThread"),threadLoading=qs("#ticketThreadLoading"),threadEmpty=qs("#ticketThreadEmpty");if(threadLoading)threadLoading.hidden=false;if(threadEmpty)threadEmpty.hidden=true;if(thread)thread.innerHTML="";
    supabase.from("support_ticket_messages").select("*").eq("ticket_id",id).order("created_at",{ascending:true}).then(function(r){if(r.error)throw r.error;var rows=r.data||[];if(threadLoading)threadLoading.hidden=true;if(!rows.length){if(threadEmpty)threadEmpty.hidden=false;return;}if(thread)thread.innerHTML=rows.map(function(m){var mine=m.sender_id===currentUserId;var d="";try{d=new Date(m.created_at).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});}catch(e){}return '<div class="ticket-message '+(mine?"mine":"theirs")+'"><div>'+escapeHtml(m.body)+'</div><small>'+(mine?"Vous":"HEVAE")+' · '+escapeHtml(d)+'</small></div>';}).join("");if(thread)thread.scrollTop=thread.scrollHeight;}).catch(function(){if(threadLoading)threadLoading.hidden=true;if(threadEmpty){threadEmpty.hidden=false;threadEmpty.textContent="Impossible de charger cet échange.";}});
  }
  var supportCreateForm=qs("#supportCreateForm"),ticketReplyForm=qs("#ticketReplyForm");
  if(supportCreateForm)supportCreateForm.addEventListener("submit",function(e){
    e.preventDefault();if(!currentUserId)return;var subject=qs("#ticketSubject").value.trim(),category=qs("#ticketCategory").value,priority=qs("#ticketPriority").value,message=qs("#ticketMessage").value.trim(),status=qs("#supportCreateStatus");
    if(!subject||!message){if(status){status.hidden=false;status.className="profile-edit-status error";status.textContent="Décrivez votre demande et le problème rencontré.";}return;}
    var btn=supportCreateForm.querySelector("button[type=submit]");if(btn)btn.disabled=true;if(status){status.hidden=false;status.className="profile-edit-status loading";status.textContent="Création de votre demande…";}
    supabase.rpc("create_support_ticket",{p_subject:subject,p_category:category,p_message:message,p_priority:priority}).then(function(r){if(r.error)throw r.error;qs("#ticketSubject").value="";qs("#ticketMessage").value="";if(status){status.className="profile-edit-status success";status.textContent="Demande créée. HEVAE pourra vous répondre depuis cet espace.";}return loadTickets(currentUserId);}).catch(function(){if(status){status.className="profile-edit-status error";status.textContent="Impossible de créer la demande pour le moment. Utilisez WhatsApp si le problème est urgent.";}}).finally(function(){if(btn)btn.disabled=false;});
  });
  if(ticketReplyForm)ticketReplyForm.addEventListener("submit",function(e){
    e.preventDefault();if(!activeTicketId||!currentUserId)return;var input=qs("#ticketReply");var body=input&&input.value.trim();if(!body)return;var btn=ticketReplyForm.querySelector("button[type=submit]");if(btn)btn.disabled=true;
    supabase.from("support_ticket_messages").insert({ticket_id:activeTicketId,sender_id:currentUserId,sender_role:"student",body:body}).then(function(r){if(r.error)throw r.error;if(input)input.value="";return loadTickets(currentUserId);}).catch(function(){setText("ticketReplyStatus","Impossible d'envoyer votre message.");setTimeout(function(){setText("ticketReplyStatus","");},2800);}).finally(function(){if(btn)btn.disabled=false;});
  });

  /* ============================ NAVIGATION ============================ */
  var appContent=qs(".app-content"),navButtons=qsa(".nav-btn"),views=qsa(".app-view");
  var viewOrder=["dashboard","dossier","documents","notifications","opportunities","guide","support","profile"],lastView="dashboard",firstView=true;
  function setView(view){
    if(!VIEWS[view])view="dashboard";
    var fromIndex=viewOrder.indexOf(lastView),toIndex=viewOrder.indexOf(view);
    if(appShell&&!firstView){
      appShell.classList.remove("view-forward","view-back");
      appShell.classList.add(toIndex>=fromIndex?"view-forward":"view-back");
      setTimeout(function(){if(appShell)appShell.classList.remove("view-forward","view-back")},560);
    }
    navButtons.forEach(function(btn){
      var active=btn.getAttribute("data-view")===view;
      btn.classList.toggle("is-active",active);
      if(active)btn.setAttribute("aria-current","page");else btn.removeAttribute("aria-current");
    });
    views.forEach(function(v){v.classList.toggle("is-active",v.id==="view-"+view)});
    var meta=VIEWS[view];
    setText("currentViewEyebrow",meta[0]);
    setText("currentViewTitle",meta[1]);
    if(appContent)appContent.scrollTop=0;
    if(appShell)appShell.classList.remove("mobile-nav-open");
    if(mobileMenu){
      mobileMenu.setAttribute("aria-expanded","false");
      mobileMenu.innerHTML='<i class="fa-solid fa-bars"></i>';
      mobileMenu.setAttribute("aria-label","Ouvrir le menu");
    }
    lastView=view;firstView=false;
    if(view==="dashboard")setTimeout(prepDashboardMotion,30);
    try{localStorage.setItem("hevae_active_view",view)}catch(e){}
  }
  navButtons.forEach(function(btn){btn.addEventListener("click",function(){setView(btn.getAttribute("data-view"))})});
  qsa("[data-view]").forEach(function(btn){
    if(btn.classList.contains("nav-btn"))return;
    btn.addEventListener("click",function(){
      var targetView=btn.getAttribute("data-view");
      setView(targetView);
      var key=btn.getAttribute("data-guide-focus");
      if(targetView==="guide"&&key){
        setTimeout(function(){
          var item=qs('.guide-item[data-guide-key="'+key+'"]');
          if(item){
            qsa(".guide-item.open").forEach(function(other){other.classList.remove("open");var t=qs(".guide-trigger",other);if(t)t.setAttribute("aria-expanded","false")});
            item.classList.add("open");var trig=qs(".guide-trigger",item);if(trig)trig.setAttribute("aria-expanded","true");
            try{item.scrollIntoView({behavior:"smooth",block:"center"})}catch(e){}
          }
        },120);
      }
    });
  });
  var mobileMenu=qs("#mobileAppMenu");
  function setMobileMenu(open){
    if(!appShell)return;
    appShell.classList.toggle("mobile-nav-open",!!open);
    if(mobileMenu){
      mobileMenu.setAttribute("aria-expanded",String(!!open));
      mobileMenu.innerHTML=!!open?'<i class="fa-solid fa-xmark"></i>':'<i class="fa-solid fa-bars"></i>';
      mobileMenu.setAttribute("aria-label",!!open?"Fermer le menu":"Ouvrir le menu");
    }
  }
  if(mobileMenu)mobileMenu.addEventListener("click",function(){setMobileMenu(!appShell.classList.contains("mobile-nav-open"))});
  window.addEventListener("keydown",function(e){if(e.key==="Escape")setMobileMenu(false)});
  window.addEventListener("resize",function(){if(window.innerWidth>1020)setMobileMenu(false)});
  var initialView="dashboard";try{initialView=localStorage.getItem("hevae_active_view")||"dashboard"}catch(e){}
  setView(initialView);
  qsa("[data-retry-dossier]").forEach(function(btn){btn.addEventListener("click",function(){if(currentUser)loadDossier(currentUser).catch(function(){})});});
  qsa("[data-retry-documents]").forEach(function(btn){btn.addEventListener("click",function(){if(currentUserId)loadDocuments(currentUserId).catch(function(){})});});
  qsa("[data-retry-document-requests]").forEach(function(btn){btn.addEventListener("click",function(){if(currentUserId)loadDocumentRequests(currentUserId).catch(function(){})});});
  qsa("[data-retry-deadlines]").forEach(function(btn){btn.addEventListener("click",function(){Promise.all([currentUser?loadDossier(currentUser).catch(function(){}):Promise.resolve(),currentUserId?loadDocumentRequests(currentUserId).catch(function(){}):Promise.resolve()]).then(function(){renderDashboardDeadlines()})})});
  window.addEventListener("storage",function(e){if(e.key===NOTIFICATION_READ_PREFIX+currentUserId)renderNotifications(lastNotificationsRows)});

  /* Guide accordions */
  qsa(".guide-item").forEach(function(item){
    var trigger=qs(".guide-trigger",item);
    if(!trigger)return;
    trigger.addEventListener("click",function(){
      var open=item.classList.contains("open");
      qsa(".guide-item.open").forEach(function(other){
        if(other!==item){other.classList.remove("open");var t=qs(".guide-trigger",other);if(t)t.setAttribute("aria-expanded","false")}
      });
      item.classList.toggle("open",!open);
      trigger.setAttribute("aria-expanded",String(!open));
    });
  });

  /* Guide search */
  var guideSearch=qs("#guideSearch"),clearGuideSearch=qs("#clearGuideSearch"),guideEmpty=qs("#guideEmpty");
  function filterGuide(){
    if(!guideSearch)return;
    var q=(guideSearch.value||"").toLowerCase().trim(),visible=0;
    qsa(".guide-item").forEach(function(item){
      var hit=!q||item.textContent.toLowerCase().indexOf(q)>-1;
      item.hidden=!hit;if(hit)visible++;
    });
    if(guideEmpty)guideEmpty.hidden=visible>0;
  }
  if(guideSearch){guideSearch.addEventListener("input",filterGuide);guideSearch.addEventListener("search",filterGuide)}
  if(clearGuideSearch)clearGuideSearch.addEventListener("click",function(){if(guideSearch){guideSearch.value="";guideSearch.focus();filterGuide()}});

  function loadStudentData(user){
    currentUserId=user.id;
    if(appContent)appContent.setAttribute("aria-busy","true");
    markSynced();
    var dossierPromise=loadDossier(user).then(function(result){syncStudentProfile(user,result&&result.dossier);}).catch(function(){return syncStudentProfile(user,window.__hevaeLastDossier);});
    var tasks=[dossierPromise,loadNotifications(user.id).catch(function(){}),loadDocuments(user.id).catch(function(){}),loadDocumentRequests(user.id).catch(function(){}),loadTickets(user.id).catch(function(){}),loadAvatar(user).catch(function(){})];
    Promise.all(tasks).finally(function(){if(appContent)appContent.setAttribute("aria-busy","false");markSynced();});
  }

  function refreshAfterReconnect(){
    if(!currentUser||document.hidden)return;
    markSynced();
    loadDossier(currentUser).catch(function(){});
    loadNotifications(currentUser.id).catch(function(){});
    loadDocumentRequests(currentUser.id).catch(function(){});
    loadTickets(currentUser.id).catch(function(){});
  }
  window.addEventListener("online",function(){setTimeout(refreshAfterReconnect,500)});

  var notificationRefreshTimer=setInterval(function(){
    if(document.hidden||!currentUserId)return;
    loadNotifications(currentUserId).catch(function(){});
  },60000);

  /* Keep the app fresh while the tab is open. */
  supabase.auth.onAuthStateChange(function(event,session){
    if(event==="SIGNED_OUT"){showLoginScreen();return}
    if(session&&session.user){
      currentUser=session.user;
      if(!appShell.hidden)loadStudentData(session.user);
    }
  });


  window.addEventListener("keydown",function(e){
    if(e.key==="/"&&!/input|textarea|select/i.test(document.activeElement&&document.activeElement.tagName||"")){
      var active=qs(".app-view.is-active"),guide=active&&active.id==="view-guide"?qs("#guideSearch"):null;
      if(guide){e.preventDefault();guide.focus();}
    }
    if(e.key==="Escape"&&document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){document.activeElement.blur();}
  });

  /* ============================ NETWORK STATE ============================ */
  function updateNetworkStatus(){
    var banner=document.getElementById("networkStatus");
    if(!banner)return;
    var online=window.navigator.onLine!==false;
    banner.hidden=online;
  }
  window.addEventListener("online",updateNetworkStatus);
  window.addEventListener("offline",updateNetworkStatus);
  updateNetworkStatus();
})();
