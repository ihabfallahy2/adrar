"use strict";
/* Settings page (desktop): categories on the left, settings on the right, a search box over the names, and the floating
   keyboard-shortcuts window. Loaded before app.js and uses its globals when it paints (el, tr, api, toast, K, langRow, …).
   Server facts come from GET /api/settings (read-only, never a secret). Extensions add categories through
   Atlas.registerSettingsSection({id, title, icon?, render(container)}). */
(function () {

  const ST = { cat: "general", q: "", info: null, infoErr: false, ctl: null };
  const ext = new Map();                       // sections registered by extensions: id -> {id, title, icon, render}
  const BUILTIN = ["general", "agents", "rules", "automations", "github", "server", "shortcuts"];
  const ICON = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = { general: ICON('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
    agents: ICON('<rect x="5" y="8" width="14" height="10" rx="3"/><path d="M12 4v4M9.5 13h.01M14.5 13h.01"/>'), rules: ICON('<path d="M7 4h8l4 4v12H7z"/><path d="M15 4v4h4M10 13h6M10 17h6"/>'),
    automations: ICON('<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>'), github: ICON('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3-10.5 6"/>'),
    server: ICON('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'), shortcuts: ICON('<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'),
    ext: ICON('<path d="M10 4h4v3a2 2 0 1 0 0 4h0v3h-3a2 2 0 1 1-4 0H4v-4h3a2 2 0 1 0 0-4V4z"/>') };

  const row = (label, value, cls) => el("div", { class: "st-row" + (cls ? " " + cls : "") }, el("span", { class: "st-rl" }, label), el("span", { class: "st-rv" }, value));
  const yn = v => K.chip(tr(v ? "set.on" : "set.off"), { tone: v ? undefined : "warn" });
  const card = (...kids) => el("div", { class: "st-card" }, ...kids);
  const info = () => ST.info ? Promise.resolve(ST.info) : api("/api/settings").then(d => (ST.info = d));
  /* a block whose content needs the server facts: shows a placeholder, then fills in */
  const withInfo = fn => { const box = el("div", { class: "st-fill" }, el("p", { class: "wk-mut" }, tr("set.loading")));
    info().then(d => box.replaceChildren(fn(d))).catch(() => box.replaceChildren(el("p", { class: "wk-mut" }, tr("set.failed")))); return box; };
  const refreshAgents = () => api("/api/agents").then(d => { if (typeof setAgentCatalog === "function") setAgentCatalog(d.agents); return d.agents; }).catch(() => AGENT_CATALOG);

  /* Shortcut rows: shared by the floating window. */
  const shortcutRows = () => [[tr("d.home"), "Alt H"], [tr("nav.mywork"), "Alt M"], [tr("nav.auto"), "Alt A"], [tr("nav.repos"), "Alt R"], [tr("newchat"), "Alt N"], [tr("search"), "Ctrl/Cmd K"],
    [tr("d.sidebar"), "Ctrl/Cmd B"], [tr("d.ctxpanel2"), "Ctrl/Cmd ."], [tr("kb.settings"), "Ctrl/Cmd ,"], [tr("kb.help"), "? · Ctrl/Cmd /"], [tr("d.closedlg"), "Esc"]];

  function categories() {
    const T = tr;
    const cats = [
      { id: "general", title: T("set.c.general"), blocks: [
        { id: "language", title: T("set.lang"), keys: [T("set.auto")], render: () => card(langRow()) },
        { id: "about", title: T("set.about.t"), keys: [T("set.version"), "Atlas Command"], render: () => card(el("p", { class: "st-p" }, T("set.about")), withInfo(d => row(T("set.version"), d.version, "st-version"))) }] },
      { id: "agents", title: T("set.c.agents"), blocks: [
        { id: "installed", title: T("set.ag.t"), keys: [T("set.ag.cmd"), T("set.ag.inst"), ...AGENT_CATALOG.flatMap(a => [a.label, a.command])], render: () => {
          const box = el("div", { class: "st-ags" });
          const paint = list => box.replaceChildren(...(list.length ? list.map(a => el("div", { class: "st-ag", "data-agent": a.id }, el("b", {}, a.label), el("code", {}, a.command),
            K.chip(T(a.installed ? "set.ag.ok" : "set.ag.missing"), { tone: a.installed ? undefined : "warn" }))) : [el("p", { class: "wk-mut" }, T("set.ag.none"))]));
          paint(AGENT_CATALOG); refreshAgents().then(paint); return card(box); } },
        { id: "delivery", title: T("set.ag.rules"), keys: [T("set.ag.sys"), T("set.ag.msg")], render: () => {
          const box = el("div", { class: "st-ags" });
          const paint = list => box.replaceChildren(...list.map(a => el("div", { class: "st-ag", "data-agent": a.id }, el("b", {}, a.label),
            el("span", { class: "st-rv" }, a.rulesDelivery ? T(a.rulesDelivery === "system" ? "set.ag.sys" : "set.ag.msg") : T("set.ag.nodel")))));
          paint(AGENT_CATALOG); refreshAgents().then(paint); return card(el("p", { class: "st-p" }, T("set.ag.rules.t")), box); } }] },
      { id: "rules", title: T("set.c.rules"), intro: T("rl.sec.sub"), blocks: window.rulesSettingsBlocks ? window.rulesSettingsBlocks() : [] },
      { id: "automations", title: T("set.c.auto"), blocks: [{ id: "runners", title: T("rn.title"), keys: [T("rn.add"), T("rn.url"), T("rn.token")], render: () => card(auRunnersSection()) }] },
      { id: "github", title: T("set.c.github"), blocks: [{ id: "github", title: T("set.gh.t"), keys: ["ATLAS_GITHUB", "ATLAS_GITHUB_WRITE", "gh"], render: () => card(withInfo(d => el("div", {},
        row(T("set.gh.read"), yn(d.github.enabled), "st-gh-read"), row(T("set.gh.write"), yn(d.github.write), "st-gh-write"), el("p", { class: "st-p st-note" }, T("set.gh.how"))))) }] },
      { id: "server", title: T("set.c.server"), blocks: [
        { id: "server", title: T("set.sv.t"), keys: [T("set.sv.host"), T("set.sv.port"), T("set.sv.hosts"), "ATLAS_ALLOWED_HOSTS", "ATLAS_TRUST_PROXY", "token", "cookie"], render: () => card(withInfo(d => { const s = d.server; return el("div", {},
          row(T("set.sv.host"), s.host, "st-host"), row(T("set.sv.port"), String(s.port), "st-port"), row(T("set.sv.loop"), T(s.loopback ? "set.yes" : "set.no")),
          row(T("set.sv.hosts"), s.allowedHosts.join(", "), "st-hosts"), row(T("set.sv.extra"), s.extraAllowedHosts.join(", ") || T("set.sv.none")),
          row(T("set.sv.proxy"), T(s.trustProxy ? "set.yes" : "set.no")), el("p", { class: "st-p st-note" }, T("set.sv.note"))); })) },
        { id: "dirs", title: T("set.dirs.t"), keys: [T("set.dir.config"), T("set.dir.state"), T("set.dir.ext")], render: () => card(withInfo(d => el("div", {},
          row(T("set.dir.config"), el("code", {}, d.dirs.config)), row(T("set.dir.state"), el("code", {}, d.dirs.state)), row(T("set.dir.ext"), el("code", {}, d.dirs.extensions))))) }] },
      { id: "shortcuts", title: T("set.c.keys"), blocks: [{ id: "keys", title: T("set.keys"), keys: shortcutRows().map(r => r[0]), render: () => card(el("p", { class: "st-p" }, T("set.keys.sub")),
        el("button", { class: "k-btn k-press st-keys", type: "button", onclick: () => shortcutsToggle(true) }, T("set.keys.open"))) }] }];
    for (const x of ext.values()) cats.push({ id: x.id, title: x.title, icon: x.icon, ext: true, blocks: [{ id: x.id, title: x.title, keys: [], render: () => {
      const box = el("div", { class: "st-ext", "data-ext": x.id });
      try { x.render(box); } catch (e) { console.error("Atlas settings section", e); box.replaceChildren(el("p", { class: "wk-mut" }, tr("set.ext.failed"))); }
      return card(box); } }] });
    return cats;
  }
  const norm = s => String(s || "").toLowerCase();
  const matches = (c, b, q) => !q || [c.title, b.title, ...(b.keys || [])].some(x => norm(x).includes(q));

  function PgSettings(body) {
    ST.q = ""; ST.info = null;
    const q0 = () => norm(ST.q.trim());
    const search = el("input", { class: "pg-q st-q", type: "search", placeholder: tr("set.search"), "aria-label": tr("set.search"), autocomplete: "off", spellcheck: "false", value: ST.q });
    const list = el("nav", { class: "st-cats", "aria-label": tr("set.cats") }), sel = el("select", { class: "au-in st-sel", "aria-label": tr("set.cat") }), main = el("div", { class: "st-main" });
    let cats = [], dead = false;
    const paint = () => {
      if (dead) return;
      cats = categories(); const q = q0();
      const shown = cats.filter(c => c.blocks.some(b => matches(c, b, q)));
      if (!shown.some(c => c.id === ST.cat) && shown.length && !q) ST.cat = shown[0].id;
      list.replaceChildren(...shown.map(c => el("button", { class: "st-cat" + (c.id === ST.cat && !q ? " on" : ""), type: "button", "data-cat": c.id, "aria-current": c.id === ST.cat && !q ? "true" : null,
        onclick: () => { ST.cat = c.id; search.value = ST.q = ""; paint(); } }, el("span", { class: "st-ci", html: c.icon || (c.ext ? ICONS.ext : ICONS[c.id]) || ICONS.ext, "aria-hidden": "true" }), el("span", {}, c.title))));
      sel.replaceChildren(...shown.map(c => el("option", { value: c.id }, c.title))); sel.value = shown.some(c => c.id === ST.cat) ? ST.cat : "";
      sel.hidden = false;
      const out = [];
      for (const c of (q ? shown : cats.filter(c => c.id === ST.cat))) {
        const bs = c.blocks.filter(b => matches(c, b, q)); if (!bs.length) continue;
        out.push(el("section", { class: "st-sec", "data-cat": c.id }, el("h2", {}, c.title), !q && c.intro ? el("p", { class: "st-p st-intro" }, c.intro) : null,
          ...bs.map(b => el("div", { class: "st-block", "data-block": b.id }, bs.length > 1 || q ? el("h3", {}, b.title) : null, b.render()))));
      }
      if (!out.length) out.push(el("p", { class: "st-empty", role: "status" }, tr("set.none", { q: ST.q.trim() })));
      main.replaceChildren(...out);
    };
    search.addEventListener("input", () => { ST.q = search.value; paint(); });
    search.addEventListener("keydown", e => { if (e.key === "Escape" && search.value) { e.preventDefault(); e.stopPropagation(); search.value = ST.q = ""; paint(); } });
    sel.addEventListener("change", () => { ST.cat = sel.value; search.value = ST.q = ""; paint(); });
    body.append(el("div", { class: "pg-h" }, el("div", {}, el("h1", {}, tr("set.title")))), el("div", { class: "pg-bar" }, search, sel), el("div", { class: "st-grid" }, list, main));
    ST.ctl = { repaint: paint }; paint();
    return { tick() {}, destroy() { dead = true; if (ST.ctl && ST.ctl.repaint === paint) ST.ctl = null; } };
  }

  /* ---------- floating shortcuts window ---------- */
  let win = null;
  function shortcutsToggle(open) {
    if (win) { win.close(); if (open !== true) return; }   // already open: toggling closes it; "open" reopens it fresh
    const back = document.activeElement, rows = shortcutRows();
    const close = el("button", { class: "k-btn k-gray k-press st-kx", type: "button", "aria-label": tr("ui.close"), onclick: () => w.close() }, "×");
    const box = el("div", { class: "kb-win", role: "dialog", "aria-label": tr("kb.title"), tabindex: "-1" },
      el("div", { class: "kb-h" }, el("b", {}, tr("kb.title")), close),
      el("dl", {}, ...rows.flatMap(([a, b]) => [el("dt", {}, a), el("dd", {}, el("kbd", {}, b))])));
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); w.close(); } };
    const w = win = { el: box, close() { if (win !== w) return; win = null; removeEventListener("keydown", onKey, true); box.remove();
      if (back && back.isConnected && back.focus) try { back.focus(); } catch (e) {} } };
    addEventListener("keydown", onKey, true);
    document.body.append(box); box.focus();
  }

  /* ---------- extension API ---------- */
  function registerSection(s) {
    if (!s || typeof s !== "object" || typeof s.render !== "function") { console.warn("Atlas.registerSettingsSection: expected {id, title, render(container)}"); return null; }
    const id = String(s.id == null ? "" : s.id), title = typeof s.title === "string" ? s.title.trim().slice(0, 60) : "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/.test(id) || BUILTIN.includes(id) || !title) { console.warn("Atlas.registerSettingsSection: invalid or reserved id, or missing title"); return null; }
    const x = { id, title, icon: typeof s.icon === "string" && /^\s*<svg[\s>]/i.test(s.icon) ? s.icon : null, render: s.render };
    ext.set(id, x); if (ST.ctl) ST.ctl.repaint();
    return { unregister() { if (ext.get(id) === x) { ext.delete(id); if (ST.cat === id) ST.cat = "general"; if (ST.ctl) ST.ctl.repaint(); } } };
  }

  window.AtlasSettings = { PgSettings, shortcutsToggle, registerSection, icon: ICONS.general, keysIcon: ICONS.shortcuts };
})();
