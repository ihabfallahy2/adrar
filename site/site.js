/* Copy buttons for code blocks. Everything else on the site works without JavaScript. */
(function () {
  var s = document.currentScript, label = s.dataset.copy || "Copy", done = s.dataset.copied || "Copied";
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.textContent = label;
    b.addEventListener("click", function () {
      var t = b.closest(".cb, .code").querySelector("code").textContent;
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
/* Landing and docs pages: manual light/dark choice (remembered locally), the phone menu and the docs search. Only runs where these controls exist. */
(function () {
  var t = document.querySelector(".theme"), m = document.querySelector(".lp .menu"), n = document.getElementById("nav");
  if (t) t.addEventListener("click", function () {
    var root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    var next = dark ? "light" : "dark"; root.dataset.theme = next;
    try { localStorage.setItem("adrar.site-theme", next); } catch (e) {}
  });
  if (m && n) m.addEventListener("click", function () { m.setAttribute("aria-expanded", String(n.classList.toggle("open"))); });
})();

/* Docs: search over the headings listed in search-index.js (no network), and the "On this page" highlight. */
(function () {
  var q = document.getElementById("q"), list = document.getElementById("sr"), idx = window.ADRAR_INDEX;
  var pre = document.documentElement.lang === "es" ? "../" : "", lang = document.documentElement.lang;
  var fold = function (s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
  if (q && list && idx) {
    var cur = -1;
    var close = function () { list.hidden = true; q.setAttribute("aria-expanded", "false"); cur = -1; };
    var mark = function (n) {
      var a = list.querySelectorAll("a"); cur = a.length ? (n + a.length) % a.length : -1;
      a.forEach(function (x, i) { x.classList.toggle("on", i === cur); });
    };
    var run = function () {
      var w = fold(q.value).split(/\s+/).filter(Boolean);
      list.textContent = "";
      if (!w.length) return close();
      var hits = [];
      idx.forEach(function (e) {
        if (e.l !== lang) return;
        var t = fold(e.t), all = fold(e.t + " " + e.p), sc = 0;
        for (var i = 0; i < w.length; i++) { if (all.indexOf(w[i]) < 0) return; sc += t.indexOf(w[i]) === 0 ? 3 : t.indexOf(w[i]) > 0 ? 2 : 1; }
        hits.push([sc, e]);
      });
      hits.sort(function (a, b) { return b[0] - a[0]; });
      hits.slice(0, 8).forEach(function (h) {
        var li = document.createElement("li"), a = document.createElement("a"), s = document.createElement("small");
        a.href = pre + h[1].u; a.textContent = h[1].t; s.textContent = h[1].p; a.appendChild(s); li.appendChild(a); list.appendChild(li);
      });
      if (!hits.length) { var n = document.createElement("li"); n.className = "none"; n.textContent = q.dataset.none; list.appendChild(n); }
      list.hidden = false; q.setAttribute("aria-expanded", "true"); cur = -1;
    };
    q.addEventListener("input", run);
    q.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { close(); q.blur(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) run(); mark(cur + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark(cur - 1); }
      else if (e.key === "Enter") { var a = list.querySelectorAll("a"); var t = a[cur < 0 ? 0 : cur]; if (t) { e.preventDefault(); location.href = t.href; } }
    });
    document.addEventListener("click", function (e) { if (!e.target.closest(".sq")) close(); });
  }
  var links = document.querySelectorAll(".otp a");
  if (links.length && "IntersectionObserver" in window) {
    var heads = Array.prototype.map.call(links, function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
    var upd = function () {
      var on = 0; heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < window.innerHeight * 0.3) on = i; });
      links.forEach(function (a, i) { a.classList.toggle("on", i === on); });
    };
    addEventListener("scroll", upd, { passive: true });
  }
})();

/* Icons chapter: show the resting symbol or every icon in its state (the CSS transitions play the move). */
(function () {
  var b = document.querySelectorAll("[data-sg]");
  b.forEach(function (x) {
    x.addEventListener("click", function () {
      var on = x.dataset.sg === "on";
      document.querySelectorAll(".sg").forEach(function (g) { g.classList.toggle("on", on); });
      b.forEach(function (y) { y.setAttribute("aria-pressed", String(y === x)); });
    });
  });
})();
