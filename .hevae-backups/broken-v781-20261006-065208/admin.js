(function(){
  "use strict";
  var SUPABASE_CONFIG = window.HEVAE_SUPABASE || {};
  var SUPABASE_URL = SUPABASE_CONFIG.url || "";
  var SUPABASE_PUBLISHABLE_KEY = SUPABASE_CONFIG.publishableKey || "";
  if(!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.indexOf("COLLER_ICI") === 0){
    throw new Error("Configuration Supabase manquante : renseignez supabase-config.js avec la clé Publishable.");
  }
  var supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  var DOCS_BUCKET="documents",AVATAR_BUCKET="profile-avatars";
  var STEPS=["Orientation","Choix de filière","Préparation du dossier","Admission","Visa & formalités","Préparation du voyage","Départ","Arrivée en Russie","Installation"];
  var STEP_KEYS=["orientation","filiere","dossier","admission","visa","pre_depart","depart","arrivee","installation"];
  var currentStaff=null,currentStudentId=null,currentTicketId=null,students=[],tickets=[],staffList=[],overviewReviews=[],overviewSteps=[],overviewRequests=[],documentInventory=[],studentsDossierSourceOk=true,studentsStepSourceOk=true,overviewReviewsSourceOk=true,studentListMode="all",deadlineFilter="all",documentStatusFilter="all";
  var qs=function(s,r){return(r||document).querySelector(s)},qsa=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
  function esc(v){var d=document.createElement("div");d.textContent=v==null?"":String(v);return d.innerHTML}
  function text(id,v){var e=document.getElementById(id);if(e)e.textContent=v==null?"":String(v)}
  function setStatus(id,kind,msg){var e=document.getElementById(id);if(!e)return;e.hidden=false;e.className="admin-status "+(kind||"");e.textContent=msg||""}
  function hideStatus(id){var e=document.getElementById(id);if(e)e.hidden=true}
  function fmtDate(v){try{return v?new Date(v).toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"}):"—"}catch(e){return"—"}}
  function fmtDateTime(v){try{return v?new Date(v).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"—"}catch(e){return"—"}}
  function initials(name){var p=String(name||"Étudiant").trim().split(/\s+/).filter(Boolean);return (p[0]||"É").charAt(0).toUpperCase()+(p.length>1?p[p.length-1].charAt(0).toUpperCase():"")}
  function ticketLabel(s){return({open:"Ouvert",in_progress:"En cours",waiting_student:"En attente étudiant",resolved:"Résolu",closed:"Fermé"})[s]||s||"Ouvert"}
  function statusMeta(s){return s==="validated"?{label:"Validé",cls:"ok"}:s==="needs_correction"?{label:"À corriger",cls:"danger"}:s==="in_review"?{label:"En vérification",cls:"review"}:s==="requested"?{label:"À fournir",cls:"review"}:{label:"En attente",cls:"neutral"}}
  function documentIcon(name){var e=(String(name||"").split(".").pop()||"").toLowerCase();return e==="pdf"?"fa-file-pdf":(["jpg","jpeg","png","webp"].indexOf(e)>-1?"fa-file-image":"fa-file")}
  function humanSize(bytes){var n=Number(bytes||0),u=["o","Ko","Mo","Go"],i=0;while(n>=1024&&i<3){n/=1024;i++}return n?(n<10&&i?n.toFixed(1):Math.round(n))+" "+u[i]:""}
  function getStudent(id){return students.find(function(s){return s.user_id===id})||null}
  function logActivity(userId,entityType,entityId,action,summary,metadata){
    if(!userId)return Promise.resolve();
    return supabase.rpc("log_hevae_activity",{p_user_id:userId,p_entity_type:entityType,p_entity_id:entityId||null,p_action:action,p_summary:summary||null,p_metadata:metadata||{}}).catch(function(err){console.warn("HEVAE activity log unavailable",err);return null;});
  }
  function stepOf(d,rows){var row=(rows||[]).find(function(r){return r.status==="current"});return Math.max(1,Math.min(9,Number((row&&row.step_no)||(d&&d.current_step)||1)))}
  function showShell(){qs("#adminAuth").hidden=true;qs("#adminShell").hidden=false}
  function showAuth(){qs("#adminShell").hidden=true;qs("#adminAuth").hidden=false}

  function checkStaff(){
    if(!currentStaff||!currentStaff.user||!currentStaff.user.id){
      var noSession=new Error("no_session");
      noSession.code="no_session";
      throw noSession;
    }
    var uid=currentStaff.user.id;
    return supabase.from("hevae_staff")
      .select("user_id,role,display_name,active")
      .eq("user_id",uid)
      .eq("active",true)
      .maybeSingle()
      .then(function(r){
        if(r.error){
          var e=new Error(r.error.message||"staff_query_failed");
          e.code=r.error.code||"staff_query_failed";
          e.details=r.error.details||"";
          e.hint=r.error.hint||"";
          throw e;
        }
        if(!r.data){
          var e2=new Error("not_authorized");
          e2.code="not_authorized";
          throw e2;
        }
        if(r.data.role!=="admin"&&r.data.role!=="advisor"){
          var e3=new Error("not_authorized");
          e3.code="not_authorized";
          throw e3;
        }
        currentStaff.profile=r.data;
        text("adminUserName",r.data.display_name||currentStaff.user.email||"Conseiller");
        text("adminUserRole",r.data.role==="admin"?"Administrateur":"Conseiller");
        text("adminUserAvatar",initials(r.data.display_name||currentStaff.user.email));
        return r.data;
      });
  }

  function loadStaffList(){return supabase.from("hevae_staff").select("user_id,role,display_name,active").eq("active",true).order("display_name",{ascending:true}).then(function(r){if(r.error)throw r.error;staffList=r.data||[];return staffList}).catch(function(){staffList=[];return[]})}

  function loadStudents(){
    var list=qs("#studentsList"),empty=qs("#studentsEmpty"),err=qs("#studentsError");
    if(!list)return Promise.resolve([]);
    if(empty)empty.hidden=true;if(err)err.hidden=true;
    list.innerHTML='<div class="admin-empty"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement des dossiers…</p></div>';
    var profileQ=supabase.from("student_profiles").select("user_id,email,full_name,phone,field,level,country,university_city,avatar_path,created_at,updated_at").order("updated_at",{ascending:false});
    var dossierQ=supabase.from("dossiers").select("user_id,full_name,filiere,destination,conseiller,current_step,next_action,updated_at");
    var stepQ=supabase.from("dossier_steps").select("user_id,step_no,status,next_action,due_date,updated_at").order("step_no",{ascending:true});
    return Promise.all([profileQ,dossierQ,stepQ]).then(function(rs){
      var p=rs[0],d=rs[1],st=rs[2],map={};
      studentsDossierSourceOk=!d.error;
      studentsStepSourceOk=!st.error;
      if(p.error)console.warn("HEVAE student_profiles unavailable",p.error);
      if(d.error)console.warn("HEVAE dossiers unavailable",d.error);
      if(st.error)console.warn("HEVAE dossier_steps unavailable",st.error);
      (p.data||[]).forEach(function(row){map[row.user_id]=Object.assign({},row,{user_id:row.user_id,sourceProfile:true})});
      (d.data||[]).forEach(function(row){map[row.user_id]=Object.assign({},map[row.user_id]||{},row,{user_id:row.user_id,dossier:row})});
      overviewSteps=st.error?[]:(st.data||[]);
      students=Object.keys(map).map(function(k){return map[k]});
      var usable=!p.error||!d.error||students.length>0;
      if(p.error&&d.error){students=[];list.innerHTML="";if(empty)empty.hidden=true;if(err){err.hidden=false;var msg=err.querySelector("p");if(msg)msg.textContent="Supabase ne renvoie ni profils ni dossiers. Ouvrez la console pour voir l'erreur exacte.";}throw new Error("students_unavailable");}
      renderStudents();
      renderOverview();
      return students;
    }).catch(function(e){if(e&&e.message==="students_unavailable")throw e;students=[];if(list)list.innerHTML="";if(empty)empty.hidden=true;if(err)err.hidden=false;throw e});
  }

  function studentCurrentStep(student){
    var rows=overviewSteps.filter(function(r){return r.user_id===student.user_id});
    var current=rows.find(function(r){return r.status==="current"});
    return Math.max(1,Math.min(9,Number((current&&current.step_no)||(student&&student.current_step)||1)));
  }

  function studentDueSummary(student){
    var now=new Date();now.setHours(0,0,0,0);
    var rows=overviewSteps.filter(function(r){return r.user_id===student.user_id&&r.due_date&&r.status!=="completed"&&r.status!=="blocked"});
    var overdue=rows.filter(function(r){var d=new Date(r.due_date+"T00:00:00");return d<now}).length;
    var today=rows.filter(function(r){var d=new Date(r.due_date+"T00:00:00");return d.getTime()===now.getTime()}).length;
    return {overdue:overdue,today:today};
  }

  function renderStudents(){
    var list=qs("#studentsList"),empty=qs("#studentsEmpty"),q=(qs("#studentSearch")&&qs("#studentSearch").value||"").toLowerCase().trim(),filter=qs("#studentStepFilter")&&qs("#studentStepFilter").value||"all";
    if(!list)return;
    var rows=students.filter(function(s){
      var hay=[s.full_name,s.email,s.field,s.filiere,s.destination,s.conseiller,s.university_city].join(" ").toLowerCase();
      var step=studentCurrentStep(s),due=studentDueSummary(s);
      var modeOk=studentListMode==="all" || (studentListMode==="dossiers" && !!s.dossier) || (studentListMode==="deadlines" && (due.overdue>0||due.today>0));
      return modeOk&&(!q||hay.indexOf(q)>-1)&&(filter==="all"||String(step)===filter);
    });
    text("studentCountBadge",rows.length);text("studentListMeta",rows.length+" résultat"+(rows.length>1?"s":""));
    if(!rows.length){list.innerHTML="";if(empty)empty.hidden=false;return}if(empty)empty.hidden=true;
    list.innerHTML=rows.sort(function(a,b){return new Date(b.updated_at||b.created_at||0)-new Date(a.updated_at||a.created_at||0)}).map(function(s){
      var name=s.full_name||s.email||"Étudiant",step=studentCurrentStep(s),pct=Math.round(step/9*100),due=studentDueSummary(s),next=s.next_action||((overviewSteps.find(function(r){return r.user_id===s.user_id&&r.status==="current"})||{}).next_action)||"Aucune prochaine action renseignée";
      var destination=s.destination||s.university_city||"Destination à préciser";
      var priority=due.overdue>0?'<span class="student-chip danger"><i class="fa-solid fa-triangle-exclamation"></i> '+due.overdue+' en retard</span>':due.today>0?'<span class="student-chip warning"><i class="fa-solid fa-calendar-day"></i> '+due.today+' aujourd’hui</span>':s.dossier?'<span class="student-chip success"><i class="fa-solid fa-circle-check"></i> Dossier actif</span>':'<span class="student-chip neutral"><i class="fa-regular fa-folder"></i> Profil</span>';
      return '<button type="button" class="student-row '+(s.user_id===currentStudentId?"is-active":"")+'" data-student-id="'+esc(s.user_id)+'">'+
        '<span class="student-row-avatar" data-avatar-student="'+esc(s.user_id)+'">'+esc(initials(name))+'</span>'+
        '<span class="student-row-main"><span class="student-row-top"><strong>'+esc(name)+'</strong><span class="student-row-stage">Étape '+step+'/9</span></span>'+
        '<span class="student-row-sub">'+esc(s.field||s.filiere||"Filière non renseignée")+' · '+esc(destination)+'</span>'+
        '<span class="student-progress"><span style="width:'+pct+'%"></span></span>'+
        '<span class="student-row-bottom"><small>'+esc(next)+'</small>'+priority+'</span></span>'+
        '<span class="student-row-arrow"><i class="fa-solid fa-chevron-right"></i></span>'+
      '</button>';
    }).join("");
    qsa("[data-student-id]",list).forEach(function(b){b.addEventListener("click",function(){openStudent(b.getAttribute("data-student-id"))})});
    rows.forEach(function(s){if(s.avatar_path)hydrateAvatar("[data-avatar-student=\""+CSS.escape(s.user_id)+"\"]",s.avatar_path)})
  }

  function hydrateAvatar(selector,path){var el=qs(selector);if(!el||!path)return;supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path,900).then(function(r){if(r.data&&r.data.signedUrl){var img=document.createElement("img");img.alt="Photo de profil";img.loading="lazy";img.src=r.data.signedUrl;el.replaceChildren(img)}}).catch(function(){})}

  function renderStudentDetailShell(s){
    var detail=qs("#studentDetail"),empty=qs("#studentDetailEmpty");if(empty)empty.hidden=true;if(detail)detail.hidden=false;
    var name=s.full_name||s.email||"Étudiant",step=Math.max(1,Math.min(9,Number(s.current_step||1)));
    text("detailName",name);text("detailEmail",s.email||"—");text("detailStageBadge","Étape "+step+" / 9");text("detailProgressText",Math.round(step/9*100)+" %");
    var avatar=qs("#detailAvatar");if(avatar){avatar.textContent=initials(name);if(s.avatar_path)hydrateSingleAvatar(avatar,s.avatar_path,name)}
    var hm=qs("#detailHeroMeta");if(hm){hm.innerHTML='<span><i class="fa-solid fa-graduation-cap"></i> '+esc(s.field||s.filiere||"Filière non renseignée")+'</span><span><i class="fa-solid fa-location-dot"></i> '+esc(s.destination||s.university_city||"Destination non renseignée")+'</span>'}
    if(qs("#detailCurrentStep"))qs("#detailCurrentStep").value=String(step);
    if(qs("#detailNextAction"))qs("#detailNextAction").value=s.next_action||"";
    if(qs("#detailDueDate"))qs("#detailDueDate").value="";
    var profile=[['Email',s.email||'—'],['Filière',s.field||s.filiere||'—'],['Niveau',s.level||'—'],['Téléphone',s.phone||'—'],['Pays',s.country||'—'],['Ville universitaire',s.university_city||'—'],['Conseiller',s.conseiller||'—']];
    qs("#detailProfileGrid").innerHTML=profile.map(function(x){return '<div class="detail-info"><span>'+esc(x[0])+'</span><strong>'+esc(x[1])+'</strong></div>'}).join("");
    var f=qs("#studentProfileForm");if(f){f.hidden=true;qs("#profileFullName").value=s.full_name||"";qs("#profilePhone").value=s.phone||"";qs("#profileField").value=s.field||s.filiere||"";qs("#profileLevel").value=s.level||"";qs("#profileCountry").value=s.country||"";qs("#profileUniversityCity").value=s.university_city||"";}
    var convo=qs("#detailTicketConversation");if(convo)convo.hidden=true;
  }
  function hydrateSingleAvatar(el,path,name){supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path,900).then(function(r){if(r.data&&r.data.signedUrl){var img=document.createElement("img");img.src=r.data.signedUrl;img.alt="Photo de profil de "+name;el.replaceChildren(img)}}).catch(function(){})}

function openStudent(id){
    var s=getStudent(id);if(!s)return;currentStudentId=id;renderStudents();renderStudentDetailShell(s);
    hevaeV773RenderAssignment(s);loadStudentDetail(id);
  }
  function loadStudentDetail(id){
    var docs=qs("#detailDocuments"),req=qs("#detailRequests"),notes=qs("#detailNotes"),ticketsHost=qs("#detailTickets"),activityHost=qs("#detailActivity");if(docs)docs.innerHTML='<div class="admin-empty small"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement…</p></div>';if(ticketsHost)ticketsHost.innerHTML='<div class="admin-empty small"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement…</p></div>';if(activityHost)activityHost.innerHTML='<div class="admin-empty small"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement…</p></div>';
    return Promise.all([
      supabase.from("dossier_steps").select("*").eq("user_id",id).order("step_no",{ascending:true}),
      supabase.storage.from(DOCS_BUCKET).list(id,{sortBy:{column:"created_at",order:"desc"}}),
      supabase.from("document_reviews").select("*").eq("user_id",id),
      supabase.from("document_requests").select("*").eq("user_id",id).order("created_at",{ascending:false}),
      supabase.from("advisor_notes").select("*").eq("user_id",id).order("created_at",{ascending:false}).limit(30),
      supabase.from("support_tickets").select("id,subject,status,priority,assigned_to,created_at,updated_at").eq("user_id",id).order("updated_at",{ascending:false}).limit(20),
      supabase.from("hevae_activity_log").select("id,user_id,actor_id,entity_type,entity_id,action,summary,metadata,created_at").eq("user_id",id).order("created_at",{ascending:false}).limit(100)
    ]).then(function(rs){
      var stepRows=rs[0].error?[]:(rs[0].data||[]),files=rs[1].error?[]:(rs[1].data||[]),reviews=rs[2].error?[]:(rs[2].data||[]),requests=rs[3].error?[]:(rs[3].data||[]),notesRows=rs[4].error?[]:(rs[4].data||[]),studentTickets=rs[5].error?[]:(rs[5].data||[]),activityRows=rs[6].error?[]:(rs[6].data||[]),reviewMap={};reviews.forEach(function(r){reviewMap[r.path]=r});
      var canonicalStep=stepOf(getStudent(id),stepRows);
      renderSteps(stepRows,canonicalStep);
      text("detailStageBadge","Étape "+canonicalStep+" / 9");
      text("detailProgressText",Math.round(canonicalStep/9*100)+" %");
      if(qs("#detailCurrentStep"))qs("#detailCurrentStep").value=String(canonicalStep);
      var currentRow=stepRows.find(function(r){return Number(r.step_no)===Number(canonicalStep)});if(qs("#detailDueDate"))qs("#detailDueDate").value=currentRow&&currentRow.due_date?currentRow.due_date:"";
      renderDocuments(files,reviewMap,id);renderRequests(requests);renderNotes(notesRows);renderStudentTickets(studentTickets);renderStudent360Kpis(files,requests,studentTickets,notesRows,stepRows);renderStudentActivity({steps:stepRows,files:files,requests:requests,notes:notesRows,tickets:studentTickets,reviews:reviews,activity:activityRows});return{stepRows:stepRows,files:files,requests:requests,notes:notesRows,tickets:studentTickets,activity:activityRows};
    }).catch(function(){renderSteps([],stepOf(getStudent(id),[]));renderDocuments([],{},id);renderRequests([]);renderNotes([]);renderStudentTickets([]);renderStudent360Kpis([],[],[],[],[]);renderStudentActivity({steps:[],files:[],requests:[],notes:[],tickets:[],reviews:[],activity:[]})})
  }
  function renderSteps(rows,current){
    var map={};(rows||[]).forEach(function(r){map[r.step_no]=r});var host=qs("#detailSteps");if(!host)return;host.innerHTML=STEPS.map(function(title,i){var n=i+1,row=map[n]||{status:n<current?"completed":n===current?"current":"pending",title:title},status=row.status||"pending";return '<article class="admin-step-card '+esc(status)+'"><span class="step-no">ÉTAPE '+n+'</span><strong>'+esc(row.title||title)+'</strong><small>'+esc(status==="completed"?"Terminée":status==="current"?"En cours":status==="blocked"?"Bloquée":"À venir")+(row.next_action&&status==="current"?' · '+esc(row.next_action):"")+'</small></article>'}).join("")
  }
  function renderDocuments(files,reviewMap,id){
    var host=qs("#detailDocuments"),empty=qs("#detailDocumentsEmpty");if(!host)return;if(!files.length){host.innerHTML="";if(empty)empty.hidden=false;return}if(empty)empty.hidden=true;
    host.innerHTML=files.filter(function(f){return f&&f.name}).map(function(f){var path=id+"/"+f.name,review=reviewMap[path]||{},meta=statusMeta(review.status||(f.metadata&&f.metadata.status));return '<article class="admin-doc-row"><span class="admin-doc-icon"><i class="fa-solid '+documentIcon(f.name)+'"></i></span><div class="admin-doc-copy"><strong>'+esc(f.name)+'</strong><small>'+esc(fmtDate(f.created_at)+(f.metadata&&f.metadata.size?' · '+humanSize(f.metadata.size):''))+'</small><div class="admin-doc-actions"><button type="button" data-open-file="'+esc(path)+'"><i class="fa-solid fa-arrow-up-right-from-square"></i> Ouvrir</button><select data-review-path="'+esc(path)+'"><option value="pending_review"'+((review.status||"pending_review")==="pending_review"?" selected":"")+'>En attente</option><option value="in_review"'+(review.status==="in_review"?" selected":"")+'>En vérification</option><option value="validated"'+(review.status==="validated"?" selected":"")+'>Validé</option><option value="needs_correction"'+(review.status==="needs_correction"?" selected":"")+'>À corriger</option></select><button type="button" data-save-review="'+esc(path)+'"><i class="fa-solid fa-floppy-disk"></i> Enregistrer</button></div><small class="review-note-preview">'+esc(review.reviewer_note||"")+'</small></div></article>'}).join("");
    qsa("[data-open-file]",host).forEach(function(b){b.addEventListener("click",function(){var path=b.getAttribute("data-open-file");supabase.storage.from(DOCS_BUCKET).createSignedUrl(path,120).then(function(r){if(r.data&&r.data.signedUrl)window.open(r.data.signedUrl,"_blank","noopener")})})});
    qsa("[data-save-review]",host).forEach(function(b){b.addEventListener("click",function(){saveDocumentReview(b.getAttribute("data-save-review"),qs('[data-review-path="'+CSS.escape(b.getAttribute("data-save-review"))+'"]',host).value,b)})})
  }
  function saveDocumentReview(path,status,button){if(!currentStaff||!currentStudentId)return;var note=window.prompt("Note interne pour ce document (facultatif) :","");if(note===null)return;if(button)button.disabled=true;supabase.from("document_reviews").upsert({user_id:currentStudentId,path:path,status:status,reviewer_note:note.trim()||null,reviewer_id:currentStaff.user.id,reviewed_at:new Date().toISOString()},{onConflict:"user_id,path"}).then(function(r){if(r.error)throw r.error;return loadStudentDetail(currentStudentId)}).catch(function(){window.alert("Impossible d’enregistrer le statut du document.")}).finally(function(){if(button)button.disabled=false})}
  function renderRequests(rows){
    var host=qs("#detailRequests"),empty=qs("#detailRequestsEmpty");if(!host)return;
    if(!rows.length){host.innerHTML="";if(empty)empty.hidden=false;return}
    if(empty)empty.hidden=true;
    host.innerHTML=rows.map(function(r){
      var st=r.status==="fulfilled"?"Reçu":r.status==="cancelled"?"Annulée":"En attente";
      var path=r.fulfilled_path?' <button type="button" class="admin-link-btn" data-open-request-file="'+esc(r.fulfilled_path)+'">Ouvrir la pièce</button>':'';
      return '<article class="admin-request-row"><strong>'+esc(r.title)+'</strong><small>'+esc(r.description||"—")+(r.due_date?' · limite '+esc(fmtDate(r.due_date)):"")+'</small><div class="request-actions"><select data-request-id="'+esc(r.id)+'"><option value="pending"'+(r.status==="pending"?" selected":"")+'>En attente</option><option value="fulfilled"'+(r.status==="fulfilled"?" selected":"")+'>Reçu</option><option value="cancelled"'+(r.status==="cancelled"?" selected":"")+'>Annulée</option></select><span class="stage-badge">'+esc(st)+'</span>'+path+'<button type="button" class="admin-secondary" data-save-request="'+esc(r.id)+'">Enregistrer</button></div></article>';
    }).join("");
    qsa("[data-open-request-file]",host).forEach(function(b){b.addEventListener("click",function(){supabase.storage.from(DOCS_BUCKET).createSignedUrl(b.getAttribute("data-open-request-file"),120).then(function(r){if(r.data&&r.data.signedUrl)window.open(r.data.signedUrl,"_blank","noopener")})})});
    qsa("[data-save-request]",host).forEach(function(b){b.addEventListener("click",function(){var id=b.getAttribute("data-save-request"),sel=qs('[data-request-id="'+CSS.escape(id)+'"]',host);if(!sel)return;b.disabled=true;supabase.from("document_requests").update({status:sel.value,fulfilled_at:sel.value==="fulfilled"?new Date().toISOString():null}).eq("id",id).then(function(r){if(r.error)throw r.error;return loadStudentDetail(currentStudentId)}).catch(function(){window.alert("Impossible de mettre à jour la demande.")}).finally(function(){b.disabled=false})})});
  }
  function renderNotes(rows){var host=qs("#detailNotes");if(!host)return;if(!rows.length){host.innerHTML='<div class="admin-empty small"><i class="fa-regular fa-note-sticky"></i><p>Aucune note interne pour le moment.</p></div>';return}host.innerHTML=rows.map(function(r){return '<article class="admin-note"><small>'+esc(fmtDateTime(r.created_at))+'</small><p>'+esc(r.content)+'</p></article>'}).join("")}

  function renderStudent360Kpis(files,requestsRows,ticketRows,notesRows,stepRows){
    var host=qs("#detailKpis");if(!host)return;
    var pendingDocs=(files||[]).filter(function(f){var n=String(f.name||"").toLowerCase();return !!n}).length;
    var pendingRequests=(requestsRows||[]).filter(function(r){return r.status!=="fulfilled"&&r.status!=="cancelled"}).length;
    var activeTickets=(ticketRows||[]).filter(function(t){return ["open","in_progress","waiting_student"].indexOf(t.status)>-1}).length;
    var current=(stepRows||[]).find(function(r){return r.status==="current"});
    var next=(current&&current.next_action)||getStudent(currentStudentId)&&getStudent(currentStudentId).next_action||"Aucune prochaine action";
    var items=[
      {icon:"fa-file-lines",tone:"blue",label:"Documents",value:String(pendingDocs),meta:pendingDocs?"Pièce(s) déposée(s)":"Aucune pièce"},
      {icon:"fa-file-circle-plus",tone:"orange",label:"Demandes",value:String(pendingRequests),meta:pendingRequests?"En attente":"Aucune demande en cours"},
      {icon:"fa-headset",tone:"indigo",label:"Tickets actifs",value:String(activeTickets),meta:activeTickets?"À traiter":"Aucun ticket ouvert"},
      {icon:"fa-forward",tone:"slate",label:"Prochaine action",value:String(next).slice(0,30),meta:"Étape "+studentCurrentStep(getStudent(currentStudentId)||{})+" / 9"}
    ];
    host.innerHTML=items.map(function(x){return '<div class="detail-kpi"><span class="detail-kpi-icon '+x.tone+'"><i class="fa-solid '+x.icon+'"></i></span><div><small>'+esc(x.label)+'</small><strong title="'+esc(x.value)+'">'+esc(x.value)+'</strong><em>'+esc(x.meta)+'</em></div></div>'}).join("");
  }
  function renderStudentTickets(rows){
    var host=qs("#detailTickets"),empty=qs("#detailTicketsEmpty");if(!host)return;rows=rows||[];if(!rows.length){host.innerHTML="";if(empty)empty.hidden=false;return}if(empty)empty.hidden=true;
    host.innerHTML=rows.map(function(t){var pri=t.priority||"normal",tone=pri==="urgent"?"danger":pri==="high"?"warning":"neutral";return '<button type="button" class="detail-ticket-row" data-detail-ticket="'+esc(t.id)+'"><span class="detail-ticket-icon '+tone+'"><i class="fa-solid fa-headset"></i></span><span><strong>'+esc(t.subject||"Demande support")+'</strong><small>'+esc(ticketLabel(t.status))+' · '+esc(fmtDateTime(t.updated_at||t.created_at))+'</small></span><span class="detail-ticket-priority '+tone+'">'+esc(pri==="urgent"?"Urgent":pri==="high"?"Haute":"Normale")+'</span><i class="fa-solid fa-chevron-right"></i></button>'}).join("");
    qsa("[data-detail-ticket]",host).forEach(function(b){b.addEventListener("click",function(){openInlineStudentTicket(b.getAttribute("data-detail-ticket"))})});
  }
  function renderStudentActivity(bundle){
    var host=qs("#detailActivity"),empty=qs("#detailActivityEmpty");if(!host)return;var events=[];
    (bundle.activity||[]).forEach(function(r){if(r.created_at)events.push({date:r.created_at,icon:r.entity_type==="support_ticket_messages"?"fa-comment-dots":r.entity_type==="document_reviews"?"fa-file-circle-check":r.entity_type==="document_requests"?"fa-file-circle-plus":r.entity_type==="advisor_notes"?"fa-note-sticky":"fa-clock-rotate-left",tone:r.entity_type==="support_ticket_messages"?"ticket":r.entity_type==="advisor_notes"?"note":"route",title:r.summary||r.action||"Activité",meta:r.actor_id===((currentStaff||{}).user||{}).id?"Action conseiller":"Mise à jour enregistrée"})});
    (bundle.steps||[]).forEach(function(r){if(r.updated_at)events.push({date:r.updated_at,icon:"fa-route",tone:"route",title:"Étape "+r.step_no+" · "+(r.title||STEPS[(Number(r.step_no)||1)-1]||"Parcours"),meta:r.status==="current"?(r.next_action||"Étape en cours"):({completed:"Étape terminée",blocked:"Étape bloquée"}[r.status]||"Étape à venir")})});
    (bundle.files||[]).forEach(function(f){if(f.created_at)events.push({date:f.created_at,icon:"fa-file-arrow-up",tone:"document",title:"Document déposé",meta:f.name||"Pièce documentaire"})});
    (bundle.reviews||[]).forEach(function(r){if(r.updated_at)events.push({date:r.updated_at,icon:"fa-file-circle-check",tone:"review",title:"Document mis à jour",meta:statusMeta(r.status).label+" · "+(r.path||"").split("/").pop()})});
    (bundle.requests||[]).forEach(function(r){if(r.created_at)events.push({date:r.created_at,icon:"fa-file-circle-plus",tone:"request",title:"Document demandé",meta:r.title||"Pièce à fournir"})});
    (bundle.notes||[]).forEach(function(r){if(r.created_at)events.push({date:r.created_at,icon:"fa-note-sticky",tone:"note",title:"Note interne ajoutée",meta:String(r.content||"").slice(0,120)})});
    (bundle.tickets||[]).forEach(function(t){if(t.updated_at||t.created_at)events.push({date:t.updated_at||t.created_at,icon:"fa-headset",tone:"ticket",title:"Ticket support · "+(t.subject||"Demande"),meta:ticketLabel(t.status)})});
    events.sort(function(a,b){return new Date(b.date)-new Date(a.date)});
    var dedup=[],seen={};events.forEach(function(e){var key=[e.date,e.title,e.meta].join("|");if(!seen[key]){seen[key]=1;dedup.push(e)}});events=dedup.slice(0,16);
    if(!events.length){host.innerHTML="";if(empty)empty.hidden=false;return}if(empty)empty.hidden=true;
    host.innerHTML=events.map(function(e){return '<article class="detail-activity-row"><span class="detail-activity-dot '+e.tone+'"><i class="fa-solid '+e.icon+'"></i></span><span><strong>'+esc(e.title)+'</strong><small>'+esc(e.meta||"")+'</small></span><time>'+esc(fmtDateTime(e.date))+'</time></article>'}).join("");
  }

  function openInlineStudentTicket(id){
    var t=tickets.find(function(x){return x.id===id});if(!t)return;
    currentTicketId=id;var box=qs("#detailTicketConversation");if(box)box.hidden=false;text("detailConversationSubject",t.subject||"Demande support");
    var host=qs("#detailConversationThread");if(host)host.innerHTML='<div class="admin-empty small"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement de la conversation…</p></div>';
    supabase.from("support_ticket_messages").select("*").eq("ticket_id",id).order("created_at",{ascending:true}).then(function(r){if(r.error)throw r.error;var rows=r.data||[];host.innerHTML=rows.length?rows.map(function(m){var mine=m.sender_id===currentStaff.user.id;return '<article class="detail-conversation-message '+(mine?"mine":"")+'"><p>'+esc(m.body)+'</p><small>'+esc(mine?"Vous":(m.sender_role==="advisor"?"Conseiller":"Étudiant"))+' · '+esc(fmtDateTime(m.created_at))+'</small></article>'}).join(""):'<div class="admin-empty small"><i class="fa-regular fa-comments"></i><p>Aucun message.</p></div>';host.scrollTop=host.scrollHeight}).catch(function(){host.innerHTML='<div class="admin-error"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>Conversation indisponible.</strong><p>Vérifiez les permissions Supabase du ticket.</p></div></div>'});
  }


  qsa("[data-detail-scroll]").forEach(function(b){b.addEventListener("click",function(){var target=qs("#"+b.getAttribute("data-detail-scroll"));if(target){target.scrollIntoView({behavior:"smooth",block:"center"});var first=target.querySelector("input,textarea,select");if(first)first.focus({preventScroll:true})}})});
  qs("#toggleProfileEdit").addEventListener("click",function(){var f=qs("#studentProfileForm"),open=f&&f.hidden===false;if(!f)return;f.hidden=open;this.innerHTML=open?'<i class="fa-solid fa-pen"></i> Modifier':'<i class="fa-solid fa-xmark"></i> Fermer';if(!open){var s=getStudent(currentStudentId)||{};qs("#profileFullName").value=s.full_name||"";qs("#profilePhone").value=s.phone||"";qs("#profileField").value=s.field||s.filiere||"";qs("#profileLevel").value=s.level||"";qs("#profileCountry").value=s.country||"";qs("#profileUniversityCity").value=s.university_city||"";}});
  qs("#cancelProfileEdit").addEventListener("click",function(){qs("#toggleProfileEdit").click()});
  qs("#studentProfileForm").addEventListener("submit",function(e){
    e.preventDefault();
    if(!currentStudentId)return;
    var current=getStudent(currentStudentId)||{};
    var payload={
      user_id:currentStudentId,
      email:current.email||null,
      full_name:qs("#profileFullName").value.trim()||null,
      phone:qs("#profilePhone").value.trim()||null,
      field:qs("#profileField").value.trim()||null,
      level:qs("#profileLevel").value.trim()||null,
      country:qs("#profileCountry").value.trim()||null,
      university_city:qs("#profileUniversityCity").value.trim()||null
    };
    var btn=e.currentTarget.querySelector('button[type="submit"]');
    if(btn)btn.disabled=true;
    setStatus("profileStatus","loading","Enregistrement du profil…");
    supabase.from("student_profiles")
      .upsert(payload,{onConflict:"user_id"})
      .select("user_id,email,full_name,phone,field,level,country,university_city,avatar_path,created_at,updated_at")
      .single()
      .then(function(r){
        if(r.error)throw r.error;
        return supabase.from("dossiers").update({full_name:payload.full_name,filiere:payload.field}).eq("user_id",currentStudentId).then(function(d){
          if(d.error)console.warn("HEVAE dossier mirror update unavailable",d.error);
          return r.data;
        });
      })
      .then(function(saved){
        return logActivity(currentStudentId,"student_profiles",currentStudentId,"update","Profil étudiant mis à jour",{fields:Object.keys(payload).filter(function(k){return k!=="user_id"&&k!=="email";})}).then(function(){return saved;});
      })
      .then(function(saved){
        setStatus("profileStatus","success","Profil mis à jour avec succès.");
        students=students.map(function(s){return s.user_id===currentStudentId?Object.assign({},s,saved||{}):s;});
        renderStudentDetailShell(getStudent(currentStudentId)||{});
        return loadStudents().catch(function(err){console.warn("HEVAE refresh after profile update failed",err);}).then(function(){
          renderStudentDetailShell(getStudent(currentStudentId)||saved||{});
          return loadStudentDetail(currentStudentId);
        });
      })
      .catch(function(err){
        console.error("HEVAE profile update failed",{error:err,message:err&&err.message,code:err&&err.code,details:err&&err.details,hint:err&&err.hint});
        var detail=(err&&err.message)?" "+err.message:"";
        setStatus("profileStatus","error","Impossible d’enregistrer le profil."+detail);
      })
      .finally(function(){if(btn)btn.disabled=false});
  });
  qs("#detailConversationToSupport").addEventListener("click",function(){if(!currentTicketId)return;setView("tickets");openTicket(currentTicketId)});
  qs("#detailConversationForm").addEventListener("submit",function(e){e.preventDefault();if(!currentTicketId)return;var input=qs("#detailConversationReply"),body=input.value.trim(),btn=e.currentTarget.querySelector('button[type="submit"]');if(!body){setStatus("detailConversationStatus","error","Écrivez une réponse.");return}btn.disabled=true;setStatus("detailConversationStatus","loading","Envoi…");supabase.from("support_ticket_messages").insert({ticket_id:currentTicketId,sender_id:currentStaff.user.id,sender_role:"advisor",body:body}).then(function(r){if(r.error)throw r.error;input.value="";setStatus("detailConversationStatus","success","Réponse envoyée.");return loadTickets()}).then(function(){openInlineStudentTicket(currentTicketId);return loadStudentDetail(currentStudentId)}).catch(function(){setStatus("detailConversationStatus","error","Impossible d’envoyer la réponse.")}).finally(function(){btn.disabled=false})});
  qs("#detailOpenTickets").addEventListener("click",function(){setView("tickets");var rows=tickets.filter(function(t){return t.user_id===currentStudentId});if(rows[0])openTicket(rows[0].id)});
  qs("#detailAllTickets").addEventListener("click",function(){setView("tickets");qs("#ticketSearch").value="";renderTickets()});

  qs("#stageForm").addEventListener("submit",function(e){e.preventDefault();if(!currentStudentId)return;var step=Number(qs("#detailCurrentStep").value),next=qs("#detailNextAction").value.trim(),due=qs("#detailDueDate").value||null,btn=e.currentTarget.querySelector("button[type=submit]");if(btn)btn.disabled=true;setStatus("stageStatus","loading","Enregistrement de l’étape…");supabase.rpc("set_dossier_current_step",{p_user_id:currentStudentId,p_step:step,p_next_action:next||null}).then(function(r){if(r.error)throw r.error;return supabase.from("dossier_steps").update({due_date:due}).eq("user_id",currentStudentId).eq("step_no",step)}).then(function(r){if(r.error)throw r.error;setStatus("stageStatus","success","Parcours et échéance enregistrés.");return loadStudents()}).then(function(){return loadStudentDetail(currentStudentId)}).catch(function(){setStatus("stageStatus","error","Impossible d’enregistrer le parcours ou l’échéance. Vérifiez les droits conseiller.")}).finally(function(){if(btn)btn.disabled=false})});
  qs("#requestDocumentForm").addEventListener("submit",function(e){e.preventDefault();if(!currentStudentId)return;var title=qs("#requestTitle").value.trim(),desc=qs("#requestDescription").value.trim(),due=qs("#requestDueDate").value||null,btn=e.currentTarget.querySelector("button[type=submit]");if(!title){setStatus("requestStatus","error","Indiquez le document demandé.");return}if(btn)btn.disabled=true;setStatus("requestStatus","loading","Envoi de la demande…");supabase.from("document_requests").insert({user_id:currentStudentId,title:title,description:desc||null,due_date:due,requested_by:currentStaff.user.id}).then(function(r){if(r.error)throw r.error;qs("#requestTitle").value="";qs("#requestDescription").value="";qs("#requestDueDate").value="";setStatus("requestStatus","success","Demande ajoutée au dossier.");return loadStudentDetail(currentStudentId)}).catch(function(){setStatus("requestStatus","error","Impossible d’ajouter la demande.")}).finally(function(){if(btn)btn.disabled=false})});
  qs("#notificationForm").addEventListener("submit",function(e){e.preventDefault();if(!currentStudentId)return;var title=qs("#notificationTitle").value.trim(),msg=qs("#notificationMessage").value.trim(),cat=qs("#notificationCategory").value,btn=e.currentTarget.querySelector("button[type=submit]");if(!title||!msg){setStatus("notificationStatus","error","Renseignez le titre et le message.");return}var prefix={document:"Document",dossier:"Dossier",reminder:"Rappel",message:"HEVAE",information:"Information"}[cat]||"Information";if(btn)btn.disabled=true;setStatus("notificationStatus","loading","Envoi…");supabase.from("notifications").insert({user_id:currentStudentId,title:prefix+" · "+title,message:msg}).then(function(r){if(r.error)throw r.error;qs("#notificationTitle").value="";qs("#notificationMessage").value="";setStatus("notificationStatus","success","Notification envoyée.")}).catch(function(){setStatus("notificationStatus","error","Impossible d’envoyer la notification. Vérifiez les policies de la table notifications.")}).finally(function(){if(btn)btn.disabled=false})});
  qs("#noteForm").addEventListener("submit",function(e){e.preventDefault();if(!currentStudentId)return;var content=qs("#noteContent").value.trim(),btn=e.currentTarget.querySelector("button[type=submit]");if(!content){setStatus("noteStatus","error","Écrivez une note avant d’enregistrer.");return}if(btn)btn.disabled=true;setStatus("noteStatus","loading","Ajout de la note…");supabase.from("advisor_notes").insert({user_id:currentStudentId,author_id:currentStaff.user.id,content:content}).then(function(r){if(r.error)throw r.error;qs("#noteContent").value="";setStatus("noteStatus","success","Note interne ajoutée.");return loadStudentDetail(currentStudentId)}).catch(function(){setStatus("noteStatus","error","Impossible d’ajouter la note.")}).finally(function(){if(btn)btn.disabled=false})});

  function filteredTickets(){var q=(qs("#ticketSearch")&&qs("#ticketSearch").value||"").toLowerCase().trim(),f=qs("#ticketStatusFilter")&&qs("#ticketStatusFilter").value||"all";return tickets.filter(function(t){var s=getStudent(t.user_id)||{},hay=[t.subject,s.full_name,s.email,t.category].join(" ").toLowerCase();return(!q||hay.indexOf(q)>-1)&&(f==="all"||t.status===f)})}
  function loadTickets(){var host=qs("#adminTicketsList");if(!host)return Promise.resolve([]);host.innerHTML='<div class="admin-empty"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement…</p></div>';return supabase.from("support_tickets").select("*").order("updated_at",{ascending:false}).then(function(r){if(r.error)throw r.error;tickets=r.data||[];renderTickets();renderOverview();return tickets}).catch(function(err){tickets=[];host.innerHTML="";qs("#adminTicketsEmpty").hidden=true;qs("#adminTicketsError").hidden=false;renderOverview();throw err})}
  function renderTickets(){var host=qs("#adminTicketsList"),empty=qs("#adminTicketsEmpty");if(!host)return;var rows=filteredTickets();text("ticketCountBadge",tickets.filter(function(t){return["open","in_progress","waiting_student"].indexOf(t.status)>-1}).length);text("ticketListMeta",rows.length+" résultat"+(rows.length>1?"s":""));if(!rows.length){host.innerHTML="";if(empty)empty.hidden=false;return}if(empty)empty.hidden=true;host.innerHTML=rows.map(function(t){var s=getStudent(t.user_id)||{},urgent=t.priority==="urgent";return '<button type="button" class="ticket-admin-row '+(t.id===currentTicketId?"is-active":"")+'" data-admin-ticket="'+esc(t.id)+'"><span><strong><span class="ticket-status-dot '+(urgent?"urgent":"")+'"></span>'+esc(t.subject)+'</strong><small>'+esc(s.full_name||s.email||"Étudiant")+' · '+esc(ticketLabel(t.status))+'</small></span><span class="ticket-admin-meta"><small>'+esc(fmtDate(t.updated_at))+'</small></span></button>'}).join("");qsa("[data-admin-ticket]",host).forEach(function(b){b.addEventListener("click",function(){openTicket(b.getAttribute("data-admin-ticket"))})})}
  function openTicket(id){var t=tickets.find(function(x){return x.id===id});if(!t)return;currentTicketId=id;renderTickets();qs("#ticketDetailEmpty").hidden=true;qs("#ticketDetail").hidden=false;var s=getStudent(t.user_id)||{};text("adminTicketSubject",t.subject);text("adminTicketStudent",(s.full_name||s.email||"Étudiant")+" · "+([t.category,t.priority==="urgent"?"Urgent":null].filter(Boolean).join(" · ")));text("adminTicketStatusBadge",ticketLabel(t.status));qs("#adminTicketStatus").value=t.status;fillAssignee(t.assigned_to);loadTicketThread(id)}
  function fillAssignee(selected){var sel=qs("#adminTicketAssignee");if(!sel)return;sel.innerHTML='<option value="">Non assigné</option>'+staffList.map(function(s){return '<option value="'+esc(s.user_id)+'"'+(s.user_id===selected?" selected":"")+'>'+esc(s.display_name||s.role||"Conseiller")+'</option>'}).join("")}
  function loadTicketThread(id){var host=qs("#adminTicketThread");if(!host)return;host.innerHTML='<div class="admin-empty small"><i class="fa-solid fa-circle-notch fa-spin"></i><p>Chargement de la conversation…</p></div>';return supabase.from("support_ticket_messages").select("*").eq("ticket_id",id).order("created_at",{ascending:true}).then(function(r){if(r.error)throw r.error;var rows=r.data||[];host.innerHTML=rows.length?rows.map(function(m){var mine=m.sender_id===currentStaff.user.id;return '<article class="admin-ticket-message '+(mine?"mine":"")+'"><p>'+esc(m.body)+'</p><small>'+esc(mine?"Vous":(m.sender_role==="advisor"?"Conseiller":"Étudiant"))+' · '+esc(fmtDateTime(m.created_at))+'</small></article>'}).join(""):'<div class="admin-empty small"><i class="fa-regular fa-comments"></i><p>Aucun message.</p></div>';host.scrollTop=host.scrollHeight}).catch(function(){host.innerHTML='<div class="admin-error"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>Conversation indisponible.</strong></div></div>'})}
  qs("#takeTicket").addEventListener("click",function(){if(currentTicketId){qs("#adminTicketAssignee").value=currentStaff.user.id}});
  qs("#saveTicketControl").addEventListener("click",function(){if(!currentTicketId)return;var status=qs("#adminTicketStatus").value,assignee=qs("#adminTicketAssignee").value||null,btn=qs("#saveTicketControl");btn.disabled=true;setStatus("ticketControlStatus","loading","Enregistrement…");var payload={status:status,assigned_to:assignee,closed_at:status==="closed"?new Date().toISOString():null};supabase.from("support_tickets").update(payload).eq("id",currentTicketId).then(function(r){if(r.error)throw r.error;setStatus("ticketControlStatus","success","Ticket mis à jour.");return loadTickets()}).then(function(){openTicket(currentTicketId)}).catch(function(){setStatus("ticketControlStatus","error","Impossible de mettre à jour ce ticket.")}).finally(function(){btn.disabled=false})});
  qs("#advisorReplyForm").addEventListener("submit",function(e){e.preventDefault();if(!currentTicketId)return;var input=qs("#advisorReply"),body=input.value.trim(),btn=e.currentTarget.querySelector("button[type=submit]");if(!body){setStatus("advisorReplyStatus","error","Écrivez une réponse.");return}btn.disabled=true;setStatus("advisorReplyStatus","loading","Envoi de la réponse…");supabase.from("support_ticket_messages").insert({ticket_id:currentTicketId,sender_id:currentStaff.user.id,sender_role:"advisor",body:body}).then(function(r){if(r.error)throw r.error;input.value="";setStatus("advisorReplyStatus","success","Réponse envoyée.");return loadTickets()}).then(function(){openTicket(currentTicketId)}).catch(function(){setStatus("advisorReplyStatus","error","Impossible d’envoyer la réponse.")}).finally(function(){btn.disabled=false})});

  function hasStudentTracking(student){
    return !!(student && (student.dossier || overviewSteps.some(function(r){return r.user_id===student.user_id})));
  }
  function deadlineState(dateStr){
    if(!dateStr) return "none";
    var d=new Date(dateStr+"T00:00:00"),now=new Date();now.setHours(0,0,0,0);
    if(d<now) return "overdue";
    if(d.getTime()===now.getTime()) return "today";
    var plus7=new Date(now);plus7.setDate(plus7.getDate()+7);
    return d<=plus7 ? "week" : "future";
  }
  function deadlineLabel(dateStr){
    var state=deadlineState(dateStr);
    if(state==="overdue") return "En retard";
    if(state==="today") return "Aujourd’hui";
    if(state==="week") return "7 jours";
    return "À venir";
  }
  function stageTitle(n){return STEPS[Math.max(0,Math.min(8,Number(n||1)-1))]||STEPS[0]}
  function renderOverviewActivity(){
    var events=[];
    students.forEach(function(s){events.push({date:s.updated_at||s.created_at,type:"student",icon:"fa-user-graduate",title:"Profil étudiant mis à jour",meta:(s.full_name||s.email||"Étudiant")});});
    tickets.forEach(function(t){events.push({date:t.updated_at||t.created_at,type:"ticket",icon:"fa-headset",title:"Ticket support · "+(ticketLabel(t.status)||"Ouvert"),meta:t.subject||"Demande support"});});
    overviewReviews.forEach(function(r){events.push({date:r.updated_at,type:"document",icon:"fa-file-circle-check",title:"Document · "+(statusMeta(r.status).label),meta:r.path||"Pièce documentaire"});});
    events=events.filter(function(e){return e.date}).sort(function(a,b){return new Date(b.date)-new Date(a.date)}).slice(0,8);
    var host=qs("#overviewActivityFeed"),empty=qs("#overviewActivityEmpty");
    if(!host)return;
    host.innerHTML=events.map(function(e){return '<article class="activity-item"><span class="activity-icon '+esc(e.type)+'"><i class="fa-solid '+esc(e.icon)+'"></i></span><div><strong>'+esc(e.title)+'</strong><small>'+esc(e.meta)+'</small></div><time>'+esc(fmtDateTime(e.date))+'</time></article>'}).join("");
    if(empty)empty.hidden=events.length>0;
  }
  function renderOverviewToday(){
    var grid=qs("#overviewTodayGrid"); if(!grid)return;
    var now=new Date();now.setHours(0,0,0,0);
    var overdue=overviewSteps.filter(function(r){return r.due_date&&deadlineState(r.due_date)==="overdue"&&r.status!=="completed"&&r.status!=="blocked"}).length;
    var today=overviewSteps.filter(function(r){return r.due_date&&deadlineState(r.due_date)==="today"&&r.status!=="completed"&&r.status!=="blocked"}).length;
    var urgent=tickets.filter(function(t){return t.priority==="urgent"&&["open","in_progress","waiting_student"].indexOf(t.status)>-1}).length;
    var unassigned=tickets.filter(function(t){return !t.assigned_to&&["open","in_progress"].indexOf(t.status)>-1}).length;
    var pending=overviewReviews.filter(function(r){return ["pending_review","in_review","needs_correction"].indexOf(r.status)>-1}).length;
    var requestOverdue=overviewRequests.filter(function(r){return r.status==="pending"&&r.due_date&&deadlineState(r.due_date)==="overdue"}).length;
    var requestToday=overviewRequests.filter(function(r){return r.status==="pending"&&r.due_date&&deadlineState(r.due_date)==="today"}).length;
    var cards=[
      {value:urgent,tone:"danger",label:"Tickets urgents",sub:"À prendre en charge",view:"tickets"},
      {value:unassigned,tone:"indigo",label:"Tickets sans conseiller",sub:"À attribuer",view:"tickets"},
      {value:pending,tone:"warning",label:"Documents à traiter",sub:pending?"Vérification / correction":"Aucun document en attente",view:"documents"},
      {value:today+overdue+requestToday+requestOverdue,tone:"blue",label:"Échéances actives",sub:(overdue+requestOverdue?overdue+requestOverdue+" en retard · ":"")+(today+requestToday?today+requestToday+" aujourd’hui":"Cette semaine"),view:"deadlines"}
    ];
    grid.innerHTML=cards.map(function(c){return '<button type="button" class="today-action-card" data-admin-view="'+c.view+'"><span class="today-action-icon '+c.tone+'"><i class="fa-solid '+(c.view==="tickets"?"fa-headset":c.view==="documents"?"fa-file-circle-check":"fa-calendar-days")+'"></i></span><span><strong>'+c.value+'</strong><small>'+esc(c.label)+'</small><em>'+esc(c.sub)+'</em></span><i class="fa-solid fa-arrow-right"></i></button>'}).join("");
  }
  function renderParcoursView(){
    var counts=STEPS.map(function(title,i){return {no:i+1,title:title,count:0}}),blocked=[];
    students.forEach(function(s){var n=studentCurrentStep(s);if(counts[n-1])counts[n-1].count++;var rows=overviewSteps.filter(function(r){return r.user_id===s.user_id});if(rows.some(function(r){return r.status==="blocked"}))blocked.push({student:s,step:n})});
    var max=Math.max.apply(null,counts.map(function(x){return x.count})),host=qs("#parcoursDistribution");
    if(host){host.innerHTML=counts.map(function(x){var w=max?Math.max(4,Math.round(x.count/max*100)):2;return '<button type="button" class="parcours-dist-row" data-admin-view="students" data-step-jump="'+x.no+'"><span class="parcours-dist-no">'+x.no+'</span><span><strong>'+esc(x.title)+'</strong><span class="parcours-dist-track"><span style="width:'+w+'%"></span></span></span><b>'+x.count+'</b></button>'}).join("");}
    var watch=students.map(function(s){var due=studentDueSummary(s),step=studentCurrentStep(s),hasBlocked=overviewSteps.some(function(r){return r.user_id===s.user_id&&r.status==="blocked"});return {student:s,step:step,due:due,blocked:hasBlocked}}).filter(function(x){return x.due.overdue||x.due.today||x.blocked}).sort(function(a,b){return (b.due.overdue-a.due.overdue)||(b.due.today-a.due.today)||(Number(b.blocked)-Number(a.blocked))}).slice(0,8);
    var wh=qs("#parcoursWatchList"),we=qs("#parcoursWatchEmpty");if(wh){wh.innerHTML=watch.map(function(x){var name=x.student.full_name||x.student.email||"Étudiant",label=x.blocked?"Étape bloquée":x.due.overdue?x.due.overdue+" échéance en retard":x.due.today+" échéance aujourd’hui";return '<button type="button" class="watch-row" data-student-id="'+esc(x.student.user_id)+'"><span class="recent-avatar"><i class="fa-solid fa-user"></i></span><span><strong>'+esc(name)+'</strong><small>'+esc(stageTitle(x.step))+' · '+esc(label)+'</small></span><i class="fa-solid fa-chevron-right"></i></button>'}).join("");qsa("[data-student-id]",wh).forEach(function(b){b.addEventListener("click",function(){setView("students");openStudent(b.getAttribute("data-student-id"))})});}
    if(we)we.hidden=watch.length>0;
    var table=qs("#parcoursStepTable");if(table){table.innerHTML=counts.map(function(x){var studentsAt=students.filter(function(s){return studentCurrentStep(s)===x.no}).slice(0,4);return '<div class="stage-table-row"><div><span class="stage-table-number">'+x.no+'</span><div><strong>'+esc(x.title)+'</strong><small>'+x.count+' étudiant'+(x.count>1?'s':'')+'</small></div></div><div class="stage-table-students">'+studentsAt.map(function(s){return '<button type="button" class="mini-student" data-student-id="'+esc(s.user_id)+'">'+esc(initials(s.full_name||s.email))+'</button>'}).join("")+'</div><button type="button" class="panel-link" data-admin-view="students" data-step-jump="'+x.no+'">Voir <i class="fa-solid fa-arrow-right"></i></button></div>'}).join("");qsa("[data-student-id]",table).forEach(function(b){b.addEventListener("click",function(){setView("students");openStudent(b.getAttribute("data-student-id"))})});}
  }
  function loadDocumentInventory(){
    documentInventory=[];
    var reviewsByPath={};overviewReviews.forEach(function(r){reviewsByPath[r.path]=r});
    if(!students.length){renderDocumentsView();return Promise.resolve([])}
    var tasks=students.slice(0,100).map(function(s){return supabase.storage.from(DOCS_BUCKET).list(s.user_id,{sortBy:{column:"created_at",order:"desc"},limit:200}).then(function(r){if(r.error)throw r.error;(r.data||[]).forEach(function(f){if(f&&f.name){var path=s.user_id+"/"+f.name,review=reviewsByPath[path]||{};documentInventory.push({user_id:s.user_id,student_name:s.full_name||s.email||"Étudiant",path:path,name:f.name,created_at:f.created_at,status:review.status||"pending_review",reviewer_note:review.reviewer_note||""})}})}).catch(function(){})});
    overviewReviews.forEach(function(r){if(!documentInventory.some(function(d){return d.path===r.path})){var s=getStudent(r.user_id)||{};documentInventory.push({user_id:r.user_id,student_name:s.full_name||s.email||"Étudiant",path:r.path,name:String(r.path||"").split("/").pop()||"Document",created_at:r.updated_at,status:r.status||"pending_review",reviewer_note:r.reviewer_note||""})}});
    return Promise.all(tasks).then(function(){renderDocumentsView();return documentInventory});
  }
  function renderDocumentsView(){
    var host=qs("#documentsGlobalList"),empty=qs("#documentsGlobalEmpty"),err=qs("#documentsGlobalError");if(!host)return;
    var q=(qs("#documentSearch")&&qs("#documentSearch").value||"").toLowerCase().trim(),f=qs("#documentStatusFilter")&&qs("#documentStatusFilter").value||"all";
    var rows=documentInventory.filter(function(d){var hay=[d.name,d.student_name,d.path].join(" ").toLowerCase();return (!q||hay.indexOf(q)>-1)&&(f==="all"||d.status===f)}).sort(function(a,b){return new Date(b.created_at||0)-new Date(a.created_at||0)});
    text("documentListMeta",rows.length+" résultat"+(rows.length>1?"s":""));
    host.innerHTML=rows.map(function(d){var meta=statusMeta(d.status);return '<article class="global-doc-row"><span class="global-doc-icon"><i class="fa-solid '+documentIcon(d.name)+'"></i></span><div class="global-doc-copy"><strong>'+esc(d.name)+'</strong><small>'+esc(d.student_name)+' · '+esc(fmtDate(d.created_at))+'</small><small class="global-doc-path">'+esc(d.path)+'</small></div><span class="doc-status '+meta.cls+'">'+esc(meta.label)+'</span><button type="button" class="admin-secondary small-btn" data-global-doc-open="'+esc(d.path)+'">Ouvrir</button><select data-global-doc-status="'+esc(d.path)+'"><option value="pending_review"'+(d.status==="pending_review"?" selected":"")+'>En attente</option><option value="in_review"'+(d.status==="in_review"?" selected":"")+'>En vérification</option><option value="validated"'+(d.status==="validated"?" selected":"")+'>Validé</option><option value="needs_correction"'+(d.status==="needs_correction"?" selected":"")+'>À corriger</option></select><button type="button" class="admin-primary small-btn" data-global-doc-save="'+esc(d.path)+'">Enregistrer</button></article>'}).join("");
    if(empty)empty.hidden=rows.length>0;if(err)err.hidden=true;
    qsa("[data-global-doc-open]",host).forEach(function(b){b.addEventListener("click",function(){supabase.storage.from(DOCS_BUCKET).createSignedUrl(b.getAttribute("data-global-doc-open"),120).then(function(r){if(r.data&&r.data.signedUrl)window.open(r.data.signedUrl,"_blank","noopener")})})});
    qsa("[data-global-doc-save]",host).forEach(function(b){b.addEventListener("click",function(){var path=b.getAttribute("data-global-doc-save"),row=documentInventory.find(function(x){return x.path===path}),sel=qs('[data-global-doc-status="'+CSS.escape(path)+'"]',host);saveGlobalDocumentReview(row,sel&&sel.value,b)})});
  }
  function saveGlobalDocumentReview(row,status,button){if(!row||!currentStaff)return;var note=window.prompt("Note interne pour ce document (facultatif) :",row.reviewer_note||"");if(note===null)return;if(button)button.disabled=true;supabase.from("document_reviews").upsert({user_id:row.user_id,path:row.path,status:status||"pending_review",reviewer_note:note.trim()||null,reviewer_id:currentStaff.user.id,reviewed_at:new Date().toISOString()},{onConflict:"user_id,path"}).then(function(r){if(r.error)throw r.error;row.status=status;row.reviewer_note=note.trim();renderDocumentsView();renderOverview()}).catch(function(){window.alert("Impossible d’enregistrer le statut du document.")}).finally(function(){if(button)button.disabled=false})}
  function renderDeadlinesView(){
    var host=qs("#deadlinesList"),empty=qs("#deadlinesEmpty");if(!host)return;var rows=[];
    var stepRows=overviewSteps.filter(function(r){if(!r.due_date||r.status==="completed"||r.status==="blocked")return false;var st=deadlineState(r.due_date);if(deadlineFilter==="overdue")return st==="overdue";if(deadlineFilter==="today")return st==="today";if(deadlineFilter==="week")return st==="today"||st==="week";return true}).map(function(r){var s=getStudent(r.user_id)||{};return {kind:"step",row:r,student:s,state:deadlineState(r.due_date)}});
    var requestRows=overviewRequests.filter(function(r){if(r.status!=="pending"||!r.due_date)return false;var st=deadlineState(r.due_date);if(deadlineFilter==="overdue")return st==="overdue";if(deadlineFilter==="today")return st==="today";if(deadlineFilter==="week")return st==="today"||st==="week";return true}).map(function(r){var s=getStudent(r.user_id)||{};return {kind:"document",row:r,student:s,state:deadlineState(r.due_date)}});
    rows=stepRows.concat(requestRows).sort(function(a,b){var rank={overdue:0,today:1,week:2,future:3};return (rank[a.state]-rank[b.state])||new Date(a.row.due_date)-new Date(b.row.due_date)});
    text("deadlineListMeta",rows.length+" échéance"+(rows.length>1?"s":""));
    host.innerHTML=rows.map(function(x){var s=x.student||{},name=s.full_name||s.email||"Étudiant",label=deadlineLabel(x.row.due_date),tone=x.state==="overdue"?"danger":x.state==="today"?"warning":"blue",detail=x.kind==="document"?"Document · "+(x.row.description||""):stageTitle(x.row.step_no)+(x.row.next_action?' · '+x.row.next_action:"");return '<button type="button" class="deadline-row" data-deadline-student="'+esc(s.user_id)+'"><span class="deadline-date '+tone+'"><strong>'+esc(new Date(x.row.due_date+"T00:00:00").toLocaleDateString("fr-FR",{day:"2-digit",month:"short"}))+'</strong><small>'+esc(label)+'</small></span><span><strong>'+esc(name)+'</strong><small>'+esc(detail||x.row.title||"Échéance")+'</small></span><i class="fa-solid fa-chevron-right"></i></button>'}).join("");
    if(empty)empty.hidden=rows.length>0;qsa("[data-deadline-student]",host).forEach(function(b){b.addEventListener("click",function(){setView("students");openStudent(b.getAttribute("data-deadline-student"))})});
  }
  function renderTeamView(){
    var host=qs("#teamList"),empty=qs("#teamEmpty");if(!host)return;var q=(qs("#teamSearch")&&qs("#teamSearch").value||"").toLowerCase().trim();var rows=staffList.filter(function(s){return !q||[s.display_name,s.role].join(" ").toLowerCase().indexOf(q)>-1});
    text("teamListMeta",rows.length+" membre"+(rows.length>1?"s":"")+" actif"+(rows.length>1?"s":""));
    var admins=staffList.filter(function(s){return s.role==="admin"}).length,advisors=staffList.filter(function(s){return s.role==="advisor"}).length;var met=qs("#teamMetrics");if(met)met.innerHTML='<div class="team-metric"><span class="metric-icon blue"><i class="fa-solid fa-users"></i></span><span><small>Équipe active</small><strong>'+staffList.length+'</strong></span></div><div class="team-metric"><span class="metric-icon indigo"><i class="fa-solid fa-user-shield"></i></span><span><small>Administrateurs</small><strong>'+admins+'</strong></span></div><div class="team-metric"><span class="metric-icon orange"><i class="fa-solid fa-user-tie"></i></span><span><small>Conseillers</small><strong>'+advisors+'</strong></span></div>';
    host.innerHTML=rows.map(function(s){return '<article class="team-row"><span class="team-avatar">'+esc(initials(s.display_name||s.role))+'</span><span><strong>'+esc(s.display_name||"Membre HEVAE")+'</strong><small>'+esc(s.role==="admin"?"Administrateur":"Conseiller")+' · Depuis '+esc(fmtDate(s.created_at))+'</small></span><span class="team-status"><i class="fa-solid fa-circle"></i> Actif</span></article>'}).join("");if(empty)empty.hidden=rows.length>0;
  }
  function renderOverview(){
    if(!qs("#overviewStudentsCount"))return;
    text("overviewStaffName",(currentStaff&&currentStaff.profile&&currentStaff.profile.display_name)||"Équipe HEVAE");
    var trackedIds={}; students.forEach(function(s){if(hasStudentTracking(s))trackedIds[s.user_id]=true;});
    var activeDossiers=Object.keys(trackedIds).length;
    var openTickets=tickets.filter(function(t){return["open","in_progress","waiting_student"].indexOf(t.status)>-1}).length;
    var pendingDocs=overviewReviews.filter(function(r){return["pending_review","in_review","needs_correction"].indexOf(r.status)>-1}).length;
    var pendingRequests=overviewRequests.filter(function(r){return r.status==="pending"}).length;
    text("overviewStudentsCount",String(students.length));
    text("overviewStudentsMeta",students.length?"Profils accessibles":"Aucun profil accessible");
    text("overviewActiveDossiers",String(activeDossiers));
    text("overviewDossiersMeta",activeDossiers?"Avec un suivi disponible":"Aucun suivi disponible");
    text("overviewPendingDocs",overviewReviewsSourceOk?String(pendingDocs):"—");
    text("overviewDocsMeta",overviewReviewsSourceOk?(pendingDocs?"À vérifier ou corriger":"Aucun document en attente"):"Source documents indisponible");
    text("overviewOpenTickets",String(openTickets));
    text("overviewTicketsMeta",openTickets?"Demandes à traiter":"Aucun ticket ouvert");

    var focus=[];
    var urgent=tickets.filter(function(t){return t.priority==="urgent"&&["open","in_progress","waiting_student"].indexOf(t.status)>-1});
    if(urgent.length)focus.push({icon:"fa-headset",tone:"danger",title:urgent.length+" ticket"+(urgent.length>1?"s":"")+" urgent"+(urgent.length>1?"s":""),text:"Une demande prioritaire nécessite une prise en charge.",view:"tickets"});
    var now=new Date();now.setHours(0,0,0,0);
    var overdue=overviewSteps.filter(function(r){if(!r.due_date||r.status==="completed"||r.status==="blocked")return false;return new Date(r.due_date+"T00:00:00")<now});
    if(overdue.length)focus.push({icon:"fa-calendar-xmark",tone:"warning",title:overdue.length+" échéance"+(overdue.length>1?"s":"")+" dépassée"+(overdue.length>1?"s":""),text:"Vérifiez les étapes concernées et contactez les étudiants si nécessaire.",view:"students"});
    if(pendingDocs)focus.push({icon:"fa-file-circle-check",tone:"blue",title:pendingDocs+" document"+(pendingDocs>1?"s":"")+" à traiter",text:"Des pièces attendent une vérification ou une correction.",view:"documents"});
    if(pendingRequests)focus.push({icon:"fa-file-circle-plus",tone:"orange",title:pendingRequests+" demande"+(pendingRequests>1?"s":"")+" de pièce en attente",text:"Des étudiants doivent encore fournir un document.",view:"documents"});
    var unassigned=tickets.filter(function(t){return !t.assigned_to&&["open","in_progress"].indexOf(t.status)>-1});
    if(unassigned.length)focus.push({icon:"fa-user-plus",tone:"indigo",title:unassigned.length+" ticket"+(unassigned.length>1?"s":"")+" sans conseiller",text:"Prenez-les en charge ou attribuez-les à un membre de l’équipe.",view:"tickets"});
    var focusHost=qs("#overviewFocusList"),focusEmpty=qs("#overviewFocusEmpty");
    if(focusHost){focusHost.innerHTML=focus.slice(0,5).map(function(item){return '<button type="button" class="focus-item" data-admin-view="'+item.view+'"><span class="focus-icon '+item.tone+'"><i class="fa-solid '+item.icon+'"></i></span><span><strong>'+esc(item.title)+'</strong><small>'+esc(item.text)+'</small></span><i class="fa-solid fa-arrow-right"></i></button>'}).join("");}
    if(focusEmpty)focusEmpty.hidden=focus.length>0;

    var counts=STEPS.map(function(title,i){return {title:title,no:i+1,count:0}});
    students.forEach(function(s){var n=studentCurrentStep(s);if(counts[n-1])counts[n-1].count++});
    var max=Math.max.apply(null,counts.map(function(x){return x.count}));
    var stageHost=qs("#overviewStageDistribution"),stageEmpty=qs("#overviewStageEmpty");
    if(stageHost){stageHost.innerHTML=counts.map(function(x){var w=max?Math.max(5,Math.round(x.count/max*100)):0;return '<button type="button" class="stage-dist-row" data-admin-view="students" data-step-jump="'+x.no+'"><span class="stage-dist-no">'+x.no+'</span><span class="stage-dist-copy"><strong>'+esc(x.title)+'</strong><span class="stage-dist-track"><span style="width:'+w+'%"></span></span></span><b>'+x.count+'</b></button>'}).join("");}
    if(stageEmpty)stageEmpty.hidden=students.length>0;
    if(!studentsStepSourceOk && stageHost && !students.length){stageHost.innerHTML='<div class="overview-empty compact"><i class="fa-solid fa-triangle-exclamation"></i><strong>Parcours indisponible</strong><p>Aucun profil accessible pour reconstruire le suivi.</p></div>';}

    var recent=students.slice().sort(function(a,b){return new Date(b.updated_at||b.created_at||0)-new Date(a.updated_at||a.created_at||0)}).slice(0,5);
    var recentHost=qs("#overviewRecentStudents"),recentEmpty=qs("#overviewRecentStudentsEmpty");
    if(recentHost){recentHost.innerHTML=recent.map(function(s){var name=s.full_name||s.email||"Étudiant",step=studentCurrentStep(s);return '<button type="button" class="recent-row" data-student-id="'+esc(s.user_id)+'"><span class="recent-avatar">'+esc(initials(name))+'</span><span><strong>'+esc(name)+'</strong><small>'+esc(s.field||s.filiere||"Filière non renseignée")+' · Étape '+step+'/9</small></span><i class="fa-solid fa-chevron-right"></i></button>'}).join("");}
    if(recentEmpty)recentEmpty.hidden=recent.length>0;
    if(recentHost)qsa("[data-student-id]",recentHost).forEach(function(b){b.addEventListener("click",function(){setView("students");openStudent(b.getAttribute("data-student-id"))})});

    var recentTickets=tickets.slice().sort(function(a,b){return new Date(b.updated_at||b.created_at||0)-new Date(a.updated_at||a.created_at||0)}).slice(0,5);
    var tHost=qs("#overviewRecentTickets"),tEmpty=qs("#overviewRecentTicketsEmpty");
    if(tHost){tHost.innerHTML=recentTickets.map(function(t){var s=getStudent(t.user_id)||{};return '<button type="button" class="recent-row ticket" data-admin-ticket="'+esc(t.id)+'"><span class="recent-ticket-icon"><i class="fa-solid fa-headset"></i></span><span><strong>'+esc(t.subject)+'</strong><small>'+esc(s.full_name||s.email||"Étudiant")+' · '+esc(ticketLabel(t.status))+'</small></span><i class="fa-solid fa-chevron-right"></i></button>'}).join("");}
    if(tEmpty)tEmpty.hidden=recentTickets.length>0;
    if(tHost)qsa("[data-admin-ticket]",tHost).forEach(function(b){b.addEventListener("click",function(){setView("tickets");openTicket(b.getAttribute("data-admin-ticket"))})});

    renderOverviewActivity();
    renderOverviewToday();
    var sync=qs("#overviewLastSync");if(sync)sync.innerHTML='<i class="fa-solid fa-circle-check"></i> Mis à jour à '+new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
  }

  function loadOverviewReviews(){
    overviewReviewsSourceOk=true;
    return supabase.from("document_reviews").select("user_id,path,status,updated_at").order("updated_at",{ascending:false}).limit(500).then(function(r){if(r.error)throw r.error;overviewReviews=r.data||[];renderOverview();return overviewReviews}).catch(function(){overviewReviewsSourceOk=false;overviewReviews=[];renderOverview();return[]});
  }

  function loadOverviewRequests(){
    return supabase.from("document_requests").select("id,user_id,title,status,due_date,fulfilled_at,fulfilled_path,requested_by,created_at,updated_at").order("updated_at",{ascending:false}).limit(500).then(function(r){if(r.error)throw r.error;overviewRequests=r.data||[];renderOverview();return overviewRequests}).catch(function(err){console.warn("HEVAE document requests overview unavailable",err);overviewRequests=[];renderOverview();return[]});
  }

  function setView(v){
    var base=v;
    if(v==="dossiers"){v="students";studentListMode="dossiers";}
    if(v==="documents"){base="documents";}
    if(v==="parcours"){base="parcours";}
    if(v==="deadlines"){base="deadlines";}
    if(v==="team"){base="team";}
    qsa(".admin-nav-btn,.admin-shortcut,[data-admin-view].overview-metric").forEach(function(b){
      if(b.classList.contains("admin-nav-btn")){var bv=b.getAttribute("data-admin-view");b.classList.toggle("is-active",bv===base||(base==="students"&&bv==="students"&&studentListMode!=="all"));}
    });
    qsa(".admin-view").forEach(function(x){x.hidden=x.id!=="adminView"+base.charAt(0).toUpperCase()+base.slice(1)});
    var titles={overview:"Vue d’ensemble",students:"Pilotage des dossiers",tickets:"Centre support",documents:"Coffre documentaire",parcours:"Parcours des étudiants",deadlines:"Échéances",team:"Équipe HEVAE"};
    text("adminPageTitle",titles[base]||"Vue d’ensemble");
    if(base==="overview")renderOverview();
    if(base==="tickets"&&!tickets.length)loadTickets().catch(function(){});
    if(base==="students"&&!students.length)loadStudents().catch(function(){}); else if(base==="students")renderStudents();
    if(base==="documents"){if(!documentInventory.length)loadDocumentInventory().catch(function(){var e=qs("#documentsGlobalError");if(e)e.hidden=false});else renderDocumentsView();}
    if(base==="parcours")renderParcoursView();
    if(base==="deadlines"){if(!overviewRequests.length)loadOverviewRequests().then(renderDeadlinesView).catch(function(){renderDeadlinesView()});else renderDeadlinesView();}
    if(base==="team"){if(!staffList.length)loadStaffList().then(renderTeamView);else renderTeamView();}
  }
  qsa("[data-admin-view]").forEach(function(b){b.addEventListener("click",function(){
    var view=b.getAttribute("data-admin-view");var action=b.getAttribute("data-admin-action"),step=b.getAttribute("data-step-jump");
    if(view==="students"&&!action&&!step){studentListMode="all";syncStudentModePills();}
    /* HEVAE_V7_8_1_QUEUE_NAV */

if(view==="students"&&action==="queue"){
  studentListMode="all";

  if(typeof hevaeV781Filter!=="undefined"){
    hevaeV781Filter=hevaeV781IsAdmin()
      ? "all"
      : "mine";
  }

  if(typeof syncStudentModePills==="function"){
    syncStudentModePills();
  }
}

/* HEVAE_V7_8_1_QUEUE_NAV_END */
    if(view==="students"&&action==="filter-active"){studentListMode="dossiers";qs("#studentSearch").value="";qs("#studentStepFilter").value="all";syncStudentModePills();}
    if(view==="students"&&action==="focus-deadlines"){studentListMode="deadlines";qs("#studentSearch").value="";qs("#studentStepFilter").value="all";syncStudentModePills();}
    if(view==="students"&&step){studentListMode="all";qs("#studentStepFilter").value=step;}
    setView(view);
    if(view==="tickets"&&action==="filter-open"&&qs("#ticketStatusFilter")){qs("#ticketStatusFilter").value="open";renderTickets();}
    qs("#adminShell").classList.remove("mobile-nav-open");qs("#adminMobileNav").setAttribute("aria-expanded","false");
  })});
  qs("#overviewRefresh").addEventListener("click",function(){
    var b=qs("#overviewRefresh");b.disabled=true;
    Promise.all([loadStudents().catch(function(){}),loadTickets().catch(function(){}),loadOverviewReviews().catch(function(){}),loadOverviewRequests().catch(function(){})]).finally(function(){b.disabled=false;renderOverview()});
  });
  qs("#studentSearch").addEventListener("input",function(){studentListMode="all";syncStudentModePills();renderStudents();});qs("#studentStepFilter").addEventListener("change",renderStudents);qs("#ticketSearch").addEventListener("input",renderTickets);qs("#ticketStatusFilter").addEventListener("change",renderTickets);qs("#refreshStudents").addEventListener("click",function(){loadStudents().catch(function(){})});qs("#refreshTickets").addEventListener("click",function(){loadTickets().catch(function(){})});
  if(qs("#documentSearch"))qs("#documentSearch").addEventListener("input",renderDocumentsView);
  if(qs("#documentStatusFilter"))qs("#documentStatusFilter").addEventListener("change",renderDocumentsView);
  if(qs("#refreshDocuments"))qs("#refreshDocuments").addEventListener("click",function(){loadDocumentInventory().catch(function(){})});
  if(qs("#refreshParcours"))qs("#refreshParcours").addEventListener("click",function(){loadStudents().then(renderParcoursView).catch(function(){renderParcoursView()})});
  if(qs("#refreshDeadlines"))qs("#refreshDeadlines").addEventListener("click",renderDeadlinesView);
  if(qs("#refreshTeam"))qs("#refreshTeam").addEventListener("click",function(){loadStaffList().then(renderTeamView)});
  if(qs("#teamSearch"))qs("#teamSearch").addEventListener("input",renderTeamView);
  qsa("[data-deadline-filter]").forEach(function(b){b.addEventListener("click",function(){deadlineFilter=b.getAttribute("data-deadline-filter");qsa("[data-deadline-filter]").forEach(function(x){x.classList.toggle("is-active",x===b)});renderDeadlinesView()})});
  function syncStudentModePills(){qsa("[data-student-mode]").forEach(function(b){b.classList.toggle("is-active",(b.getAttribute("data-student-mode")||"all")===studentListMode)});}
  qsa("[data-student-mode]").forEach(function(b){b.addEventListener("click",function(){studentListMode=b.getAttribute("data-student-mode")||"all";qs("#studentSearch").value="";qs("#studentStepFilter").value="all";syncStudentModePills();setView("students")})});
  window.addEventListener("keydown",function(e){
    if((e.key==="/"||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")) && !/input|textarea|select/i.test(document.activeElement&&document.activeElement.tagName||"")){
      e.preventDefault();
      var target=qs(document.querySelector("#adminViewStudents:not([hidden])")?"#studentSearch":document.querySelector("#adminViewTickets:not([hidden])")?"#ticketSearch":document.querySelector("#adminViewDocuments:not([hidden])")?"#documentSearch":"#studentSearch");
      if(target)target.focus();
    }
    if(e.key==="Escape"&&document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){document.activeElement.blur();}
  });
  syncStudentModePills();
  qs("#adminMobileNav").addEventListener("click",function(){var shell=qs("#adminShell"),open=shell.classList.toggle("mobile-nav-open");qs("#adminMobileNav").setAttribute("aria-expanded",String(open));if(open&&window.innerWidth<=1050){var first=qs(".admin-sidebar .admin-nav-btn");if(first)setTimeout(function(){first.focus()},0)}});
  document.addEventListener("click",function(e){var shell=qs("#adminShell"),sidebar=qs("#adminSidebar"),toggle=qs("#adminMobileNav");if(!shell||!sidebar||!toggle||!shell.classList.contains("mobile-nav-open")||window.innerWidth>1050)return;if(!sidebar.contains(e.target)&&!toggle.contains(e.target)){shell.classList.remove("mobile-nav-open");toggle.setAttribute("aria-expanded","false");}});
  window.addEventListener("keydown",function(e){
    if(e.key!=="Escape")return;
    var shell=qs("#adminShell");
    if(shell&&shell.classList.contains("mobile-nav-open")){
      shell.classList.remove("mobile-nav-open");
      qs("#adminMobileNav").setAttribute("aria-expanded","false");
      qs("#adminMobileNav").focus();
    }
  });
  qs("#adminLogout").addEventListener("click",function(){supabase.auth.signOut()});
  qsa("[data-toggle-admin-password]").forEach(function(b){b.addEventListener("click",function(){var i=qs("#adminPassword"),show=i.type==="password";i.type=show?"text":"password";b.innerHTML=show?'<i class="fa-regular fa-eye-slash"></i>':'<i class="fa-regular fa-eye"></i>'})});
  function bootAdminData(){
    showShell();
    setView("overview");
    loadStaffList().catch(function(err){console.error("HEVAE staff list load failed",err)});
    loadStudents().catch(function(err){console.error("HEVAE students load failed",err)});
    loadTickets().catch(function(err){console.error("HEVAE tickets load failed",err)});
    loadOverviewReviews().catch(function(err){console.error("HEVAE overview reviews load failed",err)});
    loadOverviewRequests().catch(function(err){console.error("HEVAE overview requests load failed",err)});
  }
  function authErrorMessage(err){
    var code=err&&err.message||err&&err.code||"";
    if(code==="auth_invalid")return "E-mail ou mot de passe incorrect.";
    if(code==="auth_unconfirmed")return "Cette adresse e-mail n’est pas encore confirmée dans Supabase.";
    if(code==="auth_rate_limit")return "Trop de tentatives. Attendez un moment puis réessayez.";
    if(code==="not_authorized")return "La connexion fonctionne, mais ce compte n’est pas autorisé au back-office.";
    if(code==="no_session")return "La session Supabase n’a pas pu être créée. Réessayez.";
    if(code==="staff_query_failed" || /permission denied|row-level security|42501/i.test(code))return "Supabase refuse la vérification du compte conseiller (RLS/permissions).";
    return "Erreur de vérification du compte : "+(code||"erreur inconnue")+".";
  }
  qs("#adminLoginForm").addEventListener("submit",function(e){
    e.preventDefault();
    var email=qs("#adminEmail").value.trim(),password=qs("#adminPassword").value,btn=e.currentTarget.querySelector("button[type=submit]");
    btn.disabled=true;
    setStatus("adminLoginStatus","loading","Connexion…");
    currentStaff=null;
    supabase.auth.signInWithPassword({email:email,password:password})
      .then(function(r){
        if(r.error){
          var authErr=r.error,m=authErr.message||"";
          if(/invalid login credentials/i.test(m))throw new Error("auth_invalid");
          if(/email not confirmed/i.test(m))throw new Error("auth_unconfirmed");
          if(/rate limit/i.test(m)||authErr.status===429)throw new Error("auth_rate_limit");
          throw authErr;
        }
        if(!r.data||!r.data.user)throw new Error("no_session");
        currentStaff={user:r.data.user};
        return checkStaff();
      })
      .then(function(profile){
        hideStatus("adminLoginStatus");
        bootAdminData();
      })
      .catch(function(err){
        console.error("HEVAE admin login/authorization error",{error:err,message:err&&err.message,code:err&&err.code,details:err&&err.details,hint:err&&err.hint});
        showAuth();
        setStatus("adminLoginStatus","error",authErrorMessage(err));
      })
      .finally(function(){btn.disabled=false});
  });
  supabase.auth.getSession().then(function(r){
    if(r.data&&r.data.session&&r.data.session.user){
      currentStaff={user:r.data.session.user};
      checkStaff().then(function(){hideStatus("adminLoginStatus");bootAdminData()}).catch(function(err){console.error("HEVAE existing-session authorization failed",err);showAuth();setStatus("adminLoginStatus","error",authErrorMessage(err));});
    }
  }).catch(function(err){console.error("HEVAE getSession failed",err)});
  supabase.auth.onAuthStateChange(function(event,session){
    if(event==="SIGNED_OUT"){currentStaff=null;currentStudentId=null;currentTicketId=null;students=[];tickets=[];showAuth()}
    else if(event==="SIGNED_IN"&&session&&session.user&&!currentStaff){
      currentStaff={user:session.user};
      checkStaff().then(function(){hideStatus("adminLoginStatus");bootAdminData()}).catch(function(err){console.error("HEVAE auth-state authorization failed",err);showAuth();setStatus("adminLoginStatus","error",authErrorMessage(err));});
    }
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






/* ============================================================
   HEVAE_V7_7_3_ASSIGNMENT_CARD
   Carte statique + rendu contrôlé du conseiller référent.
   ============================================================ */

function hevaeV772IsAdmin(){
  var role="";

  if(currentStaff){
    if(currentStaff.profile && currentStaff.profile.role){
      role=currentStaff.profile.role;
    }else if(currentStaff.role){
      role=currentStaff.role;
    }
  }

  return role==="admin";
}

function hevaeV773RenderAssignment(student){
  var host=qs("#v772AssignmentHost");
  var body=qs("#v772AssignmentBody");

  if(!host || !body || !student || !currentStaff){
    return Promise.resolve();
  }

  body.innerHTML=
    '<div class="admin-empty small">'+
      '<i class="fa-solid fa-circle-notch fa-spin"></i>'+
      '<p>Chargement…</p>'+
    '</div>';

  return supabase
    .from("dossiers")
    .select("advisor_id,conseiller")
    .eq("user_id",student.user_id)
    .maybeSingle()
    .then(function(dossierRs){
      if(dossierRs.error)throw dossierRs.error;

      var dossier=dossierRs.data;

      if(!dossier){
        body.innerHTML=
          '<div class="v772-assignment-empty">'+
            '<i class="fa-regular fa-folder-open"></i>'+
            '<div>'+
              '<strong>Aucun dossier</strong>'+
              '<p>Ce dossier ne possède pas encore de conseiller référent.</p>'+
            '</div>'+
          '</div>';

        return;
      }

            if(!hevaeV772IsAdmin()){
        body.innerHTML=
          '<div class="v772-assignment-readonly">'+
            '<span class="v772-assignment-avatar">'+
              '<i class="fa-solid fa-user-tie"></i>'+
            '</span>'+
            '<div>'+
              '<small>Conseiller actuellement affecté</small>'+
              '<strong>'+esc(dossier.conseiller||"Non assigné")+'</strong>'+
            '</div>'+
          '</div>';

        return;
      }

      return supabase
        .from("hevae_staff")
        .select("user_id,display_name,role,active")
        .eq("role","advisor")
        .eq("active",true)
        .order("display_name",{ascending:true})
        .then(function(staffRs){
          if(staffRs.error)throw staffRs.error;

          var advisors=staffRs.data||[];
          var options='<option value="">Non assigné</option>';

          advisors.forEach(function(a){
            options+=
              '<option value="'+esc(a.user_id)+'"'+
              (a.user_id===dossier.advisor_id?' selected':'')+
              '>'+esc(a.display_name||"Conseiller HEVAE")+
              '</option>';
          });

          body.innerHTML=
            '<div class="v772-assignment-form">'+
              '<label for="v772AdvisorSelect">Conseiller responsable</label>'+
              '<div class="v772-assignment-controls">'+
                '<select id="v772AdvisorSelect" class="admin-select">'+
                  options+
                '</select>'+
                '<button id="v772SaveAssignment" type="button" class="admin-primary">'+
                  '<i class="fa-solid fa-floppy-disk"></i>'+
                  '<span>Enregistrer</span>'+
                '</button>'+
              '</div>'+
              '<p id="v772AssignmentStatus" class="v772-assignment-status" aria-live="polite"></p>'+
            '</div>';

          qs("#v772SaveAssignment").addEventListener("click",function(){
            var btn=qs("#v772SaveAssignment");
            var select=qs("#v772AdvisorSelect");
            var status=qs("#v772AssignmentStatus");

            if(!hevaeV772IsAdmin()){
              status.textContent="Seul un administrateur peut modifier l’affectation.";
              status.className="v772-assignment-status error";
              return;
            }

            var advisorId=select.value||null;

            btn.disabled=true;
            status.textContent="Enregistrement…";
            status.className="v772-assignment-status loading";

            supabase.rpc("assign_student_to_advisor",{
              p_user_id:student.user_id,
              p_advisor_id:advisorId
            }).then(function(r){
              if(r.error)throw r.error;

              status.textContent=advisorId
                ?"Étudiant affecté au conseiller."
                :"Affectation retirée.";

              status.className="v772-assignment-status success";

              return hevaeV773RenderAssignment(student);
            }).catch(function(err){
              console.error("HEVAE assignment save failed",err);

              status.textContent=
                "Impossible d’enregistrer l’affectation.";
              status.className="v772-assignment-status error";
            }).finally(function(){
              btn.disabled=false;
            });
          });
        });
    })
    .catch(function(err){
      console.error("HEVAE V7.7.3 assignment card failed",err);

      body.innerHTML=
        '<div class="admin-error">'+
          '<i class="fa-solid fa-triangle-exclamation"></i>'+
          '<div>'+
            '<strong>Affectation indisponible.</strong>'+
            '<p>Impossible de charger le conseiller référent.</p>'+
          '</div>'+
        '</div>';
    });
}

/* ============================================================
   FIN HEVAE_V7_7_3_ASSIGNMENT_CARD
   ============================================================ */



/* HEVAE_V7_8_1_START */
/* HEVAE V7.8.1 - File des dossiers */

var hevaeV781Filter="all";
var hevaeV781AssignmentMap={};

function hevaeV781Role(){
  return String(
    (currentStaff&&currentStaff.role) ||
    (currentStaff&&currentStaff.user&&currentStaff.user.role) ||
    ""
  ).toLowerCase();
}

function hevaeV781IsAdmin(){
  return hevaeV781Role()==="admin";
}

function hevaeV781SyncToolbar(){
  var host=qs("#v781StudentQueue");
  if(!host)return;

  qsa("[data-v781-filter]",host).forEach(function(btn){
    btn.classList.toggle(
      "is-active",
      btn.getAttribute("data-v781-filter")===hevaeV781Filter
    );
  });
}

function hevaeV781InjectToolbar(){
  var list=qs("#studentsList");
  if(!list||qs("#v781StudentQueue"))return;

  var buttons=hevaeV781IsAdmin()
    ? '<button type="button" class="v781-queue-btn is-active" data-v781-filter="all">Tous</button>'+
      '<button type="button" class="v781-queue-btn" data-v781-filter="assigned">Affectes</button>'+
      '<button type="button" class="v781-queue-btn" data-v781-filter="unassigned">Non affectes</button>'
    : '<button type="button" class="v781-queue-btn is-active" data-v781-filter="mine">Mes etudiants</button>';

  list.insertAdjacentHTML(
    "beforebegin",
    '<section id="v781StudentQueue" class="v781-student-queue" role="button" tabindex="0" aria-label="Ouvrir la file des dossiers">'+
      '<div class="v781-queue-copy">'+
        '<strong>File des dossiers</strong>'+
        '<span>Filtrez rapidement les etudiants selon leur prise en charge.</span>'+
      '</div>'+
      '<button type="button" class="v781-queue-open" data-admin-view="students" data-admin-action="queue" data-v781-action="open-queue">
  <i class="fa-solid fa-folder-open"></i>
  <span>Ouvrir la file</span>
</button><div class="v781-queue-actions" role="group" aria-label="Filtrer les dossiers">'+
        buttons+
      '</div>'+
    '</section>'
  );

  qsa("[data-v781-filter]","#v781StudentQueue").forEach(function(btn){
    btn.addEventListener("click",function(){
      hevaeV781Filter=btn.getAttribute("data-v781-filter")||"all";
      hevaeV781SyncToolbar();
      hevaeV781ApplyFilter();
    });
  });
}

function hevaeV781EnsureAssignments(){
  return supabase
    .from("dossiers")
    .select("user_id,advisor_id")
    .then(function(r){
      if(r.error){
        console.warn("HEVAE V7.8.1 assignments unavailable",r.error);
        hevaeV781AssignmentMap={};
        return [];
      }

      hevaeV781AssignmentMap={};

      (r.data||[]).forEach(function(row){
        if(row&&row.user_id){
          hevaeV781AssignmentMap[row.user_id]=row.advisor_id||null;
        }
      });

      return r.data||[];
    });
}

var hevaeV781OriginalRenderStudents=renderStudents;

function hevaeV781ApplyFilter(){
  var originalStudents=students;

  if(hevaeV781Filter!=="all"){
    students=originalStudents.filter(function(s){
      var assignedAdvisor=hevaeV781AssignmentMap[s.user_id]||null;

      if(hevaeV781Filter==="assigned"){
        return !!assignedAdvisor;
      }

      if(hevaeV781Filter==="unassigned"){
        return !assignedAdvisor;
      }

      if(hevaeV781Filter==="mine"){
        var staffId=currentStaff&&currentStaff.user
          ? currentStaff.user.id
          : null;

        return !!staffId&&assignedAdvisor===staffId;
      }

      return true;
    });
  }

  hevaeV781OriginalRenderStudents();

  students=originalStudents;
}

renderStudents=function(){
  hevaeV781InjectToolbar();
  hevaeV781SyncToolbar();
  hevaeV781ApplyFilter();
};

var hevaeV781OriginalLoadStudents=loadStudents;

loadStudents=function(){
  return hevaeV781OriginalLoadStudents().then(function(rows){
    hevaeV781InjectToolbar();

    return hevaeV781EnsureAssignments().then(function(){
      hevaeV781SyncToolbar();
      hevaeV781ApplyFilter();
      return rows;
    });
  });
};

document.addEventListener("click",function(e){
  var target=e.target&&e.target.closest
    ? e.target.closest("#v772SaveAssignment")
    : null;

  if(!target)return;

  setTimeout(function(){
    hevaeV781EnsureAssignments().then(function(){
      hevaeV781SyncToolbar();
      hevaeV781ApplyFilter();
    });
  },700);
});

hevaeV781InjectToolbar();
hevaeV781SyncToolbar();




/* HEVAE_V7_8_1_OPEN */

document.addEventListener("click",function(e){
  var btn=e.target.closest("[data-v781-open]");
  if(!btn)return;

  e.preventDefault();

  var nav=qs('[data-admin-view="students"]');

  if(nav){
    nav.click();
  }
});

/* HEVAE_V7_8_1_OPEN_END */
/* HEVAE_V7_8_1_QUEUE_OPEN_V2 */

function hevaeV781CreateQueuePanel(queue){
  if(!queue)return null;

  var existing=qs("#v781QueuePanel");

  if(existing)return existing;

  var panel=document.createElement("div");

  panel.id="v781QueuePanel";
  panel.className="v781-queue-panel";
  panel.hidden=true;

  panel.innerHTML=
    '<div class="v781-queue-panel-head">'+
      '<div>'+
        '<span class="admin-eyebrow">FILE ACTIVE</span>'+
        '<strong>Gestion des dossiers</strong>'+
        '<p>Utilisez les filtres pour afficher les dossiers selon leur prise en charge.</p>'+
      '</div>'+
      '<button type="button" class="v781-queue-close" data-v781-close>'+
        '<i class="fa-solid fa-xmark"></i>'+
        '<span>Fermer</span>'+
      '</button>'+
    '</div>'+
    '<div class="v781-queue-stats">'+
      '<div class="v781-queue-stat">'+
        '<small>Total</small>'+
        '<strong id="v781QueueTotal">0</strong>'+
      '</div>'+
      '<div class="v781-queue-stat">'+
        '<small>Affectes</small>'+
        '<strong id="v781QueueAssigned">0</strong>'+
      '</div>'+
      '<div class="v781-queue-stat">'+
        '<small>Non affectes</small>'+
        '<strong id="v781QueueUnassigned">0</strong>'+
      '</div>'+
    '</div>'+
    '<div class="v781-queue-panel-actions">'+
      '<button type="button" class="v781-queue-btn" data-v781-filter="all">Tous</button>'+
      '<button type="button" class="v781-queue-btn" data-v781-filter="assigned">Affectes</button>'+
      '<button type="button" class="v781-queue-btn" data-v781-filter="unassigned">Non affectes</button>'+
      '<button type="button" class="v781-queue-btn" data-v781-filter="mine">Mes etudiants</button>'+
    '</div>';

  queue.insertAdjacentElement("afterend",panel);

  return panel;
}

function hevaeV781UpdateQueueStats(){
  var panel=qs("#v781QueuePanel");

  if(!panel)return;

  var total=students.length;
  var assigned=0;
  var unassigned=0;

  students.forEach(function(s){
    if(hevaeV781AssignmentMap[s.user_id]){
      assigned++;
    }else{
      unassigned++;
    }
  });

  var totalEl=qs("#v781QueueTotal");
  var assignedEl=qs("#v781QueueAssigned");
  var unassignedEl=qs("#v781QueueUnassigned");

  if(totalEl)totalEl.textContent=total;
  if(assignedEl)assignedEl.textContent=assigned;
  if(unassignedEl)unassignedEl.textContent=unassigned;
}

function hevaeV781SetQueueOpen(open){
  var queue=qs("#v781StudentQueue");

  if(!queue)return;

  var panel=hevaeV781CreateQueuePanel(queue);

  if(!panel)return;

  panel.hidden=!open;
  queue.classList.toggle("is-open",open);

  if(open){
    hevaeV781UpdateQueueStats();
    queue.setAttribute("aria-expanded","true");
  }else{
    queue.setAttribute("aria-expanded","false");
  }
}

document.addEventListener("click",function(e){

  var queue=e.target&&e.target.closest
    ? e.target.closest("#v781StudentQueue")
    : null;

  if(!queue)return;

  var filter=e.target.closest("[data-v781-filter]");

  if(filter){
    return;
  }

  var close=e.target.closest("[data-v781-close]");

  if(close){
    hevaeV781SetQueueOpen(false);
    return;
  }

  e.preventDefault();

  var panel=qs("#v781QueuePanel");

  hevaeV781SetQueueOpen(!panel||panel.hidden);

},true);

document.addEventListener("keydown",function(e){

  var queue=e.target&&e.target.closest
    ? e.target.closest("#v781StudentQueue")
    : null;

  if(!queue)return;

  if(e.key==="Enter"||e.key===" "){
    e.preventDefault();

    var panel=qs("#v781QueuePanel");

    hevaeV781SetQueueOpen(!panel||panel.hidden);
  }
},true);

/* HEVAE_V7_8_1_QUEUE_OPEN_V2_END */
/* HEVAE_V7_8_1_END */
})();
