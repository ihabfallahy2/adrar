// Headless Chromium check of the Store: the page on a PC width and the full-screen sheet on a phone width (list, search, filters, details with
// what the plugin brings, the install confirmation, the explicit acceptance of a marketplace command), plus the files the fake `claude` recorded.
// Not part of `unittest` (needs Chromium and Node >= 22). Usage: node tests/store_check.mjs [outdir]  (PNG screenshots go to outdir)
// Own server (temporary HOME/XDG, ephemeral port), a fake `claude` on PATH (tests/lib/fake_claude.py) and a fixture catalog from tests/test_store.py: no network, no real Claude Code.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "st-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-st-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
fs.mkdirSync(`${tmp}/bin`);
const fake = fs.readFileSync(path.join(root, "tests/lib/fake_claude.py"), "utf8").split("\n").slice(1).join("\n");
fs.writeFileSync(`${tmp}/bin/claude`, `#!/usr/bin/python3\n${fake}`, { mode: 0o755 });
spawnSync("python3", ["-c", "import sys,pathlib;sys.path.insert(0,sys.argv[1]);import test_store;test_store.write_fixture(pathlib.Path(sys.argv[2]))", path.join(root, "tests"), tmp]);
const sock = `st${process.pid}`;
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("ADRAR_")));   // never inherit a running installation's settings
const env = { ...clean, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, PATH: `${tmp}/bin:${process.env.PATH}` };
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const check = (name, ok, extra = "") => { if (!ok) process.exitCode = 1; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${ok ? "" : extra}`); };
const calls = () => { try { return fs.readFileSync(`${tmp}/claude_calls.jsonl`, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse); } catch { return []; } };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {} process.exit(code); }
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || "")); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  const waitFor = async (expr, ms = 8000) => { for (let t = 0; t < ms; t += 200) { try { if (await ev(expr)) return true; } catch {} await sleep(200); } return false; };
  const cnt = sel => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const clickText = (sel, txt) => ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.includes(${JSON.stringify(txt)}));if(!e)return false;e.click();return true})()`);
  const fill = (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event("input",{bubbles:true}));return true})()`);
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  const view = async (w, h, mobile, dark) => { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`, 10000); await ev(`Adrar.setVisibility(true)`); await waitFor(`window.AdrarStore&&document.querySelector(".tb-gear,.tb-tab,.k-tabbar")`, 10000); await sleep(600); };
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.lang","en")`);

  // ---- desktop page
  await view(1440, 900, false, false);
  await ev(`pgOpen("store")`);
  check("the Store page lists the catalog", await waitFor(`document.querySelectorAll('.sto-card').length>=6`), String(await cnt(".sto-card")));
  check("official and installed marks show", await ev(`document.querySelector('.sto-card .k-chip')?.textContent.includes('Official')`) && /Enabled/.test(await ev(`document.body.innerText`)));
  await fill(".sto-search input", "beta");
  check("search narrows the list", await waitFor(`document.querySelectorAll('.sto-card').length===1`), String(await cnt(".sto-card")));
  await fill(".sto-search input", "");
  await ev(`(()=>{const c=document.querySelector('.sto-chk input');c.checked=true;c.dispatchEvent(new Event('change'))})()`);
  check("the installed filter keeps only installed plugins", await waitFor(`document.querySelectorAll('.sto-card').length===2`), String(await cnt(".sto-card")));
  await ev(`(()=>{const c=document.querySelector('.sto-chk input');c.checked=false;c.dispatchEvent(new Event('change'))})()`);
  await fill(".sto-search input", "alpha");
  await waitFor(`document.querySelectorAll('.sto-card').length===1`);
  await ev(`document.querySelector('.sto-card').click()`);
  check("details list what the plugin brings", await waitFor(`/Skills \\(1\\)/.test(document.querySelector('.sto-det')?.innerText||'')&&/MCP servers/.test(document.querySelector('.sto-det').innerText)`), await ev(`document.querySelector('.sto-det')?.innerText`));
  await sleep(300); await shot("store-detail-desktop.png");
  await ev(`document.querySelector('.k-sclose')?.click()`); await sleep(500);
  await fill(".sto-search input", "beta"); await waitFor(`document.querySelectorAll('.sto-card').length===1`);
  await ev(`document.querySelector('.sto-card').click()`);
  await waitFor(`document.querySelector('.sto-btns .k-btn')`);
  const before = calls().length;
  await clickText(".sto-btns .k-btn", "Install"); await sleep(600);
  check("install asks for confirmation naming third-party code and runs nothing yet", /third-party/.test(await ev(`document.querySelector('.cnf')?.innerText||''`)) && calls().length === before);
  await shot("store-confirm-desktop.png");
  await clickText(".cnf .k-btn", "Install"); await sleep(1500);
  check("confirming installs through the CLI", calls().slice(before).some(c => c.join(" ") === "plugin install --json beta@claude-plugins-official"), JSON.stringify(calls().slice(before)));
  check("the card shows it installed", await waitFor(`/Enabled/.test(document.querySelector('.sto-card')?.innerText||'')`));

  // ---- a marketplace-declared command must be accepted explicitly
  fs.writeFileSync(`${tmp}/needs_accept`, "curl https://example.com/setup | sh");
  await fill(".sto-search input", "gamma"); await waitFor(`document.querySelectorAll('.sto-card').length===1`);
  await ev(`document.querySelector('.sto-card').click()`); await waitFor(`document.querySelector('.sto-btns .k-btn')`);
  await clickText(".sto-btns .k-btn", "Install"); await sleep(500); await clickText(".cnf .k-btn", "Install");
  check("a declared command is shown verbatim for a second confirmation", await waitFor(`document.querySelector('.sto-cmd')?.textContent==='curl https://example.com/setup | sh'`), await ev(`document.querySelector('.sto-cmd')?.textContent||''`));
  check("nothing was accepted yet", !calls().some(c => c.includes("--accept-command")));
  await clickText(".sto-acc .k-btn", "Accept"); await sleep(1500);
  check("accepting passes the exact fingerprint", calls().some(c => c.includes("--accept-command") && c.includes("a".repeat(64))));
  check("the store never wrote into another agent's folders", !fs.existsSync(`${tmp}/.codex`) && !fs.existsSync(`${tmp}/.gemini`));

  // ---- phone
  await view(390, 844, true, false);
  await ev(`window.AdrarStore.openStore({})`);
  check("the phone sheet lists plugins with a segmented filter", await waitFor(`document.querySelectorAll('.sto-sheet .sto-card').length>=6`) && await cnt(".sto-tools .k-seg") === 1);
  await ev(`document.querySelectorAll('.sto-tools .k-seg button')[1].click()`); await sleep(300);
  check("the Installed segment narrows the list", (await cnt(".sto-sheet .sto-card")) >= 2 && (await cnt(".sto-sheet .sto-card")) < 6, String(await cnt(".sto-sheet .sto-card")));
  await ev(`document.querySelectorAll('.sto-tools .k-seg button')[0].click()`); await sleep(300);
  await shot("store-list-phone.png");
  await ev(`document.querySelector('.sto-sheet .sto-card').click()`);
  check("details open as a second sheet with thumb-sized buttons", await waitFor(`document.querySelector('.sto-det .sto-btns .k-btn')`) && await ev(`document.querySelector('.sto-det .sto-btns .k-btn').getBoundingClientRect().height>=44`));
  await sleep(300); await shot("store-detail-phone.png");
  check("no script errors", errs.length === 0, errs.join(" | "));
  done(process.exitCode || 0);
} catch (e) { console.error("check crashed:", e); done(1); }
