"use strict";
/* Tienda de plugins de Claude Code: catálogos que el CLI ya tiene en disco (/api/store, sin red propia) e instalación
   siempre a través de `claude plugin ...` en el servidor, con confirmación. En el PC es una página (PgStore); en el móvil
   y desde la hoja de skills, una hoja a pantalla completa (openStore). Usa los globales de app.js (el, tr, api, K, toast, confirmSheet). */
(function () {
  const ST = { data: null, err: "", q: "", cat: "", market: "", inst: false, seg: "all", shown: 60, loading: false };
  const mobile = () => matchMedia("(max-width:699px)").matches;
  const tick = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';
  const bump = () => { window.AdrarStoreRev = (window.AdrarStoreRev || 0) + 1; };   // the composer drops its skills cache when this changes
  const load = async () => { ST.loading = true; try { ST.data = await api("/api/store"); ST.err = ""; } catch (e) { ST.err = e.message; } ST.loading = false; };

  const badges = p => [
    p.official ? K.chip(tr("st.official"), { tone: "ok", icon: tick, title: tr("st.official.t") }) : null,
    p.installed ? K.chip(p.enabled ? tr("st.enabled") : tr("st.disabled"), { tone: p.enabled ? "ok" : "warn" }) : null].filter(Boolean);

  function match(p) {
    const q = ST.q.trim().toLowerCase();
    if (q && !(p.name + " " + p.desc + " " + p.author + " " + p.category + " " + p.market).toLowerCase().includes(q)) return false;
    if (ST.cat && p.category !== ST.cat) return false;
    if (ST.market && p.market !== ST.market) return false;
    if (ST.inst && !p.installed) return false;
    if (ST.seg === "installed" && !p.installed) return false;
    if (ST.seg === "official" && !p.official) return false;
    return true;
  }

  /* ---- confirmations ---- */
  const askCommand = cmd => new Promise(res => {
    let done = false; const fin = v => { if (done) return; done = true; s.close(); res(v); };
    const s = K.sheet({ title: tr("st.acc.title"), detents: ["large"], onClose: () => { if (!done) { done = true; res(false); } },
      content: el("div", { class: "sto-acc" }, el("p", {}, tr("st.acc.t")), el("pre", { class: "sto-cmd" }, cmd.command),
        el("p", { class: "foot" }, tr("st.acc.sha", { h: cmd.sha256.slice(0, 12) })),
        el("button", { class: "k-btn k-lg k-red k-press", onclick: () => fin(true) }, tr("st.acc.ok")),
        el("button", { class: "k-btn k-lg k-gray k-press", onclick: () => fin(false) }, tr("cancel"))) });
  });

  async function act(p, action, after) {
    const ok = await confirmSheet({ title: tr("st.q." + action, { n: p.name }), text: tr("st.t." + action, { n: p.name }) + " " + tr("st.third"), ok: tr("st.do." + action), destructive: action === "uninstall" || action === "disable" || action === "install" });
    if (!ok) return false;
    try {
      let r = await api("/api/store/" + action, { id: p.id, confirm: true });
      if (r.needsAccept) {
        if (!await askCommand(r.needsAccept)) return false;
        r = await api("/api/store/install", { id: p.id, confirm: true, accept: r.needsAccept.sha256 });
      }
      ST.data = r.state; bump(); toast(tr("st.done." + action, { n: p.name }) + " " + tr("st.newsessions")); after && after();
      return true;
    } catch (e) { toast(e.message, true); return false; }
  }

  /* ---- details ---- */
  function openDetail(p0, repaint) {
    const body = el("div", { class: "sto-det" }, el("small", { class: "ld" }, K.stateIcon("loading.data", { size: 14 }), tr("loading")));
    const s = K.sheet({ title: p0.name, detents: ["large"], content: body });
    s.el.classList.add("sto-sheet");
    const fresh = () => (ST.data.plugins.find(x => x.id === p0.id) || p0);
    const draw = d => {
      const p = fresh(), c = d && d.contents;
      const sec = (key, list) => list && list.length ? el("div", { class: "sto-sec" }, el("b", {}, tr("st.c." + key, { n: list.length })), el("p", {}, list.join(", "))) : null;
      const link = p.sourceUrl || p.homepage;
      const run = action => async () => { s.close(); if (await act(p, action)) repaint(); else openDetail(fresh(), repaint); };
      const btns = p.installed
        ? [el("button", { class: "k-btn k-lg k-gray k-press", onclick: run(p.enabled ? "disable" : "enable") }, p.enabled ? tr("st.disable") : tr("st.enable")),
           el("button", { class: "k-btn k-lg k-red k-press", onclick: run("uninstall") }, tr("st.uninstall"))]
        : [el("button", { class: "k-btn k-lg k-press", onclick: run("install") }, tr("st.install"))];
      if (!ST.data.available) btns.forEach(b => b.disabled = true);
      body.replaceChildren(
        el("div", { class: "sto-badges" }, ...badges(p)),
        el("p", { class: "sto-ddesc" }, p.desc || tr("st.nodesc")),
        el("p", { class: "sto-meta" }, [p.id, p.author, p.category, p.version && "v" + p.version].filter(Boolean).join(" · ")),
        link ? el("a", { class: "sto-link", href: link, target: "_blank", rel: "noopener noreferrer" }, tr("st.source") + ": " + link.replace(/^https?:\/\//, "")) : null,
        d ? (c ? el("div", { class: "sto-contents" }, el("div", { class: "k-sec" }, el("span", {}, tr("st.brings"))),
          sec("skills", c.skills), sec("commands", c.commands), sec("agents", c.agents), sec("hooks", c.hooks), sec("mcp", c.mcp),
          !(c.skills.length + c.commands.length + c.agents.length + c.hooks.length + c.mcp.length) ? el("p", { class: "foot" }, tr("st.empty")) : null,
          c.readme ? el("p", { class: "sto-readme" }, c.readme) : null)
          : el("p", { class: "foot" }, tr("st.remote"))) : null,
        el("p", { class: "foot" }, tr("st.agentnote")),
        el("p", { class: "foot" }, tr("st.third")),
        el("div", { class: "sto-btns" }, ...btns));
    };
    draw(null);
    api("/api/store/plugin?id=" + encodeURIComponent(p0.id)).then(draw, e => { body.replaceChildren(el("p", { class: "foot" }, e.message)); });
  }

  /* ---- list ---- */
  function card(p, repaint) {
    return el("button", { class: "sto-card" + (p.installed ? " in" : ""), onclick: () => openDetail(p, repaint) },
      el("span", { class: "sto-top" }, el("b", { class: "sto-n" }, p.name), el("span", { class: "sto-badges" }, ...badges(p))),
      el("span", { class: "sto-d" }, p.desc || ""),
      el("span", { class: "sto-meta" }, [p.market, p.author, p.category].filter(Boolean).join(" · ")));
  }

  function View(root, o = {}) {
    const m = mobile();
    const list = el("div", { class: "sto-list" });
    const count = el("p", { class: "foot sto-count" });
    const note = el("p", { class: "sto-note" });
    const search = el("input", { placeholder: tr("st.search"), "aria-label": tr("st.search"), value: ST.q, autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search",
      oninput: e => { ST.q = e.target.value; ST.shown = 60; paintList(); } });
    const sel = (label, key, opts) => {
      const s = el("select", { "aria-label": label, onchange: e => { ST[key] = e.target.value; ST.shown = 60; paintList(); } },
        el("option", { value: "" }, label), ...opts.map(v => el("option", { value: v }, v)));
      s.value = ST[key]; return s;
    };
    const tools = el("div", { class: "sto-tools" });
    function paintTools() {
      const d = ST.data, cats = d ? [...new Set(d.plugins.map(p => p.category).filter(Boolean))].sort() : [];
      const bar = [];
      if (m) {
        const sg = K.seg({ items: [{ id: "all", label: tr("st.f.all") }, { id: "installed", label: tr("st.f.installed") }, { id: "official", label: tr("st.f.official") }], selected: ST.seg, onChange: v => { ST.seg = v; ST.shown = 60; paintList(); } });
        bar.push(sg.el);
        if (cats.length > 1) bar.push(sel(tr("st.f.cat"), "cat", cats));
        if (d && d.marketplaces.length > 1) bar.push(sel(tr("st.f.market"), "market", d.marketplaces.map(x => x.name)));
      } else {
        bar.push(sel(tr("st.f.cat"), "cat", cats));
        if (d && d.marketplaces.length > 1) bar.push(sel(tr("st.f.market"), "market", d.marketplaces.map(x => x.name)));
        bar.push(el("label", { class: "sto-chk" }, el("input", { type: "checkbox", checked: ST.inst, onchange: e => { ST.inst = e.target.checked; ST.shown = 60; paintList(); } }), tr("st.f.installed")));
      }
      tools.replaceChildren(...bar);
    }
    function paintList() {
      const d = ST.data;
      note.textContent = o.agent && o.agent !== "claude" ? tr("st.other", { a: o.agentLabel || o.agent }) : "";
      note.hidden = !note.textContent;
      if (!d) { list.replaceChildren(ST.err ? el("p", { class: "foot" }, ST.err) : el("div", { class: "k-skel", style: "height:64px;border-radius:12px" })); count.textContent = ""; return; }
      if (!d.available) { note.hidden = false; note.textContent = tr("st.noclaude"); }
      const hits = d.plugins.filter(match);
      count.textContent = tr("st.count", { n: hits.length, t: d.plugins.length });
      if (!d.plugins.length) return list.replaceChildren(el("p", { class: "foot" }, tr("st.nocat")));
      if (!hits.length) return list.replaceChildren(el("p", { class: "foot" }, tr("st.nomatch")));
      const rows = hits.slice(0, ST.shown).map(p => card(p, () => { paintTools(); paintList(); }));
      if (hits.length > ST.shown) rows.push(el("button", { class: "k-btn k-gray k-press sto-more", onclick: () => { ST.shown += 60; paintList(); } }, tr("st.more")));
      list.replaceChildren(...rows);
    }
    const reload = async () => { await load(); paintTools(); paintList(); };
    const refresh = async () => {
      if (!await confirmSheet({ title: tr("st.ref.q"), text: tr("st.ref.t"), ok: tr("st.ref"), destructive: false })) return;
      try { const r = await api("/api/store/refresh", { confirm: true }); ST.data = r.state; toast(tr("st.ref.done")); paintTools(); paintList(); } catch (e) { toast(e.message, true); }
    };
    const addMarket = () => {
      const inp = el("input", { placeholder: "owner/repo", "aria-label": tr("st.add.src"), autocapitalize: "off", autocorrect: "off", spellcheck: "false" });
      const go = el("button", { class: "k-btn k-lg k-press", onclick: async () => {
        const v = inp.value.trim();
        if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(v)) return toast(tr("st.add.bad"), true);
        if (!await confirmSheet({ title: tr("st.add.q", { s: v }), text: tr("st.add.t") + " " + tr("st.third"), ok: tr("st.add.ok"), destructive: true })) return;
        try { const r = await api("/api/store/marketplace", { source: v, confirm: true }); ST.data = r.state; sh.close(); toast(tr("st.add.done")); paintTools(); paintList(); } catch (e) { toast(e.message, true); }
      } }, tr("st.add.ok"));
      const sh = K.sheet({ title: tr("st.add"), detents: ["medium"], content: el("div", { class: "sto-add" }, el("p", {}, tr("st.add.t")), el("div", { class: "fld" }, inp), go) });
    };
    const head = el("div", { class: "sto-head" }, el("div", { class: "fld sto-search" }, search),
      el("div", { class: "sto-acts" }, el("button", { class: "k-btn k-gray k-press", onclick: refresh }, tr("st.ref")), el("button", { class: "k-btn k-gray k-press", onclick: addMarket }, tr("st.add"))));
    root.replaceChildren(head, tools, note, count, list);
    paintTools(); paintList();
    if (!ST.data || o.fresh !== false) reload();
    return { reload };
  }

  /* Página del PC (pgOpen("store")) */
  function PgStore(body) {
    body.classList.add("pg-store");
    const host = el("div", { class: "sto" });
    body.append(pgHead(tr("st.title"), tr("st.sub")), host);
    View(host);
    return { tick() {}, destroy() {} };
  }

  /* Hoja a pantalla completa: móvil y hoja de skills. ctx = {agent, agentLabel} de la sesión que la abre. */
  function openStore(ctx = {}) {
    const host = el("div", { class: "sto" });
    const s = K.sheet({ title: tr("st.title"), detents: ["large"], content: host });
    s.el.classList.add("sto-sheet");
    View(host, ctx);
    return s;
  }

  window.AdrarStore = { PgStore, openStore };
})();
