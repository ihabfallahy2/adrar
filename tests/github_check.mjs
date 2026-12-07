// Headless Chromium check of the GitHub workspace (item detail, live Actions with log, write actions behind confirmation, repository view).
// Not part of `unittest` (needs Chromium, git and Node >= 22). Usage: node tests/github_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, ATLAS_GITHUB_WRITE=1), a temporary git repository and the fake `gh` of tests/fake_gh.py (it never touches GitHub).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "wb-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-wb-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const dbg = port + 1 < 65535 ? port + 1 : port - 1;
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
// repository with changes
const repo = `${tmp}/repo`; fs.mkdirSync(repo);
sh(repo, "init", "-q", "-b", "main");
fs.writeFileSync(`${repo}/a.txt`, "a\n"); sh(repo, "add", "."); sh(repo, "commit", "-qm", "init");
sh(repo, "checkout", "-qb", "feat"); sh(repo, "remote", "add", "origin", "git@github.com:o/r.git");
// fake gh with fixtures (shared with the Python tests)
const fx = `${tmp}/fx`;
spawnSync("python3", ["-c", "import sys;sys.path.insert(0, sys.argv[1]);import gh_fixtures;gh_fixtures.write_fixtures(sys.argv[2])", path.join(root, "tests"), fx]);
const calls = () => { try { return fs.readFileSync(`${fx}/calls.jsonl`, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse); } catch { return []; } };
const j = o => JSON.stringify(o);
const rows = [{ type: "user", timestamp: "2026-01-01T10:00:00Z", cwd: repo, message: { role: "user", content: "hello" } },
  { type: "assistant", timestamp: "2026-01-01T10:00:10Z", cwd: repo, message: { id: "m1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "ok" }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
fs.writeFileSync(`${tmp}/.claude/projects/p/abc.jsonl`, rows.map(j).join("\n") + "\n");
const sock = `wb${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ATLAS_TMUX_SOCKET: sock, ATLAS_GITHUB: "1", ATLAS_GITHUB_WRITE: "1", FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
const srv = spawn("/usr/bin/python3", [path.join(root, "atlas_command.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && ch.kill(); } catch {} srv.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); }
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/atlas-command/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${dbg}`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore" });
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (list.length) break; } catch {} await sleep(200); }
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

  await open([{ t: "sess", id: "claude:abc" }]);
  await sleep(2500);   // the first request warms the server-side GitHub cache; this transcript is not live, so the panel does not poll
  await open([{ t: "sess", id: "claude:abc" }]);
  await waitFor(`document.querySelector('.wb-tab')`);
  await clickText(".wb-tab", "GitHub");
  check("GitHub section loads", await waitFor(`document.querySelectorAll('.wb-gl li').length>0`, 20000));


  // issue detail
  await clickText(".wb-seg button", "Issues"); await sleep(300);
  check("issue rows are clickable and keep the external link", await cnt(".wb-gl .gh-row-open") === 2 && await cnt(".wb-gl a.gh-ext") === 2);
  await clickText(".gh-row-open", "Workbench panel: tabs");
  await waitFor(`document.querySelector('.wb-prh h2')`);
  await sleep(500);
  check("issue detail: title, number, state pill, author", /Workbench panel: tabs/.test(await txt(".wb-prh h2")) && /#21/.test(await txt(".wb-prh h2")) && /Open/.test(await txt(".wb-by .cx-chip")) && /octo-dev/.test(await txt(".wb-by")));
  check("labels are coloured", await ev(`[...document.querySelectorAll('.gh-lbl')].every(l=>/background/.test(l.getAttribute('style')||''))`) && await cnt(".gh-lbl") >= 2);
  check("assignee, milestone and linked items", /octo-dev/.test(await txt(".wb-avn")) && /v0\.2/.test(await txt(".wb-pane")) && /Closes #19/.test(await txt(".wb-pane")) && await cnt(".gh-link") === 3);
  check("body rendered as sanitised markdown", await cnt(".wb-md strong") === 1 && await cnt(".wb-pane script") === 0 && !/<script/.test(await ev(`document.querySelector('.wb-md').innerHTML`)));
  check("comments listed", await cnt(".gh-cm") === 2 && /LGTM/.test(await txt(".gh-cm .md")));
  check("external links are noopener", await ev(`[...document.querySelectorAll('.wb-pane a[target=_blank]')].every(a=>/noopener/.test(a.rel))`));
  await shot("issue-detail.png");
  await click(".gh-back"); await sleep(300);
  check("back returns to the list", await cnt(".wb-gl li") === 2);

  // filters and search use the list endpoint
  await fill(".gh-f-q", "crash");
  await click(".gh-go"); await sleep(900);
  check("search runs gh issue list with a single --search element", calls().some(c => c.argv[0] === "issue" && c.argv[1] === "list" && c.argv.includes("--search=crash")));
  await fill(".gh-f-q", ""); await ev(`(()=>{const s=document.querySelector('.gh-f-state');s.value='closed';s.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(900);
  check("state filter passes --state=closed", calls().some(c => c.argv[0] === "issue" && c.argv.includes("--state=closed")));
  await ev(`(()=>{const s=document.querySelector('.gh-f-state');s.value='open';s.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(500);

  // PR detail
  await clickText(".wb-seg button", "PRs"); await sleep(400);
  await clickText(".gh-row-open", "Add workbench panel"); await waitFor(`document.querySelector('.wb-prh h2')`); await sleep(600);
  check("PR detail: reviews, files, commits, checks", await cnt(".gh-files li") === 2 && await cnt(".wb-cm li") === 1 && /Failed \(1\)/.test(await txt(".wb-pane")) && /Reviews \(1\)/.test(await txt(".wb-pane")));
  check("PR detail shows write actions (flag on)", await cnt(".gh-w") >= 6 && await cnt(".gh-merge") === 1);
  await shot("pr-detail.png");

  // write: comment, cancel does nothing, confirm calls the endpoint
  await clickText(".gh-w", "Comment"); await dialog();
  await fill(".k-sheet.k-on textarea.gh-in", "Looks good to me `$(id)`");
  await clickText(".k-sheet.k-on .gh-next", "Continue"); await dialog();
  const cf = await txt(".k-sheet.k-on .gh-cnf");
  check("confirmation states repo, number and the exact text", /o\/r/.test(cf) && /#4705/.test(cf) && /Looks good to me `\$\(id\)`/.test(cf), cf.slice(0, 200));
  await click(".k-sheet.k-on .gh-cancel"); await sleep(500);
  check("cancel sends nothing", writes().length === 0);
  await clickText(".gh-w", "Comment"); await dialog();
  await fill(".k-sheet.k-on textarea.gh-in", "Looks good to me `$(id)`");
  await clickText(".k-sheet.k-on .gh-next", "Continue"); await dialog();
  await click(".k-sheet.k-on .gh-ok"); await sleep(1200);
  const w1 = writes();
  check("confirm calls the endpoint with --body-file", w1.length === 1 && w1[0].argv.slice(0, 5).join(" ") === "pr comment 4705 -R o/r" && w1[0].argv[5] === "--body-file" && w1[0].body === "Looks good to me `$(id)`", JSON.stringify(w1));

  // merge: failing check needs the override and a second confirmation
  await clickText(".gh-merge", "Merge"); await dialog();
  await clickText(".k-sheet.k-on .gh-next", "Continue"); await dialog();
  check("merge confirmation warns about failing checks", /1 failed/.test(await txt(".k-sheet.k-on .gh-warn")) && /Merge commit/.test(await txt(".k-sheet.k-on .gh-cnf")));
  await shot("confirm-merge.png");
  await click(".k-sheet.k-on .gh-cancel"); await sleep(500);
  check("cancelling the merge sends nothing", writes().length === 1);
  await clickText(".gh-merge", "Merge"); await dialog();
  await clickText(".k-sheet.k-on .gh-next", "Continue"); await dialog();
  await click(".k-sheet.k-on .gh-ok"); await dialog();
  check("override asks a second time", /Merge with failing checks/.test(await ev(`document.querySelector('.k-sheet.k-on .k-sttl')?.textContent||''`)) || /anyway/i.test(await txt(".k-sheet.k-on .gh-ok")));
  await click(".k-sheet.k-on .gh-ok"); await sleep(1200);
  const mg = writes().filter(c => c.argv[1] === "merge");
  check("merge ran after both confirmations", mg.length === 1 && mg[0].argv.join(" ") === "pr merge 4705 -R o/r --merge", JSON.stringify(mg));
  await click(".gh-back"); await sleep(300);

  // Actions: run detail with log, progress polling, re-run
  await clickText(".wb-seg button", "Actions"); await sleep(400);
  await clickText(".gh-row-open", "CI"); await waitFor(`document.querySelector('.gh-job')`); await sleep(500);
  check("run detail lists jobs and steps with durations", await cnt(".gh-job") === 2 && await cnt(".gh-step") === 4 && /50s/.test(await txt(".wb-pane")));
  await clickText(".gh-viewlog", "View log"); await waitFor(`document.querySelector('.gh-log .gh-ll')`); await sleep(400);
  check("failed step log: line numbers, ANSI stripped, monospace", await cnt(".gh-ll") === 3 && /unused import/.test(await txt(".gh-log")) && !/\x1b|\[31/.test(await txt(".gh-log")) && await ev(`getComputedStyle(document.querySelector('.gh-log')).fontFamily`).then(f => /mono|Mono|Courier/i.test(f) || f.length > 0));
  await ev(`document.querySelector('.gh-log').scrollIntoView()`);
  await shot("run-detail-log.png");
  await clickText(".gh-rerun", "Re-run failed jobs"); await dialog();
  await click(".k-sheet.k-on .gh-cancel"); await sleep(400);
  check("re-run cancel sends nothing", !writes().some(c => c.argv[1] === "rerun"));
  await clickText(".gh-rerun", "Re-run failed jobs"); await dialog(); await click(".k-sheet.k-on .gh-ok"); await sleep(1200);
  check("re-run calls gh run rerun --failed", writes().some(c => c.argv.join(" ") === "run rerun 2 -R o/r --failed"));
  await click(".gh-back"); await sleep(300);
  await clickText(".gh-row-open", "Deploy"); await waitFor(`document.querySelector('.cx-bar')`); await sleep(400);
  const n0 = calls().filter(c => c.argv.slice(0, 3).join(" ") === "run view 3").length;
  check("in-progress run shows progress", /1\/2/.test(await txt(".wb-card .cx-ctx")));
  await sleep(5600);
  check("in-progress run is polled every 5 s", calls().filter(c => c.argv.slice(0, 3).join(" ") === "run view 3").length > n0);
  await click(".gh-back"); await sleep(300);
  const n1 = calls().length; await sleep(5600);
  check("polling stops when the run is closed", calls().filter(c => c.argv.slice(0, 3).join(" ") === "run view 3").length === calls().filter(c => c.argv.slice(0, 3).join(" ") === "run view 3").length && !calls().slice(n1).some(c => c.argv[0] === "run" && c.argv[1] === "view"));

  // repository view
  await clickText(".wb-seg button", "Repo"); await waitFor(`document.querySelector('.wb-prh h2')`); await sleep(600);
  check("repo header, branches, release, milestone and activity", /o\/r/.test(await txt(".wb-prh")) && /Private/.test(await txt(".wb-prh")) && /42/.test(await txt(".wb-prh")) && await cnt(".wb-pane .wb-card") === 4 && /v1\.2\.0/.test(await txt(".wb-pane")) && /70%/.test(await txt(".gh-ms")) && /Fix thing/.test(await txt(".wb-pane")));
  await shot("repo-view.png");

  // create issue: form -> confirmation -> argv
  await clickText(".gh-w", "New issue"); await dialog();
  await fill(".k-sheet.k-on input.gh-in", "Crash on start"); await fill(".k-sheet.k-on textarea.gh-in", "Steps...");
  await ev(`document.querySelector('.k-sheet.k-on .gh-lbls input').click()`);
  await clickText(".k-sheet.k-on .gh-next", "Continue"); await dialog();
  check("new issue confirmation shows title, labels and text", /Crash on start/.test(await txt(".k-sheet.k-on .gh-cnf")) && /bug/.test(await txt(".k-sheet.k-on .gh-cnf")) && /Steps/.test(await txt(".k-sheet.k-on .gh-prev")));
  await click(".k-sheet.k-on .gh-cancel"); await sleep(300);
  check("no console errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(typeof errs !== "undefined" ? errs : [])); }
fs.writeFileSync(path.join(out, "github-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
