// Headless Chromium check of the first-access welcome screen. Not part of `unittest` (needs Chromium and Node >= 22).
// Usage: node tests/welcome_check.mjs [outdir]    (WELCOME_SHOTS=1 also writes screenshots at 1440/834/390 px, light and dark)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "welcome-"));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "welcome-check-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const j = o => JSON.stringify(o);
fs.mkdirSync(`${tmp}/bin`);
fs.writeFileSync(`${tmp}/bin/claude`, "#!/bin/sh\nexec sleep 300\n", { mode: 0o755 });
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, GIT_CEILING_DIRECTORIES: tmp, PATH: `${tmp}/bin:${process.env.PATH}` };
delete env.ADRAR_GITHUB;
const port = freePort();
let srv, ch, failed = 0; let errs = [];
const check = (name, ok, extra = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); };
function done(code) { try { ch && process.kill(-ch.pid, "SIGKILL"); spawnSync("sleep", ["0.3"]); } catch {} try { srv && srv.kill(); } catch {} try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`warning: could not remove ${e.path || "a temporary directory"}: ${e.code}`); } process.exit(code); }
try {
  srv = spawn("/usr/bin/python3", [path.join(root, "adrar.py"), "serve", "--port", String(port)], { env, stdio: "ignore" });
  let tok = ""; for (let i = 0; i < 50 && !tok; i++) { await sleep(200); try { tok = fs.readFileSync(`${tmp}/c/adrar/token`, "utf8").trim(); } catch {} }
  const base = `http://127.0.0.1:${port}`;
  // an unauthenticated client (no cookie, no token) never gets the UI, with or without the hint
  for (const u of ["/", "/?welcome=1"]) {
    const r = await fetch(base + u, { redirect: "manual" }); const t = await r.text();
    check(`unauthenticated ${u} gets no welcome`, r.status === 401 && !/welcome|wl-card|ⴰⵏⵙⵓⴼ/.test(t), String(r.status));
  }
  const bad = await fetch(`${base}/?token=wrong&welcome=1`, { redirect: "manual" });
  check("a wrong token does not redirect or set a cookie", bad.status === 401 && !bad.headers.get("set-cookie"), String(bad.status));
  const good = await fetch(`${base}/?token=${tok}`, { redirect: "manual" });
  check("the token link still sets the cookie and redirects", good.status === 302 && /adrar=/.test(good.headers.get("set-cookie") || ""), good.headers.get("location"));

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
  const open = async url => { await send("Page.navigate", { url }); await sleep(400); await waitFor(`document.readyState==="complete"&&!!document.querySelector("#top")`); await sleep(400); };
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  await open(`${base}/?token=${tok}`);
  check("first access via the token link shows the welcome", await ev(`!!document.querySelector("#welcome")`));
  check("the hint is removed from the address", await ev(`location.search===""`), await ev(`location.href`));
  check("Tifinagh greeting is decorative and the title is plain text", await ev(`document.querySelector("#welcome .tfng-g").getAttribute("aria-hidden")==="true"&&document.querySelector("#welcome h1").textContent==="Welcome to adrar"`));
  check("no Tifinagh inside the button", await ev(`!/[\\u2D30-\\u2D7F]/.test(document.querySelector(".wl-go").textContent)`));
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
  check("nothing scrolls sideways at 390 px", await ev(`document.documentElement.scrollWidth<=390`), await ev(`document.documentElement.scrollWidth`));
  if (process.env.WELCOME_SHOTS) {
    for (const lang of ["es", "en"]) for (const dark of [false, true]) for (const w of [1440, 834, 390]) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: w === 390 ? 800 : 900, deviceScaleFactor: 1, mobile: w === 390 });
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
      await ev(`localStorage.setItem("adrar.lang",${j(lang)});localStorage.removeItem("adrar.welcomed")`);
      await open(`${base}/?welcome=1`); await shot(`welcome-${lang}-${dark ? "dark" : "light"}-${w}.png`);
    }
    await ev(`localStorage.setItem("adrar.lang","en");localStorage.removeItem("adrar.welcomed")`);
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await open(`${base}/?welcome=1`);
  }
  await ev(`document.querySelector(".wl-go").click()`); await sleep(200);
  check("Go to agents closes the welcome and sets the flag", await ev(`!document.querySelector("#welcome")&&localStorage.getItem("adrar.welcomed")==="1"`));
  await open(`${base}/?token=${tok}`);
  check("a second access does not show the welcome", await ev(`!document.querySelector("#welcome")`));
  await ev(`localStorage.setItem("adrar.lang","es");localStorage.removeItem("adrar.welcomed")`);
  await open(`${base}/?welcome=1`);
  check("Spanish copy", await ev(`document.querySelector("#welcome h1").textContent==="Te damos la bienvenida"&&document.querySelector(".wl-go").textContent==="Ir a los agentes"`));
  await ev(`localStorage.removeItem("adrar.welcomed")`);
  await open(`${base}/`);
  check("a plain load (no hint) never shows it", await ev(`!document.querySelector("#welcome")`));
  check("no page errors", errs.length === 0, errs.join(" | "));
} catch (e) { console.error(e); failed++; }
done(failed ? 1 : 0);
