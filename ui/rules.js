"use strict";
/* Reglas para los agentes en tres niveles: global y de proyecto (página de Ajustes, en línea) y locales de un chat («Reglas de este chat»).
   Prioridad: chat > proyecto > global. Se carga antes que app.js y usa sus globales al pintar (el, tr, api, toast, K, agentLabel…).
   Datos: GET/POST /api/rules (scope global | project con cwd | local con term o session). Los avisos de sustitución se calculan aquí,
   sin IA, con la misma regla que el servidor (el nivel más alto que fija un campo gana; vacío hereda). */
(function () {
  const A = window.AtlasI18n;
  Object.assign(A.dict.en, {
    "rl.sec": "Rules for agents", "rl.sec.sub": "Agents you start or resume from now on receive these rules. Atlas Command does not enforce them. A chat's own rules are set from the chat's menu.",
    "rl.global": "Global rules", "rl.project": "Project rules", "rl.chat": "Rules for this chat", "rl.sheet": "Rules for agents",
    "rl.global.t": "Apply to every project. Project and chat rules override them.", "rl.project.t": "Apply to one project and override the global rules.",
    "rl.chat.t": "Apply to this chat only and override project and global rules.",
    "rl.pick": "Project", "rl.pick.ph": "Pick a project", "rl.noprojects": "No known projects yet. Projects appear once an agent has worked in a git repository.",
    "rl.nochatid": "This chat has no conversation id yet, so its rules cannot be saved. Send a first message and try again.",
    "rl.stop": "Stop at", "rl.deploy": "Deploy", "rl.notify": "When finished", "rl.free": "Rules (Markdown)", "rl.inherit": "Inherit", "rl.unset": "Not set",
    "rl.nodep": "None", "rl.custom": "Custom", "rl.s.pr": "Pull request", "rl.s.develop": "Develop", "rl.s.release": "Release", "rl.s.deploy": "Deploy",
    "rl.f.stop_at": "stop at", "rl.f.deploy": "deploy", "rl.f.notify": "when finished", "rl.lv.global": "global", "rl.lv.project": "project", "rl.lv.chat": "this chat",
    "rl.n.over": "Overrides {l}: {f} {o} → {v}", "rl.n.by": "Overridden in {w}: {f} {v}", "rl.n.in": "project {n}", "rl.none.v": "none",
    "rl.others": "Rules at other levels (for comparison)", "rl.save": "Save", "rl.clear": "Remove chat rules", "rl.saved": "Rules saved",
    "rl.sent": "Rules saved and sent to the chat", "rl.sent.busy": "Rules saved. The agent is busy, so the chat was not told; it reads them the next time it starts.",
    "rl.sent.attention": "Rules saved. The agent is waiting for an answer, so the chat was not told; it reads them the next time it starts.",
    "rl.sent.gone": "Rules saved. The chat is not running, so they apply when it is resumed.", "rl.sent.failed": "Rules saved, but the message could not be sent to the chat.",
    "rl.agy": "agy only takes rules as its first message, so a resumed agy chat does not get them.",
    "rl.sys": "{a} get them as system instructions.", "rl.msg": "{a} gets them as its first message.",
    "rl.title": "Delivery", "rl.none": "No delivery rules", "rl.stops.pr": "Stops at the pull request", "rl.stops.develop": "Stops at develop",
    "rl.stops.release": "Stops at release", "rl.stops.deploy": "Goes through to deploy", "rl.nodeploy": "no deploy",
    "rl.from.local": "from this chat's rules", "rl.from.project": "from the project rules", "rl.menu": "Rules for this chat…"
  });
  Object.assign(A.dict.es, {
    "rl.sec": "Reglas para los agentes", "rl.sec.sub": "Los agentes que inicies o reanudes a partir de ahora reciben estas reglas. Atlas Command no las impone. Las reglas propias de un chat se fijan desde su menú.",
    "rl.global": "Reglas globales", "rl.project": "Reglas de proyecto", "rl.chat": "Reglas de este chat", "rl.sheet": "Reglas para los agentes",
    "rl.global.t": "Valen para todos los proyectos. Las del proyecto y las del chat las sustituyen.", "rl.project.t": "Valen para un proyecto y sustituyen a las globales.",
    "rl.chat.t": "Valen solo para este chat y sustituyen a las del proyecto y las globales.",
    "rl.pick": "Proyecto", "rl.pick.ph": "Elige un proyecto", "rl.noprojects": "Aún no hay proyectos conocidos. Aparecen cuando un agente trabaja en un repositorio git.",
    "rl.nochatid": "Este chat aún no tiene id de conversación, así que no se pueden guardar sus reglas. Envía un primer mensaje e inténtalo de nuevo.",
    "rl.stop": "Parar en", "rl.deploy": "Despliegue", "rl.notify": "Al terminar", "rl.free": "Reglas (Markdown)", "rl.inherit": "Heredar", "rl.unset": "Sin fijar",
    "rl.nodep": "Ninguno", "rl.custom": "Personalizado", "rl.s.pr": "Pull request", "rl.s.develop": "Develop", "rl.s.release": "Release", "rl.s.deploy": "Despliegue",
    "rl.f.stop_at": "parar en", "rl.f.deploy": "despliegue", "rl.f.notify": "al terminar", "rl.lv.global": "global", "rl.lv.project": "proyecto", "rl.lv.chat": "este chat",
    "rl.n.over": "Sustituye a {l}: {f} {o} → {v}", "rl.n.by": "Sustituido en {w}: {f} {v}", "rl.n.in": "el proyecto {n}", "rl.none.v": "ninguno",
    "rl.others": "Reglas de otros niveles (para comparar)", "rl.save": "Guardar", "rl.clear": "Quitar reglas del chat", "rl.saved": "Reglas guardadas",
    "rl.sent": "Reglas guardadas y enviadas al chat", "rl.sent.busy": "Reglas guardadas. El agente está ocupado, así que no se avisó al chat; las leerá la próxima vez que arranque.",
    "rl.sent.attention": "Reglas guardadas. El agente espera una respuesta, así que no se avisó al chat; las leerá la próxima vez que arranque.",
    "rl.sent.gone": "Reglas guardadas. El chat no está en marcha, así que valdrán al reanudarlo.", "rl.sent.failed": "Reglas guardadas, pero no se pudo enviar el mensaje al chat.",
    "rl.agy": "agy solo admite reglas como primer mensaje, así que un chat de agy reanudado no las recibe.",
    "rl.sys": "{a} las reciben como instrucciones de sistema.", "rl.msg": "{a} las recibe como primer mensaje.",
    "rl.title": "Entrega", "rl.none": "Sin reglas de entrega", "rl.stops.pr": "Se detiene en la pull request", "rl.stops.develop": "Se detiene en develop",
    "rl.stops.release": "Se detiene en release", "rl.stops.deploy": "Llega hasta el despliegue", "rl.nodeploy": "sin despliegue",
    "rl.from.local": "de las reglas de este chat", "rl.from.project": "de las reglas del proyecto", "rl.menu": "Reglas de este chat…"
  });

  const FIELDS = ["stop_at", "deploy", "notify"];
  const val = (f, v) => f === "stop_at" ? tr("rl.s." + v) : v === "" ? tr("rl.none.v") : v;
  const lvName = k => tr("rl.lv." + (k === "local" ? "chat" : k));

  /* Un nivel: campos estructurados + texto libre, con los avisos de sustitución frente a los otros niveles. */
  function layerEditor(scope, layer, info, hasChat) {
    const lim = info.limits || {}, inh = tr(scope === "global" ? "rl.unset" : "rl.inherit");
    const others = { local: info.local, project: info.project, global: info.global };
    const order = ["local", "project", "global"], me = scope === "chat" ? "local" : scope, mi = order.indexOf(me);
    const notes = el("div", { class: "rl-notes", "aria-live": "polite" });
    const tri = (label, value) => {   // sin fijar (hereda) | ninguno ('') | texto
      const mode = el("select", { class: "au-in rl-mode", "aria-label": label }, el("option", { value: "unset" }, inh), el("option", { value: "none" }, tr("rl.nodep")), el("option", { value: "custom" }, tr("rl.custom")));
      const txt = el("input", { class: "au-in rl-txt", type: "text", maxlength: String(lim.field || 500), "aria-label": label, value: value || "" });
      mode.value = value == null ? "unset" : value === "" ? "none" : "custom";
      const sync = () => { txt.hidden = mode.value !== "custom"; }; mode.addEventListener("change", () => { sync(); upd(); }); txt.addEventListener("input", upd); sync();
      return { node: el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, label), el("div", { class: "rl-c" }, mode, txt)),
        get: () => mode.value === "unset" ? null : mode.value === "none" ? "" : txt.value.replace(/\s+/g, " ").trim() };
    };
    const st = el("select", { class: "au-in rl-stop", "aria-label": tr("rl.stop") }, el("option", { value: "" }, inh), ...["pr", "develop", "release", "deploy"].map(v => el("option", { value: v }, tr("rl.s." + v))));
    st.value = layer.policy.stop_at || ""; st.addEventListener("change", () => upd());
    const dep = tri(tr("rl.deploy"), layer.policy.deploy), nt = tri(tr("rl.notify"), layer.policy.notify);
    const ta = el("textarea", { class: "au-ta rl-ta", rows: "6", maxlength: String(lim.rules || 20000), "aria-label": tr("rl.free") }, layer.rules || "");
    const pol = () => ({ stop_at: st.value || null, deploy: dep.get(), notify: nt.get() });
    function upd() {
      const p = pol(), out = [];
      FIELDS.forEach(f => {
        if (p[f] == null) return;
        order.slice(mi + 1).forEach(lv => { const o = others[lv] && others[lv].policy[f];   // este nivel sustituye a uno inferior
          if (o != null && o !== p[f]) out.push(el("p", { class: "rl-note rl-over" }, tr("rl.n.over", { l: lvName(lv), f: tr("rl.f." + f), o: val(f, o), v: val(f, p[f]) }))); });
        order.slice(0, mi).forEach(lv => { const o = others[lv] && others[lv].policy[f];   // uno superior lo sustituye a este
          if (o != null && o !== p[f]) out.push(el("p", { class: "rl-note rl-by" }, tr("rl.n.by", { w: lv === "project" ? tr("rl.n.in", { n: info.projectName || "" }) : lvName(lv), f: tr("rl.f." + f), v: val(f, o) }))); });
        if (scope === "global") ((info.globalOverriddenIn || {})[f] || []).filter(x => x.value !== p[f]).forEach(x => out.push(el("p", { class: "rl-note rl-by" }, tr("rl.n.by", { w: tr("rl.n.in", { n: x.name }), f: tr("rl.f." + f), v: val(f, x.value) }))));
      });
      notes.replaceChildren(...out);
    }
    const cmp = order.filter(lv => lv !== me && others[lv] && others[lv].rules).map(lv =>
      el("details", { class: "rl-cmp" }, el("summary", {}, tr("rl." + (lv === "local" ? "chat" : lv)) + (lv === "project" && info.projectName ? " · " + info.projectName : "")), el("pre", {}, others[lv].rules)));
    upd();
    return { node: el("div", { class: "rl-layer", "data-scope": scope },
      el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.stop")), el("div", { class: "rl-c" }, st)), dep.node, nt.node, notes,
      el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.free")), el("div", { class: "rl-c" }, ta)),
      cmp.length ? el("div", { class: "rl-others" }, el("span", { class: "wk-mut" }, tr("rl.others")), ...cmp) : null),
      get: () => ({ policy: pol(), rules: ta.value }) };
  }
  const deliveryNotes = info => {
    const by = Object.entries(info.delivery || {}), names = k => by.filter(([, v]) => v === k).map(([a]) => agentLabel(a));
    return ["system", "message"].filter(k => names(k).length).map(k => tr(k === "system" ? "rl.sys" : "rl.msg", { a: names(k).join(", ") })).concat(tr("rl.agy")).join(" ");
  };

  /* Ajustes → Reglas: global y de proyecto (con selector de proyectos conocidos), en línea dentro de la página de Ajustes. */
  function globalInline(onSaved) {
    const host = el("div", { class: "rl-host rl-gl" });
    const load = () => api("/api/rules").then(info => {
      const ed = layerEditor("global", info.global, info);
      host.replaceChildren(el("p", { class: "wk-mut" }, tr("rl.global.t") + " " + deliveryNotes(info)), ed.node,
        el("button", { class: "k-btn k-lg k-press rl-save", type: "button", onclick: async () => {
          try { await api("/api/rules", Object.assign({ scope: "global" }, ed.get())); toast(tr("rl.saved")); load(); onSaved && onSaved(); } catch (e) { toast(e.message, true); } } }, tr("rl.save")));
    }).catch(e => toast(e.message, true));
    load();
    return host;
  }
  function projectInline() {
    const host = el("div", { class: "rl-host rl-pj" }), sel = el("select", { class: "au-in rl-pick", "aria-label": tr("rl.pick") }, el("option", { value: "" }, tr("rl.pick.ph")));
    let seq = 0;
    const show = async cwd => {
      const n = ++seq; host.replaceChildren(); if (!cwd) return;
      try {
        const info = await api("/api/rules?cwd=" + encodeURIComponent(cwd)); if (n !== seq) return;
        if (!info.project) { host.append(el("p", { class: "wk-mut rl-noproj" }, tr("rl.noprojects"))); return; }
        const ed = layerEditor("project", info.project, info);
        host.append(ed.node, el("button", { class: "k-btn k-lg k-press rl-save", type: "button", onclick: async () => {
          try { await api("/api/rules", Object.assign({ scope: "project", cwd }, ed.get())); toast(tr("rl.saved")); show(cwd); } catch (e) { toast(e.message, true); } } }, tr("rl.save")));
      } catch (e) { toast(e.message, true); }
    };
    sel.addEventListener("change", () => show(sel.value));
    const node = el("div", { class: "rl-form" }, el("p", { class: "wk-mut" }, tr("rl.project.t")),
      el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.pick")), el("div", { class: "rl-c" }, sel)), host);
    api("/api/projects?all=1").then(d => {
      const ps = (d.projects || []);
      ps.forEach(p => sel.append(el("option", { value: p.cwd }, p.name + " — " + p.cwd)));
      if (!ps.length) host.append(el("p", { class: "wk-mut rl-noproj" }, tr("rl.noprojects")));
    }).catch(e => toast(e.message, true));
    return { node, refresh: () => sel.value && show(sel.value) };
  }
  /* The two editors for the Settings page (each one a block of its own, so the search can find them). */
  window.rulesSettingsBlocks = function () {
    let proj = null;
    return [{ id: "global", title: tr("rl.global"), keys: [tr("rl.stop"), tr("rl.deploy"), tr("rl.notify"), tr("rl.free")], render: () => el("div", { class: "rl-form" }, globalInline(() => proj && proj.refresh())) },
      { id: "project", title: tr("rl.project"), keys: [tr("rl.pick"), tr("rl.stop"), tr("rl.deploy"), tr("rl.notify"), tr("rl.free")], render: () => (proj = projectInline()).node }];
  };
  /* Kept for callers that embed the whole section: both editors, inline. */
  window.rulesSettingsSection = function () {
    const [g, p] = window.rulesSettingsBlocks();
    return el("div", { class: "rl-sec" }, el("div", { class: "k-sec" }, el("span", {}, tr("rl.sec"))), el("p", { class: "rl-sub" }, tr("rl.sec.sub")),
      el("div", { class: "k-sec" }, el("span", {}, g.title)), g.render(), el("div", { class: "k-sec" }, el("span", {}, p.title)), p.render());
  };

  /* Menú del chat → «Reglas de este chat»: q = { term } de un chat en marcha o { session } de una conversación. */
  window.rulesChatSheet = function (q) {
    api("/api/rules?" + new URLSearchParams(q)).then(info => {
      const loc = info.local || { key: null, policy: { stop_at: null, deploy: null, notify: null }, rules: "" };
      const ed = layerEditor("chat", loc, info, true);
      const send = async clear => {
        try {
          const body = clear ? { policy: {}, rules: "" } : ed.get();
          const r = await api("/api/rules", Object.assign({ scope: "local" }, q, body));
          toast(r.sent === "" ? tr("rl.sent") : r.sent ? tr("rl.sent." + r.sent) : tr("rl.saved"), !!r.sent); s.close();
        } catch (e) { toast(e.message, true); }
      };
      const body = !loc.key ? el("p", { class: "rl-nochat" }, tr("rl.nochatid")) : el("div", {}, ed.node,
        el("div", { class: "rl-btns" }, el("button", { class: "k-btn k-lg k-gray k-press rl-clear", type: "button", onclick: () => send(true) }, tr("rl.clear")),
          el("button", { class: "k-btn k-lg k-press rl-save", type: "button", onclick: () => send(false) }, tr("rl.save"))));
      const s = K.sheet({ title: tr("rl.chat"), detents: ["large"], content: el("div", { class: "rl-form" }, el("p", { class: "wk-mut" }, tr("rl.chat.t") + " " + deliveryNotes(info)), body) });
    }).catch(e => toast(e.message, true));
  };
})();
