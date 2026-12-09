"use strict";
/* Vista «Trabajo» del panel de la sesión: la incidencia, el PR de la rama, sus comprobaciones y ejecuciones, los cambios y lo
   relacionado del repositorio, en una sola columna y en vivo. Se carga antes que app.js y solo usa sus funciones al pintar
   (el, tr, ghFetch, ghLink, wbAv, tsAgo, md, store, toast, K…), que son globales de app.js.
   Datos: /api/gh/work (PR, ejecuciones, incidencia; cada 10 s), /api/gh/run (ejecuciones en curso; cada 3 s),
   /api/gh/related (PR/incidencias/ejecuciones del repositorio; cada 30 s). Si el servidor contesta «refreshing» (acaba de empezar a
   releer) se vuelve a pedir enseguida, de modo que el dato nuevo llega sin esperar al siguiente turno. Todo se detiene con el
   panel oculto. */
(function () {
  const A = window.AtlasI18n;
  Object.assign(A.dict.en, {
    "wk.tab": "Work", "wk.issue": "Issue", "wk.pr": "Pull request", "wk.link": "Link issue", "wk.change": "Change", "wk.unlink": "Unlink issue",
    "wk.pick": "Pick an issue", "wk.noissues": "There are no open issues to link.", "wk.linked": "Issue linked", "wk.unlinked": "Issue unlinked",
    "wk.src.branch": "from the branch name", "wk.src.pr": "closed by the PR", "wk.src.manual": "linked by you",
    "wk.nolink": "No issue linked to this session.", "wk.desc": "Description", "wk.loading": "Loading the GitHub data…",
    "wk.issueerr": "Could not load the issue: {e}", "wk.checks": "Check Status", "wk.runs": "Workflow runs", "wk.noruns": "No runs on this branch yet.",
    "wk.steps": "{a}/{b} steps", "wk.log": "Failed step log", "wk.viewlog": "View the log", "wk.rundetail": "Details",
    "wk.related": "Related", "wk.f.all": "All", "wk.f.pr": "PRs", "wk.f.issue": "Issues", "wk.f.run": "Runs",
    "wk.openrepo": "Open repository", "wk.norelated": "Nothing open in this repository.", "wk.refresh": "Refresh",
    "wk.upd.now": "Updated just now", "wk.upd": "Updated {t} ago", "wk.upd.none": "Not updated yet", "wk.refresherr": "Could not refresh: {e}",
    "wk.create": "Nothing on GitHub for this branch yet.", "wk.readonly": "Creating issues and pull requests from here needs ATLAS_GITHUB_WRITE=1.",
    "wk.r.success": "Passed", "wk.r.failure": "Failed", "wk.r.cancelled": "Cancelled", "wk.r.timed_out": "Timed out", "wk.r.skipped": "Skipped",
    "wk.kind.pr": "Pull request", "wk.kind.issue": "Issue", "wk.kind.run": "Run", "wk.changes": "Changes", "wk.commentsn": ["{n} comment", "{n} comments"],
    "wk.base": "into {b}", "wk.repo": "Repository", "wk.openprs": "Open pull requests", "wk.openissues": "Open issues", "wk.branchruns": "Latest runs on {b}", "wk.none": "None",
    "rl.title": "Delivery", "rl.edit": "Edit rules", "rl.none": "No delivery rules", "rl.stops.pr": "Stops at the pull request", "rl.stops.develop": "Stops at develop",
    "rl.stops.release": "Stops at release", "rl.stops.deploy": "Goes through to deploy", "rl.nodeploy": "no deploy", "rl.sheet": "Rules for agents",
    "rl.global": "All projects", "rl.project": "This project", "rl.noproject": "This folder is not in a git repository, so there are no project rules.",
    "rl.stop": "Stop at", "rl.deploy": "Deploy", "rl.notify": "When finished", "rl.free": "Rules (Markdown)", "rl.inherit": "Inherit", "rl.unset": "Not set",
    "rl.nodep": "None", "rl.custom": "Custom", "rl.s.pr": "Pull request", "rl.s.develop": "Develop", "rl.s.release": "Release", "rl.s.deploy": "Deploy",
    "rl.inh": "inherited: {v}", "rl.save": "Save", "rl.saved": "Rules saved", "rl.hint": "Agents you start from now on receive these rules. Atlas Command does not enforce them.",
    "rl.sys": "{a} get them as system instructions.", "rl.msg": "{a} gets them as its first message."
  });
  Object.assign(A.dict.es, {
    "wk.tab": "Trabajo", "wk.issue": "Incidencia", "wk.pr": "Pull request", "wk.link": "Vincular incidencia", "wk.change": "Cambiar", "wk.unlink": "Desvincular incidencia",
    "wk.pick": "Elige una incidencia", "wk.noissues": "No hay incidencias abiertas que vincular.", "wk.linked": "Incidencia vinculada", "wk.unlinked": "Incidencia desvinculada",
    "wk.src.branch": "por el nombre de la rama", "wk.src.pr": "la cierra el PR", "wk.src.manual": "vinculada por ti",
    "wk.nolink": "Ninguna incidencia vinculada a esta sesión.", "wk.desc": "Descripción", "wk.loading": "Cargando los datos de GitHub…",
    "wk.issueerr": "No se pudo cargar la incidencia: {e}", "wk.checks": "Estado de las comprobaciones", "wk.runs": "Ejecuciones de workflows", "wk.noruns": "Aún no hay ejecuciones en esta rama.",
    "wk.steps": "{a}/{b} pasos", "wk.log": "Registro del paso fallido", "wk.viewlog": "Ver el registro", "wk.rundetail": "Detalles",
    "wk.related": "Relacionado", "wk.f.all": "Todo", "wk.f.pr": "PR", "wk.f.issue": "Incidencias", "wk.f.run": "Ejecuciones",
    "wk.openrepo": "Abrir repositorio", "wk.norelated": "No hay nada abierto en este repositorio.", "wk.refresh": "Actualizar",
    "wk.upd.now": "Actualizado ahora mismo", "wk.upd": "Actualizado hace {t}", "wk.upd.none": "Sin actualizar aún", "wk.refresherr": "No se pudo actualizar: {e}",
    "wk.create": "Aún no hay nada en GitHub para esta rama.", "wk.readonly": "Crear incidencias y pull requests desde aquí necesita ATLAS_GITHUB_WRITE=1.",
    "wk.r.success": "Correcta", "wk.r.failure": "Fallida", "wk.r.cancelled": "Cancelada", "wk.r.timed_out": "Tiempo agotado", "wk.r.skipped": "Omitida",
    "wk.kind.pr": "Pull request", "wk.kind.issue": "Incidencia", "wk.kind.run": "Ejecución", "wk.changes": "Cambios", "wk.commentsn": ["{n} comentario", "{n} comentarios"],
    "wk.base": "hacia {b}", "wk.repo": "Repositorio", "wk.openprs": "Pull requests abiertos", "wk.openissues": "Incidencias abiertas", "wk.branchruns": "Últimas ejecuciones en {b}", "wk.none": "Ninguno",
    "rl.title": "Entrega", "rl.edit": "Editar reglas", "rl.none": "Sin reglas de entrega", "rl.stops.pr": "Se detiene en el pull request", "rl.stops.develop": "Se detiene en develop",
    "rl.stops.release": "Se detiene en la release", "rl.stops.deploy": "Llega hasta el despliegue", "rl.nodeploy": "sin despliegue", "rl.sheet": "Reglas para los agentes",
    "rl.global": "Todos los proyectos", "rl.project": "Este proyecto", "rl.noproject": "Esta carpeta no está en un repositorio git, así que no hay reglas de proyecto.",
    "rl.stop": "Detenerse en", "rl.deploy": "Despliegue", "rl.notify": "Al terminar", "rl.free": "Reglas (Markdown)", "rl.inherit": "Heredar", "rl.unset": "Sin definir",
    "rl.nodep": "Ninguno", "rl.custom": "Personalizado", "rl.s.pr": "Pull request", "rl.s.develop": "Develop", "rl.s.release": "Release", "rl.s.deploy": "Despliegue",
    "rl.inh": "heredado: {v}", "rl.save": "Guardar", "rl.saved": "Reglas guardadas", "rl.hint": "Los agentes que lances a partir de ahora reciben estas reglas. Atlas Command no las impone.",
    "rl.sys": "{a} las reciben como instrucciones del sistema.", "rl.msg": "{a} las recibe como primer mensaje."
  });
})();

/* Flujo del cambio de la sesión: pista rama -> PR -> checks -> develop -> main (campo «flow» de /api/gh/work).
   La etapa actual se anima; cuando el cambio avanza, el relleno crece desde la etapa en la que estaba. */
/* Flujo: árbol de ramas con un carril por tarea (la de la sesión primero). Cada carril baja del tronco, lleva sus commits y
   los nodos PR -> checks -> fusión, y vuelve a subir; develop sube a main por el nodo de publicación. */
const FL_PREV = new Map();
const FL_I = {
  branch: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="7" r="2.2"/><path d="M6 7.2v9.6M18 9.2c0 5-7 3.5-11.2 8"/>',
  pr: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V10a3 3 0 0 0-3-3h-3M14 4.8L11.8 7 14 9.2"/>',
  ok: '<path d="M5.5 12.5l4.2 4.2 8.8-9.4"/>', bad: '<path d="M7 7l10 10M17 7L7 17"/>',
  spin: '<path class="fl-spin" d="M12 4a8 8 0 1 1-8 8"/>', wait: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  merge: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="13" r="2.2"/><path d="M6 7.2v9.6M6 7.5c0 4 5 5.5 9.8 5.5"/>',
  tag: '<path d="M3.5 12.5V4h8.5l9 9-8.5 8.5z"/><circle cx="8" cy="8.5" r="1.4"/>',
  get relmerge() { return this.tag; }
};
const FL_X = { branch: 62, pr: 156, checks: 194, merge: 232, relmerge: 232 }, FL_W = 320, FL_STEP = 36;
function flSub(c, st, ci, done) {
  const k = (c.pr && c.pr.checks) || {}, s = st[ci], extra = [];
  if (c.branch === "develop") return c.ahead ? [tr("fl.x.pending", { n: c.ahead }), "wait"] : [tr("fl.x.uptodate"), "done"];
  if (done) return [tr("fl.shipped"), "done"];
  let t;
  if (s.id === "branch") { t = tr("fl.x.branch"); if (c.ahead) extra.push(tr("fl.ahead", { n: c.ahead })); }
  else if (s.id === "pr") t = tr(s.state === "fail" ? "fl.x.closed" : "fl.x.nopr");
  else if (s.id === "checks") t = s.state === "fail" ? tr("fl.x.ckfail", { n: k.failed || 1 }) : tr("fl.x.ckrun", { n: k.pending || 1 });
  else if (s.id === "develop") t = tr("fl.x.todev");
  else t = tr(c.pr && c.pr.state === "MERGED" ? "fl.x.release" : "fl.x.tomain");
  if (c.dirty) extra.push(tr("fl.dirty", { n: c.dirty }));
  return [[t, ...extra].join(" · "), s.state];
}
const flCur = st => { const i = st.findIndex(s => s.state !== "done"); return i < 0 ? st.length - 1 : i; };
const flDone = st => st.length > 0 && st.every(s => s.state === "done");
function flNode(x, y, icon, state, cur, chg, title, r = 9) {
  const ic = icon === "checks" ? (state === "done" ? "ok" : state === "fail" ? "bad" : state === "run" ? "spin" : "wait") : icon;
  return `<g class="fl-n ${state}${cur ? " cur" : ""}${chg ? " chg" : ""}" data-n="${icon}" transform="translate(${x} ${y})"><title>${esc(title)}</title>` +
    (cur && (state === "run" || state === "wait") ? `<circle class="fl-ring" r="${r}"/>` : "") +
    `<circle class="fl-c" r="${r}"/><g class="fl-ic" transform="translate(-6 -6) scale(.5)">${FL_I[ic]}</g></g>`;
}
// trazo entre dos nodos: hecho (sólido), activo (guiones que avanzan y un paquete), fallido o pendiente
function flSeg(d, state, cur) {
  const k = state === "done" ? "done" : cur && state !== "todo" ? "act " + state : "todo";
  const pk = cur && (state === "run" || state === "wait") ? `<circle class="fl-pk ${state}" r="2.6" style="offset-path:path('${d}')"/>` : "";
  return `<path class="fl-s ${k}" d="${d}"/>` + pk;
}
function flSvg(c, prev, seen) {
  const dev = c.trunk === "develop", lanes = c.lanes || [];
  const mainY = 14, T = dev ? 46 : 22, H = T + 18 + lanes.length * FL_STEP, svg = [];
  const chg = (k, st) => { seen.set(k, st); return prev.has(k) && prev.get(k) !== st; };
  const mainCls = !dev && lanes.length && lanes.every(l => flDone(l.stages)) ? " shipped" : "";
  svg.push(`<path class="fl-tr main${mainCls}" d="M4 ${mainY + (dev ? 0 : T - mainY)}H${FL_W - 8}"/><path class="fl-ar" d="M${FL_W - 12} ${(dev ? mainY : T) - 4}l6 4-6 4"/>`,
    `<text class="fl-tl" x="4" y="${(dev ? mainY : T) - 5}">main</text>`);
  if (dev) {
    const pend = c.pending || 0, rs = c.release ? "run" : pend ? "wait" : "done";
    svg.push(`<path class="fl-tr dev" d="M4 ${T}H${FL_W - 40}"/><text class="fl-tl" x="4" y="${T - 5}">develop</text>`,
      flSeg(`M${FL_W - 72} ${T}C${FL_W - 54} ${T} ${FL_W - 60} ${mainY} ${FL_W - 40} ${mainY}`, rs, rs !== "done"),
      flNode(FL_W - 40, mainY, "tag", rs, rs !== "done", chg("rel", rs),
        tr("fl.s.release") + ": " + (pend ? tr("fl.x.pending", { n: pend }) : tr("fl.x.uptodate")) + (c.release ? " · #" + c.release.number : ""), 8));
  }
  lanes.forEach((l, i) => {
    const Y = T + 34 + i * FL_STEP, fx = 12 + i * 5, st = l.stages, ci = flCur(st), all = flDone(st), id = l.branch;
    const node = j => st[j] || { id: "main", state: "todo" }, mergeJ = Math.min(3, st.length - 1);
    const live = j => !all && j === ci;
    const segs = [`M${fx} ${T}C${fx + 14} ${T} ${fx + 6} ${Y} ${fx + 24} ${Y}L${FL_X.branch - 9} ${Y}`,
      `M${FL_X.branch + 9} ${Y}H${FL_X.pr - 9}`, `M${FL_X.pr + 9} ${Y}H${FL_X.checks - 9}`, `M${FL_X.checks + 9} ${Y}H${FL_X.merge - 9}`];
    const g = [`<g class="fl-lane${l.mine ? " mine" : ""}${all ? " shipped" : ""}${l.release ? " rel" : ""}" data-lane="${esc(id)}">`];
    segs.forEach((d, j) => g.push(flSeg(d, node(j).state, live(j))));
    // a release lane (gitflow) rises into main at the release node; the others back into the trunk
    const mj = node(mergeJ), up = l.release && dev
      ? `M${FL_X.merge + 9} ${Y}C${FL_X.merge + 34} ${Y} ${FL_W - 64} ${mainY} ${FL_W - 49} ${mainY}`
      : `M${FL_X.merge + 9} ${Y}C${FL_X.merge + 26} ${Y} ${FL_X.merge + 20} ${T} ${FL_X.merge + 38 + i * 3} ${T}`;
    const ups = flSeg(up, mj.state === "done" ? "done" : "todo", false);
    g.push(l.release && dev ? ups.replace('class="fl-s ', 'class="fl-s rup ') : ups);
    const n = l.ahead || 0;
    for (let k = 0; k < Math.min(n, 4); k++) g.push(`<circle class="fl-cm" cx="${86 + k * 12}" cy="${Y}" r="3.2"/>`);
    if (n > 4) g.push(`<text class="fl-more" x="${136}" y="${Y + 3}">+${n - 4}</text>`);
    const lbl = (l.pr ? "#" + l.pr.number + " " : "") + l.branch;
    g.push(`<text class="fl-lb" x="${FL_X.branch + 12}" y="${Y - 13}">${esc(lbl.length > 38 ? lbl.slice(0, 37) + "…" : lbl)}</text>`);
    const ttl = j => tr("fl.s." + node(j).id) + ": " + tr("fl.v." + node(j).state);
    [["branch", 0], ["pr", 1], ["checks", 2], [l.release && dev ? "relmerge" : "merge", mergeJ]].forEach(([icon, j]) =>
      g.push(flNode(FL_X[icon], Y, icon, node(j).state, live(j), chg(id + "\u0000" + j, node(j).state), ttl(j))));
    g.push("</g>");
    svg.push(g.join(""));
  });
  return `<svg class="fl-svg" viewBox="0 0 ${FL_W} ${H}" width="100%" role="img" aria-hidden="true">${svg.join("")}</svg>`;
}
function flSection(c, key) {
  const prev = FL_PREV.get(key) || new Map(), seen = new Map();
  const box = el("div", { class: "fl-tree" });
  box.innerHTML = flSvg(c, prev, seen);
  FL_PREV.set(key, seen);
  const st = c.stages || [];
  const [sub, cls] = st.length ? flSub(c, st, flCur(st), flDone(st)) : [c.pending ? tr("fl.x.pending", { n: c.pending }) : tr("fl.x.uptodate"), c.pending ? "wait" : "done"];
  const others = (c.lanes || []).filter(l => !l.mine).map(l => {
    const [t, k] = flSub(l, l.stages, flCur(l.stages), flDone(l.stages));
    return el("li", { class: "fl-li " + k }, el("i", {}), el("code", { title: l.branch }, (l.pr ? "#" + l.pr.number + " " : "") + l.branch), el("span", {}, t));
  });
  if (c.more) others.push(el("li", { class: "fl-li todo" }, el("span", {}, tr("fl.x.more", { n: c.more }))));
  const label = [tr("fl.title"), ...(c.lanes || []).map(l => l.branch + ": " + l.stages.map(s => tr("fl.s." + s.id) + " " + tr("fl.v." + s.state)).join(", "))].join(". ");
  return el("section", { class: "wk-sec fl-box", role: "group", "aria-label": label },
    el("div", { class: "fl-hd" }, el("h3", { class: "wk-h" }, tr("fl.title")), el("code", { class: "fl-br", title: c.branch }, c.branch)),
    box, el("div", { class: "fl-sub " + cls }, sub),
    others.length ? el("ul", { class: "fl-ls", "aria-label": tr("fl.others") }, ...others) : null);
}

const WK_WORK_MS = 10000, WK_RUN_MS = 3000, WK_REL_MS = 30000, WK_QUICK_MS = 1500, WK_QUICK_MAX = 6;
function WorkView(env) {
  const WK_ICON = {
    pr: SVG('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V10a3 3 0 0 0-3-3h-3M14 4.8L11.8 7 14 9.2"/>', 1.9),
    issue: SVG('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.3"/>', 1.9),
    run: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M10 8.8l5 3.2-5 3.2z"/>', 1.9),
    refresh: SVG('<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>', 2),
    chev: SVG('<path d="M9 6l6 6-6 6"/>', 2),
    link: SVG('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', 1.9)
  };
  const sess = () => Object.fromEntries(new URLSearchParams(env.qs));
  const gw = env.gw;
  let wk = null, rel = null, wkSig = "", relSig = "", err = null, relErr = null, active = false, relFilter = store.get("wkFilter", "all");
  let lastOk = 0, quick = { work: 0, rel: 0 }, flight = {}, tm = {}, tick = 0, updEl = null, logs = {};
  const rd = {};              // ejecuciones: id -> {data, err}
  const open = new Set(store.get("wkOpen", []));   // <details> abiertos o cerrados por el usuario (id -> abierto)
  const closed = new Set(store.get("wkClosed", []));
  const isOpen = (id, dflt) => open.has(id) ? true : closed.has(id) ? false : dflt;
  const save = () => { store.set("wkOpen", [...open].slice(-80)); store.set("wkClosed", [...closed].slice(-80)); };
  const det = (id, dflt, cls, summary, ...body) => {
    const d = el("details", { class: cls, open: isOpen(id, dflt) ? "open" : null }, el("summary", {}, ...summary), ...body);
    d.addEventListener("toggle", () => { if (d.open) { open.add(id); closed.delete(id); } else { closed.add(id); open.delete(id); } save(); });
    return d;
  };
  const G = () => (wk && wk.github && wk.github.available ? wk.github : env.g()) || {};
  const sigOf = o => JSON.stringify(o, (k, v) => k === "fetched" || k === "refreshing" ? undefined : v);
  const repaint = () => env.paint(false);

  /* ---- sondeo ---- */
  const later = (name, ms, fn) => { clearTimeout(tm[name]); tm[name] = 0; if (active) tm[name] = setTimeout(fn, ms); };
  async function loadWork() {
    if (flight.work) return;
    flight.work = true;
    let again = false;
    try {
      const d = await ghFetch("/api/gh/work", sess());
      const sg = sigOf(d);
      const ch = sg !== wkSig;
      wk = d; wkSig = sg; err = null; lastOk = Date.now();
      const g = d.github || {};
      again = !!(g.refreshing || g.loading) && quick.work++ < WK_QUICK_MAX;   // el servidor está releyendo: pedir otra vez enseguida
      if (!again) quick.work = 0;
      syncRuns();
      if (ch) repaint(); else paintUpd();
    } catch (e) { err = e.message; repaint(); }
    flight.work = false;
    gw.tick();
    later("work", again ? WK_QUICK_MS : WK_WORK_MS, loadWork);
  }
  async function loadRel() {
    if (flight.rel) return;
    flight.rel = true;
    let again = false;
    try {
      const d = await ghFetch("/api/gh/related", sess());
      const sg = sigOf(d);
      const ch = sg !== relSig;
      rel = d; relSig = sg; relErr = null; lastOk = Date.now();
      const g = d.github || {};
      again = !!(g.refreshing || g.loading) && quick.rel++ < WK_QUICK_MAX;
      if (!again) quick.rel = 0;
      if (ch) repaint(); else paintUpd();
    } catch (e) { relErr = e.message; repaint(); }
    flight.rel = false;
    later("rel", again ? WK_QUICK_MS : WK_REL_MS, loadRel);
  }
  const runsOf = () => ((wk && wk.github && wk.github.runs) || []).slice(0, 5);
  const live = r => (rd[r.id] && rd[r.id].data ? rd[r.id].data.status : r.status) !== "completed";
  /* ejecuciones en curso: detalle (trabajos y pasos) cada 3 s; las fallidas: detalle una vez y el registro del paso que falló */
  async function loadRun(r) {
    try { const d = await ghFetch("/api/gh/run", { ...sess(), repo: G().repo, id: r.id }); rd[r.id] = { data: d }; }
    catch (e) { rd[r.id] = { ...(rd[r.id] || {}), err: e.message }; }
  }
  async function loadLog(id) {
    logs[id] = { loading: true }; repaint();
    try { logs[id] = { data: await ghFetch("/api/gh/runlog", { ...sess(), repo: G().repo, id }) }; } catch (e) { logs[id] = { err: e.message }; }
    repaint();
  }
  function syncRuns() {
    const rs = runsOf();
    let anyLive = false, firstBad = true;
    for (const r of rs) {
      const bad = r.status === "completed" && (r.conclusion === "failure" || r.conclusion === "timed_out");
      if (r.status !== "completed") { anyLive = true; if (!rd[r.id] && !flight["r" + r.id]) { flight["r" + r.id] = true; loadRun(r).then(() => { flight["r" + r.id] = false; repaint(); }); } }
      else if (bad && !rd[r.id] && !flight["r" + r.id]) { flight["r" + r.id] = true; loadRun(r).then(() => { flight["r" + r.id] = false; repaint(); }); }
      if (bad && firstBad) { firstBad = false; if (!logs[r.id]) loadLog(r.id); }
    }
    if (anyLive) later("runs", WK_RUN_MS, runTick); else { clearTimeout(tm.runs); tm.runs = 0; }
  }
  async function runTick() {
    if (flight.runs) return;
    flight.runs = true;
    const was = runsOf().filter(r => r.status !== "completed").map(r => r.id);
    await Promise.all(runsOf().filter(r => r.status !== "completed" || (rd[r.id] && rd[r.id].data && rd[r.id].data.status !== "completed")).slice(0, 3).map(loadRun));
    flight.runs = false;
    const done = was.filter(id => rd[id] && rd[id].data && rd[id].data.status === "completed");
    if (done.length) { quick.work = 0; loadWork(); loadRel(); }   // una ejecución acaba de terminar: el PR y las listas han cambiado
    repaint();
    if (!done.length || runsOf().some(r => r.status !== "completed")) later("runs", WK_RUN_MS, runTick);
  }
  function refreshNow() {
    quick.work = quick.rel = 0;
    gw.tick();
    loadWork(); loadRel();
    for (const r of runsOf()) if (live(r)) loadRun(r).then(repaint);
  }
  function start() {
    const age = Date.now() - lastOk;
    if (!wk || age > WK_WORK_MS) loadWork(); else later("work", WK_WORK_MS - age, loadWork);
    if (!rel || age > WK_REL_MS) loadRel(); else later("rel", WK_REL_MS - age, loadRel);
    syncRuns();
    clearInterval(tick); tick = setInterval(paintUpd, 1000);
  }
  function halt() { for (const k in tm) { clearTimeout(tm[k]); tm[k] = 0; } clearInterval(tick); tick = 0; }
  /* el panel enseña la vista (y la página está visible): sondear; si no, parar */
  function sync(on) {
    on = !!on && !document.hidden;
    if (on && !active) { active = true; if (!rl) loadRules(); start(); } else if (!on && active) { active = false; halt(); }
  }
  const updText = () => {
    const t = (G().fetched ? G().fetched * 1000 : 0) || lastOk;
    if (!t) return tr("wk.upd.none");
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    return s < 5 ? tr("wk.upd.now") : tr("wk.upd", { t: s < 60 ? s + "s" : Math.round(s / 60) + " min" });
  };
  function paintUpd() { if (updEl && updEl.isConnected) updEl.textContent = err ? tr("wk.refresherr", { e: err }) : updText(); }

  /* ---- piezas ---- */
  const pill = st => el("span", { class: "wk-pill " + st }, tr("gh.s." + st));
  const kindIcon = (k, cls) => el("span", { class: "wk-ic " + (cls || ""), "aria-hidden": "true", html: WK_ICON[k] });
  const runKind = r => r.status !== "completed" ? "run" : r.conclusion === "success" ? "ok" : r.conclusion === "failure" || r.conclusion === "timed_out" ? "bad" : "na";
  const runWord = r => r.status !== "completed" ? tr("wb.inprog") : r.conclusion ? (tr("wk.r." + r.conclusion) === "wk.r." + r.conclusion ? r.conclusion : tr("wk.r." + r.conclusion)) : "";
  const who = (login, t, verb) => el("div", { class: "wk-by" }, login ? wbAv(login) : null, login ? el("b", {}, login) : null, el("span", { class: "wk-mut" }, verb ? verb(tsAgo(t)) : tsAgo(t)));

  function bar() {
    updEl = el("span", { class: "wk-upd", role: "status" }, err ? tr("wk.refresherr", { e: err }) : updText());
    return el("div", { class: "wk-bar" }, updEl,
      el("button", { type: "button", class: "wk-refresh", title: tr("wk.refresh"), "aria-label": tr("wk.refresh"), html: WK_ICON.refresh, onclick: refreshNow }));
  }


  /* ---- reglas para los agentes (GET/POST /api/rules): la entrega efectiva y su editor ---- */
  let rl = null;
  const rlQs = () => new URLSearchParams(sess()).toString();
  async function loadRules() { try { rl = await api("/api/rules?" + rlQs()); repaint(); } catch (e) { /* the rest of the panel does not depend on it */ } }
  const rlStops = p => p.stop_at ? tr("rl.stops." + p.stop_at) : tr("rl.none");
  function rlTri(label, value, inh, scope) {   // unset (inherit) | none ('') | custom text
    const mode = el("select", { class: "au-in rl-mode", "aria-label": label },
      el("option", { value: "unset" }, tr(scope === "project" ? "rl.inherit" : "rl.unset")), el("option", { value: "none" }, tr("rl.nodep")), el("option", { value: "custom" }, tr("rl.custom")));
    const txt = el("input", { class: "au-in rl-txt", type: "text", maxlength: String((rl.limits || {}).field || 500), "aria-label": label, value: value || "" });
    mode.value = value == null ? "unset" : value === "" ? "none" : "custom";
    const sync = () => { txt.hidden = mode.value !== "custom"; }; mode.addEventListener("change", sync); sync();
    const hint = scope === "project" && inh != null ? el("span", { class: "wk-mut rl-inh" }, tr("rl.inh", { v: inh || tr("rl.nodep") })) : null;
    return { node: el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, label), el("div", { class: "rl-c" }, mode, txt, hint)),
      get: () => mode.value === "unset" ? null : mode.value === "none" ? "" : txt.value };
  }
  function rlLayer(scope, layer, inherited) {
    const p = layer.policy, st = el("select", { class: "au-in rl-stop", "aria-label": tr("rl.stop") }, el("option", { value: "" }, tr(scope === "project" ? "rl.inherit" : "rl.unset")),
      ...["pr", "develop", "release", "deploy"].map(v => el("option", { value: v }, tr("rl.s." + v))));
    st.value = p.stop_at || "";
    const dep = rlTri(tr("rl.deploy"), p.deploy, inherited && inherited.deploy, scope), nt = rlTri(tr("rl.notify"), p.notify, inherited && inherited.notify, scope);
    const ta = el("textarea", { class: "au-ta rl-ta", rows: "6", maxlength: String((rl.limits || {}).rules || 20000), "aria-label": tr("rl.free") }, layer.rules || "");
    const sh = scope === "project" && inherited && inherited.stop_at ? el("span", { class: "wk-mut rl-inh" }, tr("rl.inh", { v: tr("rl.s." + inherited.stop_at) })) : null;
    return { node: el("div", { class: "rl-layer", "data-scope": scope },
      el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.stop")), el("div", { class: "rl-c" }, st, sh)), dep.node, nt.node,
      el("div", { class: "rl-f" }, el("label", { class: "rl-l" }, tr("rl.free")), el("div", { class: "rl-c" }, ta))),
      get: () => ({ policy: { stop_at: st.value || null, deploy: dep.get(), notify: nt.get() }, rules: ta.value }) };
  }
  function rlEdit() {
    if (!rl) return;
    const g = rlLayer("global", rl.global, null), pr = rl.project ? rlLayer("project", rl.project, rl.global.policy) : null;
    const by = Object.entries(rl.delivery || {}), names = k => by.filter(([, v]) => v === k).map(([a]) => agentLabel(a));
    const notes = ["system", "message"].filter(k => names(k).length).map(k => tr(k === "system" ? "rl.sys" : "rl.msg", { a: names(k).join(", ") }));
    const save = el("button", { class: "k-btn k-lg k-press rl-save", type: "button", onclick: async () => {
      try {
        await api("/api/rules", Object.assign({ scope: "global" }, g.get()));
        if (pr) await api("/api/rules", Object.assign({ scope: "project" }, sess(), pr.get()));
        toast(tr("rl.saved")); s.close(); loadRules();
      } catch (e) { toast(e.message, true); } } }, tr("rl.save"));
    const s = K.sheet({ title: tr("rl.sheet"), detents: ["large"], content: el("div", { class: "rl-form" },
      el("p", { class: "wk-mut" }, tr("rl.hint") + " " + notes.join(" ")),
      el("h3", { class: "wk-h2" }, tr("rl.global")), g.node,
      el("h3", { class: "wk-h2" }, tr("rl.project")), pr ? pr.node : el("p", { class: "wk-mut rl-noproj" }, tr("rl.noproject")), save) });
  }
  function rulesSection() {
    if (!rl) return null;
    const p = rl.effective.policy;
    return el("section", { class: "wk-sec wk-slim wk-rules" }, el("b", {}, tr("rl.title")), el("span", { class: "wk-mut wk-rl-t" }, rlStops(p) + (p.deploy === "" && p.stop_at !== "deploy" ? " · " + tr("rl.nodeploy") : "")),
      el("button", { type: "button", class: "k-btn k-gray k-sm wk-rl-edit", onclick: rlEdit }, tr("rl.edit")));
  }

  /* a. incidencia */
  function linkMenu(btn) {
    const go = async () => {
      const L = wk && wk.link;
      const items = [...(L && L.source === "manual" ? [{ id: "none", label: tr("wk.unlink") }] : []),
        ...((rel && rel.issues) || []).map(i => ({ id: i.number, label: "#" + i.number + " " + (i.title || ""), desc: (i.labels || []).join(", ") }))];
      if (!items.length) { toast(tr("wk.noissues")); return; }
      K.popover(btn, { items, search: true, label: tr("wk.pick"), minWidth: 280, value: L ? L.number : null, onPick: it => setLink(it.id === "none" ? null : it.id) });
    };
    if (!rel) loadRel().then(go); else go();
  }
  async function setLink(n) {
    try { await ghFetch("/api/gh/link", null, { ...sess(), repo: G().repo, number: n }); toast(tr(n == null ? "wk.unlinked" : "wk.linked")); quick.work = 0; await loadWork(); }
    catch (e) { toast(e.message, true); }
  }
  const linkBtn = (label, cls) => el("button", { type: "button", class: "wk-btn " + (cls || ""), onclick: e => linkMenu(e.currentTarget) }, el("span", { class: "wk-bi", html: WK_ICON.link }), label);
  function issueSection() {
    const L = wk && wk.link, d = wk && wk.issue;
    if (!L) return el("section", { class: "wk-sec wk-slim" }, el("span", { class: "wk-mut" }, tr("wk.nolink")), linkBtn(tr("wk.link")));
    const head = el("div", { class: "wk-sh" }, kindIcon("issue", "wk-ok"), el("b", {}, tr("wk.issue")), el("span", { class: "wk-src" }, tr("wk.src." + L.source)), el("span", { class: "wk-sp" }), linkBtn(tr("wk.change"), "wk-sm"));
    if (!d) return el("section", { class: "wk-sec wk-issue" }, head, el("div", { class: "wk-t3" }, el("span", { class: "wk-num" }, "#" + L.number)),
      wk.issue_error ? el("p", { class: "wk-mut" }, tr("wk.issueerr", { e: wk.issue_error })) : el("div", { class: "k-skel", style: "height:40px;border-radius:10px" }));
    const st = d.state === "CLOSED" ? "closed" : "open";
    return el("section", { class: "wk-sec wk-issue" }, head,
      el("div", { class: "wk-t3" }, ghLink(d.url, [d.title || ""], "wk-tl"), el("span", { class: "wk-num" }, " #" + d.number)),
      el("div", { class: "wk-meta" }, pill(st), ...(d.labels || []).map(ghLabel),
        (d.assignees || []).length ? el("span", { class: "wb-avs" }, ...d.assignees.map(a => el("span", { class: "wb-avn" }, wbAv(a), a))) : null),
      det("wk-idesc", false, "wk-desc", [el("span", {}, tr("wk.desc"))],
        el("div", { class: "wk-card" }, d.body && d.body.trim() ? el("div", { class: "md k-select", html: md(d.body) }) : el("span", { class: "wk-mut" }, tr("wb.nodesc")))));
  }

  /* b. PR */
  function prSection(p) {
    const st = p.state === "MERGED" ? "merged" : p.state === "CLOSED" ? "closed" : p.draft ? "draft" : "open";
    const rvk = p.review === "APPROVED" ? "approved" : p.review === "CHANGES_REQUESTED" ? "changes" : p.review === "REVIEW_REQUIRED" ? "required" : null;
    const items = p.check_items || [], bad = items.filter(c => c.group === "failed");
    const out = [el("section", { class: "wk-sec wk-pr" },
      el("h1", { class: "wk-title" }, ghLink(p.url, [p.title || ""], "wk-tl"), el("span", { class: "wk-num" }, " #" + p.number)),
      el("div", { class: "wk-byl" }, pill(st), who(p.author, p.created, t => tr("wb.opened", { t }))),
      el("div", { class: "wk-facts" },
        rvk ? el("span", { class: "wk-fact" }, tr("wb.review") + ": ", el("b", {}, tr("gh.r." + rvk))) : null,
        p.mergeable ? el("span", { class: "wk-fact" }, tr("wb.mergeable") + ": ", el("b", {}, tr("wb.m." + String(p.mergeable).toLowerCase()))) : null,
        p.base ? el("span", { class: "wk-fact" }, tr("wk.base", { b: p.base })) : null,
        p.additions != null ? el("span", { class: "wb-nums" }, ...sgn(p.additions || 0, p.deletions || 0)) : null,
        p.comments ? el("span", { class: "wk-fact" }, tr("wk.commentsn", { n: p.comments })) : null,
        p.reviewers && p.reviewers.length ? el("span", { class: "wb-avs" }, ...p.reviewers.map(r => el("span", { class: "wb-avn" }, wbAv(r), r))) : null),
      p.body && p.body.trim() ? el("div", { class: "wk-card wk-body" }, el("div", { class: "md k-select", html: md(p.body) })) : el("div", { class: "wk-card" }, el("span", { class: "wk-mut" }, tr("wb.nodesc"))))];
    const acts = [];
    if (bad.length) acts.push(wbAct(tr("wb.a.fix"), tr("wb.p.fix", { n: p.number, c: bad.map(c => c.name).slice(0, 10).join(", ") }), env.lk()));
    acts.push(wbAct(tr("wb.a.review"), tr("wb.p.review", { n: p.number, r: rvk ? tr("gh.r." + rvk) : "–" }), env.lk()));
    acts.push(wbAct(tr("wb.a.merge"), tr("wb.p.merge", { n: p.number, b: p.base || "main" }), env.lk()));
    const w = G().write ? gw.writeActions({ kind: "pr", number: p.number, title: p.title, mergeable: p.mergeable, checks: p.checks, head: G().branch, base: p.base || "main", labels: [] }, st, false) : [];
    out[0].append(el("div", { class: "wk-acts" }, ghLink(p.url, [tr("wb.opengh")], "k-btn k-gray k-sm wb-open"),
      el("button", { type: "button", class: "wk-btn", onclick: () => gw.openItem("pr", p.number) }, tr("wk.rundetail")), ...acts.filter(Boolean), ...w));
    return out;
  }

  /* c. comprobaciones y ejecuciones */
  function checksCard(p) {
    const items = p.check_items || [], by = k => items.filter(c => c.group === k), bad = by("failed"), pend = by("pending"), ok = by("passed");
    const k = bad.length ? "bad" : pend.length ? "pe" : items.length ? "ok" : "";
    const sum = !items.length ? tr("wb.nochecks") : bad.length ? tr("wb.failedn", { n: bad.length }) : pend.length ? tr("wb.pendn", { n: pend.length }) : tr("wb.allok");
    return el("div", { class: "wk-card wk-checks" },
      el("div", { class: "wk-chk " + k }, el("span", { class: "wk-ci " + k, "aria-hidden": "true" }, k === "ok" ? "✓" : k === "bad" ? "✕" : k === "pe" ? "…" : "–"),
        el("div", {}, el("b", {}, sum), items.length ? el("span", { class: "wk-mut" }, " · " + tr("wb.completed", { n: ok.length + bad.length })) : null)),
      env.checkGroup(bad, "failed", true), env.checkGroup(pend, "pending", false), env.checkGroup(ok, "passed", false));
  }
  function logNode(id) {
    const L = logs[id];
    if (!L) return el("button", { type: "button", class: "wb-act", onclick: () => loadLog(id) }, tr("wk.viewlog"));
    if (L.loading) return el("div", { class: "k-skel", style: "height:70px;border-radius:10px" });
    if (L.err) return el("p", { class: "wk-mut" }, L.err);
    const lines = L.data.lines.slice(-40);
    return el("div", { class: "wk-log k-select", tabindex: "0", "aria-label": tr("wk.log") },
      ...lines.map(l => el("div", { class: "gh-ll" }, el("span", { class: "tx" }, (l.step ? l.step + " › " : "") + l.text))));
  }
  function runRow(r, newestBad) {
    const k = runKind(r), d = rd[r.id] && rd[r.id].data, lv = live(r);
    const bad = k === "bad", g = d || {};
    const prog = lv && g.steps_total ? tr("wk.steps", { a: g.steps_done, b: g.steps_total }) : g.jobs && !lv ? "" : "";
    const body = [];
    if (lv && g.steps_total) body.push(el("div", { class: "cx-bar", role: "progressbar", "aria-valuenow": String(g.steps_done), "aria-valuemax": String(g.steps_total) },
      el("i", { style: "width:" + Math.round(g.steps_done * 100 / g.steps_total) + "%" })));
    for (const j of g.jobs || []) {
      const [jk, ji] = ghIcon(j.status, j.conclusion);
      body.push(el("div", { class: "wk-job" }, el("div", { class: "wk-jh" }, el("span", { class: "cx-gi gi-" + jk }, ji), el("b", {}, j.name), el("span", { class: "cx-tt" }, ghDur(j.secs))),
        ...(jk === "ok" && !lv ? [] : j.steps.filter(s => s.status !== "completed" || s.conclusion !== "success").map(s => {
          const [sk, si] = ghIcon(s.status, s.conclusion);
          return el("div", { class: "wk-step" }, el("span", { class: "cx-gi gi-" + sk }, si), el("span", {}, s.name), el("span", { class: "cx-tt" }, ghDur(s.secs)));
        }))));
    }
    if (bad) body.push(newestBad || logs[r.id] ? logNode(r.id) : el("button", { type: "button", class: "wb-act", onclick: () => loadLog(r.id) }, tr("wk.viewlog")));
    body.push(el("div", { class: "wk-acts" }, el("button", { type: "button", class: "wk-btn", onclick: () => gw.openRun(r.id) }, tr("wk.rundetail")), ghLink(r.url, [tr("wb.opengh")], "k-btn k-gray k-sm wb-open")));
    return det("wk-run" + r.id, lv || newestBad, "wk-run", [
      el("span", { class: "cx-gi gi-" + k }, k === "ok" ? "✓" : k === "bad" ? "✕" : k === "na" ? "–" : "●"),
      el("span", { class: "wk-rt" }, el("b", {}, r.name || "#" + r.id), el("span", { class: "wk-mut" }, (r.branch || "") + " · " + runWord(r) + " · " + tsAgo(r.updated || r.created))),
      prog ? el("span", { class: "wk-prog" }, prog) : null], ...body);
  }
  function runsBlock() {
    const rs = runsOf();
    if (!rs.length) return el("p", { class: "wk-mut" }, tr("wk.noruns"));
    const nb = rs.find(r => runKind(r) === "bad");
    return el("div", { class: "wk-runs" }, ...rs.map(r => runRow(r, r === nb)));
  }
  function checksSection(p) {
    return el("section", { class: "wk-sec" }, el("h3", { class: "wk-h" }, tr("wk.checks")), p ? checksCard(p) : null,
      el("h4", { class: "wk-h2" }, tr("wk.runs")), runsBlock());
  }

  /* d. cambios */
  function changesSection() {
    return el("section", { class: "wk-sec wk-chg" }, el("h3", { class: "wk-h" }, tr("wk.changes")),
      ...env.changes());
  }

  /* e. relacionado: PR, incidencias y ejecuciones del repositorio en una sola lista por fecha */
  function relatedSection() {
    const kids = [el("h3", { class: "wk-h" }, tr("wk.related"))];
    if (!rel) { kids.push(relErr ? el("p", { class: "wk-mut" }, relErr) : el("div", { class: "k-skel", style: "height:70px;border-radius:10px" })); return el("section", { class: "wk-sec wk-rel" }, ...kids); }
    if (!rel.github || !rel.github.available) { kids.push(el("p", { class: "wk-mut" }, wbGate(rel.github) || "")); return el("section", { class: "wk-sec wk-rel" }, ...kids); }
    const all = [
      ...(rel.prs || []).map(x => ({ t: "pr", n: x.number, title: x.title, sub: "#" + x.number + (x.author ? " · " + x.author : ""), who: x.author, at: x.updated, url: x.url, st: x.draft ? "draft" : "open",
        extra: x.review === "APPROVED" ? tr("gh.r.approved") : x.review === "CHANGES_REQUESTED" ? tr("gh.r.changes") : "" })),
      ...(rel.issues || []).map(x => ({ t: "issue", n: x.number, title: x.title, sub: "#" + x.number + ((x.labels || []).length ? " · " + x.labels.join(", ") : ""), at: x.updated, url: x.url, st: "open", extra: "" })),
      ...(rel.runs || []).map(x => ({ t: "run", n: x.id, title: x.name, sub: (x.branch || "") + " · " + x.event, at: x.updated || x.created, url: x.url, st: runKind(x), extra: runWord(x) }))]
      .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
    const cnt = { all: all.length, pr: all.filter(x => x.t === "pr").length, issue: all.filter(x => x.t === "issue").length, run: all.filter(x => x.t === "run").length };
    kids.push(el("div", { class: "wk-chips", role: "tablist" }, ...["all", "pr", "issue", "run"].map(f => el("button", {
      type: "button", role: "tab", class: "wk-chipf" + (f === relFilter ? " on" : ""), "aria-selected": String(f === relFilter), "data-f": f,
      onclick: () => { relFilter = f; store.set("wkFilter", f); repaint(); } }, tr("wk.f." + f) + " " + cnt[f]))));
    const rows = all.filter(x => relFilter === "all" || x.t === relFilter).slice(0, 20);
    const act = x => x.t === "issue" ? wbAct(tr("wb.a.work", { n: x.n }), tr("wb.p.work", { n: x.n, t: x.title || "" }), env.lk())
      : x.t === "run" && x.st === "bad" ? wbAct(tr("wb.a.inv"), tr("wb.p.inv", { n: x.title || "", u: x.url || "" }), env.lk()) : null;
    kids.push(rows.length ? el("ul", { class: "wk-list" }, ...rows.map(x => el("li", { "data-t": x.t }, el("button", { type: "button", class: "wk-row", onclick: () => x.t === "run" ? gw.openRun(x.n) : gw.openItem(x.t, x.n) },
      kindIcon(x.t, "wk-k-" + x.st), el("span", { class: "wk-rt" }, el("b", {}, x.title || ""), el("span", { class: "wk-mut" }, x.who ? [wbAv(x.who), " "] : null, tr("wk.kind." + x.t) + " · " + x.sub + " · " + tsAgo(x.at))),
      el("span", { class: "wk-st wk-s-" + x.st }, x.t === "run" ? x.extra : x.extra || (x.st === "draft" ? tr("gh.s.draft") : tr("gh.s.open")))), act(x)))) : el("p", { class: "wk-mut" }, tr("wk.norelated")));
    const g = rel.github, openRepo = () => {
      if (window.Atlas && typeof window.Atlas.openRepository === "function") window.Atlas.openRepository(g.repo);
      else if (ghUrl("https://github.com/" + g.repo)) window.open("https://github.com/" + g.repo, "_blank", "noopener,noreferrer");
    };
    kids.push(el("div", { class: "wk-acts" }, el("button", { type: "button", class: "k-btn k-gray k-sm wk-openrepo", onclick: openRepo }, tr("wk.openrepo") + " ", el("span", { class: "wk-mut" }, g.repo))));
    return el("section", { class: "wk-sec wk-rel" }, ...kids);
  }

  /* estado del repositorio (rama sin incidencia ni PR): unos pocos PR e incidencias abiertos, lo más nuevo primero, y las últimas ejecuciones de la rama */
  function repoSection() {
    const g = rel && rel.github;
    if (!rel || !g || !g.available) return relatedSection();
    const newest = (a, k) => [...(a || [])].sort((x, y) => (Date.parse(y[k]) || 0) - (Date.parse(x[k]) || 0)).slice(0, 5);
    const row = (t, x) => el("li", { "data-t": t }, el("button", { type: "button", class: "wk-row", onclick: () => t === "run" ? gw.openRun(x.id) : gw.openItem(t, x.number) },
      kindIcon(t, "wk-k-" + (t === "run" ? runKind(x) : t === "pr" && x.draft ? "draft" : "open")),
      el("span", { class: "wk-rt" }, el("b", {}, (t === "run" ? x.name : x.title) || ""), el("span", { class: "wk-mut" }, t === "run" ? runWord(x) + " · " + tsAgo(x.updated || x.created) : "#" + x.number + (x.author ? " · " + x.author : "") + " · " + tsAgo(x.updated)))));
    const blk = (cls, title, t, rows) => [el("h4", { class: "wk-h2" }, title),
      rows.length ? el("ul", { class: "wk-list " + cls }, ...rows.map(x => row(t, x))) : el("p", { class: "wk-mut" }, tr("wk.none"))];
    const branch = G().branch || g.branch || "";
    const kids = [el("h3", { class: "wk-h" }, tr("wk.repo")), ...blk("wk-l-pr", tr("wk.openprs"), "pr", newest(rel.prs, "updated")),
      ...blk("wk-l-issue", tr("wk.openissues"), "issue", newest(rel.issues, "updated")),
      ...blk("wk-l-run", tr("wk.branchruns", { b: branch }), "run", runsOf())];
    const openRepo = () => { if (window.Atlas && typeof window.Atlas.openRepository === "function") window.Atlas.openRepository(g.repo); else if (ghUrl("https://github.com/" + g.repo)) window.open("https://github.com/" + g.repo, "_blank", "noopener,noreferrer"); };
    kids.push(el("div", { class: "wk-acts" }, el("button", { type: "button", class: "k-btn k-gray k-sm wk-openrepo", onclick: openRepo }, tr("wk.openrepo") + " ", el("span", { class: "wk-mut" }, g.repo))));
    return el("section", { class: "wk-sec wk-repo" }, ...kids);
  }

  /* crear (sin incidencia ni PR) */
  function createSection(g, hasIssue, hasPr) {
    const a = [];
    if (g.write) {
      if (!hasIssue) a.push(el("button", { type: "button", class: "wb-act gh-w gh-newissue", onclick: () => gw.newIssue() }, tr("gh2.newissue")));
      if (!hasPr && g.branch) a.push(el("button", { type: "button", class: "wb-act gh-w gh-newpr", onclick: () => gw.newPr() }, tr("gh2.newpr")));
    }
    return el("section", { class: "wk-sec wk-slim wk-create" }, el("span", { class: "wk-mut" }, g.write ? tr("wk.create") : tr("wk.readonly")), ...a);
  }

  function render() {
    const g = G(), gate = wbGate(env.g());
    if (gate && !(wk && wk.github && wk.github.available)) return [rulesSection(), el("section", { class: "wk-sec wk-slim" }, el("span", { class: "wk-mut" }, gate)), changesSection()].filter(Boolean);
    if (gw.has()) return [bar(), ...gw.detail()];
    const out = [bar()];
    if (wk && wk.flow && ((wk.flow.stages || []).length || (wk.flow.lanes || []).length)) out.push(flSection(wk.flow, (wk.github && wk.github.repo || "") + "\u0000" + wk.flow.branch));
    const rs = rulesSection(); if (rs) out.push(rs);
    if (!wk) { out.push(el("div", { class: "wk-sec" }, err ? el("p", { class: "wk-mut" }, err) : el("div", { class: "k-skel", style: "height:90px;border-radius:12px" })), changesSection(), relatedSection()); return out; }
    const p = g.pr || null, hasIssue = !!wk.link;
    if (!p && !hasIssue) { out.push(changesSection(), createSection(g, false, false)); if (g.available) out.push(issueSection()); }
    else {
      out.push(issueSection());
      if (p) out.push(...prSection(p));
      out.push(...(p || runsOf().length ? [checksSection(p)] : []), changesSection());
      if (!p) out.push(createSection(g, true, false));
    }
    out.push(!p && !hasIssue && g.available ? repoSection() : relatedSection());
    return out;
  }
  return {
    render, sync, stop() { active = false; halt(); },
    issueNumber: () => (wk && wk.link ? wk.link.number : null),
    refreshNow
  };
}
