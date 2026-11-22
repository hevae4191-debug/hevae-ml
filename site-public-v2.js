(function () {
  "use strict";
  var form = document.getElementById("contactForm");
  if (!form) return;
  var get = function (id) { return document.getElementById(id); };
  var requestType = get("requestType");
  var status = get("formStatus");

  function toggleFields(selector, visible) {
    form.querySelectorAll(selector).forEach(function (wrapper) {
      wrapper.hidden = !visible;
      var control = wrapper.querySelector("input, select, textarea");
      if (control) {
        control.required = visible && (control.id === "level" || control.id === "field" || control.id === "tourismService");
      }
    });
  }

  function updateFields() {
    var tourism = requestType && requestType.value === "tourism";
    toggleFields(".study-field", !tourism);
    toggleFields(".tourism-field", tourism);
    var cityField = get("cityField");
    if (cityField) cityField.hidden = tourism;
    var message = get("message");
    if (message) {
      message.placeholder = tourism
        ? "Ex. Nous souhaitons organiser un séjour de découverte en famille."
        : "Ex. Je souhaite étudier la médecine après mon baccalauréat.";
    }
    var submit = get("contactSubmitBtn");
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

    var first = get("firstName").value.trim();
    var last = get("lastName").value.trim();
    var phone = get("whatsapp").value.trim();
    var type = requestType ? requestType.value : "study";
    var message = get("message").value.trim();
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
        "Type de projet : " + get("tourismService").value,
        "Destination / zone : " + (get("tourismDestination").value.trim() || "À préciser"),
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
        "Niveau : " + get("level").value,
        "Filière : " + get("field").value,
        "Ville envisagée : " + (get("city").value || "Je ne sais pas encore"),
        message ? "Projet / question : " + message : "",
        "",
        "Merci de m’indiquer les prochaines étapes."
      ];
    }

    var body = lines.filter(Boolean).join("\n");
    var url = "https://wa.me/22368818082?text=" + encodeURIComponent(body);
    var opened = window.open(url, "_blank", "noopener,noreferrer");
    if (status) {
      status.hidden = false;
      status.textContent = opened
        ? "Votre message est prêt. WhatsApp vient de s’ouvrir dans un nouvel onglet."
        : "Votre message est prêt. Si WhatsApp ne s’est pas ouvert, autorisez les fenêtres contextuelles puis réessayez.";
    }
  });
})();