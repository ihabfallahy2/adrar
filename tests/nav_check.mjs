// Headless Chromium check of the desktop left navigation (Home, My work, Repositories, Search), the session tree, the filter menu, the history arrows, the shortcuts and the My work / Repositories / repository pages. Not part of `unittest`
// (needs Chromium, git, tmux and Node >= 22). Usage: node tests/nav_check.mjs [outdir]
// Own servers (temporary HOME/XDG, ephemeral port, private tmux socket), temporary git repositories and a fake `gh`.
// The fixtures live inside the repository checkout (removed at the end) because /tmp is, by design, "temporary".
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "nav-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(root, ".nav-check-"));
const tmpWork = fs.mkdtempSync(path.join(os.tmpdir(), "tmp."));   // a real temporary folder with a session in it
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const j = o => JSON.stringify(o);
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
const ago = s => new Date(Date.now() - s * 1000);
fs.mkdirSync(`${tmp}/work`);
const repos = {};
for (const [name, dirty, remote] of [["alpha", 3, "git@github.com:o/alpha.git"], ["beta", 0, "git@github.com:o/beta.git"], ["gamma", 1, null], ["delta", 0, null]]) {
  const d = repos[name] = `${tmp}/work/${name}`; fs.mkdirSync(d);
  sh(d, "init", "-q", "-b", name === "beta" ? "feat/home" : "main"); fs.writeFileSync(`${d}/a.txt`, "a\n"); sh(d, "add", "."); sh(d, "commit", "-qm", "init");
  if (remote) sh(d, "remote", "add", "origin", remote);
  for (let i = 0; i < dirty; i++) fs.writeFileSync(`${d}/n${i}.txt`, "x");
}
// a git worktree of alpha (must be grouped under alpha) and a plain folder (must not be listed as a project)
repos.alphaWt = `${tmp}/work/alpha-wt-1`; sh(repos.alpha, "worktree", "add", "-q", "-b", "feat/wt", repos.alphaWt);
repos.alphaWt2 = `${tmp}/work/alpha-wt-2`; sh(repos.alpha, "worktree", "add", "-q", "-b", "feat/wt2", repos.alphaWt2);
repos.plain = `${tmp}/work/plain`; fs.mkdirSync(repos.plain);
fs.mkdirSync(`${tmp}/bin`);
const pr = { number: 12, title: "Home", state: "OPEN", isDraft: false, url: "https://github.com/o/alpha/pull/12", reviewDecision: "", mergeable: "MERGEABLE",
  statusCheckRollup: [{ status: "COMPLETED", conclusion: "SUCCESS" }, { status: "COMPLETED", conclusion: "FAILURE" }], closingIssuesReferences: [], body: "", author: { login: "me" }, createdAt: ago(600), comments: [], changedFiles: 1, additions: 1, deletions: 0, baseRefName: "main" };
const runs = [{ databaseId: 1, name: "CI", status: "completed", conclusion: "success", url: "https://github.com/o/beta/actions/runs/1", createdAt: ago(900), event: "push", headBranch: "feat/home" }];
const mine = [{ number: 12, title: "Home dashboard", repository: { nameWithOwner: "o/alpha" }, url: "https://github.com/o/alpha/pull/12", updatedAt: ago(3600), isDraft: false },
  { number: 9, title: "Draft idea", repository: { nameWithOwner: "o/other" }, url: "https://github.com/o/other/pull/9", updatedAt: ago(86400), isDraft: true }];
const review = [{ number: 33, title: "Fix the parser", repository: { nameWithOwner: "o/beta" }, url: "https://github.com/o/beta/pull/33", updatedAt: ago(7200), isDraft: false }];
const issues = [{ number: 7, title: "Bug in sidebar", repository: { nameWithOwner: "o/alpha" }, url: "https://github.com/o/alpha/issues/7", updatedAt: ago(172800) }];
const prmap = [{ headRefName: "feat/wt", number: 21, state: "OPEN" }, { headRefName: "feat/wt2", number: 20, state: "MERGED" }];
const repoView = { data: { repository: { description: "Alpha project", url: "https://github.com/o/alpha", isPrivate: false, stargazerCount: 3,
  defaultBranchRef: { name: "main", target: { history: { nodes: [{ oid: "abcdef1234", messageHeadline: "Initial commit", committedDate: ago(5000), author: { user: { login: "me" } } }] } } },
  refs: { nodes: [{ name: "main", target: { committedDate: ago(5000) }, associatedPullRequests: { nodes: [] } }, { name: "feat/wt", target: { committedDate: ago(900) }, associatedPullRequests: { nodes: [{ number: 21, url: "https://github.com/o/alpha/pull/21" }] } }] },
  releases: { nodes: [{ name: "v1.0", tagName: "v1.0", publishedAt: ago(90000), isPrerelease: false, url: "https://github.com/o/alpha/releases/tag/v1.0" }] },
  milestones: { nodes: [{ title: "Beta", number: 1, dueOn: null, url: "https://github.com/o/alpha/milestone/1", openIssues: { totalCount: 1 }, closedIssues: { totalCount: 3 } }] } } } };
const found = [{ number: 21, title: "Nav tree", state: "OPEN", isDraft: false, author: { login: "me" }, labels: [], assignees: [], updatedAt: ago(100), url: "https://github.com/o/alpha/pull/21" }];
fs.writeFileSync(`${tmp}/bin/gh`, `#!/bin/sh
case "$*" in
*review-requested*) echo '${j(review)}';; "search issues"*) echo '${j(issues)}';; "search prs"*) echo '${j(mine)}';;
"pr view"*) if echo "$*" | grep -q alpha; then echo '${j(pr)}'; else echo "no pull requests found" >&2; exit 1; fi;;
"run list"*) echo '${j(runs)}';; "api graphql"*) echo '${j(repoView)}';;
"pr list"*) if echo "$*" | grep -q headRefName; then echo '${j(prmap)}'; elif echo "$*" | grep -q -- --search; then echo '${j(found)}'; else echo '[]'; fi;; "issue list"*) echo '[]';;
esac
`, { mode: 0o755 });
const rows = (cwd, user) => [{ type: "ai-title", aiTitle: user }, { type: "user", timestamp: "2026-01-01T10:00:00Z", cwd, entrypoint: "cli", message: { role: "user", content: user } },
  { type: "assistant", timestamp: "2026-01-01T10:00:05Z", cwd, entrypoint: "cli", message: { id: "m", role: "assistant", model: "claude-test", content: [{ type: "text", text: user === "Review parser changes" ? "Done. Revisión única del analizador." : "Done." }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
let n = 0;
for (const [cwd, user, age] of [[repos.alpha, "Add the home page", 300], [repos.alpha, "Fix sidebar spacing", 5000], [repos.beta, "Review parser changes", 900], [repos.gamma, "Tidy the scripts", 40000],
  [repos.delta, "Old experiment", 90000], [repos.alphaWt, "Worktree task", 400], [repos.alphaWt2, "Second worktree task", 450], [repos.plain, "Not a repo", 100], [tmpWork, "Try a throwaway script", 120], [tmpWork, "Another throwaway", 200], [repos.gamma, "Twin task", 60000], [repos.gamma, "Twin task", 61000]]) {
  const f = `${tmp}/.claude/projects/p/s${n++}.jsonl`; fs.writeFileSync(f, rows(cwd, user).map(j).join("\n") + "\n"); const t = new Date(Date.now() - age * 1000); fs.utimesSync(f, t, t);
}
const sock = `nv${process.pid}`;
const mkTerm = (name, cwd, body) => spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", name, "-c", cwd, "-x", "100", "-y", "30", "sh", "-c", `printf '%s\\n' ${body}; sleep 600`]);
// alpha's terminal must be the newest so that alpha is the first folder; tmux stamps creation in whole seconds,
// so wait for the next second instead of relying on both landing in the same one
mkTerm("adrar-claude-work", repos.beta, `'✻ Refactoring the parser… (12s · esc to interrupt)'`);
{ const s0 = Math.floor(Date.now() / 1000); while (Math.floor(Date.now() / 1000) === s0) await sleep(50); }
mkTerm("adrar-claude-wait", repos.alpha, `'Do you want to run rm -rf build?' '❯ 1. Yes' '  2. No'`);
const base = { ...process.env, GIT_CEILING_DIRECTORIES: tmp, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, PATH: `${tmp}/bin:${process.env.PATH}` };
const results = []; let srv, ch, port;
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function start(github) {
  port = freePort(); const env = { ...base }; if (github) env.ADRAR_GITHUB = "1"; else delete env.ADRAR_GITHUB;
  srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
}
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} try { srv && srv.kill(); } catch {} spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } try { fs.rmSync(tmpWork, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
let errs = [];
try {
  start(true);
  let tok = ""; for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  const ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const load = async (lang, dark) => {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(800);
    await ev(`localStorage.setItem("adrar.lang",${j(lang)});localStorage.removeItem("adrar.sbAuto");localStorage.removeItem("adrar.sbTmpOn");localStorage.removeItem("adrar.sbCol")`);
    await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
    await waitFor(`document.querySelectorAll('.d-fold').length>0&&document.querySelectorAll('.d-row.d-wait').length>0`, 20000); await sleep(600);
  };
  const keyEv = (code, o = {}) => ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:${j(code)},altKey:${!!o.alt},ctrlKey:${!!o.ctrl},bubbles:true,cancelable:true}))`);
  const txt = s => ev(`${s}`);
  // ---- dark, English, GitHub on: the sidebar
  await load("en", true);
  // the sidebar retries a failed PR map only after 30 s: wait past one retry, and say why if it never came
  const prReady = await waitFor(`!!SB.pr&&!SB.pr.loading&&document.querySelector('.d-pr.open')&&document.querySelector('.d-pr.merged')`, 40000); await sleep(400);
  check("PR map loaded in the sidebar", prReady, prReady ? "" : await ev(`JSON.stringify({pr:SB.pr,proj:!!SB.proj,github:SB.proj&&SB.proj.github,rt:SB.rt,now:Date.now()})`) + " " + errs.join(" | "));
  check("top bar tabs: Agents, Pending, My work, Repositories, History, Automations", await ev(`[...document.querySelectorAll('#top .tb-tabs .tb-tab')].map(e=>e.firstChild.textContent).join()`) === "Agents,Pending,My work,Repositories,History,Automations");
  check("the sidebar keeps only the session list (no nav items, no Settings entry)", await ev(`!document.querySelector('#dsk-side .d-nav,#dsk-side .d-ni,#dsk-side .d-set,#dsk-side .d-foot')&&!!document.querySelector('#top .tb-gear')`));
  check("nav shortcuts", await ev(`[...document.querySelectorAll('#top .tb-tab')].map(e=>(/\\(([^)]+)\\)/.exec(e.title)||[])[1]||"").join()`) === "Alt+H,Alt+P,Alt+M,Alt+R,,Alt+A");
  check("Home has no right-hand panel", await ev(`document.documentElement.classList.contains('ctx-idle') && getComputedStyle(document.querySelector('#dsk-ctx')).display === 'none' && getComputedStyle(document.querySelector('.d-fab-ctx')).display === 'none'`));
  // the sidebar only shows beside an open chat (#233): force it on while the tree geometry is measured on Home
  await ev(`document.head.append(Object.assign(document.createElement("style"),{id:"force-side",textContent:"html.dsk #dsk-side{display:flex!important}"}))`);
  check("old controls are gone", await ev(`!document.querySelector('input.d-search,.d-grpf,.d-agf,.d-new,.d-top')`));
  check("top bar has the name; the sidebar header has back, forward, collapse", await ev(`document.querySelector('#top .tb-word').textContent`) === "adrar" && await ev(`document.querySelectorAll('.d-hbs .d-ib').length`) === 3);
  check("Sessions header with filter and new", await ev(`document.querySelector('.d-sech').textContent`) === "Sessions" && await ev(`!!document.querySelector('.d-sech .d-filt')&&!!document.querySelector('.d-sech .d-plus')`));
  const folders = await ev(`[...document.querySelectorAll('.d-fold')].map(e=>e.querySelector('.d-tt').textContent+(e.classList.contains('d-l1')?'^':'')).join()`);
  check("project folders with worktrees nested under their repository", folders === "alpha,alpha-wt-1^,alpha-wt-2^,beta,plain,gamma,delta", folders);
  check("rows are one line of 34 px", await ev(`[...document.querySelectorAll('.d-row')].every(r=>Math.round(r.getBoundingClientRect().height)===34)`));
  check("session in worktree sits two levels down", await ev(`!!document.querySelector('.d-fold.d-l1 + .d-row.d-l2, .d-frow:has(.d-l1) + .d-row.d-l2')`));
  check("working agent shows a working symbol, waiting agent a waiting symbol", await ev(`!!document.querySelector('.d-row .d-ic .k-si[data-state=working]')`) && await ev(`!!document.querySelector('.d-row.d-wait .d-ic .k-si[data-state=waiting]')`));
  check("session icons: open PR, merged PR, branch, no agent section", await ev(`!!document.querySelector('.d-pr.open')&&!!document.querySelector('.d-pr.merged')`) && await ev(`document.querySelectorAll('.d-row .d-ic svg').length`) > 3 && await ev(`![...document.querySelectorAll('.d-sec')].length`), await ev(`JSON.stringify(SB.pr)`));
  check("live idle agents carry the free symbol", await ev(`document.querySelectorAll('.d-term .d-live .k-si[data-state=free], .d-term .d-ic .k-si[data-state=working], .d-term .d-ic .k-si[data-state=waiting]').length`) >= 2);
  const hov = await ev(`(()=>{const r=document.querySelector('.d-row:not(.d-term)');return !!r.querySelector('.d-tm')&&!!r.querySelector('.d-more')})()`);
  check("rows have time and a hover menu button", hov);
  // sessions that share a title collapse into one row with a count; it expands, and every row stays on one line
  check("same-title sessions form one x2 row", await ev(`document.querySelectorAll('.d-grp').length`) === 1 && /Twin task/.test(await ev(`document.querySelector('.d-grp').textContent`)) && await ev(`document.querySelector('.d-grp .d-cnt').textContent`) === "×2");
  await ev(`document.querySelector('.d-grp').click()`); await sleep(300);
  await shot("tree-group.png");
  check("the group expands to its sessions, still one line each", await ev(`document.querySelectorAll('.d-grp + .d-row.d-l2').length`) === 1 && await ev(`document.querySelectorAll('.d-grp ~ .d-row.d-l2').length`) >= 2 && await ev(`[...document.querySelectorAll('.d-row')].every(r=>Math.round(r.getBoundingClientRect().height)===34)`));
  check("group expansion is remembered in localStorage", await ev(`Object.keys(JSON.parse(localStorage.getItem('adrar.sbGrp')||'{}')).length`) === 1);
  await ev(`document.querySelector('.d-grp').click()`); await sleep(300);
  check("the group collapses again", await ev(`document.querySelector('.d-grp').getAttribute('aria-expanded')`) === "false" && await ev(`document.querySelectorAll('.d-grp ~ .d-row.d-l2').length`) === 0);
  await ev(`document.getElementById("force-side")?.remove()`);
  // collapsing a folder with a waiting agent leaves an amber dot on it
  await ev(`document.querySelector('.d-fold').click()`); await sleep(250);
  check("collapsed folder shows the waiting symbol for a waiting agent", await ev(`document.querySelector('.d-fold').getAttribute('aria-expanded')`) === "false" && await ev(`!!document.querySelector('.d-fold > .d-fw .k-si[data-state=waiting]')`));
  await shot("sidebar-collapsed.png");
  await ev(`document.querySelector('.d-fold').click()`); await sleep(250);
  await shot("sidebar-dark.png");
  // filter menu
  await ev(`document.querySelector('.d-filt').click()`); await sleep(250);
  const heads = await ev(`[...document.querySelectorAll('.k-pop-h')].map(e=>e.textContent).join()`);
  check("filter menu: agent, group, show", heads === "Filter by agent,Group history,Show", heads);
  check("filter menu lists automated, temporary, hidden", await ev(`['Automated','Temporary','Hidden','By project','By date'].every(x=>document.querySelector('.k-pop').textContent.includes(x))`));
  await ev(`[...document.querySelectorAll('.k-pop-i')].find(e=>/By date/.test(e.textContent)).click()`); await sleep(300);
  check("group by date: no folders, date headings", await ev(`document.querySelectorAll('.d-fold').length`) === 0 && await ev(`document.querySelectorAll('.d-sub').length`) >= 2);
  await ev(`document.querySelector('.d-filt').click()`); await sleep(250);
  await ev(`[...document.querySelectorAll('.k-pop-i')].find(e=>/By project/.test(e.textContent)).click()`); await sleep(300);
  check("back to folders", await ev(`document.querySelectorAll('.d-fold').length`) > 3);
  await ev(`document.querySelector('.d-filt').click()`); await sleep(250);
  await ev(`[...document.querySelectorAll('.k-pop-i')].find(e=>/Temporary/.test(e.textContent)).click()`); await sleep(300);
  check("show temporary adds Quick chats", await ev(`document.querySelector('.d-fold .d-tt').textContent`) === "Quick chats" && /throwaway/i.test(await ev(`document.querySelector('#d-list').textContent`)));
  await ev(`store.set("sbTmpOn",false);dskKey="";dskPaint()`);
  // ---- history arrows and shortcuts
  check("back and forward start disabled", await ev(`document.querySelector('.d-back').disabled&&document.querySelector('.d-fwd').disabled`));
  await keyEv("KeyM", { alt: true }); await sleep(900);
  check("Alt+M opens My work", await ev(`topOf(tab)?.page`) === "mywork" && await ev(`document.querySelector('.tb-tab[data-tb=mywork]').classList.contains('on')&&!document.querySelector('.tb-tab[data-tb=agents]').classList.contains('on')`));
  await waitFor(`document.querySelectorAll('.wk-row').length>0`);
  // since #238 the PC page shows the three segments as sections at once; the segmented control scrolls to them
  const wk = await ev(`[...document.querySelectorAll('.wk-sec')].map(s=>s.querySelectorAll('.wk-row').length).join()`);
  check("My work page: three segments with their lists", wk === "2,1,1", wk);
  await ev(`document.querySelectorAll('.pg-seg button')[0].click()`); await sleep(200);
  await ev(`document.querySelector('.pg-repo').click()`); await sleep(250);
  await ev(`[...document.querySelectorAll('.k-pop-i')].find(e=>e.textContent.includes('o/other')).click()`); await sleep(300);
  check("My work page: filter by repository", await ev(`document.querySelectorAll('.wk-row').length`) === 1 && /Draft idea/.test(await ev(`document.querySelector('.wk-row').textContent`)), await ev(`[...document.querySelectorAll('.wk-row')].map(r=>r.textContent).join('|')`));
  await ev(`PG.wrepo="";document.querySelectorAll('.pg-seg button')[0].click()`); await sleep(300);
  await shot("mywork-page.png");
  await keyEv("KeyR", { alt: true }); await sleep(900);
  check("Alt+R opens Repositories", await ev(`topOf(tab)?.page`) === "repos" && await ev(`document.querySelector('.tb-tab[data-tb=repos]').classList.contains('on')`));
  await waitFor(`document.querySelectorAll('.pg-repo-row').length>=4`);
  const names2 = await ev(`[...document.querySelectorAll('.pg-repo-row .hm-rt')].map(e=>e.textContent).join()`);
  check("Repositories page lists every local repository (worktrees nested)", names2 === "alpha,beta,gamma,delta", names2);
  check("Repositories rows show branch, worktrees, GitHub slug and open PRs", /main/.test(await ev(`document.querySelector('.pg-repo-row').textContent`)) && /2 worktrees/.test(await ev(`document.querySelector('.pg-repo-row').textContent`)) && /o\/alpha/.test(await ev(`document.querySelector('.pg-repo-row').textContent`)) && /1 open PR/.test(await ev(`document.querySelector('.pg-repo-row').textContent`)), await ev(`document.querySelector('.pg-repo-row').textContent`));
  await shot("repos-page.png");
  await ev(`document.querySelector('.pg-repo-row').click()`); await sleep(1200);
  await waitFor(`document.querySelectorAll('.pg-main .wb-card').length>=4`, 15000);
  check("repository page: header, worktrees, branches, releases, milestones, activity", await ev(`document.querySelector('.pg-h h1').textContent`) === "alpha" && await ev(`document.querySelectorAll('.pg-main .wb-card').length`) === 4 && await ev(`/Worktrees/.test(document.querySelector('.pg-main').textContent)`) && /Alpha project/.test(await ev(`document.querySelector('.pg-main').textContent`)) && /v1.0/.test(await ev(`document.querySelector('.pg-main').textContent`)));
  check("repository page is full width in the main area", await ev(`document.querySelector('.pg-in').getBoundingClientRect().width`) > 700);
  check("Repositories stays selected on a repository page", await ev(`document.querySelector('.tb-tab[data-tb=repos]').classList.contains('on')`));
  await ev(`document.querySelector('.pg-srch .pg-q').value='nav';document.querySelector('.pg-srch .pg-q').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await sleep(1500);
  check("repository page: PR search", /Nav tree/.test(await ev(`document.querySelector('.pg-res').textContent`)), await ev(`document.querySelector('.pg-res').textContent`));
  await ev(`store.set("ctx",false);dskFlag("ctx-on",false);dskEls.tgC.setAttribute("aria-pressed","false");ctxSync()`); await sleep(300);
  await ev(`document.querySelector('.pg-res .hm-it').click()`); await sleep(1500);
  check("repository page: a search result opens in the detail panel", await ev(`document.documentElement.classList.contains('ctx-on')`) && /#12/.test(await ev(`document.querySelector('#dsk-ctx').textContent`)) && await ev(`topOf(tab)?.page`) === "repo", await ev(`document.querySelector('#dsk-ctx').textContent.slice(0,200)`));
  await shot("repo-detail.png");
  check("the result keeps an open-on-GitHub link", await ev(`document.querySelector('.pg-res .hm-it .gh-ext')?.href`) === "https://github.com/o/alpha/pull/21");
  // history
  check("history: back enabled after navigating", await ev(`!document.querySelector('.d-back').disabled`));
  await ev(`document.querySelector('.d-back').click()`); await sleep(900);
  check("back returns to Repositories", await ev(`topOf(tab)?.page`) === "repos");
  await ev(`document.querySelector('.d-fwd').click()`); await sleep(900);
  check("forward returns to the repository page", await ev(`topOf(tab)?.page`) === "repo");
  // phone: the Repositories list as rows with an initial, the repository detail with PR / Issues / Sessions tabs, nothing scrolling sideways
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await ev(`dispatchEvent(new Event("resize"))`); await sleep(800);
  await ev(`window.Adrar&&Adrar.setVisibility(true);pgOpen("repos")`); await waitFor(`document.querySelectorAll('.pg-repo-row').length>=4`, 6000);
  check("phone: Repositories rows show the repository initial", await ev(`getComputedStyle(document.querySelector('.pg-repo-row .rp-ini')).display !== 'none' && document.querySelector('.pg-repo-row .rp-ini').textContent`) === "a");
  // a phone starts from Home with nothing stacked (the PC steps above left the repository page open): reload, then tap the tab
  await ev(`location.reload()`); await sleep(1500); await waitFor(`!!document.querySelector('.tb-tab[data-tb=repos]')`, 8000); await ev(`window.Adrar&&Adrar.setVisibility(true)`);
  await ev(`document.querySelector('.tb-tab[data-tb=repos]').click()`); await waitFor(`document.querySelectorAll('.pg-repo-row').length>=4`, 6000); await sleep(300);
  check("phone: Repositories list keeps the top bar with the section tabs", await ev(`!document.querySelector('#top').hidden && getComputedStyle(document.querySelector('#top')).display !== 'none' && document.querySelector('.tb-tab[data-tb=repos]').classList.contains('on')`));
  check("phone: Repositories list does not scroll sideways", await ev(`document.documentElement.scrollWidth <= innerWidth`));
  await ev(`document.querySelector('.pg-repo-row').click()`); await waitFor(`document.querySelector('.rd-tabs')&&document.querySelectorAll('.rd-tabs button').length===3`, 8000);
  check("phone: detail has a back link, one top bar and a fixed new-chat button", await ev(`!!document.querySelector('.rd-back') && getComputedStyle(document.querySelector('#top')).display === 'none' && getComputedStyle(document.querySelector('.rd-fab').parentElement).position === 'fixed'`));
  const vis = `[...[...document.querySelectorAll('.rd-main')].pop().querySelectorAll('.rd-sec')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.dataset.t).join()`;
  check("phone: the PR tab is shown first", (await ev(vis)).startsWith("prs"), await ev(vis));
  await ev(`[...document.querySelectorAll('.rd-tabs')].pop().querySelectorAll('button')[1].click()`); await sleep(300);
  check("phone: the Issues tab switches the list", (await ev(vis)).startsWith("issues") && /Bug in sidebar/.test(await ev(`[...document.querySelectorAll('.rd-sec.cur')].pop().textContent`)), await ev(vis));
  await ev(`[...document.querySelectorAll('.rd-tabs')].pop().querySelectorAll('button')[2].click()`); await sleep(300);
  check("phone: the Sessions tab switches the list", (await ev(vis)).startsWith("sess"), await ev(vis));
  check("phone: repository detail does not scroll sideways", await ev(`document.documentElement.scrollWidth <= innerWidth`));
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false }); await ev(`dispatchEvent(new Event("resize"))`); await sleep(800);
  await ev(`document.querySelector('.tb-tab[data-tb=agents]').click()`); await sleep(900);
  check("Home item returns to Home", await ev(`!topOf(tab)`) && await ev(`document.querySelector('.tb-tab[data-tb=agents]').classList.contains('on')`));
  // closing a chat with Esc is recorded in the history, so Back returns to it
  await ev(`document.querySelector('.d-row:not(.d-term):not(.d-grp)').click()`); await sleep(900);
  const opened = await ev(`topOf(tab)?.id`);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))`); await sleep(900);
  check("Esc closes the chat", opened && await ev(`!topOf(tab)`));
  check("Back after Esc returns to the closed chat", (await ev(`document.querySelector('.d-back').click()`), await sleep(900), await ev(`topOf(tab)?.id`) === opened));
  await ev(`document.querySelector('.tb-tab[data-tb=agents]').click()`); await sleep(900);
  // closing a chat with Esc is recorded like other navigation
  await ev(`openSess(cache.sessions[0].id)`); await sleep(900);
  const nh = await ev(`NAV.h.length`);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))`); await sleep(900);
  check("Esc closes the chat and records Home in the history", await ev(`!topOf(tab)`) && await ev(`NAV.h.length`) === nh + 1 && await ev(`NAV.h[NAV.i].k`) === "home" && await ev(`!document.querySelector('.d-back').disabled`));
  await ev(`document.querySelector('.d-back').click()`); await sleep(900);
  check("back after Esc reopens the chat", await ev(`topOf(tab)?.kind`) === "sess");
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))`); await sleep(900);
  check("Esc again lands on Home", await ev(`!topOf(tab)`) && await ev(`NAV.h[NAV.i].k`) === "home");
  // search palette
  await keyEv("KeyK", { ctrl: true }); await waitFor(`!!document.querySelector('.sp .sp-in')&&document.activeElement===document.querySelector('.sp-in')`, 6000);
  check("Ctrl+K opens the search palette", await ev(`!!document.querySelector('.sp .sp-in')`) && await ev(`document.activeElement===document.querySelector('.sp-in')`));
  check("palette lists pages, sessions and projects", await ev(`['Go to','Sessions','Projects'].every(x=>[...document.querySelectorAll('.sp-h')].some(h=>h.textContent===x))`));
  await ev(`(()=>{const i=document.querySelector('.sp-in');i.value='parser';i.dispatchEvent(new Event('input'))})()`); await sleep(300);
  check("palette filters sessions", await ev(`[...document.querySelectorAll('.sp-row .sp-t')].some(e=>/parser/i.test(e.textContent))`) && await ev(`![...document.querySelectorAll('.sp-row .sp-t')].some(e=>/Add the home page/.test(e.textContent))`));
  await ev(`(()=>{const i=document.querySelector('.sp-in');i.value='unica';i.dispatchEvent(new Event('input'))})()`);
  await waitFor(`[...document.querySelectorAll('.sp-h')].some(h=>h.textContent==='In conversations')`, 6000);
  check("palette finds a word that is only inside a message (accents ignored)", await ev(`(()=>{const h=[...document.querySelectorAll('.sp-h')].find(h=>h.textContent==='In conversations');const r=h&&h.nextElementSibling;return!!r&&/Review parser changes/.test(r.textContent)&&/nica del analizador/.test(r.textContent)})()`));
  await shot("search-palette-content.png");
  await ev(`document.querySelector('.sp-c').click()`); await waitFor(`topOf(tab)?.kind==="sess"&&!document.querySelector('.sp')`, 6000);
  check("a content result opens its session", await ev(`topOf(tab)?.kind==="sess"`));
  await keyEv("KeyK", { ctrl: true }); await waitFor(`document.activeElement===document.querySelector('.sp-in')`, 6000);
  await ev(`(()=>{const i=document.querySelector('.sp-in');i.value='draft';i.dispatchEvent(new Event('input'))})()`); await sleep(300);
  check("palette includes GitHub work", await ev(`[...document.querySelectorAll('.sp-h')].some(h=>h.textContent==='GitHub')`) && /Draft idea/.test(await ev(`document.querySelector('.sp-list').textContent`)));
  await ev(`(()=>{const i=document.querySelector('.sp-in');i.value='';i.dispatchEvent(new Event('input'))})()`); await sleep(200);
  await shot("search-palette.png");
  await ev(`(()=>{const i=document.querySelector('.sp-in');i.value='parser';i.dispatchEvent(new Event('input'))})()`); await sleep(200);
  await ev(`document.querySelector('.sp-in').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await waitFor(`topOf(tab)?.kind==="sess"&&!document.querySelector('.sp')`, 6000);
  check("Enter opens the result and closes the palette", await ev(`!document.querySelector('.sp')`) && await ev(`topOf(tab)?.kind`) === "sess");
  await ev(`document.querySelector('.d-back').click()`); await sleep(900);
  check("back from a session returns to Home", await ev(`!topOf(tab)`));
  await keyEv("KeyH", { alt: true }); await sleep(500);
  // keyboard: arrows in the palette
  await keyEv("KeyK", { ctrl: true }); await sleep(500);
  await ev(`document.querySelector('.sp-in').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))`);
  check("Ctrl+K opens the palette and arrows move the selection", await ev(`document.querySelectorAll('.sp-row')[1].classList.contains('on')`));
  await ev(`document.querySelector('.k-sheet .k-sclose')?.click()`); await waitFor(`!document.querySelector('.sp')`, 4000);
  check("palette closes", await ev(`!document.querySelector('.sp')`));
  // light, Spanish
  await load("es", false);
  await waitFor(`!!SB.pr&&!SB.pr.loading&&document.querySelector('.d-pr.open')&&document.querySelector('.d-pr.merged')`, 25000); await sleep(300);
  check("Spanish labels", await ev(`[...document.querySelectorAll('#top .tb-tab')].map(e=>e.firstChild.textContent).join()`) === "Agentes,Pendientes,Mi trabajo,Repositorios,Historial,Automatizaciones" && await ev(`document.querySelector('.d-sech').textContent`) === "Sesiones");
  await shot("sidebar-light.png");
  // narrow desktop windows keep the desktop shell
  for (const w of [900, 560]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: false }); await ev(`dispatchEvent(new Event("resize"))`); await sleep(600);
    check(`${w} px with a mouse: desktop shell, not the phone layout`, await ev(`document.documentElement.classList.contains('dsk') && document.documentElement.classList.contains('narrow') && K.device.kind === 'pc'`));
    await waitFor(`document.querySelector('.tabv').getBoundingClientRect().width >= innerWidth - 2`, 3000);
    check(`${w} px: sidebar hidden until asked, page uses the full width`, await ev(`getComputedStyle(document.querySelector('#dsk-side')).visibility === 'hidden' && document.querySelector('.tabv').getBoundingClientRect().width >= innerWidth - 2`));
    await ev(`document.querySelector('.d-fab-side').click()`); await sleep(400);
    check(`${w} px: the toggle opens the sidebar as an overlay`, await ev(`getComputedStyle(document.querySelector('#dsk-side')).visibility === 'visible' && document.querySelector('.tabv').getBoundingClientRect().width >= innerWidth - 2`));
    await ev(`document.querySelector('.tb-tab[data-tb=agents]').click()`); await sleep(400);
    check(`${w} px: choosing a top bar tab closes the overlay`, await ev(`!document.documentElement.classList.contains('side-ov')`));
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false }); await ev(`dispatchEvent(new Event("resize"))`); await sleep(600);
  check("back to wide: sidebar is a column again", await ev(`!document.documentElement.classList.contains('narrow') && getComputedStyle(document.querySelector('#dsk-side')).position === 'relative'`));
  // GitHub off: navigation and pages still work
  srv.kill(); await sleep(500); start(false); errs = [];
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/agents`, { headers: { "X-Adrar-Token": tok } })).ok) break; } catch {} await sleep(200); }
  await load("en", true);
  await sleep(1500);
  check("no GitHub: no PR icons, branch icons stay", await ev(`!document.querySelector('.d-pr')`) && await ev(`document.querySelectorAll('.d-row .d-ic svg').length`) > 2);
  await ev(`pgOpen("mywork")`); await sleep(1200);
  check("no GitHub: My work explains how to enable it", /ADRAR_GITHUB/.test(await ev(`document.querySelector('.pg-in').textContent`)));
  await ev(`pgOpen("repos")`); await sleep(1200);
  check("no GitHub: Repositories still lists the local ones", await ev(`document.querySelectorAll('.pg-repo-row').length`) === 4);
  await ev(`document.querySelector('.pg-repo-row').click()`); await waitFor(`document.querySelector('.pg-h h1')?.textContent==='alpha'`, 6000);
  check("no GitHub: repository page shows local info only", await ev(`document.querySelector('.pg-h h1').textContent`) === "alpha" && await ev(`document.querySelectorAll('.pg-main .wb-card').length`) === 0, await ev(`document.querySelector('.pg-in').textContent.slice(0,200)`));
  check("no page errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300) + " errors: " + JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "nav-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
