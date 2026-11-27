(function () {
  var c = window.LR_CONFIG || {};
  document.querySelectorAll("[data-brand]").forEach(function (el) { if (c.brand) el.textContent = c.brand; });
  if (c.contactEmail) {
    document.querySelectorAll("[data-contact]").forEach(function (a) { a.href = "mailto:" + c.contactEmail; });
    document.querySelectorAll("[data-contact-text]").forEach(function (el) { el.textContent = c.contactEmail; });
  }
})();
