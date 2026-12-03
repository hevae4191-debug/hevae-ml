/* HEVAE ML v8 — scène hero pilotée par le défilement. Aucune dépendance. */
(() => {
  'use strict';
  const root = document.querySelector('.v8-hero');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const track = $('.v8-track'), stage = $('.v8-stage'), sky = $('.v8-sky');
  const intro = $('.v8-intro'), win = $('.v8-window'), fin = $('.v8-final'), pauseBtn = $('.v8-pause');
  const moments = [...root.querySelectorAll('.v8-moments li')];
  const screens = [...root.querySelectorAll('.v8-screen')];
  const fronts = [...root.querySelectorAll('.v8-front canvas')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 819px)');

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  /* ---- bruit fractal qui boucle (valeur + octaves, treillis périodique) ---- */
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function noiseTile(w, h, seed, base, oct) {
    const rnd = mulberry(seed), out = new Float32Array(w * h);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const gx = base << o, gy = Math.max(2, Math.round(base * h / w)) << o;
      const g = new Float32Array(gx * gy);
      for (let i = 0; i < g.length; i++) g[i] = rnd();
      for (let y = 0; y < h; y++) {
        const fy = y / h * gy, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < w; x++) {
          const fx = x / w * gx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
          const r0 = (y0 % gy) * gx, r1 = ((y0 + 1) % gy) * gx, xa = x0 % gx, xb = (x0 + 1) % gx;
          const a = g[r0 + xa], b = g[r0 + xb], c = g[r1 + xa], d = g[r1 + xb];
          out[y * w + x] += amp * (lerp(a, b, sx) * (1 - sy) + lerp(c, d, sx) * sy);
        }
      }
      tot += amp; amp *= 0.46;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }

  /* ---- rendu volumétrique : densité + éclairage directionnel (haut gauche) ---- */
  const LIGHT = [-1, -1];
  function shadeCloud(n, w, h, P) {
    const img = new ImageData(w, h), d = img.data, k = P.k;
    const at = (x, y) => n[Math.min(h - 1, Math.max(0, y)) * w + ((x % w) + w) % w];
    for (let y = 0; y < h; y++) {
      const m = P.mask ? P.mask(y / h) : 1;
      for (let x = 0; x < w; x++) {
        const v = n[y * w + x], dens = P.density(v, y / h, m);
        if (dens <= 0.002) continue;
        const toward = at(x + LIGHT[0] * k, y + LIGHT[1] * k) - v;     // > 0 : la matière est du côté lumière → ombre
        const away = v - at(x - LIGHT[0] * k, y - LIGHT[1] * k);
        let t = .56 - toward * P.gain + away * P.gain * .35 + (v - .5) * .9; // volume : crêtes claires, creux bleutés
        t = clamp(t, 0, 1);
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) d[i + c] = lerp(P.shadow[c], P.light[c], t);
        d[i + 3] = dens * 255;
      }
    }
    return img;
  }
  const LAYERS = [
    { speed: 4,  seed: 11, base: 3, oct: 4, k: 7, gain: 6, shadow: [78, 112, 172],  light: [176, 200, 236], a: .5,
      density: (v, r, m) => smooth(.47, .66, v) * m * .5, mask: (r) => smooth(.34, .62, r) },
    { speed: 10, seed: 23, base: 4, oct: 4, k: 9, gain: 6, shadow: [112, 145, 202], light: [214, 228, 248], a: .75,
      density: (v, r, m) => smooth(.46, .64, v) * m * .78, mask: (r) => smooth(.46, .74, r) },
    { speed: 22, seed: 37, base: 3, oct: 4, k: 12, gain: 6, shadow: [140, 170, 220], light: [255, 255, 255], a: .95,
      density: (v, r, m) => smooth(.45, .6, v) * m * .96, mask: (r) => smooth(.6, .9, r) }
  ];
  let tiles = [], cw = 0, ch = 0, ctx = null;
  function buildSky() {
    cw = Math.ceil(stage.clientWidth); ch = Math.ceil(stage.clientHeight);   // 1 pixel canvas = 1 pixel CSS : net, sans blocs
    sky.width = cw; sky.height = ch; ctx = sky.getContext('2d'); ctx.imageSmoothingQuality = 'high';
    tiles = LAYERS.map((L) => {
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      c.getContext('2d').putImageData(shadeCloud(noiseTile(cw, ch, L.seed, L.base, L.oct), cw, ch, L), 0, 0);
      return c;
    });
  }
  /* nappes opaques qui montent devant la fenêtre (rendues à demi-résolution, lissées) */
  const FRONT = [
    { h: 1.3, seed: 51, shadow: [120, 152, 208], light: [212, 227, 247], solidFrom: .62 },
    { h: 1.5, seed: 67, shadow: [168, 193, 232], light: [238, 245, 254], solidFrom: .5 },
    { h: 1.7, seed: 83, shadow: [205, 221, 245], light: [255, 255, 255], solidFrom: .36 }
  ];
  function buildFront() {
    const S = .5, w = Math.ceil(stage.clientWidth * S);
    fronts.forEach((c, k) => {
      const F = FRONT[k], h = Math.ceil(stage.clientHeight * F.h * S);
      c.width = w; c.height = h; c.style.height = (F.h * 100) + '%';
      const P = { k: 6, gain: 4, shadow: F.shadow, light: F.light,
        density: (v, r) => (r > F.solidFrom + .08 ? 1 : smooth(.52, .56, v * .6 + smooth(0, 1, r) * .95)) };
      const img = shadeCloud(noiseTile(w, h, F.seed, 3, 3), w, h, P);
      for (let y = 0; y < h; y++) if (y / h > F.solidFrom + .08) { /* base pleine : lumière uniforme vers le bas */
        const f = smooth(F.solidFrom + .08, 1, y / h);
        for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; for (let q = 0; q < 3; q++) img.data[i + q] = lerp(img.data[i + q], F.light[q], f * .8); }
      }
      c.getContext('2d').putImageData(img, 0, 0);
    });
  }

  /* ---- épaisseur du cadre : couches d’aluminium empilées en profondeur ---- */
  (() => {
    const cast = document.createElement('div'); cast.className = 'v8-cast'; cast.style.transform = 'translateZ(-110px)';
    win.prepend(cast);
    for (let i = 1; i <= 26; i++) {
      const e = document.createElement('div'); e.className = 'v8-edge'; e.setAttribute('aria-hidden', 'true');
      e.style.transform = `translateZ(${-i}px)`;
      e.style.background = `linear-gradient(135deg,hsl(214 24% ${92 - i * 2.1}%),hsl(216 18% ${70 - i * 1.8}%))`;
      win.prepend(e);
    }
  })();

  /* ---- boucle : s’arrête hors écran, se met en pause au bouton ---- */
  let paused = false, visible = false, raf = 0, last = 0, t = 0;
  let mx = 0, my = 0, rx = 0, ry = 0, baseRx = 6, baseRy = -8;
  const setVar = (k, v) => stage.style.setProperty(k, v);

  function scene() {
    const rect = track.getBoundingClientRect();
    const p = clamp(-rect.top / Math.max(1, track.offsetHeight - innerHeight));
    const m = narrow.matches;
    const e1 = ease(seg(p, .1, .3)), e3 = ease(seg(p, .82, .92));
    const hide = seg(p, .06, .16);
    intro.style.opacity = 1 - hide;
    intro.style.transform = `translateX(-50%) translateY(${-hide * 48}px)`;
    const H = stage.clientHeight, ws0 = m ? .62 : .66;
    const topStart = intro.offsetTop + intro.offsetHeight + (m ? 22 : 30);
    const wy0 = topStart + (win.offsetHeight * ws0) / 2 - H / 2;
    const ws = lerp(ws0, m ? .86 : .9, e1) * lerp(1, .78, e3);
    setVar('--ws', ws.toFixed(4));
    setVar('--wx', (m ? 0 : lerp(0, 20, e1)).toFixed(3) + 'vw');
    setVar('--wy', (lerp(wy0, H * (m ? .14 : .02), e1) - e3 * H * .06).toFixed(1) + 'px');
    setVar('--wo', (1 - e3 * .55).toFixed(3));
    setVar('--mo', (seg(p, .26, .32) * (1 - seg(p, .84, .9))).toFixed(3));
    baseRy = (m ? lerp(-7, -10, e1) : lerp(-9, -19, e1)) + e3 * 22;
    baseRx = lerp(7, 4, e1) - e3 * 6;
    const idx = p < .5 ? 0 : p < .67 ? 1 : 2;
    moments.forEach((el, i) => el.classList.toggle('on', i === idx));
    screens.forEach((el, i) => el.classList.toggle('on', i === idx));
    if (p < .26) screens.forEach((el, i) => el.classList.toggle('on', i === 0));
    fronts.forEach((c, k) => {
      const l = ease(seg(p, [.84, .87, .9][k], [.95, .97, 1][k]));
      c.style.transform = `translateY(${(1 - l) * 105}%)`;
    });
    const fo = seg(p, .955, .99);
    setVar('--fo', fo.toFixed(3)); setVar('--fy', ((1 - fo) * 30).toFixed(1) + 'px');
    fin.classList.toggle('live', fo > .9);
  }

  function frame(now) {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (!paused) t += dt;
    scene();
    rx = lerp(rx, my, .08); ry = lerp(ry, mx, .08);
    setVar('--rx', (baseRx + rx * -8).toFixed(2) + 'deg'); setVar('--ry', (baseRy + ry * 12).toFixed(2) + 'deg');
    ctx.clearRect(0, 0, cw, ch);
    LAYERS.forEach((L, i) => {
      const off = (t * L.speed) % cw;
      ctx.drawImage(tiles[i], -off, 0); ctx.drawImage(tiles[i], cw - off, 0);
    });
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  let live = false, io;
  function enable() {
    if (live) return; live = true;
    root.classList.add('is-pinned');
    buildSky(); buildFront();
    io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) start(); else { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: '80px' });
    io.observe(root);
  }
  function disable() {
    if (!live) return; live = false; visible = false;
    cancelAnimationFrame(raf); raf = 0; io && io.disconnect();
    root.classList.remove('is-pinned'); stage.removeAttribute('style'); intro.removeAttribute('style');
    fronts.forEach((c) => c.removeAttribute('style'));
    moments.forEach((el) => el.classList.remove('on')); screens.forEach((el) => el.classList.remove('on'));
  }
  const sync = () => (reduce.matches ? disable() : enable());
  sync();
  reduce.addEventListener('change', sync);

  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (live) { buildSky(); buildFront(); } }, 150); });
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5;
  }, { passive: true });
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.querySelector('span').textContent = paused ? 'Reprendre' : 'Mettre en pause';
    pauseBtn.setAttribute('aria-label', paused ? 'Reprendre le mouvement des nuages' : 'Mettre en pause les nuages');
  });
})();
