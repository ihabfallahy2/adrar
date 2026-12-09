// Headless Chromium check of the agent rules: the delivery line in the Work panel, the editor sheet, the API and the stored file.
// Not part of `unittest` (needs Chromium, git and Node >= 22). Usage: node tests/rules_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, ATLAS_GITHUB_WRITE=1), a temporary git repository and the fake `gh` of tests/fake_gh.py (it never touches GitHub).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "wb-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-rl-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
// three repositories (one per branch scenario), each with a transcript so it shows up as a session
const mk = (name, branch, files) => { const r = `${tmp}/${name}`; fs.mkdirSync(r); sh(r, "init", "-q", "-b", "main");
  fs.writeFileSync(`${r}/a.txt`, "a\n"); sh(r, "add", "."); sh(r, "commit", "-qm", "init"); sh(r, "checkout", "-qb", branch); sh(r, "remote", "add", "origin", "git@github.com:o/r.git");
  fs.writeFileSync(`${r}/lib.py`, "x = 1\n"); sh(r, "add", "."); sh(r, "commit", "-qm", "Add lib"); fs.writeFileSync(`${r}/a.txt`, "a\nb\n"); fs.writeFileSync(`${r}/new.md`, "# New\n");
  fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
  fs.writeFileSync(`${tmp}/.claude/projects/p/${name}.jsonl`, [{ type: "user", timestamp: "2026-01-01T10:00:00Z", cwd: r, message: { role: "user", content: "hello" } },
    { type: "assistant", timestamp: "2026-01-01T10:00:10Z", cwd: r, message: { id: "m1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "ok" }] } }].map(x => JSON.stringify(x)).join("\n") + "\n"); return r; };
mk("pr", "feat", 0); mk("issue", "feature/21-workbench-panel", 0); mk("none", "scratch", 0);
// fake gh with fixtures (shared with the Python tests); it re-reads them on every call, so the check can change them while the page is open
const fx = `${tmp}/fx`;
spawnSync("python3", ["-c", "import sys;sys.path.insert(0, sys.argv[1]);import gh_fixtures;gh_fixtures.write_fixtures(sys.argv[2])", path.join(root, "tests"), fx]);
fs.writeFileSync(`${fx}/no_pr.txt`, "feature/21-workbench-panel\nscratch\n");
const rd = n => JSON.parse(fs.readFileSync(`${fx}/${n}`, "utf8")), wr = (n, v) => fs.writeFileSync(`${fx}/${n}`, JSON.stringify(v));
const calls = () => { try { return fs.readFileSync(`${fx}/calls.jsonl`, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse); } catch { return []; } };
const nCalls = pre => calls().filter(c => c.argv.join(" ").startsWith(pre)).length;
const sock = `rl${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ATLAS_TMUX_SOCKET: sock, ATLAS_GITHUB: "1", ATLAS_GITHUB_WRITE: "1", FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
const srv = spawn("/usr/bin/python3", [path.join(root, "atlas_command.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && ch.kill(); } catch {} srv.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); process.exit(code); }
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/atlas-command/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore" });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map(); var errs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  globalThis.__shot = shot;
  const click = sel => ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})][0];if(!e)return false;e.click();return true})()`);
  const clickText = (sel, txt) => ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.includes(${JSON.stringify(txt)}));if(!e)return false;e.click();return true})()`);
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });   // a headless page otherwise turns "hidden" after a while, which pauses the panel on purpose
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Atlas-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  const dump = async l => { if (process.env.WB_DEBUG) console.log("DBG", l, await ev(`JSON.stringify({strip:document.querySelector('.wb-strip')?.textContent,body:document.querySelector('#dsk-ctx-body')?.textContent.slice(0,80),top:(()=>{const c=topOf(tab);return c&&c.kind+":"+(c.name||c.id)})(),ls:localStorage.getItem('atlas.wbTabs'),chips:document.querySelectorAll('.wbchip').length,vis:K.visible,ctxKey,dsk,ctxon:store.get('ctx',false),cur:!!ctxCur})`)); };
  const open = async v => { await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url: `http://127.0.0.1:${port}/#${encodeURIComponent(JSON.stringify({ tab: "home", v }))}` }); await waitFor(`window.Atlas&&AtlasUI.visible!==undefined`); await ev(`Atlas.setVisibility(true)`);   // headless Chromium reports the page as hidden
    await waitFor(`document.querySelectorAll('.wb-tab').length>0`, v.length ? 12000 : 3000); await sleep(500); };
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("atlas.ctx","true");localStorage.setItem("atlas.lang","en")`);
  const shots = process.argv[2] || out;
  const txt = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent||''`);
  const cnt = sel => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const fill = (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event("input",{bubbles:true}));return true})()`);
  const dialog = async () => { await waitFor(`document.querySelector('.k-sheet.k-on .gh-ok,.k-sheet.k-on .gh-next')`, 4000); await sleep(400); };
  const writes = () => calls().filter(c => /^(issue|pr) (comment|create|edit|review|merge)|^run rerun/.test(c.argv.slice(0, 2).join(" ")));

  const shotEl = async (name, sel, block = "start") => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e&&e.scrollIntoView({block:${JSON.stringify(block)}})})()`); await sleep(300); await shot(name); };
  const openWork = async id => { await open([{ t: "sess", id }]); await waitFor(`document.querySelectorAll('.wb-tab').length>=2`); await ev(`document.querySelectorAll('.wb-tab')[1].click()`); await ev(`window.__f=[];const of=window.fetch;window.fetch=(u,...a)=>{__f.push(String(u));return of(u,...a)}`); await sleep(300); };

  const rules = () => { try { return JSON.parse(fs.readFileSync(`${tmp}/c/atlas-command/rules.json`, "utf8")); } catch { return null; } };
  await openWork("claude:pr");
  check("delivery line is there with no rules", await waitFor(`document.querySelector('.wk-rules')`, 20000) && /No delivery rules/.test(await txt(".wk-rules")));
  await click(".wk-rl-edit"); await waitFor(`document.querySelector('.k-sheet.k-on .rl-layer')`, 4000); await sleep(400);
  check("editor shows global and project layers", await cnt(".k-sheet.k-on .rl-layer") === 2);
  await ev(`(()=>{const g=document.querySelector('.rl-layer[data-scope=global]');const s=g.querySelector('.rl-stop');s.value='release';s.dispatchEvent(new Event('change'));
    const m=g.querySelectorAll('.rl-mode')[0];m.value='none';m.dispatchEvent(new Event('change'));
    const t=g.querySelector('.rl-ta');t.value='Global rule';
    const p=document.querySelector('.rl-layer[data-scope=project]');const ps=p.querySelector('.rl-stop');ps.value='develop';
    p.querySelector('.rl-ta').value='Project rule'})()`);
  await shot("rules-editor.png");
  await click(".k-sheet.k-on .rl-save");
  check("saving updates the delivery line", await waitFor(`/Stops at develop/.test(document.querySelector('.wk-rules')?.textContent||'')`, 5000));
  await click(".wk-rl-edit"); await waitFor(`document.querySelector('.k-sheet.k-on .rl-layer')`, 4000); await sleep(400);
  check("project layer shows what it inherits", /inherited/.test(await txt(".k-sheet.k-on .rl-layer[data-scope=project]")));
  await shot("rules-editor-inherit.png"); await click(".k-sheet.k-on .k-sclose"); await sleep(300);
  const f = rules();
  check("stored in the config dir, 0600", !!f && f.global.rules === "Global rule" && Object.keys(f.projects).length === 1 && (fs.statSync(`${tmp}/c/atlas-command/rules.json`).mode & 0o777) === 0o600, JSON.stringify(f));
  // the API checks go straight from Node (token header): a fetch issued inside the headless page was now and then
  // cancelled by Chromium (net::ERR_ABORTED, no navigation), which failed the script without saying anything about the server
  const srvFetch = (p, o = {}) => fetch(`http://127.0.0.1:${port}${p}`, { ...o, headers: { "X-Atlas-Token": tok, ...(o.headers || {}) } });
  const r = await (await srvFetch("/api/rules?session=claude:pr")).json();
  check("API returns the merged policy and the rendered text", r.effective.policy.stop_at === "develop" && r.effective.policy.deploy === "" && /Global rules/.test(r.text) && /Project rules/.test(r.text) && r.delivery.gemini === "message", r.text);
  check("no console errors", errs.length === 0, JSON.stringify(errs));
  const bad = (await srvFetch("/api/rules", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status;
  check("POST needs the JSON content type", bad === 415);
  const bad2 = (await srvFetch("/api/rules", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope: "global", policy: { stop_at: "x" }, rules: "" }) })).status;
  check("invalid policy is rejected", bad2 === 400);
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(typeof errs !== "undefined" ? errs : []));
}
fs.writeFileSync(path.join(out, "rules-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
