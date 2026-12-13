// Headless Chromium check of the live card (menu / working / idle with ghost suggestion, status bar, popover).
// Not part of `unittest` (needs Chromium, tmux and Node >= 22). Usage: node tests/live_card_check.mjs [outdir]
// Own server (temporary HOME/XDG, ephemeral port) and a private tmux socket whose panes just print synthetic screens.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "live-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-live-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const SEP = "\x1b[38;5;244m" + "─".repeat(100) + "\x1b[39m";
const FOOT = "  \x1b[38;5;220m⏵⏵ auto mode on\x1b[38;5;246m (shift+tab to cycle) · ← 2 agents · ↓ to manage\x1b[39m\n  ● main\n  ◯ general-purpose Editing the parser… 11m 48s · ↓ 115.5k tokens\n  ◯ reviewer Reading the tests… 2m 5s · ↓ 8.1k tokens";
const PREV = "  Here is the plan for the next step.\n  1. Add the parser\n  2. Add the tests\n✻ Worked for 5s · done 1:00 PM\n";
const screens = {
  idle: PREV + " ".repeat(76) + "Update available · run tool upgrade\n" + SEP + "\n❯\xa0\x1b[7mr\x1b[27m\x1b[2mun the tests and fix what fails\x1b[22m\n" + SEP + "\n" + FOOT + "\n",
  menu: PREV + "\n ╭──────────────────────────────────────────────╮\n │ Do you want to make this edit to sample.py?\n │ ❯ 1. Yes\n │   2. Yes, allow all edits during this session\n │   3. No, and tell Claude what to do differently\n ╰──────────────────────────────────────────────╯\n Esc to cancel\n",
  multi: PREV + "\n←  ☐ Tools  ✔ Submit  →\n\nWhich tools do you want as templates?\n\n❯ 1. [✔] Tests and checks\n     Run the test suite\n  2. [ ] Git status\n     Branches not pushed\n  3. [ ] Type something else\n\n     Next\n\nEnter to select · ↑/↓ to navigate · Esc to cancel\n",
  work: PREV + "\n✻ Thinking… (12s · esc to interrupt)\n" + SEP + "\n❯\xa0\n" + SEP + "\n" + FOOT + "\n",
};
for (const [k, v] of Object.entries(screens)) fs.writeFileSync(`${tmp}/${k}.txt`, v);
const sock = `lc${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock };
for (const k of Object.keys(screens))
  spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", `adrar-claude-${k}`, "-c", tmp, "-x", "100", "-y", "30", "sh", "-c", `cat ${tmp}/${k}.txt; sleep 600`], { env });
const srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
let ch, ws;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) process.exitCode = 1; };
function done() { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} srv.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(process.exitCode || 0); }
try {
  let tok = "";
  for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  ch = spawn("/usr/bin/chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=0`, `--user-data-dir=${tmp}/prof`, "about:blank"], { stdio: "ignore", detached: true });
  const list = await devtoolsPages(`${tmp}/prof`);
  ws = new WebSocket(list.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
    else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push("console.error " + d.params.args.map(a => a.value || a.description).join(" "));
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && !/favicon/.test(d.params.entry.url || "")) errs.push("log " + d.params.entry.text); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  const shot = async n => fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.lang","en")`);
  const open = async k => { await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/#${encodeURIComponent(JSON.stringify({ tab: "home", v: [{ t: "term", name: `adrar-claude-${k}`, agent: "claude" }] }))}` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`); await waitFor(`document.querySelector('.composer textarea')`); await sleep(1800); };

  await open("idle");
  check("idle: no option buttons", await ev(`document.querySelectorAll('.ask .opt').length`) === 0);
  check("idle: suggestion chip", /Suggestion: run the tests and fix what fails/.test(await ev(`document.querySelector('.sgchip')?.textContent||''`)), await ev(`document.querySelector('.sgchip')?.textContent`));
  check("idle: status bar mode, branch, agents", await ev(`/Auto/.test(document.querySelector('.sbar')?.textContent)&&/main/.test(document.querySelector('.sbar').textContent)&&/2 background agents/.test(document.querySelector('.sbar').textContent)`));
  check("idle: update notice outside the card", /Update available/.test(await ev(`document.querySelector('.sbar .note')?.textContent||''`)) && await ev(`!document.querySelector('.live')?.textContent.includes('Update')`));
  await shot("idle-suggestion.png");
  await ev(`document.querySelector('.sgchip').click()`); await sleep(200);
  check("chip click fills composer without sending", await ev(`document.querySelector('.composer textarea').value`) === "run the tests and fix what fails" && await ev(`document.querySelector('.sgrow').hidden`));
  await ev(`document.querySelector('.sbar .bgb').click()`); await sleep(300);
  check("popover lists background agents", await ev(`document.querySelectorAll('.sbpop .sbp').length`) === 2, await ev(`document.querySelector('.sbpop')?.textContent`));
  await shot("statusbar-popover.png");
  await ev(`document.querySelector('.composer textarea').value=""`);
  await ev(`api("/api/sidebar",{suggestionSend:true})`); await open("idle");
  check("send mode: chip says it sends", /^Send: run the tests/.test(await ev(`document.querySelector('.sgchip')?.textContent||''`)), await ev(`document.querySelector('.sgchip')?.textContent`));
  await ev(`document.querySelector('.sgchip').click()`); await sleep(1200);
  const idlePane = spawnSync("tmux", ["-L", sock, "capture-pane", "-p", "-t", "adrar-claude-idle"], { env }).stdout.toString();
  check("send mode: one click sends the suggestion to the agent", (idlePane.match(/run the tests and fix what fails/g) || []).length >= 2 && await ev(`document.querySelector('.composer textarea').value`) === "", idlePane.split("\n").slice(-3).join(" / "));
  await ev(`api("/api/sidebar",{suggestionSend:false})`);

  await open("menu");
  check("menu: three options, clean question", await ev(`document.querySelectorAll('.ask .opt').length`) === 3 && /Do you want to make this edit/.test(await ev(`document.querySelector('.ask .q')?.textContent||''`)) && !/Add the parser/.test(await ev(`document.querySelector('.ask')?.textContent||''`)), await ev(`document.querySelector('.ask')?.textContent`));
  await shot("menu.png");

  await open("multi");
  check("multi-select with Next: send button next to cancel", await ev(`[...document.querySelectorAll('.ask .row2 button')].map(b=>b.textContent).join('|')`) === "Next|Cancel (Esc)", await ev(`document.querySelector('.ask .row2')?.textContent`));
  check("multi-select: Next is not taken as a description", !/Next/.test(await ev(`document.querySelector('.ask .opts')?.textContent||''`)));
  await ev(`[...document.querySelectorAll('.ask .opt')].pop().click()`); await sleep(300);
  check("Type something opens a text field", await ev(`!!document.querySelector('.ask .othrow textarea')&&document.activeElement===document.querySelector('.ask .othrow textarea')`));
  await shot("menu-type.png");
  await ev(`(()=>{const t=document.querySelector('.ask .othrow textarea');t.value="lint only";t.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))})()`); await sleep(1200);
  const pane = spawnSync("tmux", ["-L", sock, "capture-pane", "-p", "-t", "adrar-claude-multi"], { env }).stdout.toString();
  check("the answer is typed into the agent's pane", /lint only/.test(pane), pane.split("\n").slice(-3).join(" / "));

  await open("work");
  check("working: one line with label and elapsed", /Thinking…/.test(await ev(`document.querySelector('.lwork .lt')?.textContent||''`)) && /12s/.test(await ev(`document.querySelector('.lwork .le')?.textContent||''`)), await ev(`document.querySelector('.lwork')?.textContent`));
  check("working: no option buttons nor suggestion", await ev(`document.querySelectorAll('.ask .opt').length`) === 0 && await ev(`document.querySelector('.sgrow').hidden`));
  await shot("working.png");
  check("no console errors", errs.length === 0, errs.join(" | "));
} catch (e) { console.log("ERROR", e); process.exitCode = 1; }
done();
