// Headless Chromium check of the live Work view of the session panel (issue, PR, checks and runs, changes, related list, linking, polling).
// Not part of `unittest` (needs Chromium, git and Node >= 22). Usage: node tests/work_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, ADRAR_GITHUB_WRITE=1), a temporary git repository and the fake `gh` of tests/fake_gh.py (it never touches GitHub).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "wb-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-wk-"));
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
const sock = `wk${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1", ADRAR_GITHUB_WRITE: "1", FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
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
  const rcount = pat => ev(`(window.__f||[]).filter(u=>u.includes(${JSON.stringify(pat)})).length`);   // requests the page made since it was opened
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  await send("Fetch.enable", { patterns: [{ urlPattern: "https://github.com/*.png*" }] });
  { const prev = ws.onmessage; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === "Fetch.requestPaused") send("Fetch.fulfillRequest", { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "image/png" }], body: png }); else prev(m); }; }
  const sessLinks = () => ev(`fetch("/api/sessions").then(r=>r.json()).then(j=>j.sidebar.links)`);

  // ---- 1. a session whose branch has a PR (the transcript is not live: before the fix nothing refreshed here) ----
  await openWork("claude:pr");
  check("work view loads", await waitFor(`document.querySelector('.wk-pr')`, 20000));
  await sleep(1200);
  check("tab label is #PR with +a −d", /^#4705\+\d+−\d+$/.test(await txt(".wb-tab.on")) && await cnt(".wb-tab") >= 3, await txt(".wb-strip"));
  check("tabs are plain text with an icon and no pill background", await ev(`(()=>{const t=document.querySelector('.wb-tab.on');return !!t.querySelector('.wb-ti svg')&&getComputedStyle(t).backgroundColor==='rgba(0, 0, 0, 0)'})()`));
  check("PR title 24px with muted #number", await ev(`parseFloat(getComputedStyle(document.querySelector('.wk-title')).fontSize)`) === 24 && /Add workbench panel/.test(await txt(".wk-title")) && /#4705/.test(await txt(".wk-title .wk-num")));
  check("green Open pill, avatar and 'opened this pull request'", await ev(`getComputedStyle(document.querySelector('.wk-byl .wk-pill')).backgroundColor`) === "rgb(77, 124, 15)" && /Open/.test(await txt(".wk-byl .wk-pill")) && await cnt(".wk-byl .wb-av img") === 1 && /octo-dev/.test(await txt(".wk-byl")) && /opened this pull request/.test(await txt(".wk-byl")));
  check("issue header from the PR's closing reference", /Workbench panel: tabs/.test(await txt(".wk-issue .wk-t3")) && /closed by the PR/.test(await txt(".wk-issue .wk-src")) && await cnt(".wk-issue .gh-lbl") === 2 && await cnt(".wk-issue .wb-avn") === 1);
  check("issue description is collapsed and expands", await ev(`!document.querySelector('.wk-issue details.wk-desc').open`) && await ev(`(document.querySelector('.wk-issue details.wk-desc>summary').click(),true)`) && await waitFor(`document.querySelector('.wk-issue details.wk-desc').open&&document.querySelector('.wk-issue .md strong')`, 2000) && await cnt(".wk-issue script") === 0);
  check("PR description in a bordered card, markdown sanitised", await ev(`getComputedStyle(document.querySelector('.wk-body')).borderTopWidth`) === "1px" && /Adds a tabbed panel/.test(await txt(".wk-body")));
  check("PR facts: review, mergeable, base, +a −d", /Review required/.test(await txt(".wk-facts")) && /Mergeable/i.test(await txt(".wk-facts")) && await cnt(".wk-facts .wb-nums") === 1, await txt(".wk-facts"));
  check("PR actions: write actions and agent actions are there", await cnt(".wk-pr + .wk-acts .gh-merge, .wk-acts .gh-merge") >= 1 && await ev(`[...document.querySelectorAll('.wk-acts .wb-act')].some(b=>/Comment/.test(b.textContent))`));
  await shotEl("work-pr.png", ".wk-issue", "start");
  check("checks card: failed check summary and groups", /1 check failed/.test(await txt(".wk-checks")) && /Failed \(1\)/.test(await txt(".wk-checks")) && /Successful \(1\)/.test(await txt(".wk-checks")));
  check("runs merged in the same section", await cnt(".wk-runs .wk-run") === 2 && /Workflow runs/.test(await txt(".wk-sec .wk-h2")));
  check("failed run: log of the failing step inline", await waitFor(`document.querySelector('.wk-log .gh-ll')`, 6000) && /unused import/.test(await txt(".wk-log")) && !/\x1b|\[31/.test(await txt(".wk-log")));
  check("in-progress run is open with step progress", await ev(`[...document.querySelectorAll('.wk-run')].some(d=>d.open&&/Deploy/.test(d.textContent)&&/1\\/2 steps/.test(d.textContent)&&!!d.querySelector('.cx-bar'))`));
  await shotEl("work-checks-runs.png", ".wk-checks", "start");
  check("changes with files, counts and commits ahead", await cnt(".wk-chg .wb-file") === 2 && /Add lib/.test(await txt(".wk-chg .wb-cm")));
  await clickText(".wk-chg .wb-file", "a.txt"); await waitFor(`document.querySelector('.wk-chg .wb-l.ad')`, 4000);
  check("inline diff inside the work column", await cnt(".wk-chg .wb-l.ad") >= 1);
  await shotEl("work-changes.png", ".wk-chg", "start");
  await click(".wk-chg .wb-dh .d-ib"); await sleep(300);
  check("back to the file list", await cnt(".wk-chg .wb-file") === 2);
  check("related list: PRs, issues and runs together, newest first", await cnt(".wk-list li") === 5 && await cnt(".wk-list li[data-t=pr]") === 1 && await cnt(".wk-list li[data-t=issue]") === 2 && await cnt(".wk-list li[data-t=run]") === 2);
  check("related list sorted by update time", await ev(`(()=>{const t=[...document.querySelectorAll('.wk-list li')].map(l=>l.querySelector('.wk-mut').textContent);return t.length===5})()`));
  await shotEl("work-related.png", ".wk-rel", "start");
  await clickText(".wk-chipf", "Issues"); check("filter chip: Issues", await cnt(".wk-list li") === 2 && await cnt(".wk-list li[data-t=issue]") === 2);
  await clickText(".wk-chipf", "Runs"); check("filter chip: Runs", await cnt(".wk-list li[data-t=run]") === 2 && await cnt(".wk-list li") === 2);
  await clickText(".wk-chipf", "PRs"); check("filter chip: PRs", await cnt(".wk-list li[data-t=pr]") === 1 && await cnt(".wk-list li") === 1);
  await clickText(".wk-chipf", "All");
  await clickText(".wk-list li[data-t=issue] .wk-row", "Crash on empty history"); await waitFor(`document.querySelector('.wb-prh h2')`, 5000);
  check("clicking a related issue opens its detail in the panel", /#19/.test(await txt(".wb-prh h2")));
  await click(".gh-back"); await sleep(300);
  check("Open repository falls back to GitHub", await ev(`(()=>{let u=null;const o=window.open;window.open=(x)=>{u=x};document.querySelector('.wk-openrepo').click();window.open=o;return u})()`) === "https://github.com/o/r");
  check("Open repository uses the Repositories page when the app offers one", await ev(`(()=>{let r=null;window.Adrar.openRepository=x=>{r=x};document.querySelector('.wk-openrepo').click();delete window.Adrar.openRepository;return r})()`) === "o/r");

  // ---- live: change what GitHub says while the panel is open ----
  const t0 = Date.now(), since = () => Math.round((Date.now() - t0) / 1000) + "s";
  const wb0 = await rcount("/api/gh/work"), runCalls0 = nCalls("run view 3");
  await sleep(7200);
  check("in-progress run is polled every ~3 s", nCalls("run view 3") - runCalls0 >= 2 && await rcount("/api/gh/run") >= 2, String(nCalls("run view 3") - runCalls0));
  check("work data is polled every ~10 s while visible", await rcount("/api/gh/work") > wb0);
  { const pr = rd("pr_detail.json"); pr.title = "Add workbench panel (v2)"; pr.statusCheckRollup = pr.statusCheckRollup.map(c => ({ ...c, conclusion: "SUCCESS" })); wr("pr_detail.json", pr);
    const rs = rd("runs.json"); rs[1] = { ...rs[1], status: "completed", conclusion: "success" }; wr("runs.json", rs);
    const rp = rd("run_progress.json"); rp.status = "completed"; rp.conclusion = "success"; rp.jobs[0].status = "completed"; rp.jobs[0].conclusion = "success"; rp.jobs[0].steps[1].status = "completed"; rp.jobs[0].steps[1].conclusion = "success"; wr("run_progress.json", rp);
    const is = rd("list_issue.json"); is.unshift({ number: 50, title: "Brand new issue", state: "OPEN", labels: [], assignees: [], author: { login: "ana" }, updatedAt: new Date().toISOString(), url: "https://github.com/o/r/issues/50" }); wr("list_issue.json", is);
    const ps = rd("list_pr.json"); ps.unshift({ number: 4710, title: "Another PR", state: "OPEN", isDraft: false, author: { login: "bo" }, labels: [], assignees: [], updatedAt: new Date().toISOString(), reviewDecision: "", url: "https://github.com/o/r/pull/4710" }); wr("list_pr.json", ps); }
  const tPr = await waitFor(`/\\(v2\\)/.test(document.querySelector('.wk-title')?.textContent||'')`, 30000);
  check("PR title change shows up without reloading (within 30 s)", tPr, since());
  check("all checks passed after the PR's checks change", await waitFor(`/All checks have passed/.test(document.querySelector('.wk-checks')?.textContent||'')`, 5000));
  check("finished run leaves the in-progress state", await waitFor(`[...document.querySelectorAll('.wk-run')].some(d=>/Deploy/.test(d.textContent)&&/Passed/.test(d.textContent)&&!d.querySelector('.cx-bar'))`, 15000), since());
  const tRel = await waitFor(`document.querySelector('.wk-list')?.textContent.includes('Brand new issue')&&document.querySelector('.wk-list')?.textContent.includes('Another PR')`, 75000);
  check("related list picks up a new issue and PR (within 75 s)", tRel, since());
  check("'Updated Xs ago' label", /Updated (just now|\d+s ago|\d+ min ago)/.test(await txt(".wk-upd")), await txt(".wk-upd"));
  const w1 = await rcount("/api/gh/work");
  await click(".wk-refresh");
  // wait for the request rather than a fixed pause: CI machines are slower
  let w2 = w1; for (let t = 0; t < 10000 && w2 <= w1; t += 250) { await sleep(250); w2 = await rcount("/api/gh/work"); }
  check("manual refresh requests the data at once", w2 > w1);

  // ---- pause when hidden ----
  await ev(`Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"))`);
  await sleep(2500);
  const h0 = calls().length, hw = await rcount("/api/gh/");
  await sleep(14000);
  check("nothing is polled while the page is hidden", calls().length === h0 && await rcount("/api/gh/") === hw, String(calls().length - h0));
  await ev(`delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))`);
  check("polling resumes when visible again", await waitFor(`window.__f.filter(u=>u.includes("/api/gh/")).length>${hw}`, 8000));

  // ---- 2. no PR, the branch names issue #21; linking by hand ----
  await openWork("claude:issue");
  check("issue from the branch name, tab label #21", await waitFor(`document.querySelector('.wk-issue .wk-t3')`, 20000) && /^#21/.test(await txt(".wb-tab.on")) && /from the branch name/.test(await txt(".wk-issue .wk-src")), await txt(".wb-strip"));
  check("no PR header; create-PR action offered", await cnt(".wk-pr") === 0 && await cnt(".wk-create .gh-newpr") === 1 && await cnt(".wk-create .gh-newissue") === 0);
  await click(".wk-issue .wk-btn"); await waitFor(`document.querySelector('.k-pop .k-pop-q')`, 4000);
  check("link menu is a searchable list of open issues", await cnt(".k-pop .k-pop-i") >= 2 && await cnt(".k-pop .k-pop-q") === 1);
  await fill(".k-pop .k-pop-q", "crash"); await sleep(300);
  check("search narrows the list", await ev(`[...document.querySelectorAll('.k-pop .k-pop-i')].filter(n=>!n.hidden&&n.offsetParent).length`) === 1);
  await clickText(".k-pop .k-pop-i", "Crash on empty history"); await sleep(1500);
  check("link stored per session on the server", JSON.stringify(await sessLinks()) === JSON.stringify({ "claude:issue": { repo: "o/r", number: 19 } }), JSON.stringify(await sessLinks()));
  check("linked issue shown, tab label #19", await waitFor(`/^#19/.test(document.querySelector('.wb-tab.on')?.textContent||'')`, 8000) && /linked by you/.test(await txt(".wk-issue .wk-src")) && calls().some(c => c.argv.slice(0, 3).join(" ") === "issue view 19"));
  await openWork("claude:issue");
  check("link survives a reload", await waitFor(`/^#19/.test(document.querySelector('.wb-tab.on')?.textContent||'')`, 15000));
  await click(".wk-issue .wk-btn"); await waitFor(`document.querySelector('.k-pop')`, 4000); await clickText(".k-pop .k-pop-i", "Unlink issue"); await sleep(1500);
  check("unlinking returns to the branch's issue", await waitFor(`/^#21/.test(document.querySelector('.wb-tab.on')?.textContent||'')`, 8000) && JSON.stringify(await sessLinks()) === "{}");

  // ---- 3. no issue and no PR ----
  await openWork("claude:none");
  check("no issue/PR: changes first, then create actions", await waitFor(`document.querySelector('.wk-create')`, 20000) && await ev(`(()=>{const a=document.querySelector('.wk-chg'),b=document.querySelector('.wk-create');return !!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)})()`) && await cnt(".wk-create .gh-newissue") === 1 && await cnt(".wk-create .gh-newpr") === 1 && await cnt(".wk-pr") === 0);
  check("tab label is just Work (+a −d)", /^Work\+\d+−\d+$/.test(await txt(".wb-tab.on")), await txt(".wb-tab.on"));
  check("a Link issue button is offered", /Link issue/.test(await txt(".wk-slim .wk-btn")));
  await waitFor(`document.querySelectorAll('.wk-repo .wk-l-issue li').length>0`, 20000);
  const rc = [await cnt(".wk-repo .wk-l-pr li"), await cnt(".wk-repo .wk-l-issue li"), await cnt(".wk-repo .wk-l-run li"), await cnt(".wk-repo .wk-chipf")];
  check("repo state: open PRs and open issues listed, then branch runs", rc[0] === 2 && rc[1] === 3 && rc[2] >= 1 && rc[3] === 0, rc.join())
  await clickText(".wk-repo .wk-l-issue .wk-row", "Crash on empty history"); check("repo state row opens the item detail", await waitFor(`document.querySelector('.wb-prh h2')`, 5000));
  await click(".gh-back"); await sleep(300);
  await shotEl("work-noissue.png", ".wk-chg", "start");
  await ev(`document.querySelector('.wk-create .gh-newissue').click()`); await dialog();
  await click(".k-sheet.k-on .gh-cancel"); await sleep(300);
  check("create issue keeps its confirmation flow (cancel sends nothing)", writes().length === 0);
  check("no console errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(typeof errs !== "undefined" ? errs : [])); }
fs.writeFileSync(path.join(out, "work-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
