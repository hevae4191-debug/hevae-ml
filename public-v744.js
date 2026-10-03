(function(){
  'use strict';
  var hero=document.querySelector('.hero-section');
  if(!hero) return;
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine=window.matchMedia&&window.matchMedia('(pointer:fine)').matches;
  var modes=Array.prototype.slice.call(document.querySelectorAll('.hero-mode'));
  var raf=0;

  /* Keep the brand mark crisp: no transform/filter/animation is applied to logo images. */
  Array.prototype.slice.call(document.querySelectorAll('.brand-logo,.portal-brand img,.dash-logo img')).forEach(function(el){
    el.style.removeProperty('transform');
    el.style.removeProperty('filter');
    el.style.removeProperty('animation');
    el.style.removeProperty('will-change');
  });

  if(!reduce && fine){
    hero.addEventListener('pointermove',function(e){
      var rect=hero.getBoundingClientRect();
      var px=((e.clientX-rect.left)/rect.width-.5)*3.5;
      var py=((e.clientY-rect.top)/rect.height-.5)*3.0;
      if(raf) return;
      raf=requestAnimationFrame(function(){
        raf=0;
        hero.style.setProperty('--v744-px',px.toFixed(2)+'px');
        hero.style.setProperty('--v744-py',py.toFixed(2)+'px');
      });
    },{passive:true});
    hero.addEventListener('pointerleave',function(){
      if(raf){cancelAnimationFrame(raf);raf=0;}
      hero.style.setProperty('--v744-px','0px');
      hero.style.setProperty('--v744-py','0px');
    },{passive:true});
  }

  /* Give mode switches a short, premium visual acknowledgement without changing content logic. */
  modes.forEach(function(btn){
    btn.addEventListener('click',function(){
      if(reduce) return;
      hero.classList.remove('v744-mode-pulse');
      void hero.offsetWidth;
      hero.classList.add('v744-mode-pulse');
      window.setTimeout(function(){hero.classList.remove('v744-mode-pulse');},700);
    });
  });
})();
