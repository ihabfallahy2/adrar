/* Copy buttons for code blocks. Everything else on the site works without JavaScript. */
(function () {
  var s = document.currentScript, label = s.dataset.copy || "Copy", done = s.dataset.copied || "Copied";
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.textContent = label;
    b.addEventListener("click", function () {
      var t = b.parentNode.querySelector("code").textContent;
      var ok = function () { b.textContent = done; setTimeout(function () { b.textContent = label; }, 1500); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(ok, function () {});
      else {
        var a = document.createElement("textarea"); a.value = t; a.style.position = "fixed"; a.style.opacity = "0";
        document.body.appendChild(a); a.select();
        try { document.execCommand("copy"); ok(); } catch (e) {}
        document.body.removeChild(a);
      }
    });
  });
})();
