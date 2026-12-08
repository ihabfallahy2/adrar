// Headless Chromium check of the sidebar Flow block (branch -> PR -> checks -> develop -> main). Not part of `unittest`
// (needs Chromium, git and Node >= 22). Usage: node tests/flow_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket), a temporary git repository with worktrees and a fake `gh`.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "flow-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(root, ".flow-check-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const j = o => JSON.stringify(o);
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd, encoding: "utf8" });
const repo = `${tmp}/work/alpha`;
fs.mkdirSync(repo, { recursive: true });
sh(repo, "init", "-q", "-b", "main"); fs.writeFileSync(`${repo}/a.txt`, "a\n"); sh(repo, "add", "."); sh(repo, "commit", "-qm", "init");
sh(repo, "remote", "add", "origin", "git@github.com:o/alpha.git"); sh(repo, "branch", "develop");
const branches = ["feature/1-start", "fix/2-checks", "feature/3-ready", "fix/4-broken", "feature/5-merged"];
const wts = {};
branches.forEach((b, i) => {
  const d = wts[b] = `${tmp}/work/alpha-wt-${i + 1}`;
  sh(repo, "worktree", "add", "-q", "-b", b, d, "develop");
  fs.writeFileSync(`${d}/f${i}.txt`, "x\n"); sh(d, "add", "."); sh(d, "commit", "-qm", `change ${i + 1}`);
});
fs.writeFileSync(`${wts["feature/1-start"]}/dirty.txt`, "x");
sh(repo, "checkout", "-q", "develop"); sh(repo, "merge", "-q", "--no-ff", "-m", "merge 5", "feature/5-merged");
const oid5 = sh(repo, "rev-parse", "HEAD").stdout.trim();
sh(repo, "checkout", "-q", "main");
const ok = { status: "COMPLETED", conclusion: "SUCCESS" }, run = { status: "IN_PROGRESS" }, bad = { status: "COMPLETED", conclusion: "FAILURE" };
const pr = (b, n, state, title, rollup, extra = {}) => ({ headRefName: b, number: n, state, title, baseRefName: "develop", isDraft: false,
  url: `https://github.com/o/alpha/pull/${n}`, statusCheckRollup: rollup, mergeCommit: null, ...extra });
const prs = [pr("fix/2-checks", 12, "OPEN", "Checks are running", [ok, run]), pr("feature/3-ready", 13, "OPEN", "Ready to merge", [ok, ok]),
  pr("fix/4-broken", 14, "OPEN", "Broken build", [ok, bad]), pr("feature/5-merged", 15, "MERGED", "Merged into develop", [ok], { mergeCommit: { oid: oid5 } })];
fs.mkdirSync(`${tmp}/bin`);
fs.writeFileSync(`${tmp}/bin/gh`, `#!/bin/sh
case "$*" in
"pr list"*) echo '${j(prs)}';;
"pr view"*) echo "no pull requests found" >&2; exit 1;;
*) echo '[]';;
esac
`, { mode: 0o755 });
const rows = (cwd, user) => [{ type: "ai-title", aiTitle: user }, { type: "user", timestamp: "2026-01-01T10:00:00Z", cwd, entrypoint: "cli", message: { role: "user", content: user } },
  { type: "assistant", timestamp: "2026-01-01T10:00:05Z", cwd, entrypoint: "cli", message: { id: "m", role: "assistant", model: "claude-test", content: [{ type: "text", text: "Done." }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
[[repo, "Main checkout", 900], ...branches.map((b, i) => [wts[b], `Task ${i + 1}`, 100 * (i + 1)])].forEach(([cwd, user, age], n) => {
  const f = `${tmp}/.claude/projects/p/s${n}.jsonl`; fs.writeFileSync(f, rows(cwd, user).map(j).join("\n") + "\n");
  const t = new Date(Date.now() - age * 1000); fs.utimesSync(f, t, t);
});
const sock = `fl${process.pid}`;
const env = { ...process.env, GIT_CEILING_DIRECTORIES: tmp, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ATLAS_TMUX_SOCKET: sock,
  PATH: `${tmp}/bin:${process.env.PATH}`, ATLAS_GITHUB: "1" };
const results = []; let srv, ch;
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) {
  try { ch && ch.kill(); } catch {} try { srv && srv.kill(); } catch {}
  spawnSync("tmux", ["-L", sock, "kill-server"]);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); process.exit(code);
}
let errs = [];
try {
  const port = freePort();
  srv = spawn("/usr/bin/python3", [path.join(root, "atlas_command.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
  let tok = ""; for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/atlas-command/token`, "utf8").trim(); } catch {} }
  const dbg = freePort();
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${dbg}`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore" });
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (list.length) break; } catch {} await sleep(200); }
  const ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async (n, clip) => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 2 } } : {}) })).result.data, "base64"));
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Atlas-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const load = async (lang, dark) => {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(800);
    await ev(`localStorage.setItem("atlas.lang",${j(lang)});localStorage.removeItem("atlas.sbCol")`);
    await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    await waitFor(`window.Atlas&&AtlasUI.visible!==undefined`); await ev(`Atlas.setVisibility(true)`);
    await waitFor(`document.querySelectorAll('.fl-row .fl-pr').length===4`, 25000); await sleep(400);
  };
  const row = b => `document.querySelector('.fl-row[data-fl$=${j(b)}]')`;
  const states = b => ev(`[...${row(b)}.querySelectorAll('.fl-st')].map(s=>s.className.replace('fl-st ','')).join(',')`);
  const sideClip = async () => { const r = await ev(`(()=>{const a=document.querySelector('#dsk-side').getBoundingClientRect(),b=document.querySelector('.fl').getBoundingClientRect();return {x:a.x,y:a.y,width:a.width,height:b.bottom-a.y+8}})()`); return r; };

  await load("en", true);
  check("Flow block with one line per branch in progress", await ev(`document.querySelector('.fl-head')?.textContent`) === "Flow5" && await ev(`document.querySelector('.fl-head .d-cnt').textContent`) === "5" &&
    await ev(`document.querySelectorAll('.fl-row').length`) === 5, await ev(`document.querySelector('.fl-head')?.textContent`));
  check("the Flow header is not a project folder", await ev(`!document.querySelector('.d-fold[data-f="~flow"]')`));
  check("most recent change first, main checkout not listed", await ev(`[...document.querySelectorAll('.fl-row')].map(r=>r.dataset.fl.split('\\u0000')[1]).join(',')`) === branches.join(","));
  check("branch only: branch stage running, commits and uncommitted changes", await states("feature/1-start") === "run cur,todo,todo,todo,todo" &&
    /^Working on the branch · 1 commit · 1 uncommitted change$/.test(await ev(`${row("feature/1-start")}.querySelector('.fl-sub').textContent`)) &&
    await ev(`${row("feature/1-start")}.querySelector('.fl-n').textContent`) === "#1");
  check("checks running: animated stage and moving packet", await states("fix/2-checks") === "done,done,run cur,todo,todo" &&
    await ev(`!!${row("fix/2-checks")}.querySelector('.fl-pk.run')`) && await ev(`getComputedStyle(${row("fix/2-checks")}.querySelector('.fl-st.cur .fl-dt')).animationName`) === "fl-pulse");
  check("PR title replaces the branch name", await ev(`${row("fix/2-checks")}.querySelector('.fl-tt').textContent`) === "Checks are running" && await ev(`${row("fix/2-checks")}.querySelector('.fl-pr').textContent`) === "PR #12");
  check("checks failed", await states("fix/4-broken") === "done,done,fail cur,todo,todo" && /^1 check failed$/.test(await ev(`${row("fix/4-broken")}.querySelector('.fl-sub').textContent`)));
  check("checks passed: waiting to merge into develop", await states("feature/3-ready") === "done,done,done,wait cur,todo" &&
    await ev(`${row("feature/3-ready")}.querySelector('.fl-sub').textContent`) === "Ready to merge into develop");
  check("merged into develop: waiting for the release to main", await states("feature/5-merged") === "done,done,done,done,wait cur");
  const fill = await ev(`${row("feature/5-merged")}.querySelector('.fl-fill').getBoundingClientRect().width/${row("feature/5-merged")}.querySelector('.fl-ln').getBoundingClientRect().width`);
  check("fill reaches the current stage", Math.abs(fill - 1) < 0.02, String(fill));
  await shot("flow-dark.png", await sideClip());
  // the stage advances: the fill grows from the previous stage
  await ev(`(()=>{const c=SB.flow.changes.find(x=>x.branch==="fix/2-checks");c.stages=c.stages.map(s=>({...s,state:s.id==="checks"?"done":s.id==="develop"?"wait":s.state}));SB.flow={...SB.flow,changes:[...SB.flow.changes]};dskKey="";dskPaint()})()`);
  check("advance animates the fill", await ev(`!!${row("fix/2-checks")}.querySelector('.fl-fill.adv')`) && await states("fix/2-checks") === "done,done,done,wait cur,todo");
  // click opens the worktree's session; collapsing hides the lines
  await ev(`${row("feature/3-ready")}.click()`); await sleep(800);
  check("click opens the change's session", await ev(`topOf(tab)?.kind`) === "sess" && /alpha-wt-3/.test(await ev(`(cache.sessions.find(s=>s.id===topOf(tab).id)||{}).cwd||""`)));
  await ev(`document.querySelector('.fl-head').click()`); await sleep(200);
  check("Flow block collapses", await ev(`document.querySelectorAll('.fl-row').length`) === 0 && await ev(`document.querySelector('.fl-head').getAttribute('aria-expanded')`) === "false");
  await ev(`document.querySelector('.fl-head').click()`); await sleep(200);
  // light, Spanish
  await load("es", false);
  check("Spanish labels", await ev(`document.querySelector('.fl-head').querySelector('.d-tt').textContent`) === "Flujo" &&
    await ev(`${row("feature/5-merged")}.querySelector('.fl-sub').textContent`) === "Esperando la publicación en main" &&
    await ev(`${row("feature/1-start")}.querySelector('.fl-st b').textContent`) === "rama");
  await shot("flow-light-es.png", await sideClip());
  check("no page errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300) + " errors: " + JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "flow-check.json"), JSON.stringify(results, null, 1));
const nbad = results.filter(r => !r.ok).length;
console.log(nbad ? `${nbad} FAILED` : `all ${results.length} passed`);
done(nbad ? 1 : 0);
