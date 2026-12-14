// Headless Chromium check of the embedding hooks (Adrar.registerBarHost, setVisibility, setPerf).
// Not part of `unittest` (needs Chromium and Node >= 22). Usage: node tests/embed_check.mjs [outdir]
// It starts its own server (temporary HOME/XDG, ephemeral port, private tmux socket) and its own browser.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "embed-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-embed-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
fs.mkdirSync(`${tmp}/ext`, { recursive: true });
fs.writeFileSync(`${tmp}/ext/host.js`, `
window.__states = []; window.__detached = 0; window.__modal = [];
window.__mk = () => Adrar.registerBarHost({ update: s => window.__states.push(s), modal: v => window.__modal.push(v), detach: () => window.__detached++ });
window.__h = window.__mk();
`);
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`,
  ADRAR_TMUX_SOCKET: `embed${process.pid}`, ADRAR_EXTENSIONS_DIR: `${tmp}/ext` };
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill(); spawnSync("tmux", ["-L", env.ADRAR_TMUX_SOCKET, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errs = []; let apiHits = 0;
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Network.requestWillBeSent" && d.params.request.url.includes("/api/")) apiHits++;
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  await send("Network.enable"); await send("Runtime.enable"); await send("Page.enable");
  await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(2500);

  check("host registered by the extension after start-up: local bar removed", await ev(`document.querySelectorAll('.k-tabbar').length`) === 0);
  const st0 = await ev(`window.__states.at(-1)`);
  check("host received state", st0 && st0.tabs.map(t => t.id).join() === "home,hist" && st0.selected === "home", JSON.stringify(st0));
  check("state is plain data", await ev(`JSON.stringify(window.__states.at(-1)) === JSON.stringify(JSON.parse(JSON.stringify(window.__states.at(-1)))) `));
  check("getBarState matches", await ev(`JSON.stringify(Adrar.getBarState()) === JSON.stringify(window.__states.at(-1))`));
  await shot("mobile-hosted.png");
  await ev(`window.__h.tap('tab','hist')`); await sleep(400);
  check("tap(tab) switches tab", await ev(`!document.getElementById('tv-hist').hidden && document.getElementById('tv-home').hidden`));
  check("host notified of new selection", await ev(`window.__states.at(-1).selected`) === "hist");
  await ev(`window.__sh = AdrarUI.sheet({content: 'x', title: 't'})`); await sleep(300);
  await ev(`window.__sh.close()`); await sleep(300);
  check("host.modal true then false around a sheet", JSON.stringify(await ev(`window.__modal`)) === "[true,false]");
  await ev(`window.__h.setSpace(80)`);
  check("setSpace sets --k-bar-space", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--k-bar-space').trim()`) === "80px");
  check("setSpace sets --k-host-space", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--k-host-space').trim()`) === "80px");
  await sleep(100);
  const fab = await ev(`(() => { const r = document.getElementById('hist-fab').getBoundingClientRect(); return { bottom: r.bottom, h: r.height, vh: innerHeight }; })()`);
  check("History + button stays above the host's bar", fab.h > 0 && fab.bottom <= fab.vh - 80, JSON.stringify(fab));
  await shot("mobile-hosted-history.png");
  await ev(`window.__h.tap('tab','home')`); await sleep(300);

  // visibility: polling stops with setVisibility(false) and resumes with true/null
  await ev(`Adrar.setVisibility(true)`); await sleep(500);
  let a = apiHits; await sleep(6500); const live = apiHits - a;
  check("polling while visible", live > 0, `requests=${live}`);
  await ev(`Adrar.setVisibility(false)`); await sleep(500);
  check("K.visible follows the override", await ev(`AdrarUI.visible`) === false);
  a = apiHits; await sleep(6500);
  check("setVisibility(false) stops polling", apiHits - a === 0, `requests=${apiHits - a}`);
  await ev(`Adrar.setVisibility(true)`); await sleep(500);
  a = apiHits; await sleep(6500);
  check("setVisibility(true) resumes polling", apiHits - a > 0, `requests=${apiHits - a}`);
  await ev(`Adrar.setVisibility(null)`); await sleep(300);
  // headless Chromium reports document.visibilityState "hidden"; null must follow whatever the document says
  check("setVisibility(null) follows the document again", await ev(`AdrarUI.visible === (document.visibilityState !== 'hidden')`));

  // perf
  await ev(`Adrar.setPerf('low')`);
  check("setPerf(low)", await ev(`document.documentElement.dataset.kPerf`) === "low");
  await ev(`Adrar.setPerf(null)`);
  check("setPerf(null) restores", await ev(`document.documentElement.dataset.kPerf`) === "high");

  // unregister restores the local bar
  await ev(`window.__h.unregister()`); await sleep(500);
  check("unregister restores local bar", await ev(`document.querySelectorAll('.k-tabbar').length`) === 1);
  check("detach called", await ev(`window.__detached`) === 1);
  check("space back to the bar's own", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--k-bar-space').trim()`) !== "80px");
  check("--k-host-space back to 0", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--k-host-space').trim()`) === "0px");
  await shot("mobile-local-restored.png");
  // late registration, then replacement by a second host
  await ev(`window.__h = window.__mk()`); await sleep(300);
  check("late register removes bar again", await ev(`document.querySelectorAll('.k-tabbar').length`) === 0);
  await ev(`window.__h2states = []; Adrar.registerBarHost({update: s => window.__h2states.push(s)})`); await sleep(300);
  check("second host replaces the first (first detached)", await ev(`window.__detached`) === 2 && await ev(`window.__h2states.length`) >= 1);
  await ev(`window.__h.tap('tab','hist')`);
  check("a replaced host's handle is inert", await ev(`Adrar.getBarState().selected`) === "home");

  // desktop: no bottom bar, host still receives state
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(2500);
  check("desktop: html.dsk", await ev(`document.documentElement.classList.contains('dsk')`));
  check("desktop: host gets state", await ev(`window.__states.length > 0 && window.__states.at(-1).tabs.length === 2`));
  check("desktop: no bar in page", await ev(`document.querySelectorAll('.k-tabbar').length`) === 0);
  await shot("desktop-hosted.png");
  check("no page errors", errs.length === 0, JSON.stringify(errs));
} catch (e) { check("script ran to the end", false, String(e)); }
fs.writeFileSync(path.join(out, "embed-check.json"), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} passed`);
done(bad ? 1 : 0);
