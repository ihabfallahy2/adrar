// Headless Chromium check of the Flow section of the Work view (session panel): the branch tree with one lane per task in flight
// (the session's branch first, another worktree, another open pull request), live while the session's PR moves on. Not part of `unittest` (needs Chromium, git and Node >= 22).
// Usage: node tests/flow_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket), a temporary git repository and the fake `gh` of
// tests/fake_gh.py (it never touches GitHub; it re-reads its fixtures on every call, so the check changes them while the page is open).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "flow-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-flow-"));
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
const wt2 = `${tmp}/alpha-wt-4`;   // another task: a worktree with two commits and no pull request
sh(repo, "worktree", "add", "-q", "-b", "fix/4-other", wt2, "develop");
for (const n of ["o1", "o2"]) { fs.writeFileSync(`${wt2}/${n}.txt`, n); sh(wt2, "add", "."); sh(wt2, "commit", "-qm", n); }
const rows = cwd => [{ type: "user", timestamp: "2026-01-01T10:00:00Z", cwd, message: { role: "user", content: "hello" } },
  { type: "assistant", timestamp: "2026-01-01T10:00:10Z", cwd, message: { id: "m1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "ok" }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
fs.writeFileSync(`${tmp}/.claude/projects/p/wt.jsonl`, rows(wt).map(j).join("\n") + "\n");
fs.writeFileSync(`${tmp}/.claude/projects/p/dev.jsonl`, rows(repo).map(j).join("\n") + "\n");
const fx = `${tmp}/fx`;
spawnSync("python3", ["-c", "import sys;sys.path.insert(0, sys.argv[1]);import gh_fixtures;gh_fixtures.write_fixtures(sys.argv[2])", path.join(root, "tests"), fx]);
fs.writeFileSync(`${fx}/no_pr.txt`, `${br}\ndevelop\n`);
// one more task only on GitHub: an open pull request whose checks failed
fs.writeFileSync(`${fx}/list_lanes.json`, j([{ number: 12, title: "Remote", url: "https://github.com/o/r/pull/12", state: "OPEN", headRefName: "feature/5-remote",
  baseRefName: "develop", statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "FAILURE" }], mergeCommit: null },
  // a release (gitflow): its pull request goes into main
  { number: 13, title: "Release", url: "https://github.com/o/r/pull/13", state: "OPEN", headRefName: "chore/9-release-1.0", baseRefName: "main",
    statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "SUCCESS" }], mergeCommit: null }]));
const rd = n => JSON.parse(fs.readFileSync(`${fx}/${n}`, "utf8")), wr = (n, v) => fs.writeFileSync(`${fx}/${n}`, j(v));
const pr0 = rd("pr_detail.json");
const setPr = patch => wr("pr_detail.json", { ...pr0, headRefName: br, baseRefName: "develop", closingIssuesReferences: [], ...patch });
const sock = `fl${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1",
  FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
const results = []; let srv, ch;
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) {
  try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} try { srv && srv.kill(); } catch {}
  spawnSync("tmux", ["-L", sock, "kill-server"]);
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code);
}
let errs = [];
try {
  const port = freePort();
  srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
  let tok = ""; for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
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
  const shot = async n => { const r = await ev(`(()=>{const b=document.querySelector('#dsk-ctx').getBoundingClientRect(),f=document.querySelector('.fl-box').getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:Math.min(f.bottom-b.y+40,b.height)}})()`);
    fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 2 } })).result.data, "base64")); };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });   // a headless page otherwise turns "hidden", which pauses the panel on purpose
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const openWork = async (sid, lang, dark) => {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1000);
    await ev(`localStorage.setItem("adrar.ctx","true");localStorage.setItem("adrar.lang",${j(lang)})`);
    await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/#${encodeURIComponent(j({ tab: "home", v: [{ t: "sess", id: sid }] }))}` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
    await waitFor(`document.querySelectorAll('.wb-tab').length>=2`); await ev(`document.querySelectorAll('.wb-tab')[1].click()`);
  };
  const sub = () => ev(`document.querySelector('.fl-box .fl-sub')?.textContent||''`);
  const lane = b => `document.querySelector('.fl-box .fl-lane[data-lane=${j(b)}]')`;
  // states of a lane's nodes (branch, PR, checks, merge), "cur" marking the current one
  const states = b => `[...(${lane(b)}?.querySelectorAll('.fl-n')||[])].map(n=>n.getAttribute('class').replace('fl-n ','').replace(' chg','')).join(',')`;
  const until = (want, ms = 35000) => waitFor(`${states(br)}===${j(want)}`, ms);
  const anim = sel => ev(`(()=>{const e=document.querySelector(${j(sel)});return e?getComputedStyle(e).animationName:''})()`);

  await openWork("claude:wt", "en", true);
  check("Flow section right under the Work bar", await waitFor(`!!document.querySelector('.fl-box .fl-svg')`, 20000) &&
    await ev(`document.querySelector('.fl-box').previousElementSibling?.classList.contains('wk-bar')`));
  check("left sidebar has no Flow block", await ev(`!document.querySelector('#dsk-side .fl-box')`));
  check("no PR yet: the session's lane is first, highlighted, working on the branch", await until("run cur,todo,todo,todo", 20000) &&
    await ev(`document.querySelector('.fl-box .fl-lane').dataset.lane`) === br && await ev(`${lane(br)}.classList.contains('mine')`) &&
    await sub() === "Working on the branch · 1 commit · 1 uncommitted change" && await ev(`document.querySelector('.fl-br').textContent`) === br, await sub());
  check("every task in flight has its lane: the other worktree (2 commits) and the remote PR (checks failed)",
    await waitFor(`!!${lane("feature/5-remote")}`, 40000) && await ev(`${lane("fix/4-other")}.querySelectorAll('.fl-cm').length`) === 2 &&
    await ev(`${states("feature/5-remote")}`) === "done,done,fail cur,todo" &&
    await ev(`[...document.querySelectorAll('.fl-box .fl-li')].map(l=>l.className+' '+l.textContent).join('|')`) ===
      "fl-li run fix/4-otherWorking on the branch · 2 commits|fl-li wait #13 chore/9-release-1.0Ready to merge into main|fl-li fail #12 feature/5-remote1 check failed",
    await ev(`[...document.querySelectorAll('.fl-box .fl-li')].map(l=>l.className+' '+l.textContent).join('|')`));
  check("a release lane rises into main at the release node, with a tag icon", await ev(`${lane("chore/9-release-1.0")}.classList.contains('rel')`) &&
    await ev(`${states("chore/9-release-1.0")}`) === "done,done,done,wait cur" &&
    await ev(`!!${lane("chore/9-release-1.0")}.querySelector('.fl-n[data-n=relmerge]')`) &&
    await ev(`/ 14$/.test(${lane("chore/9-release-1.0")}.querySelectorAll('.fl-s')[4].getAttribute('d'))`));
  check("the trunk is develop, with the release link to main", await ev(`[...document.querySelectorAll('.fl-box .fl-tl')].map(t=>t.textContent).join(',')`) === "main,develop" &&
    await ev(`!!document.querySelector('.fl-box .fl-n[data-n=tag].done')`));
  // the PR opens, its checks are running
  fs.writeFileSync(`${fx}/no_pr.txt`, "develop\n");
  setPr({ state: "OPEN", statusCheckRollup: [{ name: "build", status: "IN_PROGRESS", conclusion: "" }, { name: "lint", status: "COMPLETED", conclusion: "SUCCESS" }] });
  // Every part is read in one evaluation and retried until all hold together: the lane is redrawn on each refresh,
  // so separate reads could see the old lane for one part and the new one for another (#226).
  const running = `(()=>{const a=s=>{const e=document.querySelector(s);return e?getComputedStyle(e).animationName:''};
    const r={states:${states(br)},flow:a('.fl-lane.mine .fl-s.act.run'),move:a('.fl-lane.mine .fl-pk.run'),
      ring:a('.fl-lane.mine .fl-n.cur .fl-ring'),spin:a('.fl-lane.mine .fl-n[data-n=checks] .fl-spin'),
      chg:!!document.querySelector('.fl-lane.mine .fl-n.chg[data-n=pr]'),sub:document.querySelector('.fl-box .fl-sub')?.textContent||''};
    r.ok=r.states==="done,done,run cur,todo"&&r.flow==="fl-flow"&&r.move==="fl-move"&&r.ring==="fl-ring"&&r.spin==="fl-rot"&&r.chg&&/^1 check running/.test(r.sub);
    return r})()`;
  const runOk = await waitFor(`${running}.ok`, 35000);
  check("PR opened, checks running: dashes flow, a packet travels, the node pulses and spins", runOk, runOk ? await sub() : j(await ev(running)));
  await shot("flow-work-dark.png");
  setPr({ state: "OPEN", statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "FAILURE" }, { name: "lint", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("a check fails", await until("done,done,fail cur,todo") && /^1 check failed/.test(await sub()), await sub());
  setPr({ state: "OPEN", statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("checks pass: ready to merge into develop", await until("done,done,done,wait cur") && /^Ready to merge into develop/.test(await sub()), await sub());
  // merged into develop (merge commit known locally), not yet in main
  sh(repo, "merge", "-q", "--no-ff", "-m", "Merge flow", br);
  const oid = sh(repo, "rev-parse", "HEAD").stdout.trim();
  setPr({ state: "MERGED", mergeCommit: { oid }, statusCheckRollup: [{ name: "build", status: "COMPLETED", conclusion: "SUCCESS" }] });
  check("merged: back on the trunk, the release link waits", await until("done,done,done,done") &&
    await ev(`!!document.querySelector('.fl-box .fl-n[data-n=tag].wait.cur')`) && /^Waiting for the release to main/.test(await sub()), await sub());
  // released: main contains the merge commit
  sh(repo, "branch", "-f", "main", "develop");
  check("released to main: the lane turns released", await waitFor(`${lane(br)}?.classList.contains('shipped')`, 35000) &&
    await ev(`!!document.querySelector('.fl-box .fl-n[data-n=tag].done')`) && /^Released to main/.test(await sub()), await sub());
  // reduced motion: nothing moves
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: "dark" }] });
  check("reduced motion stops the animations", await anim(`.fl-box .fl-s.act`) === "none" &&
    await ev(`[...document.querySelectorAll('.fl-box .fl-pk')].every(p=>getComputedStyle(p).display==='none')`));
  // a session on develop, in Spanish and light: every task's lane, no lane of its own
  sh(repo, "commit", "-q", "--allow-empty", "-m", "Pending");
  await openWork("claude:dev", "es", false);
  check("session on develop: the commits not yet released and every task", await waitFor(`!!document.querySelector('.fl-box .fl-svg')`, 20000) &&
    await waitFor(`!!${lane("feature/5-remote")}`, 40000) && await sub() === "1 commit pendiente de publicar en main" &&
    !(await ev(`!!document.querySelector('.fl-box .fl-lane.mine')`)) && await ev(`document.querySelectorAll('.fl-box .fl-lane').length`) === 4 &&
    await ev(`document.querySelector('.fl-box .wk-h').textContent`) === "Flujo" &&
    /Publicación en main: 1 commit pendiente/.test(await ev(`document.querySelector('.fl-box .fl-n[data-n=tag] title').textContent`)), await sub());
  await shot("flow-work-light-es.png");
  check("no page errors", errs.length === 0, j(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300) + " errors: " + j(errs)); }
fs.writeFileSync(path.join(out, "flow-check.json"), JSON.stringify(results, null, 1));
const nbad = results.filter(r => !r.ok).length;
console.log(nbad ? `${nbad} FAILED` : `all ${results.length} passed`);
done(nbad ? 1 : 0);
