/* HEVAE ML — mouvement au scroll (v8.1)
   Quatre animations différentes selon le contenu :
   titres mot par mot, textes en fondu, cartes en cascade, photos en révélation.
   Si le script échoue ou si l'appareil demande moins de mouvement, tout reste visible. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Fond vivant : trois halos qui se déplacent avec la progression du scroll
  const bg = document.createElement('div');
  bg.className = 'hv-bg';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = '<i></i><i></i><i></i>';
  document.body.prepend(bg);
  if (!reduce) {
    let ticking = false;
    const update = () => {
      const max = Math.max(1, root.scrollHeight - innerHeight);
      root.style.setProperty('--sp', Math.min(1, scrollY / max).toFixed(4));
      root.style.setProperty('--sy', String(Math.round(scrollY)));
      ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }
  if (reduce || !('IntersectionObserver' in window)) return;

  // Compteurs : les chiffres montent jusqu'à leur valeur quand on les voit
  const counters = $$('.hv-count[data-count]');
  const cio = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target, end = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now();
      cio.unobserve(el);
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / 1400), v = Math.round(end * (1 - Math.pow(1 - k, 3)));
        el.textContent = v + (k === 1 ? suf : '');
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  counters.forEach((el) => { el.textContent = '0'; cio.observe(el); });

  function splitWords(el) {
    if (el.dataset.hvSplit) return;
    el.dataset.hvSplit = '1';
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = 'hv-w';
            w.setAttribute('aria-hidden', 'true');
            const s = document.createElement('span');
            s.textContent = t;
            s.style.transitionDelay = Math.min(i++, 14) * 55 + 'ms';
            w.appendChild(s);
            frag.appendChild(w);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') {
          walk(c);
        }
      });
    };
    walk(el);
  }

  try {
    // L'ancien système « reveal » est remplacé (sauf dans le hero, qui a sa propre séquence)
    const old = $$('.reveal').filter((e) => !e.closest('.hero-section'));
    old.forEach((e) => {
      e.classList.remove('reveal', 'delay-1', 'delay-2', 'delay-3');
      e.classList.add('hv-fade');
    });

    // 1. Titres : les mots montent un à un
    $$('.section h2, .cta-section h2').forEach((h) => {
      if (h.closest('.hero-section')) return;
      splitWords(h);
      h.classList.remove('hv-fade');
      h.classList.add('hv-split');
    });

    // 2. Cartes : cascade, avec une direction d'entrée différente selon la colonne
    const cardSel = '.journey-card,.service-card,.tourism-card,.team-card,.info-card,.hv-stat,.faq-item,.price-box,.partner-card,.testimonial-placeholder,.check-item,.entity-fact,.study-field,.tourism-field';
    const seen = new Map();
    $$(cardSel).forEach((c) => {
      if (c.closest('.hero-section')) return;
      const p = c.parentElement;
      const idx = seen.get(p) || 0;
      seen.set(p, idx + 1);
      c.classList.remove('hv-fade');
      c.classList.add('hv-card', ['hv-l', 'hv-c', 'hv-r'][idx % 3]);
      c.style.setProperty('--d', Math.min(idx, 8) * 80 + 'ms');
    });

    // 3. Photos : révélation par masque, avec un léger zoom arrière
    $$('.city-card').forEach((c) => {
      c.classList.remove('hv-fade', 'hv-card');
      c.classList.add('hv-media');
      c.style.setProperty('--d', (seen.get(c.parentElement) || 0) * 0 + 'ms');
    });

    // Observation : chaque élément s'anime une seule fois, quand il entre dans l'écran
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        el.classList.add('hv-in');
        io.unobserve(el);
        if (el.classList.contains('hv-card')) {
          const d = parseInt(el.style.getPropertyValue('--d'), 10) || 0;
          setTimeout(() => el.classList.add('hv-done'), 900 + d);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    root.classList.add('hv-js');
    $$('.hv-split,.hv-fade,.hv-card,.hv-media').forEach((el) => io.observe(el));
  } catch (err) {
    root.classList.remove('hv-js');
    $$('.hv-fade,.hv-card,.hv-media,.hv-split').forEach((el) => el.classList.add('hv-in', 'hv-done'));
  }
})();
