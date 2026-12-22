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

  function PluginsView(root, o = {}) {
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


  /* ---- MCP servers (official MCP Registry, opt-in with ADRAR_STORE_MCP=1) ---- */
  const MS = { data: null, servers: [], next: "", q: "", err: "", loading: false };
  const AGENT = { claude: "Claude Code", codex: "Codex" };
  const WHERE = { claude: "~/.claude.json (user scope)", codex: "~/.codex/config.toml" };
  const KIND = { npm: "mcp.kind.npm", pypi: "mcp.kind.pypi", oci: "mcp.kind.oci", http: "mcp.kind.http", sse: "mcp.kind.sse" };
  const aliasOf = srv => (srv.name.split("/").pop().replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/^-+|-+$/g, "")) || "mcp";
  const code = text => el("pre", { class: "sto-cmd" }, text);
  const agentsHere = () => ((MS.data && MS.data.agents) || []).filter(a => a.installed);
  const why = a => a.reason ? (a.code === "sse" || a.code === "headers" ? tr("mcp.why." + a.code) : tr("mcp.why.other") + " (" + a.reason + ")") : "";

  async function mcpLoad(more) {
    MS.loading = true; MS.err = "";
    try {
      const d = await api("/api/store/mcp?q=" + encodeURIComponent(MS.q.trim()) + (more && MS.next ? "&cursor=" + encodeURIComponent(MS.next) : ""));
      MS.data = d;
      if (d.enabled) { MS.servers = more ? MS.servers.concat(d.servers) : d.servers; MS.next = d.nextCursor || ""; }
    } catch (e) { MS.err = e.message; }
    MS.loading = false;
  }

  /* a sheet that resolves with the person's answer; used for the form and for the confirmation */
  const ask = (title, build, o = {}) => new Promise(res => {
    let done = false; const fin = v => { if (done) return; done = true; s.close(); res(v); };
    const s = K.sheet({ title, detents: ["large"], onClose: () => { if (!done) { done = true; res(null); } }, content: build(fin) });
    s.el.classList.add("sto-sheet");
  });

  function installForm(srv, run, agent) {
    const A = AGENT[agent], info = run.agents[agent];
    const alias = el("input", { value: aliasOf(srv), autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": tr("mcp.f.alias", { a: A }), "data-f": "alias" });
    const fields = [];
    const field = (f, kind) => {
      const inp = el("input", { type: f.secret ? "password" : "text", value: f.secret ? "" : f.value || "", placeholder: f.placeholder || "", autocomplete: f.secret ? "new-password" : "off",
        autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": f.name, "data-f": f.name });
      fields.push({ f, inp });
      return el("div", { class: "fld sto-fld" }, el("label", {}, el("b", {}, f.name), " ", el("small", {}, f.required ? tr("mcp.f.req") : tr("mcp.f.opt"))),
        f.desc ? el("small", { class: "foot" }, f.desc) : null, inp, f.secret ? el("small", { class: "foot" }, tr("mcp.f.secret", { a: A })) : null);
    };
    const bearer = agent === "codex" && run.headers.length;
    const benv = bearer ? el("input", { value: "MCP_" + aliasOf(srv).toUpperCase().replace(/[^A-Z0-9]/g, "_") + "_TOKEN", autocapitalize: "off", spellcheck: "false", "aria-label": tr("mcp.f.bearer.n"), "data-f": "_bearer_env" }) : null;
    return ask(tr("mcp.install.in", { a: A }) + ": " + (srv.title || srv.name), fin => el("div", { class: "sto-det" },
      el("div", { class: "fld sto-fld" }, el("label", {}, el("b", {}, tr("mcp.f.alias", { a: A }))), alias, el("small", { class: "foot" }, tr("mcp.f.alias.h"))),
      run.env.length ? el("div", { class: "k-sec" }, el("span", {}, tr("mcp.f.env"))) : null, ...run.env.map(f => field(f)),
      run.headers.length && !bearer ? el("div", { class: "k-sec" }, el("span", {}, tr("mcp.f.hdr"))) : null, ...(bearer ? [] : run.headers.map(f => field(f))),
      bearer ? el("div", { class: "sto-fld fld" }, el("p", { class: "foot" }, tr("mcp.f.bearer", { a: A })), el("label", {}, el("b", {}, tr("mcp.f.bearer.n"))), benv) : null,
      el("div", { class: "sto-btns" }, el("button", { class: "k-btn k-lg k-press", "data-act": "review", onclick: () => {
        const values = {}; let bad = !/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(alias.value.trim());
        for (const { f, inp } of fields) { const v = inp.value; if (v) values[f.name] = v; else if (f.required) bad = true; }
        if (benv) { if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(benv.value.trim())) bad = true; else values._bearer_env = benv.value.trim(); }
        if (bad) return toast(tr("mcp.f.bad"), true);
        fin({ alias: alias.value.trim(), values });
      } }, tr("mcp.f.review")), el("button", { class: "k-btn k-lg k-gray k-press", onclick: () => fin(null) }, tr("cancel")))));
  }

  const confirmInstall = (srv, run, agent, alias) => ask(tr("mcp.c.title", { n: srv.title || srv.name, a: AGENT[agent] }), fin => {
    const remote = run.kind === "http" || run.kind === "sse", A = AGENT[agent];
    return el("div", { class: "sto-acc" },
      el("p", {}, tr("mcp.c.where", { a: A, p: WHERE[agent] }) + " " + tr("mcp.c.alias", { n: alias })),
      el("p", {}, tr(remote ? "mcp.c.remote" : "mcp.c.runs", { a: A })), code(run.command),
      el("p", {}, tr(remote ? "mcp.c.third.r" : "mcp.c.third", { a: A })),
      el("button", { class: "k-btn k-lg k-red k-press", "data-act": "confirm", onclick: () => fin(true) }, tr("mcp.install.in", { a: A })),
      el("button", { class: "k-btn k-lg k-gray k-press", onclick: () => fin(false) }, tr("cancel")));
  });

  async function mcpInstall(srv, run, agent) {
    const f = await installForm(srv, run, agent);
    if (!f) return false;
    if (!await confirmInstall(srv, run, agent, f.alias)) return false;
    try {
      const r = await api("/api/store/mcp/install", { name: srv.name, run: run.id, agent, alias: f.alias, values: f.values, confirm: true });
      srv.installedIn = r.installedIn || []; srv.aliases = { ...(srv.aliases || {}), [agent]: r.alias };
      bump(); toast(tr("mcp.done.install", { n: srv.title || srv.name, a: AGENT[agent] }) + " " + tr("st.newsessions"));
      return true;
    } catch (e) { toast(e.message, true); return false; }
  }

  async function mcpRemove(srv, agent) {
    const A = AGENT[agent], alias = (srv.aliases || {})[agent];
    const cmd = (agent === "claude" ? "claude mcp remove -s user " : "codex mcp remove ") + alias;
    const ok = await ask(tr("mcp.rm.title", { n: srv.title || srv.name, a: A }), fin => el("div", { class: "sto-acc" },
      el("p", {}, tr("mcp.rm.t", { a: A })), code(cmd),
      el("button", { class: "k-btn k-lg k-red k-press", "data-act": "confirm", onclick: () => fin(true) }, tr("mcp.rm.ok", { a: A })),
      el("button", { class: "k-btn k-lg k-gray k-press", onclick: () => fin(false) }, tr("cancel"))));
    if (!ok) return false;
    try {
      await api("/api/store/mcp/remove", { agent, alias, confirm: true });
      srv.installedIn = (srv.installedIn || []).filter(x => x !== agent); const al = { ...(srv.aliases || {}) }; delete al[agent]; srv.aliases = al;
      bump(); toast(tr("mcp.done.remove", { n: srv.title || srv.name, a: A }) + " " + tr("st.newsessions"));
      return true;
    } catch (e) { toast(e.message, true); return false; }
  }

  function mcpDetail(srv, repaint) {
    const body = el("div", { class: "sto-det" });
    const s = K.sheet({ title: srv.title || srv.name, detents: ["large"], content: body });
    s.el.classList.add("sto-sheet");
    const act = fn => async () => { s.close(); await fn(); repaint(); mcpDetail(srv, repaint); };
    const ags = agentsHere();
    const draw = () => {
      const inst = srv.installedIn || [];
      body.replaceChildren(...[
        el("div", { class: "sto-badges" }, ...inst.map(a => K.chip(tr("mcp.in", { a: AGENT[a] }), { tone: "ok", icon: tick }))),
        el("p", { class: "sto-ddesc" }, srv.desc || tr("st.nodesc")),
        el("p", { class: "sto-meta" }, [srv.name, srv.version && "v" + srv.version].filter(Boolean).join(" · ")),
        ...[["website", srv.website, "mcp.website"], ["repo", srv.repo, "mcp.repo"]].filter(x => x[1]).map(x => el("a", { class: "sto-link", href: x[1], target: "_blank", rel: "noopener noreferrer" }, tr(x[2]) + ": " + x[1].replace(/^https?:\/\//, ""))),
        inst.length ? el("div", { class: "sto-btns" }, ...inst.map(a => el("button", { class: "k-btn k-lg k-red k-press", "data-act": "remove-" + a, onclick: act(() => mcpRemove(srv, a)) }, tr("mcp.rm.ok", { a: AGENT[a] })))) : null,
        el("div", { class: "k-sec" }, el("span", {}, tr("mcp.ways"))),
        !ags.length ? el("p", { class: "foot" }, tr("mcp.noagent")) : null,
        ...srv.runs.map(run => el("div", { class: "mcp-run", "data-run": run.id },
          el("b", {}, tr(KIND[run.kind] || "mcp.kind.other")), run.command ? code(run.command) : el("p", { class: "sto-meta" }, run.label),
          ...ags.map(a => { const info = run.agents[a.id] || { ok: false, reason: "-" };
            const b = el("button", { class: "k-btn k-lg k-press" + (info.ok ? "" : " k-gray"), "data-act": "install-" + a.id, disabled: !info.ok, onclick: act(() => mcpInstall(srv, run, a.id)) }, tr("mcp.install.in", { a: AGENT[a.id] }));
            return el("div", { class: "mcp-ag" }, b, info.ok ? null : el("small", { class: "foot" }, why(info))); }))),
        el("p", { class: "foot" }, tr("mcp.registry.src")), el("p", { class: "foot" }, tr("mcp.agentnote"))].flat().filter(Boolean));
    };
    draw();
  }

  function McpView(root) {
    const list = el("div", { class: "sto-list" }), count = el("p", { class: "foot sto-count" });
    let timer = 0;
    const search = el("input", { placeholder: tr("mcp.search"), "aria-label": tr("mcp.search"), value: MS.q, autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search",
      oninput: e => { MS.q = e.target.value; clearTimeout(timer); timer = setTimeout(() => reload(), 350); } });
    const card = srv => el("button", { class: "sto-card mcp-card" + ((srv.installedIn || []).length ? " in" : ""), "data-name": srv.name, onclick: () => mcpDetail(srv, paint) },
      el("span", { class: "sto-top" }, el("b", { class: "sto-n" }, srv.title || srv.name),
        el("span", { class: "sto-badges" }, ...(srv.installedIn || []).map(a => K.chip(AGENT[a], { tone: "ok", icon: tick })))),
      el("span", { class: "sto-d" }, srv.desc || ""),
      el("span", { class: "sto-meta" }, [srv.name, srv.version && "v" + srv.version, [...new Set(srv.runs.map(r => tr(KIND[r.kind] || "mcp.kind.other")))].join(", ")].filter(Boolean).join(" · ")));
    function paint() {
      const d = MS.data;
      if (!d) { count.textContent = ""; return list.replaceChildren(MS.err ? el("p", { class: "foot" }, MS.err) : el("div", { class: "k-skel", style: "height:64px;border-radius:12px" })); }
      if (!d.enabled) {
        head.hidden = true; count.textContent = "";
        return list.replaceChildren(el("div", { class: "sto-off" }, el("b", {}, tr("mcp.off.t")), el("p", {}, tr("mcp.off.p")), el("code", {}, "ADRAR_STORE_MCP=1"), el("p", { class: "foot" }, tr("mcp.off.p2"))));
      }
      head.hidden = false;
      count.textContent = MS.err || (MS.servers.length ? tr("mcp.count", { n: MS.servers.length }) : "");
      if (!agentsHere().length) count.textContent = tr("mcp.noagent");
      if (!MS.servers.length) return list.replaceChildren(el("p", { class: "foot" }, MS.loading ? tr("loading") : MS.err || tr("mcp.none")));
      const rows = MS.servers.map(card);
      if (MS.next) rows.push(el("button", { class: "k-btn k-gray k-press sto-more", "data-act": "more", onclick: async () => { await mcpLoad(true); paint(); } }, tr("mcp.more")));
      list.replaceChildren(...rows);
    }
    const reload = async () => { await mcpLoad(false); paint(); };
    const head = el("div", { class: "sto-head" }, el("div", { class: "fld sto-search mcp-search" }, search));
    root.replaceChildren(head, count, list);
    paint();
    if (!MS.data || !MS.data.enabled) reload(); else mcpLoad(false).then(paint);
  }

  /* Top-level switch: plugins (local catalogs) or MCP servers (registry, opt-in). */
  function View(root, o = {}) {
    const holder = el("div", { class: "sto-body" });
    const show = v => { ST.top = v; holder.replaceChildren(); (v === "mcp" ? McpView : PluginsView)(holder, o); };
    const sw = K.seg({ items: [{ id: "plugins", label: tr("mcp.tab.plugins") }, { id: "mcp", label: tr("mcp.tab.mcp") }], selected: ST.top || "plugins", onChange: show });
    sw.el.classList.add("sto-top-seg");
    root.replaceChildren(sw.el, holder);
    show(ST.top || "plugins");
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
