"use strict";
/* Página «Automatizaciones» del PC: lista (activas / inactivas), plantillas, editor y historial de ejecuciones.
   Se carga antes que app.js y usa sus globales al pintar (el, tr, api, K, pgHead, pgSkel, SB, HM, cache, openTerm…).
   Datos: /api/automations (lista con próxima y última ejecución, cada 4 s con la página a la vista), /api/automations/templates,
   /api/automations/runs?id= (historial) y /api/automations/preview?cron= (las próximas ejecuciones del editor). */
(function () {
  const A = window.AdrarI18n;
  Object.assign(A.dict.en, {
    "nav.auto": "Automations", "au.title": "Automations", "au.sub": "Agents that start by themselves, on a schedule or when something happens on GitHub.",
    "au.new": "New automation", "au.lead": "Tasks that start by themselves: with an agent, a command or a tool.", "au.f.all": "All", "au.f.on": "Active", "au.f.bad": "With failures", "au.hint": "Tap an automation to see its runs or run it now.", "au.runs.h": "Last runs", "au.run.inv": "Investigate", "au.lastat": "Last: {t}", "au.lastruns": "Last runs", "au.templates": "Templates", "au.fromtpl": "Start from a template", "au.use": "Use template",
    "au.empty": "No automations yet", "au.empty.t": "Pick a template to start, or create one from scratch. Nothing runs until you turn it on.",
    "au.active": "Active", "au.inactive": "Inactive", "au.runnow": "Run now", "au.toggle": "Enabled", "au.edit": "Edit", "au.history": "History", "au.delete": "Delete",
    "au.del.q": "Delete this automation?", "au.del.t": "\"{n}\" and its schedule are removed. Its run history stays in the state directory until it rotates.", "au.deleted": "Automation deleted",
    "au.started": "Run started", "au.on": "Automation on", "au.off": "Automation off", "au.saved": "Automation saved",
    "au.mode.propose": "Propose", "au.mode.act": "Act", "au.next": "Next {t}", "au.last": "Last: {s} {t}", "au.never": "Never run",
    "au.disabled": "The scheduler is off on this server (ADRAR_AUTOMATIONS=0). Automations are stored but nothing runs.",
    "au.gh.off": "GitHub triggers poll through your own gh login and need ADRAR_GITHUB=1 on this server; until then they do not fire.",
    "au.prompt": "Prompt", "au.prompt.ph": "What should the agent do each time? For GitHub triggers the event (number, title, link) is appended to this prompt.",
    "au.name": "Name", "au.name.ph": "Nightly security review", "au.agent": "Agent", "au.mode": "Mode", "au.trigger": "Trigger", "au.limits": "Limits", "au.back": "Automations",
    "au.mode.propose.t": "Read-only. The agent starts in plan mode (or a read-only sandbox) and writes a report. It cannot change your files.",
    "au.mode.act.t": "A normal session with approvals on. Edits and commands still ask you; waiting approvals appear in Needs your attention.",
    "au.act.q": "Run with full permissions?", "au.act.t": "In Act mode with a GitHub trigger the agent starts unattended, with its default permissions, on events from GitHub. Only authors with write access to the repository start a run; events from anyone else are skipped.", "au.act.ok": "Save and allow", "au.run.mode.act": "Act", "au.run.mode.propose": "Propose",
    "au.mode.noro": "{a} has no read-only mode, so it can only run in Act mode.",
    "au.ofact.t": "In Act mode the follow-up agent starts unattended, with its default permissions, and reads the output of the failed run.",
    "au.of.untrusted": "This tool's output holds text written by other people, so the follow-up can only propose.",
    "au.of.untrusted.noro": "This tool's output holds text written by other people, so the follow-up can only propose, and {a} has no read-only mode. Choose another agent.",
    "au.t.schedule": "Schedule", "au.t.github": "GitHub", "au.every": "Repeat", "au.p.hourly": "Hourly", "au.p.daily": "Daily at", "au.p.weekdays": "Weekdays at",
    "au.p.weekly": "Weekly on", "au.p.custom": "Custom cron", "au.time": "Time", "au.minute": "Minute", "au.cron": "Cron expression", "au.cron.h": "minute hour day-of-month month day-of-week, local time zone",
    "au.preview": "Next runs", "au.preview.none": "This schedule never runs.", "au.preview.bad": "Not a valid cron expression.",
    "au.repo": "Repository", "au.repo.none": "No GitHub repository known for this folder. Pick a folder inside a repository with a GitHub remote.", "au.event": "Event", "au.label": "Label", "au.label.ph": "bug",
    "au.branch": "Branch filter", "au.branch.ph": "any branch", "au.perday": "Max runs per day", "au.missed": "If the server was off",
    "au.missed.skip": "Skip what was missed", "au.missed.once": "Run once at start-up", "au.save": "Save", "au.saving": "Saving…",
    "au.ev.pr_opened": "A pull request is opened", "au.ev.run_failed": "A workflow run fails", "au.ev.issue_opened": "An issue is opened",
    "au.ev.issue_labeled": "An issue gets a label", "au.ev.review_requested": "A review is requested from you",
    "au.tx.hourly": "Hourly", "au.tx.hourlyat": "Hourly at :{m}", "au.tx.daily": "Daily at {t}", "au.tx.weekdays": "Weekdays at {t}", "au.tx.weekly": "{d} at {t}", "au.tx.cron": "Cron {c}",
    "au.tx.pr_opened": "On new PR in {r}", "au.tx.run_failed": "On failed CI in {r}", "au.tx.issue_opened": "On new issue in {r}",
    "au.tx.issue_labeled": "On issue labelled {l} in {r}", "au.tx.review_requested": "On review requested in {r}", "au.tx.branch": " ({b})",
    "au.s.running": "Running", "au.s.waiting": "Waiting for you", "au.s.done": "Done", "au.s.failed": "Failed", "au.s.skipped": "Skipped", "au.s.timeout": "Timed out",
    "au.run.manual": "Run now", "au.run.missed": "Missed run", "au.run.schedule": "Schedule", "au.run.none": "No runs yet. Use Run now to try it.",
    "au.run.open": "Open session", "au.runs.show": "Show recent runs", "au.runs.recent": "Recent runs of {n}", "au.runs.all": "See full history", "au.runs.more": "See all {n} runs in the history", "au.run.report": "Report", "au.run.noreport": "No report was captured.", "au.run.dur": "{d}",
    "au.chip": "Automation", "au.tomorrow": "Tomorrow", "hm.autorun": ["{n} automation running", "{n} automations running"], "au.tpl.pr-digest": "PR triage digest",
    "au.tpl.nightly-security": "Nightly security review", "au.tpl.fix-ci": "Fix failing CI", "au.tpl.issue-triage": "Issue triage", "au.tpl.weekly-deps": "Weekly dependency check",
    "au.kind": "Type", "au.k.agent": "AI agent", "au.k.command": "Command", "au.k.tool": "Built-in tool", "au.k.badge.tool": "Tool: {n}",
    "au.cmd": "Script", "au.cmd.ph": "make test && ./deploy-check.sh", "au.cmd.h": "Runs in the folder with your login shell (several lines are fine). Available variables: ADRAR_AUTOMATION_ID, ADRAR_RUN_ID, ADRAR_TRIGGER (manual, schedule or github), ADRAR_GITHUB_ENABLED and, for GitHub events, ADRAR_REPO, ADRAR_EVENT, ADRAR_EVENT_NUMBER, ADRAR_EVENT_TITLE, ADRAR_EVENT_URL, ADRAR_EVENT_BRANCH. Event data is written by other people: never run it as code.",
    "au.tool": "Tool", "au.tool.ro": "Read-only", "au.tool.code": "Runs project code", "au.cmd.need": "Write a command to run.",
    "au.mode.fixed.propose": "Read-only tools run in Propose mode: they only read your project and print a report.",
    "au.mode.fixed.act": "This runs in Act mode, with your permissions, without asking.", "au.run.exit": "Exit code {c}", "au.run.output": "Output",
    "au.tool.git-hygiene": "Git hygiene", "au.tool.git-hygiene.d": "Uncommitted changes, unpushed and already merged branches, missing worktrees.",
    "au.tool.gh-review": "GitHub review digest", "au.tool.gh-review.d": "Open pull requests without a review or with failing checks, issues without labels. Needs ADRAR_GITHUB=1.",
    "au.tool.deps-outdated": "Outdated dependencies", "au.tool.deps-outdated.d": "npm, project virtualenv, Go and Cargo packages with a newer version.",
    "au.tool.run-tests": "Run tests", "au.tool.run-tests.d": "Detects the test command of the project (npm, pytest, unittest, cargo, go, make) and runs it.",
    "au.of": "If it fails", "au.of.on": "If it fails, hand the output to an agent", "au.of.h": "When the command ends with an error, an agent starts with its output (up to 200 lines) as untrusted text. It does not count against the daily limit.",
    "au.of.badge": "\u2192 AI on failure", "au.of.ph": "Explain why the tests fail and propose a fix. Do not change any files.", "au.of.prompt": "What the agent should do",
    "au.run.followup": "Follow-up of {t}", "au.run.followto": "AI follow-up", "au.run.fuerr": "No follow-up: {e}",
    "au.tpl.nightly-tests": "Nightly tests", "au.tpl.git-hygiene": "Git hygiene report", "au.tpl.gh-review-digest": "GitHub review digest",
    "au.tpl.outdated-deps": "Weekly outdated dependencies", "au.tpl.custom-script": "Custom script",
    "au.pick.repo": "Pick a repository", "au.folder.need": "Pick a folder", "au.status.none": "–",
    "au.thiscomp": "This computer", "au.runner": "Runs on", "au.runner.all": "All", "au.runner.off": "{n} is offline: {e}",
    "au.runner.noro": "This runner has no read-only agents.", "au.runner.load": "Could not load folders and agents from {n}: {e}", "au.runner.open": "Open on {n}",
    "au.runner.fixed": "The runner of an automation cannot change.", "au.runner.nofolder": "No folders known on this runner.",
    "rn.title": "Runners", "rn.sub": "Servers that run automations for you. Each one is another adrar instance.", "rn.none": "No runners yet.",
    "rn.add": "Add a runner", "rn.name": "Name", "rn.name.ph": "Home server", "rn.url": "URL", "rn.url.ph": "https://server.example.net:8790", "rn.token": "Access token",
    "rn.token.ph": "Printed by adrar url on the server", "rn.test": "Test connection", "rn.testing": "Testing…", "rn.save": "Save", "rn.remove": "Remove",
    "rn.rm.q": "Remove this runner?", "rn.rm.t": "\"{n}\" is forgotten here. Its automations stay on the server and no longer show in this list.", "rn.removed": "Runner removed", "rn.saved": "Runner saved",
    "rn.ok": "Connected: version {v}", "rn.agents": "Agents: {a}", "rn.autos": "Automations: {n}", "rn.gh": "GitHub triggers: {s}", "rn.eng": "Scheduler: {s}",
    "rn.on": "on", "rn.off": "off", "rn.status.ok": "Online", "rn.status.offline": "Offline", "rn.status.unknown": "Not checked", "rn.token.keep": "Leave empty to keep the stored token",
    "rn.edit": "Edit", "rn.http": "This address uses http: the access token is sent unencrypted on the network. Prefer https."
  });
  Object.assign(A.dict.es, {
    "nav.auto": "Automatizaciones", "au.title": "Automatizaciones", "au.sub": "Agentes que arrancan solos, con un horario o cuando pasa algo en GitHub.",
    "au.new": "Nueva automatización", "au.lead": "Tareas que se lanzan solas: con un agente, un comando o una herramienta.", "au.f.all": "Todas", "au.f.on": "Activas", "au.f.bad": "Con fallos", "au.hint": "Toca una automatización para ver sus ejecuciones o lanzarla ahora.", "au.runs.h": "Últimas ejecuciones", "au.run.inv": "Investigar", "au.lastat": "Última: {t}", "au.lastruns": "Últimas ejecuciones", "au.templates": "Plantillas", "au.fromtpl": "Empezar con una plantilla", "au.use": "Usar plantilla",
    "au.empty": "Aún no hay automatizaciones", "au.empty.t": "Elige una plantilla para empezar o crea una desde cero. No se ejecuta nada hasta que la actives.",
    "au.active": "Activas", "au.inactive": "Inactivas", "au.runnow": "Ejecutar ahora", "au.toggle": "Activada", "au.edit": "Editar", "au.history": "Historial", "au.delete": "Eliminar",
    "au.del.q": "¿Eliminar esta automatización?", "au.del.t": "Se quitan «{n}» y su horario. El historial de ejecuciones queda en el directorio de estado hasta que rote.", "au.deleted": "Automatización eliminada",
    "au.started": "Ejecución iniciada", "au.on": "Automatización activada", "au.off": "Automatización desactivada", "au.saved": "Automatización guardada",
    "au.mode.propose": "Proponer", "au.mode.act": "Actuar", "au.next": "Próxima {t}", "au.last": "Última: {s} {t}", "au.never": "Sin ejecutar",
    "au.disabled": "El planificador está apagado en este servidor (ADRAR_AUTOMATIONS=0). Las automatizaciones se guardan pero no se ejecuta nada.",
    "au.gh.off": "Los disparadores de GitHub consultan con tu propio gh y necesitan ADRAR_GITHUB=1 en este servidor; hasta entonces no se disparan.",
    "au.prompt": "Instrucción", "au.prompt.ph": "¿Qué debe hacer el agente cada vez? En los disparadores de GitHub se añade el evento (número, título, enlace).",
    "au.name": "Nombre", "au.name.ph": "Revisión de seguridad nocturna", "au.agent": "Agente", "au.mode": "Modo", "au.trigger": "Disparador", "au.limits": "Límites", "au.back": "Automatizaciones",
    "au.mode.propose.t": "Solo lectura. El agente arranca en modo plan (o con un sandbox de solo lectura) y escribe un informe. No puede cambiar tus archivos.",
    "au.mode.act.t": "Una sesión normal con aprobaciones. Las ediciones y comandos te siguen preguntando; las aprobaciones pendientes salen en Te esperan.",
    "au.act.q": "¿Ejecutar con todos los permisos?", "au.act.t": "En modo Actuar con un disparador de GitHub el agente arranca sin supervisión, con sus permisos por defecto, ante eventos de GitHub. Solo las personas con acceso de escritura al repositorio inician una ejecución; los eventos de cualquier otra persona se omiten.", "au.act.ok": "Guardar y permitir", "au.run.mode.act": "Actuar", "au.run.mode.propose": "Proponer",
    "au.mode.noro": "{a} no tiene modo de solo lectura, así que solo puede ejecutarse en modo Actuar.",
    "au.ofact.t": "En modo Actuar el agente de seguimiento arranca sin supervisión, con sus permisos por defecto, y lee la salida de la ejecución fallida.",
    "au.of.untrusted": "La salida de esta herramienta contiene texto escrito por otras personas, así que el seguimiento solo puede proponer.",
    "au.of.untrusted.noro": "La salida de esta herramienta contiene texto escrito por otras personas, así que el seguimiento solo puede proponer, y {a} no tiene modo de solo lectura. Elige otro agente.",
    "au.t.schedule": "Horario", "au.t.github": "GitHub", "au.every": "Repetir", "au.p.hourly": "Cada hora", "au.p.daily": "Cada día a las", "au.p.weekdays": "De lunes a viernes a las",
    "au.p.weekly": "Cada semana el", "au.p.custom": "Cron personalizado", "au.time": "Hora", "au.minute": "Minuto", "au.cron": "Expresión cron", "au.cron.h": "minuto hora día-del-mes mes día-de-la-semana, zona horaria local",
    "au.preview": "Próximas ejecuciones", "au.preview.none": "Este horario no se ejecuta nunca.", "au.preview.bad": "No es una expresión cron válida.",
    "au.repo": "Repositorio", "au.repo.none": "No se conoce ningún repositorio de GitHub para esta carpeta. Elige una carpeta dentro de un repositorio con remoto en GitHub.", "au.event": "Evento", "au.label": "Etiqueta", "au.label.ph": "bug",
    "au.branch": "Filtro de rama", "au.branch.ph": "cualquier rama", "au.perday": "Máx. ejecuciones al día", "au.missed": "Si el servidor estaba apagado",
    "au.missed.skip": "Omitir lo perdido", "au.missed.once": "Ejecutar una vez al arrancar", "au.save": "Guardar", "au.saving": "Guardando…",
    "au.ev.pr_opened": "Se abre un pull request", "au.ev.run_failed": "Falla una ejecución de workflow", "au.ev.issue_opened": "Se abre una incidencia",
    "au.ev.issue_labeled": "Una incidencia recibe una etiqueta", "au.ev.review_requested": "Te piden una revisión",
    "au.tx.hourly": "Cada hora", "au.tx.hourlyat": "Cada hora, al minuto {m}", "au.tx.daily": "Cada día a las {t}", "au.tx.weekdays": "De lunes a viernes a las {t}", "au.tx.weekly": "{d} a las {t}", "au.tx.cron": "Cron {c}",
    "au.tx.pr_opened": "Con un PR nuevo en {r}", "au.tx.run_failed": "Con un CI fallido en {r}", "au.tx.issue_opened": "Con una incidencia nueva en {r}",
    "au.tx.issue_labeled": "Con la etiqueta {l} en {r}", "au.tx.review_requested": "Con una revisión pedida en {r}", "au.tx.branch": " ({b})",
    "au.s.running": "En marcha", "au.s.waiting": "Te espera", "au.s.done": "Hecha", "au.s.failed": "Fallida", "au.s.skipped": "Omitida", "au.s.timeout": "Tiempo agotado",
    "au.run.manual": "Ejecutar ahora", "au.run.missed": "Ejecución perdida", "au.run.schedule": "Horario", "au.run.none": "Aún no hay ejecuciones. Prueba con Ejecutar ahora.",
    "au.run.open": "Abrir sesión", "au.runs.show": "Ver las últimas ejecuciones", "au.runs.recent": "Últimas ejecuciones de {n}", "au.runs.all": "Ver el historial completo", "au.runs.more": "Ver las {n} ejecuciones en el historial", "au.run.report": "Informe", "au.run.noreport": "No se capturó ningún informe.", "au.run.dur": "{d}",
    "au.chip": "Automatización", "au.tomorrow": "Mañana", "hm.autorun": ["{n} automatización en marcha", "{n} automatizaciones en marcha"], "au.tpl.pr-digest": "Resumen de PR",
    "au.tpl.nightly-security": "Revisión de seguridad nocturna", "au.tpl.fix-ci": "Arreglar el CI roto", "au.tpl.issue-triage": "Triaje de incidencias", "au.tpl.weekly-deps": "Revisión semanal de dependencias",
    "au.kind": "Tipo", "au.k.agent": "Agente de IA", "au.k.command": "Comando", "au.k.tool": "Herramienta incluida", "au.k.badge.tool": "Herramienta: {n}",
    "au.cmd": "Script", "au.cmd.ph": "make test && ./comprobar.sh", "au.cmd.h": "Se ejecuta en la carpeta con tu shell de inicio de sesión (se admiten varias líneas). Variables disponibles: ADRAR_AUTOMATION_ID, ADRAR_RUN_ID, ADRAR_TRIGGER (manual, schedule o github), ADRAR_GITHUB_ENABLED y, en eventos de GitHub, ADRAR_REPO, ADRAR_EVENT, ADRAR_EVENT_NUMBER, ADRAR_EVENT_TITLE, ADRAR_EVENT_URL, ADRAR_EVENT_BRANCH. Los datos del evento los escriben otras personas: nunca los ejecutes como código.",
    "au.tool": "Herramienta", "au.tool.ro": "Solo lectura", "au.tool.code": "Ejecuta código del proyecto", "au.cmd.need": "Escribe un comando para ejecutar.",
    "au.mode.fixed.propose": "Las herramientas de solo lectura se ejecutan en modo Proponer: solo leen tu proyecto e imprimen un informe.",
    "au.mode.fixed.act": "Se ejecuta en modo Actuar, con tus permisos, sin preguntar.", "au.run.exit": "Código de salida {c}", "au.run.output": "Salida",
    "au.tool.git-hygiene": "Limpieza de git", "au.tool.git-hygiene.d": "Cambios sin confirmar, ramas sin subir o ya fusionadas, worktrees que faltan.",
    "au.tool.gh-review": "Resumen de revisiones de GitHub", "au.tool.gh-review.d": "Pull requests abiertos sin revisión o con checks fallidos, incidencias sin etiquetas. Necesita ADRAR_GITHUB=1.",
    "au.tool.deps-outdated": "Dependencias desactualizadas", "au.tool.deps-outdated.d": "Paquetes de npm, del entorno virtual del proyecto, Go y Cargo con una versión más nueva.",
    "au.tool.run-tests": "Ejecutar pruebas", "au.tool.run-tests.d": "Detecta el comando de pruebas del proyecto (npm, pytest, unittest, cargo, go, make) y lo ejecuta.",
    "au.of": "Si falla", "au.of.on": "Si falla, pasar la salida a un agente", "au.of.h": "Cuando el comando termina con error, arranca un agente con su salida (hasta 200 líneas) como texto no fiable. No cuenta para el límite diario.",
    "au.of.badge": "\u2192 IA si falla", "au.of.ph": "Explica por qué fallan las pruebas y propón una solución. No cambies ningún archivo.", "au.of.prompt": "Qué debe hacer el agente",
    "au.run.followup": "Seguimiento de {t}", "au.run.followto": "Seguimiento de IA", "au.run.fuerr": "Sin seguimiento: {e}",
    "au.tpl.nightly-tests": "Pruebas nocturnas", "au.tpl.git-hygiene": "Informe de limpieza de git", "au.tpl.gh-review-digest": "Resumen de revisiones de GitHub",
    "au.tpl.outdated-deps": "Dependencias desactualizadas, cada semana", "au.tpl.custom-script": "Script propio",
    "au.pick.repo": "Elige un repositorio", "au.folder.need": "Elige una carpeta", "au.status.none": "–",
    "au.thiscomp": "Este equipo", "au.runner": "Se ejecuta en", "au.runner.all": "Todos", "au.runner.off": "{n} está sin conexión: {e}",
    "au.runner.noro": "Este ejecutor no tiene agentes de solo lectura.", "au.runner.load": "No se pudieron cargar carpetas y agentes de {n}: {e}", "au.runner.open": "Abrir en {n}",
    "au.runner.fixed": "El ejecutor de una automatización no se puede cambiar.", "au.runner.nofolder": "Este ejecutor no conoce ninguna carpeta.",
    "rn.title": "Ejecutores", "rn.sub": "Servidores que ejecutan automatizaciones por ti. Cada uno es otra instancia de adrar.", "rn.none": "Aún no hay ejecutores.",
    "rn.add": "Añadir un ejecutor", "rn.name": "Nombre", "rn.name.ph": "Servidor de casa", "rn.url": "URL", "rn.url.ph": "https://servidor.ejemplo.net:8790", "rn.token": "Token de acceso",
    "rn.token.ph": "Lo muestra adrar url en el servidor", "rn.test": "Probar conexión", "rn.testing": "Probando…", "rn.save": "Guardar", "rn.remove": "Quitar",
    "rn.rm.q": "¿Quitar este ejecutor?", "rn.rm.t": "Se olvida «{n}» aquí. Sus automatizaciones siguen en el servidor y dejan de salir en esta lista.", "rn.removed": "Ejecutor quitado", "rn.saved": "Ejecutor guardado",
    "rn.ok": "Conectado: versión {v}", "rn.agents": "Agentes: {a}", "rn.autos": "Automatizaciones: {n}", "rn.gh": "Disparadores de GitHub: {s}", "rn.eng": "Planificador: {s}",
    "rn.on": "activado", "rn.off": "apagado", "rn.status.ok": "En línea", "rn.status.offline": "Sin conexión", "rn.status.unknown": "Sin comprobar", "rn.token.keep": "Déjalo vacío para conservar el token guardado",
    "rn.edit": "Editar", "rn.http": "Esta dirección usa http: el token de acceso viaja sin cifrar por la red. Es mejor https."
  });
})();

const AU_EVENTS = ["pr_opened", "run_failed", "issue_opened", "issue_labeled", "review_requested"];
const AU_STATUS_ICON = { timeout: () => K.icons.clock };
const AU_DAYS = [1, 2, 3, 4, 5, 6, 0];                // Monday first
const auDay = d => new Date(2024, 0, 7 + d).toLocaleDateString(LOC, { weekday: "long" });     // 2024-01-07 is a Sunday
const auPad = n => String(n).padStart(2, "0");
const auStamp = ts => { const d = new Date(ts * 1000), n = new Date(), day = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), t = d.getTime();
  const time = d.toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" });
  if (t >= day && t < day + 86400000) return time; if (t >= day + 86400000 && t < day + 2 * 86400000) return tr("au.tomorrow") + " " + time;
  return d.toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "short" }) + " " + time; };
const auDur = (a, b) => { const s = Math.max(0, Math.round((b || Date.now() / 1000) - a)); return s < 60 ? s + " s" : s < 3600 ? Math.round(s / 60) + " min" : (Math.round(s / 360) / 10) + " h"; };

/* cron <-> presets; anything that is not one of the presets is a "custom" cron */
function auParseCron(c) {
  const f = (c || "").trim().split(/\s+/), num = /^\d{1,2}$/;
  if (f.length === 5 && num.test(f[0]) && f[2] === "*" && f[3] === "*") {
    if (f[1] === "*" && f[4] === "*") return { kind: "hourly", m: +f[0] };
    if (num.test(f[1]) && f[4] === "*") return { kind: "daily", h: +f[1], m: +f[0] };
    if (num.test(f[1]) && f[4] === "1-5") return { kind: "weekdays", h: +f[1], m: +f[0] };
    if (num.test(f[1]) && /^[0-7]$/.test(f[4])) return { kind: "weekly", h: +f[1], m: +f[0], d: +f[4] % 7 };
  }
  return { kind: "custom" };
}
const auCron = p => p.kind === "hourly" ? `${p.m} * * * *` : p.kind === "daily" ? `${p.m} ${p.h} * * *` : p.kind === "weekdays" ? `${p.m} ${p.h} * * 1-5` : p.kind === "weekly" ? `${p.m} ${p.h} * * ${p.d}` : p.cron || "";
function auTrigText(t) {
  if (!t) return "";
  if (t.type === "schedule") {
    const p = auParseCron(t.cron), tm = p.kind === "custom" || p.kind === "hourly" ? "" : auPad(p.h) + ":" + auPad(p.m);
    return p.kind === "hourly" ? (p.m ? tr("au.tx.hourlyat", { m: auPad(p.m) }) : tr("au.tx.hourly")) : p.kind === "daily" ? tr("au.tx.daily", { t: tm }) :
      p.kind === "weekdays" ? tr("au.tx.weekdays", { t: tm }) : p.kind === "weekly" ? tr("au.tx.weekly", { d: auDay(p.d), t: tm }) : tr("au.tx.cron", { c: t.cron });
  }
  return tr("au.tx." + t.event, { r: t.repo, l: t.label || "" }) + (t.branch ? tr("au.tx.branch", { b: t.branch }) : "");
}
function auRunTrigText(r) {
  const t = r.trigger || {};
  if (t.type === "manual") return tr("au.run.manual");
  if (t.type === "followup") return tr("au.run.followto");
  if (t.type === "github") return (t.number ? "#" + t.number + " " : "") + (t.title || tr("au.ev." + t.event));
  return t.missed ? tr("au.run.missed") : tr("au.run.schedule");
}
const auSwitch = (on, label, fn) => el("button", { class: "au-sw" + (on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(!!on), "aria-label": label, title: label, onclick: e => { e.stopPropagation(); fn(!on); } }, el("i"));
/* run status -> state symbol; "timeout" has no board state and keeps its clock glyph */
const AU_STATE = { running: "working.automation", waiting: "waiting", done: "done.automation", failed: "error.processing", skipped: "paused.skipped" };
const auChip = (t, o, c) => { const e = K.chip(t, o); e.classList.add(c); return e; };
const auSti = (s, n) => AU_STATE[s] ? K.stateIcon(AU_STATE[s], { size: n || 14, label: tr("au.s." + s) }) : el("span", { html: (AU_STATUS_ICON[s] || (() => ""))() });
const auStatus = s => el("span", { class: "au-st au-st-" + s }, AU_STATE[s] ? el("span", { class: "au-sti" }, K.stateIcon(AU_STATE[s], { size: 14, label: tr("au.s." + s) })) : el("span", { class: "au-sti", html: (AU_STATUS_ICON[s] || (() => ""))() }), tr("au.s." + s));

const AU = { list: null, tpl: null, t: 0, view: "list", edit: null, hist: null, runs: null, rt: 0, f: "all", filter: "all", rdata: {}, rv: 0, open: null, prev: {} };
const AU_PREVIEW = 3;                                  // runs shown under an expanded card; the rest are on the history page
const auKind = a => (a && a.kind) || "agent";
const auToolReadonly = (info, id) => ((info && info.tools) || []).some(t => t.id === id && t.readonly);
const auToolUntrusted = (info, id) => ((info && info.tools) || []).some(t => t.id === id && t.untrusted);   // its output holds others' text (#165)
const auKindBadge = a => auKind(a) === "command" ? tr("au.k.command") : tr("au.k.badge.tool", { n: tr("au.tool." + a.tool) });
const auSummary = a => auKind(a) === "command" ? a.command : auKind(a) === "tool" ? tr("au.tool." + a.tool + ".d") : a.prompt;                                  // runs shown under an expanded card; the rest are on the history page
const auRunners = () => (AU.list && AU.list.runners) || [];
const auRunner = id => auRunners().find(r => r.id === id);
const auRunnerName = id => !id || id === "local" ? tr("au.thiscomp") : (auRunner(id) || {}).name || id;
const auRq = a => a && a.runner && a.runner !== "local" ? { runner: a.runner } : {};
const auRunsUrl = a => "/api/automations/runs?id=" + encodeURIComponent(a.id) + (a.runner && a.runner !== "local" ? "&runner=" + encodeURIComponent(a.runner) : "");
const AU_CHEV = '<svg viewBox="0 0 9 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m1.6 1.8 6 6.2-6 6.2"/></svg>';
function PgAuto(body, ent) {
  if (ent && ent.el) ent.el.classList.add("pg-auto");
  body.classList.add("pg-au");
  let key = "", dead = false, flight = false;
  const d0 = () => AU.list || {};
  const loadRdata = async id => { if (AU.rdata[id] && AU.rdata[id].loading) return; AU.rdata[id] = { loading: true };
    try { AU.rdata[id] = Object.assign(await api("/api/runners/data?id=" + encodeURIComponent(id)), { ok: true }); } catch (e) { AU.rdata[id] = { error: e.message }; }
    AU.rv++; key = ""; paint(); };
  const load = async () => { if (flight) return; flight = true; try { AU.list = await api("/api/automations"); } catch (e) { AU.err = e.message; } flight = false; };
  const loadTpl = async () => { if (!AU.tpl) try { AU.tpl = (await api("/api/automations/templates")).templates; } catch { AU.tpl = []; } };
  const loadRuns = async () => { if (!AU.hist) return; try { AU.runs = (await api(auRunsUrl(AU.hist))).runs; } catch (e) { AU.runs = AU.runs || []; } };
  const openAuto = () => AU.open && ((AU.list && AU.list.automations) || []).find(a => a.id === AU.open);
  // the list's last-runs icons come from this computer only: a remote automation shows the last run the list already carries,
  // and its full history loads when it is opened (no extra request to a runner per automation and refresh)
  const remote = a => a.runner && a.runner !== "local";
  const loadPrev = async only => { for (const a of only ? [only] : (d0().automations || []).filter(a => !remote(a))) {
    try { const rs = (await api(auRunsUrl(a))).runs || []; AU.prev[a.id] = { runs: rs.slice(0, AU_PREVIEW), all: rs.slice(0, 5), n: rs.length }; } catch (e) { AU.prev[a.id] = AU.prev[a.id] || { runs: [], all: [], n: 0, error: e.message }; } } };
  const expand = a => { AU.open = AU.open === a.id ? null : a.id; key = ""; paint(); if (AU.open) loadPrev(a).then(() => { key = ""; paint(); }); };
  const go = (view, extra) => { Object.assign(AU, { view }, extra || {}); key = ""; paint(); if (view === "history") loadRuns().then(() => { key = ""; paint(); }); };
  const refresh = async () => { await load(); key = ""; paint(); };
  const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };

  /* ---- cards ---- */
  const statusChip = a => {
    const l = a.last_run;
    if (a.running) return el("span", { class: "au-last" }, auStatus(l && l.status === "waiting" ? "waiting" : "running"));
    if (a.enabled && a.next_run && !l) return el("span", { class: "au-last" }, K.stateIcon("scheduled", { size: 14 }), tr("au.next", { t: auStamp(a.next_run) }));
    return el("span", { class: "au-last" + (l ? "" : " mut") }, l ? tr("au.lastat", { t: auStamp(l.started) }) : tr("au.never"));
  };
  const openRemote = a => { const r = auRunner(a.runner); if (r) window.open(r.url + "/", "_blank", "noopener"); };
  const openLast = a => { if (a.runner && a.runner !== "local") return go("history", { hist: a, runs: null }); const s = a.last_run && a.last_run.session; const t = s && (cache && cache.terminals || []).find(x => x.name === s); if (t) openTerm(t); else go("history", { hist: a, runs: null }); };
  const runOpen = (a, r, lab) => {
    if (a.runner && a.runner !== "local") return el("button", { class: "btn-ghost btn-sm au-open", type: "button", onclick: () => openRemote(a) }, tr("au.runner.open", { n: auRunnerName(a.runner) }));
    const live = r.session && (cache && cache.terminals || []).find(x => x.name === r.session);
    return live ? el("button", { class: "btn-ghost btn-sm au-open", type: "button", onclick: () => openTerm(live) }, tr(lab || "au.run.open")) :
      r.sid ? el("button", { class: "btn-ghost btn-sm au-open", type: "button", onclick: () => hmOpenSession({ id: r.sid }) }, tr(lab || "au.run.open")) : null;
  };
  const runWhen = r => auStamp(r.started) + (r.ended ? " · " + tr("au.run.dur", { d: auDur(r.started, r.ended) }) : "");
  /* the last runs of an expanded card, as smaller child cards under it */
  function kids(a) {
    const p = AU.prev[a.id], hist = () => go("history", { hist: a, runs: null });
    const box = el("div", { class: "au-kids", id: "au-kids-" + a.id, role: "region", "aria-label": tr("au.runs.recent", { n: a.name }) }, el("h4", { class: "au-kh" }, tr("au.runs.h")));
    if (!p) return box.appendChild(el("div", { class: "au-kid au-kid-skel" }, pgSkel())), box;
    if (!p.runs.length) box.append(el("p", { class: "au-kid au-kid-none" }, p.error || tr("au.run.none")));
    for (const r of p.runs) { const bad = r.status === "failed" || r.status === "timeout";
      box.append(el("div", { class: "au-kid", "data-run": r.id },
        el("div", { class: "au-rt" }, auStatus(r.status), el("span", { class: "au-rtrig" }, auRunTrigText(r)), el("span", { class: "au-rwhen" }, runWhen(r) + (r.exit ? " · " + tr("au.run.exit", { c: r.exit }) : "")),
          runOpen(a, r, bad ? "au.run.inv" : null) || (bad ? el("button", { class: "btn-ghost btn-sm au-open", type: "button", onclick: hist }, tr("au.run.inv")) : null)),
        r.error ? el("p", { class: "au-err au-kid-err", title: r.error }, r.error) : null)); }
    if (p.runs.length) box.append(el("button", { class: "au-kid-all", type: "button", onclick: hist }, p.n > p.runs.length ? tr("au.runs.more", { n: p.n }) : tr("au.runs.all")));
    return box;
  }
  function card(a) {
    const run = el("button", { class: "btn-ghost btn-sm au-runbtn", type: "button", disabled: a.running ? "disabled" : null, title: tr("au.runnow"), onclick: e => { e.stopPropagation(); runNow(a); } },
      el("span", { class: "au-ri", html: K.icons.play, "aria-hidden": "true" }), tr("au.runnow"));
    const more = el("button", { class: "btn-icon btn-sm au-more", type: "button", "aria-label": tr("more"), title: tr("more"), "aria-haspopup": "menu", html: K.icons.more,
      onclick: e => { e.stopPropagation(); K.popover(more, { align: "end", minWidth: 190, search: false, label: a.name, items: [
        { id: "edit", label: tr("au.edit"), icon: K.icons.pencil }, { id: "history", label: tr("au.history"), icon: K.icons.clock },
        { id: "delete", label: tr("au.delete"), icon: K.icons.trash }],
        onPick: it => { if (it.id === "edit") go("edit", { edit: a }); else if (it.id === "history") go("history", { hist: a, runs: null }); else del(a); } }); } });
    const ag = agentMeta(a.agent || "claude"), open = AU.open === a.id;
    const chev = el("button", { class: "btn-icon btn-sm au-exp", type: "button", "aria-expanded": String(open), "aria-controls": "au-kids-" + a.id, "aria-label": tr("au.runs.show"), title: tr("au.runs.show"), html: AU_CHEV,
      onclick: e => { e.stopPropagation(); expand(a); } });
    const pv = AU.prev[a.id], dots = el("span", { class: "au-dots", role: "img", "aria-label": tr("au.lastruns") }, ...((pv && pv.all) || (a.last_run ? [a.last_run] : [])).slice().reverse().map(r => el("span", { class: "au-dot au-st-" + r.status, title: tr("au.s." + r.status) }, auSti(r.status, 18))));
    const mode = tr(a.mode === "act" ? "au.mode.act" : "au.mode.propose");
    const art = el("article", { class: "au-card" + (a.enabled ? "" : " off") + (open ? " open" : ""), "data-auto": a.id,
      onclick: e => { if (!e.target.closest("button, a, input, summary") && !String(getSelection() || "")) expand(a); } },
      chev, el("h3", { class: "au-name", title: a.name }, a.name), el("span", { class: "au-modeb" + (a.mode === "act" ? " act" : "") }, mode), auSwitch(a.enabled, tr("au.toggle"), v => toggle(a, v)),
      el("div", { class: "au-line" },
        el("span", { class: "au-trig1" }, el("span", { class: "au-ti", html: a.trigger.type === "github" ? ICON.git : K.icons.clock, "aria-hidden": "true" }), auTrigText(a.trigger)),
        el("div", { class: "au-meta" }, auRunners().length ? K.chip(auRunnerName(a.runner), { icon: a.runner && a.runner !== "local" ? K.icons.globe : K.icons.laptop, title: tr("au.runner") }) : null,
          auChip(base(a.cwd), { icon: K.icons.folder, title: short(a.cwd) }, "au-fold1"),
          auKind(a) === "agent" ? el("span", { class: "au-ag " + a.agent, title: ag.label, html: MARK[a.agent] || MARK.claude }) : null,
          K.chip(auKind(a) === "agent" ? tr("au.k.agent") + " · " + ag.label : auKindBadge(a), { icon: auKind(a) === "agent" ? null : (K.icons.terminal || K.icons.play) }),
          auChip(mode, { tone: a.mode === "act" ? "warn" : undefined, icon: a.mode === "act" ? K.icons.pencil : K.icons.eye }, "au-modec"),
          a.on_failure ? K.chip(tr("au.of.badge"), { title: tr("au.of.on") }) : null)),
      el("p", { class: "au-prompt" + (auKind(a) === "command" ? " au-cmdline" : "") }, auSummary(a)),
      el("div", { class: "au-hist" }, dots, el("button", { class: "au-lastb", type: "button", onclick: () => openLast(a) }, statusChip(a))),
      el("span", { class: "au-acts" }, run, more));
    return el("div", { class: "au-item" + (open ? " open" : "") }, art, open ? kids(a) : null);
  }
  const runNow = guard(async a => { const r = await api("/api/automations/run", { id: a.id, ...auRq(a) }); toast(r.status === "skipped" ? r.error : tr("au.started"), r.status === "skipped"); await refresh(); });
  const toggle = guard(async (a, v) => { await api("/api/automations/toggle", { id: a.id, enabled: v, ...auRq(a) }); toast(tr(v ? "au.on" : "au.off")); await refresh(); });
  const del = guard(async a => { if (!await confirmSheet({ title: tr("au.del.q"), text: tr("au.del.t", { n: a.name }), ok: tr("au.delete") })) return;
    await api("/api/automations/delete", { id: a.id, ...auRq(a) }); toast(tr("au.deleted")); await refresh(); });

  /* ---- templates ---- */
  function gallery() {
    return el("div", { class: "au-tpls" }, ...(AU.tpl || []).map(t => el("button", { class: "au-tpl", type: "button", "data-tpl": t.id, onclick: () => go("edit", { edit: fromTemplate(t) }) },
      el("b", {}, tr("au.tpl." + t.id)), el("span", { class: "au-tp" }, auSummary(t)),
      el("span", { class: "au-meta" }, K.chip(auTrigText(t.trigger.type === "github" ? { ...t.trigger, repo: "owner/repo" } : t.trigger), { icon: t.trigger.type === "github" ? ICON.git : K.icons.clock }),
        K.chip(tr(t.mode === "act" ? "au.mode.act" : "au.mode.propose"), { tone: t.mode === "act" ? "warn" : undefined })))));
  }
  const fromTemplate = t => ({ _new: true, name: tr("au.tpl." + t.id), kind: t.kind, tool: t.tool, command: t.command, prompt: t.prompt, mode: t.mode, on_failure: t.on_failure ? JSON.parse(JSON.stringify(t.on_failure)) : null, trigger: JSON.parse(JSON.stringify(t.trigger)), limits: { max_per_day: 10, missed: "skip" } });

  /* ---- list ---- */
  function paintList() {
    const d = AU.list;
    const head = pgHead(tr("au.title"), tr("au.lead"), el("div", { class: "pg-acts" },
      el("button", { class: "btn-ghost btn-sm au-tplbtn", type: "button", onclick: () => go("templates") }, tr("au.templates")),
      el("button", { class: "btn-primary btn-sm au-newbtn", type: "button", onclick: () => go("edit", { edit: { _new: true } }) }, tr("au.new"))));
    head.classList.add("wk-head");
    if (!d) return [head, pgSkel(), pgSkel()];
    const notes = [];
    if (!d.engine) notes.push(el("p", { class: "au-note" }, tr("au.disabled")));
    if (!d.github && d.automations.some(a => a.trigger.type === "github" && a.runner === "local")) notes.push(el("p", { class: "au-note" }, tr("au.gh.off")));
    for (const r of auRunners()) if (r.status !== "ok") notes.push(el("p", { class: "au-note au-offline", "data-runner": r.id }, tr("au.runner.off", { n: r.name, e: r.error || "" })));
    if (!d.automations.length) return [head, ...notes, el("div", { class: "au-empty" }, el("h2", {}, tr("au.empty")), el("p", {}, tr("au.empty.t"))), el("h2", { class: "au-sh" }, tr("au.fromtpl")), gallery()];
    const rs = auRunners(), filt = rs.length ? el("div", { class: "hm-seg au-filter", role: "tablist", "aria-label": tr("au.runner") },
      ...[["all", tr("au.runner.all")], ["local", tr("au.thiscomp")], ...rs.map(r => [r.id, r.name])].map(([id, l]) => el("button", { type: "button", role: "tab", class: AU.filter === id ? "on" : "", "aria-selected": String(AU.filter === id), "data-runner": id,
        onclick: () => { AU.filter = id; key = ""; paint(); } }, l))) : null;
    if (filt && !rs.length) AU.filter = "all";
    const all = d.automations, shown = AU.filter === "all" || !auRunner(AU.filter) && AU.filter !== "local" ? all : all.filter(a => a.runner === AU.filter);
    const bad = a => a.last_run && (a.last_run.status === "failed" || a.last_run.status === "timeout");
    const fl = [["all", shown.length], ["on", shown.filter(a => a.enabled).length], ["bad", shown.filter(bad).length]];
    const chips = el("div", { class: "au-chips", role: "tablist", "aria-label": tr("au.title") }, ...fl.map(([id, n]) => el("button", { type: "button", role: "tab", class: "au-chip" + (AU.f === id ? " on" : ""), "aria-selected": String(AU.f === id), "data-f": id,
      onclick: () => { AU.f = id; key = ""; paint(); } }, tr("au.f." + id) + " · " + n)));
    const list = AU.f === "on" ? shown.filter(a => a.enabled) : AU.f === "bad" ? shown.filter(bad) : shown;
    const sec = el("section", { class: "hm-sec au-all" }, list.length ? el("div", { class: "au-cards" }, ...list.map(card)) : el("p", { class: "hm-mut" }, tr("d.nores")));
    const hint = el("div", { class: "au-hint" }, el("p", {}, tr("au.hint")), el("button", { class: "btn-ghost btn-sm au-tplb2", type: "button", onclick: () => go("templates") }, tr("au.templates")));
    const fab = el("button", { class: "au-fab", type: "button", "aria-label": tr("au.new"), title: tr("au.new"), onclick: () => go("edit", { edit: { _new: true } }),
      html: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' });
    return [head, ...notes, chips, filt, sec, hint, fab].filter(Boolean);
  }
  function paintTemplates() {
    return [pgHead(tr("au.templates"), tr("au.fromtpl"), el("button", { class: "btn-ghost btn-sm", type: "button", onclick: () => go("list") }, tr("au.back"))), gallery()];
  }

  /* ---- history ---- */
  function paintHistory() {
    const a = AU.hist, rs = AU.runs;
    const back = el("button", { class: "btn-ghost btn-sm au-back", type: "button", onclick: () => go("list") }, tr("au.back"));
    const out = [pgHead(a.name, (a.runner && a.runner !== "local" ? auRunnerName(a.runner) + " · " : "") + auTrigText(a.trigger), back)];
    if (!rs) out.push(pgSkel());
    else if (!rs.length) out.push(el("p", { class: "hm-mut" }, tr("au.run.none")));
    else out.push(el("div", { class: "au-runs" }, ...rs.map(r => {
      const open = runOpen(AU.hist, r);
      const plain = r.kind === "command" || r.kind === "tool";
      const rep = r.status === "done" || r.report ? el("details", { class: "au-rep" }, el("summary", {}, tr(plain ? "au.run.output" : "au.run.report")),
        r.report ? (plain ? el("pre", { class: "au-pre" }, r.report) : el("div", { class: "au-md md", html: md(r.report) })) : el("p", { class: "hm-mut" }, tr("au.run.noreport"))) : null;
      const link = (id, text) => el("button", { class: "au-lastb au-fu", type: "button", "data-goto": id, onclick: () => { const n = document.querySelector('.au-run[data-run="' + id + '"]'); if (n) { n.scrollIntoView({ block: "center" }); n.classList.add("au-flash"); } } }, text);
      const par = r.parent && rs.find(x => x.id === r.parent);
      return el("div", { class: "au-run", "data-run": r.id }, el("div", { class: "au-rt" }, auStatus(r.status),
        r.parent ? link(r.parent, tr("au.run.followup", { t: par ? auStamp(par.started) : "" })) : null, r.followup ? link(r.followup, tr("au.run.followto")) : null, K.chip(tr(r.mode === "act" ? "au.run.mode.act" : "au.run.mode.propose"), { tone: r.mode === "act" ? "warn" : undefined, icon: r.mode === "act" ? K.icons.pencil : K.icons.eye }), el("span", { class: "au-rtrig" }, auRunTrigText(r)),
        el("span", { class: "au-rwhen" }, runWhen(r)), r.exit != null ? K.chip(tr("au.run.exit", { c: r.exit }), { tone: r.exit ? "warn" : undefined }) : null, open),
        r.error ? el("p", { class: "au-err" }, r.error) : null, r.followup_error ? el("p", { class: "au-err" }, tr("au.run.fuerr", { e: r.followup_error })) : null, rep);
    })));
    return out;
  }

  /* ---- editor ---- */
  function paintEdit() {
    const src = AU.edit || {}, isNew = !src.id, runner = src.runner || "local", remote = runner !== "local";
    const rd = remote ? AU.rdata[runner] : null;
    const back = el("button", { class: "btn-ghost btn-sm au-back", type: "button", onclick: () => go("list") }, tr("au.back"));
    const rmenu = auRunners().length || remote ? K.menu({ className: "au-runnerm", label: tr("au.runner"), icon: remote ? K.icons.globe : K.icons.laptop, search: false, minWidth: 220, value: runner,
      items: [{ id: "local", label: tr("au.thiscomp"), icon: K.icons.laptop }, ...auRunners().map(r => ({ id: r.id, label: r.name, icon: K.icons.globe }))],
      onChange: v => { if (v === runner) return; AU.edit = Object.assign({}, snap(), { runner: v, cwd: "", agent: "", model: "", effort: "", on_failure: null }); if (v !== "local") loadRdata(v); key = ""; paint(); } }) : null;
    const rel = !(auRunners().length || remote) ? null : isNew ? rmenu.el : K.chip(auRunnerName(runner), { icon: remote ? K.icons.globe : K.icons.laptop, title: tr("au.runner.fixed") });
    const head = pgHead(isNew ? tr("au.new") : src.name || tr("au.edit"), null, back);
    if (remote && !(rd && rd.ok)) {
      if (!rd) loadRdata(runner);
      return [head, rel && el("div", { class: "au-f" }, el("label", { class: "au-fl" }, tr("au.runner")), el("div", { class: "au-fc" }, rel)),
        rd ? el("p", { class: "au-err", role: "alert" }, tr("au.runner.load", { n: auRunnerName(runner), e: rd.error })) : pgSkel()].filter(Boolean);
    }
    const catalog = remote ? rd.agents : AGENT_CATALOG, projects = () => remote ? rd.projects : ((SB.proj && SB.proj.projects) || (HM.proj && HM.proj.projects) || []);
    const meta = id => catalog.find(a => a.id === id) || agentMeta(id), rinfo = remote ? (auRunner(runner) || rd) : d0();
    const kinds = rinfo.kinds || ["agent"], tools = rinfo.tools || [];
    const f = { kind: kinds.includes(src.kind) ? src.kind : "agent", tool: src.tool || (tools[0] || {}).id || "", command: src.command || "", id: src.id, runner, name: src.name || "", cwd: src.cwd || (remote ? "" : store.get("cwd", "")), agent: src.agent || (catalog.find(x => x.installed) || {}).id || "claude", model: src.model || "", effort: src.effort || "",
      prompt: src.prompt || "", mode: src.mode || "propose", enabled: !!src.enabled, of: src.on_failure ? Object.assign({ agent: "", model: "", effort: "", mode: "propose", prompt: "" }, src.on_failure) : null,
      trigger: JSON.parse(JSON.stringify(src.trigger || { type: "schedule", cron: "0 9 * * 1-5" })), limits: Object.assign({ max_per_day: 10, missed: "skip" }, src.limits || {}) };
    if (f.of && !catalog.some(x => x.id === f.of.agent && x.installed)) { f.of.agent = f.agent; f.of.model = ""; f.of.effort = ""; }
    if (f.trigger.type === "github" && !f.trigger.event) f.trigger.event = "pr_opened";
    let sched = auParseCron(f.trigger.cron);
    if (sched.kind === "custom") sched.cron = f.trigger.cron || "";
    if (sched.h == null) { sched.h = 9; sched.m = sched.m || 0; sched.d = sched.d == null ? 1 : sched.d; }
    const gh = f.trigger.type === "github" ? f.trigger : { type: "github", repo: "", event: "pr_opened" };
    const snap = () => ({ kind: f.kind, tool: f.tool, command: f.command, id: f.id, name: f.name, cwd: f.cwd, agent: f.agent, model: f.model, effort: f.effort, prompt: f.prompt, mode: f.mode, enabled: f.enabled, on_failure: f.of, trigger: f.trigger, limits: f.limits });
    const field = (label, ...kids) => el("div", { class: "au-f" }, el("label", { class: "au-fl" }, label), el("div", { class: "au-fc" }, ...kids));
    const err = el("p", { class: "au-err", role: "alert", hidden: true });
    const inp = (cls, v, ph, on, attrs) => el("input", Object.assign({ class: "au-in " + cls, type: "text", value: v || "", placeholder: ph || "", autocomplete: "off", spellcheck: "false", oninput: e => on(e.target.value) }, attrs || {}));

    const name = inp("au-name-in", f.name, tr("au.name.ph"), v => { f.name = v; }, { maxlength: "80", "aria-label": tr("au.name") });
    const folderItems = () => {
      const seen = new Set(), out = [], projs = projects();
      for (const p of projs) { const c = p.cwd; if (!seen.has(c)) { seen.add(c); out.push({ id: c, label: p.name, short: p.name, desc: short(c), icon: K.icons.git || ICON.git }); } }
      if (f.cwd && !seen.has(f.cwd)) out.unshift({ id: f.cwd, label: base(f.cwd), short: base(f.cwd), desc: short(f.cwd), icon: K.icons.folder });
      if (!remote) out.push({ id: "__browse__", action: true, label: tr("hm.browse"), icon: K.icons.folder }); return out; };
    const fold = K.menu({ className: "au-fold", label: tr("folder"), icon: K.icons.folder, minWidth: 280, placeholder: tr("au.folder.need"), items: folderItems(), value: f.cwd,
      onChange: v => { f.cwd = v; syncRepo(); }, onAction: () => pickFolder(f.cwd, v => { f.cwd = v; fold.set(folderItems(), v); syncRepo(); }) });
    fold.el.addEventListener("click", () => fold.set(folderItems()), true);   // the projects may have arrived since the form was built
    const agents = catalog.filter(a => a.installed);
    const agm = K.menu({ className: "au-agm", label: tr("au.agent"), minWidth: 180, items: agents.map(a => ({ id: a.id, label: a.label, icon: MARK[a.id] || MARK.claude })), value: f.agent,
      onChange: v => { f.agent = v; f.model = ""; f.effort = ""; syncAgent(); } });
    const mdm = K.menu({ className: "au-mdl", label: tr("model"), icon: K.icons.sparkles, onChange: v => { f.model = v; } });
    const efm = K.menu({ className: "au-eff", label: tr("effort"), icon: K.icons.pulse, onChange: v => { f.effort = v; } });
    const kindSel = el("div", { class: "hm-seg au-kindsel", role: "radiogroup", "aria-label": tr("au.kind") });
    const cmd = el("textarea", { class: "au-ta au-cmd", rows: "6", maxlength: "4096", spellcheck: "false", placeholder: tr("au.cmd.ph"), "aria-label": tr("au.cmd"), oninput: e => { f.command = e.target.value; } });
    cmd.value = f.command;
    const toolMenu = K.menu({ className: "au-toolm", label: tr("au.tool"), search: false, minWidth: 280, value: f.tool,
      items: tools.map(t => ({ id: t.id, label: tr("au.tool." + t.id), desc: tr("au.tool." + t.id + ".d") })), onChange: v => { f.tool = v; syncKind(); syncOf(); } });
    const toolNote = el("p", { class: "au-hint" }), toolBadge = el("span", { class: "au-toolb" });
    const modeNote = el("p", { class: "au-hint" });
    const modeSeg = el("div", { class: "hm-seg au-mode", role: "radiogroup", "aria-label": tr("au.mode") });
    const syncAgent = () => {
      const a = meta(f.agent), caps = a.capabilities || [], ro = !rinfo.readonly_agents || rinfo.readonly_agents.includes(f.agent);
      mdm.el.hidden = !(caps.includes("launch_model") && (a.models || []).length); efm.el.hidden = !caps.includes("launch_effort");
      if (!mdm.el.hidden) mdm.set(modelItems(a), f.model);
      if (!efm.el.hidden) efm.set([{ id: "", label: tr("effort") + " · " + tr("eff.auto"), short: tr("eff.auto") }, ...(a.efforts || []).map(id => ({ id, label: EFFN[id] || id }))], f.effort);
      if (!ro && f.mode === "propose") f.mode = "act";
      modeSeg.replaceChildren(...["propose", "act"].map(m => el("button", { type: "button", role: "radio", class: f.mode === m ? "on" : "", "aria-checked": String(f.mode === m), "data-mode": m,
        disabled: m === "propose" && !ro ? "disabled" : null, onclick: () => { f.mode = m; syncAgent(); } }, tr(m === "act" ? "au.mode.act" : "au.mode.propose"))));
      modeNote.textContent = (ro ? "" : tr("au.mode.noro", { a: a.label }) + " ") + tr(f.mode === "act" ? "au.mode.act.t" : "au.mode.propose.t");
    };
    const d = () => rinfo;
    const effMode = () => f.kind === "agent" ? f.mode : f.kind === "command" ? "act" : auToolReadonly(rinfo, f.tool) ? "propose" : "act";
    const syncKind = () => {
      kindSel.hidden = kinds.length < 2;
      kindSel.replaceChildren(...kinds.map(k => el("button", { type: "button", role: "radio", class: f.kind === k ? "on" : "", "aria-checked": String(f.kind === k), "data-kind": k,
        onclick: () => { f.kind = k; syncKind(); syncAgent(); syncOf(); } }, tr("au.k." + k))));
      const ag = f.kind === "agent";
      for (const n of [rowAgent, rowMode, rowPrompt]) n.hidden = !ag;
      rowCmd.hidden = f.kind !== "command"; rowTool.hidden = f.kind !== "tool";
      if (f.kind === "tool") { const ro = auToolReadonly(rinfo, f.tool);
        toolBadge.textContent = tr(ro ? "au.tool.ro" : "au.tool.code"); toolBadge.className = "au-toolb " + (ro ? "ro" : "code"); toolNote.textContent = tr("au.tool." + f.tool + ".d"); }
      rowFixed.hidden = ag; fixedNote.textContent = effMode() === "propose" ? tr("au.mode.fixed.propose") : tr("au.mode.fixed.act");
    };
    const fixedNote = el("p", { class: "au-hint" });

    /* "if it fails" follow-up of commands and tools */
    const ofChk = el("input", { type: "checkbox", class: "au-ofchk", "aria-label": tr("au.of.on"), onchange: e => {
      f.of = e.target.checked ? (f.of || { agent: f.agent, model: "", effort: "", mode: "propose", prompt: "" }) : null; syncOf(); } });
    const ofAgm = K.menu({ className: "au-ofag", label: tr("au.agent"), minWidth: 180, items: agents.map(a => ({ id: a.id, label: a.label, icon: MARK[a.id] || MARK.claude })), value: (f.of || {}).agent || f.agent,
      onChange: v => { f.of.agent = v; f.of.model = ""; f.of.effort = ""; syncOf(); } });
    const ofMdm = K.menu({ className: "au-ofmdl", label: tr("model"), icon: K.icons.sparkles, onChange: v => { f.of.model = v; } });
    const ofEfm = K.menu({ className: "au-ofeff", label: tr("effort"), icon: K.icons.pulse, onChange: v => { f.of.effort = v; } });
    const ofSeg = el("div", { class: "hm-seg au-ofmode", role: "radiogroup", "aria-label": tr("au.mode") }), ofNote = el("p", { class: "au-hint" });
    const ofPrompt = el("textarea", { class: "au-ta au-ofprompt", rows: "4", maxlength: "20000", placeholder: tr("au.of.ph"), "aria-label": tr("au.of.prompt"), oninput: e => { if (f.of) f.of.prompt = e.target.value; } });
    ofPrompt.value = (f.of || {}).prompt || "";
    const ofBox = el("div", { class: "au-ofbox" }, el("div", { class: "au-row" }, ofAgm.el, ofMdm.el, ofEfm.el), ofSeg, ofNote, ofPrompt);
    const syncOf = () => {
      rowOf.hidden = f.kind === "agent" || !rinfo.followup;
      ofChk.checked = !!f.of; ofBox.hidden = !f.of;
      if (!f.of) return;
      const a = meta(f.of.agent), caps = a.capabilities || [], ro = !rinfo.readonly_agents || rinfo.readonly_agents.includes(f.of.agent);
      ofMdm.el.hidden = !(caps.includes("launch_model") && (a.models || []).length); ofEfm.el.hidden = !caps.includes("launch_effort");
      if (!ofMdm.el.hidden) ofMdm.set(modelItems(a), f.of.model);
      if (!ofEfm.el.hidden) ofEfm.set([{ id: "", label: tr("effort") + " \u00b7 " + tr("eff.auto"), short: tr("eff.auto") }, ...(a.efforts || []).map(id => ({ id, label: EFFN[id] || id }))], f.of.effort);
      ofAgm.set(agents.map(x => ({ id: x.id, label: x.label, icon: MARK[x.id] || MARK.claude })), f.of.agent);
      const untrusted = f.kind === "tool" && auToolUntrusted(rinfo, f.tool);
      if (untrusted) f.of.mode = "propose"; else if (!ro && f.of.mode === "propose") f.of.mode = "act";
      ofSeg.replaceChildren(...["propose", "act"].map(m => el("button", { type: "button", role: "radio", class: f.of.mode === m ? "on" : "", "aria-checked": String(f.of.mode === m), "data-mode": m,
        disabled: (m === "propose" && !ro && !untrusted) || (m === "act" && untrusted) ? "disabled" : null, onclick: () => { f.of.mode = m; syncOf(); } }, tr(m === "act" ? "au.mode.act" : "au.mode.propose"))));
      ofNote.textContent = untrusted ? (ro ? tr("au.of.untrusted") + " " + tr("au.mode.propose.t") : tr("au.of.untrusted.noro", { a: a.label }))
        : (ro ? "" : tr("au.mode.noro", { a: a.label }) + " ") + tr(f.of.mode === "act" ? "au.mode.act.t" : "au.mode.propose.t");
    };
    const rowOf = field(tr("au.of"), el("label", { class: "au-inl au-ofl" }, ofChk, tr("au.of.on")), el("p", { class: "au-hint" }, tr("au.of.h")), ofBox);

    /* trigger */
    const kindSeg = el("div", { class: "hm-seg au-kind", role: "tablist", "aria-label": tr("au.trigger") });
    const trigBox = el("div", { class: "au-trig" });
    const paintKind = () => kindSeg.replaceChildren(...["schedule", "github"].map(k => el("button", { type: "button", role: "tab", class: f.trigger.type === k ? "on" : "", "aria-selected": String(f.trigger.type === k), "data-kind": k,
      onclick: () => { f.trigger = k === "schedule" ? { type: "schedule", cron: auCron(sched) } : Object.assign({}, gh, { type: "github" }); paintKind(); paintTrig(); } }, tr("au.t." + k))));
    const preview = el("div", { class: "au-prev", "aria-live": "polite" });
    let pvTimer = 0, pvSeq = 0;
    const pvRun = () => { clearTimeout(pvTimer); pvTimer = setTimeout(async () => { const me = ++pvSeq, cron = auCron(sched);
      try { const r = await api("/api/automations/preview?n=3&cron=" + encodeURIComponent(cron)); if (me !== pvSeq) return;
        if (r.invalid) { preview.className = "au-prev bad"; preview.replaceChildren(el("span", { class: "au-err" }, tr("au.preview.bad"))); return; }
        preview.className = "au-prev"; preview.replaceChildren(el("b", {}, tr("au.preview")), r.next.length ? el("ul", {}, ...r.next.map(t => el("li", {}, auStamp(t)))) : el("span", { class: "au-err" }, tr("au.preview.none")));
      } catch { if (me !== pvSeq) return; preview.className = "au-prev bad"; preview.replaceChildren(el("span", { class: "au-err" }, tr("au.preview.bad"))); } }, 220); };
    const timeIn = () => el("input", { class: "au-in au-time", type: "time", value: auPad(sched.h) + ":" + auPad(sched.m), "aria-label": tr("au.time"), onchange: e => { const [h, m] = e.target.value.split(":"); if (h !== undefined && h !== "") { sched.h = +h; sched.m = +m; sched.cron = undefined; f.trigger.cron = auCron(sched); pvRun(); } } });
    function paintTrig() {
      if (f.trigger.type === "schedule") {
        const pm = K.menu({ className: "au-pre", label: tr("au.every"), minWidth: 190, value: sched.kind, items: ["hourly", "daily", "weekdays", "weekly", "custom"].map(k => ({ id: k, label: tr("au.p." + k) })),
          onChange: v => { const was = sched.kind; sched.kind = v; if (v === "custom") sched.cron = auCron({ ...sched, kind: was === "custom" ? "daily" : was }); f.trigger.cron = auCron(sched); paintTrig(); } });
        const row = [pm.el];
        if (sched.kind === "weekly") row.push(K.menu({ className: "au-day", label: tr("au.p.weekly"), search: false, minWidth: 150, value: String(sched.d), items: AU_DAYS.map(x => ({ id: String(x), label: auDay(x) })),
          onChange: v => { sched.d = +v; f.trigger.cron = auCron(sched); pvRun(); } }).el);
        if (["daily", "weekdays", "weekly"].includes(sched.kind)) row.push(timeIn());
        if (sched.kind === "hourly") row.push(el("input", { class: "au-in au-min", type: "number", min: "0", max: "59", value: String(sched.m), "aria-label": tr("au.minute"), onchange: e => { sched.m = Math.max(0, Math.min(59, +e.target.value || 0)); f.trigger.cron = auCron(sched); pvRun(); } }));
        const cron = sched.kind === "custom" ? el("div", { class: "au-cronrow" }, inp("au-cron", sched.cron, "0 9 * * 1-5", v => { sched.cron = v; f.trigger.cron = v; pvRun(); }, { "aria-label": tr("au.cron") }), el("small", {}, tr("au.cron.h"))) : null;
        f.trigger.cron = auCron(sched); trigBox.replaceChildren(el("div", { class: "au-row" }, ...row), cron, preview); pvRun();
      } else {
        const repoList = () => { const projs = projects();
          return [...new Set(projs.map(p => p.repo).filter(Boolean).concat(gh.repo ? [gh.repo] : []))]; };
        const repoItems = () => repoList().map(r => ({ id: r, label: r, icon: ICON.git })), repos = repoList();
        const rp = K.menu({ className: "au-repo", label: tr("au.repo"), minWidth: 240, placeholder: tr("au.pick.repo"), value: gh.repo || "", search: repos.length > 8, items: repoItems(), onChange: v => { gh.repo = v; f.trigger.repo = v; } });
        rp.el.addEventListener("click", () => rp.set(repoItems()), true);
        const ev = K.menu({ className: "au-event", label: tr("au.event"), minWidth: 250, search: false, value: gh.event, items: AU_EVENTS.map(e => ({ id: e, label: tr("au.ev." + e) })), onChange: v => { gh.event = v; f.trigger.event = v; paintTrig(); } });
        f.trigger = Object.assign(f.trigger, { type: "github", repo: gh.repo || "", event: gh.event });
        const extra = [];
        if (gh.event === "issue_labeled") extra.push(field(tr("au.label"), inp("au-label", gh.label, tr("au.label.ph"), v => { gh.label = v; f.trigger.label = v; }, { maxlength: "100", "aria-label": tr("au.label") })));
        else delete f.trigger.label;
        if (gh.event === "pr_opened" || gh.event === "run_failed") extra.push(field(tr("au.branch"), inp("au-branch", gh.branch, tr("au.branch.ph"), v => { gh.branch = v; f.trigger.branch = v; }, { maxlength: "200", "aria-label": tr("au.branch") })));
        else delete f.trigger.branch;
        trigBox.replaceChildren(el("div", { class: "au-row" }, rp.el, ev.el), !repos.length ? el("p", { class: "au-hint" }, tr("au.repo.none")) : null, !d().github ? el("p", { class: "au-hint" }, tr("au.gh.off")) : null, ...extra);
      }
    }
    const syncRepo = () => { const p = projects().find(x => short(x.cwd) === f.cwd || x.cwd === f.cwd); if (f.trigger.type === "github" && p && p.repo && !gh.repo) { gh.repo = p.repo; f.trigger.repo = p.repo; } if (f.trigger.type === "github") paintTrig(); };

    const perday = el("input", { class: "au-in au-perday", type: "number", min: "1", max: "1000", value: String(f.limits.max_per_day), "aria-label": tr("au.perday"), onchange: e => { f.limits.max_per_day = Math.max(1, Math.min(1000, Math.round(+e.target.value) || 10)); } });
    const missed = K.menu({ className: "au-missed", label: tr("au.missed"), search: false, minWidth: 220, value: f.limits.missed, items: [{ id: "skip", label: tr("au.missed.skip") }, { id: "once", label: tr("au.missed.once") }], onChange: v => { f.limits.missed = v; } });
    const prompt = el("textarea", { class: "au-ta", rows: "8", maxlength: "20000", placeholder: tr("au.prompt.ph"), "aria-label": tr("au.prompt"), oninput: e => { f.prompt = e.target.value; } });
    prompt.value = f.prompt;
    const save = el("button", { class: "btn-primary btn-sm au-save", type: "button", onclick: guard(async () => {
      err.hidden = true; save.disabled = true; save.textContent = tr("au.saving");
      try { const out = { id: f.id, runner: f.runner, name: f.name, cwd: f.cwd, agent: f.agent, model: f.model, effort: f.effort, prompt: f.prompt, mode: f.mode, trigger: f.trigger, limits: f.limits, enabled: f.enabled };
        if (f.kind !== "agent") { out.kind = f.kind; for (const k of ["agent", "model", "effort", "prompt", "mode"]) delete out[k]; if (f.kind === "command") out.command = f.command; else out.tool = f.tool; }
        if (!f.id) delete out.id; if (f.trigger.type === "github") { if (!f.trigger.branch) delete f.trigger.branch; }
        delete out.on_failure;
        if (f.kind !== "agent" && f.of && rinfo.followup) { out.on_failure = { agent: f.of.agent, mode: f.of.mode, prompt: f.of.prompt }; if (f.of.model) out.on_failure.model = f.of.model; if (f.of.effort) out.on_failure.effort = f.of.effort; }
        const ghAct = effMode() === "act" && f.trigger.type === "github", ofAct = !!(out.on_failure && out.on_failure.mode === "act");
        if (ghAct || ofAct) {   // an act follow-up asks on every trigger (#165)
          const text = [ghAct || (ofAct && f.trigger.type === "github") ? tr("au.act.t") : "", ofAct ? tr("au.ofact.t") : ""].filter(Boolean).join(" ");
          if (!await confirmSheet({ title: tr("au.act.q"), text, ok: tr("au.act.ok") })) return;
          out.confirm_act = true; }
        const a = await api("/api/automations", out); if (!remote) store.set("cwd", a.cwd); toast(tr("au.saved")); AU.edit = null; await load(); go("list");
      } catch (e) { err.textContent = e.message; err.hidden = false; } finally { save.disabled = false; save.textContent = tr("au.save"); } }) }, tr("au.save"));
    const rowKind = field(tr("au.kind"), kindSel), rowAgent = field(tr("au.agent"), el("div", { class: "au-row" }, agm.el, mdm.el, efm.el)),
      rowMode = field(tr("au.mode"), modeSeg, modeNote), rowPrompt = field(tr("au.prompt"), prompt),
      rowCmd = field(tr("au.cmd"), cmd, el("p", { class: "au-hint" }, tr("au.cmd.h"))), rowTool = field(tr("au.tool"), el("div", { class: "au-row" }, toolMenu.el, toolBadge), toolNote),
      rowFixed = field(tr("au.mode"), fixedNote);
    rowKind.hidden = kinds.length < 2;
    syncAgent(); syncKind(); syncOf(); paintKind(); paintTrig();
    return [pgHead(isNew ? tr("au.new") : f.name || tr("au.edit"), null, back),
      el("div", { class: "au-form" },
        rel ? field(tr("au.runner"), rel) : null, rowKind, field(tr("au.name"), name), field(tr("folder"), fold.el), rowAgent, rowMode, rowTool, rowFixed, field(tr("au.trigger"), kindSeg, trigBox),
        field(tr("au.limits"), el("div", { class: "au-row" }, el("label", { class: "au-inl" }, tr("au.perday"), perday), missed.el)),
        rowPrompt, rowCmd, rowOf, err, el("div", { class: "au-foot" }, save, el("button", { class: "btn-ghost btn-sm", type: "button", onclick: () => go("list") }, tr("cancel"))))];
  }

  function paint() {
    if (dead) return;
    const k = JSON.stringify([AU.view, AU.view === "list" || AU.view === "templates" ? [AU.list, AU.tpl, AU.open, AU.f, AU.prev, AU.open && (cache && cache.terminals || []).map(t => t.name)] : AU.view === "history" ? [AU.hist && AU.hist.id, AU.runs, (cache && cache.terminals || []).map(t => t.name)] : AU.edit && [AU.edit.id || "n", AU.edit.runner, AU.rv]]);
    if (k === key) return; key = k;
    if (AU.view === "edit") { body.replaceChildren(...paintEdit()); return; }
    body.replaceChildren(...(AU.view === "history" ? paintHistory() : AU.view === "templates" ? paintTemplates() : paintList()));
  }
  loadTpl().then(() => { key = ""; paint(); });
  load().then(() => { key = ""; paint(); });
  paint();
  return { tick: async () => { if (document.hidden) return; const n = Date.now();
    if (AU.view !== "edit" && n - AU.t > 4000) { AU.t = n; await load(); if (AU.view === "history") await loadRuns(); if (AU.view === "list") { await loadPrev(); key = ""; } }
    if (AU.view === "history" && !AU.runs) await loadRuns();
    paint(); }, destroy() { dead = true; } };
}

/* Settings → Runners: servers (other adrar instances) that run automations. The token is typed here once and never comes back. */
function auRunnersSection() {
  const box = el("div", { class: "rn-sec" }), list = el("div", { class: "rn-list" });
  let rows = null;
  const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };
  const load = async () => { try { rows = (await api("/api/runners")).runners; } catch (e) { rows = rows || []; } paint(); };
  const result = (el0, r) => el0.replaceChildren(el("b", {}, tr("rn.ok", { v: r.version })), el("span", {}, tr("rn.agents", { a: r.agents.join(", ") || "–" })),
    el("span", {}, tr("rn.autos", { n: r.automations })), el("span", {}, tr("rn.gh", { s: tr(r.github ? "rn.on" : "rn.off") }) + " · " + tr("rn.eng", { s: tr(r.engine ? "rn.on" : "rn.off") })));
  const plainHttp = u => { try { const x = new URL(u); return x.protocol === "http:" && !(x.hostname === "localhost" || x.hostname === "[::1]" || /^127\./.test(x.hostname)); } catch (e) { return false; } };
  function form(cur) {
    const out = el("div", { class: "rn-res", role: "status", "aria-live": "polite" });
    const mk = (type, ph, v, label, extra) => el("input", Object.assign({ class: "au-in", type, placeholder: ph, value: v || "", autocomplete: "off", spellcheck: "false", "aria-label": label }, extra || {}));
    const name = mk("text", tr("rn.name.ph"), cur && cur.name, tr("rn.name"), { maxlength: "40" }), url = mk("url", tr("rn.url.ph"), cur && cur.url, tr("rn.url"), { maxlength: "300" });
    const tok = mk("password", cur ? tr("rn.token.keep") : tr("rn.token.ph"), "", tr("rn.token"), { autocomplete: "new-password" });
    const body = () => ({ name: name.value, url: url.value, token: tok.value || undefined });
    const fld = (l, i) => el("div", { class: "au-f rn-f" }, el("label", { class: "au-fl" }, l), el("div", { class: "au-fc" }, i));
    const test = el("button", { class: "k-btn k-gray k-press rn-test", type: "button", onclick: async () => { out.className = "rn-res"; out.textContent = tr("rn.testing");
      try { result(out, await api("/api/runners/test", Object.assign(cur ? { id: cur.id } : {}, body()))); out.classList.add("ok"); }
      catch (e) { out.className = "rn-res bad"; out.textContent = e.message; } } }, tr("rn.test"));
    const save = el("button", { class: "k-btn k-lg k-press rn-save", type: "button", onclick: guard(async () => { await api("/api/runners", Object.assign(cur ? { id: cur.id } : {}, body()));
      toast(tr("rn.saved")); s.close(); AU.t = 0; await load(); }) }, tr("rn.save"));
    const warn = el("p", { class: "rn-warn", hidden: "" }, tr("rn.http"));
    const upd = () => { warn.hidden = !plainHttp(url.value.trim()); }; url.addEventListener("input", upd); upd();
    const s = K.sheet({ title: tr(cur ? "rn.edit" : "rn.add"), detents: ["large"], content: el("div", { class: "rn-form" }, fld(tr("rn.name"), name), fld(tr("rn.url"), url), warn, fld(tr("rn.token"), tok), test, out, save) });
    return s;
  }
  const remove = guard(async r => { if (!await confirmSheet({ title: tr("rn.rm.q"), text: tr("rn.rm.t", { n: r.name }), ok: tr("rn.remove") })) return;
    await api("/api/runners/delete", { id: r.id }); toast(tr("rn.removed")); AU.t = 0; await load(); });
  function paint() {
    list.replaceChildren(...(rows || []).map(r => el("div", { class: "rn-row", "data-runner": r.id },
      el("div", { class: "rn-i" }, el("b", {}, r.name), el("span", { class: "rn-u" }, r.url), plainHttp(r.url) ? el("span", { class: "rn-warn" }, tr("rn.http")) : null), K.chip(tr("rn.status." + r.status), { tone: r.status === "offline" ? "warn" : undefined }),
      el("button", { class: "btn-ghost btn-sm rn-ed", type: "button", onclick: () => form(r) }, tr("rn.edit")),
      el("button", { class: "btn-ghost btn-sm rn-rm", type: "button", "aria-label": tr("rn.remove") + " " + r.name, onclick: () => remove(r) }, tr("rn.remove")))));
    if (rows && !rows.length) list.append(el("p", { class: "rn-none" }, tr("rn.none")));
  }
  box.append(el("div", { class: "k-sec" }, el("span", {}, tr("rn.title"))), el("p", { class: "rn-sub" }, tr("rn.sub")), list,
    el("button", { class: "btn-ghost btn-sm rn-addb", type: "button", onclick: () => form(null) }, tr("rn.add")));
  load();
  return box;
}
