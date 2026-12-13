// Headless Chromium check of the agent rules: the Settings > Rules page (levels, live preview, the CLIs' own files with diff and confirmed save), the chat editor, the API and the stored file.
// Not part of `unittest` (needs Chromium, git and Node >= 22). Usage: node tests/rules_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, ADRAR_GITHUB_WRITE=1), a temporary git repository and the fake `gh` of tests/fake_gh.py (it never touches GitHub).
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "wb-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-rl-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
// three repositories (one per branch scenario), each with a transcript so it shows up as a session
const repos = fs.mkdtempSync(path.join(root, ".rules-check-"));   // not under the system temp dir: temporary folders are not listed as projects
const mk = (name, branch, files) => { const r = `${repos}/${name}`; fs.mkdirSync(r); sh(r, "init", "-q", "-b", "main");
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
const require_sha = t => createHash("sha256").update(t).digest("hex");
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1", ADRAR_GITHUB_WRITE: "1", FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(repos, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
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
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  const dump = async l => { if (process.env.WB_DEBUG) console.log("DBG", l, await ev(`JSON.stringify({strip:document.querySelector('.wb-strip')?.textContent,body:document.querySelector('#dsk-ctx-body')?.textContent.slice(0,80),top:(()=>{const c=topOf(tab);return c&&c.kind+":"+(c.name||c.id)})(),ls:localStorage.getItem('adrar.wbTabs'),chips:document.querySelectorAll('.wbchip').length,vis:K.visible,ctxKey,dsk,ctxon:store.get('ctx',false),cur:!!ctxCur})`)); };
  const open = async v => { await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url: `http://127.0.0.1:${port}/#${encodeURIComponent(JSON.stringify({ tab: "home", v }))}` }); await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);   // headless Chromium reports the page as hidden
    await waitFor(`document.querySelectorAll('.wb-tab').length>0`, v.length ? 12000 : 3000); await sleep(500); };
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.ctx","true");localStorage.setItem("adrar.lang","en")`);
  const shots = process.argv[2] || out;
  const txt = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent||''`);
  const cnt = sel => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const fill = (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event("input",{bubbles:true}));return true})()`);
  const dialog = async () => { await waitFor(`document.querySelector('.k-sheet.k-on .gh-ok,.k-sheet.k-on .gh-next')`, 4000); await sleep(400); };
  const writes = () => calls().filter(c => /^(issue|pr) (comment|create|edit|review|merge)|^run rerun/.test(c.argv.slice(0, 2).join(" ")));

  const shotEl = async (name, sel, block = "start") => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e&&e.scrollIntoView({block:${JSON.stringify(block)}})})()`); await sleep(300); await shot(name); };
  const openWork = async id => { await open([{ t: "sess", id }]); await waitFor(`document.querySelectorAll('.wb-tab').length>=2`); await ev(`document.querySelectorAll('.wb-tab')[1].click()`); await ev(`window.__f=[];const of=window.fetch;window.fetch=(u,...a)=>{__f.push(String(u));return of(u,...a)}`); await sleep(300); };

  const rules = () => { try { return JSON.parse(fs.readFileSync(`${tmp}/c/adrar/rules.json`, "utf8")); } catch { return null; } };
  await openWork("claude:pr");
  await sleep(1500);
  check("the Work panel has no Delivery line any more", await cnt(".wk-rules") === 0 && !/Delivery/.test(await ev(`document.body.innerText`)));
  const setTa = (sel, v) => ev(`(()=>{const t=document.querySelector(${JSON.stringify(sel)});t.value=${JSON.stringify(v)};t.dispatchEvent(new Event('input'))})()`);
  const openRules = async () => { await ev(`pgOpen("settings")`); await waitFor(`document.querySelector('.st-cat[data-cat=rules]')`, 6000); await click(".st-cat[data-cat=rules]"); };
  const srvFetch = (p, o = {}) => fetch(`http://127.0.0.1:${port}${p}`, { ...o, headers: { "X-Adrar-Token": tok, ...(o.headers || {}) } });
  const post = (p, b) => srvFetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  // files the CLIs already load: in the temporary HOME and in the "pr" repository
  fs.mkdirSync(`${tmp}/.claude`, { recursive: true }); fs.writeFileSync(`${tmp}/.claude/CLAUDE.md`, "user claude\n");
  fs.writeFileSync(`${repos}/pr/AGENTS.md`, "repo agents\n"); sh(`${repos}/pr`, "add", "AGENTS.md"); sh(`${repos}/pr`, "commit", "-qm", "agents");
  fs.writeFileSync(`${repos}/pr/.gitignore`, "CLAUDE.local.md\n"); fs.writeFileSync(`${repos}/pr/CLAUDE.local.md`, "local note\n");
  await openRules(); await waitFor(`document.querySelector('.rl-layer[data-scope=global]')`, 6000); await sleep(300);
  check("Settings > Rules has a level switcher and a Markdown editor, no structured fields", await cnt(".rl-lv") === 2 && await cnt(".rl-layer[data-scope=global] .rl-ta") === 1
    && await cnt(".rl-stop,.rl-mode,.rl-txt") === 0 && await cnt(".k-sheet.k-on") === 0);
  await setTa(".rl-layer .rl-ta", "Global rule");
  check("the preview follows typing, for each agent, with its delivery", await waitFor(`document.querySelectorAll('.rl-pa').length===3&&[...document.querySelectorAll('.rl-pa')].every(p=>p.textContent.includes('Global rule'))`, 4000)
    && /system instructions/.test(await txt(".rl-pa[data-agent=claude]")) && /first message/.test(await txt(".rl-pa[data-agent=gemini]")) && /Acknowledge them/.test(await txt(".rl-pa[data-agent=gemini] .rl-pre")) && !/Acknowledge/.test(await txt(".rl-pa[data-agent=claude] .rl-pre")));
  await shot("rules-global.png");
  await click(".rl-host .rl-save"); await sleep(700);
  check("saving the global rules stores them", rules()?.global?.rules === "Global rule" && !("policy" in rules().global), JSON.stringify(rules()));
  await click(".rl-lv[data-level=project]"); await sleep(300);
  check("project level asks for a project first", await cnt(".rl-pickrow:not([hidden])") === 1 && /Pick a project/.test(await txt(".rl-noproj")), await txt(".rl-noproj"));
  await waitFor(`document.querySelectorAll('.rl-pick option').length>1`, 6000);
  const picked = await ev(`(()=>{const s=document.querySelector('.rl-pick');const o=[...s.options].find(x=>x.value.endsWith('/pr'));if(!o)return false;s.value=o.value;s.dispatchEvent(new Event('change'));return true})()`);
  check("the project picker lists the known projects", picked, await ev(`[...document.querySelectorAll(".rl-pick option")].map(o=>o.value).join()`));
  await waitFor(`document.querySelector('.rl-layer[data-scope=project]')`, 4000); await sleep(300);
  await setTa(".rl-layer[data-scope=project] .rl-ta", "Project rule");
  check("the project editor shows the global rules collapsed, as plain text", await ev(`(()=>{const d=document.querySelector('.rl-layer[data-scope=project] .rl-cmp');return !!d&&!d.open&&d.textContent.includes('Global rule')&&/also has global rules/.test(d.textContent)})()`));
  const live = await txt(".rl-pa[data-agent=claude] .rl-pre");
  check("the preview shows project over global with the precedence line", /## Project rules\nProject rule/.test(live) && /## Global rules\nGlobal rule/.test(live) && live.indexOf("Project rules") < live.indexOf("Global rules") && /chat rules override project rules, which override global rules/.test(live), live);
  await shot("rules-project.png");
  await click(".rl-host .rl-save"); await sleep(700);
  const info = await (await srvFetch("/api/rules?cwd=" + encodeURIComponent(repos + "/pr"))).json();
  const claudeText = await ev(`document.querySelector('.rl-pa[data-agent=claude] .rl-pre').textContent`);
  check("the live preview equals the text the server hands over", claudeText === info.text && await ev(`rulesRender({global:"Global rule",project:"Project rule",local:""},${JSON.stringify(info.precedence)})`) === info.text, info.text);
  // the restart-after-a-change switch adds one rule, in the preview and in what the server hands over
  check("restart switch starts off", await ev(`document.querySelector('.k-sw[data-set=restart]')?.getAttribute('aria-checked')`) === "false");
  await click(".k-sw[data-set=restart]"); await waitFor(`/## Restart/.test(document.querySelector('.rl-pa[data-agent=claude] .rl-pre')?.textContent||'')`, 6000);
  const info2 = await (await srvFetch("/api/rules?cwd=" + encodeURIComponent(repos + "/pr"))).json();
  check("switching restart on stores it and adds the rule to the text agents receive", rules()?.restart === true && /## Restart\nAfter you finish a change/.test(info2.text)
    && await ev(`document.querySelector('.rl-pa[data-agent=claude] .rl-pre').textContent`) === info2.text, info2.text);
  await click(".k-sw[data-set=restart]"); await waitFor(`!/## Restart/.test(document.querySelector('.rl-pa[data-agent=claude] .rl-pre')?.textContent||'')`, 6000);
  check("switching it off removes the rule", rules()?.restart === false && !/Restart/.test((await (await srvFetch("/api/rules?cwd=" + encodeURIComponent(repos + "/pr"))).json()).text));
  // the files the agents already load, for the selected project
  await waitFor(`document.querySelectorAll('.rl-nf').length>=10`, 6000);
  const nf = id => `.rl-nf[data-id=${id}]`;
  check("files are listed per agent", await cnt(".rl-na") === 3 && await cnt(".rl-nf") === 10, await cnt(".rl-nf"));
  check("user and ignored local files are editable, tracked repo files are not", await ev(`(()=>{const e=i=>document.querySelector('.rl-nf[data-id='+i+']').dataset.editable;return e('claude-user')==='1'&&e('claude-local')==='1'&&e('codex-user')==='1'&&e('gemini-user')==='1'&&e('codex-repo')==='0'&&e('gemini-repo-agents')==='0'&&e('claude-repo')==='0'})()`));
  check("a repository file says to change it through an issue and a pull request", /issue and a pull request/.test(await txt(nf("codex-repo"))) && /repo agents/.test(await txt(nf("codex-repo"))) && await cnt(nf("codex-repo") + " .rl-nf-edit") === 0 && /Not found/.test(await txt(nf("claude-repo"))));
  check("a user file shows its content and size", /user claude/.test(await txt(nf("claude-user"))) && /12 bytes/.test(await txt(nf("claude-user"))));
  check("no absolute path is shown", !(await ev(`document.body.innerText`)).includes(tmp));
  await click(nf("claude-user") + " .rl-nf-edit"); await sleep(200);
  await setTa(nf("claude-user") + " .rl-nf-ta", "user claude\nadded line\n");
  await click(nf("claude-user") + " .rl-nf-review"); await sleep(200);
  check("the diff shows the added line and nothing is written yet", await ev(`(()=>{const d=document.querySelector('.rl-diff');return !!d&&[...d.querySelectorAll('.rl-da')].some(x=>x.textContent.includes('added line'))&&d.querySelectorAll('.rl-dr').length===0})()`) && fs.readFileSync(`${tmp}/.claude/CLAUDE.md`, "utf8") === "user claude\n");
  await shot("rules-diff.png");
  await click(nf("claude-user") + " .rl-nf-confirm"); await sleep(800);
  check("confirming writes the user file", fs.readFileSync(`${tmp}/.claude/CLAUDE.md`, "utf8") === "user claude\nadded line\n");
  check("the list reloads with the new content", /added line/.test(await ev(`document.querySelector('.rl-nf[data-id=claude-user]').textContent`)) || await ev(`!!document.querySelector('.rl-nf[data-id=claude-user] pre')`));
  // a file changed on disk after the editor was opened: the save is refused
  await click(nf("claude-local") + " .rl-nf-edit"); await sleep(200);
  await setTa(nf("claude-local") + " .rl-nf-ta", "mine\n");
  fs.writeFileSync(`${repos}/pr/CLAUDE.local.md`, "changed elsewhere\n");
  await click(nf("claude-local") + " .rl-nf-review"); await sleep(200); await click(nf("claude-local") + " .rl-nf-confirm"); await sleep(800);
  check("a stale save is refused and the file is untouched", fs.readFileSync(`${repos}/pr/CLAUDE.local.md`, "utf8") === "changed elsewhere\n");
  // creating a missing user file
  await click(nf("codex-user") + " .rl-nf-edit"); await sleep(200);
  await setTa(nf("codex-user") + " .rl-nf-ta", "codex mine\n");
  await click(nf("codex-user") + " .rl-nf-review"); await sleep(200); await click(nf("codex-user") + " .rl-nf-confirm"); await sleep(800);
  check("a missing user file can be created", fs.existsSync(`${tmp}/.codex/AGENTS.md`) && fs.readFileSync(`${tmp}/.codex/AGENTS.md`, "utf8") === "codex mine\n");
  // chat rules from the chat menu: Markdown only
  await open([{ t: "sess", id: "claude:pr" }]); await waitFor(`document.querySelectorAll('.wb-tab').length>=2`); await ev(`document.querySelectorAll('.wb-tab')[1].click()`); await sleep(300);
  await ev(`rulesChatSheet({session:'claude:pr'})`); await waitFor(`document.querySelector('.k-sheet.k-on .rl-layer[data-scope=chat]')`, 4000); await sleep(300);
  check("the chat editor is Markdown only and shows project and global rules collapsed", await cnt(".k-sheet.k-on .rl-ta") === 1 && await cnt(".k-sheet.k-on .rl-stop,.k-sheet.k-on .rl-mode") === 0 && await cnt(".k-sheet.k-on .rl-cmp") === 2);
  await setTa(".k-sheet.k-on .rl-ta", "Chat rule");
  await shot("rules-chat.png");
  await click(".k-sheet.k-on .rl-save"); await sleep(700);
  const f = rules();
  check("stored in the config dir, 0600, locals under their own key", !!f && f.global.rules === "Global rule" && Object.keys(f.projects).length === 1 && Object.keys(f.locals).join() === "claude:pr" && f.locals["claude:pr"].rules === "Chat rule" && (fs.statSync(`${tmp}/c/adrar/rules.json`).mode & 0o777) === 0o600, JSON.stringify(f));
  const r = await (await srvFetch("/api/rules?session=claude:pr")).json();
  check("API returns the three layers and the rendered text, no policy", r.local.key === "claude:pr" && !("policy" in r.global) && !("overrides" in r) && /Chat rules/.test(r.text) && /Project rules/.test(r.text) && /Global rules/.test(r.text)
    && r.text.includes("chat rules override project rules, which override global rules") && r.delivery.gemini === "message", r.text);
  const noLocal = await (await srvFetch("/api/rules?cwd=" + encodeURIComponent(repos + "/pr"))).json();
  check("without a chat there is no local layer", noLocal.local === null);
  const dep = await (await post("/api/rules", { scope: "global", policy: { stop_at: "pr", deploy: "" }, rules: "kept" })).json();
  check("POST still accepts the deprecated policy and turns it into Markdown", /^Delivery: follow issue.*do not merge it\.\nDeploy: do not deploy\.\nkept$/.test(dep.global.rules) && !("policy" in dep.global), dep.global.rules);
  const realErrs = errs.filter(e => !/status of 409 \(Conflict\)/.test(e));   // the refused stale save is expected
  check("no console errors", realErrs.length === 0, JSON.stringify(realErrs));
  check("POST needs the JSON content type", (await srvFetch("/api/rules", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status === 415);
  check("invalid policy is rejected", (await post("/api/rules", { scope: "global", policy: { stop_at: "x" }, rules: "" })).status === 400);
  check("local scope needs a chat", (await post("/api/rules", { scope: "local", rules: "x" })).status === 400);
  // the native file endpoint: allowlist, no paths, concurrency, read-only
  const cw = repos + "/pr", h = require_sha("user claude\nadded line\n");
  check("an unknown file id is refused", (await post("/api/rules/file", { id: "../../etc/passwd", cwd: cw, content: "x", hash: "" })).status === 400 && (await post("/api/rules/file", { id: "/etc/passwd", cwd: cw, content: "x", hash: "" })).status === 400);
  check("a path in place of an id is refused and a path field is ignored", (await post("/api/rules/file", { id: `${tmp}/.claude/CLAUDE.md`, cwd: cw, content: "x", hash: h })).status === 400
    && (await post("/api/rules/file", { id: "claude-user", path: "/tmp/evil", cwd: cw, content: "ok\n", hash: "0".repeat(64) })).status === 409 && !fs.existsSync("/tmp/evil"));
  const conflict = await post("/api/rules/file", { id: "claude-user", cwd: cw, content: "x", hash: "0".repeat(64) });
  check("a stale hash gives 409 with the current file", conflict.status === 409 && (await conflict.json()).current.hash === h);
  check("a tracked repo file is read-only (403)", (await post("/api/rules/file", { id: "codex-repo", cwd: cw, content: "x", hash: require_sha("repo agents\n") })).status === 403 && fs.readFileSync(`${cw}/AGENTS.md`, "utf8") === "repo agents\n");
  check("too large a file is refused", (await post("/api/rules/file", { id: "claude-user", cwd: cw, content: "x".repeat(70000), hash: h })).status === 400);
  check("the file endpoint needs the JSON content type", (await srvFetch("/api/rules/file", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status === 415);
  const noTok = await fetch(`http://127.0.0.1:${port}/api/rules/file`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  check("the file endpoint needs the token", noTok.status === 401 || noTok.status === 403, String(noTok.status));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(typeof errs !== "undefined" ? errs : []));
}
fs.writeFileSync(path.join(out, "rules-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
