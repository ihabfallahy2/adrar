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
/* Landing page: manual light/dark choice (remembered locally) and the phone menu. Only runs where these controls exist. */
(function () {
  var t = document.querySelector(".lp .theme"), m = document.querySelector(".lp .menu"), n = document.getElementById("nav");
  if (t) t.addEventListener("click", function () {
    var root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    var next = dark ? "light" : "dark"; root.dataset.theme = next;
    try { localStorage.setItem("adrar.site-theme", next); } catch (e) {}
  });
  if (m && n) m.addEventListener("click", function () { m.setAttribute("aria-expanded", String(n.classList.toggle("open"))); });
})();
