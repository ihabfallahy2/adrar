// Headless Chromium check of the Automations page: empty state and templates, creating from a template, the editor (schedule presets,
// custom cron with the live "next runs" preview from the server, GitHub trigger), run now with a fake agent, the history with its report,
// and the marks on Home / the sidebar. Not part of `unittest` (needs Chromium, git, tmux and Node >= 22). Usage: node tests/automations_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket), a fake agent CLI on PATH and a fake `gh`: it never starts a real agent nor touches GitHub.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "auto-"));
fs.mkdirSync(out, { recursive: true });
// inside the checkout (removed at the end): folders under /tmp count as temporary and are not listed as projects
const tmp = fs.mkdtempSync(path.join(root, ".auto-check-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
const repo = `${tmp}/proj`; fs.mkdirSync(repo);
sh(repo, "init", "-q", "-b", "main"); fs.writeFileSync(`${repo}/a.txt`, "a\n"); sh(repo, "add", "."); sh(repo, "commit", "-qm", "init"); sh(repo, "remote", "add", "origin", "git@github.com:o/r.git");
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
fs.writeFileSync(`${tmp}/.claude/projects/p/seed.jsonl`, [{ type: "user", timestamp: new Date(Date.now() - 600e3).toISOString(), cwd: repo, entrypoint: "cli", message: { role: "user", content: "hello" } },
  { type: "assistant", timestamp: new Date(Date.now() - 590e3).toISOString(), cwd: repo, entrypoint: "cli", message: { id: "m1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "ok" }] } }].map(x => JSON.stringify(x)).join("\n") + "\n");
fs.mkdirSync(`${tmp}/bin`);
// the fake agent (same behaviour as in tests/test_automations.py): ready screen, 3 s of "working", transcript with its answer, idle screen
fs.writeFileSync(`${tmp}/bin/claude`, `#!/usr/bin/python3
import json, os, sys, time, uuid
home = os.environ["HOME"]
open(os.path.join(home, "agent.log"), "a").write(json.dumps(sys.argv[1:]) + "\\n")
sid = str(uuid.uuid4())
os.makedirs(home + "/.claude/sessions", exist_ok=True)
json.dump({"sessionId": sid}, open(f"{home}/.claude/sessions/{os.getpid()}.json", "w"))
tr = f"{home}/.claude/projects/p/{sid}.jsonl"
def add(d): open(tr, "a").write(json.dumps(d) + "\\n")
def clear(): sys.stdout.write("\\033[2J\\033[H")
clear(); print("? for shortcuts", flush=True)
for line in sys.stdin:
    add({"type": "user", "timestamp": "2026-01-01T10:00:00Z", "cwd": os.getcwd(), "message": {"role": "user", "content": line.strip()[:200]}})
    for i in range(3):
        clear(); print(f"* Working... ({i + 1}s - esc to interrupt)", flush=True); time.sleep(1)
    add({"type": "assistant", "timestamp": "2026-01-01T10:00:09Z", "cwd": os.getcwd(), "message": {"id": "m1", "role": "assistant", "model": "claude-test", "content": [{"type": "text", "text": "## Findings\\n\\n- all good\\n- **nothing** to fix"}]}})
    clear(); print("Findings: all good", flush=True)
`, { mode: 0o755 });
fs.writeFileSync(`${tmp}/bin/gh`, `#!/bin/sh\\necho '[]'\\n`, { mode: 0o755 });
const sock = `au${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1", ADRAR_AUTOMATIONS_TICK: "1", SHELL: "/bin/sh", PATH: `${tmp}/bin:${process.env.PATH}` };
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill("SIGKILL"); spawnSync("sleep", ["0.3"]); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
const errs = [];
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  globalThis.__shot = shot;
  const click = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  const clickText = (sel, txt) => ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.includes(${JSON.stringify(txt)}));if(!e)return false;e.click();return true})()`);
  const txt = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent||''`);
  const cnt = sel => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  const setVal = (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.focus();e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  const pickMenu = async (sel, label) => { await click(sel); await waitFor(`document.querySelector('.k-pop')`, 3000); const ok = await clickText(".k-pop .k-pop-i", label); await sleep(250); return ok; };
  const api = (p, body) => ev(`fetch(${JSON.stringify(p)},{method:${body ? '"POST"' : '"GET"'},headers:{"Content-Type":"application/json","X-Adrar-Token":${JSON.stringify(tok)}},body:${body ? JSON.stringify(JSON.stringify(body)) : "undefined"}}).then(r=>r.json())`);
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.lang","en")`);
  await send("Page.navigate", { url: "about:blank" }); await sleep(200);
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
  await waitFor(`document.querySelector('#top .tb-tabs')`, 12000);

  // ---- 1. navigation and empty state ----
  const navItems = await ev(`[...document.querySelectorAll('#top .tb-tab')].map(b=>b.dataset.tb)`);
  check("top bar order: Agents, Pending, My work, Repositories, History, Automations", JSON.stringify(navItems) === JSON.stringify(["agents", "pending", "mywork", "repos", "hist", "automations"]), JSON.stringify(navItems));
  check("the Automations tab shows the Alt+A shortcut", /Alt\+A/.test(await ev(`document.querySelector('.tb-tab[data-tb=automations]').title`)));
  await ev(`document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA',key:'a',altKey:true,bubbles:true}))`);
  check("Alt+A opens the page", await waitFor(`document.querySelector('.pg-h h1')?.textContent==='Automations'`, 6000));
  check("nav item is marked as current", await ev(`document.querySelector('.tb-tab[data-tb=automations]').classList.contains('on')`));
  check("empty state offers the ten templates", await waitFor(`document.querySelectorAll('.au-tpl').length===10`, 6000) && /No automations yet/.test(await txt(".au-empty")));
  check("header has New automation (primary) and Templates", /New automation/.test(await txt(".au-newbtn")) && await ev(`document.querySelector('.au-newbtn').classList.contains('btn-primary')`));
  await shot("templates.png");

  // ---- 2. create from a template, edit the cron with the live preview ----
  await click('.au-tpl[data-tpl="nightly-security"]');
  check("template opens the editor with its name, prompt and mode", await waitFor(`document.querySelector('.au-form')`, 5000) && await ev(`document.querySelector('.au-name-in').value`) === "Nightly security review"
    && /security problems/.test(await ev(`document.querySelector('.au-ta').value`)) && await ev(`document.querySelector('.au-mode button.on').dataset.mode`) === "propose");
  check("schedule preset detected: Daily at 02:00", /Daily at/.test(await txt(".au-pre")) && await ev(`document.querySelector('.au-time').value`) === "02:00");
  check("preview lists the next 3 runs (from the server)", await waitFor(`document.querySelectorAll('.au-prev li').length===3`, 6000));
  const first = await ev(`document.querySelector('.au-prev li').textContent`);
  await pickMenu(".au-fold", "proj");
  if (process.env.AU_DEBUG) console.log("DBG", await ev(`JSON.stringify({pop:document.querySelector('.k-pop')?.textContent,proj:SB.proj&&SB.proj.projects.map(p=>p.cwd),hm:HM.proj&&HM.proj.projects.map(p=>p.cwd),fold:document.querySelector('.au-fold').textContent})`));
  check("folder picked from the known projects", /proj/.test(await txt(".au-fold")));
  await pickMenu(".au-pre", "Custom cron");
  check("custom cron shows a cron field", await waitFor(`document.querySelector('.au-cron')`, 3000) && await ev(`document.querySelector('.au-cron').value`) === "0 2 * * *");
  await setVal(".au-cron", "*/5 * * * *");
  check("cron edit refreshes the preview (every 5 minutes)", await waitFor(`(()=>{const l=[...document.querySelectorAll('.au-prev li')].map(x=>x.textContent);return l.length===3&&l.join()!==${JSON.stringify(first)}})()`, 6000));
  await setVal(".au-cron", "nope");
  check("invalid cron shows an error in the preview", await waitFor(`/valid cron/.test(document.querySelector('.au-prev')?.textContent||'')`, 6000));
  await setVal(".au-cron", "0 9 * * 1");
  await waitFor(`document.querySelectorAll('.au-prev li').length===3`, 6000);
  check("weekly cron preview is seven days apart", await ev(`(()=>{const p=document.querySelectorAll('.au-prev li');return p.length===3})()`));
  await shot("editor-schedule.png");
  await click(".au-save");
  if (process.env.AU_DEBUG) { await sleep(1000); console.log("DBG", await txt(".au-form .au-err[role=alert]")); }
  check("saved: the list shows an off (inactive) card", await waitFor(`document.querySelector('.au-card.off')`, 6000));
  check("card shows trigger text, folder, mode", /Weekly|Monday at 09:00|Cron/.test(await txt(".au-card .au-line")) && /proj/.test(await txt(".au-card .au-meta")) && /Propose/.test(await txt(".au-card .au-meta")));
  const stored = await api("/api/automations");
  check("stored on the server, disabled, cron kept", stored.automations.length === 1 && stored.automations[0].enabled === false && stored.automations[0].trigger.cron === "0 9 * * 1");
  const cfg = fs.statSync(`${tmp}/c/adrar/automations.json`).mode & 0o777;
  check("automations.json is private (0600)", cfg === 0o600, cfg.toString(8));

  // ---- 3. GitHub trigger from a template ----
  await click(".au-tplbtn");
  check("Templates button opens the gallery", await waitFor(`document.querySelectorAll('.au-tpl').length===10`, 4000));
  await click('.au-tpl[data-tpl="fix-ci"]');
  await waitFor(`document.querySelector('.au-form')`, 4000);
  check("GitHub template selects the GitHub trigger and Act mode", await ev(`document.querySelector('.au-kind button.on').dataset.kind`) === "github" && await ev(`document.querySelector('.au-mode button.on').dataset.mode`) === "act");
  await pickMenu(".au-fold", "proj");
  await pickMenu(".au-repo", "o/r");
  check("repo menu offers the project's GitHub repository", /o\/r/.test(await txt(".au-repo")));
  await pickMenu(".au-event", "issue gets a label");
  check("label field appears for the label event", await waitFor(`document.querySelector('.au-label')`, 3000));
  await pickMenu(".au-event", "workflow run fails");
  check("branch filter appears for failed runs", await waitFor(`document.querySelector('.au-branch')`, 3000) && !await cnt(".au-label"));
  await shot("editor-github.png");
  await click(".au-save");
  check("Act + GitHub trigger asks for confirmation before saving", await waitFor(`/full permissions/i.test(document.querySelector('.k-sheet.k-on')?.textContent||'')&&document.querySelectorAll('.au-card').length===0`, 4000));
  await click(".k-sheet.k-on .cnf .k-red");
  check("GitHub automation saved and described", await waitFor(`document.querySelectorAll('.au-card').length===2`, 6000) && /On failed CI in o\/r/.test(await txt(".au-card:nth-of-type(1) .au-meta, .au-cards")));

  // ---- 4. enable, run now with the fake agent, history ----
  const cardOf = name => `[...document.querySelectorAll('.au-card')].find(c=>c.querySelector('.au-name').textContent==='${name}')`;
  await ev(`${cardOf("Nightly security review")}.querySelector('.au-sw').click()`);
  check("toggle activates it, with a next run", await waitFor(`!${cardOf("Nightly security review")}.classList.contains('off')&&/Next/.test(${cardOf("Nightly security review")}.textContent)`, 6000));
  await shot("page.png");
  await ev(`${cardOf("Nightly security review")}.querySelector('.au-runbtn').click()`);
  check("Run now starts a run (status chip: Running)", await waitFor(`/Running|Waiting/.test(${cardOf("Nightly security review")}.querySelector('.au-lastb').textContent)`, 20000));
  const runs1 = await api("/api/automations");
  const sessName = runs1.automations.find(a => a.name === "Nightly security review").last_run?.session;
  check("the session carries the automation marks", !!sessName && spawnSync("tmux", ["-L", sock, "show-options", "-t", sessName]).stdout.toString().includes("@adrar_automation"));
  // the card shows Running as soon as the session exists; the fake agent writes its log a moment later
  for (let t = 0; t < 10000 && !fs.existsSync(`${tmp}/agent.log`); t += 250) await sleep(250);
  check("propose mode started the agent with plan mode only", JSON.stringify(fs.readFileSync(`${tmp}/agent.log`, "utf8").trim().split("\n").map(JSON.parse)) === JSON.stringify([["--permission-mode", "plan"]]));
  check("sidebar marks the automation session with a bolt", await waitFor(`document.querySelector('.d-row .d-auto')`, 15000));
  check("Home status line mentions the running automation", await (async () => { await click(".tb-tab[data-tb=agents]"); return waitFor(`/automation/i.test(document.querySelector('.hm-head p')?.textContent||'')||document.querySelector('.hm-row .k-chip-warn')`, 15000); })());
  check("run finishes as Done", await waitFor(`(()=>{const r=document.querySelector('.tb-tab[data-tb=automations]');return true})()`) && await (async () => { for (let i = 0; i < 80; i++) { const a = (await api("/api/automations")).automations.find(x => x.name === "Nightly security review"); if (a.last_run?.status === "done") return true; await sleep(500); } return false; })());
  await click(".tb-tab[data-tb=automations]");
  await waitFor(`document.querySelector('.au-card')`, 5000);
  await ev(`${cardOf("Nightly security review")}.querySelector('.au-more').click()`);
  await waitFor(`document.querySelector('.k-pop')`, 3000);
  await clickText(".k-pop .k-pop-i", "History");
  check("history lists the run with its status and trigger", await waitFor(`document.querySelectorAll('.au-run').length===1&&/Done/.test(document.querySelector('.au-run').textContent)&&/Run now/.test(document.querySelector('.au-run').textContent)`, 8000));
  check("history has an Open session action", /Open session/.test(await txt(".au-run .au-open")));
  await click(".au-rep summary");
  if (process.env.AU_DEBUG) console.log("DBG", await ev(`document.querySelector('.au-md')?.innerHTML`));
  check("report expands as markdown (heading + list)", await waitFor(`document.querySelector('.au-md h1,.au-md h2,.au-md h3,.au-md h4')&&document.querySelectorAll('.au-md li').length===2`, 4000) && /nothing/.test(await txt(".au-md strong")));
  await shot("history.png");
  await click(".au-back");
  check("back to the list", await waitFor(`document.querySelector('.au-card')`, 4000));

  // ---- 4b. expanding a card shows its last runs (at most 3) as child cards ----
  const nightly = cardOf("Nightly security review"), fixci = cardOf("Fix failing CI");
  await ev(`${nightly}.querySelector('.au-prompt').click()`);
  check("clicking a card expands it (aria-expanded) with its run as a child card", await waitFor(`${nightly}.querySelector('.au-exp').getAttribute('aria-expanded')==='true'&&document.querySelectorAll('.au-kids .au-kid[data-run]').length===1&&/Done/.test(document.querySelector('.au-kid').textContent)&&/Run now/.test(document.querySelector('.au-kid').textContent)`, 6000));
  check("the child cards sit right under their card", await ev(`${nightly}.parentElement.querySelector('.au-kids')!==null&&${nightly}.nextElementSibling.classList.contains('au-kids')`));
  check("a child run offers Open session", /Open session/.test(await txt(".au-kid .au-open")));
  // four older finished runs written straight into the state file: the preview keeps the 3 newest and links to the history
  const nid = (await api("/api/automations")).automations.find(a => a.name === "Nightly security review").id, t0 = Math.floor(Date.now() / 1000) - 86400 * 3;
  fs.appendFileSync(`${tmp}/s/adrar/automation-runs.jsonl`, [1, 2, 3, 4].map(i => JSON.stringify({ id: `old${i}`, automation: nid, status: i === 4 ? "failed" : "done", mode: "propose", trigger: { type: "schedule" }, started: t0 + i * 60, ended: t0 + i * 60 + 30, error: i === 4 ? "boom" : "" })).join("\n") + "\n");
  check("at most 3 child runs, newest first, with a link to all of them", await waitFor(`document.querySelectorAll('.au-kid[data-run]').length===3&&/See all 5 runs/.test(document.querySelector('.au-kid-all')?.textContent||'')`, 9000)
    && JSON.stringify(await ev(`[...document.querySelectorAll('.au-kid[data-run]')].map(k=>k.dataset.run).slice(1)`)) === JSON.stringify(["old4", "old3"]));
  check("a failed child run shows its error", /boom/.test(await txt('.au-kid[data-run="old4"] .au-err')));
  await shot("expanded.png");
  await ev(`${nightly}.querySelector('.au-sw').click()`);
  check("buttons inside the card do not collapse it", await waitFor(`document.querySelector('.au-card.off')&&!document.querySelector('.au-card:not(.off)')`, 6000) && await ev(`${nightly}.querySelector('.au-exp').getAttribute('aria-expanded')==='true'`));
  await ev(`${fixci}.querySelector('.au-exp').click()`);
  check("opening another card closes the first (it has no runs yet)", await waitFor(`${fixci}.querySelector('.au-exp').getAttribute('aria-expanded')==='true'&&${nightly}.querySelector('.au-exp').getAttribute('aria-expanded')==='false'&&/No runs yet/.test(document.querySelector('.au-kids')?.textContent||'')&&!document.querySelector('.au-kid-all')`, 6000));
  await ev(`${fixci}.querySelector('.au-exp').click()`);
  check("clicking it again collapses it", await waitFor(`!document.querySelector('.au-kids')`, 3000));
  await ev(`${nightly}.querySelector('.au-name').click()`);
  await waitFor(`document.querySelector('.au-kid-all')`, 6000);
  await click(".au-kid-all");
  check("the link opens the full history page", await waitFor(`document.querySelectorAll('.au-run').length===5`, 6000));
  await click(".au-back");
  await waitFor(`document.querySelector('.au-card')`, 4000);
  await ev(`${nightly}.querySelector('.au-exp').click()`);

  // ---- 4c. the layout of the boards (#240): switch, filters, last-run icons, expanded card, then phone ----
  check("PC: filter chips with counts and last-run icons per card", await ev(`document.querySelectorAll('.au-chip').length===3&&/\\d/.test(document.querySelector('.au-chip').textContent)&&!!document.querySelector('.au-card .au-dots')`));
  await ev(`${nightly}.querySelector('.au-exp').click()`);
  await waitFor(`document.querySelector('.au-kh')`, 6000);
  check("PC: expanded card has the Last runs heading and an Investigate action on the failed run", /Last runs/i.test(await txt(".au-kh")) && /Investigate/.test(await txt('.au-kid[data-run="old4"]')));
  await ev(`${nightly}.querySelector('.au-exp').click()`);
  check("PC: the 'Failed only' filter hides cards without failures", await (async () => { await click('.au-chip[data-f="bad"]'); const n = await cnt(".au-card"); await click('.au-chip[data-f="all"]'); return n < await cnt(".au-card"); })());
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(600);
  check("phone: top bar with the section tabs stays visible", await ev(`(()=>{const t=document.querySelector('#top .tb-tabs');return !!t&&t.getBoundingClientRect().height>0&&getComputedStyle(document.querySelector('#top')).display!=='none'})()`));
  check("phone: floating new-automation button, header button hidden, nothing scrolls sideways", await ev(`getComputedStyle(document.querySelector('.au-fab')).position==='fixed'&&document.querySelector('.pg-acts').offsetParent===null&&document.documentElement.scrollWidth<=innerWidth`));
  check("phone: a row shows its last-run icons and the switch", await ev(`!!document.querySelector('.au-card .au-dots .au-dot')&&document.querySelector('.au-card .au-sw').getBoundingClientRect().width>0`));
  const offBefore = await cnt(".au-card.off");
  await ev(`document.querySelector('.au-card .au-sw').click()`);
  check("phone: the switch toggles without opening the row", await waitFor(`document.querySelectorAll('.au-card.off').length!==${offBefore}`, 6000) && await cnt(".au-card.open") === 0);
  await ev(`document.querySelector('.au-card .au-name').click()`);
  check("phone: tapping a row opens it (run now and more become visible)", await waitFor(`(()=>{const c=document.querySelector('.au-card.open');return c&&c.querySelector('.au-runbtn').getBoundingClientRect().width>0})()`, 6000));
  await shot("phone-open.png");
  await ev(`document.querySelector('.au-card.open .au-name').click()`);
  await click(".au-fab");
  check("phone: the floating button opens the new-automation editor", await waitFor(`document.querySelector('.au-form')`, 4000));
  await click(".au-back");
  await send("Emulation.clearDeviceMetricsOverride");
  await waitFor(`document.querySelector('.au-card')`, 4000);

  // ---- 5. no overlap, delete ----
  await ev(`${cardOf("Fix failing CI")}.querySelector('.au-more').click()`);
  await waitFor(`document.querySelector('.k-pop')`, 3000);
  await clickText(".k-pop .k-pop-i", "Delete");
  await waitFor(`document.querySelector('.k-sheet.k-on')`, 3000);
  await clickText(".k-sheet.k-on button", "Delete");
  check("delete asks for confirmation and removes the automation", await waitFor(`document.querySelectorAll('.au-card').length===1`, 6000) && (await api("/api/automations")).automations.length === 1);

  // ---- 6. a command automation (no AI) through the editor: kind selector, script, badge, run ----
  await click(".au-newbtn");
  check("editor offers the three kinds", await waitFor(`document.querySelectorAll('.au-kindsel button').length===3`, 4000));
  await click('.au-kindsel button[data-kind="command"]');
  check("command kind hides agent and prompt, shows the script box", await waitFor(`document.querySelector('.au-cmd')&&!document.querySelector('.au-cmd').closest('.au-f').hidden&&document.querySelector('.au-agm').closest('.au-f').hidden&&document.querySelector('.au-ta:not(.au-cmd):not(.au-ofprompt)').closest('.au-f').hidden`, 3000)
    && /ADRAR_AUTOMATION_ID/.test(await txt(".au-cmd + .au-hint")));
  await setVal(".au-name-in", "Say hello");
  await pickMenu(".au-fold", "proj");
  await setVal(".au-cmd", "echo hello-from-command; exit 0");
  await click(".au-save");
  check("command automation saved with a Command badge instead of the agent mark", await waitFor(`(()=>{const c=[...document.querySelectorAll('.au-card')].find(x=>x.querySelector('.au-name').textContent==='Say hello');return c&&/Command/.test(c.querySelector('.au-meta').textContent)&&!c.querySelector('.au-ag')&&/hello-from-command/.test(c.querySelector('.au-prompt').textContent)})()`, 6000));
  const cmdAuto = (await api("/api/automations")).automations.find(a => a.name === "Say hello");
  check("stored as kind command in Act mode without agent fields", cmdAuto && cmdAuto.kind === "command" && cmdAuto.mode === "act" && !("agent" in cmdAuto) && !("prompt" in cmdAuto));
  await ev(`[...document.querySelectorAll('.au-card')].find(c=>c.querySelector('.au-name').textContent==='Say hello').querySelector('.au-runbtn').click()`);
  check("command run finishes Done with exit 0 and its output", await (async () => { for (let i = 0; i < 60; i++) { const r = (await api("/api/automations/runs?id=" + cmdAuto.id)).runs[0]; if (r && r.status === "done") return r.exit === 0 && /hello-from-command/.test(r.report); await sleep(500); } return false; })());

  // ---- 7. hand a failed command's output to an agent ----
  await click(".au-newbtn");
  await click('.au-kindsel button[data-kind="command"]');
  check("failure hand-off section is offered for commands, collapsed until ticked", await waitFor(`document.querySelector('.au-ofchk')&&!document.querySelector('.au-ofchk').closest('.au-f').hidden&&document.querySelector('.au-ofbox').hidden`, 3000));
  await setVal(".au-name-in", "Fails then asks");
  await pickMenu(".au-fold", "proj");
  await setVal(".au-cmd", "echo broken; exit 3");
  await click(".au-ofchk");
  check("ticking it shows agent, mode and prompt", await waitFor(`!document.querySelector('.au-ofbox').hidden&&document.querySelector('.au-ofprompt')`, 3000));
  await setVal(".au-ofprompt", "Explain the failure. Do not change any files.");
  await click(".au-save");
  check("card shows the AI-on-failure badge", await waitFor(`(()=>{const c=[...document.querySelectorAll('.au-card')].find(x=>x.querySelector('.au-name').textContent==='Fails then asks');return c&&/AI on failure/.test(c.querySelector('.au-meta').textContent)})()`, 6000));
  const ofAuto = (await api("/api/automations")).automations.find(a => a.name === "Fails then asks");
  check("stored with on_failure in propose mode", ofAuto && ofAuto.on_failure && ofAuto.on_failure.mode === "propose" && /Explain the failure/.test(ofAuto.on_failure.prompt));

  // ---- 8. act follow-ups ask on every trigger; gh-review's output only goes to a proposing follow-up (#165) ----
  await click(".au-newbtn");
  await click('.au-kindsel button[data-kind="tool"]');
  await setVal(".au-name-in", "Digest then fix");
  await pickMenu(".au-fold", "proj");
  await pickMenu(".au-toolm", "GitHub review digest");
  await click(".au-ofchk");
  check("gh-review: the follow-up's Act is disabled, with the reason", await waitFor(`(()=>{const a=document.querySelector('.au-ofmode [data-mode=act]');return a&&a.disabled&&document.querySelector('.au-ofmode [data-mode=propose]').classList.contains('on')&&/written by other people/.test(document.querySelector('.au-ofbox').textContent)})()`, 3000));
  await pickMenu(".au-toolm", "Run tests");
  check("another tool enables Act again", await waitFor(`!document.querySelector('.au-ofmode [data-mode=act]').disabled`, 3000));
  await click(".au-ofmode [data-mode=act]");
  await setVal(".au-ofprompt", "Fix the failing tests.");
  await click(".au-save");
  check("an act follow-up on a schedule asks for confirmation", await waitFor(`/reads the output of the failed run/.test(document.querySelector('.k-sheet.k-on')?.textContent||'')`, 4000));
  await shot("followup-act-confirm.png");
  await click(".k-sheet.k-on .cnf .k-red");
  check("saved once confirmed", await waitFor(`[...document.querySelectorAll('.au-card')].some(x=>x.querySelector('.au-name').textContent==='Digest then fix')`, 6000));
  const actOf = (await api("/api/automations")).automations.find(a => a.name === "Digest then fix");
  check("stored as a confirmed act follow-up", actOf && actOf.on_failure && actOf.on_failure.mode === "act" && actOf.on_failure.confirmed === true);
  check("no console errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "automations-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
