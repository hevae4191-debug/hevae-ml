import { chromium } from "playwright";
import fs from "node:fs/promises";

const base = process.env.HEVAE_PREVIEW_URL || "http://127.0.0.1:4173";
const out = "artifacts";
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const failures = [];
const results = {};

async function collectPageErrors(page, label) {
  page.on("pageerror", error => failures.push(label + " JS: " + error.message));
}
async function gotoPage(page, url) {
  const response = await page.goto(url, { waitUntil: "networkidle", timeout: 45000 });
  if (!response || !response.ok()) failures.push(url + " returned " + (response && response.status()));
  await page.waitForTimeout(1200);
}
async function metrics(page) {
  return page.evaluate(() => {
    const flight = document.querySelector(".flight-window");
    const canvas = document.querySelector(".flight-canvas");
    const methodSteps = [...document.querySelectorAll("[data-method-step]")];
    const methodPhotos = [...document.querySelectorAll("[data-method-photo]")];
    const arcs = document.querySelector(".criteria-arc-dots");
    return {
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      overflowX: (() => {
        const rootOverflow = getComputedStyle(document.documentElement).overflowX;
        const bodyOverflow = getComputedStyle(document.body).overflowX;
        const hasHorizontalExcess = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth + 1;
        const isClipped = [rootOverflow, bodyOverflow].some(value => value === "hidden" || value === "clip");
        return hasHorizontalExcess && !isClipped;
      })(),
      horizontalOverflowProbe: (() => ({
        scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        viewportWidth: innerWidth,
        rootOverflowX: getComputedStyle(document.documentElement).overflowX,
        bodyOverflowX: getComputedStyle(document.body).overflowX
      }))(),
      typography: (() => {
        const heading = document.querySelector("h1");
        const paragraph = document.querySelector(".page-lead,.hero-lead,main p:not(.eyebrow)");
        const h = heading ? getComputedStyle(heading) : null;
        const p = paragraph ? getComputedStyle(paragraph) : null;
        const loaded = [...document.fonts].filter(face => face.family.toLowerCase().includes("satoshi") && face.status === "loaded");
        return {
          headingFamily: h && h.fontFamily,
          headingWeight: h && h.fontWeight,
          headingStyle: h && h.fontStyle,
          headingShadow: h && h.textShadow,
          paragraphFamily: p && p.fontFamily,
          loadedSatoshiFaces: loaded.length,
          fontReady: document.fonts.status
        };
      })(),
      depth: (() => {
        const heading = document.querySelector("h1");
        const section = document.querySelector("main section");
        const image = document.querySelector(".page-hero-visual img,.method-photo,.flight-canvas");
        const lightSurface = document.querySelector(".section-paper,.section-ivory,.page-hero,.intro-band");
        const blueSurface = document.querySelector(".section-deep,.method-section,.faq-premium,.about-hero,.contact-hero,.closing-section,.home-hero.flight-hero");
        const route = document.querySelector(".route-trail,.route-globe svg path");
        const offerItem = document.querySelector(".offer-panel li");
        const marker = offerItem && getComputedStyle(offerItem, "::before");
        return {
          sectionBackground: section && getComputedStyle(section).backgroundImage,
          headingShadow: heading && getComputedStyle(heading).textShadow,
          imageShadow: image && getComputedStyle(image).boxShadow,
          lightSurfaceBackground: lightSurface && getComputedStyle(lightSurface).backgroundImage,
          lightSurfaceShadow: lightSurface && getComputedStyle(lightSurface).boxShadow,
          blueSurfaceBackground: blueSurface && getComputedStyle(blueSurface).backgroundImage,
          blueSurfaceShadow: blueSurface && getComputedStyle(blueSurface).boxShadow,
          decorativeMarkCount: document.querySelectorAll(".eyebrow-mark").length,
          visibleDashText: /[—–]/.test(document.body.innerText),
          routeStrokeDash: route && getComputedStyle(route).strokeDasharray,
          offerMarker: marker ? { content: marker.content, width: marker.width, height: marker.height, radius: marker.borderRadius } : null
        };
      })(),
      header: (() => {
        const header = document.querySelector(".site-header");
        const nav = document.querySelector(".primary-nav a");
        return {
          compact: header && header.classList.contains("is-solide"),
          background: header && getComputedStyle(header).backgroundColor,
          navColor: nav && getComputedStyle(nav).color
        };
      })(),
      contactPanel: (() => {
        const panel = document.querySelector(".contact-direct");
        const row = panel && panel.querySelector(":scope > div");
        return {
          panelBackground: panel && getComputedStyle(panel).backgroundColor,
          rowBackground: row && getComputedStyle(row).backgroundColor,
          rowShadow: row && getComputedStyle(row).boxShadow
        };
      })(),
      conversion: (() => {
        const action = document.querySelector(".header-actions .portal-link");
        const imageCard = document.querySelector(".image-caption-panel");
        const imageHost = imageCard && imageCard.closest(".home-feature-image");
        const imageCardRect = imageCard && imageCard.getBoundingClientRect();
        const imageHostRect = imageHost && imageHost.getBoundingClientRect();
        const offer = document.querySelector(".offer-panel");
        const offerStyle = offer && getComputedStyle(offer);
        return {
          headerActionText: action && action.innerText.trim(),
          headerActionHref: action && action.getAttribute("href"),
          studentLinkColor: document.querySelector(".header-actions .student-link") && getComputedStyle(document.querySelector(".header-actions .student-link")).color,
          imageCard: imageCard && imageCardRect && imageHostRect ? {
            left: Math.round(imageCardRect.left),
            right: Math.round(imageCardRect.right),
            hostLeft: Math.round(imageHostRect.left),
            hostRight: Math.round(imageHostRect.right),
            scrollWidth: imageCard.scrollWidth,
            clientWidth: imageCard.clientWidth,
            backdropFilter: getComputedStyle(imageCard).backdropFilter
          } : null,
          offerPanel: offerStyle ? {
            backdropFilter: offerStyle.backdropFilter,
            backgroundImage: offerStyle.backgroundImage,
            borderColor: offerStyle.borderTopColor,
            radius: offerStyle.borderTopLeftRadius
          } : null,
          studyYearField: !!document.querySelector("#studyYear"),
          tourismDateField: !!document.querySelector("#tourismDates"),
          tourismTravelerField: !!document.querySelector("#tourismTravelers"),
          tourismBudgetField: !!document.querySelector("#tourismBudget")
        };
      })(),
      flight: flight ? {
        width: Math.round(flight.getBoundingClientRect().width),
        height: Math.round(flight.getBoundingClientRect().height),
        aspect: Number((flight.getBoundingClientRect().width / flight.getBoundingClientRect().height).toFixed(3)),
        canvas: canvas ? { width: canvas.width, height: canvas.height } : null
      } : null,
      methodSteps: methodSteps.length,
      methodCurrent: methodSteps.findIndex(step => step.getAttribute("aria-current") === "step"),
      methodImages: methodPhotos.map(image => ({ src: image.currentSrc, loaded: image.complete && image.naturalWidth > 0, width: image.naturalWidth })),
      arcPath: arcs ? arcs.getAttribute("d") : null,
      faqCount: document.querySelectorAll(".faq-premium details[name='faq']").length,
      textLayout: (() => {
        const panels = [...document.querySelectorAll("main .offer-panel, main .destination-row, main .travel-services article, main .catalogue-card, main .check-list li, main .steps-list li")];
        const clipped = panels.filter(el => {
          const style = getComputedStyle(el);
          return (style.overflowY === "hidden" || style.overflowY === "clip") && el.scrollHeight > el.clientHeight + 2;
        }).map(el => ({ selector: el.className || el.tagName, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
        const copy = [...document.querySelectorAll("main .page-lead, main .hero-lead, main .home-feature-copy p:not(.eyebrow), main .body-copy p, main .destination-row p, main .offer-panel li, main .offer-clarity, main .offer-exclusion, main .faq-list details p, main .catalogue-card-description, main .travel-services p")].filter(el => getComputedStyle(el).display !== "none");
        const sizes = copy.map(el => parseFloat(getComputedStyle(el).fontSize)).filter(Number.isFinite);
        return { clipped, minimumKeyTextPx: sizes.length ? Math.min(...sizes) : null, checkedCopyBlocks: copy.length };
      })(),
      titleReveal: (() => {
        const title = document.querySelector("[data-title-reveal]");
        if (!title) return null;
        const rects = [...title.querySelectorAll(".hevae-title-line")].map(line => {
          const rect = line.getBoundingClientRect();
          return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), text: line.innerText.trim() };
        });
        return {
          text: title.innerText.trim(),
          visible: getComputedStyle(title).visibility !== "hidden",
          masks: title.querySelectorAll(".hevae-title-line-mask").length,
          textWrap: getComputedStyle(title).textWrap,
          lines: rects.length,
          rects,
          ariaLabel: title.getAttribute("aria-label"),
          accentTextFill: (() => { const accent = title.querySelector("em"); return accent ? getComputedStyle(accent).webkitTextFillColor : null; })(),
          minimumWordOpacity: (() => {
            const values = [...title.querySelectorAll(".hevae-title-word")].map(word => parseFloat(getComputedStyle(word).opacity));
            return values.length ? Math.min(...values) : 1;
          })(),
          activeLineTweens: window.gsap ? [...title.querySelectorAll(".hevae-title-line")].filter(line => gsap.isTweening(line)).length : 0
        };
      })(),
      catalogue: (() => {
        const catalogue = document.querySelector("[data-hevae-catalogue]");
        const cards = catalogue ? [...catalogue.querySelectorAll("[data-catalogue-card]")] : [];
        return {
          totalCards: cards.length,
          visibleCards: cards.filter(card => !card.hidden).length,
          filtersVisible: !!(catalogue && [...catalogue.querySelectorAll("[data-catalogue-filter]")].every(button => !button.hidden)),
          viewControlsVisible: !!(catalogue && [...catalogue.querySelectorAll("[data-catalogue-view]")].every(button => !button.hidden)),
          status: catalogue && catalogue.querySelector("[data-catalogue-status]") ? catalogue.querySelector("[data-catalogue-status]").textContent : null,
          gsapVersion: window.gsap && window.gsap.version,
          flipLoaded: !!window.Flip,
          splitTextLoaded: !!window.SplitText,
          revealTitles: document.querySelectorAll("[data-title-reveal]").length
        };
      })()
    };
  });
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await collectPageErrors(desktop, "desktop");
  await gotoPage(desktop, base + "/");
  await desktop.waitForTimeout(2600); // Allow font readiness and the complete initial title reveal before evidence.
  const mediaStatus = await desktop.evaluate(async () => {
    const images = [...document.querySelectorAll(".method-photo")];
    return Promise.all(images.map(async image => {
      image.loading = "eager";
      try { await image.decode(); return { src: image.currentSrc, loaded: true, width: image.naturalWidth }; }
      catch { return { src: image.currentSrc || image.src, loaded: false, width: image.naturalWidth }; }
    }));
  });
  const desktopMetrics = await metrics(desktop);
  desktopMetrics.methodImages = mediaStatus;
  results.desktop = desktopMetrics;
  if (!desktopMetrics.typography.headingFamily.toLowerCase().includes("satoshi")) failures.push("homepage heading is not using Satoshi");
  if (desktopMetrics.typography.headingStyle !== "normal") failures.push("homepage heading accent remains italic");
  if (Number(desktopMetrics.typography.headingWeight) < 700) failures.push("homepage heading is not using a professional display weight");
  if (!desktopMetrics.typography.headingShadow || desktopMetrics.typography.headingShadow === "none") failures.push("homepage heading has no dimensional depth");
  if (desktopMetrics.typography.loadedSatoshiFaces < 1) failures.push("Satoshi font files did not load");
  if (!desktopMetrics.depth.lightSurfaceBackground || !desktopMetrics.depth.lightSurfaceBackground.includes("radial-gradient")) failures.push("homepage light sections have no layered background lighting");
  if (!desktopMetrics.depth.lightSurfaceShadow || desktopMetrics.depth.lightSurfaceShadow === "none") failures.push("homepage light section has no surface depth");
  if (desktopMetrics.depth.decorativeMarkCount) failures.push("homepage still contains a decorative eyebrow dash");
  if (desktopMetrics.depth.visibleDashText) failures.push("homepage still contains decorative dash punctuation");
  if (desktopMetrics.depth.routeStrokeDash && desktopMetrics.depth.routeStrokeDash !== "none") failures.push("homepage route illustration still uses a dashed stroke");
  if (desktopMetrics.conversion.headerActionHref !== "contact.html" || !desktopMetrics.conversion.headerActionText.includes("conseiller")) failures.push("homepage header primary action does not lead to a counsellor enquiry");
  if (!desktopMetrics.conversion.studentLinkColor || !desktopMetrics.conversion.studentLinkColor.includes("222")) failures.push("homepage secondary student link lacks contrast on the navy header");
  if (desktopMetrics.conversion.imageCard) {
    const card = desktopMetrics.conversion.imageCard;
    if (card.left < card.hostLeft + 8 || card.right > card.hostRight - 8) failures.push("homepage image information card is clipped or outside its image");
    if (card.scrollWidth > card.clientWidth + 1) failures.push("homepage image information card text is clipped");
    if (!card.backdropFilter.includes("blur")) failures.push("homepage image information card is not using a frosted-glass surface");
  }
  await desktop.screenshot({ path: out + "/home-desktop.png", fullPage: false });

  if (!desktopMetrics.flight || desktopMetrics.flight.canvas.width < 1 || desktopMetrics.flight.canvas.height < 1) failures.push("desktop canvas missing or zero-sized");
  if (desktopMetrics.methodSteps !== 5) failures.push("method must contain five steps");
  if (desktopMetrics.overflowX) failures.push("desktop horizontal overflow");

  if (desktopMetrics.catalogue.totalCards !== 9) failures.push("homepage catalogue must contain exactly nine cards");
  if (!desktopMetrics.catalogue.filtersVisible || !desktopMetrics.catalogue.viewControlsVisible) failures.push("catalogue controls did not become visible after JavaScript started");
  if (desktopMetrics.catalogue.gsapVersion !== "3.15.0") failures.push("GSAP version is not pinned to 3.15.0");
  if (!desktopMetrics.catalogue.flipLoaded || !desktopMetrics.catalogue.splitTextLoaded) failures.push("Flip or SplitText did not load");
  if (desktopMetrics.catalogue.revealTitles < 2) failures.push("title reveal hooks are missing");
  if (!desktopMetrics.titleReveal || !desktopMetrics.titleReveal.visible) failures.push("initial SplitText title is not visible after reveal");
  if (desktopMetrics.titleReveal && desktopMetrics.titleReveal.textWrap !== "wrap") failures.push("SplitText title still uses an unsupported balanced text-wrap mode");
  if (desktopMetrics.titleReveal && desktopMetrics.titleReveal.masks !== desktopMetrics.titleReveal.lines) failures.push("SplitText lines do not each have a clipping mask");
  if (desktopMetrics.titleReveal && desktopMetrics.titleReveal.rects.some((rect, i, all) => i > 0 && rect.top < all[i - 1].bottom - 2)) failures.push("SplitText title lines overlap vertically after the reveal");
  if (desktopMetrics.titleReveal && desktopMetrics.titleReveal.minimumWordOpacity < 0.98) failures.push("SplitText word fade did not reach its final opacity before evidence");
  if (desktopMetrics.titleReveal && desktopMetrics.titleReveal.accentTextFill === "rgba(0, 0, 0, 0)") failures.push("SplitText accent words still use transparent gradient text fill");
  if (desktopMetrics.titleReveal && desktopMetrics.titleReveal.activeLineTweens > 0) failures.push("SplitText line reveal is still animating at evidence time");
  if (desktopMetrics.textLayout.clipped.length) failures.push("one or more content panels clip text: " + JSON.stringify(desktopMetrics.textLayout.clipped));
  if (desktopMetrics.textLayout.minimumKeyTextPx !== null && desktopMetrics.textLayout.minimumKeyTextPx < 13) failures.push("homepage key descriptive text is smaller than 13px");

  const catalogueRoot = desktop.locator("[data-hevae-catalogue]");
  if (await catalogueRoot.count()) {
    await catalogueRoot.scrollIntoViewIfNeeded();
    await desktop.locator('[data-catalogue-filter="voyages"]').click();
    await desktop.waitForTimeout(850);
    const visibleTravelCards = await desktop.locator("[data-catalogue-card]:visible").count();
    const travelStatus = await desktop.locator("[data-catalogue-status]").innerText();
    results.catalogueFilter = { visibleTravelCards, status: travelStatus };
    if (visibleTravelCards !== 3) failures.push("catalogue family filter did not show exactly three travel cards");
    if (!travelStatus.includes("3 parcours") || !travelStatus.includes("voyages et séjours")) failures.push("catalogue status did not announce active family and count");

    await desktop.locator('[data-catalogue-view="list"]').click();
    await desktop.waitForTimeout(1150);
    const listClass = await desktop.locator("[data-catalogue-grid]").evaluate(el => el.classList.contains("en-liste"));
    const priceAlign = await desktop.locator("[data-catalogue-card]:visible .catalogue-card-price").first().evaluate(el => getComputedStyle(el).textAlign);
    results.catalogueList = { listClass, priceAlign };
    if (!listClass) failures.push("catalogue list view did not activate");
    if (priceAlign !== "right") failures.push("wide catalogue list price is not aligned to the right");
    await desktop.screenshot({ path: out + "/catalogue-list-desktop.png", fullPage: false });

    await desktop.locator('[data-catalogue-filter="all"]').click();
    await desktop.locator('[data-catalogue-view="grid"]').click();
    await desktop.waitForTimeout(1000);
    if (await desktop.locator("[data-catalogue-card]:visible").count() !== 9) failures.push("catalogue all filter did not restore nine cards");
    if (await desktop.locator("[data-catalogue-grid]").evaluate(el => el.classList.contains("en-liste"))) failures.push("catalogue grid view did not restore");
    await desktop.screenshot({ path: out + "/catalogue-grid-desktop.png", fullPage: false });
  } else {
    failures.push("homepage service catalogue is missing");
  }

  // The animated arrow must not change the pill footprint.
  const pill = desktop.locator(".flight-copy .button-pill").first();
  const before = await pill.evaluate(element => element.getBoundingClientRect().width);
  await pill.hover();
  await desktop.waitForTimeout(650);
  const after = await pill.evaluate(element => element.getBoundingClientRect().width);
  results.pillWidth = { before, after, delta: Number((after - before).toFixed(3)) };
  if (Math.abs(after - before) > 0.75) failures.push("arrow pill changes width on hover");

  // Named native details should close the previous open answer.
  const faqs = desktop.locator(".faq-premium details");
  const faqTotal = await faqs.count();
  if (faqTotal < 4) failures.push("homepage FAQ has too few entries");
  await faqs.nth(0).locator("summary").click();
  if (!(await faqs.nth(0).evaluate(node => node.open))) failures.push("FAQ item failed to open");
  await faqs.nth(1).locator("summary").click();
  if (await faqs.nth(0).evaluate(node => node.open)) failures.push("named FAQ did not close the previous item");
  if (!(await faqs.nth(1).evaluate(node => node.open))) failures.push("second FAQ item failed to open");
  await desktop.screenshot({ path: out + "/home-faq-open.png", fullPage: false });

  // Scroll through the five-step method and ensure the camera state follows.
  await desktop.locator('[data-method-step="3"]').scrollIntoViewIfNeeded();
  await desktop.waitForTimeout(300);
  results.methodActiveAfterScroll = await desktop.locator('[data-method-step][aria-current="step"]').getAttribute("data-method-step");
  if (results.methodActiveAfterScroll === null) failures.push("method does not expose an active step");
  await desktop.screenshot({ path: out + "/home-method-desktop.png", fullPage: false });

  // At the end of the 220svh scene the porthole returns to 1:1 scale.
  const flightEndTarget = await desktop.evaluate(() => {
    const section = document.querySelector(".flight-hero");
    const rect = section.getBoundingClientRect();
    const documentTop = window.scrollY + rect.top;
    const target = documentTop + section.offsetHeight - innerHeight;
    window.scrollTo({ top: target, behavior: "instant" });
    return { documentTop, height: section.offsetHeight, target };
  });
  await desktop.waitForTimeout(350);
  const finalInfo = await desktop.evaluate(() => {
    const section = document.querySelector(".flight-hero");
    const stage = document.querySelector(".flight-stage");
    const windowFrame = document.querySelector(".flight-window");
    const sectionRect = section.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const frameRect = windowFrame.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      section: { top: Math.round(sectionRect.top), bottom: Math.round(sectionRect.bottom), height: Math.round(sectionRect.height) },
      stage: { top: Math.round(stageRect.top), bottom: Math.round(stageRect.bottom), position: getComputedStyle(stage).position },
      window: { top: Math.round(frameRect.top), bottom: Math.round(frameRect.bottom), width: Math.round(frameRect.width), height: Math.round(frameRect.height), aspect: frameRect.width / frameRect.height },
      progress: Number(getComputedStyle(section).getPropertyValue("--p"))
    };
  });
  const finalProgress = finalInfo.progress;
  const finalWindow = finalInfo.window;
  results.flightEnd = { target: flightEndTarget, ...finalInfo };
  await desktop.screenshot({ path: out + "/home-hublot-final.png", fullPage: false });
  if (finalProgress < .95) failures.push("flight window did not complete its scroll transition");
  if (Math.abs(finalWindow.aspect - (3 / 4.3)) > .04) failures.push("final porthole aspect ratio mismatch");

  const imageInfoCard = desktop.locator(".image-caption-panel");
  if (await imageInfoCard.count()) {
    await imageInfoCard.scrollIntoViewIfNeeded();
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: out + "/home-image-card.png", fullPage: false });
  } else {
    failures.push("homepage image information card is missing");
  }

  const study = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await collectPageErrors(study, "study");
  await gotoPage(study, base + "/etudes-russie.html");
  const studyMetrics = await metrics(study);
  results.study = studyMetrics;
  await study.screenshot({ path: out + "/studies-desktop.png", fullPage: false });
  await study.locator(".criteria-steps").scrollIntoViewIfNeeded();
  await study.waitForTimeout(250);
  await study.screenshot({ path: out + "/studies-criteria.png", fullPage: false });
  await study.locator(".offer-panel").scrollIntoViewIfNeeded();
  await study.waitForTimeout(200);
  await study.screenshot({ path: out + "/studies-offer-glass.png", fullPage: false });
  if (studyMetrics.overflowX) failures.push("study desktop horizontal overflow");
  if (studyMetrics.arcPath === null || !studyMetrics.arcPath.includes("Q")) failures.push("study SVG path is empty");
  if (studyMetrics.faqCount < 4) failures.push("study FAQ missing native named details");
  if (!studyMetrics.conversion.offerPanel || !studyMetrics.conversion.offerPanel.backdropFilter.includes("blur")) failures.push("study offer panel is not a frosted-glass surface");
  if (!studyMetrics.conversion.offerPanel || !studyMetrics.conversion.offerPanel.backgroundImage.includes("radial-gradient")) failures.push("study offer panel has no translucent layered lighting");

  // Mobile view checks layout, no overflow and the pinned photo strip.
  const secondaryPages = [
    { path: "/voyage-tourisme.html", name: "travel" },
    { path: "/a-propos.html", name: "about" },
    { path: "/contact.html", name: "contact" }
  ];
  for (const item of secondaryPages) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    await collectPageErrors(page, item.name);
    await gotoPage(page, base + item.path);
    const pageMetrics = await metrics(page);
    results[item.name] = pageMetrics;
    await page.screenshot({ path: out + "/" + item.name + "-desktop.png", fullPage: false });
    if (pageMetrics.overflowX) failures.push(item.name + " page horizontal overflow");
    if (pageMetrics.textLayout.clipped.length) failures.push(item.name + " text panels clip content: " + JSON.stringify(pageMetrics.textLayout.clipped));
    if (pageMetrics.textLayout.minimumKeyTextPx !== null && pageMetrics.textLayout.minimumKeyTextPx < 13) failures.push(item.name + " key descriptive text is smaller than 13px");
    if (!pageMetrics.typography.headingFamily.toLowerCase().includes("satoshi")) failures.push(item.name + " heading is not using Satoshi");
    if (pageMetrics.typography.headingStyle !== "normal") failures.push(item.name + " heading accent remains italic");
    if (Number(pageMetrics.typography.headingWeight) < 700) failures.push(item.name + " heading weight below 700");
    if (!pageMetrics.typography.headingShadow || pageMetrics.typography.headingShadow === "none") failures.push(item.name + " heading has no text depth");
    if (pageMetrics.typography.loadedSatoshiFaces < 1) failures.push(item.name + " Satoshi font files did not load");
    if (!pageMetrics.depth.lightSurfaceBackground || !pageMetrics.depth.lightSurfaceBackground.includes("radial-gradient")) failures.push(item.name + " light sections have no layered background lighting");
    if (!pageMetrics.depth.lightSurfaceShadow || pageMetrics.depth.lightSurfaceShadow === "none") failures.push(item.name + " light section has no surface depth");
    if (pageMetrics.depth.blueSurfaceBackground && !pageMetrics.depth.blueSurfaceBackground.includes("radial-gradient")) failures.push(item.name + " blue areas have no layered background lighting");
    if (pageMetrics.depth.blueSurfaceShadow && pageMetrics.depth.blueSurfaceShadow === "none") failures.push(item.name + " blue area has no surface depth");
    if (pageMetrics.depth.decorativeMarkCount) failures.push(item.name + " still contains a decorative eyebrow dash");
    if (pageMetrics.depth.visibleDashText) failures.push(item.name + " still contains decorative dash punctuation");
    if (pageMetrics.depth.routeStrokeDash && pageMetrics.depth.routeStrokeDash !== "none") failures.push(item.name + " route illustration still uses a dashed stroke");
    if (pageMetrics.header.compact && pageMetrics.header.background === "rgb(255, 255, 255)") failures.push(item.name + " compact header turned white behind white navigation");
    if (item.name === "contact" && pageMetrics.contactPanel.rowBackground !== "rgba(0, 0, 0, 0)") failures.push("contact details row has a conflicting opaque tile background");
    if (pageMetrics.conversion.headerActionHref !== "contact.html" || !pageMetrics.conversion.headerActionText.includes("conseiller")) failures.push(item.name + " header primary action does not lead to an enquiry");
    if (item.name === "contact") {
      for (const field of ["studyYearField", "tourismDateField", "tourismTravelerField", "tourismBudgetField"]) {
        if (!pageMetrics.conversion[field]) failures.push("contact form is missing " + field);
      }
      await page.locator("#requestType").selectOption("tourism");
      if (!(await page.locator("#tourismDates").isVisible())) failures.push("travel dates field is not shown for tourism enquiries");
      if (!(await page.locator("#tourismTravelers").isVisible())) failures.push("traveller count field is not shown for tourism enquiries");
      if (!(await page.locator("#tourismBudget").isVisible())) failures.push("travel budget field is not shown for tourism enquiries");
      if (!(await page.locator("#studyYear").isHidden())) failures.push("study year field is not hidden for tourism enquiries");
      await page.locator("#requestType").selectOption("study");
      if (!(await page.locator("#studyYear").isVisible())) failures.push("study year field is not shown for study enquiries");
    }
    await page.close();
  }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await collectPageErrors(mobile, "mobile");
  await gotoPage(mobile, base + "/");
  const mobileMetrics = await metrics(mobile);
  results.mobile = mobileMetrics;
  await mobile.screenshot({ path: out + "/home-mobile.png", fullPage: false });
  if (mobileMetrics.overflowX) failures.push("mobile horizontal overflow");

  if (mobileMetrics.catalogue.totalCards !== 9) failures.push("mobile catalogue must contain nine cards");
  if (mobileMetrics.textLayout.clipped.length) failures.push("mobile page clips content: " + JSON.stringify(mobileMetrics.textLayout.clipped));
  if (mobileMetrics.textLayout.minimumKeyTextPx !== null && mobileMetrics.textLayout.minimumKeyTextPx < 13) failures.push("mobile key descriptive text is smaller than 13px");
  await mobile.locator("[data-hevae-catalogue]").scrollIntoViewIfNeeded();
  await mobile.locator('[data-catalogue-view="list"]').click();
  await mobile.waitForTimeout(150);
  if (!(await mobile.locator("[data-catalogue-grid]").evaluate(el => el.classList.contains("en-liste")))) failures.push("mobile catalogue list mode failed");
  if (await mobile.locator("[data-catalogue-card]:visible").count() !== 9) failures.push("mobile catalogue view hid cards unexpectedly");
  if (!mobileMetrics.flight || Math.abs(mobileMetrics.flight.aspect - (3 / 4.3)) > 0.04) failures.push("mobile porthole aspect ratio mismatch");
  if (mobileMetrics.methodSteps !== 5) failures.push("mobile method steps missing");

  const mobileMethod = await mobile.locator(".method-viewfinder").evaluate(element => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return { position: style.position, top: style.top, width: rect.width, height: rect.height };
  });
  results.mobileMethod = mobileMethod;
  if (mobileMethod.position !== "sticky") failures.push("mobile method viewer is not sticky");

  // Reduced-motion mode should remove the sticky zoom and leave the whole page usable.
  const reduced = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await collectPageErrors(reduced, "reduced-motion");
  await gotoPage(reduced, base + "/");
  results.reducedMotion = await reduced.evaluate(() => ({
    heroHeight: Math.round(document.querySelector(".flight-hero").getBoundingClientRect().height),
    windowTransform: getComputedStyle(document.querySelector(".flight-window")).transform,
    stagePosition: getComputedStyle(document.querySelector(".flight-stage")).position,
    methodPosition: getComputedStyle(document.querySelector(".method-viewfinder")).position
  }));
  await reduced.screenshot({ path: out + "/home-reduced-motion.png", fullPage: false });
  if (results.reducedMotion.windowTransform !== "none") failures.push("reduced motion still transforms porthole");
  if (results.reducedMotion.stagePosition === "sticky") failures.push("reduced motion still pins flight stage");

  const reducedCatalogueStatus = await reduced.locator("[data-catalogue-status]").innerText();
  await reduced.locator('[data-catalogue-filter="etudes"]').click();
  if (await reduced.locator("[data-catalogue-card]:visible").count() !== 3) failures.push("reduced-motion catalogue filter does not work without animation");
  if (!(await reduced.locator("[data-catalogue-status]").innerText()).includes("études en Russie")) failures.push("reduced-motion catalogue status is not updated");

    // The catalogue must remain usable when every GSAP CDN script is unavailable.
  const noGsap = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await noGsap.route("**/gsap@3.15.0/dist/**", route => route.abort());
  await gotoPage(noGsap, base + "/");
  results.noGsap = await noGsap.evaluate(() => ({
    gsapMissing: !window.gsap,
    catalogueButtonsVisible: [...document.querySelectorAll("[data-catalogue-filter]")].every(button => !button.hidden),
    titleVisible: !!document.querySelector("[data-title-reveal]") && getComputedStyle(document.querySelector("[data-title-reveal]")).visibility !== "hidden"
  }));
  if (!results.noGsap.gsapMissing) failures.push("GSAP CDN block did not remove GSAP");
  if (!results.noGsap.catalogueButtonsVisible) failures.push("catalogue controls remain hidden without GSAP");
  if (!results.noGsap.titleVisible) failures.push("title does not fall back to static text without GSAP");
  await noGsap.locator('[data-catalogue-filter="mobilite"]').click();
  if (await noGsap.locator("[data-catalogue-card]:visible").count() !== 3) failures.push("catalogue filter does not work without GSAP");
  if (!(await noGsap.locator("[data-catalogue-status]").innerText()).includes("mobilité et formalités")) failures.push("catalogue status does not update without GSAP");
  await noGsap.close();

// Detect broken method photography on the public home page.
  const brokenImages = desktopMetrics.methodImages.filter(image => !image.loaded || image.width < 800);
  results.brokenMethodImages = brokenImages;
  if (brokenImages.length) failures.push("one or more method photos failed to load");

} finally {
  await browser.close();
}

await fs.writeFile(out + "/results.json", JSON.stringify({ results, failures }, null, 2));
console.log(JSON.stringify({ results, failures }, null, 2));
if (failures.length) process.exit(1);
