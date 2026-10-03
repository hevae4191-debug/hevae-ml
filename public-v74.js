(function(){
  'use strict';
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine=window.matchMedia&&window.matchMedia('(pointer:fine)').matches;
  var qsa=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
  var qs=function(s,r){return (r||document).querySelector(s);};

  /* Do not animate the MMD logo or its wrapper. The visual motion is kept on media layers. */
  qsa('.mmd-logo,.mmd-logo-wrap').forEach(function(el){
    el.style.removeProperty('transform');
    el.style.removeProperty('filter');
    el.style.removeProperty('animation');
    el.style.removeProperty('transition');
    el.style.removeProperty('will-change');
  });

  /* Advanced reveal cadence, independent from existing .reveal observers. */
  var revealTargets=qsa('main .section-head, main .section-heading, main .quick-action, main .service-card, main .tourism-card, main .city-card, main .team-card, main .testimonial-placeholder, main .journey-card, main .entity-fact, main .partner-card, main .structure-card, main .visa-main, main .visa-aside, main .dashboard-preview, main .lead-form');
  revealTargets.forEach(function(el){el.classList.add('v74-reveal');});
  if(reduce||!('IntersectionObserver' in window)){
    revealTargets.forEach(function(el){el.classList.add('is-visible');});
  }else{
    var ro=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        ro.unobserve(entry.target);
      });
    },{threshold:.11,rootMargin:'0px 0px -8% 0px'});
    revealTargets.forEach(function(el){ro.observe(el);});
  }

  /* Hero mode also changes the image treatment; existing HEVAE hero text logic remains in charge of copy. */
  var hero=qs('.hero-section');
  var heroPhoto=qs('.hero-photo-bg img');
  var modes=qsa('.hero-mode');
  function setHeroVisual(mode){
    if(!hero) return;
    hero.classList.toggle('v74-tourism',mode==='tourism');
    hero.dataset.mode=mode;
    if(heroPhoto){
      heroPhoto.style.opacity='0.82';
      window.setTimeout(function(){heroPhoto.style.opacity='1';},180);
    }
    if(mode==='tourism'){
      hero.style.setProperty('--v74-hero-accent','rgba(38,154,255,.42)');
    }else{
      hero.style.setProperty('--v74-hero-accent','rgba(16,110,245,.38)');
    }
  }
  modes.forEach(function(btn){
    btn.addEventListener('click',function(){setHeroVisual(btn.getAttribute('data-mode')||'study');});
  });
  if(modes.length){
    var active=modes.find(function(m){return m.classList.contains('active');});
    setHeroVisual(active?active.getAttribute('data-mode'):'study');
  }

  /* Desktop: cursor atmosphere + layered parallax. */
  if(!reduce && fine){
    var glow=document.createElement('div');
    glow.className='v74-cursor-glow';
    document.body.appendChild(glow);
    var raf=0;
    var lastX=window.innerWidth/2,lastY=window.innerHeight/2;
    function paint(){
      raf=0;
      glow.style.transform='translate3d('+lastX+'px,'+lastY+'px,0) translate(-50%,-50%)';
    }
    window.addEventListener('pointermove',function(e){
      lastX=e.clientX; lastY=e.clientY;
      document.body.classList.add('v74-pointer-ready');
      if(!raf) raf=requestAnimationFrame(paint);
    },{passive:true});
    window.addEventListener('pointerleave',function(){document.body.classList.remove('v74-pointer-ready');},{passive:true});

    var depthSections=qsa('main section');
    window.addEventListener('scroll',function(){
      var vh=window.innerHeight;
      depthSections.forEach(function(section){
        if(!section.matches('#a-propos,#services,#tourisme,#espace,#visa,#partenaire,#temoignages,#equipe,#contact,#destinations')) return;
        var r=section.getBoundingClientRect();
        if(r.bottom<0||r.top>vh) return;
        var center=(r.top+r.height/2-vh/2)/(vh/2);
        var y=Math.max(-16,Math.min(16,center*-12));
        section.style.setProperty('--v74-bg-y',y.toFixed(2)+'px');
        section.setAttribute('data-v74-depth','true');
      });
    },{passive:true});

    if(hero){
      var moving=0;
      hero.addEventListener('pointermove',function(e){
        var r=hero.getBoundingClientRect();
        var x=(e.clientX-r.left)/r.width-.5;
        var y=(e.clientY-r.top)/r.height-.5;
        if(moving) cancelAnimationFrame(moving);
        moving=requestAnimationFrame(function(){
          moving=0;
          if(heroPhoto) heroPhoto.style.transform='translate3d('+(x*-11).toFixed(1)+'px,'+(y*-8).toFixed(1)+'px,0) scale(1.045)';
          var portal=qs('.portal-window');
          if(portal) portal.style.transform='translate3d('+(x*5).toFixed(1)+'px,'+(y*4).toFixed(1)+'px,0)';
        });
      });
      hero.addEventListener('pointerleave',function(){
        if(heroPhoto) heroPhoto.style.removeProperty('transform');
        var portal=qs('.portal-window');
        if(portal) portal.style.removeProperty('transform');
      });
    }
  }

  /* Touch: short haptic-like visual feedback without desktop motion. */
  if(!reduce && !fine){
    qsa('.btn,.quick-action,.journey-card,.service-card,.tourism-card,.city-card,.team-card').forEach(function(el){
      el.addEventListener('pointerdown',function(){el.style.setProperty('--v74-pressed','1');},{passive:true});
      ['pointerup','pointercancel','pointerleave'].forEach(function(ev){el.addEventListener(ev,function(){el.style.removeProperty('--v74-pressed');},{passive:true});});
    });
  }

  /* Fix the static MMD logo again after any page scripts run. */
  window.setTimeout(function(){
    qsa('.mmd-logo,.mmd-logo-wrap').forEach(function(el){
      el.style.removeProperty('transform');
      el.style.removeProperty('filter');
      el.style.removeProperty('animation');
      el.style.removeProperty('transition');
      el.style.removeProperty('will-change');
    });
  },400);
})();
