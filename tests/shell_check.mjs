// Headless Chromium check of the app shell (#233): top bar only on PC Home, the session sidebar only beside an open chat, History as a
// page with search, filters and groups, a single navigation on phones, the greeting, and the agent menu. Not part of `unittest`
// (needs Chromium, tmux and Node >= 22). Usage: node tests/shell_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket) and stand-in agent CLIs.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "shell-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(root, ".shell-check-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const j = o => JSON.stringify(o);
fs.mkdirSync(`${tmp}/bin`); fs.mkdirSync(`${tmp}/api`);
spawnSync("git", ["init", "-q", `${tmp}/api`]);
for (const a of ["claude", "codex", "gemini", "agy"]) fs.writeFileSync(`${tmp}/bin/${a}`, "#!/bin/sh\nexec sleep 300\n", { mode: 0o755 });
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true }); fs.mkdirSync(`${tmp}/web`);
for (const [n, t, d, h] of [["a", "Fix the parser", "api", 0.1], ["b", "Add dark mode", "web", 2], ["c", "Update the docs", "api", 30]]) {
  const f = `${tmp}/.claude/projects/p/${n}.jsonl`, cwd = `${tmp}/${d}`, ts = new Date(Date.now() - h * 3600e3).toISOString();
  fs.writeFileSync(f, [{ type: "ai-title", aiTitle: t }, { type: "user", timestamp: ts, cwd, entrypoint: "cli", message: { role: "user", content: t } }, { type: "assistant", timestamp: ts, cwd, entrypoint: "cli", message: { id: "m" + n, role: "assistant", model: "claude-test", content: [{ type: "text", text: "Done." }] } }].map(j).join("\n") + "\n");
  const when = new Date(Date.now() - h * 3600e3); fs.utimesSync(f, when, when);
}
const sock = `sh${process.pid}`;
spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", "adrar-claude-work", "-c", `${tmp}/api`, "-x", "100", "-y", "30", "sh", "-c", "printf '%s\\n' '✻ Refactoring the parser… (12s · esc to interrupt)'; sleep 600"]);
const env = { ...process.env, GIT_CEILING_DIRECTORIES: tmp, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, PATH: `${tmp}/bin:${process.env.PATH}` };
delete env.ADRAR_GITHUB;
const results = []; let srv, ch, port, errs = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} try { srv && srv.kill(); } catch {} spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {} process.exit(code); }
try {
  port = freePort();
  srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
  let tok = ""; for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  const ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" ")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  await send("Runtime.enable"); await send("Page.enable");
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  const load = async (w, h, touch) => {
    await send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 0 });
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(800);
    await ev(`localStorage.setItem("adrar.lang","en");localStorage.setItem("adrar.welcomed","1")`);
    await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
    await waitFor(`document.querySelector('.hm-wait,.hm-run')`, 20000); await sleep(500);
  };
  const vis = sel => `(()=>{const e=document.querySelector(${j(sel)});return !!e&&!!(e.offsetWidth||e.offsetHeight)&&getComputedStyle(e).visibility!=="hidden"})()`;

  // ---- PC
  await load(1440, 900, false);
  check("PC Home: top bar with the section tabs", await ev(vis("#top .tb-tabs")) && await ev(`document.querySelectorAll('.tb-tab').length`) >= 4);
  check("PC Home: no session sidebar", !await ev(vis("#dsk-side")));
  check("PC Home: the page is full width", await ev(`document.querySelector('.hm-in').getBoundingClientRect().left`) < 200);
  const h1 = await ev(`document.querySelector('.hm-head h1').textContent`);
  check("PC Home: greeting present", /^Good (morning|afternoon|evening)$/.test(h1), h1);
  check("PC Home: summary line present", (await ev(`document.querySelector('.hm-head p').textContent`)).length > 0);
  check("PC Home: agent and folder pickers are filled", (await ev(`document.querySelector('.hm-ag').textContent`)).trim().length > 0 && (await ev(`document.querySelector('.hm-fold').textContent`)).trim().length > 0);
  check("PC Home: live counters in the top bar", await ev(vis(".tb-cs")) && /working/.test(await ev(`document.querySelector('.tb-cs').textContent`)));
  await shot("pc-home.png");
  // agent menu
  await ev(`document.querySelector('.hm-ag').click()`); await sleep(300);
  check("agent menu opens anchored below its button", await ev(`(()=>{const p=document.querySelector('.k-pop'),b=document.querySelector('.hm-ag');if(!p)return false;const a=p.getBoundingClientRect(),r=b.getBoundingClientRect();return Math.abs(a.left-r.left)<4&&Math.abs(a.top-r.bottom)<12})()`));
  check("agent menu lists the installed agents", (await ev(`document.querySelectorAll('.k-pop .k-pop-i').length`)) >= 2);
  await shot("pc-agent-menu.png");
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await sleep(200);
  check("Escape closes the agent menu", await ev(`!document.querySelector('.k-pop')`));
  await ev(`document.querySelector('.hm-ag').click()`); await sleep(300);
  await ev(`document.querySelector('.hm-ta').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await sleep(200);
  check("a click outside closes the agent menu", await ev(`!document.querySelector('.k-pop')`));
  await ev(`document.querySelector('.hm-ag').click()`); await sleep(300);
  await ev(`document.querySelectorAll('.k-pop .k-pop-i')[1].click()`); await sleep(200);
  check("choosing an agent closes the menu", await ev(`!document.querySelector('.k-pop')`));
  await ev(`document.querySelector('.hm-ag').click()`); await sleep(300);
  await ev(`document.querySelector('.tb-tab[data-tb=repos]').click()`); await sleep(500);
  check("the menu is not left mounted when Home is hidden", await ev(`!document.querySelector('.k-pop')`));
  await ev(`document.querySelector('.tb-tab[data-tb=agents]').click()`); await sleep(300);
  // History
  await ev(`document.querySelector('.tb-tab[data-tb=hist]').click()`); await sleep(800);
  await waitFor(`document.querySelectorAll('#hist-body .hrow').length>=3`);
  check("PC History: full-width page, no sidebar", await ev(vis("#tv-hist")) && !await ev(vis("#dsk-side")) && await ev(`document.querySelector('#pg-hist').getBoundingClientRect().width`) > 1000);
  check("PC History: title, search, agent filters and date/project switch", await ev(`document.querySelector('#t-hist').textContent`) === "History" && await ev(vis("#hist-search input")) && await ev(`document.querySelectorAll('#hist-chips .hist-chip').length`) >= 3 && await ev(`document.querySelectorAll('#hist-grp .hist-chip').length`) === 2);
  check("PC History: grouped rows by date", await ev(`[...document.querySelectorAll('#hist-body .k-sec span:first-child')].map(e=>e.textContent).join()`).then(v => /Today/.test(v) && v.split(",").length >= 2));
  await ev(`document.querySelectorAll('#hist-grp .hist-chip')[1].click()`); await sleep(300);
  check("PC History: by project groups the sessions by folder", await ev(`[...document.querySelectorAll('#hist-body .k-sec span:first-child')].map(e=>e.textContent).sort().join()`) === "api,web");
  await ev(`document.querySelectorAll('#hist-grp .hist-chip')[0].click()`); await sleep(200);
  check("PC History: the top bar marks History", await ev(`document.querySelector('.tb-tab.on').dataset.tb`) === "hist");
  await shot("pc-history.png");
  await ev(`document.querySelector('#hist-body .hrow').click()`); await sleep(1500);
  check("PC History: opening a row opens the chat with the sidebar", await ev(`document.documentElement.classList.contains('in-chat')`) && await ev(vis("#dsk-side")));
  // a chat: the sidebar appears
  await ev(`document.querySelector('.tb-tab[data-tb=agents]').click()`); await sleep(400);
  await ev(`document.querySelector('.hm-wait .hm-btn, .hm-run, .hm-wait').click()`); await sleep(1500);
  check("PC chat open: session sidebar visible", await ev(vis("#dsk-side")) && await ev(`document.documentElement.classList.contains('in-chat')`));
  await shot("pc-chat.png");
  await ev(`document.querySelector('.tb-tab[data-tb=agents]').click()`); await sleep(500);
  check("back on Home: the sidebar is gone again", !await ev(vis("#dsk-side")));
  await ev(`document.querySelector('.tb-tab[data-tb=mywork]').click()`); await sleep(500);
  check("My work is full width without sidebar", !await ev(vis("#dsk-side")));

  // ---- phone
  await load(390, 844, true);
  check("phone: one navigation bar (top tabs only)", await ev(vis("#top .tb-tabs")) && !await ev(`(()=>{const b=document.querySelector('.k-tabbar');return !!b&&getComputedStyle(b).display!=="none"})()`));
  check("phone: greeting and filled pickers", /^Good/.test(await ev(`document.querySelector('#m-home .hm-head h1').textContent`)) && (await ev(`document.querySelector('#m-home .hm-ag').textContent`)).trim().length > 0 && (await ev(`document.querySelector('#m-home .hm-fold').textContent`)).trim().length > 0);
  check("phone: no sideways scroll", await ev(`document.documentElement.scrollWidth<=innerWidth`));
  await shot("phone-home.png");
  await ev(`document.querySelector('.tb-tab[data-tb=hist]').click()`); await waitFor(`document.querySelectorAll('#hist-body .hrow').length>=3`);
  check("phone History: grouped list, floating new-session button, one navigation", await ev(vis("#hist-body .hrow")) && await ev(vis("#hist-fab")) && await ev(`document.querySelectorAll('#hist-body .k-sec').length`) >= 2 && await ev(vis("#top .tb-tabs")) && !await ev(`(()=>{const b=document.querySelector('.k-tabbar');return !!b&&getComputedStyle(b).display!=="none"})()`));
  check("phone History: no sideways scroll", await ev(`document.documentElement.scrollWidth<=innerWidth`));
  await shot("phone-history.png");
  await ev(`document.querySelector('#hist-body .hrow').click()`); await waitFor(`document.querySelector('#tv-hist .sessv')`);
  check("phone History: the new-session button hides over an opened session", !await ev(vis("#hist-fab")));
  await shot("phone-history-open.png");
  await ev(`document.querySelector('#tv-hist .sessv .k-back').click()`); await waitFor(`!document.querySelector('#tv-hist .sessv')`);
  check("phone History: the new-session button returns on the list", await ev(vis("#hist-fab")));
  // ---- tablet (touch)
  await load(834, 1100, true);
  check("tablet: top bar tabs on one row and no bottom bar", await ev(`document.querySelector('.tb-tabs').getBoundingClientRect().top<document.querySelector('.tb-brand').getBoundingClientRect().bottom`) && !await ev(`(()=>{const b=document.querySelector('.k-tabbar');return !!b&&getComputedStyle(b).display!=="none"})()`));
  await shot("tablet-home.png");
  check("no page errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300) + " errors: " + JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "shell-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
