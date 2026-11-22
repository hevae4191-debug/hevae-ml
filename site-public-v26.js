
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var gsap = window.gsap;
  var Flip = window.Flip;
  var SplitText = window.SplitText;
  var ScrollTrigger = window.ScrollTrigger;

  if (gsap && typeof gsap.registerPlugin === "function") {
    [Flip, SplitText, ScrollTrigger].filter(Boolean).forEach(function (plugin) { gsap.registerPlugin(plugin); });
  }

  function updatePressed(buttons, selected, attribute) {
    buttons.forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute(attribute) === selected));
    });
  }

  /* The catalogue remains a normal, filterable HTML grid if animation libraries fail. */
  var catalogue = document.querySelector("[data-hevae-catalogue]");
  if (catalogue) {
    var grid = catalogue.querySelector("[data-catalogue-grid]");
    var cards = Array.prototype.slice.call(catalogue.querySelectorAll("[data-catalogue-card]"));
    var filterButtons = Array.prototype.slice.call(catalogue.querySelectorAll("[data-catalogue-filter]"));
    var viewButtons = Array.prototype.slice.call(catalogue.querySelectorAll("[data-catalogue-view]"));
    var status = catalogue.querySelector("[data-catalogue-status]");
    var activeFamily = "all";
    var listView = false;
    var canFlip = !!(gsap && Flip && !reduceMotion && grid && cards.length);

    catalogue.querySelectorAll("[data-catalogue-controls] button").forEach(function (button) {
      button.hidden = false;
    });

    function familyLabel(value) {
      var labels = {
        all: "toutes les familles",
        etudes: "études en Russie",
        voyages: "voyages et séjours",
        mobilite: "mobilité et formalités"
      };
      return labels[value] || "toutes les familles";
    }

    function announce() {
      var count = cards.filter(function (card) {
        return activeFamily === "all" || card.getAttribute("data-family") === activeFamily;
      }).length;
      if (status) {
        status.textContent = count + " parcours · " + familyLabel(activeFamily);
      }
    }

    function filterCards(nextFamily) {
      var state = canFlip ? Flip.getState(cards) : null;
      var leaving = [];
      activeFamily = nextFamily;

      cards.forEach(function (card) {
        var shouldShow = nextFamily === "all" || card.getAttribute("data-family") === nextFamily;
        var wasVisible = !card.hidden && card.style.display !== "none";

        if (shouldShow) {
          card.hidden = false;
          card.style.display = "";
          card.inert = false;
          card.removeAttribute("aria-hidden");
          card.style.pointerEvents = "";
        } else if (state && wasVisible) {
          /* Keep the leaving card measurable for Flip, then apply hidden after its fade. */
          card.hidden = true;
          card.hidden = false;
          card.style.display = "none";
          card.inert = true;
          card.setAttribute("aria-hidden", "true");
          card.style.pointerEvents = "none";
          leaving.push(card);
        } else {
          card.hidden = true;
          card.style.display = "";
          card.inert = true;
          card.setAttribute("aria-hidden", "true");
          card.style.pointerEvents = "";
        }
      });

      updatePressed(filterButtons, nextFamily, "data-catalogue-filter");
      announce();

      if (state) {
        Flip.from(state, {
          duration: 0.6,
          absolute: true,
          ease: "power2.inOut",
          onEnter: function (elements) {
            gsap.fromTo(elements, { autoAlpha: 0, scale: 0.92 }, {
              autoAlpha: 1, scale: 1, duration: 0.34, stagger: 0.025, ease: "power2.out", overwrite: true
            });
          },
          onLeave: function (elements) {
            gsap.set(elements, { display: "flex" });
            gsap.to(elements, {
              autoAlpha: 0,
              scale: 0.92,
              duration: 0.24,
              stagger: 0.018,
              ease: "power1.in",
              overwrite: true,
              onComplete: function () {
                elements.forEach(function (card) {
                  card.hidden = true;
                  card.style.display = "";
                  card.inert = true;
                  card.style.pointerEvents = "";
                });
              }
            });
          },
          onComplete: function () {
            leaving.forEach(function (card) {
              card.hidden = true;
              card.style.display = "";
              card.inert = true;
              card.style.pointerEvents = "";
            });
          }
        });
      } else {
        cards.forEach(function (card) {
          var shouldShow = nextFamily === "all" || card.getAttribute("data-family") === nextFamily;
          card.hidden = !shouldShow;
          card.style.display = "";
          card.inert = !shouldShow;
          if (shouldShow) card.removeAttribute("aria-hidden");
          else card.setAttribute("aria-hidden", "true");
        });
      }
    }

    function changeView(nextView) {
      var nextIsList = nextView === "list";
      if (listView === nextIsList) return;
      var targets = cards.slice();
      cards.forEach(function (card) {
        var thumb = card.querySelector(".catalogue-card-media");
        if (thumb) targets.push(thumb);
      });
      var state = canFlip ? Flip.getState(targets, { props: "opacity" }) : null;
      var textBlocks = catalogue.querySelectorAll(".catalogue-card-body");
      if (state) gsap.set(textBlocks, { autoAlpha: 0 });

      listView = nextIsList;
      grid.classList.toggle("en-liste", listView);
      updatePressed(viewButtons, nextView, "data-catalogue-view");

      if (state) {
        Flip.from(state, {
          duration: 0.6,
          nested: true,
          ease: "power2.inOut",
          onComplete: function () {
            gsap.to(textBlocks, {
              autoAlpha: 1, duration: 0.32, stagger: 0.018, ease: "power1.out", clearProps: "opacity,visibility"
            });
          }
        });
      }
    }

    filterButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        filterCards(button.getAttribute("data-catalogue-filter") || "all");
      });
    });
    viewButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        changeView(button.getAttribute("data-catalogue-view") || "grid");
      });
    });
    announce();
    root.classList.add("hevae-js-ready");
  }

  /* SplitText performs one initial split after fonts settle; autoSplit handles later reflow. */
  function initTitleReveals() {
    if (!gsap || !SplitText || !ScrollTrigger || reduceMotion) {
      root.classList.remove("hevae-title-pending");
      return;
    }

    gsap.registerPlugin(SplitText, ScrollTrigger);
    var media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", function () {
      var instances = [];
      document.querySelectorAll("[data-title-reveal]").forEach(function (element) {
        var mode = element.getAttribute("data-title-reveal");
        var hasPlayed = false;

        var split = SplitText.create(element, {
          type: "lines,words",
          mask: "lines",
          autoSplit: true,
          linesClass: "hevae-title-line",
          wordsClass: "hevae-title-word",
          onSplit: function (self) {
            var timeline = gsap.timeline({
              scrollTrigger: mode === "scroll" ? {
                trigger: element,
                start: "top 84%",
                once: true
              } : undefined,
              onComplete: function () { hasPlayed = true; }
            });

            if (hasPlayed) {
              timeline.set(self.lines, { yPercent: 0 }).set(self.words, { opacity: 1 });
              return timeline;
            }

            timeline.from(self.lines, {
              yPercent: 105,
              duration: 0.82,
              stagger: 0.12,
              ease: "power3.out"
            });
            timeline.from(self.words, {
              opacity: 0.22,
              duration: 0.38,
              stagger: 0.014,
              ease: "none"
            }, "-=0.24");
            return timeline;
          }
        });
        instances.push(split);
      });

      root.classList.remove("hevae-title-pending");
      return function () {
        instances.forEach(function (instance) {
          if (instance && typeof instance.revert === "function") instance.revert();
        });
      };
    });
  }

  var fontReady = document.fonts && document.fonts.ready
    ? Promise.race([
        document.fonts.ready,
        new Promise(function (resolve) { window.setTimeout(resolve, 1500); })
      ])
    : Promise.resolve();

  fontReady.then(initTitleReveals).catch(function () {
    root.classList.remove("hevae-title-pending");
  });

  /* If a remote script is blocked, never keep the original heading hidden. */
  window.setTimeout(function () {
    root.classList.remove("hevae-title-pending");
  }, 2500);
})();
