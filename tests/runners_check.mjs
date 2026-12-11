// Headless Chromium check of remote runners: Settings -> Runners (add, test), runner chip / filter / editor menu on the Automations page,
// a remote automation created, run and listed through a second loopback instance, and the offline banner. The expected 502 of the wrong-token test is ignored.
// Not part of `unittest` (needs Chromium, git, tmux and Node >= 22). Usage: node tests/runners_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket), a fake agent CLI on PATH and a fake `gh`: it never starts a real agent nor touches GitHub.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "runners-"));
fs.mkdirSync(out, { recursive: true });
// inside the checkout (removed at the end): folders under /tmp count as temporary and are not listed as projects
const tmp = fs.mkdtempSync(path.join(root, ".runners-check-"));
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
// the runner: a second instance on loopback with its own HOME / config / state / tmux socket and port
const bhome = `${tmp}/bhome`; fs.mkdirSync(`${bhome}/.claude/projects/p`, { recursive: true });
fs.copyFileSync(`${tmp}/.claude/projects/p/seed.jsonl`, `${bhome}/.claude/projects/p/seed.jsonl`);
const portB = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sockB = `rb${process.pid}`;
const envB = { ...env, HOME: bhome, XDG_CONFIG_HOME: `${bhome}/c`, XDG_STATE_HOME: `${bhome}/s`, ADRAR_TMUX_SOCKET: sockB };
const srvB = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(portB)], { env: envB, stdio: "ignore" });
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill("SIGKILL"); try { srvB.kill("SIGKILL"); } catch {} spawnSync("sleep", ["0.3"]); spawnSync("tmux", ["-L", sock, "kill-server"]); spawnSync("tmux", ["-L", sockB, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
const errs = [];
try {
  let tok = "", tokB = "";
  for (let i = 0; i < 50 && !(tok && tokB); i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); tokB = fs.readFileSync(`${bhome}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon|api\/runners\/test/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  globalThis.__shot = shot;
  const click = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  const clickText = (sel, txt) => ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.includes(${JSON.stringify(txt)}));if(!e)return false;e.click();return true})()`);
  const txt = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent||''`);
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

  // ---- 1. Settings -> Runners ----
  await click(".tb-gear"); await waitFor(`document.querySelector('.st-cat[data-cat=automations]')`, 6000); await click(".st-cat[data-cat=automations]");
  check("settings has a Runners section with the empty state", await waitFor(`document.querySelector('.rn-sec')`, 4000) && await waitFor(`/No runners yet/.test(document.querySelector('.rn-list')?.textContent||'')`, 4000));
  await click(".rn-addb");
  check("add dialog opens with name, URL and a password token field", await waitFor(`document.querySelector('.rn-form')`, 3000) && await ev(`document.querySelectorAll('.rn-form input').length===3&&document.querySelector('.rn-form input[type=password]')!==null`));
  await ev(`(()=>{const i=document.querySelectorAll('.rn-form input');const set=(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};set(i[0],'Home server');set(i[1],'http://127.0.0.1:${portB}');set(i[2],'wrong-token')})()`);
  check("no http warning for a loopback address", await ev(`document.querySelector('.rn-form .rn-warn').hidden===true`));
  await ev(`(()=>{const e=document.querySelectorAll('.rn-form input')[1];e.value='http://box.example.ts.net:8790';e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  check("a warning shows for http on a non-loopback host", await ev(`document.querySelector('.rn-form .rn-warn').hidden===false&&/unencrypted/.test(document.querySelector('.rn-form .rn-warn').textContent)`));
  await ev(`(()=>{const e=document.querySelectorAll('.rn-form input')[1];e.value='http://127.0.0.1:${portB}';e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await click(".rn-test");
  check("a wrong token shows an error, without the token", await waitFor(`/rejected/.test(document.querySelector('.rn-res.bad')?.textContent||'')`, 12000) && !/wrong-token/.test(await txt(".rn-res")));
  await ev(`(()=>{const e=document.querySelectorAll('.rn-form input')[2];e.value=${JSON.stringify(tokB)};e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await click(".rn-test");
  check("test connection shows version and agents", await waitFor(`/Connected: version/.test(document.querySelector('.rn-res.ok')?.textContent||'')&&/claude/.test(document.querySelector('.rn-res.ok')?.textContent||'')`, 12000));
  await shot("add-runner.png");
  await click(".rn-save");
  check("saved runner appears in the list", await waitFor(`document.querySelector('.rn-row')&&/Home server/.test(document.querySelector('.rn-row').textContent)`, 5000));
  check("the token is not in the page nor in GET /api/runners", !(await ev(`document.documentElement.outerHTML`)).includes(tokB) && !JSON.stringify(await api("/api/runners")).includes(tokB));
  await shot("settings-runners.png");
  await sleep(300);

  // ---- 2. a remote automation from the editor ----
  await ev(`document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA',key:'a',altKey:true,bubbles:true}))`);
  await waitFor(`document.querySelector('.au-newbtn')`, 6000);
  await click(".au-newbtn");
  check("editor has a runner menu at the top", await waitFor(`document.querySelector('.au-runnerm')`, 4000) && /This computer/.test(await txt(".au-runnerm")));
  await pickMenu(".au-runnerm", "Home server");
  check("switching the runner loads the runner's folders", await waitFor(`/Home server/.test(document.querySelector('.au-runnerm')?.textContent||'')&&document.querySelector('.au-fold')`, 8000));
  await setVal(".au-name-in", "Remote digest");
  await pickMenu(".au-fold", "proj");
  check("folder comes from the runner", /proj/.test(await txt(".au-fold")));
  await setVal(".au-ta", "Summarize the repository");
  await shot("editor-runner.png");
  await click(".au-save");
  check("remote automation shows in the list with a runner chip", await waitFor(`document.querySelector('.au-card')&&/Home server/.test(document.querySelector('.au-card .au-meta').textContent)`, 20000));
  const bl = JSON.parse(fs.readFileSync(`${bhome}/c/adrar/automations.json`, "utf8")).automations;
  check("the runner stores it, this computer does not", bl.length === 1 && bl[0].name === "Remote digest" && !fs.existsSync(`${tmp}/c/adrar/automations.json`));
  check("runner filter appears with two runners' worth of choices", await ev(`document.querySelectorAll('.au-filter button').length===3`));
  await shot("automations-remote.png");

  // ---- 3. run now through the runner ----
  await click(".au-card .au-runbtn");
  check("Run now starts a session on the runner", await waitFor(`/Running|Waiting/.test(document.querySelector('.au-card .au-last')?.textContent||'')`, 30000));
  // Starting the run goes through the runner and a tmux session: on a busy machine it can take a while, so wait
  // for the history entry instead of reading it once (#207).
  let bruns = { runs: [] };
  for (let t = 0; t < 30000 && bruns.runs.length === 0; t += 500) {
    try { bruns = await (await fetch(`http://127.0.0.1:${portB}/api/automations/runs?id=${bl[0].id}`, { headers: { "X-Adrar-Token": tokB } })).json(); } catch {}
    if (bruns.runs.length === 0) await sleep(500);
  }
  check("the run is in the runner's history", bruns.runs.length === 1);
  await waitFor(`document.querySelector('.au-lastb')`, 15000);
  await ev(`document.querySelector('.au-lastb').click()`);
  check("history opens a button to open the runner instance", await waitFor(`/Open on Home server/.test(document.querySelector('.au-open')?.textContent||'')`, 15000));
  await click(".au-back");
  await waitFor(`document.querySelector('.au-card')`, 4000);
  await clickText(".au-filter button", "This computer");
  check("filter by This computer hides the remote automation", await waitFor(`document.querySelectorAll('.au-card').length===0`, 3000));
  await clickText(".au-filter button", "All");

  // ---- 4. the runner goes away ----
  srvB.kill("SIGKILL");
  check("offline banner for the runner while the list keeps working", await waitFor(`/Home server is offline/.test(document.querySelector('.au-offline')?.textContent||'')`, 45000));
  check("no console errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "runners-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
