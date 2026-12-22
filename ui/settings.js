"use strict";
/* Settings page (desktop): categories on the left, settings on the right, a search box over the names, and the floating
   keyboard-shortcuts window. Loaded before app.js and uses its globals when it paints (el, tr, api, toast, K, langRow, …).
   Server facts come from GET /api/settings (read-only, never a secret). Extensions add categories through
   Adrar.registerSettingsSection({id, title, icon?, render(container)}). */
(function () {

  const ST = { cat: "general", pcat: null, q: "", info: null, infoErr: false, ctl: null };
  const ext = new Map();                       // sections registered by extensions: id -> {id, title, icon, render}
  const BUILTIN = ["general", "icons", "agents", "rules", "automations", "github", "server", "shortcuts"];
  const ICON = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = { icons: ICON('<circle cx="12" cy="12" r="6"/><path d="M12 3v18"/>'), general: ICON('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
    agents: ICON('<rect x="5" y="8" width="14" height="10" rx="3"/><path d="M12 4v4M9.5 13h.01M14.5 13h.01"/>'), rules: ICON('<path d="M7 4h8l4 4v12H7z"/><path d="M15 4v4h4M10 13h6M10 17h6"/>'),
    automations: ICON('<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>'), github: ICON('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3-10.5 6"/>'),
    server: ICON('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'), shortcuts: ICON('<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'),
    ext: ICON('<path d="M10 4h4v3a2 2 0 1 0 0 4h0v3h-3a2 2 0 1 1-4 0H4v-4h3a2 2 0 1 0 0-4V4z"/>') };

  const row = (label, value, cls) => el("div", { class: "st-row" + (cls ? " " + cls : "") }, el("span", { class: "st-rl" }, label), el("span", { class: "st-rv" }, value));
  const yn = v => K.chip(tr(v ? "set.on" : "set.off"), { tone: v ? undefined : "warn" });
  const card = (...kids) => el("div", { class: "st-card" }, ...kids);
  const info = () => ST.info ? Promise.resolve(ST.info) : api("/api/settings").then(d => (ST.info = d));
  /* a block whose content needs the server facts: shows a placeholder, then fills in */
  /* Sign in with GitHub (device flow): the user code is typed at github.com; the device code never reaches the page */
  /* The adrar symbol and the GitHub account joined by a dashed line; the node in the middle is the connection state */
  const ghHero = (st, login) => {
    const acc = el("span", { class: "st-gh-end st-gh-acc", html: ICONS.github });
    if (/^[A-Za-z0-9-]{1,39}$/.test(login || "")) {
      const i = el("img", { src: "https://github.com/" + login + ".png?size=120", alt: "", referrerpolicy: "no-referrer" });
      i.onload = () => acc.replaceChildren(i);
    }
    return el("div", { class: "st-gh-hero", "aria-hidden": "true", "data-state": st },
      el("span", { class: "st-gh-end st-gh-app" }, K.stateIcon("rest", { size: 34 })), el("span", { class: "st-gh-line" + (st.startsWith("loading") ? " go" : "") }),
      el("span", { class: "st-gh-node" }, K.stateIcon(st, { size: 30 })), el("span", { class: "st-gh-line" + (st.startsWith("loading") ? " go" : "") }), acc);
  };
  /* The repositories the GitHub App can see, drawn as branches of the account (alphabetical, 6 shown, the last node manages them) */
  const GS_REPO = ICON('<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5A2.5 2.5 0 0 0 7.5 23H19v-5"/>');
  const GS_LOCK = ICON('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
  const ghTree = s => {
    const box = el("div", { class: "st-gh-tree", "data-gs": "tree" });
    const row = (kid, cls) => el("div", { class: "st-gh-row" + (cls ? " " + cls : "") }, kid, el("span", { class: "st-gh-el" }));
    const link = (txt, cls, k) => el("a", { class: "st-gh-chip " + cls, href: s.install_url, target: "_blank", rel: "noopener noreferrer", "data-gs": k }, txt);
    const open = name => { if (window.Adrar && typeof window.Adrar.openRepository === "function") window.Adrar.openRepository(name); };
    const draw = (list, total) => {
      const shown = list.slice(0, 6), rows = shown.map((r, i) => {
        const [o, n] = r.name.split("/"), mine = o.toLowerCase() === String(s.login || "").toLowerCase();
        return row(el("button", { class: "st-gh-chip k-press", type: "button", "data-repo": r.name, title: r.private ? tr("set.gs.priv") : null, onclick: () => open(r.name) },
          el("span", { class: "st-gh-ic", html: r.private ? GS_LOCK : GS_REPO }), mine ? null : el("span", { class: "st-gh-own" }, o + "/"), el("b", {}, n)), i === 0 ? "first" : "");
      });
      if (total > shown.length && s.install_url) rows.push(row(link(tr("set.gs.more", { n: total - shown.length }), "st-gh-more", "more")));
      if (s.install_url) rows.push(row(link("+ " + tr(total ? "set.gs.manage" : "set.gs.install"), "st-gh-add", "install"), "last"));
      if (rows.length) { if (rows.length === 1) rows[0].classList.add("first"); box.replaceChildren(...rows); }
    };
    draw([], 0);
    api("/api/gh/auth/repos").then(d => draw(d.repos || [], d.total || 0)).catch(() => {});
    return box;
  };
  const ghSignIn = () => {
    const box = el("div", { class: "st-gs" }); let timer = null, alive = true;
    const stop = () => { alive = false; clearTimeout(timer); };
    const note = (k, v) => el("p", { class: "st-p st-note", "data-gs": k }, v);
    const paint = (s, flow, msg) => {
      if (!box.isConnected && box.dataset.on) return stop();
      box.dataset.on = "1";
      const kids = [];
      if (!s.enabled) kids.push(note("off", tr("set.gs.off")));
      else if (!s.configured) kids.push(note("cfg", tr("set.gs.cfg")));
      else if (flow) kids.push(ghHero("loading.signin"), el("p", { class: "st-p" }, tr("set.gs.step")),
        el("div", { class: "st-gs-code", "data-gs": "code" }, flow.user_code),
        el("div", { class: "st-gs-act" }, el("a", { class: "k-btn k-press", href: flow.verification_uri, target: "_blank", rel: "noopener noreferrer" }, tr("set.gs.open")),
          el("button", { class: "k-btn k-gray k-press", type: "button", onclick: () => { stop(); api("/api/gh/auth/disconnect", {}).catch(() => {}).then(load); } }, tr("set.gs.cancel"))),
        note("wait", tr("set.gs.wait")));
      else if (s.connected) kids.push(el("div", { class: "st-gh-wrap" }, ghHero("done.signin", s.login), ghTree(s)), row(tr("set.gs.as"), s.login || "—", "st-gs-login"),
        s.installed === 0 && s.install_url ? note("noinst", tr("set.gs.noinst")) : null,
        el("div", { class: "st-gs-act" }, el("button", { class: "k-btn k-gray k-press", type: "button", "data-gs": "disconnect", onclick: () => api("/api/gh/auth/disconnect", {}).then(load).catch(e => paint(s, null, e.message)) }, tr("set.gs.disc"))),
        note("rev", tr("set.gs.revoke")));
      else kids.push(ghHero(s.expired ? "error.auth" : "rest"), s.expired ? note("exp", tr("set.gs.expired")) : null, el("p", { class: "st-p" }, tr("set.gs.why")),
        el("div", { class: "st-gs-act" }, el("button", { class: "k-btn k-press", type: "button", "data-gs": "connect", onclick: start }, tr("set.gs.connect"))), note("net", tr("set.gs.net")));
      if (msg) kids.push(el("p", { class: "st-p st-err", role: "alert" }, msg));
      box.replaceChildren(...kids.filter(Boolean));
    };
    const load = () => { alive = true; return api("/api/gh/auth").then(s => { paint(s); }).catch(() => box.replaceChildren(el("p", { class: "wk-mut" }, tr("set.failed")))); };
    const poll = (s, flow, iv) => { timer = setTimeout(() => { if (!alive) return; api("/api/gh/auth/poll", {}).then(r => {
      if (!alive) return; if (r.status === "pending") return poll(s, flow, (r.interval || iv)); stop();
      if (r.status === "connected") return load(); load().then(() => paint(Object.assign({}, s), null, T(r.status === "denied" ? "set.gs.denied" : "set.gs.timeout"))); }).catch(e => { stop(); paint(s, null, e.message); }); }, iv * 1000); };
    const start = () => api("/api/gh/auth/start", {}).then(flow => { alive = true; api("/api/gh/auth").then(s => { paint(s, flow); poll(s, flow, flow.interval || 5); }); })
      .catch(e => api("/api/gh/auth").then(s => paint(s, null, e.message)));
    load(); return box;
  };
  const withInfo = fn => { const box = el("div", { class: "st-fill" }, el("p", { class: "wk-mut" }, tr("set.loading")));
    info().then(d => box.replaceChildren(fn(d))).catch(() => box.replaceChildren(el("p", { class: "wk-mut" }, tr("set.failed")))); return box; };
  /* Icons: one row per state, each variant a tile with its live preview; the pick is kept by AdrarUI.stateIcon */
  const IC_STATES = ["loading",  "loading.data",  "loading.signin",  "loading.tool",  "working",  "working.background",  "working.checks",  "working.automation",  "waiting",  "permission",  "unread",  "free",  "free.empty",  "paused",  "paused.stopped",  "paused.skipped",  "scheduled",  "uploading",  "openOnPC",  "reconnecting",  "offline",  "offline.terminal",  "done",  "done.background",  "done.checks",  "done.signin",  "done.automation",  "error",  "error.processing",  "error.checks",  "error.connection",  "error.auth",  "closed"];
  function iconsBlock() {
    const U = K.stateIcon, box = el("div", { class: "st-ics" });
    const mark = () => box.querySelectorAll(".st-ico").forEach(b => { const on = U.choice(b.closest(".st-ic").dataset.state) === b.dataset.variant; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
    box.append(...IC_STATES.map(s => el("div", { class: "st-ic", "data-state": s }, el("span", { class: "st-icl" }, tr("si." + s)),
      el("div", { class: "st-icv", role: "radiogroup", "aria-label": tr("si." + s) }, ...U.variants(s).map(v => el("button", { class: "st-ico", type: "button", role: "radio", "data-variant": v, "aria-checked": "false",
        onclick: () => { U.choose(s, v); mark(); } }, U(s, { size: 40, variant: v, label: tr("si.v." + s + "." + v) }), el("span", { class: "st-icn" }, tr("si.v." + s + "." + v),
        v === U.defaultVariant(s) ? el("em", {}, tr("set.ic.def")) : null)))))));
    mark();
    return card(el("p", { class: "st-p" }, tr("set.ic.sub")), box, el("button", { class: "k-btn k-gray k-press st-icr", type: "button", onclick: () => { U.reset(); mark(); } }, tr("set.ic.reset")));
  }
  const refreshAgents = () => api("/api/agents").then(d => { if (typeof setAgentCatalog === "function") setAgentCatalog(d.agents); return d.agents; }).catch(() => AGENT_CATALOG);

  /* Shortcut rows: shared by the floating window. */
  const shortcutRows = () => [[tr("d.home"), "Alt H"], [tr("nav.pending"), "Alt P"], [tr("nav.mywork"), "Alt M"], [tr("nav.auto"), "Alt A"], [tr("nav.repos"), "Alt R"], [tr("newchat"), "Alt N"], [tr("search"), "Ctrl/Cmd K"],
    [tr("d.sidebar"), "Ctrl/Cmd B"], [tr("d.ctxpanel2"), "Ctrl/Cmd ."], [tr("kb.settings"), "Ctrl/Cmd ,"], [tr("kb.help"), "? · Ctrl/Cmd /"], [tr("d.closedlg"), "Esc"]];

  function categories() {
    const T = tr;
    const cats = [
      { id: "general", title: T("set.c.general"), blocks: [
        { id: "language", title: T("set.lang"), keys: [T("set.auto")], render: () => card(langRow()) },
        { id: "pending", title: T("set.pd.t"), keys: [T("set.pd.auto"), T("set.pd.t")], render: () => {
          const sw = el("button", { class: "k-sw", type: "button", role: "switch", "data-set": "pendingAuto", "aria-label": T("set.pd.auto") });
          const paint = () => { const on = pendAuto(); sw.classList.toggle("k-on", on); sw.setAttribute("aria-checked", String(on)); };
          sw.addEventListener("click", () => { sbSave({ pendingAuto: !pendAuto() }); paint(); }); paint();
          return card(el("p", { class: "st-p" }, T("set.pd.sub")), el("div", { class: "st-row" }, el("span", { class: "st-rl" }, T("set.pd.auto")), sw)); } },
        { id: "suggest", title: T("set.sg.t"), keys: [T("set.sg.send"), T("set.sg.t")], render: () => {
          const sw = el("button", { class: "k-sw", type: "button", role: "switch", "data-set": "suggestionSend", "aria-label": T("set.sg.send") });
          const paint = () => { const on = sgSend(); sw.classList.toggle("k-on", on); sw.setAttribute("aria-checked", String(on)); };
          sw.addEventListener("click", () => { sbSave({ suggestionSend: !sgSend() }); paint(); }); paint();
          return card(el("p", { class: "st-p" }, T("set.sg.sub")), el("div", { class: "st-row" }, el("span", { class: "st-rl" }, T("set.sg.send")), sw)); } },
        { id: "about", title: T("set.about.t"), keys: [T("set.version"), "adrar"], render: () => card(el("p", { class: "st-p" }, T("set.about")), withInfo(d => row(T("set.version"), d.version, "st-version"))) }] },
      { id: "icons", title: T("set.c.icons"), blocks: [{ id: "icons", title: T("set.ic.t"), keys: IC_STATES.flatMap(s => [T("si." + s), ...K.stateIcon.variants(s).map(v => T("si.v." + s + "." + v))]), render: iconsBlock }] },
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
      { id: "github", title: T("set.c.github"), blocks: [{ id: "github", title: T("set.gh.t"), keys: ["ADRAR_GITHUB", "ADRAR_GITHUB_WRITE", "gh"], render: () => card(withInfo(d => el("div", {},
        row(T("set.gh.read"), yn(d.github.enabled), "st-gh-read"), row(T("set.gh.write"), yn(d.github.write), "st-gh-write"), el("p", { class: "st-p st-note" }, T("set.gh.how"))))) },
        { id: "ghsign", title: T("set.gs.t"), keys: [T("set.gs.t"), T("set.gs.connect"), "login", "device"], render: () => card(ghSignIn()) }] },
      { id: "server", title: T("set.c.server"), blocks: [
        { id: "server", title: T("set.sv.t"), keys: [T("set.sv.host"), T("set.sv.port"), T("set.sv.hosts"), "ADRAR_ALLOWED_HOSTS", "ADRAR_TRUST_PROXY", "ADRAR_TAILSCALE_USERS", "ADRAR_STORE_MCP", "token", "cookie"], render: () => card(withInfo(d => { const s = d.server; return el("div", {},
          row(T("set.sv.host"), s.host, "st-host"), row(T("set.sv.port"), String(s.port), "st-port"), row(T("set.sv.loop"), T(s.loopback ? "set.yes" : "set.no")),
          row(T("set.sv.hosts"), s.allowedHosts.join(", "), "st-hosts"), row(T("set.sv.extra"), s.extraAllowedHosts.join(", ") || T("set.sv.none")),
          row(T("set.sv.proxy"), T(s.trustProxy ? "set.yes" : "set.no")), row(T("set.sv.mcp"), yn(!!d.storeMcp), "st-mcp"), row(T("set.sv.tn"), s.tailnetUsers ? String(s.tailnetUsers) : T("set.sv.none"), "st-tn"), el("p", { class: "st-p st-note" }, T("set.sv.note"))); })) },
        { id: "dirs", title: T("set.dirs.t"), keys: [T("set.dir.config"), T("set.dir.state"), T("set.dir.ext")], render: () => card(withInfo(d => el("div", {},
          row(T("set.dir.config"), el("code", {}, d.dirs.config)), row(T("set.dir.state"), el("code", {}, d.dirs.state)), row(T("set.dir.ext"), el("code", {}, d.dirs.extensions))))) }] },
      { id: "shortcuts", title: T("set.c.keys"), blocks: [{ id: "keys", title: T("set.keys"), keys: shortcutRows().map(r => r[0]), render: () => card(el("p", { class: "st-p" }, T("set.keys.sub")),
        el("button", { class: "k-btn k-press st-keys", type: "button", onclick: () => shortcutsToggle(true) }, T("set.keys.open"))) }] }];
    for (const x of ext.values()) cats.push({ id: x.id, title: x.title, icon: x.icon, ext: true, blocks: [{ id: x.id, title: x.title, keys: [], render: () => {
      const box = el("div", { class: "st-ext", "data-ext": x.id });
      try { x.render(box); } catch (e) { console.error("adrar settings section", e); box.replaceChildren(el("p", { class: "wk-mut" }, tr("set.ext.failed"))); }
      return card(box); } }] });
    return cats;
  }
  const norm = s => String(s || "").toLowerCase();
  const matches = (c, b, q) => !q || [c.title, b.title, ...(b.keys || [])].some(x => norm(x).includes(q));

  /* phone list: groups with a coloured icon and the current value of each category */
  const GROUPS = [["set.g.look", ["general", "icons"]], ["set.g.work", ["agents", "rules", "automations", "github"]], ["set.g.sys", ["server", "shortcuts"]]];
  const SEARCH_ICON = ICON('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>');
  const CHEV = ICON('<path d="m9 6 6 6-6 6"/>');
  const phoneMq = () => matchMedia("(max-width:699px)");
  function catValue(id) {
    if (id === "general") { const p = window.AdrarI18n && window.AdrarI18n.pref; return p ? ((window.AdrarI18n.list.find(x => x[0] === p) || [])[1] || p) : tr("set.auto0"); }
    if (id === "agents") return AGENT_CATALOG.length ? tr("set.ag.count", { n: AGENT_CATALOG.filter(a => a.installed).length, m: AGENT_CATALOG.length }) : "";
    if (id === "github" && ST.info) return ST.info.github.write ? tr("set.gh.rw") : ST.info.github.enabled ? tr("set.gh.rd") : tr("set.off");
    return "";
  }

  function PgSettings(body, ent) {
    ST.q = ""; ST.info = null; ST.pcat = null;
    if (ent && ent.el) ent.el.classList.add("pg-settings");
    body.classList.add("pg-st");
    const mq = phoneMq(), isPhone = () => mq.matches;
    const q0 = () => norm(ST.q.trim());
    const search = el("input", { class: "pg-q st-q", type: "search", placeholder: tr("set.search"), "aria-label": tr("set.search"), autocomplete: "off", spellcheck: "false", value: ST.q });
    const list = el("nav", { class: "st-cats", "aria-label": tr("set.cats") }), main = el("div", { class: "st-main" }), pl = el("div", { class: "st-pl" });
    const head = el("div", { class: "pg-h st-head" }, el("div", {}, el("h1", {}, tr("set.title"))));
    let cats = [], dead = false;
    const inCat = () => isPhone() && !!ST.pcat && !q0();
    const paint = () => {
      if (dead) return;
      cats = categories(); const q = q0(), phone = isPhone();
      if (ST.pcat && !cats.some(c => c.id === ST.pcat)) ST.pcat = null;
      const shown = cats.filter(c => c.blocks.some(b => matches(c, b, q)));
      if (!shown.some(c => c.id === ST.cat) && shown.length && !q) ST.cat = shown[0].id;
      if (ent && ent.el) ent.el.classList.toggle("pg-settings-in", inCat());
      body.classList.toggle("st-incat", inCat());
      list.replaceChildren(...shown.map(c => el("button", { class: "st-cat" + (c.id === ST.cat && !q ? " on" : ""), type: "button", "data-cat": c.id, "aria-current": c.id === ST.cat && !q ? "true" : null,
        onclick: () => { ST.cat = c.id; search.value = ST.q = ""; paint(); } }, el("span", { class: "st-ci", html: c.icon || (c.ext ? ICONS.ext : ICONS[c.id]) || ICONS.ext, "aria-hidden": "true" }), el("span", {}, c.title))));
      /* phone, no query, no category open: the grouped list */
      if (phone && !q && !ST.pcat) {
        const known = new Set(GROUPS.flatMap(g => g[1])), grp = GROUPS.map(([k, ids]) => [tr(k), ids]);
        grp[2][1] = [...grp[2][1], ...cats.filter(c => !known.has(c.id)).map(c => c.id)];
        pl.replaceChildren(...grp.map(([title, ids]) => { const cs = ids.map(id => cats.find(c => c.id === id)).filter(Boolean); if (!cs.length) return null;
          return el("section", { class: "st-grp" }, el("h2", { class: "st-gh" }, title), el("div", { class: "st-gl" }, ...cs.map(c => { const v = catValue(c.id);
            return el("button", { class: "st-pr", type: "button", "data-cat": c.id, onclick: () => { ST.pcat = ST.cat = c.id; paint(); scrollTo(0, 0); } },
              el("span", { class: "st-pi", "data-ic": c.id, html: c.icon || (c.ext ? ICONS.ext : ICONS[c.id]) || ICONS.ext, "aria-hidden": "true" }),
              el("span", { class: "st-pl1" }, el("b", {}, c.title), v ? el("span", { class: "st-pv" }, v) : null), el("span", { class: "st-pc", html: CHEV, "aria-hidden": "true" })); }))); }));
        if (!ST.info) info().then(() => { if (!dead && isPhone() && !ST.pcat && !q0()) paint(); }).catch(() => {});
        main.replaceChildren(); main.hidden = true; pl.hidden = false; return;
      }
      pl.hidden = true; main.hidden = false;
      const out = [];
      if (inCat()) { const c = cats.find(x => x.id === ST.pcat);
        out.push(el("div", { class: "st-bar" }, el("button", { class: "st-back", type: "button", onclick: () => { ST.pcat = null; paint(); scrollTo(0, 0); } },
          el("span", { class: "st-bi", html: CHEV.replace('m9 6 6 6-6 6', 'm15 6-6 6 6 6'), "aria-hidden": "true" }), el("span", {}, tr("set.title")))), el("h1", { class: "st-ph" }, c.title)); }
      for (const c of (q ? shown : cats.filter(c => c.id === (inCat() ? ST.pcat : ST.cat)))) {
        const bs = c.blocks.filter(b => matches(c, b, q)); if (!bs.length) continue;
        out.push(el("section", { class: "st-sec", "data-cat": c.id }, !q && c.intro ? el("p", { class: "st-p st-intro" }, c.intro) : null,
          ...bs.map(b => el("div", { class: "st-block", "data-block": b.id }, el("h2", { class: "st-ct" }, bs.length > 1 || q || !c.title ? b.title : c.title), b.render()))));
      }
      if (!out.length) out.push(el("p", { class: "st-empty", role: "status" }, tr("set.none", { q: ST.q.trim() })));
      main.replaceChildren(...out);
    };
    search.addEventListener("input", () => { ST.q = search.value; paint(); });
    search.addEventListener("keydown", e => { if (e.key === "Escape" && search.value) { e.preventDefault(); e.stopPropagation(); search.value = ST.q = ""; paint(); } });
    const onMq = () => { if (!isPhone()) ST.pcat = null; paint(); };
    mq.addEventListener("change", onMq);
    body.append(head, el("div", { class: "st-grid" }, el("div", { class: "st-side" }, el("div", { class: "st-sb" }, el("span", { class: "st-si", html: SEARCH_ICON, "aria-hidden": "true" }), search), list), pl, main));
    ST.ctl = { repaint: paint }; paint();
    return { tick() {}, destroy() { dead = true; mq.removeEventListener("change", onMq); if (ST.ctl && ST.ctl.repaint === paint) ST.ctl = null; } };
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
    if (!s || typeof s !== "object" || typeof s.render !== "function") { console.warn("Adrar.registerSettingsSection: expected {id, title, render(container)}"); return null; }
    const id = String(s.id == null ? "" : s.id), title = typeof s.title === "string" ? s.title.trim().slice(0, 60) : "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/.test(id) || BUILTIN.includes(id) || !title) { console.warn("Adrar.registerSettingsSection: invalid or reserved id, or missing title"); return null; }
    const x = { id, title, icon: typeof s.icon === "string" && /^\s*<svg[\s>]/i.test(s.icon) ? s.icon : null, render: s.render };
    ext.set(id, x); if (ST.ctl) ST.ctl.repaint();
    return { unregister() { if (ext.get(id) === x) { ext.delete(id); if (ST.cat === id) ST.cat = "general"; if (ST.ctl) ST.ctl.repaint(); } } };
  }

  window.AdrarSettings = { PgSettings, shortcutsToggle, registerSection, icon: ICONS.general, keysIcon: ICONS.shortcuts };
})();
