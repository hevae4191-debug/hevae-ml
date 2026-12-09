/* HEVAE ML — hv2 v10 : mouvements pilotés directement sur quelques éléments (léger), globe interactif */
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

  /* ——— Images : secours si la source échoue (on retire aussi srcset) ——— */
  $$('img[data-fb]').forEach((img) => img.addEventListener('error', () => {
    if (img.dataset.fb) { img.removeAttribute('srcset'); img.src = img.dataset.fb; img.dataset.fb = ''; }
  }, { once: true }));

  /* ——— Titres découpés mot par mot ——— */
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
          const s = d.createElement('span'); s.textContent = t; s.style.transitionDelay = (80 + Math.min(i++, 14) * 85) + 'ms';
          w.appendChild(s); f.appendChild(w);
        });
        c.replaceWith(f);
      } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
    });
    walk(el);
  };

  /* ——— Révélations au scroll ——— */
  if (!reduce && 'IntersectionObserver' in window) {
    $$('[data-rv=words]').forEach(split);
    $$('[data-w]').forEach((h) => { split(h); h.dataset.rv = 'words'; });
    $$('[data-stagger]').forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty('--d', Math.min(i, 8) * 130 + 'ms')));
    $$('.head').forEach((hd2) => { let k = 0; [...hd2.children].forEach((c) => { if (c.dataset && c.dataset.rv === 'up') c.style.setProperty('--d', (420 + (k++) * 160) + 'ms'); }); });
    $$('.row[data-rv=up],.phero .lead[data-rv=up]').forEach((e) => e.style.setProperty('--d', '620ms'));
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target; el.classList.add('in'); io.unobserve(el);
      if (el.dataset.rv === 'card') setTimeout(() => el.classList.add('done'), 1500);
    }), { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    $$('[data-rv]').filter((el) => !el.closest('.slide,.cs-slide')).forEach((el) => io.observe(el));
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

  /* ——— Interactions au pointeur (ordinateur) ——— */
  if (fine && !reduce) {
    $$('.card').forEach((c) => c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px');
      c.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 6).toFixed(2) + 'deg'); c.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 8).toFixed(2) + 'deg');
    }));
    $$('.btn-p,.btn-g').forEach((b) => {
      b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.translate = ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + 'px ' + ((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1) + 'px'; });
      b.addEventListener('pointerleave', () => { b.style.translate = '0 0'; });
    });
    $$('.card').forEach((c) => c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); }));
    const cg = d.createElement('div'); cg.className = 'cg'; d.body.appendChild(cg);
    let gx = -999, gy = -999, tx = -999, ty = -999;
    addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    const glow = () => { gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12; cg.style.transform = `translate3d(${gx.toFixed(1)}px,${gy.toFixed(1)}px,0)`; requestAnimationFrame(glow); };
    requestAnimationFrame(glow);
    /* défilement fluide à inertie */
    root.classList.add('sm');
    let target = scrollY, cur = scrollY, run = false;
    const max = () => root.scrollHeight - innerHeight;
    const loop = () => {
      cur += (target - cur) * 0.085;
      if (Math.abs(target - cur) < 0.4) { cur = target; run = false; scrollTo(0, cur); return; }
      scrollTo(0, cur); requestAnimationFrame(loop);
    };
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.target.closest('textarea,select,.menu') || (menu && menu.classList.contains('open'))) return;
      e.preventDefault();
      target = clamp(target + (e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY), 0, max());
      if (!run) { cur = scrollY; run = true; requestAnimationFrame(loop); }
    }, { passive: false });
    addEventListener('scroll', () => { if (!run) { target = scrollY; cur = scrollY; } }, { passive: true });
  }

  /* ——— Une seule boucle au scroll : on écrit directement sur quelques éléments ——— */
  const scenes = $$('[data-scene]'), pars = $$('[data-par],[data-parx]'), tl = $('.tl'), hs = $('[data-hs]');
  const slides = $$('.slide'), pager = $$('.pager span'), N = slides.length;
  const track = hs && $('.hs-track', hs), hcards = hs ? $$('.hs-card', hs) : [];
  const cs = $('[data-cs]'), csL = cs ? $$('.cs-layer', cs) : [], csS = cs ? $$('.cs-slide', cs) : [], csI = cs ? $$('.cs-list button', cs) : [];
  csI.forEach((b, k) => b.addEventListener('click', () => { const r = cs.getBoundingClientRect(); scrollTo({ top: r.top + scrollY + (cs.offsetHeight - innerHeight) * ((k + 0.5) / csL.length), behavior: 'smooth' }); }));
  const FR = [[0, -55, 40], [6, -70, 0], [10, -90, -30]];

  /* ——— Panneaux empilés : le précédent se tasse quand le suivant arrive ——— */
  const stacks = $$('[data-stack]').map((st) => ({ cards: [...st.children], tops: [] }));
  const initStacks = () => stacks.forEach((s) => { s.tops = s.cards.map((c) => parseFloat(getComputedStyle(c).top) || 0); });
  const updateStacks = () => stacks.forEach((s) => {
    const n = s.cards.length;
    s.cards.forEach((c, i) => {
      if (i === n - 1) return;
      const nx = s.cards[i + 1].getBoundingClientRect(), r0 = c.getBoundingClientRect();
      if (r0.bottom < -50 || r0.top > innerHeight + 200) return;
      const t = clamp(1 - (nx.top - s.tops[i + 1]) / Math.max(1, nx.height), 0, 1);
      c.style.transform = `translate3d(0,${(-t * 8).toFixed(1)}px,0) rotateX(${(t * 3).toFixed(2)}deg) scale(${(1 - t * 0.055).toFixed(4)})`;
      c.style.setProperty('--sh', t.toFixed(3));
    });
  });
  initStacks();
  const fol = $('[data-follow]'), fst = fol ? stacks.find((x) => x.cards[0] && fol.closest('.grid2') && fol.closest('.grid2').contains(x.cards[0])) : null;

  /* ——— Parcours : la ligne se dessine d'une étape à la suivante ——— */
  const jr = $('[data-jr]'); let J = null;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, cls, parent) => { const e = d.createElementNS(NS, tag); e.setAttribute('class', cls); parent.appendChild(e); return e; };
  const buildJr = () => {
    if (!jr) return;
    const box = $('.jr-box', jr), svg = $('.jr-svg', jr), nodes = $$('.jr-n', jr), br = box.getBoundingClientRect();
    svg.innerHTML = ''; svg.setAttribute('viewBox', `0 0 ${br.width} ${br.height}`);
    const pts = nodes.map((n) => { const r = $('.jr-dot', n).getBoundingClientRect(); return [r.left - br.left + r.width / 2, r.top - br.top + r.height / 2]; });
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], k = (y2 - y1) * 0.55;
      const dd = `M${x1.toFixed(1)} ${y1.toFixed(1)}C${x1.toFixed(1)} ${(y1 + k).toFixed(1)} ${x2.toFixed(1)} ${(y2 - k).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      mk('path', 'jr-track', svg).setAttribute('d', dd);
      const pg = mk('path', 'jr-prog', svg); pg.setAttribute('d', dd);
      const len = pg.getTotalLength(); pg.style.strokeDasharray = len; pg.style.strokeDashoffset = reduce ? 0 : len;
      segs.push({ el: pg, len, y1, y2, f: reduce ? 1 : 0 });
    }
    const halo = mk('circle', 'jr-halo', svg), head = mk('circle', 'jr-head', svg);
    halo.setAttribute('r', 15); head.setAttribute('r', 7); halo.style.opacity = head.style.opacity = 0;
    J = { box, nodes, pts, segs, head, halo };
    if (reduce) nodes.forEach((n) => n.classList.add('on'));
  };
  const updateJr = (vh) => {
    if (!J || reduce) return;
    const r = J.box.getBoundingClientRect();
    if (r.bottom < -120 || r.top > vh + 120) return;
    const Y = vh * 0.66 - r.top;
    let last = -1;
    J.segs.forEach((s, i) => { const f = clamp((Y - s.y1) / Math.max(1, s.y2 - s.y1), 0, 1); s.f = f; s.el.style.strokeDashoffset = (s.len * (1 - f)).toFixed(1); if (f > 0) last = i; });
    J.nodes.forEach((n, i) => n.classList.toggle('on', Y >= J.pts[i][1] - 24));
    if (last >= 0) {
      const s = J.segs[last], pt = s.el.getPointAtLength(s.f * s.len), vis = s.f < 1 || last < J.segs.length - 1 ? 1 : 0;
      J.head.setAttribute('cx', pt.x); J.head.setAttribute('cy', pt.y); J.halo.setAttribute('cx', pt.x); J.halo.setAttribute('cy', pt.y);
      J.head.style.opacity = J.halo.style.opacity = s.f >= 1 && last === J.segs.length - 1 ? 0 : 1;
    } else { J.head.style.opacity = J.halo.style.opacity = 0; }
  };
  buildJr();
  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { buildJr(); initStacks(); req(); }, 150); });
  addEventListener('load', () => { buildJr(); initStacks(); req(); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => { buildJr(); initStacks(); req(); });
  if (jr && 'ResizeObserver' in window) new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { buildJr(); req(); }, 120); }).observe($('.jr-box', jr));
  /* barre de lecture et bandeau des villes qui accélère avec le défilement */
  const sp = d.createElement('div'); sp.className = 'sp'; d.body.appendChild(sp);
  let lastY = scrollY, vel = 0;
  const mqEl = $('.mq-t'), mqA = mqEl && mqEl.getAnimations ? mqEl.getAnimations()[0] : null;
  if (mqA && !reduce) { const mqLoop = () => { mqA.playbackRate += (1 + Math.min(vel / 5, 9) - mqA.playbackRate) * 0.12; vel *= 0.9; requestAnimationFrame(mqLoop); }; requestAnimationFrame(mqLoop); }
  let ticking = false;
  const planeAt = (p) => {
    const w = innerWidth, h = innerHeight;
    const pos = (q) => [-140 + q * (w + 280), h * 0.6 - Math.sin(Math.PI * q) * h * 0.26 - q * h * 0.08];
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
      const ring = $('.ring', s), ri = ring && ring.firstElementChild;
      if (ring) ring.style.transform = `translate3d(${(-p * 10).toFixed(1)}vw,${(p * 14).toFixed(1)}vh,0) scale(${(1 + p * 0.5).toFixed(3)})`;
      if (ri) ri.style.transform = `rotate(${(p * 240).toFixed(1)}deg)`;
      if (!hero) {
        const im = $('.hl img', s);
        if (im) im.style.transform = `translate3d(0,${(p * 70).toFixed(1)}px,0) scale(${(1.08 + p * 0.06).toFixed(3)})`;
        return;
      }
      const L = $$('.hl', s), u = p * (L.length - 1);
      L.forEach((el, i) => {
        const o = clamp(1 - Math.abs(u - i), 0, 1), lp = u - i;
        el.style.opacity = o.toFixed(3); el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        if (o > 0.01) el.firstElementChild.style.transform = `translate3d(0,${(-lp * 36).toFixed(1)}px,0) scale(${(1.1 - Math.abs(lp) * 0.05).toFixed(3)})`;
      });
      $$('.fr', s).forEach((el, i) => { const f = FR[i % 3]; el.style.transform = `translate3d(${(p * f[0]).toFixed(1)}vw,${(p * f[1]).toFixed(1)}vh,0) rotate(${(p * f[2]).toFixed(1)}deg)`; });
      $$('.bo', s).forEach((el, i) => { const f = [[-5, -36], [7, -58]][i % 2]; el.style.transform = `translate3d(${(p * f[0]).toFixed(1)}vw,${(p * f[1]).toFixed(1)}vh,0)`; });
      const fl = $('.floats', s); if (fl) fl.style.transform = `translate3d(0,${(-p * 60).toFixed(1)}px,0)`;
      if (N) {
        let best = 0, bo = -1;
        slides.forEach((el, i) => {
          const t = (p - i / (N - 1)) * (N - 1), a = Math.abs(t), o = clamp(1 - (a - 0.22) * 3.6, 0, 1);
          el.style.opacity = o.toFixed(3);
          el.style.transform = `translate3d(0,${(-t * 80).toFixed(1)}px,0) scale(${(1 - Math.min(a, 1) * 0.05).toFixed(3)})`;
          el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
          const h1 = $('[data-w]', el); if (h1) h1.classList.toggle('in', o > 0.55);
          if (o > bo) { bo = o; best = i; }
        });
        pager.forEach((el, k) => el.classList.toggle('on', k === best));
      }
      const pl = $('.plane', s);
      if (pl) { const [x, y, a] = planeAt(p); pl.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${a.toFixed(1)}deg)`; }
    });
    pars.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -240 || r.top > vh + 240) return;
      const c = r.top + r.height / 2 - vh / 2;
      el.style.transform = el.dataset.par ? `translate3d(0,${(-c * parseFloat(el.dataset.par)).toFixed(1)}px,0)` : `translate3d(${(-c * parseFloat(el.dataset.parx)).toFixed(1)}px,0,0)`;
    });
    if (hs && track) {
      const r = hs.getBoundingClientRect();
      if (r.bottom > -50 && r.top < vh + 50) {
        const p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
        track.style.transform = `translate3d(${(-p * Math.max(0, track.scrollWidth - innerWidth)).toFixed(1)}px,0,0)`;
        const bar = $('.hs-bar u', hs); if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
        const i = Math.round(p * (hcards.length - 1));
        hcards.forEach((c, k) => c.classList.toggle('act', k === i));
        const b = $('.hs-count b', hs); if (b) b.textContent = String(Math.min(i + 1, 9)).padStart(2, '0');
      }
    }
    if (cs) {
      const r = cs.getBoundingClientRect();
      if (r.bottom > -50 && r.top < vh + 50) {
        const n = csL.length, p = clamp(-r.top / Math.max(1, r.height - vh), 0, 0.9999), i = Math.floor(p * n);
        csL.forEach((e, k) => e.classList.toggle('on', k === i));
        csS.forEach((e, k) => { e.classList.toggle('on', k === i); const h = $('[data-w]', e); if (h) h.classList.toggle('in', k === i); });
        csI.forEach((e, k) => e.classList.toggle('on', k === i));
        cs.style.setProperty('--c', csL[i].dataset.c);
        const b = $('.cs-count b', cs); if (b) b.textContent = String(i + 1).padStart(2, '0');
      }
    }
    if (tl) {
      const r = tl.getBoundingClientRect();
      tl.style.setProperty('--tp', clamp((vh * 0.62 - r.top) / r.height, 0, 1).toFixed(4));
      $$('.st', tl).forEach((st) => st.classList.toggle('on', st.getBoundingClientRect().top < vh * 0.64));
    }
    updateStacks(); updateJr(vh);
    if (fol && fst) {
      let a = 0; fst.cards.forEach((c, i) => { if (c.getBoundingClientRect().top <= fst.tops[i] + 40) a = i; });
      $$('.scr', fol).forEach((e, k) => e.classList.toggle('on', k === a));
      $$('.tabs span', fol).forEach((e, k) => e.classList.toggle('on', k === Math.min(a, 2)));
    }
    if (sp) sp.style.transform = `scaleX(${clamp(scrollY / Math.max(1, root.scrollHeight - vh), 0, 1).toFixed(4)})`;
    vel = Math.max(vel, Math.abs(scrollY - lastY)); lastY = scrollY;
    hd && hd.classList.toggle('sc', scrollY > 40);
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  if (!reduce) { addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); }
  else {
    pars.forEach((el) => { el.style.transform = 'none'; });
    $$('.tl').forEach((t) => t.style.setProperty('--tp', '1')); $$('.st').forEach((s) => s.classList.add('on'));
    hcards.forEach((c) => c.classList.add('act'));
    hd && addEventListener('scroll', () => hd.classList.toggle('sc', scrollY > 40), { passive: true });
  }
  update();
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(update);

  /* ——— Parallax au pointeur sur la carte d'embarquement ——— */
  const fl = $$('.fl[data-d]');
  if (fl.length && fine && !reduce) addEventListener('pointermove', (e) => {
    const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
    fl.forEach((el) => { const k = parseFloat(el.dataset.d); el.style.transform = `translate3d(${(-nx * k * 18).toFixed(1)}px,${(-ny * k * 18).toFixed(1)}px,0)`; });
  }, { passive: true });

  /* ——— Globe : routes qui se dessinent, liste interactive ——— */
  const globe = $('.globe');
  if (globe) {
    const arcs = $$('.arc', globe), pins = $$('.pin-g[data-i]', globe), rows = $$('.dr');
    arcs.forEach((a) => { const l = a.getTotalLength(); a.style.strokeDasharray = l; a.style.strokeDashoffset = l; });
    const main = $('#route'), dot = $('#dot');
    let active = 0, visible = false, timer = 0, userTime = 0;
    const setActive = (i, user) => {
      active = i; if (user) userTime = Date.now();
      arcs.forEach((a, k) => a.classList.toggle('on', k === i));
      pins.forEach((p, k) => p.classList.toggle('on', k === i));
      rows.forEach((r, k) => r.classList.toggle('on', k === i));
    };
    rows.forEach((r, k) => { ['pointerenter', 'focus', 'click'].forEach((ev) => r.addEventListener(ev, () => setActive(k, true))); });
    setActive(0);
    let flying = false;
    const fly = (t0) => (t) => {
      if (!visible) { flying = false; return; }
      const arc = arcs[active], k = ((t - t0) % 3600) / 3600, pt = arc.getPointAtLength(k * arc.getTotalLength());
      dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y); dot.style.opacity = k < 0.05 || k > 0.95 ? 0 : 1;
      requestAnimationFrame(fly(t0));
    };
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => {
      visible = e.isIntersecting;
      if (e.isIntersecting) {
        globe.classList.add('in');
        if (!reduce) {
          if (!flying) { flying = true; requestAnimationFrame((t) => fly(t)(t)); }
          clearInterval(timer);
          timer = setInterval(() => { if (Date.now() - userTime > 5000) setActive((active + 1) % arcs.length); }, 3600);
        }
      } else clearInterval(timer);
    }), { threshold: 0.3 }).observe(globe);
    else globe.classList.add('in');
  }

  /* ——— Formulaire de pré-orientation → WhatsApp ——— */
  const form = $('#leadForm');
  if (form) {
    const typeVal = () => (form.querySelector('[name=requestType]:checked') || {}).value, study = $$('[data-for=study]', form), tour = $$('[data-for=tourism]', form);
    const sync = () => { const t = typeVal() === 'tourisme'; study.forEach((e) => { e.hidden = t; }); tour.forEach((e) => { e.hidden = !t; }); };
    if (/type=tourisme/.test(location.search)) { const r = form.querySelector('[name=requestType][value=tourisme]'); if (r) r.checked = true; }
    form.addEventListener('change', (e) => { if (e.target.name === 'requestType') sync(); }); sync();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const f = form.elements, v = (n) => (f[n] && f[n].value || '').trim();
      const tourism = typeVal() === 'tourisme';
      const L = ['Bonjour HEVAE, je m’appelle ' + v('firstName') + ' ' + v('lastName') + '.', tourism ? 'Projet : tourisme / voyage.' : 'Projet : études en Russie.'];
      if (tourism) { v('tourismDestination') && L.push('Destination souhaitée : ' + v('tourismDestination')); v('tourismService') && L.push('Type de projet : ' + v('tourismService')); }
      else { v('level') && L.push('Niveau : ' + v('level')); v('field') && L.push('Filière : ' + v('field')); v('city') && L.push('Destination envisagée : ' + v('city')); }
      v('message') && L.push('Message : ' + v('message'));
      L.push('Mon WhatsApp : ' + v('whatsapp'));
      location.href = 'https://wa.me/22368818082?text=' + encodeURIComponent(L.join('\n'));
    });
  }
})();
