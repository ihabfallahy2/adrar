"use strict";
/* Reglas para los agentes, solo Markdown, en tres niveles: global y de proyecto (página de Ajustes) y de un chat («Reglas de este chat»).
   Prioridad: chat > proyecto > global. Se carga antes que app.js y usa sus globales al pintar (el, tr, api, toast, K, agentLabel…).
   Datos: GET/POST /api/rules (scope global | project con cwd | local con term o session), GET /api/rules/files y POST /api/rules/file
   (archivos de reglas propios de cada CLI: el cliente manda un id fijo y el hash del que editó, nunca una ruta). */
(function () {
  const A = window.AdrarI18n;
  Object.assign(A.dict.en, {
    "rl.sec": "Rules for agents", "rl.sec.sub": "Write rules in Markdown at three levels: global, project and chat. Chat rules override project rules, which override global rules. Agents you start or resume from now on receive them. adrar does not enforce them. A chat's own rules are set from the chat's menu.",
    "rl.global": "Global rules", "rl.project": "Project rules", "rl.menu": "Rules for this chat…", "rl.chat": "Rules for this chat", "rl.sheet": "Rules for agents",
    "rl.global.t": "Apply to every project. Project and chat rules override them.", "rl.project.t": "Apply to one project and override the global rules.",
    "rl.chat.t": "Apply to this chat only and override project and global rules.",
    "rl.edit": "Rules", "rl.level": "Level", "rl.lv.global": "Global", "rl.lv.project": "Project",
    "rl.pick": "Project", "rl.pick.ph": "Pick a project", "rl.noprojects": "No known projects yet. Projects appear once an agent has worked in a git repository.",
    "rl.nochatid": "This chat has no conversation id yet, so its rules cannot be saved. Send a first message and try again.",
    "rl.free": "Rules (Markdown)", "rl.save": "Save", "rl.clear": "Remove chat rules", "rl.saved": "Rules saved",
    "rl.also.global": "This project also has global rules (shown collapsed)", "rl.also.project": "This chat also gets project rules (shown collapsed)",
    "rl.also.global2": "This chat also gets global rules (shown collapsed)", "rl.pickfirst": "Pick a project to edit its rules.",
    "rl.sent": "Rules saved and sent to the chat", "rl.sent.busy": "Rules saved. The agent is busy, so the chat was not told; it reads them the next time it starts.",
    "rl.sent.attention": "Rules saved. The agent is waiting for an answer, so the chat was not told; it reads them the next time it starts.",
    "rl.sent.gone": "Rules saved. The chat is not running, so they apply when it is resumed.", "rl.sent.failed": "Rules saved, but the message could not be sent to the chat.",
    "rl.agy": "agy only takes rules as its first message, so a resumed agy chat does not get them.",
    "rl.sys": "{a} get them as system instructions.", "rl.msg": "{a} gets them as its first message.",
    "rl.rs.h": "Restart after a change", "rl.rs.sw": "Ask agents to restart what serves a finished change", "rl.rs.t": "Adds one rule to every session: after finishing a change you asked for, the agent restarts the project's server or app so the change is visible. It applies to sessions that start from now on.",
    "rl.prev": "What the agent receives", "rl.prev.t": "The text each agent gets when it starts, for the selected project (global rules only when none is selected), with your unsaved edits.",
    "rl.prev.none": "Nothing: no rules are set.", "rl.d.system": "Delivered as system instructions", "rl.d.message": "Delivered as the first message (not on a resumed chat)",
    "rl.nf": "Files the agents already load", "rl.nf.t": "Rule files the agent programs read on their own, in addition to the rules above. Only the repository root is listed: files in subfolders also apply to what is under them. Changes to a file apply to agents started afterwards.",
    "rl.nf.norepo": "Pick a project to also see the files in its repository.", "rl.nf.missing": "Not found", "rl.nf.size": "{n} bytes", "rl.nf.show": "Show content",
    "rl.nf.edit": "Edit", "rl.nf.create": "Create", "rl.nf.review": "Review changes", "rl.nf.back": "Back to editing", "rl.nf.confirm": "Confirm and save", "rl.nf.cancel": "Cancel",
    "rl.nf.nochange": "No changes.", "rl.nf.saved": "File saved", "rl.nf.changed": "The file changed on disk since you opened it. It was reloaded: review it and try again.",
    "rl.nf.kind.user": "Your own file", "rl.nf.kind.local": "Local file, ignored by git", "rl.nf.kind.repo": "Repository file",
    "rl.nf.why.tracked": "Read-only here. This file belongs to the repository: change it through an issue and a pull request.",
    "rl.nf.why.symlink": "Not editable: it is a link that points outside its folder.", "rl.nf.why.large": "Not editable: the file is too large or is not text.",
    "rl.nf.confirmq": "Writing changes this file on disk right away. Review the differences, then confirm.", "rl.nf.edited": "Edited content", "rl.nf.cur": "Current file"
  });
  Object.assign(A.dict.es, {
    "rl.sec": "Reglas para los agentes", "rl.sec.sub": "Escribe reglas en Markdown en tres niveles: global, de proyecto y de chat. Las del chat sustituyen a las del proyecto, que sustituyen a las globales. Los agentes que inicies o reanudes a partir de ahora las reciben. adrar no las impone. Las reglas propias de un chat se fijan desde su menú.",
    "rl.global": "Reglas globales", "rl.project": "Reglas de proyecto", "rl.menu": "Reglas de este chat…", "rl.chat": "Reglas de este chat", "rl.sheet": "Reglas para los agentes",
    "rl.global.t": "Valen para todos los proyectos. Las del proyecto y las del chat las sustituyen.", "rl.project.t": "Valen para un proyecto y sustituyen a las globales.",
    "rl.chat.t": "Valen solo para este chat y sustituyen a las del proyecto y las globales.",
    "rl.edit": "Reglas", "rl.level": "Nivel", "rl.lv.global": "Global", "rl.lv.project": "Proyecto",
    "rl.pick": "Proyecto", "rl.pick.ph": "Elige un proyecto", "rl.noprojects": "Aún no hay proyectos conocidos. Aparecen cuando un agente trabaja en un repositorio git.",
    "rl.nochatid": "Este chat aún no tiene id de conversación, así que no se pueden guardar sus reglas. Envía un primer mensaje e inténtalo de nuevo.",
    "rl.free": "Reglas (Markdown)", "rl.save": "Guardar", "rl.clear": "Quitar reglas del chat", "rl.saved": "Reglas guardadas",
    "rl.also.global": "Este proyecto también tiene reglas globales (se muestran plegadas)", "rl.also.project": "Este chat también recibe reglas del proyecto (se muestran plegadas)",
    "rl.also.global2": "Este chat también recibe reglas globales (se muestran plegadas)", "rl.pickfirst": "Elige un proyecto para editar sus reglas.",
    "rl.sent": "Reglas guardadas y enviadas al chat", "rl.sent.busy": "Reglas guardadas. El agente está ocupado, así que no se avisó al chat; las leerá la próxima vez que arranque.",
    "rl.sent.attention": "Reglas guardadas. El agente espera una respuesta, así que no se avisó al chat; las leerá la próxima vez que arranque.",
    "rl.sent.gone": "Reglas guardadas. El chat no está en marcha, así que valdrán al reanudarlo.", "rl.sent.failed": "Reglas guardadas, pero no se pudo enviar el mensaje al chat.",
    "rl.agy": "agy solo admite reglas como primer mensaje, así que un chat de agy reanudado no las recibe.",
    "rl.sys": "{a} las reciben como instrucciones de sistema.", "rl.msg": "{a} las recibe como primer mensaje.",
    "rl.rs.h": "Reiniciar tras un cambio", "rl.rs.sw": "Pedir a los agentes que reinicien lo que sirve un cambio terminado", "rl.rs.t": "Añade una regla a todas las sesiones: al terminar un cambio que pediste, el agente reinicia el servidor o la app del proyecto para que el cambio se vea. Se aplica a las sesiones que arranquen a partir de ahora.",
    "rl.prev": "Lo que recibe el agente", "rl.prev.t": "El texto que recibe cada agente al arrancar, para el proyecto elegido (solo las reglas globales si no hay ninguno), con tus cambios sin guardar.",
    "rl.prev.none": "Nada: no hay reglas.", "rl.d.system": "Se entrega como instrucciones de sistema", "rl.d.message": "Se entrega como primer mensaje (no en un chat reanudado)",
    "rl.nf": "Archivos que los agentes ya cargan", "rl.nf.t": "Archivos de reglas que los programas de agente leen por su cuenta, además de las reglas de arriba. Solo se listan los de la raíz del repositorio: los de subcarpetas también valen para lo que cuelga de ellas. Los cambios en un archivo valen para los agentes que arranquen después.",
    "rl.nf.norepo": "Elige un proyecto para ver también los archivos de su repositorio.", "rl.nf.missing": "No existe", "rl.nf.size": "{n} bytes", "rl.nf.show": "Ver contenido",
    "rl.nf.edit": "Editar", "rl.nf.create": "Crear", "rl.nf.review": "Revisar cambios", "rl.nf.back": "Volver a editar", "rl.nf.confirm": "Confirmar y guardar", "rl.nf.cancel": "Cancelar",
    "rl.nf.nochange": "Sin cambios.", "rl.nf.saved": "Archivo guardado", "rl.nf.changed": "El archivo cambió en disco desde que lo abriste. Se ha recargado: revísalo e inténtalo de nuevo.",
    "rl.nf.kind.user": "Archivo propio", "rl.nf.kind.local": "Archivo local, ignorado por git", "rl.nf.kind.repo": "Archivo del repositorio",
    "rl.nf.why.tracked": "Solo lectura aquí. Este archivo es del repositorio: cámbialo con una incidencia y una pull request.",
    "rl.nf.why.symlink": "No editable: es un enlace que apunta fuera de su carpeta.", "rl.nf.why.large": "No editable: el archivo es demasiado grande o no es texto.",
    "rl.nf.confirmq": "Guardar cambia este archivo en disco al instante. Revisa las diferencias y confirma.", "rl.nf.edited": "Contenido editado", "rl.nf.cur": "Archivo actual"
  });


  /* The text agents receive: the same as the server's rules_render (the live preview is checked against it). */
  const RL = { head: "Rules set in adrar for this session:", titles: [["local", "Chat rules"], ["project", "Project rules"], ["global", "Global rules"]] };
  function renderRules(rules, precedence, restart) {
    const free = RL.titles.map(([k, t]) => [t, (rules[k] || "").trim()]).filter(x => x[1]);
    const parts = free.map(([t, r]) => "## " + t + "\n" + r);
    if (free.length > 1) parts.push(precedence);
    if (restart) parts.push("## Restart\n" + restart);
    return parts.length ? RL.head + "\n\n" + parts.join("\n\n") : "";
  }
  window.rulesRender = renderRules;
  const received = (info, agent, text) => !text ? "" : info.delivery[agent] === "message" ? info.agyIntro + "\n\n" + text : text;

  /* Line diff (no library): common head and tail trimmed, then a longest-common-subsequence on the middle. */
  function lineDiff(a, b) {
    const x = a.split("\n"), y = b.split("\n");
    let s = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++;
    let e = 0; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
    const mx = x.slice(s, x.length - e), my = y.slice(s, y.length - e), out = x.slice(0, s).map(t => ({ k: " ", t }));
    if (mx.length * my.length > 4e6) { mx.forEach(t => out.push({ k: "-", t })); my.forEach(t => out.push({ k: "+", t })); }
    else {
      const n = mx.length, m = my.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = mx[i] === my[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      let i = 0, j = 0;
      while (i < n && j < m) { if (mx[i] === my[j]) { out.push({ k: " ", t: mx[i] }); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ k: "-", t: mx[i++] }); else out.push({ k: "+", t: my[j++] }); }
      while (i < n) out.push({ k: "-", t: mx[i++] }); while (j < m) out.push({ k: "+", t: my[j++] });
    }
    return out.concat(x.slice(x.length - e).map(t => ({ k: " ", t })));
  }
  window.rulesLineDiff = lineDiff;
  const diffNode = (a, b) => {
    const d = lineDiff(a, b), changed = d.some(l => l.k !== " ");
    return { changed, node: el("pre", { class: "rl-diff", "aria-label": tr("rl.nf.review") }, ...d.map(l => el("span", { class: "rl-dl rl-d" + (l.k === "+" ? "a" : l.k === "-" ? "r" : "c") }, (l.k === " " ? "  " : l.k + " ") + l.t + "\n"))) };
  };

  /* One Markdown editor for a level; `others` are the plain texts of the other levels, collapsed. */
  function layerEditor(scope, layer, info, others, onInput) {
    const ta = el("textarea", { class: "au-ta rl-ta", rows: "10", maxlength: String((info.limits || {}).rules || 20000), "aria-label": tr("rl.free"), spellcheck: "false" }, layer.rules || "");
    if (onInput) ta.addEventListener("input", () => onInput(ta.value));
    const cmp = (others || []).filter(o => o.text).map(o => el("details", { class: "rl-cmp" }, el("summary", {}, tr(o.note)), el("pre", {}, o.text)));
    return { node: el("div", { class: "rl-layer", "data-scope": scope }, el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.free")), el("div", { class: "rl-c" }, ta)),
      cmp.length ? el("div", { class: "rl-others" }, ...cmp) : null), ta, get: () => ({ rules: ta.value }) };
  }
  const deliveryNotes = info => {
    const by = Object.entries(info.delivery || {}), names = k => by.filter(([, v]) => v === k).map(([a]) => agentLabel(a));
    return ["system", "message"].filter(k => names(k).length).map(k => tr(k === "system" ? "rl.sys" : "rl.msg", { a: names(k).join(", ") })).concat(tr("rl.agy")).join(" ");
  };

  /* ---- Settings > Rules: one page. The selection (level and project) is shared by the editor, the preview and the files. ---- */
  const RS = { level: "global", cwd: "" };
  const tell = new Set();           // painters of the blocks that follow the selection
  const notify = () => tell.forEach(f => f());

  function editorBlock() {
    const host = el("div", { class: "rl-host" });
    let seq = 0;
    const sw = el("div", { class: "rl-sw", role: "group", "aria-label": tr("rl.level") });
    const sel = el("select", { class: "au-in rl-pick", "aria-label": tr("rl.pick") }, el("option", { value: "" }, tr("rl.pick.ph")));
    const pickRow = el("div", { class: "rl-f rl-pickrow" }, el("label", { class: "rl-l" }, tr("rl.pick")), el("div", { class: "rl-c" }, sel));
    const paintSw = () => { sw.replaceChildren(...["global", "project"].map(l => el("button", { class: "rl-lv k-btn k-press" + (RS.level === l ? " on" : " k-gray"), type: "button", "data-level": l,
      "aria-pressed": RS.level === l ? "true" : "false", onclick: () => { RS.level = l; paintSw(); show(); notify(); } }, tr("rl.lv." + l)))); pickRow.hidden = RS.level !== "project"; };
    const show = async () => {
      const n = ++seq; host.replaceChildren();
      if (RS.level === "project" && !RS.cwd) { host.append(el("p", { class: "wk-mut rl-noproj" }, tr("rl.pickfirst"))); return; }
      try {
        const info = await api("/api/rules" + (RS.cwd ? "?cwd=" + encodeURIComponent(RS.cwd) : "")); if (n !== seq) return;
        const proj = RS.level === "project";
        if (proj && !info.project) { host.append(el("p", { class: "wk-mut rl-noproj" }, tr("rl.noprojects"))); return; }
        const layer = proj ? info.project : info.global;
        const others = proj ? [{ note: "rl.also.global", text: info.global.rules }] : [];
        const ed = layerEditor(RS.level, layer, info, others, v => { RS.draft = { level: RS.level, cwd: RS.cwd, text: v }; notify(); });
        RS.draft = { level: RS.level, cwd: RS.cwd, text: layer.rules || "" }; RS.info = info; notify();
        host.append(el("p", { class: "wk-mut" }, tr(proj ? "rl.project.t" : "rl.global.t") + " " + deliveryNotes(info)), ed.node,
          el("button", { class: "k-btn k-lg k-press rl-save", type: "button", onclick: async () => {
            try { await api("/api/rules", Object.assign(proj ? { scope: "project", cwd: RS.cwd } : { scope: "global" }, ed.get())); toast(tr("rl.saved")); show(); } catch (e) { toast(e.message, true); } } }, tr("rl.save")));
      } catch (e) { toast(e.message, true); }
    };
    sel.addEventListener("change", () => { RS.cwd = sel.value; show(); notify(); });
    api("/api/projects?all=1").then(d => {
      (d.projects || []).forEach(p => sel.append(el("option", { value: p.cwd }, p.name + " — " + p.cwd)));
      sel.value = RS.cwd; if (sel.value !== RS.cwd) RS.cwd = sel.value;
      if (!(d.projects || []).length) host.append(el("p", { class: "wk-mut rl-noproj" }, tr("rl.noprojects")));
    }).catch(e => toast(e.message, true));
    paintSw(); show();
    return el("div", { class: "rl-form" }, el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.level")), el("div", { class: "rl-c" }, sw)), pickRow, host);
  }

  /* Settings > Rules > "Restart after a change": a global switch that adds one rule for agents. It reaches sessions that start afterwards. */
  function restartBlock() {
    const sw = el("button", { class: "k-sw", type: "button", role: "switch", "data-set": "restart", "aria-label": tr("rl.rs.sw") });
    const paint = on => { sw.classList.toggle("k-on", on); sw.setAttribute("aria-checked", String(on)); };
    paint(false);
    api("/api/rules").then(i => { paint(!!i.restart); }).catch(() => {});
    sw.addEventListener("click", () => { const on = !sw.classList.contains("k-on"); paint(on);
      api("/api/rules", { scope: "restart", on }).then(i => { if (RS.info) { RS.info.restart = i.restart; RS.info.restartText = i.restartText; } notify(); })
        .catch(e => { paint(!on); toast(e.message, true); }); });
    return el("div", { class: "st-card" }, el("p", { class: "st-p" }, tr("rl.rs.t")), el("div", { class: "st-row" }, el("span", { class: "st-rl" }, tr("rl.rs.sw")), sw));
  }

  function previewBlock() {
    const host = el("div", { class: "rl-prev" });
    const paint = () => {
      const info = RS.info; if (!info) { host.replaceChildren(); return; }
      const rules = { global: info.global.rules, project: info.project ? info.project.rules : "", local: "" };
      const d = RS.draft;
      if (d && d.cwd === RS.cwd && d.level === RS.level) { if (d.level === "global") rules.global = d.text; else if (info.project) rules.project = d.text; }
      const text = renderRules(rules, info.precedence, info.restart ? info.restartText : "");
      host.replaceChildren(...Object.keys(info.delivery).map(a => el("div", { class: "rl-pa", "data-agent": a }, el("div", { class: "rl-pah" }, el("b", {}, agentLabel(a)), el("span", { class: "wk-mut" }, tr("rl.d." + info.delivery[a]))),
        el("pre", { class: "rl-pre" }, received(info, a, text) || tr("rl.prev.none")))));
    };
    tell.add(paint); paint();
    return el("div", { class: "rl-form" }, el("p", { class: "wk-mut" }, tr("rl.prev.t")), host);
  }

  function fileCard(f, cwd, reload) {
    const box = el("div", { class: "rl-nf", "data-id": f.id, "data-editable": f.editable ? "1" : "0" });
    const head = el("div", { class: "rl-nfh" }, el("code", {}, f.label), el("span", { class: "wk-mut" }, tr("rl.nf.kind." + f.kind) + " · " + (f.exists ? tr("rl.nf.size", { n: f.size }) : tr("rl.nf.missing"))));
    const view = () => {
      const kids = [head];
      if (f.exists && f.content) kids.push(el("details", { class: "rl-nfc" }, el("summary", {}, tr("rl.nf.show")), el("pre", { class: "rl-pre" }, f.content)));
      if (!f.editable && f.why) kids.push(el("p", { class: "wk-mut rl-nfn" }, tr("rl.nf.why." + f.why)));
      if (f.editable) kids.push(el("button", { class: "k-btn k-gray k-press rl-nf-edit", type: "button", onclick: edit }, tr(f.exists ? "rl.nf.edit" : "rl.nf.create")));
      box.replaceChildren(...kids);
    };
    const edit = () => {
      const ta = el("textarea", { class: "au-ta rl-ta rl-nf-ta", rows: "10", spellcheck: "false", "aria-label": f.label }, f.content);
      const review = () => {
        const d = diffNode(f.content, ta.value);
        const conf = el("button", { class: "k-btn k-press rl-nf-confirm", type: "button", disabled: !d.changed, onclick: async () => {
          try { await api("/api/rules/file", { id: f.id, cwd, content: ta.value, hash: f.hash }); toast(tr("rl.nf.saved")); reload(); }
          catch (e) { toast(e.status === 409 ? tr("rl.nf.changed") : e.message, true); if (e.status === 409) reload(); } } }, tr("rl.nf.confirm"));
        box.replaceChildren(head, el("p", { class: "wk-mut" }, tr(d.changed ? "rl.nf.confirmq" : "rl.nf.nochange")), d.node,
          el("div", { class: "rl-btns" }, el("button", { class: "k-btn k-gray k-press rl-nf-back", type: "button", onclick: () => { box.replaceChildren(head, ta, btns); } }, tr("rl.nf.back")), conf));
      };
      const btns = el("div", { class: "rl-btns" }, el("button", { class: "k-btn k-gray k-press rl-nf-cancel", type: "button", onclick: view }, tr("rl.nf.cancel")),
        el("button", { class: "k-btn k-press rl-nf-review", type: "button", onclick: review }, tr("rl.nf.review")));
      box.replaceChildren(head, ta, btns);
    };
    view();
    return box;
  }
  function filesBlock() {
    const host = el("div", { class: "rl-files" });
    let seq = 0;
    const paint = async () => {
      const n = ++seq;
      try {
        const r = await api("/api/rules/files" + (RS.cwd ? "?cwd=" + encodeURIComponent(RS.cwd) : "")); if (n !== seq) return;
        host.replaceChildren(...(r.repo ? [] : [el("p", { class: "wk-mut rl-norepo" }, tr("rl.nf.norepo"))]), ...r.agents.map(a => el("div", { class: "rl-na", "data-agent": a.id }, el("b", {}, a.label), ...a.files.map(f => fileCard(f, RS.cwd, paint)))));
      } catch (e) { toast(e.message, true); }
    };
    let last = RS.cwd; tell.add(() => { if (RS.cwd !== last) { last = RS.cwd; paint(); } });
    paint();
    return el("div", { class: "rl-form" }, el("p", { class: "wk-mut" }, tr("rl.nf.t")), host);
  }

  /* The blocks for the Settings page (each one a block of its own, so the search can find them). */
  window.rulesSettingsBlocks = function () {
    tell.clear(); RS.info = null; RS.draft = null;
    return [{ id: "editor", title: tr("rl.edit"), keys: [tr("rl.global"), tr("rl.project"), tr("rl.free"), tr("rl.pick")], render: editorBlock },
      { id: "restart", title: tr("rl.rs.h"), keys: [tr("rl.rs.h"), tr("rl.rs.sw"), "restart"], render: restartBlock },
      { id: "preview", title: tr("rl.prev"), keys: [tr("rl.prev")], render: previewBlock },
      { id: "files", title: tr("rl.nf"), keys: [tr("rl.nf"), "CLAUDE.md", "AGENTS.md", "GEMINI.md", "CLAUDE.local.md"], render: filesBlock }];
  };
  /* Kept for callers that embed the whole section. */
  window.rulesSettingsSection = function () {
    const bs = window.rulesSettingsBlocks();
    return el("div", { class: "rl-sec" }, el("div", { class: "k-sec" }, el("span", {}, tr("rl.sec"))), el("p", { class: "rl-sub" }, tr("rl.sec.sub")),
      ...bs.flatMap(b => [el("div", { class: "k-sec" }, el("span", {}, b.title)), b.render()]));
  };

  /* Menú del chat → «Reglas de este chat»: q = { term } de un chat en marcha o { session } de una conversación. */
  window.rulesChatSheet = function (q) {
    api("/api/rules?" + new URLSearchParams(q)).then(info => {
      const loc = info.local || { key: null, rules: "" };
      const ed = layerEditor("chat", loc, info, [{ note: "rl.also.project", text: info.project && info.project.rules }, { note: "rl.also.global2", text: info.global.rules }]);
      const send = async clear => {
        try {
          const r = await api("/api/rules", Object.assign({ scope: "local" }, q, clear ? { rules: "" } : ed.get()));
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
