// Headless Chromium check of the workbench panel (tabs, Work view with diff viewer and PR, terminal, mobile sheet).
// Not part of `unittest` (needs Chromium, git, tmux and Node >= 22). Usage: node tests/workbench_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket), a temporary git repository and a fake `gh`.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "wb-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-wb-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
// repository with changes
const repo = `${tmp}/repo`; fs.mkdirSync(repo);
sh(repo, "init", "-q", "-b", "main");
fs.writeFileSync(`${repo}/app.py`, Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n") + "\n");
fs.writeFileSync(`${repo}/old.txt`, "bye\n");
sh(repo, "add", "."); sh(repo, "commit", "-qm", "init");
sh(repo, "checkout", "-qb", "feat");
fs.writeFileSync(`${repo}/lib.py`, "x = 1\n"); sh(repo, "add", "."); sh(repo, "commit", "-qm", "Add lib");
sh(repo, "remote", "add", "origin", "git@github.com:o/r.git");
fs.writeFileSync(`${repo}/app.py`, Array.from({ length: 30 }, (_, i) => i === 5 ? "line FIVE" : i === 20 ? "line 20\nextra" : `line ${i}`).join("\n") + "\n");
fs.unlinkSync(`${repo}/old.txt`);
fs.writeFileSync(`${repo}/new.md`, "# New\nhello\n");
// fake gh
fs.mkdirSync(`${tmp}/bin`);
const j = o => JSON.stringify(o);
const checks = [
  ...Array.from({ length: 40 }, (_, i) => ({ name: `build-${i}`, status: "COMPLETED", conclusion: "SUCCESS", detailsUrl: "https://github.com/o/r/actions/runs/1" })),
  { name: "lint", status: "COMPLETED", conclusion: "FAILURE", detailsUrl: "https://github.com/o/r/actions/runs/2" },
  { name: "e2e", status: "IN_PROGRESS", conclusion: "" }, { name: "docs", status: "COMPLETED", conclusion: "SUCCESS" }];
fs.writeFileSync(`${tmp}/pr.json`, j({ number: 4705, title: "Add workbench panel", state: "OPEN", isDraft: false, url: "https://github.com/o/r/pull/4705", reviewDecision: "REVIEW_REQUIRED",
  mergeable: "MERGEABLE", statusCheckRollup: checks, closingIssuesReferences: [{ number: 21, url: "https://github.com/o/r/issues/21" }],
  body: "## Summary\n\nAdds a **tabbed** panel.\n\n- Changes with `diff`\n- Pull request tab\n\n<script>alert(1)</script>\n[docs](https://example.com)", author: { login: "octo-dev" }, latestReviews: [{ author: { login: "ana" } }], reviewRequests: [{ login: "bad login!" }],
  createdAt: new Date(Date.now() - 12 * 60e3).toISOString(), comments: [{}, {}, {}], changedFiles: 5, additions: 23, deletions: 9, baseRefName: "main" }));
fs.writeFileSync(`${tmp}/runs.json`, j([{ databaseId: 1, name: "CI", status: "completed", conclusion: "failure", url: "https://github.com/o/r/actions/runs/2", createdAt: new Date(Date.now() - 3600e3).toISOString(), event: "push", headBranch: "feat" },
  { databaseId: 2, name: "Deploy", status: "in_progress", conclusion: "", url: "https://github.com/o/r/actions/runs/3", createdAt: new Date().toISOString(), event: "push", headBranch: "main" },
  { databaseId: 3, name: "CI", status: "completed", conclusion: "success", url: "https://github.com/o/r/actions/runs/4", createdAt: new Date(Date.now() - 86400e3).toISOString(), event: "push", headBranch: "main" }]));
fs.writeFileSync(`${tmp}/prs.json`, j([{ number: 4705, title: "Add workbench panel", author: { login: "octo-dev" }, isDraft: false, updatedAt: new Date(Date.now() - 600e3).toISOString(), reviewDecision: "", url: "https://github.com/o/r/pull/4705" },
  { number: 4700, title: "Fix flaky test", author: { login: "ana" }, isDraft: true, updatedAt: new Date(Date.now() - 7200e3).toISOString(), reviewDecision: "APPROVED", url: "https://github.com/o/r/pull/4700" }]));
fs.writeFileSync(`${tmp}/issues.json`, j([{ number: 21, title: "Workbench panel: tabs", labels: [{ name: "enhancement" }, { name: "ui" }], assignees: [{ login: "octo-dev" }], updatedAt: new Date(Date.now() - 86400e3).toISOString(), url: "https://github.com/o/r/issues/21" },
  { number: 19, title: "Crash on empty history", labels: [{ name: "bug" }], assignees: [], updatedAt: new Date(Date.now() - 5 * 86400e3).toISOString(), url: "https://github.com/o/r/issues/19" }]));
fs.writeFileSync(`${tmp}/bin/gh`, `#!/bin/sh
case "$1 $2" in
"pr view") cat ${tmp}/pr.json;; "run view") echo '{"databaseId":1,"name":"CI","status":"completed","conclusion":"failure","jobs":[]}';; "run list") cat ${tmp}/runs.json;; "pr list") cat ${tmp}/prs.json;; "issue list") cat ${tmp}/issues.json;;
esac
`, { mode: 0o755 });
// Claude transcript for the repo
const tools = ["Bash", "Bash", "Bash", "Read", "Read", "Edit", "Grep"];
const rows = [{ type: "user", timestamp: "2026-01-01T10:00:00Z", cwd: repo, message: { role: "user", content: "hello" } },
  ...tools.map((n, i) => ({ type: "assistant", timestamp: `2026-01-01T10:00:${10 + i}Z`, cwd: repo, message: { id: "m" + i, role: "assistant", model: "claude-test", content: [
    { type: "tool_use", id: "t" + i, name: n, input: n === "Bash" ? { command: "ls " + i } : n === "Grep" ? { pattern: "foo" } : { file_path: `${repo}/app.py` } }] } }))];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
fs.writeFileSync(`${tmp}/.claude/projects/p/abc.jsonl`, rows.map(j).join("\n") + "\n");
const sock = `wb${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1", PATH: `${tmp}/bin:${process.env.PATH}` };
spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", "adrar-claude-wb", "-c", repo, "-x", "100", "-y", "30", "sh"], { env });
{ const pp = spawnSync("tmux", ["-L", sock, "display-message", "-p", "-t", "adrar-claude-wb", "#{pane_pid}"], { env }).stdout.toString().trim();
  fs.mkdirSync(`${tmp}/.claude/sessions`, { recursive: true }); fs.writeFileSync(`${tmp}/.claude/sessions/${pp}.json`, j({ sessionId: "abc" })); }   // links the terminal to the transcript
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

  // session view: overview and changes
  await open([{ t: "sess", id: "claude:abc" }]);
  await waitFor(`document.querySelector('.wb-tab')?.textContent==='Overview'`);
  check("panel open with tab strip", await ev(`document.querySelectorAll('.wb-tab').length`) >= 3, await ev(`[...document.querySelectorAll('.wb-tab')].map(e=>e.textContent).join('|')`));
  check("Work tab shows +/- counts", /\+\d+.*−\d+/.test(await ev(`document.querySelectorAll('.wb-tab')[1].textContent`)));
  check("activity is one summary line", /actions · Bash 3/.test(await ev(`document.querySelector('.wb-sum')?.textContent||''`)), await ev(`document.querySelector('.wb-sum')?.textContent`));
  check("only 3 recent actions until Show all", await ev(`document.querySelectorAll('.wb-pane .cx-tl li').length`) === 3);
  await shot("overview.png");
  await clickText(".wb-more", "Show all");
  check("Show all expands the timeline", await ev(`document.querySelectorAll('.wb-pane .cx-tl li').length`) === 7);
  await clickText(".wb-tab", "Work"); await sleep(1200);
  check("files grouped, session-touched marker", await ev(`document.querySelectorAll('.wb-file').length`) === 3 && await ev(`document.querySelectorAll('.wb-me').length`) === 1);
  check("commits ahead listed", /Add lib/.test(await ev(`document.querySelector('.wb-cm')?.textContent||''`)));
  await clickText(".wb-file", "app.py"); await sleep(900);
  check("inline diff with colouring and hunk header", await ev(`document.querySelectorAll('.wb-l.ad').length`) >= 2 && await ev(`document.querySelectorAll('.wb-l.de').length`) >= 1 && await ev(`document.querySelectorAll('.wb-l.hk').length`) >= 1);
  await shot("changes-diff.png");
  await click(".wb-dh .d-ib"); await sleep(300);
  check("back returns to the list", await ev(`document.querySelectorAll('.wb-file').length`) === 3);
  // tab remembered per session
  await open([{ t: "sess", id: "claude:abc" }]);
  await dump("remembered");
  check("active tab remembered", await ev(`document.querySelectorAll('.wb-tab')[1]?.classList.contains('on')`), await ev(`[...document.querySelectorAll('.wb-tab')].map(e=>e.textContent+(e.classList.contains('on')?'*':'')).join('|')`));

  // terminal view: PR, GitHub, agent actions, chips, terminal
  await open([]);
  await ev(`openTerm(lastTerms.find(t=>t.name==="adrar-claude-wb")||{name:"adrar-claude-wb",agent:"claude"})`);
  await waitFor(`document.querySelectorAll('.wbchip').length===2`);
  await dump("term");
  if (process.env.WB_DEBUG) console.log(await ev(`fetch("/api/context?term=adrar-claude-wb").then(r=>r.text()).then(t=>t.slice(0,1500))`), await ev(`document.querySelector('.wb-strip')?.textContent`));
  check("chips above the composer", await ev(`document.querySelectorAll('.wbchip').length`) === 2, await ev(`[...document.querySelectorAll('.wbchip')].map(e=>e.textContent).join('|')`));
  await clickText(".wbchip", "#4705"); await waitFor(`document.querySelector('.wk-pr')`);
  check("PR chip opens the Work tab", await ev(`/^#4705/.test(document.querySelector('.wb-tab.on')?.textContent)`));
  check("PR title, state and markdown body", await ev(`!!document.querySelector('.wk-title')`) && await ev(`!!document.querySelector('.wk-body strong')`) && await ev(`document.querySelectorAll('.wk-body script').length`) === 0);
  check("checks grouped with counts", /Failed \(1\)/.test(await ev(`document.querySelector('.wb-pane')?.textContent`)) && /Successful \(41\)/.test(await ev(`document.querySelector('.wb-pane')?.textContent`)));
  check("external links are noopener", await ev(`[...document.querySelectorAll('.wb-pane a[target=_blank]')].every(a=>/noopener/.test(a.rel))`));
  await shot("pr.png");
  await clickText(".wb-act", "Fix failing checks");
  const v = await ev(`document.querySelector('.composer textarea').value`);
  check("agent action prefills the composer, not sent", /#4705/.test(v) && /lint/.test(v), v);
  await waitFor(`document.querySelectorAll('.wk-list li').length>0`, 15000);
  await clickText(".wk-chipf", "Issues"); await sleep(300);
  check("related issues with labels and Work on button", await ev(`document.querySelectorAll('.wk-list li[data-t=issue]').length`) === 2 && await ev(`!!document.querySelector('.wk-list li[data-t=issue] .wb-act')`) && await clickText(".wk-list .wb-act", "Work on #21"));
  check("Work on #N prefills", /issue #21: Workbench panel: tabs/.test(await ev(`document.querySelector('.composer textarea').value`)));
  await shot("work-related.png");
  await clickText(".wk-chipf", "Runs"); await sleep(300);
  check("failed run offers Investigate", await ev(`[...document.querySelectorAll('.wb-act')].some(b=>b.textContent==='Investigate this failure')`));
  const shellTabs = `[...document.querySelectorAll('.wb-tab')].filter(e=>/^Shell/.test(e.textContent)).length`;
  const nSh0 = await ev(shellTabs);
  await clickText(".wb-tab", "Terminal"); await waitFor(`!!document.querySelector('.wb-term .xterm')`, 8000); await sleep(800);
  check("terminal tab mounts xterm", await ev(`!!document.querySelector('.wb-term .xterm')`));
  const sideNm = await ev(`Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>/wbSide/.test(k))||'null')||'{}'))[0]||''`);
  check("terminal tab is a separate shell, never the agent", !!sideNm && sideNm !== "adrar-claude-wb" && await ev(`(cache.shells||[]).some(x=>x.name===${j(sideNm)}&&x.parent==='adrar-claude-wb')`), sideNm);
  check("terminal shell is not duplicated as a Shell tab", await ev(shellTabs) === nSh0);
  const nPar = await ev(`(cache.shells||[]).filter(x=>x.parent==='adrar-claude-wb').length`);
  await clickText(".wb-tab", "Overview"); await sleep(300);
  await clickText(".wb-tab", "Terminal"); await sleep(1200);
  check("terminal tab reuses its shell", await ev(`(cache.shells||[]).filter(x=>x.parent==='adrar-claude-wb').length`) === nPar && await ev(`Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>/wbSide/.test(k)))))[0]`) === sideNm && await ev(`!!document.querySelector('.wb-term .xterm')`));
  await shot("terminal-tab.png");
  // links button: a long sign-in address folded over several rows comes back whole and is copied on click
  const longUrl = "https://example.test/login/device?code=" + "a1b2c3d4".repeat(30);
  spawnSync("tmux", ["-L", sock, "send-keys", "-t", sideNm, `printf '%s\\n' 'Open ${longUrl}'`, "Enter"]); await sleep(900);
  check("terminal shows a Links button", await ev(`!!document.querySelector('.wb-term .xt-links')`));
  await ev(`document.querySelector('.wb-term .xt-links').click()`); await waitFor(`!!document.querySelector('.k-pop [role=option]')`, 5000);
  check("Links lists the folded address whole", await ev(`[...document.querySelectorAll('.k-pop [role=option]')].length`) >= 1 && await ev(`fetch('/api/term/links?name='+encodeURIComponent(${j(sideNm)})).then(r=>r.json()).then(d=>d.links[0])`) === longUrl);
  await ev(`(document.activeElement||document).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await waitFor(`!document.querySelector('.k-pop')`, 3000);
  check("Links menu closes with Esc", await ev(`!document.querySelector('.k-pop')`));
  await clickText(".wb-tab", "Overview"); await sleep(300);
  check("leaving the tab cleans up xterm", await ev(`document.querySelectorAll('.wb-term .xterm').length`) === 0);
  // avatars (GitHub data only), '+' tabs, agent actions in the read-only session view
  await send("Fetch.enable", { patterns: [{ urlPattern: "https://github.com/*.png*" }] });
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const reqs = []; const prev = ws.onmessage;
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === "Fetch.requestPaused") { reqs.push(d.params.request.url); send("Fetch.fulfillRequest", { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "image/png" }], body: png }); } else prev(m); };
  await clickText(".wb-tab", "#4705"); await waitFor(`document.querySelector('.wk-pr')`); await sleep(600);
  check("PR author avatar 20px from github.com", await ev(`(()=>{const i=document.querySelector('.wk-byl .wb-av img');return !!i&&i.getAttribute('src')==='https://github.com/octo-dev.png?size=40'&&i.loading==='lazy'&&i.referrerPolicy==='no-referrer'&&document.querySelector('.wk-byl .wb-av').getBoundingClientRect().width===20})()`));
  check("reviewers shown, invalid login falls back to initial", await ev(`document.querySelectorAll('.wk-facts .wb-avn').length`) === 2 && await ev(`document.querySelectorAll('.wk-facts .wb-avn img').length`) === 1, await ev(`[...document.querySelectorAll('.wk-facts .wb-avn')].map(e=>e.textContent).join('|')`));
  await shot("pr-avatars.png");
  await clickText(".wk-chipf", "PRs"); await sleep(300);
  check("related PR list avatars", await ev(`document.querySelectorAll(".wk-list .wb-av img").length`) >= 1, await ev(`document.querySelector(".wb-pane").innerHTML.slice(0,600)`));
  check("no image outside GitHub avatars", reqs.every(u => /^https:\/\/github\.com\/[A-Za-z0-9-]+\.png\?size=40$/.test(u)), JSON.stringify(reqs));
  // '+' menu
  await clickText(".wb-tab", "Overview"); await sleep(300);
  await click(".wb-plus"); await waitFor(`document.querySelector('.k-cmenu')`); await sleep(500);
  check("+ menu offers Shell here and Run command", await ev(`document.querySelector('.k-cmenu')?.textContent`).then(t => /Shell here/.test(t) && /Run command/.test(t)));
  await shot("plus-menu.png");
  await clickText(".k-cmenu *", "Shell here"); await waitFor(`[...document.querySelectorAll('.wb-tab')].some(e=>e.textContent.startsWith('Shell'))`);
  await sleep(1800);
  check("Shell here opens a Shell tab with xterm", await ev(`document.querySelector('.wb-tab.on')?.textContent.startsWith('Shell')`) && await ev(`!!document.querySelector('.wb-term .xterm')`));
  await click(".wb-plus"); await waitFor(`document.querySelector('.k-cmenu')`); await sleep(300);
  await clickText(".k-cmenu *", "Run command"); await waitFor(`document.querySelector('.k-sheet input.d-rn')`); await sleep(300);
  check("command input limited to 500", await ev(`document.querySelector('.k-sheet input.d-rn').maxLength`) === 500);
  await ev(`(()=>{const i=document.querySelector('.k-sheet input.d-rn');i.value='python3 -m http.server 0';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`);
  await waitFor(`[...document.querySelectorAll('.wb-tab')].some(e=>e.textContent.startsWith('Run: python3'))`); await sleep(2500);
  check("Run tab labelled and streaming", await ev(`document.querySelector('.wb-tab.on')?.textContent`).then(t => /Run: python3 -m http\.s/.test(t)) && await ev(`!!document.querySelector(".wb-term .xterm")`), await ev(`[...document.querySelectorAll('.wb-tab')].map(e=>e.textContent+(e.classList.contains('on')?'*':'')).join('|')+' ## '+document.querySelector('.wb-term')?.textContent.slice(0,100)+' ## '+(document.querySelector('.xterm-rows')?.textContent||'').trim().slice(0,80)`));
  await shot("run-tab.png");
  await click(".wb-plus"); await waitFor(`document.querySelector('.k-cmenu')`); await sleep(300);
  await clickText(".k-cmenu *", "Run command"); await waitFor(`document.querySelector('.k-sheet input.d-rn')`); await sleep(300);
  await ev(`(()=>{const i=document.querySelector('.k-sheet input.d-rn');i.value='ls -la; exit 3';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`);
  await waitFor(`[...document.querySelectorAll('.wb-tab')].some(e=>/exited 3/.test(e.textContent))`, 9000);
  check("exited status shown", await ev(`[...document.querySelectorAll('.wb-tab')].some(e=>/Run: ls -la; exit 3.*exited 3/.test(e.textContent))`));
  // survives a reload; per session
  await open([{ t: "sess", id: "claude:abc" }]);
  await waitFor(`[...document.querySelectorAll('.wb-tab')].filter(e=>/^(Shell|Run)/.test(e.textContent)).length===3`, 8000);
  check("tabs persist across reload", await ev(`[...document.querySelectorAll('.wb-tab')].filter(e=>/^(Shell|Run)/.test(e.textContent)).length`) === 3, await ev(`[...document.querySelectorAll('.wb-tab')].map(e=>e.textContent).join('|')`));
  // agent actions in the read-only session view
  await clickText(".wb-tab", "#4705"); await waitFor(`document.querySelectorAll('.wk-acts .wb-act').length>=2`, 8000);   // the link to the live terminal arrives with the next refresh
  check("session view shows agent actions when a live terminal is linked", await ev(`document.querySelectorAll('.wk-acts .wb-act').length`) >= 2);
  await clickText(".wb-act", "Fix failing checks"); await waitFor(`document.querySelector('.composer textarea')?.value`, 6000);
  check("action opens the live view and prefills without sending", await ev(`topOf(tab).kind`) === "term" && /#4705/.test(await ev(`document.querySelector('.composer textarea').value`)));
  // close with confirmation
  await open([]);
  await ev(`openTerm(lastTerms.find(t=>t.name==="adrar-claude-wb")||{name:"adrar-claude-wb",agent:"claude"})`);
  await waitFor(`[...document.querySelectorAll('.wb-tab')].some(e=>/^Shell/.test(e.textContent))`);
  const n0 = await ev(`document.querySelectorAll('.wb-tx').length`);
  await click(".wb-tx"); await waitFor(`document.querySelector('.cnf .k-red')`);
  check("close asks for confirmation", await ev(`!!document.querySelector('.cnf .k-red')`) && await ev(`document.querySelectorAll('.wb-tx').length`) === n0);
  await click(".cnf .k-red"); await sleep(1500);
  check("close kills the terminal and drops the tab", await ev(`document.querySelectorAll('.wb-tx').length`) === n0 - 1);
  await send("Fetch.disable");
  // resize and expand
  await ev(`wbWidth(600)`);
  check("width follows --wbw", await ev(`Math.round(document.querySelector('#dsk-ctx').getBoundingClientRect().width)`) === 600);
  await click(".wb-exp"); await sleep(300);
  check("expand covers the window", await ev(`document.querySelector('#dsk-ctx').getBoundingClientRect().width`) >= 1400);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await sleep(300);
  check("Esc returns", await ev(`!document.documentElement.classList.contains('wb-full')`));
  // mobile
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await open([{ t: "sess", id: "claude:abc" }]);
  await ev(`openDetailsFull({kind:"sess",id:"claude:abc"})`); await sleep(1500);
  check("mobile sheet has no terminal tab and shows changes", await ev(`document.querySelectorAll('.k-sheet .wb-term').length`) === 1 && await ev(`document.querySelectorAll('.k-sheet .wb-file').length`) === 3);
  await shot("mobile-sheet.png");
  check("no page errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(typeof errs !== "undefined" ? errs : [])); }
fs.writeFileSync(path.join(out, "workbench-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
