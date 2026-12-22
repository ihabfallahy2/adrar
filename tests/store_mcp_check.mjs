// Headless Chromium check of the Store's MCP servers section: off by default (an explanation, no request), then with ADRAR_STORE_MCP=1 the list, search,
// "Load more", details, the install form (secret as a password field), the confirmation, install and remove for ONE agent at a time, on a PC width and a
// 390 px phone width, light and dark. Own server (temporary HOME/XDG, ephemeral port), a fake registry (tests/lib/fake_registry.py, aimed at through
// tests/lib/run_adrar_mcp.py), fake `claude` and `codex` on PATH: no network, no real agent.
// Not part of `unittest` (needs Chromium and Node >= 22). Usage: node tests/store_mcp_check.mjs [outdir]  (with outdir, PNG screenshots go there; without it none are taken, which is much faster)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "stm-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-stm-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const free = () => +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const port = free();
fs.mkdirSync(`${tmp}/bin`);
for (const n of ["claude", "codex"]) {
  const fake = fs.readFileSync(path.join(root, `tests/lib/fake_${n}.py`), "utf8").split("\n").slice(1).join("\n");
  fs.writeFileSync(`${tmp}/bin/${n}`, `#!/usr/bin/python3\n${fake}`, { mode: 0o755 });
}
const sock = `stm${process.pid}`;
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("ADRAR_")));   // never inherit a running installation's settings
const baseEnv = { ...clean, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, PATH: `${tmp}/bin:${process.env.PATH}` };
const reg = spawn("/usr/bin/python3", [path.join(root, "tests/lib/fake_registry.py")], { stdio: ["ignore", "pipe", "ignore"] });
const regPort = await new Promise(r => reg.stdout.once("data", d => r(+String(d).trim())));
const regUrl = `http://127.0.0.1:${regPort}/v0/servers`;
const hits = async () => (await (await fetch(`http://127.0.0.1:${regPort}/__hits`)).json());
let srv, ch, ws;
const startSrv = env => { srv = spawn("/usr/bin/python3", [path.join(root, "tests/lib/run_adrar_mcp.py"), regUrl, "serve", "--port", String(port)], { env: { ...baseEnv, ...env }, stdio: "ignore" }); };
const stopSrv = async () => { srv.kill(); await new Promise(r => srv.once("exit", r)); };
const check = (name, ok, extra = "") => { if (!ok) process.exitCode = 1; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${ok ? "" : extra}${process.env.STM_TIME ? ` [${Math.round((Date.now() - t0) / 1000)}s]` : ""}`); };
const calls = n => { try { return fs.readFileSync(`${tmp}/${n}_calls.jsonl`, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse); } catch { return []; } };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} try { srv && srv.kill(); } catch {} reg.kill(); spawnSync("tmux", ["-L", sock, "kill-server"]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {} process.exit(code); }
const t0 = Date.now();
const SECRET = "sk-browser-SECRET-77";
try {
  startSrv({});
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
  const shot = async n => process.argv[2] && fs.writeFileSync(path.join(out, n), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  const waitFor = async (expr, ms = 8000) => { for (let t = 0; t < ms; t += 200) { try { if (await ev(expr)) return true; } catch {} await sleep(200); } return false; };
  const cnt = sel => ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const click = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  const fill = (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event("input",{bubbles:true}));return true})()`);
  const text = sel => ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(e=>e.innerText).join("\\n")`);
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  const view = async (w, h, mobile, dark) => { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`, 10000); await ev(`Adrar.setVisibility(true)`); await waitFor(`window.AdrarStore&&document.querySelector(".tb-gear,.tb-tab,.k-tabbar")`, 10000); await sleep(600); };
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.lang","en")`);
  const openMcp = async mobile => {
    await ev(mobile ? `window.AdrarStore.openStore({})` : `pgOpen("store")`);
    await waitFor(`document.querySelector('.sto-top-seg')`);
    await ev(`document.querySelectorAll('.sto-top-seg button')[1].click()`); await sleep(400);
  };
  const closeSheets = async () => { for (let i = 0; i < 4; i++) { await ev(`document.querySelector('.k-sclose')?.click()`); await sleep(300); } };

  // ---- off by default: an explanation and not a single request to the registry
  for (const [w, h, mobile, dark, tag] of [[1440, 900, false, false, "desktop-light"], [1440, 900, false, true, "desktop-dark"], [390, 844, true, false, "phone-light"], [390, 844, true, true, "phone-dark"]]) {
    await view(w, h, mobile, dark); await openMcp(mobile);
    check(`off (${tag}): the explanation names ADRAR_STORE_MCP=1`, await waitFor(`/ADRAR_STORE_MCP=1/.test(document.querySelector('.sto-off')?.innerText||'')&&/contacts nothing/.test(document.querySelector('.sto-off').innerText)`), await text(".sto"));
    check(`off (${tag}): no card and no search box`, (await cnt(".mcp-card")) === 0 && (await cnt(".mcp-search")) === 0 || await ev(`document.querySelector('.sto-head').hidden`));
    await shot(`mcp-off-${tag}.png`);
  }
  check("off: the registry received no request at all", (await hits()).length === 0, JSON.stringify(await hits()));
  check("off: the API says so and still sends nothing", await ev(`fetch('/api/store/mcp?q=x',{headers:{'X-Adrar-Token':${JSON.stringify(tok)}}}).then(r=>r.json()).then(d=>d.enabled===false&&Object.keys(d).length===1)`));
  check("off: still no request after the API call", (await hits()).length === 0);
  await stopSrv(); startSrv({ ADRAR_STORE_MCP: "1" });
  for (let i = 0; i < 50; i++) { await sleep(200); try { if ((await fetch(`http://127.0.0.1:${port}/`)).status) break; } catch {} }

  // ---- on: the same tour on four screens, then the functional flow
  const tour = async (mobile, tag) => {
    await openMcp(mobile);
    check(`on (${tag}): the list shows the first page, deduplicated`, await waitFor(`document.querySelectorAll('.mcp-card').length===3`), String(await cnt(".mcp-card")));
    await shot(`mcp-list-${tag}.png`);
    await click(`.mcp-card[data-name="io.github.octo-dev/notes"]`);
    check(`on (${tag}): details show how it runs and one button per installed agent`, await waitFor(`!!document.querySelector('.mcp-run [data-act=install-claude]')&&!!document.querySelector('.mcp-run [data-act=install-codex]')`));
    await sleep(300); await shot(`mcp-detail-${tag}.png`);
    await click(`[data-act=install-claude]`);
    check(`on (${tag}): the form asks for the secret as a password field`, await waitFor(`document.querySelector('[data-f=NOTES_API_KEY]')?.type==='password'`));
    await fill(`[data-f=NOTES_API_KEY]`, SECRET); await sleep(200); await shot(`mcp-form-${tag}.png`);
    await click(`[data-act=review]`);
    check(`on (${tag}): the confirmation names the agent, its config and the exact command`, await waitFor(`/Install @octo-dev|Install Notes|Install Octo Notes in Claude Code\\?/.test(document.querySelector('.sto-sheet:last-of-type')?.innerText||document.body.innerText)&&/npx -y @octo-dev\\/notes-mcp@0\\.3\\.0 mcp/.test(document.body.innerText)&&/third-party code/.test(document.body.innerText)&&/\\.claude\\.json/.test(document.body.innerText)`), await text(".sto-acc"));
    check(`on (${tag}): the secret is not shown in the confirmation`, !(await text(".sto-acc")).includes(SECRET));
    await sleep(300); await shot(`mcp-confirm-${tag}.png`);
    await closeSheets();
  };
  await view(1440, 900, false, false); await tour(false, "desktop-light");
  check("the tour ran nothing", calls("claude").length === 0 && calls("codex").length === 0);
  await view(1440, 900, false, true); await tour(false, "desktop-dark");
  await view(390, 844, true, false); await tour(true, "phone-light");
  await view(390, 844, true, true); await tour(true, "phone-dark");
  check("the tour ran nothing on the phone either", calls("claude").length === 0 && calls("codex").length === 0);

  // ---- desktop: search, load more, install, remove
  await view(1440, 900, false, false); await openMcp(false);
  await waitFor(`document.querySelectorAll('.mcp-card').length===3`);
  await click(`[data-act=more]`);
  check("Load more adds the next page without the deleted entry", await waitFor(`document.querySelectorAll('.mcp-card').length===6`), String(await cnt(".mcp-card")));
  const n0 = (await hits()).length;
  await fill(".mcp-search input", "box");
  check("search is debounced and runs on the server", await waitFor(`document.querySelectorAll('.mcp-card').length===1&&document.querySelector('.mcp-card').dataset.name==='io.github.octo-dev/box'`), String(await cnt(".mcp-card")));
  check("the registry saw one search request with the text only", (await hits()).slice(n0).filter(h => h.query.search === "box").length === 1 && (await hits()).every(h => h.path === "/v0/servers"));
  await fill(".mcp-search input", "live feed");   // "stream" would also match every streamable-http remote
  await waitFor(`document.querySelector('.mcp-card')?.dataset.name==='com.example/stream'`);
  await click(".mcp-card");
  await waitFor(`document.querySelector('[data-act=install-claude]')`);
  check("SSE: Claude Code can install, Codex is disabled with its reason", await ev(`!document.querySelector('[data-act=install-claude]').disabled&&document.querySelector('[data-act=install-codex]').disabled&&/Codex does not support SSE/.test(document.querySelector('.sto-det').innerText)`), await ev(`document.querySelector('.sto-det')?.innerText+" | "+[...document.querySelectorAll('[data-act^=install]')].map(b=>b.dataset.act+":"+b.disabled)`));
  await closeSheets();
  await fill(".mcp-search input", "notes");
  await waitFor(`document.querySelectorAll('.mcp-card').length===1&&document.querySelector('.mcp-card').dataset.name==='io.github.octo-dev/notes'`);
  await click(".mcp-card"); await waitFor(`document.querySelector('[data-act=install-claude]')`);
  await click(`[data-act=install-claude]`); await waitFor(`document.querySelector('[data-f=NOTES_API_KEY]')`);
  await click(`[data-act=review]`);
  check("a required field left empty stops the form", /required|valid/.test(await text(".k-toast, .toast, [role=status]") + await ev(`document.body.innerText`)) && calls("claude").length === 0);
  await fill(`[data-f=NOTES_API_KEY]`, SECRET); await click(`[data-act=review]`);
  await waitFor(`document.querySelector('[data-act=confirm]')`); await click(`[data-act=confirm]`);
  check("confirming runs `claude mcp add` only", await waitFor(`true`) && (await sleep(1200), calls("claude").some(c => c.slice(0, 5).join(" ") === "mcp add -s user notes" && c.includes(`NOTES_API_KEY=${SECRET}`))) && calls("codex").length === 0, JSON.stringify(calls("claude")));
  check("nothing was written for Codex", !fs.existsSync(`${tmp}/.codex`));
  check("the detail comes back with the Claude Code mark and a remove button, not for Codex", await waitFor(`/In Claude Code/.test(document.querySelector('.sto-det')?.innerText||'')&&!!document.querySelector('[data-act=remove-claude]')&&!document.querySelector('[data-act=remove-codex]')`));
  check("the secret is nowhere on the page", !(await ev(`document.documentElement.outerHTML`)).includes(SECRET) || (await ev(`document.querySelector('[data-f=NOTES_API_KEY]')?.value`)) === null);
  await click(`[data-act=install-codex]`); await waitFor(`document.querySelector('[data-f=NOTES_API_KEY]')`);
  await fill(`[data-f=NOTES_API_KEY]`, SECRET); await click(`[data-act=review]`);
  check("the Codex confirmation names Codex's own file", await waitFor(`/config\\.toml/.test(document.body.innerText)&&/in Codex\\?/.test(document.body.innerText)`));
  await click(`[data-act=confirm]`); await sleep(1500);
  check("then `codex mcp add` ran, with Codex's own flags", calls("codex").some(c => c.slice(0, 3).join(" ") === "mcp add notes" && c.includes("--env")), JSON.stringify(calls("codex")));
  check("both agents show it", await waitFor(`/In Claude Code/.test(document.querySelector('.sto-det')?.innerText||'')&&/In Codex/.test(document.querySelector('.sto-det').innerText)`));
  await click(`[data-act=remove-codex]`); await waitFor(`document.querySelector('[data-act=confirm]')`);
  check("removal is confirmed with the exact command", /codex mcp remove notes/.test(await text(".sto-cmd")));
  await click(`[data-act=confirm]`); await sleep(1500);
  check("removing from Codex runs only `codex mcp remove`", calls("codex").at(-1).join(" ") === "mcp remove notes" && calls("claude").every(c => c[1] === "add"), JSON.stringify(calls("claude")));
  check("Claude Code still has it", await waitFor(`/In Claude Code/.test(document.querySelector('.sto-det')?.innerText||'')&&!/In Codex/.test(document.querySelector('.sto-det').innerText)`));
  await closeSheets();

  // ---- phone: the same install through bottom sheets with thumb-sized buttons
  await view(390, 844, true, false); await openMcp(true);
  await waitFor(`document.querySelectorAll('.mcp-card').length===3`);
  check("phone: the switch is full width and the list is one column", await ev(`document.querySelector('.sto-top-seg').getBoundingClientRect().width>300&&document.querySelector('.mcp-card').getBoundingClientRect().width>340`));
  await click(`.mcp-card[data-name="io.github.octo-dev/box"]`); await waitFor(`document.querySelector('[data-act=install-codex]')`);
  check("phone: install buttons are thumb sized", await ev(`document.querySelector('[data-act=install-codex]').getBoundingClientRect().height>=44`));
  await click(`[data-act=install-codex]`); await waitFor(`document.querySelector('[data-f=BOX_TOKEN]')`);
  await fill(`[data-f=BOX_TOKEN]`, SECRET); await click(`[data-act=review]`);
  check("phone: the container command shows docker with the variable name only", await waitFor(`/docker run -i --rm -e BOX_TOKEN ghcr\\.io\\/octo-dev\\/box-mcp:2\\.0\\.0/.test(document.body.innerText)`) && !(await ev(`document.body.innerText`)).includes(SECRET));
  await click(`[data-act=confirm]`); await sleep(1500);
  check("phone: installed through Codex only", calls("codex").some(c => c.join(" ").includes("--env BOX_TOKEN=") && c.includes("ghcr.io/octo-dev/box-mcp:2.0.0")) && !calls("claude").some(c => c.join(" ").includes("BOX_TOKEN")));
  check("the store never wrote into Gemini's folders", !fs.existsSync(`${tmp}/.gemini`));
  check("no script errors", errs.length === 0, errs.join(" | "));
  done(process.exitCode || 0);
} catch (e) { console.error("check crashed:", e); done(1); }
