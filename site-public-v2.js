(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hero = document.querySelector(".home-hero");
  var motionToggle = document.querySelector("[data-flight-pause]");
  var header = document.querySelector(".site-header");
  var $ = function (id) { return document.getElementById(id); };

  // A visitor can pause or resume the procedural flight-window scene.
  if (motionToggle && hero) {
    motionToggle.addEventListener("click", function () {
      flightPaused = !flightPaused;
      motionToggle.setAttribute("aria-pressed", String(flightPaused));
      var label = motionToggle.querySelector(".flight-pause-label");
      var icon = motionToggle.querySelector(".flight-pause-icon");
      if (label) label.textContent = flightPaused ? "Relancer l’animation" : "Mettre en pause l’animation";
      if (icon) icon.textContent = flightPaused ? "▶" : "Ⅱ";
      if (flightPaused) stopFlight(); else startFlight();
    });
  }

  // Header state: remain readable over the opening scene, then keep the cold glass surface.
  // Header state: remain readable over the first screen, then use its compact white surface.
  if (header) {
    var headerTarget = document.querySelector(header.getAttribute("data-header") || "#hero");
    if (headerTarget && "IntersectionObserver" in window) {
      var headerObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          header.classList.toggle("is-solide", !entry.isIntersecting);
        });
      }, { threshold: 0.03 });
      headerObserver.observe(headerTarget);
    } else {
      header.classList.add("is-solide");
    }
  }

  var gsapReady = !reduceMotion && window.gsap && window.ScrollTrigger;

  // Procedural flight-window scene: four periodic FBM cloud fields are baked once,
  // then composited only while the window is visible and the document is active.
  var flightCanvas = document.querySelector("[data-flight-canvas]");
  var flightWindow = document.querySelector("[data-flight-window]");
  var flightSection = document.querySelector(".flight-hero");
  var flightCtx = flightCanvas && flightCanvas.getContext ? flightCanvas.getContext("2d", { alpha: false }) : null;
  var flightTextures = [];
  var flightRaf = 0;
  var flightVisible = false;
  var flightPaused = false;
  var flightWidth = 0;
  var flightHeight = 0;
  var flightDpr = Math.min(window.devicePixelRatio || 1, 1.65);
  var clamp01 = function (v) { return Math.max(0, Math.min(1, v)); };
  var smoothStep = function (a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  function latticeValue(ix, iy, periodX, seed) {
    var wrapped = ((ix % periodX) + periodX) % periodX;
    var n = Math.sin(wrapped * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function periodicValueNoise(x, y, periodX, seed) {
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var fx = x - x0, fy = y - y0;
    var sx = fx * fx * (3 - 2 * fx);
    var sy = fy * fy * (3 - 2 * fy);
    var a = latticeValue(x0, y0, periodX, seed);
    var b = latticeValue(x0 + 1, y0, periodX, seed);
    var c = latticeValue(x0, y0 + 1, periodX, seed);
    var d = latticeValue(x0 + 1, y0 + 1, periodX, seed);
    var upper = a + (b - a) * sx;
    var lower = c + (d - c) * sx;
    return upper + (lower - upper) * sy;
  }
  function cloudDensity(px, py, layer, thresholdShift) {
    var period = 12;
    var total = 0, amplitude = 1, norm = 0;
    for (var octave = 0; octave < 5; octave++) {
      var frequency = 1 << octave;
      total += periodicValueNoise((px / 512) * period * frequency, (py / 160) * 3.4 * frequency, period * frequency, 17 + layer * 29 + octave * 7) * amplitude;
      norm += amplitude;
      amplitude *= .52;
    }
    var fbm = total / norm;
    var verticalRamp = smoothStep(.08, .76, py / 160) * .48;
    return clamp01((fbm - (.55 + thresholdShift) + verticalRamp) * 3.15);
  }
  function bakeCloudTexture(layer) {
    var texture = document.createElement("canvas");
    texture.width = 512;
    texture.height = 160;
    var context = texture.getContext("2d");
    var pixels = context.createImageData(512, 160);
    var data = pixels.data;
    var densityField = new Float32Array(512 * 160);
    var thresholdShift = layer * .012;
    var far = layer === 0;

    // Bake the base density once, then compare three cached samples toward the light.
    for (var y = 0; y < 160; y++) {
      for (var x = 0; x < 512; x++) {
        densityField[y * 512 + x] = cloudDensity(x, y, layer, thresholdShift);
      }
    }
    for (var py = 0; py < 160; py++) {
      for (var px = 0; px < 512; px++) {
        var density = densityField[py * 512 + px];
        var lightA = densityField[Math.max(0, py - 2) * 512 + ((px + 3) % 512)];
        var lightB = densityField[Math.max(0, py - 4) * 512 + ((px + 6) % 512)];
        var lightC = densityField[Math.max(0, py - 6) * 512 + ((px + 9) % 512)];
        var relief = (density - lightA) * .48 + (density - lightB) * .34 + (density - lightC) * .18;
        var lit = clamp01(.43 + relief * 3.6);
        var hollow = clamp01(.55 - relief * 2.8);
        var shadow = far ? [56, 72, 137] : [7, 18, 54];
        var mid = far ? [118, 139, 195] : [42, 57, 113];
        var crest = far ? [206, 221, 255] : [190, 211, 255];
        var shade = clamp01(density * (.42 + hollow * .25));
        var r = shadow[0] + (mid[0] - shadow[0]) * shade;
        var g = shadow[1] + (mid[1] - shadow[1]) * shade;
        var b = shadow[2] + (mid[2] - shadow[2]) * shade;
        var highlight = density > .18 ? lit * Math.pow(density, 1.7) : 0;
        r += (crest[0] - r) * highlight;
        g += (crest[1] - g) * highlight;
        b += (crest[2] - b) * highlight;
        var index = (py * 512 + px) * 4;
        data[index] = r;
        data[index + 1] = g;
        data[index + 2] = b;
        data[index + 3] = Math.round(density * (far ? 160 : 245));
      }
    }
    context.putImageData(pixels, 0, 0);
    return texture;
  }
  function makeFlightTextures() {
    if (flightTextures.length || !flightCanvas) return;
    for (var i = 0; i < 4; i++) flightTextures.push(bakeCloudTexture(i));
  }
  function sizeFlightCanvas() {
    if (!flightCanvas || !flightCtx || !flightWindow) return;
    var rect = flightWindow.getBoundingClientRect();
    var layoutWidth = flightWindow.clientWidth || rect.width;
    var layoutHeight = flightWindow.clientHeight || rect.height;
    if (!layoutWidth || !layoutHeight) return;
    flightWidth = layoutWidth;
    flightHeight = layoutHeight;
    flightDpr = Math.min(window.devicePixelRatio || 1, 1.65);
    var width = Math.round(flightWidth * flightDpr);
    var height = Math.round(flightHeight * flightDpr);
    if (flightCanvas.width !== width || flightCanvas.height !== height) {
      flightCanvas.width = width;
      flightCanvas.height = height;
    }
    flightCtx.setTransform(flightDpr, 0, 0, flightDpr, 0, 0);
    drawFlightScene(0);
  }
  function drawWing(ctx, w, h) {
    ctx.save();
    ctx.shadowColor = "rgba(1,8,27,.48)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
    var wing = ctx.createLinearGradient(0, h * .55, w, h * .98);
    wing.addColorStop(0, "#e3edff");
    wing.addColorStop(.22, "#91acd9");
    wing.addColorStop(.48, "#38558d");
    wing.addColorStop(.74, "#102b5d");
    wing.addColorStop(1, "#071a43");
    ctx.beginPath();
    ctx.moveTo(-w * .2, h * .95);
    ctx.lineTo(w * .84, h * .49);
    ctx.lineTo(w * 1.08, h * .57);
    ctx.lineTo(w * .29, h * 1.08);
    ctx.closePath();
    ctx.fillStyle = wing;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = Math.max(1.5, w * .003);
    ctx.strokeStyle = "rgba(226,239,255,.56)";
    ctx.beginPath();
    ctx.moveTo(-w * .12, h * .92);
    ctx.lineTo(w * .85, h * .49);
    ctx.stroke();
    ctx.strokeStyle = "rgba(3,13,42,.58)";
    ctx.lineWidth = Math.max(2, w * .004);
    for (var f = 1; f <= 3; f++) {
      var p = f / 4;
      ctx.beginPath();
      ctx.moveTo(w * (.85 - p * .34), h * (.49 + p * .16));
      ctx.lineTo(w * (.29 + p * .43), h * (1.08 - p * .13));
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(225,237,255,.24)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * .18, h * .78);
    ctx.lineTo(w * .87, h * .53);
    ctx.moveTo(w * .28, h * .86);
    ctx.lineTo(w * .91, h * .57);
    ctx.stroke();
    var winglet = ctx.createLinearGradient(w * .84, h * .38, w, h * .65);
    winglet.addColorStop(0, "#e7f0ff");
    winglet.addColorStop(.35, "#6d8fc8");
    winglet.addColorStop(1, "#0b2352");
    ctx.beginPath();
    ctx.moveTo(w * .84, h * .49);
    ctx.lineTo(w * .91, h * .33);
    ctx.quadraticCurveTo(w * .94, h * .28, w * .99, h * .3);
    ctx.lineTo(w * 1.015, h * .59);
    ctx.lineTo(w * 1.08, h * .57);
    ctx.closePath();
    ctx.fillStyle = winglet;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * .91, h * .34);
    ctx.lineTo(w * .99, h * .31);
    ctx.stroke();
    ctx.restore();
    var lightX = w * .985, lightY = h * .55;
    var glow = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, w * .055);
    glow.addColorStop(0, "rgba(69,255,157,.9)");
    glow.addColorStop(1, "rgba(69,255,157,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(lightX - w * .06, lightY - w * .06, w * .12, w * .12);
    ctx.fillStyle = "#75ffb8";
    ctx.beginPath();
    ctx.arc(lightX, lightY, Math.max(2, w * .004), 0, Math.PI * 2);
    ctx.fill();
  }
  function drawFlightScene(time) {
    if (!flightCtx || !flightWidth || !flightHeight) return;
    var ctx = flightCtx, w = flightWidth, h = flightHeight;
    ctx.clearRect(0, 0, w, h);
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0a1747");
    sky.addColorStop(.28, "#344b8a");
    sky.addColorStop(.52, "#758cc8");
    sky.addColorStop(.72, "#b4c6ed");
    sky.addColorStop(1, "#dbeaff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // The soft horizon light has no hard circular edge or visible sun disc.
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    var glow = ctx.createRadialGradient(w * .5, h * .635, 0, w * .5, h * .635, w * .65);
    glow.addColorStop(0, "rgba(230,239,255,.42)");
    glow.addColorStop(.22, "rgba(190,211,255,.2)");
    glow.addColorStop(.7, "rgba(145,177,239,.055)");
    glow.addColorStop(1, "rgba(145,177,239,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    if (flightTextures.length) {
      var positions = [.405, .455, .505, .555];
      var heights = [.19, .255, .34, .44];
      var speeds = [.000006, .000015, .000028, .000044];
      for (var i = 0; i < flightTextures.length; i++) {
        var layerWidth = w * (1.05 + i * .34);
        var layerHeight = h * heights[i];
        var y = h * positions[i];
        var shift = ((time * speeds[i] * layerWidth) % layerWidth);
        ctx.globalAlpha = .83 + i * .045;
        ctx.drawImage(flightTextures[i], -shift, y, layerWidth, layerHeight);
        ctx.drawImage(flightTextures[i], layerWidth - shift, y, layerWidth, layerHeight);
      }
      ctx.globalAlpha = 1;
    }

    // A cool vertical veil is painted into the canvas behind the live HTML copy.
    var veil = ctx.createLinearGradient(0, 0, 0, h * .7);
    veil.addColorStop(0, "rgba(3,12,42,.64)");
    veil.addColorStop(.60, "rgba(5,17,51,.48)");
    veil.addColorStop(.76, "rgba(5,17,51,0)");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);

    drawWing(ctx, w, h);
  }
  function flightShouldRun() {
    return !!flightCanvas && !reduceMotion && flightVisible && !flightPaused && !document.hidden;
  }
  function flightFrame(time) {
    flightRaf = 0;
    if (!flightShouldRun()) return;
    drawFlightScene(time || 0);
    flightRaf = window.requestAnimationFrame(flightFrame);
  }
  function startFlight() {
    if (!flightShouldRun() || flightRaf) return;
    flightRaf = window.requestAnimationFrame(flightFrame);
  }
  function stopFlight() {
    if (flightRaf) window.cancelAnimationFrame(flightRaf);
    flightRaf = 0;
    if (flightCtx && flightWidth && flightHeight) drawFlightScene(0);
  }
  if (flightCanvas && flightWindow && flightCtx) {
    makeFlightTextures();
    sizeFlightCanvas();
    if ("ResizeObserver" in window) {
      var flightResizeObserver = new ResizeObserver(sizeFlightCanvas);
      flightResizeObserver.observe(flightWindow);
    } else {
      window.addEventListener("resize", sizeFlightCanvas);
    }
    if ("IntersectionObserver" in window) {
      var flightObserver = new IntersectionObserver(function (entries) {
        flightVisible = !!entries[0] && entries[0].isIntersecting;
        if (flightShouldRun()) startFlight(); else stopFlight();
      }, { threshold: .01 });
      flightObserver.observe(flightSection || flightWindow);
    } else {
      flightVisible = true;
    }
    if (reduceMotion) drawFlightScene(0);
    else startFlight();
    document.addEventListener("visibilitychange", function () {
      if (flightShouldRun()) startFlight(); else stopFlight();
    });
  }

  function updateFlightProgress() {
    if (!flightSection || reduceMotion) return;
    var rect = flightSection.getBoundingClientRect();
    var sectionStart = window.scrollY + rect.top;
    var range = Math.max(1, flightSection.offsetHeight - window.innerHeight);
    var progress = clamp01((window.scrollY - sectionStart) / range);
    flightSection.style.setProperty("--p", progress.toFixed(4));
  }
  var flightProgressQueued = false;
  if (flightSection && !reduceMotion) {
    updateFlightProgress();
    window.addEventListener("scroll", function () {
      if (flightProgressQueued) return;
      flightProgressQueued = true;
      window.requestAnimationFrame(function () {
        updateFlightProgress();
        flightProgressQueued = false;
      });
    }, { passive: true });
    window.addEventListener("resize", updateFlightProgress, { passive: true });
  }

  // Liquid-glass highlight follows only fine pointers; no tracking loop is used.
  if (window.matchMedia && window.matchMedia("(hover:hover) and (pointer:fine)").matches) {
    document.querySelectorAll(".verre").forEach(function (surface) {
      surface.addEventListener("pointermove", function (event) {
        var rect = surface.getBoundingClientRect();
        surface.style.setProperty("--glass-x", ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + "%");
        surface.style.setProperty("--glass-y", ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + "%");
      }, { passive: true });
      surface.addEventListener("pointerleave", function () {
        surface.style.setProperty("--glass-x", "50%");
        surface.style.setProperty("--glass-y", "50%");
      }, { passive: true });
    });
  }

  // The active camera frame follows the step nearest the viewport centre.
  var methodSection = document.querySelector("[data-method-section]");
  if (methodSection) {
    var methodSteps = Array.prototype.slice.call(methodSection.querySelectorAll("[data-method-step]"));
    var methodPhotos = Array.prototype.slice.call(methodSection.querySelectorAll("[data-method-photo]"));
    var methodCount = methodSection.querySelector("[data-method-count]");
    var methodTimecode = methodSection.querySelector("[data-method-timecode]");
    var methodLabel = methodSection.querySelector("[data-method-label]");
    var methodSegments = Array.prototype.slice.call(methodSection.querySelectorAll(".method-segments i"));
    var methodTitles = ["CADRER LE PROJET", "EXAMINER LES FORMATIONS", "PRÉPARER LE DOSSIER", "SUIVRE LA CANDIDATURE", "PRÉPARER LE DÉPART"];
    function refreshMethodFrame() {
      var middle = window.innerHeight * .5;
      var best = 0, distance = Infinity;
      methodSteps.forEach(function (step, index) {
        var rect = step.getBoundingClientRect();
        var d = Math.abs(rect.top + rect.height * .5 - middle);
        if (d < distance) { distance = d; best = index; }
      });
      methodSteps.forEach(function (step, index) {
        if (index === best) step.setAttribute("aria-current", "step");
        else step.removeAttribute("aria-current");
        step.classList.toggle("is-active", index === best);
      });
      methodPhotos.forEach(function (photo, index) {
        photo.classList.toggle("is-active", index === best);
      });
      methodSegments.forEach(function (segment, index) {
        segment.classList.toggle("is-active", index === best);
        segment.classList.toggle("is-complete", index < best);
      });
      if (methodCount) methodCount.textContent = "ÉTAPE 0" + (best + 1) + " / 05";
      if (methodLabel) methodLabel.textContent = methodTitles[best];
      if (methodTimecode) {
        var bounds = methodSection.getBoundingClientRect();
        var progress = clamp01((window.innerHeight * .5 - bounds.top) / Math.max(1, methodSection.offsetHeight));
        var frames = Math.round(progress * 24 * 60 * 60);
        var hours = Math.floor(frames / 86400);
        var minutes = Math.floor((frames % 86400) / 1440);
        var seconds = Math.floor((frames % 1440) / 24);
        var frame = frames % 24;
        methodTimecode.textContent = "REC " + [hours,minutes,seconds,frame].map(function (n) { return String(n).padStart(2,"0"); }).join(":");
      }
    }
    var methodQueued = false;
    function queueMethodRefresh() {
      if (methodQueued) return;
      methodQueued = true;
      window.requestAnimationFrame(function () {
        refreshMethodFrame();
        methodQueued = false;
      });
    }
    refreshMethodFrame();
    window.addEventListener("scroll", queueMethodRefresh, { passive: true });
    window.addEventListener("resize", queueMethodRefresh, { passive: true });
    methodSteps.forEach(function (step, index) {
      step.addEventListener("focusin", function () {
        methodSteps.forEach(function (item, current) {
          if (current === index) item.setAttribute("aria-current", "step");
          else item.removeAttribute("aria-current");
          item.classList.toggle("is-active", current === index);
        });
        methodPhotos.forEach(function (photo, current) { photo.classList.toggle("is-active", current === index); });
        methodSegments.forEach(function (segment, current) {
          segment.classList.toggle("is-active", current === index);
          segment.classList.toggle("is-complete", current < index);
        });
        if (methodCount) methodCount.textContent = "ÉTAPE 0" + (index + 1) + " / 05";
        if (methodLabel) methodLabel.textContent = methodTitles[index];
      });
    });
  }

  function initCriteriaArc(container, gsapInstance, ScrollTriggerInstance) {
    var svg = container.querySelector(".criteria-arcs");
    var basePath = svg && svg.querySelector(".criteria-arc-dots");
    var maskPath = svg && svg.querySelector(".criteria-arc-mask-path");
    var cards = Array.prototype.slice.call(container.querySelectorAll(".criteria-step"));
    if (!svg || !basePath || !maskPath || cards.length < 2) return;

    function layoutArcs() {
      var width = container.clientWidth;
      var height = container.clientHeight;
      if (!width || !height) return;
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
      svg.setAttribute("width", width);
      svg.setAttribute("height", height);
      var points = cards.map(function (card) {
        var dot = card.querySelector(".criteria-dot");
        return {
          x: card.offsetLeft + (dot ? dot.offsetLeft + dot.offsetWidth / 2 : card.offsetWidth / 2),
          y: card.offsetTop + (dot ? dot.offsetTop + dot.offsetHeight / 2 : 12)
        };
      });
      var commands = [];
      for (var i = 0; i < points.length - 1; i++) {
        var a = points[i], b = points[i + 1];
        var controlX, controlY;
        if (Math.abs(b.x - a.x) < 45) {
          controlX = a.x + 34;
          controlY = (a.y + b.y) / 2;
        } else {
          controlX = (a.x + b.x) / 2;
          controlY = Math.min(a.y, b.y) - 55;
        }
        commands.push("M " + a.x + " " + a.y + " Q " + controlX + " " + controlY + " " + b.x + " " + b.y);
      }
      var d = commands.join(" ");
      basePath.setAttribute("d", d);
      maskPath.setAttribute("d", d);
      maskPath.style.strokeDashoffset = reduceMotion || !gsapInstance ? "0" : "1";
      if (gsapInstance && ScrollTriggerInstance && !reduceMotion) {
        ScrollTriggerInstance.refresh();
      }
    }

    layoutArcs();
    if ("ResizeObserver" in window) {
      var arcObserver = new ResizeObserver(layoutArcs);
      arcObserver.observe(container);
      cards.forEach(function (card) { arcObserver.observe(card); });
    } else {
      window.addEventListener("resize", layoutArcs);
    }

    if (gsapInstance && ScrollTriggerInstance && !reduceMotion) {
      var mm = gsapInstance.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", function () {
        maskPath.style.strokeDashoffset = "1";
        var timeline = gsapInstance.timeline({
          scrollTrigger: {
            trigger: container,
            start: "top 72%",
            end: "bottom 54%",
            scrub: 1
          }
        });
        cards.forEach(function (card, index) {
          timeline.fromTo(card, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .42, ease: "none" }, index * .72);
          if (index < cards.length - 1) {
            timeline.to(maskPath, { strokeDashoffset: 1 - ((index + 1) / (cards.length - 1)), duration: .3, ease: "none" }, index * .72 + .42);
          }
        });
        return function () { timeline.scrollTrigger && timeline.scrollTrigger.kill(); timeline.kill(); };
      });
    } else {
      cards.forEach(function (card) { card.style.opacity = "1"; card.style.visibility = "visible"; });
      maskPath.style.strokeDashoffset = "0";
    }
  }

  // Motion system. The content stays visible without GSAP or with reduced motion.
  gsapReady = !reduceMotion && window.gsap && window.ScrollTrigger;
  if (gsapReady) {
    var gsap = window.gsap;
    var ScrollTrigger = window.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);

    var heroItems = document.querySelectorAll(".home-hero [data-intro]:not([data-title-reveal])");
    if (heroItems.length) {
      gsap.from(heroItems, {
        y: 26,
        opacity: 0,
        duration: 0.85,
        stagger: 0.13,
        ease: "power3.out",
        clearProps: "all",
        delay: 0.12
      });
    }
    var heroVisual = document.querySelector(".hero-visual");
    if (heroVisual) {
      gsap.from(heroVisual, {
        opacity: 0,
        scale: 0.94,
        y: 24,
        duration: 1.15,
        ease: "power3.out",
        delay: 0.18,
        clearProps: "all"
      });
    }

    document.querySelectorAll("[data-reveal]").forEach(function (element) {
      gsap.from(element, {
        y: 34,
        opacity: 0,
        duration: 0.82,
        ease: "power3.out",
        clearProps: "all",
        scrollTrigger: {
          trigger: element,
          start: "top 86%",
          once: true
        }
      });
    });

    document.querySelectorAll("[data-image-reveal]").forEach(function (figure) {
      var image = figure.querySelector("img");
      if (!image) return;
      gsap.fromTo(image,
        { clipPath: "inset(0 0 0 100%)", scale: 1.1 },
        {
          clipPath: "inset(0 0 0 0%)",
          scale: 1,
          duration: 1.15,
          ease: "power3.inOut",
          clearProps: "clipPath,transform",
          scrollTrigger: { trigger: figure, start: "top 82%", once: true }
        }
      );
    });

    // Secondary pages keep their own composition while sharing the same restrained reveal rhythm.
    var pageHeroItems = document.querySelectorAll(".page-hero-copy > *:not([data-title-reveal]), .about-hero-grid > div:first-child > *:not([data-title-reveal]), .contact-hero-grid > div:first-child > *:not([data-title-reveal])");
    if (pageHeroItems.length) {
      gsap.from(pageHeroItems, {
        y: 24, opacity: 0, duration: 0.82, stagger: 0.1,
        ease: "power3.out", clearProps: "all"
      });
    }
    var editorialGroups = [
      ".steps-list > li",
      ".study-criteria-list > article",
      ".travel-brief-list > div",
      ".destination-row",
      ".travel-services > article",
      ".organization-facts > div",
      ".team-list > article",
      ".faq-list > details"
    ];
    editorialGroups.forEach(function (selector) {
      var items = document.querySelectorAll(selector);
      if (!items.length) return;
      gsap.from(items, {
        y: 24, opacity: 0, duration: 0.72, stagger: 0.07,
        ease: "power2.out", clearProps: "all",
        scrollTrigger: { trigger: items[0].parentElement, start: "top 84%", once: true }
      });
    });
    document.querySelectorAll(".page-hero-visual").forEach(function (figure) {
      gsap.from(figure, {
        opacity: 0, scale: 0.96, duration: 1.05, ease: "power3.out", clearProps: "all"
      });
    });

    var criteriaContainer = document.querySelector(".criteria-steps");
    if (criteriaContainer) initCriteriaArc(criteriaContainer, gsap, ScrollTrigger);

    // Gentle depth for photography. No fake smooth scrolling or perpetual motion.
    document.querySelectorAll(".destination-main img,.page-hero-visual img").forEach(function (image) {
      gsap.fromTo(image, { scale: 1.08 }, {
        scale: 1,
        ease: "none",
        scrollTrigger: { trigger: image, start: "top bottom", end: "bottom top", scrub: 0.5 }
      });
    });

    window.addEventListener("load", function () { ScrollTrigger.refresh(); }, { once: true });
  } else {
    var criteriaFallback = document.querySelector(".criteria-steps");
    if (criteriaFallback) initCriteriaArc(criteriaFallback, null, null);
    if ("IntersectionObserver" in window) {
    // Graceful non-animated fallback: no content is hidden.
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll("[data-reveal],[data-image-reveal]").forEach(function (element) {
      observer.observe(element);
    });
    }
  }


  // Contact form keeps the existing WhatsApp-first workflow; the site stores no lead data.
  var form = $("contactForm");
  if (!form) return;

  var requestType = $("requestType");
  var status = $("formStatus");

  function toggleFields(selector, visible) {
    form.querySelectorAll(selector).forEach(function (wrapper) {
      wrapper.hidden = !visible;
      var control = wrapper.querySelector("input, select, textarea");
      if (control) {
        control.required = visible && (
          control.id === "level" ||
          control.id === "field" ||
          control.id === "tourismService"
        );
      }
    });
  }

  function updateFields() {
    var tourism = requestType && requestType.value === "tourism";
    toggleFields(".study-field", !tourism);
    toggleFields(".tourism-field", tourism);

    var cityField = $("cityField");
    if (cityField) cityField.hidden = tourism;

    var message = $("message");
    if (message) {
      message.placeholder = tourism
        ? "Ex. Nous souhaitons organiser un séjour de découverte en famille."
        : "Ex. Je souhaite étudier la médecine après mon baccalauréat.";
    }

    var submit = $("contactSubmitBtn");
    if (submit) {
      submit.innerHTML = tourism
        ? "Préparer ma demande voyage sur WhatsApp <span aria-hidden=\"true\">↗</span>"
        : "Préparer mon message WhatsApp <span aria-hidden=\"true\">↗</span>";
    }
  }

  if (requestType) {
    var params = new URLSearchParams(window.location.search);
    if (params.get("projet") === "tourisme") requestType.value = "tourism";
    if (params.get("projet") === "etudes") requestType.value = "study";
    requestType.addEventListener("change", updateFields);
    updateFields();
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;

    var first = $("firstName").value.trim();
    var last = $("lastName").value.trim();
    var phone = $("whatsapp").value.trim();
    var type = requestType ? requestType.value : "study";
    var message = $("message").value.trim();
    var lines;

    if (type === "tourism") {
      lines = [
        "Bonjour HEVAE,",
        "",
        "Je souhaite me renseigner sur un projet de tourisme / voyage.",
        "",
        "Prénom : " + first,
        "Nom : " + last,
        "WhatsApp : " + phone,
        "Type de projet : " + $("tourismService").value,
        "Destination / zone : " + ($("tourismDestination").value.trim() || "À préciser"),
        "Période souhaitée : " + ($("tourismDates").value.trim() || "À préciser"),
        "Nombre de voyageurs : " + ($("tourismTravelers").value || "À préciser"),
        "Budget indicatif : " + ($("tourismBudget").value.trim() || "Non communiqué"),
        message ? "Projet / question : " + message : "",
        "",
        "Merci de m’indiquer les prochaines possibilités."
      ];
    } else {
      lines = [
        "Bonjour HEVAE,",
        "",
        "Je souhaite me renseigner sur mon projet d’études en Russie.",
        "",
        "Prénom : " + first,
        "Nom : " + last,
        "WhatsApp : " + phone,
        "Niveau : " + $("level").value,
        "Filière : " + $("field").value,
        "Année de rentrée envisagée : " + ($("studyYear").value || "À préciser"),
        "Ville envisagée : " + ($("city").value || "Je ne sais pas encore"),
        message ? "Projet / question : " + message : "",
        "",
        "Merci de m’indiquer les prochaines étapes."
      ];
    }

    var body = lines.filter(Boolean).join("\n");
    var url = "https://wa.me/22368818082?text=" + encodeURIComponent(body);
    window.open(url, "_blank", "noopener,noreferrer");

    if (status) {
      status.hidden = false;
      status.textContent = "Votre message est prêt. Si WhatsApp ne s’est pas ouvert, autorisez les fenêtres contextuelles puis réessayez.";
    }
  });
})();