(function(){
  'use strict';
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine=window.matchMedia&&window.matchMedia('(pointer:fine)').matches;
  var qsa=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};

  if(reduce || !fine) return;

  /* One lightweight 3D interaction layer: it adds product depth without stacking
     multiple competing transforms. Existing CSS transitions still own hover states. */
  var targets=qsa('.portal-preview,.partner-visual,.journey-interactive .journey-card,.service-card,.city-card,.team-card');
  targets.forEach(function(el){
    var raf=0;
    var rect=null;
    function paint(x,y){
      raf=0;
      if(!rect) rect=el.getBoundingClientRect();
      var px=(x-rect.left)/rect.width-.5;
      var py=(y-rect.top)/rect.height-.5;
      var rx=(py*-2.2).toFixed(2);
      var ry=(px*2.8).toFixed(2);
      el.style.transform='perspective(1100px) rotateX('+rx+'deg) rotateY('+ry+'deg) translate3d(0,-2px,0)';
    }
    el.addEventListener('pointerenter',function(){rect=el.getBoundingClientRect();el.classList.add('v741-tilt');},{passive:true});
    el.addEventListener('pointermove',function(e){
      rect=el.getBoundingClientRect();
      if(raf) return;
      raf=requestAnimationFrame(function(){paint(e.clientX,e.clientY);});
    },{passive:true});
    el.addEventListener('pointerleave',function(){
      if(raf){cancelAnimationFrame(raf);raf=0;}
      rect=null;
      el.style.removeProperty('transform');
    },{passive:true});
  });

  /* Small scroll-linked hero depth, intentionally capped for smoothness. */
  var hero=document.querySelector('.hero-section');
  var photo=document.querySelector('.hero-photo-bg img');
  var scheduled=false;
  if(hero&&photo){
    window.addEventListener('scroll',function(){
      if(scheduled) return;
      scheduled=true;
      requestAnimationFrame(function(){
        scheduled=false;
        var y=Math.max(-10,Math.min(12,window.scrollY*.04));
        photo.style.marginTop=y.toFixed(1)+'px';
      });
    },{passive:true});
  }
})();
