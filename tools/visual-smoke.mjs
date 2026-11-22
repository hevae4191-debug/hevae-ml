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
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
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
      faqCount: document.querySelectorAll(".faq-premium details[name='faq']").length
    };
  });
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await collectPageErrors(desktop, "desktop");
  await gotoPage(desktop, base + "/");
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
  await desktop.screenshot({ path: out + "/home-desktop.png", fullPage: false });

  if (!desktopMetrics.flight || desktopMetrics.flight.canvas.width < 1 || desktopMetrics.flight.canvas.height < 1) failures.push("desktop canvas missing or zero-sized");
  if (desktopMetrics.methodSteps !== 5) failures.push("method must contain five steps");
  if (desktopMetrics.overflowX) failures.push("desktop horizontal overflow");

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

  const study = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await collectPageErrors(study, "study");
  await gotoPage(study, base + "/etudes-russie.html");
  const studyMetrics = await metrics(study);
  results.study = studyMetrics;
  await study.screenshot({ path: out + "/studies-desktop.png", fullPage: false });
  await study.locator(".criteria-steps").scrollIntoViewIfNeeded();
  await study.waitForTimeout(250);
  await study.screenshot({ path: out + "/studies-criteria.png", fullPage: false });
  if (studyMetrics.overflowX) failures.push("study desktop horizontal overflow");
  if (studyMetrics.arcPath === null || !studyMetrics.arcPath.includes("Q")) failures.push("study SVG path is empty");
  if (studyMetrics.faqCount < 4) failures.push("study FAQ missing native named details");

  // Mobile view checks layout, no overflow and the pinned photo strip.
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await collectPageErrors(mobile, "mobile");
  await gotoPage(mobile, base + "/");
  const mobileMetrics = await metrics(mobile);
  results.mobile = mobileMetrics;
  await mobile.screenshot({ path: out + "/home-mobile.png", fullPage: false });
  if (mobileMetrics.overflowX) failures.push("mobile horizontal overflow");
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
