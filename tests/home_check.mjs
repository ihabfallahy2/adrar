// Headless Chromium check of the Home page (desktop) and the temporary-folder group. Not part of `unittest`
// (needs Chromium, git, tmux and Node >= 22). Usage: node tests/home_check.mjs [outdir]
// Own servers (temporary HOME/XDG, ephemeral port, private tmux socket), temporary git repositories and a fake `gh`.
// The fixtures live inside the repository checkout (removed at the end) because /tmp is, by design, "temporary".
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "home-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(root, ".home-check-"));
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
// A stand-in agent CLI, so the composer behaves the same whether or not the machine has a real one installed
// (the check never sends; without it, CI runners show "No agent is installed" and Send stays disabled).
fs.writeFileSync(`${tmp}/bin/claude`, "#!/bin/sh\nexec sleep 300\n", { mode: 0o755 });
const pr = { number: 12, title: "Home", state: "OPEN", isDraft: false, url: "https://github.com/o/alpha/pull/12", reviewDecision: "", mergeable: "MERGEABLE",
  statusCheckRollup: [{ status: "COMPLETED", conclusion: "SUCCESS" }, { status: "COMPLETED", conclusion: "FAILURE" }], closingIssuesReferences: [], body: "", author: { login: "me" }, createdAt: ago(600), comments: [], changedFiles: 1, additions: 1, deletions: 0, baseRefName: "main" };
const runs = [{ databaseId: 1, name: "CI", status: "completed", conclusion: "success", url: "https://github.com/o/beta/actions/runs/1", createdAt: ago(900), event: "push", headBranch: "feat/home" }];
const mine = [{ number: 12, title: "Home dashboard", repository: { nameWithOwner: "o/alpha" }, url: "https://github.com/o/alpha/pull/12", updatedAt: ago(3600), isDraft: false },
  { number: 9, title: "Draft idea", repository: { nameWithOwner: "o/other" }, url: "https://github.com/o/other/pull/9", updatedAt: ago(86400), isDraft: true }];
const review = [{ number: 33, title: "Fix the parser", repository: { nameWithOwner: "o/beta" }, url: "https://github.com/o/beta/pull/33", updatedAt: ago(7200), isDraft: false }];
const issues = [{ number: 7, title: "Bug in sidebar", repository: { nameWithOwner: "o/alpha" }, url: "https://github.com/o/alpha/issues/7", updatedAt: ago(172800), assignees: [{ login: "octo-dev" }] }];
// every open issue of a project's repository shows too, not only those assigned to me (#394)
const alphaIssues = [{ number: 7, title: "Bug in sidebar", url: "https://github.com/o/alpha/issues/7", updatedAt: ago(172800), assignees: [{ login: "octo-dev" }] },
  { number: 15, title: "Nobody took this", url: "https://github.com/o/alpha/issues/15", updatedAt: ago(3600), assignees: [] }];
fs.writeFileSync(`${tmp}/bin/gh`, `#!/bin/sh
case "$*" in
*review-requested*) echo '${j(review)}';; "search issues"*) echo '${j(issues)}';; "search prs"*) echo '${j(mine)}';;
"pr view"*) if echo "$*" | grep -q alpha; then echo '${j(pr)}'; else echo "no pull requests found" >&2; exit 1; fi;;
"run list"*) echo '${j(runs)}';; "issue list -R o/alpha --state open --limit 50"*) echo '${j(alphaIssues)}';; "pr list"*|"issue list"*) echo '[]';;
esac
`, { mode: 0o755 });
const rows = (cwd, user) => [{ type: "ai-title", aiTitle: user }, { type: "user", timestamp: "2026-01-01T10:00:00Z", cwd, entrypoint: "cli", message: { role: "user", content: user } },
  { type: "assistant", timestamp: "2026-01-01T10:00:05Z", cwd, entrypoint: "cli", message: { id: "m", role: "assistant", model: "claude-test", content: [{ type: "text", text: "Done." }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
let n = 0;
for (const [cwd, user, age] of [[repos.alpha, "Add the home page", 300], [repos.alpha, "Fix sidebar spacing", 5000], [repos.beta, "Review parser changes", 900], [repos.gamma, "Tidy the scripts", 40000],
  [repos.delta, "Old experiment", 90000], [repos.alphaWt, "Worktree task", 400], [repos.alphaWt2, "Second worktree task", 450], [repos.plain, "Not a repo", 100], [tmpWork, "Try a throwaway script", 120], [tmpWork, "Another throwaway", 200]]) {
  const f = `${tmp}/.claude/projects/p/s${n++}.jsonl`; fs.writeFileSync(f, rows(cwd, user).map(j).join("\n") + "\n"); const t = new Date(Date.now() - age * 1000); fs.utimesSync(f, t, t);
}
const sock = `hm${process.pid}`;
const mkTerm = (name, cwd, body) => spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", name, "-c", cwd, "-x", "100", "-y", "30", "sh", "-c", `printf '%s\\n' ${body}; sleep 600`]);
mkTerm("adrar-claude-wait", repos.alpha, `'Do you want to run rm -rf build?' '❯ 1. Yes' '  2. No'`);
mkTerm("adrar-claude-work", repos.beta, `'✻ Refactoring the parser… (12s · esc to interrupt)'`);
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
    await waitFor(`document.querySelectorAll('.hm-proj').length>0&&document.querySelectorAll('.hm-wait').length>0`, 20000); await sleep(600);
  };
  // dark, English, GitHub on
  await load("en", true);
  check("greeting and status line", /^Good (morning|afternoon|evening)$/.test(await ev(`document.querySelector('.hm-head h1').textContent`)) && /1 agent running · 1 needs you/.test(await ev(`document.querySelector('.hm-head p').textContent`)), await ev(`document.querySelector('.hm-head p').textContent`));
  check("composer present with placeholder", await ev(`document.querySelector('.hm-ta').placeholder`) === "What should we work on?");
  check("needs-attention card and running card", await ev(`document.querySelectorAll('.hm-wait').length`) === 1 && await ev(`document.querySelectorAll('.hm-run').length`) === 1);
  check("attention card shows what it asks", /Do you want to run/.test(await ev(`document.querySelector('.hm-wait .hm-line')?.textContent||''`)), await ev(`document.querySelector('.hm-wait .hm-line')?.textContent`));
  const names = await ev(`[...document.querySelectorAll('.hm-proj .hm-ph b')].map(e=>e.textContent).join(',')`);
  check("projects most recent first, temporary skipped", names === "alpha,beta,gamma,delta", names);
  check("worktree grouped under its repo and non-repo folder excluded", await ev(`document.querySelectorAll('.hm-proj').length`) === 4 && /2 worktrees/.test(await ev(`document.querySelector('.hm-proj').textContent`)) && !/plain|alpha-wt/.test(names), names);
  check("branch and changes on cards", /main/.test(await ev(`document.querySelector('.hm-proj').textContent`)) && /3 changes/.test(await ev(`document.querySelector('.hm-proj').textContent`)));
  await waitFor(`document.querySelectorAll('.hm-bdg').length>=2`, 20000);
  check("PR/CI badges", await ev(`document.querySelectorAll('.hm-bdg').length`) === 2 && await ev(`!!document.querySelector('.hm-bdg.bad')`) && await ev(`!!document.querySelector('.hm-bdg.ok')`));
  check("Home no longer has My work", await ev(`document.querySelectorAll('.hm-wseg,.hm-mywork,.hm-it').length`) === 0);
  check("recent sessions exclude temporary", await ev(`document.querySelectorAll('.hm-r').length`) === 8 && !/throwaway/i.test(await ev(`document.querySelector('.hm-rec').textContent`)));
  await ev(`pgOpen("mywork")`); await waitFor(`document.querySelectorAll('.hm-it').length>0`);
  // My work as on the boards (#238): three sections on a wide screen, one list behind a segmented control on a phone, nothing scrolls sideways
  check("My work (PC): three sections, state icon per pull request, page strip hidden", await ev(`document.querySelectorAll('.wk-sec').length`) === 3 && await ev(`document.querySelectorAll('.wk-sec[data-seg=prs] .wk-ic .k-si').length`) === 2 && await ev(`getComputedStyle(document.querySelector('.pg-mywork .k-nav')).display`) === "none");
  check("My work (PC): each row has open-chat and GitHub actions and nothing scrolls sideways", await ev(`[...document.querySelectorAll('.wk-row')].every(r=>r.querySelector('.mw-btn')&&r.querySelector('a[href*="github.com"]'))`) && await ev(`document.documentElement.scrollWidth<=innerWidth`));
  await waitFor(`document.querySelectorAll('.wk-sec[data-seg=issues] .wk-row').length===2`, 8000);
  const ifc = () => ev(`[...document.querySelectorAll('.wk-ifc')].map(b=>b.textContent+(b.classList.contains('on')?"*":"")).join("|")`);
  check("My work: issues of my repositories, not only assigned ones, with a filter", await ifc() === "All · 2*|Assigned to me · 1|Unassigned · 1", await ifc());
  await ev(`document.querySelectorAll('.wk-ifc')[2].click()`); await sleep(200);
  check("My work: Unassigned leaves only the issue nobody has", await ev(`[...document.querySelectorAll('.wk-sec[data-seg=issues] .wk-row .hm-rt')].map(e=>e.textContent).join()`) === "Nobody took this");
  await ev(`document.querySelectorAll('.wk-ifc')[1].click()`); await sleep(200);
  check("My work: Assigned to me shows the assignee", /@octo-dev/.test(await ev(`document.querySelector('.wk-sec[data-seg=issues] .wk-list').textContent`)) && await ev(`document.querySelectorAll('.wk-sec[data-seg=issues] .wk-row').length`) === 1);
  await ev(`document.querySelector('.wk-sec[data-seg=issues]').scrollIntoView({block:"center"})`); await sleep(150); await shot("work-issues.png");
  await ev(`document.querySelectorAll('.wk-ifc')[0].click()`); await sleep(200);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(500);
  check("My work (phone): only the selected list shows; the segmented control switches it", await ev(`[...document.querySelectorAll('.wk-sec')].filter(e=>e.offsetParent).map(e=>e.dataset.seg).join()`) === "prs");
  await ev(`document.querySelectorAll('.pg-seg button')[2].click()`); await sleep(300);
  await ev(`document.querySelectorAll('.pg-seg button')[1].click()`); await sleep(300);
  check("My work (phone): Review shows its list", await ev(`[...document.querySelectorAll('.wk-sec')].filter(e=>e.offsetParent).map(e=>e.dataset.seg).join()`) === "review");
  await ev(`document.querySelectorAll('.pg-seg button')[0].click()`); await sleep(300);
  await ev(`document.querySelector('.wk-sec.cur .wk-row').click()`); await sleep(300);
  check("My work (phone): tapping a pull request shows its actions; no sideways scroll", await ev(`!!document.querySelector('.mw-acts .mw-btn.pri')&&document.documentElement.scrollWidth<=innerWidth`));
  await ev(`document.querySelectorAll('.pg-seg button')[0].click()`);
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(500);
  // back on the PC size the page repaints: wait for the issue row before using it (slower machines need more than a fixed pause).
  // The phone Home block built at 390 px stays hidden in the page; drop it so the selectors below reach the PC block (the app rebuilds it on the next phone size).
  await waitFor(`document.documentElement.classList.contains('dsk')`, 8000); await ev(`document.querySelector('#m-home')?.remove()`);
  await waitFor(`!!document.querySelector('html.dsk') && [...document.querySelectorAll('.hm-it')].some(e=>/Bug in sidebar/.test(e.textContent)&&e.offsetParent)`, 8000);
  await ev(`document.querySelectorAll('.pg-seg button')[2].click()`); await sleep(200);
  await ev(`[...document.querySelectorAll('.hm-it')].find(e=>/Bug in sidebar/.test(e.textContent)).querySelector('button').click()`);
  await waitFor(`!topOf(tab) && /Bug in sidebar/.test(document.querySelector('.hm-ta')?.value||"")`, 8000);
  check("Work on this (from My work) returns Home with text and local folder", await ev(`!topOf(tab)`) && await ev(`document.querySelector('.hm-ta').value`) === "Work on o/alpha#7: Bug in sidebar" && /alpha$/.test(await ev(`document.querySelector('.hm-fold').value`)), await ev(`JSON.stringify({top:topOf(tab)?.page||null,dsk:document.documentElement.classList.contains('dsk'),w:innerWidth,ta:[...document.querySelectorAll(".hm-ta")].map(e=>(e.offsetParent?"VIS:":"hid:")+e.value.slice(0,40)+"@"+e.closest("[class*=hm-]")?.className),fold:[...document.querySelectorAll('.hm-fold')].map(e=>e.value),rows:[...document.querySelectorAll('.hm-it')].filter(e=>e.offsetParent).map(e=>e.textContent.slice(0,30))})`));
  await ev(`document.querySelectorAll('.hm-proj')[1].querySelector('.hm-acts button').click()`); await sleep(300);
  check("New chat here sets the folder", /beta$/.test(await ev(`document.querySelector('.hm-fold').value`)));
  await ev(`document.querySelector('.hm-fold').click()`); await sleep(200);
  check("folder menu lists recent projects, other folders and Browse", await ev(`document.querySelector('.k-pop [role=listbox]')?.getAttribute('aria-label')`) === "Folder" && await ev(`document.querySelectorAll('.k-pop-h').length`) >= 1 && await ev(`document.querySelectorAll('.k-pop-i').length`) >= 5 && /Browse/.test(await ev(`document.querySelector('.k-pop').textContent`)));
  await ev(`document.querySelector('.k-pop').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))`);
  await ev(`document.querySelector('.k-pop').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await waitFor(`!document.querySelector('.k-pop') && document.activeElement.classList.contains('hm-fold')`, 3000);
  check("Esc closes the menu and returns focus to the trigger", await ev(`!document.querySelector('.k-pop')`) && await ev(`document.activeElement.classList.contains('hm-fold')`));
  await ev(`document.querySelector('.hm-fold').click()`); await sleep(150);
  await ev(`document.querySelector('.k-pop').dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}))`);
  check("End highlights the last option", await ev(`document.querySelector('.k-pop-i.k-hot')?.textContent`) && /Browse/.test(await ev(`document.querySelector('.k-pop-i.k-hot').textContent`)));
  await ev(`document.querySelector('.k-pop').dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}))`);
  await ev(`document.querySelector('.k-pop').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await sleep(200);
  check("Enter selects the highlighted folder", await ev(`!document.querySelector('.k-pop')`) && /alpha$/.test(await ev(`document.querySelector('.hm-fold').value`)), await ev(`document.querySelector('.hm-fold').value`));
  await ev(`document.querySelector('.hm-ta').value="";document.querySelector('.hm-ta').dispatchEvent(new Event('input'))`);
  check("Send disabled when empty", await ev(`document.querySelector('.hm-go').disabled`));
  // attachments before the session exists: tray, paste-free add, upload into the chosen folder, remove
  await ev(`hmAddFiles([new File([new Uint8Array([137,80,78,71])],"shot.png",{type:"image/png"})])`); await sleep(150);
  check("attach button present", await ev(`!!document.querySelector('.hm-comp .hm-att')`));
  check("attachment shows in the Home tray and enables Send", await waitFor(`!document.querySelector('.hm-tray').hidden&&document.querySelectorAll('.hm-tray .att img').length===1&&!document.querySelector('.hm-go').disabled`, 5000));
  await shot("home-attach.png");
  const up = await ev(`hmUpload(HM.atts[0],${j(repos.alpha)}).then(r=>r.path)`);
  check("attachment uploads into the folder's uploads dir", typeof up === "string" && up.startsWith(fs.realpathSync(repos.alpha) + "/.adrar/uploads/") && fs.existsSync(up), up);
  await ev(`document.querySelector('.hm-tray .att .x').click()`); await sleep(150);
  check("removing the attachment empties the tray", await ev(`document.querySelector('.hm-tray').hidden&&HM.atts.length===0`) && await ev(`document.querySelector('.hm-go').disabled`));
  check("Agents tab in the top bar selected", await ev(`document.querySelector('.tb-tab[data-tb=agents]')?.classList.contains('on')`));
  await ev(`window.scrollTo(0,0)`); await shot("home-dark.png");
  // open a session then Alt+H returns
  await ev(`document.querySelector('.hm-r').click()`); await sleep(1200);
  check("opening a session hides Home", await ev(`!!topOf(tab)`));
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH',altKey:true,bubbles:true}))`); await sleep(900);
  check("Alt+H returns to Home", await ev(`!topOf(tab)`));
  // sidebar: temporary sessions live under Quick chats and are hidden by default
  await ev(`store.set("sbTmpOn",false);dskKey="";dskPaint()`); await sleep(300);
  check("temporary sessions hidden by default", !/throwaway/i.test(await ev(`document.querySelector('#d-list').textContent`)));
  await ev(`store.set("sbTmpOn",true);dskKey="";dskPaint()`); await sleep(300);
  check("shown under Quick chats", await ev(`document.querySelector('.d-fold[data-f="~quick"]')?.textContent`) === "Quick chats" && await ev(`document.querySelectorAll('.d-row').length`) > 0 && /throwaway/i.test(await ev(`document.querySelector('#d-list').textContent`)));
  await ev(`store.set("sbTmpOn",false);dskKey="";dskPaint()`);
  // light, Spanish
  await load("es", false);
  check("Spanish greeting", /^Buen/.test(await ev(`document.querySelector('.hm-head h1').textContent`)) && await ev(`document.querySelector('.hm-ta').placeholder`) === "¿En qué trabajamos?");
  await shot("home-light-es.png");
  // mobile keeps its list, attention block on top
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`); await waitFor(`document.querySelectorAll('#home-body .k-sec').length>0`, 15000); await sleep(500);
  await waitFor(`document.querySelector('#m-home .hm-attn')`, 15000);
  check("mobile shows the Home block with the attention card first", await ev(`!document.documentElement.classList.contains('dsk')`) && /Necesita tu atención/.test(await ev(`document.querySelector('#m-home .hm-body .hm-sec h2')?.textContent||''`)) && await ev(`document.querySelectorAll('#m-home .hm-wait').length`) === 1 && await ev(`!!document.querySelector('#m-home .hm-ta')&&!!document.querySelector('#m-home .hm-go')`), await ev(`document.querySelector('#m-home .hm-body .hm-sec h2')?.textContent`));
  check("mobile keeps the agent list below the Home block", await ev(`document.querySelectorAll('#home-body .k-list .k-row').length`) >= 2);
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  // pending decisions: an idle agent whose input box shows a suggested next step
  const SEPL = "\x1b[38;5;244m" + "─".repeat(100) + "\x1b[39m";
  fs.writeFileSync(`${tmp}/idle.txt`, "  Here is the plan.\n" + SEPL + "\n❯\xa0\x1b[7mr\x1b[27m\x1b[2mestart the server and check the change\x1b[22m\n" + SEPL + "\n  ● main\n");
  spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", "adrar-claude-idle", "-c", repos.delta, "-x", "100", "-y", "30", "sh", "-c", `cat ${tmp}/idle.txt; sleep 600`]);
  await sleep(1500); await load("en", true);
  check("Home shows one line with the number of decisions, not a card per decision", await waitFor(`!!document.querySelector('.hm-attn .hm-pnote')`, 15000) && await ev(`document.querySelectorAll('.hm-pend').length`) === 0 && await ev(`document.querySelector('.hm-pnote .hm-pnn').textContent`) === "1" && /1 decision pending/.test(await ev(`document.querySelector('.hm-pnote').textContent`)), await ev(`document.querySelector('.hm-attn')?.textContent`));
  check("the Pending tab counts blocked agents plus open decisions", await waitFor(`(()=>{const b=document.querySelector('.tb-tab[data-tb=pending] .tb-n');return !!b&&!b.hidden&&b.textContent===String(cache.terminals.filter(wants).length+1)})()`, 8000) && /^\(\d+\) /.test(await ev(`document.title`)), await ev(`document.querySelector('.tb-tab[data-tb=pending]')?.outerHTML`));
  await shot("home-pending.png");
  await ev(`document.querySelector('.hm-pnote').click()`);
  check("the line opens Pending with the decision in Decisions", await waitFor(`topOf(tab)?.page==='pending'&&document.querySelectorAll('.pn-decide .pn-row').length===1`, 8000) && /restart the server and check the change/.test(await ev(`document.querySelector('.pn-decide .hm-line')?.textContent||''`)) && await ev(`document.querySelector('.tb-tab[data-tb=pending]').classList.contains('on')`));
  check("blocked agents are listed first, in Blocked", await ev(`(()=>{const s=[...document.querySelectorAll('.pn-sec')].map(x=>x.className);return s[0].includes('pn-blocked')})()`) && await ev(`document.querySelectorAll('.pn-blocked .pn-row').length`) === await ev(`cache.terminals.filter(wants).length`));
  check("a decision has Now, Later and Dismiss", await ev(`[...document.querySelectorAll('.pn-decide .pn-row button')].map(b=>b.textContent).join(',')`) === "Now,Later,Dismiss");
  await sleep(700); await shot("pending.png");
  await ev(`document.querySelector('.pn-decide [data-pend=later]').click()`);
  check("Later moves it to the Later group and Home no longer counts it", await waitFor(`document.querySelectorAll('.pn-later .pn-row').length===1&&!document.querySelector('.pn-decide')`, 8000) && await waitFor(`document.querySelector('.tb-tab[data-tb=pending] .tb-n').textContent===String(cache.terminals.filter(wants).length)`, 4000));
  await load("en", true); await ev(`pgOpen("pending")`);
  check("Later survives a reload", await waitFor(`document.querySelectorAll('.pn-later .pn-row').length===1`, 8000));
  await ev(`document.activeElement?.blur?.()`);
  for (let i = 0; i < 8; i++) await send("Input.dispatchKeyEvent", { type: "keyDown", key: "j", text: "j" }).then(() => send("Input.dispatchKeyEvent", { type: "keyUp", key: "j" }));
  check("j moves the selection down to the last row", await ev(`document.querySelector('.pn-row.sel')?.closest('.pn-sec')?.classList.contains('pn-later')`));
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "d", text: "d" }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "d" });
  check("d dismisses the selected decision", await waitFor(`!document.querySelector('.pn-later')`, 8000));
  // an automatic suggestion left open for more than a day moves to Later by itself
  await ev(`api("/api/sidebar",{pending:{}})`);
  await ev(`localStorage.setItem("adrar.pendSeen",JSON.stringify({"adrar-claude-idle\\nrestart the server and check the change":Date.now()-2*864e5}))`);
  await load("en", true); await ev(`pgOpen("pending")`);
  check("a decision older than a day moves to Later", await waitFor(`document.querySelectorAll('.pn-later .pn-row').length===1&&!document.querySelector('.pn-decide')`, 10000), await ev(`JSON.stringify([localStorage.getItem("adrar.pendSeen"),cache.sidebar.pending])`));
  await shot("pending-later.png");
  // phone: the same page with full-width rows and the actions under the text, in light and Spanish
  await ev(`api("/api/sidebar",{pending:{}})`); await ev(`localStorage.removeItem("adrar.pendSeen")`);
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await load("es", false); await waitFor(`!!document.querySelector('#m-home .hm-pnote')`, 15000); await shot("home-pending-phone-light.png");
  await ev(`document.querySelector('#m-home .hm-pnote').click()`);
  check("phone: the line opens Pending with the top bar", await waitFor(`topOf(tab)?.page==='pending'&&document.querySelectorAll('.pn-decide .pn-row').length===1&&!document.querySelector('#top').hidden`, 8000) && /Decisiones/.test(await ev(`document.querySelector('.pn-decide h2').textContent`)));
  await sleep(400); await shot("pending-phone-light.png");
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await load("es", false); await ev(`pgOpen("pending")`); await waitFor(`document.querySelectorAll('.pn-row').length>1`, 8000); await sleep(300); await shot("pending-light.png");
  await ev(`api("/api/sidebar",{pending:{}})`); await ev(`localStorage.removeItem("adrar.pendSeen")`);
  await ev(`api("/api/sidebar",{pending:{},pendingAuto:false})`); await load("en", true);
  check("with the setting off a suggestion is not shown", await ev(`!document.querySelector('.hm-pnote')`));
  await ev(`api("/api/sidebar",{pendingAuto:true})`);
  spawnSync("tmux", ["-L", sock, "kill-session", "-t", "adrar-claude-idle"]);
  // GitHub off
  srv.kill(); await sleep(500); start(false); errs = [];
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/agents`, { headers: { "X-Adrar-Token": tok } })).ok) break; } catch {} await sleep(200); }
  await load("en", true);
  check("no GitHub: no badges", await ev(`document.querySelectorAll('.hm-bdg').length`) === 0 && await ev(`document.querySelectorAll('.hm-proj').length`) === 4);
  await shot("home-nogithub.png");
  check("no page errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300) + " errors: " + JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "home-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
