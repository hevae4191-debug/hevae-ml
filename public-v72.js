(function(){
  'use strict';
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine=window.matchMedia&&window.matchMedia('(pointer:fine)').matches;

  function qs(s,r){return (r||document).querySelector(s)}
  function qsa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}

  /* Active navigation: visual feedback based on the section currently viewed. */
  var navLinks=qsa('.desktop-nav a[href^="#"]');
  var sections=qsa('main section[id]');
  if('IntersectionObserver' in window && navLinks.length && sections.length){
    var linkMap={};
    navLinks.forEach(function(link){linkMap[link.getAttribute('href').slice(1)]=link});
    var observer=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(!entry.isIntersecting) return;
        navLinks.forEach(function(link){link.classList.remove('is-current')});
        var link=linkMap[entry.target.id];
        if(link) link.classList.add('is-current');
      });
    },{rootMargin:'-28% 0px -58% 0px',threshold:0});
    sections.forEach(function(section){observer.observe(section)});
  }

  /* Refined desktop pointer depth: one composition, not a collection of random effects. */
  if(!reduced && fine){
    var hero=qs('.hero-section');
    var photo=qs('.hero-photo-bg img');
    var portal=qs('.portal-window');
    var actions=qsa('.quick-action');
    var frame=0;
    if(hero){
      hero.addEventListener('pointermove',function(e){
        if(frame) return;
        frame=requestAnimationFrame(function(){
          frame=0;
          var r=hero.getBoundingClientRect();
          var x=(e.clientX-r.left)/r.width-.5;
          var y=(e.clientY-r.top)/r.height-.5;
          if(photo) photo.style.transform='translate3d('+(x*-8).toFixed(1)+'px,'+(y*-5).toFixed(1)+'px,0) scale(1.035)';
          if(portal) portal.style.transform='translate3d('+(x*3).toFixed(1)+'px,'+(y*2.5).toFixed(1)+'px,0)';
        });
      });
      hero.addEventListener('pointerleave',function(){
        if(photo) photo.style.removeProperty('transform');
        if(portal) portal.style.removeProperty('transform');
      });
    }
    actions.forEach(function(el){
      el.addEventListener('pointermove',function(e){
        var r=el.getBoundingClientRect();
        el.style.setProperty('--v72-x',Math.round((e.clientX-r.left)/r.width*100)+'%');
        el.style.setProperty('--v72-y',Math.round((e.clientY-r.top)/r.height*100)+'%');
      });
      el.addEventListener('pointerleave',function(){
        el.style.removeProperty('--v72-x');
        el.style.removeProperty('--v72-y');
      });
    });
  }

  /* Small reveal cadence for sections that already opt into .reveal. */
  if('IntersectionObserver' in window){
    var reveals=qsa('.reveal:not(.is-visible)');
    var io=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    },{threshold:.12,rootMargin:'0px 0px -8% 0px'});
    reveals.forEach(function(el){io.observe(el)});
  }

  /* Mobile/touch feedback, intentionally very short. */
  if(!reduced && !fine){
    qsa('.btn,.quick-action,.journey-card,.service-card,.tourism-card,.team-card,.city-card').forEach(function(el){
      el.addEventListener('pointerdown',function(){el.classList.add('v71-touch')},{passive:true});
      ['pointerup','pointercancel','pointerleave'].forEach(function(ev){el.addEventListener(ev,function(){el.classList.remove('v71-touch')},{passive:true})});
    });
  }
})();
