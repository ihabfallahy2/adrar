// Headless Chromium check of the Flow section of the Work view (session panel): the track branch -> PR -> checks -> develop -> main
// of the session's branch, live while the PR moves on. Not part of `unittest` (needs Chromium, git and Node >= 22).
// Usage: node tests/flow_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket), a temporary git repository and the fake `gh` of
// tests/fake_gh.py (it never touches GitHub; it re-reads its fixtures on every call, so the check changes them while the page is open).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "flow-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-flow-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const j = o => JSON.stringify(o);
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd, encoding: "utf8" });
// a repository with develop, a worktree on feature/3-flow (one commit, one uncommitted file) and a session in each folder
const repo = `${tmp}/alpha`, wt = `${tmp}/alpha-wt-3`, br = "feature/3-flow";
fs.mkdirSync(repo);
sh(repo, "init", "-q", "-b", "main"); fs.writeFileSync(`${repo}/a.txt`, "a\n"); sh(repo, "add", "."); sh(repo, "commit", "-qm", "init");
sh(repo, "remote", "add", "origin", "git@github.com:o/r.git"); sh(repo, "checkout", "-qb", "develop");
sh(repo, "worktree", "add", "-q", "-b", br, wt, "develop");
fs.writeFileSync(`${wt}/f.txt`, "x\n"); sh(wt, "add", "."); sh(wt, "commit", "-qm", "Flow"); fs.writeFileSync(`${wt}/dirty.txt`, "x");
const rows = cwd => [{ type: "user", timestamp: "2026-01-01T10:00:00Z", cwd, message: { role: "user", content: "hello" } },
  { type: "assistant", timestamp: "2026-01-01T10:00:10Z", cwd, message: { id: "m1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "ok" }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
fs.writeFileSync(`${tmp}/.claude/projects/p/wt.jsonl`, rows(wt).map(j).join("\n") + "\n");
fs.writeFileSync(`${tmp}/.claude/projects/p/dev.jsonl`, rows(repo).map(j).join("\n") + "\n");
const fx = `${tmp}/fx`;
spawnSync("python3", ["-c", "import sys;sys.path.insert(0, sys.argv[1]);import gh_fixtures;gh_fixtures.write_fixtures(sys.argv[2])", path.join(root, "tests"), fx]);
fs.writeFileSync(`${fx}/no_pr.txt`, `${br}\ndevelop\n`);
const rd = n => JSON.parse(fs.readFileSync(`${fx}/${n}`, "utf8")), wr = (n, v) => fs.writeFileSync(`${fx}/${n}`, j(v));
const pr0 = rd("pr_detail.json");
const setPr = patch => wr("pr_detail.json", { ...pr0, headRefName: br, baseRefName: "develop", closingIssuesReferences: [], ...patch });
const sock = `fl${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ATLAS_TMUX_SOCKET: sock, ATLAS_GITHUB: "1",
  FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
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
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon|github\.com/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  const shot = async n => { const r = await ev(`(()=>{const b=document.querySelector('#dsk-ctx').getBoundingClientRect(),f=document.querySelector('.fl-box').getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:Math.min(f.bottom-b.y+160,b.height)}})()`);
    fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 2 } })).result.data, "base64")); };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });   // a headless page otherwise turns "hidden", which pauses the panel on purpose
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Atlas-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const openWork = async (sid, lang, dark) => {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1000);
    await ev(`localStorage.setItem("atlas.ctx","true");localStorage.setItem("atlas.lang",${j(lang)})`);
    await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/#${encodeURIComponent(j({ tab: "home", v: [{ t: "sess", id: sid }] }))}` });
    await waitFor(`window.Atlas&&AtlasUI.visible!==undefined`); await ev(`Atlas.setVisibility(true)`);
    await waitFor(`document.querySelectorAll('.wb-tab').length>=2`); await ev(`document.querySelectorAll('.wb-tab')[1].click()`);
  };
  const sub = () => ev(`document.querySelector('.fl-box .fl-sub')?.textContent||''`);
  const until = (want, ms = 35000) => waitFor(`[...document.querySelectorAll('.fl-box .fl-st')].map(s=>s.className.replace('fl-st ','')).join(',')===${j(want)}`, ms);

  await openWork("claude:wt", "en", true);
  check("Flow section right under the Work bar", await waitFor(`!!document.querySelector('.fl-box')`, 20000) &&
    await ev(`document.querySelector('.fl-box').previousElementSibling?.classList.contains('wk-bar')`));
  check("left sidebar has no Flow block", await ev(`!document.querySelector('#dsk-side .fl-box,#dsk-side .fl-row,#dsk-side .fl-head')`));
  check("no PR yet: branch stage running", await until("run cur,todo,todo,todo,todo", 20000) &&
    await sub() === "Working on the branch · 1 commit · 1 uncommitted change" && await ev(`document.querySelector('.fl-br').textContent`) === br, await sub());
  // the PR opens, its checks are running
  fs.writeFileSync(`${fx}/no_pr.txt`, "develop\n");
  setPr({ state: "OPEN", statusCheckRollup: [{ name: "build", status: "IN_PROGRESS", conclusion: "" }, { name: "lint", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("PR opened, checks running: the track moves on and a packet travels", await until("done,done,run cur,todo,todo") &&
    await ev(`!!document.querySelector('.fl-box .fl-pk.run')`) && await ev(`!!document.querySelector('.fl-box .fl-fill.adv')`) &&
    await ev(`getComputedStyle(document.querySelector('.fl-box .fl-st.cur .fl-dt')).animationName`) === "fl-pulse" && /^1 check running/.test(await sub()), await sub());
  await shot("flow-work-dark.png");
  setPr({ state: "OPEN", statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "FAILURE" }, { name: "lint", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("a check fails", await until("done,done,fail cur,todo,todo") && /^1 check failed/.test(await sub()), await sub());
  setPr({ state: "OPEN", statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("checks pass: ready to merge into develop", await until("done,done,done,wait cur,todo") && /^Ready to merge into develop/.test(await sub()), await sub());
  // merged into develop (merge commit known locally), not yet in main
  sh(repo, "merge", "-q", "--no-ff", "-m", "Merge flow", br);
  const oid = sh(repo, "rev-parse", "HEAD").stdout.trim();
  setPr({ state: "MERGED", mergeCommit: { oid }, statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("merged: waiting for the release to main", await until("done,done,done,done,wait cur") && /^Waiting for the release to main/.test(await sub()), await sub());
  // released: main contains the merge commit
  sh(repo, "branch", "-f", "main", "develop");
  check("released to main: every stage done", await until("done,done,done,done,done") && await ev(`document.querySelector('.fl-box .fl-tk').classList.contains('all')`) &&
    /^Released to main/.test(await sub()), await sub());
  // a session on develop, in Spanish and light
  sh(repo, "commit", "-q", "--allow-empty", "-m", "Pending");
  await openWork("claude:dev", "es", false);
  check("session on develop: develop -> main with the commits not yet released", await waitFor(`!!document.querySelector('.fl-box')`, 20000) &&
    await until("done,wait cur") && await sub() === "1 commit pendiente de publicar en main" &&
    await ev(`[...document.querySelectorAll('.fl-box .fl-st b')].map(b=>b.textContent).join(',')`) === "develop,main" &&
    await ev(`document.querySelector('.fl-box .wk-h').textContent`) === "Flujo", await sub());
  await shot("flow-work-light-es.png");
  check("no page errors", errs.length === 0, j(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300) + " errors: " + j(errs)); }
fs.writeFileSync(path.join(out, "flow-check.json"), JSON.stringify(results, null, 1));
const nbad = results.filter(r => !r.ok).length;
console.log(nbad ? `${nbad} FAILED` : `all ${results.length} passed`);
done(nbad ? 1 : 0);
