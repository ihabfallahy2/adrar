// Headless Chromium check of the Settings page: gear and Ctrl/Cmd+, open it, categories, search, the Rules page, runners, read-only GitHub and
// server sections (no secrets), the floating shortcuts window (?, Ctrl/Cmd+/, Esc, focus), the Ctrl+K entries and Adrar.registerSettingsSection.
// Not part of `unittest` (needs Chromium and Node >= 22). Usage: node tests/settings_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port, private tmux socket): it never touches a running installation.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "settings-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-st-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sock = `st${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1", ADRAR_ALLOWED_HOSTS: "runner.example.ts.net" };
delete env.ADRAR_GITHUB_WRITE; delete env.ADRAR_TRUST_PROXY;
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill("SIGKILL"); spawnSync("sleep", ["0.3"]); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
const errs = [];
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text + " " + (d.params.entry.url || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  globalThis.__shot = shot;
  const click = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  const txt = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent||''`);
  const cnt = sel => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  const key = (k, o = {}, target = "document") => ev(`${target}.dispatchEvent(new KeyboardEvent("keydown",${JSON.stringify({ bubbles: true, cancelable: true, ...o, key: k })}))`);
  const setInput = (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  const cats = () => ev(`[...document.querySelectorAll('.st-cat')].map(b=>b.dataset.cat).join()`);
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.lang","en")`);
  await send("Page.navigate", { url: "about:blank" }); await sleep(200);
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
  await waitFor(`document.querySelector('#dsk-side .d-list')`, 12000);

  // ---- open: gear, Ctrl+, ----
  check("the old Settings & shortcuts sheet is gone", await ev(`typeof dskAbout==="undefined"`));
  check("the gear sits at the right end of the top bar, not in the sidebar", await ev(`!!document.querySelector('#top .tb-gear svg')&&/Settings/.test(document.querySelector('.tb-gear').getAttribute('aria-label'))&&!document.querySelector('#dsk-side .d-set')`));
  await click(".tb-gear");
  check("the gear opens the Settings page (no sheet)", await waitFor(`document.querySelector('.st-cat')`, 6000) && await cnt(".k-sheet.k-on") === 0 && await txt(".pg-h h1") === "Settings");
  check("the gear is marked as current", await ev(`document.querySelector('.tb-gear').classList.contains('on')`));
  check("no section tab is marked while in Settings", await cnt("#top .tb-tab.on") === 0);
  check("the gear icon has a size", await ev(`(()=>{const r=document.querySelector('.tb-gear svg').getBoundingClientRect();return r.width>=12&&r.height>=12})()`));
  check("categories", await cats() === "general,icons,agents,rules,automations,github,server,shortcuts", await cats());
  await shot("settings-general.png");
  // ---- icons: pick the animated variant of a state ----
  await click('.st-cat[data-cat=icons]');
  check("Icons lists every state with its variants", await waitFor(`document.querySelectorAll('.st-ic').length===19&&document.querySelectorAll('.st-ico').length===49`, 4000));
  check("the default variant of each state is the one selected", await ev(`[...document.querySelectorAll('.st-ic')].every(r=>r.querySelectorAll('.st-ico.on').length===1)&&document.querySelector('.st-ic[data-state=working] .st-ico.on').dataset.variant==='breathing'`));
  await ev(`localStorage.removeItem('adrar.si')`);
  check("picking a variant stores it and marks it", await ev(`(()=>{document.querySelector('.st-ic[data-state=working] .st-ico[data-variant=ripples]').click();return JSON.parse(localStorage.getItem('adrar.si')).working==='ripples'&&document.querySelector('.st-ic[data-state=working] .st-ico[data-variant=ripples]').getAttribute('aria-checked')==='true'&&AdrarUI.stateIcon.choice('working')==='ripples'})()`));
  check("symbols of that state use the new variant right away", await ev(`(()=>{const e=AdrarUI.stateIcon('working');document.body.append(e);const r=!!e.querySelector('.sv-a-png');e.remove();return r})()`));
  check("the previews keep their own variant", await ev(`!!document.querySelector('.st-ic[data-state=working] .st-ico[data-variant=breathing] .k-si .si-bre')`));
  await shot("settings-icons.png");
  check("Restore defaults clears the pick", await ev(`(()=>{document.querySelector('.st-icr').click();return localStorage.getItem('adrar.si')===null&&AdrarUI.stateIcon.choice('working')==='breathing'})()`));
  await click('.st-cat[data-cat=general]');
  const home = async () => { await click(".tb-tab[data-tb=agents]"); return waitFor(`!document.querySelector('.st-cat')`, 5000); };   // the closed page leaves the DOM after its transition
  check("home is shown again", await home());
  await key(",", { code: "Comma", ctrlKey: true });
  check("Ctrl+, opens Settings", await waitFor(`document.querySelector('.st-cat')`, 4000));
  await home();
  await key(",", { code: "Comma", metaKey: true });
  check("Cmd+, opens Settings", await waitFor(`document.querySelector('.st-cat')`, 4000));

  // ---- General, Agents ----
  check("General has the language row, the version and the about text", await ev(`!!document.querySelector('.st-sec[data-cat=general] .d-langrow')`) && await waitFor(`/^\\d+\\.\\d+/.test(document.querySelector('.st-version .st-rv')?.textContent||'')`, 4000) && /tmux/.test(await txt(".st-sec[data-cat=general]")));
  await click(".st-cat[data-cat=agents]");
  check("Agents lists the CLIs with command and installed state", await waitFor(`document.querySelectorAll('.st-sec[data-cat=agents] [data-block=installed] .st-ag').length>=3`, 6000) && /claude/.test(await txt("[data-block=installed] .st-ag[data-agent=claude] code")) && /Not installed|Installed/.test(await txt("[data-block=installed] .st-ag[data-agent=claude]")));
  check("Agents shows how rules are delivered", await ev(`[...document.querySelectorAll('[data-block=delivery] .st-ag')].some(r=>/System instructions|First message/.test(r.textContent))`));

  // ---- Rules inline ----
  await click(".st-cat[data-cat=rules]");
  check("Rules has the level switcher, editor, preview and files inline", await waitFor(`document.querySelector('.rl-layer[data-scope=global]')&&document.querySelector('.rl-pick')&&document.querySelectorAll('.rl-pa').length===3&&document.querySelector('.rl-files .rl-nf')`, 6000) && await cnt(".k-sheet.k-on") === 0 && await cnt(".rl-stop,.rl-mode") === 0);
  await ev(`(()=>{const t=document.querySelector('.rl-layer .rl-ta');t.value='Settings page rule';t.dispatchEvent(new Event('input'))})()`);
  check("the preview updates while typing", await waitFor(`document.querySelector('.rl-pa[data-agent=claude] .rl-pre').textContent.includes('Settings page rule')`, 3000));
  await click(".rl-host .rl-save"); await sleep(800);
  let saved = ""; try { saved = JSON.parse(fs.readFileSync(`${tmp}/c/adrar/rules.json`, "utf8")).global.rules; } catch {}
  check("saving the global rules from the page stores them", saved === "Settings page rule", saved);

  // ---- Runners ----
  await click(".st-cat[data-cat=automations]");
  check("Automations & runners has the runners section", await waitFor(`document.querySelector('.rn-sec .rn-addb')`, 4000));

  // ---- GitHub: read-only ----
  await click(".st-cat[data-cat=github]");
  check("GitHub shows read On and write Off", await waitFor(`/On/.test(document.querySelector('.st-gh-read')?.textContent||'')`, 4000) && /Off/.test(await txt(".st-gh-write")));
  check("GitHub environment options are read-only and say how to change them", await ev(`!document.querySelector('.st-sec[data-cat=github] input,.st-sec[data-cat=github] select')`) && /environment/.test(await txt(".st-sec[data-cat=github]")));
  check("the sign-in card shows the adrar symbol, the connection node and the account joined by a line", await ev(`(()=>{const h=document.querySelector('.st-sec[data-cat=github] .st-gh-hero[data-state=rest]');return !!h&&h.querySelectorAll('.st-gh-end').length===2&&!!h.querySelector('.st-gh-node .k-si')&&h.querySelectorAll('.st-gh-line').length===2})()`));
  // connected (a made-up token; GitHub is never reached with it) with the repositories answered by a stub of the page's fetch
  fs.mkdirSync(`${tmp}/s/adrar`, { recursive: true }); fs.writeFileSync(`${tmp}/s/adrar/github-auth.json`, JSON.stringify({ token: "x", login: "octo-dev" }));
  await ev(`window.__f=window.fetch;window.__opened=null;window.Adrar.openRepository=n=>{window.__opened=n;return true};window.fetch=(u,o)=>String(u).includes('/api/gh/auth/repos')?Promise.resolve(new Response(JSON.stringify({total:8,repos:[{name:'acme/api',private:true},{name:'octo-dev/adrar',private:false},{name:'octo-dev/b',private:true},{name:'octo-dev/c',private:false},{name:'octo-dev/d',private:false},{name:'octo-dev/e',private:false}]}),{status:200,headers:{'Content-Type':'application/json'}})):window.__f(u,o)`);
  await click(".st-cat[data-cat=general]"); await click(".st-cat[data-cat=github]");
  check("connected: the repositories hang from the account as branches", await waitFor(`document.querySelectorAll('.st-gh-tree .st-gh-chip[data-repo]').length===6`, 6000) && await ev(`[...document.querySelectorAll('.st-gh-tree .st-gh-chip[data-repo]')].map(b=>b.dataset.repo).join()`) === "acme/api,octo-dev/adrar,octo-dev/b,octo-dev/c,octo-dev/d,octo-dev/e");
  check("a repository of another owner shows its owner, one of yours does not", await ev(`(()=>{const c=[...document.querySelectorAll('.st-gh-chip[data-repo]')];return !!c[0].querySelector('.st-gh-own')&&!c[1].querySelector('.st-gh-own')})()`));
  check("private repositories carry a lock title; +2 more and the manage node close the tree", await ev(`document.querySelector('.st-gh-chip[data-repo="acme/api"]').title.length>0&&!document.querySelector('.st-gh-chip[data-repo="octo-dev/adrar"]').title&&/2/.test(document.querySelector('.st-gh-more').textContent)&&!!document.querySelector('.st-gh-add[data-gs=install]')&&document.querySelector('.st-gh-row.last .st-gh-add')!==null`));
  await click('.st-gh-chip[data-repo="octo-dev/adrar"]');
  check("clicking a repository opens it with Adrar.openRepository", await ev(`window.__opened==="octo-dev/adrar"`));
  fs.rmSync(`${tmp}/s/adrar/github-auth.json`, { force: true }); await ev(`window.fetch=window.__f`);
  await click(".st-cat[data-cat=general]"); await click(".st-cat[data-cat=github]");
  check("GitHub offers Connect GitHub, the only button, and sends nothing until pressed", await waitFor(`document.querySelectorAll('.st-sec[data-cat=github] button').length===1 && !!document.querySelector('.st-sec[data-cat=github] [data-gs=connect]')`, 4000));

  // ---- Server: read-only, no secrets ----
  await click(".st-cat[data-cat=server]");
  check("Server shows host, port and allowed hosts", await waitFor(`/127\\.0\\.0\\.1/.test(document.querySelector('.st-host')?.textContent||'')`, 4000) && await txt(".st-port .st-rv") === String(port) && /runner\.example\.ts\.net/.test(await txt(".st-hosts")));
  check("Server shows the directories", /adrar/.test(await txt("[data-block=dirs]")));
  const page = await ev(`document.documentElement.outerHTML+JSON.stringify(localStorage)`);
  check("Server section is read-only and the token is nowhere in the page", await ev(`!document.querySelector('.st-sec[data-cat=server] input,.st-sec[data-cat=server] button')`) && !page.includes(tok));
  await shot("settings-server.png");

  // ---- search ----
  await setInput(".st-q", "language");
  check("search filters to the matching setting", await cats() === "general" && await cnt(".st-block") === 1 && await ev(`!!document.querySelector('.st-block .d-langrow')`), await cats());
  await setInput(".st-q", "ADRAR_TRUST_PROXY");
  check("search also matches option names", await cats() === "server", await cats());
  await setInput(".st-q", "zzzz-nothing");
  check("search with no match shows an empty state", await cnt(".st-empty") === 1 && await cnt(".st-cat") === 0);
  await setInput(".st-q", "");
  check("clearing the search restores the categories", await cnt(".st-cat") === 8);

  // ---- shortcuts window ----
  await click(".st-cat[data-cat=shortcuts]"); await ev(`document.querySelector('.st-keys').focus()`); await click(".st-keys");
  check("the Shortcuts category opens the floating window", await waitFor(`document.querySelector('.kb-win')`, 3000) && await ev(`document.querySelector('.kb-win').getAttribute('role')==='dialog'&&!!document.querySelector('.kb-win').getAttribute('aria-label')`) && await cnt(".k-sheet.k-on") === 0);
  check("the window lists the new shortcuts", /Ctrl\/Cmd ,/.test(await txt(".kb-win")) && /Ctrl\/Cmd \//.test(await txt(".kb-win")));
  check("focus moves into the window", await ev(`document.activeElement===document.querySelector('.kb-win')`));
  await shot("shortcuts-window.png");
  await key("Escape", { code: "Escape" });
  check("Esc closes the window and returns focus", await cnt(".kb-win") === 0 && await ev(`document.activeElement&&document.activeElement.classList.contains('st-keys')`) && await cnt(".st-cat") === 8);
  await ev(`document.activeElement&&document.activeElement.blur()`);
  await key("?", { code: "Slash", shiftKey: true });
  check("? opens the window", await waitFor(`document.querySelector('.kb-win')`, 3000));
  await key("Escape", { code: "Escape" });
  await key("/", { code: "Slash", ctrlKey: true });
  check("Ctrl+/ opens the window", await waitFor(`document.querySelector('.kb-win')`, 3000));
  await key("/", { code: "Slash", metaKey: true });
  check("Cmd+/ toggles it closed", await cnt(".kb-win") === 0);
  await ev(`document.querySelector('.st-q').focus()`);
  await key("?", { code: "Slash", shiftKey: true }, "document.querySelector('.st-q')");
  check("? typed in a text field does not open the window", await cnt(".kb-win") === 0);
  await ev(`document.querySelector('.st-q').blur()`);

  // ---- Ctrl+K ----
  await key("k", { code: "KeyK", ctrlKey: true });
  await waitFor(`document.querySelector('.sp-row')`, 4000);
  const rows = await ev(`[...document.querySelectorAll('.sp-row .sp-t')].map(e=>e.textContent)`);
  check("Ctrl+K lists Settings and Keyboard shortcuts", rows.includes("Settings") && rows.includes("Keyboard shortcuts") && rows.includes("Home"), rows.join());
  await ev(`[...document.querySelectorAll('.sp-row')].find(r=>/Keyboard shortcuts/.test(r.textContent)).click()`);
  check("the palette entry opens the shortcuts window", await waitFor(`document.querySelector('.kb-win')`, 3000));
  await key("Escape", { code: "Escape" });
  await home();
  await key("k", { code: "KeyK", ctrlKey: true }); await waitFor(`document.querySelector('.sp-row')`, 4000);
  await ev(`[...document.querySelectorAll('.sp-row')].find(r=>/^Settings/.test(r.textContent)).click()`);
  check("the palette entry opens Settings", await waitFor(`document.querySelector('.st-cat')`, 4000));

  // ---- extension API ----
  const bad = await ev(`[Adrar.registerSettingsSection(), Adrar.registerSettingsSection({id:"x"}), Adrar.registerSettingsSection({id:"rules",title:"T",render(){}}), Adrar.registerSettingsSection({id:"bad id",title:"T",render(){}}), Adrar.registerSettingsSection({id:"nt",render(){}})]`);
  check("invalid sections are rejected without throwing", bad.every(x => x === null) && await cnt(".st-cat") === 8, JSON.stringify(bad));
  await ev(`window.__h=Adrar.registerSettingsSection({id:"acme",title:"Acme tools",render(c){c.textContent="hello from acme"}})`);
  check("a registered section appears as a category", await cats() === "general,icons,agents,rules,automations,github,server,shortcuts,acme");
  await click(".st-cat[data-cat=acme]");
  check("its render() fills the content area", await txt(".st-ext[data-ext=acme]") === "hello from acme");
  await setInput(".st-q", "acme");
  check("search finds it by title", await cats() === "acme");
  await setInput(".st-q", "");
  await ev(`window.__h.unregister()`);
  check("unregister removes it", await cnt(".st-cat") === 8 && await ev(`document.querySelector('.st-cat.on')?.dataset.cat==="general"`));

  // ---- PC layout: category column with search on the left, sections in cards on the right ----
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  check("PC: the search field sits above the categories in the left column", await waitFor(`(()=>{const q=document.querySelector('.st-sb').getBoundingClientRect(),c=document.querySelector('.st-cats').getBoundingClientRect(),m=document.querySelector('.st-main').getBoundingClientRect();return q.bottom<=c.top+1&&c.right<=m.left+1&&Math.abs(q.left-c.left)<2})()`, 4000));
  await click(".st-cat[data-cat=github]");
  check("PC: switching category shows its card with a title", await waitFor(`document.querySelector('.st-main .st-sec[data-cat=github] .st-ct')&&document.querySelector('.st-cat.on')?.dataset.cat==='github'&&document.querySelectorAll('.st-sec').length===1`, 3000));
  check("PC: the phone list is not shown", await ev(`document.querySelector('.st-pl').hidden||getComputedStyle(document.querySelector('.st-pl')).display==='none'`));
  await send("Emulation.setDeviceMetricsOverride", { width: 834, height: 1100, deviceScaleFactor: 1, mobile: false });
  check("tablet: the category column stays beside the sections", await waitFor(`getComputedStyle(document.querySelector('.st-cats')).display!=="none"&&document.querySelector('.st-cats').getBoundingClientRect().right<=document.querySelector('.st-main').getBoundingClientRect().left+1`, 3000));
  await shot("settings-narrow.png");

  // ---- phone layout: grouped list, open a category, back, nothing scrolls sideways ----
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });   // a fresh load: the phone layout is chosen at start
  await waitFor(`window.Adrar&&document.querySelector('.tb-gear')`, 12000); await ev(`Adrar.setVisibility(true)`);
  await click(".tb-gear"); await waitFor(`document.querySelector('.st-pr')`, 6000);
  check("phone: the grouped list replaces the category column", await waitFor(`document.querySelectorAll('.st-grp').length===3&&document.querySelectorAll('.st-pr').length===8&&getComputedStyle(document.querySelector('.st-cats')).display==='none'`, 4000));
  check("phone: the groups are Appearance, Work and System", await ev(`[...document.querySelectorAll('.st-gh')].map(e=>e.textContent).join()`) === "Appearance,Work,System");
  check("phone: rows show the current value", await waitFor(`/of/.test(document.querySelector('.st-pr[data-cat=agents] .st-pv')?.textContent||'')&&/Read/.test(document.querySelector('.st-pr[data-cat=github] .st-pv')?.textContent||'')`, 6000));
  check("phone: the top bar shows on the list", await ev(`getComputedStyle(document.querySelector('#top')).display!=='none'`));
  check("phone: nothing scrolls sideways on the list", await ev(`document.documentElement.scrollWidth<=innerWidth`));
  await shot("settings-phone-list.png");
  await click(".st-pr[data-cat=server]");
  check("phone: tapping a row opens the category with a back link", await waitFor(`document.querySelector('.st-back')&&document.querySelector('.st-sec[data-cat=server]')&&document.querySelector('.st-ph')?.textContent==='Server & security'`, 3000) && await ev(`document.querySelector(".st-pl").hidden`), await ev(`[!!document.querySelector(".st-back"),document.querySelector(".st-ph")?.textContent,document.querySelectorAll(".st-sec").length].join()`));
  check("phone: the top bar hides inside a category", await ev(`getComputedStyle(document.querySelector('#top')).display==='none'`));
  check("phone: nothing scrolls sideways in a category", await ev(`document.documentElement.scrollWidth<=innerWidth`));
  await shot("settings-phone-category.png");
  await click(".st-back");
  check("phone: back returns to the list and shows the top bar", await waitFor(`document.querySelectorAll('.st-pr').length===8&&getComputedStyle(document.querySelector('#top')).display!=='none'`, 3000));
  await setInput(".st-q", "language");
  check("phone: search shows matching sections instead of the list", await waitFor(`document.querySelectorAll('.st-pr').length===0||document.querySelector('.st-pl').hidden`, 3000) && await cnt(".st-block") === 1);
  await setInput(".st-q", "");

  check("no console errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e).slice(0, 300)); try { await globalThis.__shot("failure.png"); } catch {} console.log("page errors:", JSON.stringify(errs)); }
fs.writeFileSync(path.join(out, "settings-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
