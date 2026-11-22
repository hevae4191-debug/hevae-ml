(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hero = document.querySelector(".home-hero");
  var motionToggle = document.querySelector("[data-motion-toggle]");
  var header = document.querySelector(".site-header");
  var $ = function (id) { return document.getElementById(id); };

  // A visitor can pause the ambient hero motion at any time.
  if (motionToggle && hero) {
    motionToggle.addEventListener("click", function () {
      var paused = hero.classList.toggle("motion-paused");
      motionToggle.setAttribute("aria-pressed", String(paused));
      var label = motionToggle.querySelector("span:last-child");
      var icon = motionToggle.querySelector("span:first-child");
      if (label) label.textContent = paused ? "Relancer l’animation" : "Mettre en pause l’animation";
      if (icon) icon.textContent = paused ? "▶" : "Ⅱ";
    });
  }

  // Small parallax response on a precise, two-layer hero scene. Disabled on touch and reduced motion.
  if (hero && !reduceMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var visual = hero.querySelector(".hero-visual");
    var globe = hero.querySelector(".globe-scene");
    var photo = hero.querySelector(".hero-photo");
    if (visual) {
      visual.addEventListener("pointermove", function (event) {
        var rect = visual.getBoundingClientRect();
        var x = (event.clientX - rect.left) / rect.width - 0.5;
        var y = (event.clientY - rect.top) / rect.height - 0.5;
        if (globe) globe.style.translate = (x * 12).toFixed(1) + "px " + (y * 10).toFixed(1) + "px";
        if (photo) photo.style.translate = (x * -7).toFixed(1) + "px " + (y * -5).toFixed(1) + "px";
      });
      visual.addEventListener("pointerleave", function () {
        if (globe) globe.style.removeProperty("translate");
        if (photo) photo.style.removeProperty("translate");
      });
    }
  }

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

  // Motion system. The content remains visible if GSAP is unavailable or motion is reduced.
  var gsapReady = !reduceMotion && window.gsap && window.ScrollTrigger;
  if (gsapReady) {
    var gsap = window.gsap;
    var ScrollTrigger = window.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);

    var heroItems = document.querySelectorAll(".home-hero [data-intro]");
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
    var pageHeroItems = document.querySelectorAll(".page-hero-copy > *, .about-hero-grid > div:first-child > *, .contact-hero-grid > div:first-child > *");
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

    var routeSteps = Array.prototype.slice.call(document.querySelectorAll("[data-route-step]"));
    var routeGlobe = document.querySelector(".route-globe");
    var routeCaption = document.querySelector("[data-route-caption]");
    var routeNumber = document.querySelector("[data-route-number]");
    var routeCaptions = ["Clarifier la destination", "Préparer les documents", "Organiser le départ"];
    function activateRouteStep(index) {
      routeSteps.forEach(function (step, current) {
        step.classList.toggle("is-active", current === index);
      });
      if (routeCaption) routeCaption.textContent = routeCaptions[index] || routeCaptions[0];
      if (routeNumber) routeNumber.textContent = "0" + (index + 1);
      if (routeGlobe) {
        gsap.to(routeGlobe, {
          rotateY: -15 + index * 15,
          rotateX: 8 - index * 3,
          duration: 0.9,
          ease: "power2.out",
          overwrite: true
        });
      }
    }
    routeSteps.forEach(function (step, index) {
      ScrollTrigger.create({
        trigger: step,
        start: "top 58%",
        end: "bottom 42%",
        onEnter: function () { activateRouteStep(index); },
        onEnterBack: function () { activateRouteStep(index); }
      });
    });

    // Gentle depth for photography. No fake smooth scrolling or perpetual motion.
    document.querySelectorAll(".destination-main img,.page-hero-visual img").forEach(function (image) {
      gsap.fromTo(image, { scale: 1.08 }, {
        scale: 1,
        ease: "none",
        scrollTrigger: { trigger: image, start: "top bottom", end: "bottom top", scrub: 0.5 }
      });
    });

    window.addEventListener("load", function () { ScrollTrigger.refresh(); }, { once: true });
  } else if ("IntersectionObserver" in window) {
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