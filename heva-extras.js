
(function(){
  "use strict";
  var qs=function(s,r){return (r||document).querySelector(s)};
  var qsa=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};

  var header=qs("#siteHeader"), backTop=qs("#backTop"), progress=qs("#scrollProgress");
  function onScroll(){
    if(header) header.classList.toggle("scrolled", window.scrollY>8);
    if(backTop) backTop.classList.toggle("show", window.scrollY>650);
    if(progress){
      var max=document.documentElement.scrollHeight-window.innerHeight;
      progress.style.transform="scaleX("+(max>0?Math.min(1,window.scrollY/max):0)+")";
    }
  }
  window.addEventListener("scroll",onScroll,{passive:true}); onScroll();

  var menuBtn=qs("#menuBtn"), panel=qs("#mobilePanel"),menuPreviousFocus=null;
  function setMenuState(open){
    if(!panel||!menuBtn)return;
    panel.classList.toggle("open",!!open);
    panel.setAttribute("aria-hidden",String(!open));
    menuBtn.setAttribute("aria-expanded",String(!!open));
    menuBtn.setAttribute("aria-label",open?"Fermer le menu":"Ouvrir le menu");
    menuBtn.innerHTML=open?'<i class="fa-solid fa-xmark"></i>':'<i class="fa-solid fa-bars"></i>';
    document.body.classList.toggle("menu-open",!!open);
    if(open){
      menuPreviousFocus=document.activeElement;
      var first=panel.querySelector("a,button");
      if(first)first.focus();
    }else if(menuPreviousFocus&&typeof menuPreviousFocus.focus==="function"){
      try{menuPreviousFocus.focus()}catch(e){}
    }
  }
  function closeMenu(){setMenuState(false)}
  if(menuBtn&&panel){
    panel.setAttribute("aria-hidden","true");
    menuBtn.addEventListener("click",function(){setMenuState(!panel.classList.contains("open"))});
    panel.querySelectorAll("a").forEach(function(a){a.addEventListener("click",closeMenu)});
    document.addEventListener("keydown",function(e){
      if(e.key==="Escape"&&panel.classList.contains("open")){e.preventDefault();closeMenu();return;}
      if(e.key!=="Tab"||!panel.classList.contains("open"))return;
      var focusables=qsa("a,button",panel).filter(function(el){return !el.disabled&&el.offsetParent!==null;});
      if(!focusables.length)return;
      var first=focusables[0],last=focusables[focusables.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    });
  }
  if(backTop) backTop.addEventListener("click",function(){window.scrollTo({top:0,behavior:"smooth"})});

  qsa('a[href^="#"]').forEach(function(a){
    a.addEventListener("click",function(e){
      var hash=a.getAttribute("href"); if(!hash||hash==="#") return;
      var target;
      try{target=document.querySelector(hash)}catch(err){target=null}
      if(target){
        e.preventDefault();
        var offset=window.innerWidth<1020?92:100;
        window.scrollTo({top:Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset),behavior:"smooth"});
        try{history.replaceState(null,"",hash)}catch(err){}
      }
    });
  });

  var reveals=qsa(".reveal");
  if("IntersectionObserver" in window){
    var io=new IntersectionObserver(function(entries,observer){
      entries.forEach(function(entry){if(entry.isIntersecting){entry.target.classList.add("is-visible");observer.unobserve(entry.target)}})
    },{threshold:.08});
    reveals.forEach(function(el){io.observe(el)});
  }else reveals.forEach(function(el){el.classList.add("is-visible")});


  // Keep the public navigation aligned with the section currently in view.
  var navAnchors=qsa('.desktop-nav a[href^="#"]');
  var navSections=navAnchors.map(function(a){return document.querySelector(a.getAttribute("href"));}).filter(Boolean);
  if("IntersectionObserver" in window && navSections.length){
    var sectionObserver=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(!entry.isIntersecting)return;
        navAnchors.forEach(function(a){
          var active=a.getAttribute("href")==="#"+entry.target.id;
          a.classList.toggle("is-current",active);
          if(active)a.setAttribute("aria-current","location"); else a.removeAttribute("aria-current");
        });
      });
    },{rootMargin:"-35% 0px -55% 0px",threshold:0});
    navSections.forEach(function(section){sectionObserver.observe(section);});
  }

  qsa(".faq-item").forEach(function(item){
    var trigger=qs(".faq-trigger",item);
    if(!trigger) return;
    trigger.addEventListener("click",function(){
      var open=item.classList.contains("open");
      qsa(".faq-item.open").forEach(function(other){
        if(other!==item){other.classList.remove("open");var t=qs(".faq-trigger",other);if(t)t.setAttribute("aria-expanded","false")}
      });
      item.classList.toggle("open",!open);
      trigger.setAttribute("aria-expanded",String(!open));
    });
  });

  // MMD logo is referenced directly in HTML so it stays visible even if JS is delayed.

  var form=qs("#contactForm"), status=qs("#formStatus"), requestType=qs("#requestType");
  function syncPublicLeadType(){
    if(!requestType)return;
    var tourism=requestType.value==="tourism";
    qsa(".study-field",form).forEach(function(el){el.hidden=tourism; var input=el.querySelector("select,input"); if(input)input.required=!tourism;});
    qsa(".tourism-field",form).forEach(function(el){el.hidden=!tourism; var input=el.querySelector("select,input"); if(input)input.required=tourism && input.id==="tourismService";});
    var cityField=qs("#cityField"); if(cityField)cityField.hidden=tourism;
    if(qs("#tourismDestination"))qs("#tourismDestination").required=false;
    var message=qs("#message"),submit=qs("#contactSubmitBtn");
    if(message)message.placeholder=tourism?"Ex. Nous souhaitons organiser un séjour de découverte en famille.":"Ex. Je souhaite étudier la médecine après mon BAC.";
    if(submit)submit.innerHTML=tourism?'Envoyer ma demande tourisme sur WhatsApp <i class="fa-brands fa-whatsapp"></i>':'Envoyer ma demande sur WhatsApp <i class="fa-brands fa-whatsapp"></i>';
    var title=qs(".lead-form .form-head strong"); if(title)title.textContent=tourism?"Demande tourisme":"Pré-orientation";
    var note=qs(".lead-form .form-head small"); if(note)note.textContent=tourism?"2 minutes · premier échange":"2 minutes · sans engagement";
  }
  if(form){
    if(requestType)requestType.addEventListener("change",syncPublicLeadType);
    syncPublicLeadType();
    form.addEventListener("submit",function(e){
      e.preventDefault();
      var first=qs("#firstName").value.trim(), last=qs("#lastName").value.trim(), type=(requestType&&requestType.value)||"study";
      var phone=qs("#whatsapp").value.trim(), level=qs("#level").value, field=qs("#field").value;
      var city=qs("#city").value || "Je ne sais pas encore", message=qs("#message").value.trim();
      var tourismDestination=(qs("#tourismDestination")&&qs("#tourismDestination").value.trim())||"", tourismService=(qs("#tourismService")&&qs("#tourismService").value)||"";
      if(!first||!last||!phone||(type==="study"&&(!level||!field))||(type==="tourism"&&!tourismService)){
        if(status){status.hidden=false;status.style.background="#fff0f0";status.style.color="#a33838";status.textContent="Veuillez compléter les champs obligatoires avant l'envoi."}
        return;
      }
      var body=type==="tourism"?
        "Bonjour HEVAE,\n\nJe souhaite me renseigner sur une offre tourisme / voyage.\n\nPrénom : "+first+"\nNom : "+last+"\nWhatsApp : "+phone+"\nType de projet : "+tourismService+"\nDestination / zone : "+(tourismDestination||"À préciser")+"\n"+(message?"Projet / question : "+message+"\n":"")+"\nMerci de m'indiquer les prochaines possibilités." :
        "Bonjour HEVAE,\n\nJe souhaite démarrer mon projet d'études.\n\nPrénom : "+first+"\nNom : "+last+"\nWhatsApp : "+phone+"\nNiveau : "+level+"\nFilière : "+field+"\nDestination : "+city+"\n"+(message?"Projet / question : "+message+"\n":"")+"\nMerci de m'indiquer les prochaines étapes.";
      var url="https://wa.me/22368818082?text="+encodeURIComponent(body);
      if(status){status.hidden=false;status.style.background="#e7f7ee";status.style.color="#247245";status.textContent="Votre message est prêt. WhatsApp va s'ouvrir."}
      window.open(url,"_blank","noopener");
    });
  }

  /* V5.3 — restrained interaction layer */
  var motionReduced=window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Automatic stagger for repeated cards — no markup changes required.
  if(!motionReduced){
    [".journey-grid", ".service-grid", ".city-grid", ".checklist", ".pricing-features", ".opportunity-grid", ".guide-grid", ".support-grid"].forEach(function(groupSel){
      qsa(groupSel).forEach(function(group){
        qsa(":scope > .reveal",group).forEach(function(el,i){
          if(!el.style.getPropertyValue("--stagger")) el.style.setProperty("--stagger",(Math.min(i,5)*70)+"ms");
          el.style.transitionDelay="var(--stagger)";
        });
      });
    });
  }

  // Premium pointer spotlight on larger cards.
  if(!motionReduced && window.matchMedia && window.matchMedia("(pointer:fine)").matches){
    var spotlight=qsa(".journey-card,.service-card,.city-card,.info-card,.price-box,.pricing-features>div,.partner-card,.structure-card,.faq-item,.lead-form,.trust-grid>div,.platform-pill,.metric-card,.panel,.overview-action,.overview-status");
    spotlight.forEach(function(el){
      el.addEventListener("pointermove",function(e){
        var r=el.getBoundingClientRect();
        el.style.setProperty("--mx",Math.round(((e.clientX-r.left)/r.width)*100)+"%");
        el.style.setProperty("--my",Math.round(((e.clientY-r.top)/r.height)*100)+"%");
      });
      el.addEventListener("pointerleave",function(){el.style.removeProperty("--mx");el.style.removeProperty("--my")});
    });
  }

  // Small parallax on photo backdrops. Uses CSS variables so content never moves.
  if(!motionReduced){
    var photoSections=qsa(".hero-section,.section-blue,.partner-section");
    var ticking=false;
    function updateParallax(){
      var sy=window.scrollY||0;
      photoSections.forEach(function(section){
        var rect=section.getBoundingClientRect();
        if(rect.bottom<0 || rect.top>window.innerHeight) return;
        var center=rect.top+rect.height/2-window.innerHeight/2;
        var shift=Math.max(-18,Math.min(18,center*-0.035));
        section.style.setProperty("--parallax-y",shift.toFixed(1)+"px");
      });
      ticking=false;
    }
    window.addEventListener("scroll",function(){
      if(!ticking){ticking=true;window.requestAnimationFrame(updateParallax)}
    },{passive:true});
    updateParallax();
  }

  // Subtle magnetic pull for primary CTAs on desktop.
  if(!motionReduced && window.matchMedia && window.matchMedia("(pointer:fine)").matches){
    qsa(".btn-primary,.btn-dark,.btn-white").forEach(function(btn){
      btn.addEventListener("pointermove",function(e){
        var r=btn.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
        btn.style.transform="translate("+(dx/r.width*3.5).toFixed(2)+"px,"+(dy/r.height*3.5-1.5).toFixed(2)+"px)";
      });
      btn.addEventListener("pointerleave",function(){btn.style.removeProperty("transform")});
    });
  }

  /* V6.9 — restrained 3D tilt on desktop cards + touch feedback on mobile */
  if(!motionReduced){
    var tiltSelectors=[".journey-card",".service-card",".tourism-card",".team-card",".entity-fact",".quick-action"];
    var finePointer=window.matchMedia && window.matchMedia("(pointer:fine)").matches;
    if(finePointer){
      qsa(tiltSelectors.join(",")).forEach(function(card){
        card.addEventListener("pointermove",function(e){
          var r=card.getBoundingClientRect();
          var px=(e.clientX-r.left)/r.width-.5;
          var py=(e.clientY-r.top)/r.height-.5;
          card.style.transform="perspective(900px) rotateX("+(-py*2.4).toFixed(2)+"deg) rotateY("+(px*2.8).toFixed(2)+"deg) translateY(-4px)";
        });
        card.addEventListener("pointerleave",function(){card.style.removeProperty("transform")});
      });

      var heroSection=qs(".hero-section"), heroVisual=qs(".hero-section .partner-visual"), heroPhoto=qs(".hero-photo-bg img");
      if(heroSection){
        heroSection.addEventListener("pointermove",function(e){
          var r=heroSection.getBoundingClientRect(),px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
          if(heroVisual)heroVisual.style.transform="translate3d("+(px*10).toFixed(1)+"px,"+(py*7).toFixed(1)+"px,0)";
          if(heroPhoto)heroPhoto.style.transform="translate3d("+(px*-8).toFixed(1)+"px,"+(py*-5).toFixed(1)+"px,0) scale(1.045)";
        });
        heroSection.addEventListener("pointerleave",function(){if(heroVisual)heroVisual.style.removeProperty("transform");if(heroPhoto)heroPhoto.style.removeProperty("transform")});
      }
    }else{
      qsa(tiltSelectors.join(",")).forEach(function(card){
        card.addEventListener("pointerdown",function(){card.classList.add("is-touching")},{passive:true});
        card.addEventListener("pointerup",function(){card.classList.remove("is-touching")},{passive:true});
        card.addEventListener("pointercancel",function(){card.classList.remove("is-touching")},{passive:true});
      });
    }
  }


  /* V6.7 — public experience layer */
  var heroModes=qsa('.hero-mode');
  var heroContent=qs('.hero-content');
  var heroTitle=qs('#heroTitle'), heroLead=qs('#heroLead'), heroEyebrow=qs('#heroEyebrow'), heroPrimary=qs('#heroPrimaryCta'), heroSecondary=qs('#heroSecondaryCta'), heroMeta=qs('#heroMeta');
  var heroCopy={
    study:{
      eyebrow:'Mali → Russie · de l’orientation à l’installation',
      title:'Étudier en Russie.<br><em>Un parcours clair,</em> de l’orientation à l’arrivée.',
      lead:'HEVAE ML vous accompagne depuis Bamako : choix de la filière et de la ville, constitution du dossier, admission, visa, préparation du départ et premiers repères sur place. Un conseiller à votre écoute, une feuille de route claire et un espace en ligne pour suivre chaque étape.',
      primary:'Construire mon dossier <i class="fa-solid fa-arrow-right"></i>',
      secondary:'<i class="fa-regular fa-circle-play"></i> Voir comment ça marche',
      secondaryHref:'#parcours',
      meta:['Un conseiller dédié','Une feuille de route en 9 étapes','Un espace de suivi en ligne']
    },
    tourism:{
      eyebrow:'Mali · tourisme & voyage · projet sur mesure',
      title:'Votre prochain voyage.<br><em>Une organisation</em> pensée avec vous.',
      lead:'Destination, dates, budget, rythme, besoins pratiques : HEVAE vous aide à structurer votre projet de voyage ou de séjour et à le mettre en relation avec les bons interlocuteurs, avec un suivi simple et un contact direct.',
      primary:'Parler de mon voyage <i class="fa-solid fa-arrow-right"></i>',
      secondary:'<i class="fa-solid fa-earth-africa"></i> Découvrir l’offre tourisme',
      secondaryHref:'#tourisme',
      meta:['Une demande bien cadrée','Des options à comparer','Un contact direct']
    }
  };
  function setHeroMode(mode,initial){
    var data=heroCopy[mode]||heroCopy.study;
    heroModes.forEach(function(btn){var active=btn.getAttribute('data-mode')===mode;btn.classList.toggle('active',active);btn.setAttribute('aria-selected',String(active));});
    if(!heroTitle||!heroLead||!heroEyebrow||!heroPrimary||!heroSecondary||!heroMeta) return;
    if(!initial && heroContent){heroContent.classList.add('mode-changing');setTimeout(function(){heroContent.classList.remove('mode-changing')},220)}
    heroEyebrow.innerHTML='<span class="status-dot"></span> '+data.eyebrow;
    heroTitle.innerHTML=data.title;
    heroLead.textContent=data.lead;
    heroPrimary.innerHTML=data.primary;
    heroSecondary.innerHTML=data.secondary;
    heroSecondary.setAttribute('href',data.secondaryHref);
    qsa('span',heroMeta).forEach(function(el,i){if(data.meta[i])el.innerHTML='<i class="fa-solid fa-check"></i> '+data.meta[i]});
    if(requestType){requestType.value=mode;syncPublicLeadType();}
  }
  if(heroModes.length){
    heroModes.forEach(function(btn){
      btn.addEventListener('click',function(){
        var mode=btn.getAttribute('data-mode')||'study';
        setHeroMode(mode,false);
        try{sessionStorage.setItem('hevae_public_mode',mode)}catch(e){}
      });
    });
    var rememberedMode;
    try{rememberedMode=sessionStorage.getItem('hevae_public_mode')}catch(e){rememberedMode=null}
    setHeroMode(rememberedMode==='tourism'||rememberedMode==='study'?rememberedMode:(requestType&&requestType.value)||'study',true);
  }

  var journeyCards=qsa('.journey-interactive .journey-card'), inspector=qs('#journeyInspector'), inspectorStep=qs('#journeyInspectorStep'), inspectorTitle=qs('#journeyInspectorTitle'), inspectorText=qs('#journeyInspectorText'), inspectorTag=qs('#journeyInspectorTag');
  function activateJourney(card){
    if(!card||!inspector) return;
    journeyCards.forEach(function(c){c.classList.toggle('is-active',c===card)});
    var title=qs('h3',card), textEl=qs('p',card), tagEl=card.querySelector(':scope > span'), num=qs('.journey-number',card);
    if(inspectorStep&&num) inspectorStep.textContent=num.textContent.trim();
    if(inspectorTitle&&title) inspectorTitle.textContent=title.textContent.trim();
    if(inspectorText&&textEl) inspectorText.textContent=textEl.textContent.trim();
    if(inspectorTag&&tagEl) inspectorTag.textContent=tagEl.textContent.trim();
  }
  journeyCards.forEach(function(card){
    card.addEventListener('click',function(){activateJourney(card)});
    card.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();activateJourney(card)}});
  });
  if(journeyCards.length) activateJourney(journeyCards[0]);

  /* Make the hero secondary CTA resilient after mode changes. */
  if(heroSecondary){
    heroSecondary.addEventListener('click',function(e){
      var href=heroSecondary.getAttribute('href');
      if(!href || href.charAt(0)!=='#') return;
      var target=document.querySelector(href);
      if(target){e.preventDefault();var offset=window.innerWidth<1020?92:100;window.scrollTo({top:Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset),behavior:'smooth'});try{history.replaceState(null,'',href)}catch(err){}}
    });
  }

  // Keep direct hash navigation stable when users arrive from another page.
  if(location.hash){
    setTimeout(function(){var target=null;try{target=document.querySelector(location.hash)}catch(e){}if(target)target.setAttribute('tabindex','-1')},0);
  }

})();
