(function(){
  'use strict';
  var root=document.documentElement;
  var header=document.getElementById('siteHeader');
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine=window.matchMedia&&window.matchMedia('(pointer:fine)').matches;

  function qs(s,r){return (r||document).querySelector(s)}
  function qsa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}

  /* Header: compact state without layout jumps. */
  function updateHeader(){
    if(!header)return;
    header.classList.toggle('is-compact',window.scrollY>180);
  }
  window.addEventListener('scroll',updateHeader,{passive:true});
  updateHeader();

  /* Gentle pointer spotlight: only on larger interactive blocks. */
  if(!reduced && fine){
    qsa('.service-card,.journey-card,.tourism-card,.team-card,.quick-action,.entity-fact,.pricing-features>div,.info-card,.partner-card,.structure-card').forEach(function(el){
      el.addEventListener('pointermove',function(e){
        var r=el.getBoundingClientRect();
        el.style.setProperty('--v71-x',Math.round((e.clientX-r.left)/r.width*100)+'%');
        el.style.setProperty('--v71-y',Math.round((e.clientY-r.top)/r.height*100)+'%');
      });
      el.addEventListener('pointerleave',function(){el.style.removeProperty('--v71-x');el.style.removeProperty('--v71-y')});
    });
  }

  /* Hero visual depth on desktop; content itself never shifts. */
  if(!reduced && fine){
    var hero=qs('.hero-section');
    var photo=qs('.hero-photo-bg img');
    var portal=qs('.portal-preview');
    var raf=0;
    if(hero){
      hero.addEventListener('pointermove',function(e){
        if(raf)return;
        raf=requestAnimationFrame(function(){
          raf=0;
          var r=hero.getBoundingClientRect();
          var x=(e.clientX-r.left)/r.width-.5;
          var y=(e.clientY-r.top)/r.height-.5;
          if(photo)photo.style.transform='translate3d('+(x*-10).toFixed(1)+'px,'+(y*-6).toFixed(1)+'px,0) scale(1.045)';
          if(portal)portal.style.transform='translate3d('+(x*4).toFixed(1)+'px,'+(y*3).toFixed(1)+'px,0)';
        });
      });
      hero.addEventListener('pointerleave',function(){
        if(photo)photo.style.removeProperty('transform');
        if(portal)portal.style.removeProperty('transform');
      });
    }
  }

  /* Touch feedback is intentionally short and subtle. */
  if(!reduced && !fine){
    qsa('.btn,.quick-action,.journey-card,.service-card,.tourism-card,.team-card').forEach(function(el){
      el.addEventListener('pointerdown',function(){el.classList.add('v71-touch')},{passive:true});
      ['pointerup','pointercancel','pointerleave'].forEach(function(ev){el.addEventListener(ev,function(){el.classList.remove('v71-touch')},{passive:true})});
    });
  }

  /* Make the journey inspector feel like a step selector on mobile too. */
  var cards=qsa('.journey-interactive .journey-card');
  var inspector=qs('#journeyInspector');
  if(cards.length&&inspector){
    cards.forEach(function(card){
      card.addEventListener('mouseenter',function(){
        if(fine && !reduced) inspector.classList.add('hover-preview');
      });
      card.addEventListener('mouseleave',function(){inspector.classList.remove('hover-preview')});
    });
  }

  /* Small accessibility enhancement: mark the loaded document as interactive. */
  root.classList.add('hevae-v71');
})();
