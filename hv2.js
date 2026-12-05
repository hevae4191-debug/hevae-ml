/* HEVAE ML — hv2 : scène au scroll, parallax, révélations, menu, formulaire */
(() => {
  const d = document, root = d.documentElement;
  const $ = (s, r = d) => r.querySelector(s), $$ = (s, r = d) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer:fine)').matches;
  root.classList.add('js');

  /* ——— En-tête et menu ——— */
  const hd = $('.hd'), menu = $('.menu'), burger = $('.burger');
  const setMenu = (open) => {
    if (!menu) return;
    menu.classList.toggle('open', open);
    burger && burger.setAttribute('aria-expanded', String(open));
    d.body.style.overflow = open ? 'hidden' : '';
  };
  burger && burger.addEventListener('click', () => setMenu(true));
  $$('.menu-x,.menu a').forEach((e) => e.addEventListener('click', () => setMenu(false)));
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  /* ——— Images : secours si la source échoue ——— */
  $$('img[data-fb]').forEach((img) => {
    img.addEventListener('error', () => { if (img.dataset.fb && img.src !== img.dataset.fb) { img.src = img.dataset.fb; img.dataset.fb = ''; } }, { once: true });
  });

  /* ——— Découpage des titres mot par mot ——— */
  const split = (el) => {
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    let i = 0;
    const walk = (n) => [...n.childNodes].forEach((c) => {
      if (c.nodeType === 3) {
        const f = d.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach((t) => {
          if (!t) return;
          if (/^\s+$/.test(t)) { f.appendChild(d.createTextNode(' ')); return; }
          const w = d.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
          const s = d.createElement('span'); s.textContent = t; s.style.transitionDelay = Math.min(i++, 16) * 55 + 'ms';
          w.appendChild(s); f.appendChild(w);
        });
        c.replaceWith(f);
      } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
    });
    walk(el);
  };

  /* ——— Révélations ——— */
  if (!reduce && 'IntersectionObserver' in window) {
    $$('[data-rv=words]').forEach(split);
    $$('[data-stagger]').forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty('--d', Math.min(i, 8) * 90 + 'ms')));
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target; el.classList.add('in'); io.unobserve(el);
      if (el.dataset.rv === 'card') setTimeout(() => el.classList.add('done'), 1500);
    }), { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    $$('[data-rv]').forEach((el) => io.observe(el));
  }

  /* ——— Compteurs ——— */
  const cnt = $$('.cnt[data-n]');
  if (cnt.length && 'IntersectionObserver' in window) {
    const cio = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target, end = +el.dataset.n, suf = el.dataset.s || '', t0 = performance.now();
      cio.unobserve(el);
      if (reduce) { el.textContent = end + suf; return; }
      const tick = (t) => { const k = clamp((t - t0) / 1500, 0, 1); el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))) + (k === 1 ? suf : ''); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }), { threshold: 0.6 });
    cnt.forEach((el) => { if (!reduce) el.textContent = '0'; cio.observe(el); });
  }

  /* ——— Lueur qui suit le curseur sur les cartes ——— */
  if (fine) $$('.card').forEach((c) => c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px');
  }));

  /* ——— Scènes, parallax et frise (une seule boucle, au scroll) ——— */
  const scenes = $$('[data-scene]'), pars = $$('[data-par],[data-parx]'), tl = $('.tl'), map = $('.map');
  const slides = $$('.slide'), pager = $$('.pager span');
  let ticking = false;
  const planeAt = (p) => {
    const w = innerWidth, h = innerHeight;
    const pos = (q) => [-140 + q * (w + 280), h * 0.64 - Math.sin(Math.PI * q) * h * 0.3 - q * h * 0.1];
    const [x, y] = pos(p), [x2, y2] = pos(Math.min(1, p + 0.012));
    return [x, y, Math.atan2(y2 - y, x2 - x) * 180 / Math.PI];
  };
  const update = () => {
    ticking = false;
    const vh = innerHeight;
    scenes.forEach((s) => {
      const r = s.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) return;
      const hero = s.dataset.scene === 'hero';
      const p = hero ? clamp(-r.top / Math.max(1, r.height - vh), 0, 1) : clamp(-r.top / Math.max(1, r.height), 0, 1);
      s.style.setProperty('--p', p.toFixed(4));
      s.style.setProperty('--sy', String(Math.round(Math.max(0, -r.top))));
      if (hero) {
        const i = p < 0.34 ? 0 : p < 0.67 ? 1 : 2;
        slides.forEach((el, k) => el.classList.toggle('on', k === i));
        pager.forEach((el, k) => el.classList.toggle('on', k === i));
        const pl = $('.plane', s);
        if (pl) { const [x, y, a] = planeAt(p); pl.style.setProperty('--px', x.toFixed(1) + 'px'); pl.style.setProperty('--py', y.toFixed(1) + 'px'); pl.style.setProperty('--pr', a.toFixed(1) + 'deg'); }
      }
    });
    pars.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      const c = r.top + r.height / 2 - vh / 2;
      if (el.dataset.par) el.style.transform = `translate3d(0,${(-c * parseFloat(el.dataset.par)).toFixed(1)}px,0)`;
      else el.style.transform = `translate3d(${(-c * parseFloat(el.dataset.parx)).toFixed(1)}px,0,0)`;
    });
    if (tl) {
      const r = tl.getBoundingClientRect();
      tl.style.setProperty('--tp', clamp((vh * 0.62 - r.top) / r.height, 0, 1).toFixed(4));
      $$('.st', tl).forEach((st) => st.classList.toggle('on', st.getBoundingClientRect().top < vh * 0.64));
    }
    hd && hd.classList.toggle('sc', scrollY > 40);
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  if (!reduce) { addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); }
  else scenes.forEach((s) => s.style.setProperty('--p', '.12'));
  update();
  if (reduce && hd) addEventListener('scroll', () => hd.classList.toggle('sc', scrollY > 40), { passive: true });
  if (reduce) { pars.forEach((el) => { el.style.transform = 'none'; }); $$('.tl').forEach((t) => t.style.setProperty('--tp', '1')); $$('.st').forEach((s) => s.classList.add('on')); }

  /* ——— Parallax au pointeur sur les objets flottants ——— */
  const fl = $$('.fl[data-d]');
  if (fl.length && fine && !reduce) addEventListener('pointermove', (e) => {
    const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
    fl.forEach((el) => { const k = parseFloat(el.dataset.d); el.style.transform = `translate3d(${(-nx * k * 18).toFixed(1)}px,${(-ny * k * 18).toFixed(1)}px,0)`; });
  }, { passive: true });

  /* ——— Carte du trajet ——— */
  if (map) {
    const arcs = $$('.arc', map);
    arcs.forEach((a) => { const l = a.getTotalLength(); a.style.strokeDasharray = l; a.style.strokeDashoffset = l; });
    const main = $('#route'), dot = $('#dot');
    let run = false;
    const fly = (t0) => (t) => {
      if (!run) return;
      const k = ((t - t0) % 7000) / 7000, len = main.getTotalLength(), pt = main.getPointAtLength(k * len);
      dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y); dot.style.opacity = k < 0.04 || k > 0.96 ? 0 : 1;
      requestAnimationFrame(fly(t0));
    };
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => {
      map.classList.toggle('in', e.isIntersecting || map.classList.contains('in'));
      if (e.isIntersecting && !run && !reduce) { run = true; setTimeout(() => requestAnimationFrame((t) => fly(t)(t)), 1800); }
      if (!e.isIntersecting) run = false;
    }), { threshold: 0.35 }).observe(map);
    else map.classList.add('in');
  }

  /* ——— Formulaire de pré-orientation → WhatsApp ——— */
  const form = $('#leadForm');
  if (form) {
    const type = form.elements.requestType, study = $$('[data-for=study]', form), tour = $$('[data-for=tourism]', form);
    const sync = () => {
      const t = type.value === 'tourisme';
      study.forEach((e) => { e.hidden = t; }); tour.forEach((e) => { e.hidden = !t; });
    };
    if (/type=tourisme/.test(location.search)) type.value = 'tourisme';
    type.addEventListener('change', sync); sync();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const f = form.elements, v = (n) => (f[n] && f[n].value || '').trim();
      const tourism = type.value === 'tourisme';
      const L = ['Bonjour HEVAE, je m’appelle ' + v('firstName') + ' ' + v('lastName') + '.', tourism ? 'Projet : tourisme / voyage.' : 'Projet : études en Russie.'];
      if (tourism) { v('tourismDestination') && L.push('Destination souhaitée : ' + v('tourismDestination')); v('tourismService') && L.push('Type de projet : ' + v('tourismService')); }
      else { v('level') && L.push('Niveau : ' + v('level')); v('field') && L.push('Filière : ' + v('field')); v('city') && L.push('Destination envisagée : ' + v('city')); }
      v('message') && L.push('Message : ' + v('message'));
      L.push('Mon WhatsApp : ' + v('whatsapp'));
      location.href = 'https://wa.me/22368818082?text=' + encodeURIComponent(L.join('\n'));
    });
  }
})();
