// Headless Chromium check of the chat screen on the design boards (#236): PC (sidebar + details panel), tablet (details as an overlay),
// phone (back button, chips, options above the composer, details bottom sheet, no sideways scroll).
// Not part of `unittest` (needs Chromium, tmux and Node >= 22). Usage: node tests/chat_check.mjs [outdir]
// With outdir it also writes screenshots of the chat at 1440, 834 and 390 px, light and dark (SHOTS=1 is implied).
// Own server (temporary HOME/XDG, ephemeral port), a private tmux socket whose pane prints a synthetic question, a temporary git
// repository with changes, a transcript with tool calls and the fake `gh` of tests/fake_gh.py (it never touches GitHub).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { devtoolsPages } from "./lib/devtools.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || "";
if (out) fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adrar-chat-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// pinch (#420): the preview pages of this check pinch themselves when asked ({pvPinchSim: [from, to]}), with real TouchEvents
// in the page, so adrar's pinch script and its handling are tested without routing synthetic touches into a sandboxed frame
const PINCH_SIM = "addEventListener('message', e => { const p = e.data && e.data.pvPinchSim; if (!p) return;"
  + " const t = d => [0, 1].map(i => new Touch({ identifier: i, target: document.body, clientX: 100 + (i ? d : -d) / 2, clientY: 50, screenX: 100 + (i ? d : -d) / 2, screenY: 50 }));"
  + " const fire = (type, d) => document.body.dispatchEvent(new TouchEvent(type, { touches: d ? t(d) : [], changedTouches: t(p[1]), bubbles: true, cancelable: true }));"
  + " fire('touchstart', p[0]); for (let i = 1; i <= 6; i++) fire('touchmove', p[0] + (p[1] - p[0]) * i / 6); fire('touchend', 0) });";
const port = +spawnSync("python3", ["-c", "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])"]).stdout;
const sh = (cwd, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd });
const j = o => JSON.stringify(o);
// repository on a feature branch with uncommitted changes
const repo = `${tmp}/proj/api`; fs.mkdirSync(`${repo}/signup`, { recursive: true });
sh(repo, "init", "-q", "-b", "main");
for (const f of ["validate.ts", "form.tsx"]) fs.writeFileSync(`${repo}/signup/${f}`, "a\nb\nc\n");
sh(repo, "add", "."); sh(repo, "commit", "-qm", "init");
sh(repo, "checkout", "-qb", "feature/42-validacion"); sh(repo, "remote", "add", "origin", "git@github.com:o/r.git");
fs.writeFileSync(`${repo}/signup/validate.ts`, "a\nB\nc\nd\ne\nf\n"); fs.writeFileSync(`${repo}/signup/form.tsx`, "a\nb\nC\n");
fs.writeFileSync(`${repo}/signup/validate.test.ts`, "t1\nt2\nt3\n");
// an HTML file the agent wrote outside the repository (#339): its module script fetches a JSON file next to it and reports back
fs.mkdirSync(`${tmp}/proj/site`, { recursive: true });
fs.writeFileSync(`${tmp}/proj/site/index.html`, '<!doctype html><link rel="stylesheet" href="style.css"><h1>Landing</h1><script type="module" src="app.mjs"></script><script>' + PINCH_SIM + '</script>');
fs.writeFileSync(`${tmp}/proj/site/style.css`, "body{margin:0;font-family:sans-serif;background:#F3EDE6}h1{padding:40px;color:#7A4A12}");
fs.writeFileSync(`${tmp}/proj/site/app.mjs`, 'const d = await (await fetch("data.json")).json(); document.querySelector("h1").textContent += " " + d.msg; parent.postMessage({ pvTest: d.msg + ":" + getComputedStyle(document.body).backgroundColor }, "*");'
  // another host (a closed local port, so nothing leaves the machine even if the policy failed) must be refused by the CSP (#355)
  + 'addEventListener("securitypolicyviolation", e => parent.postMessage({ pvTest: "blocked:" + e.effectiveDirective }, "*")); fetch("http://127.0.0.1:9/x").catch(() => {});');
fs.writeFileSync(`${tmp}/proj/site/data.json`, '{"msg":"loaded"}');
// fake gh with the shared fixtures
const fx = `${tmp}/fx`;
spawnSync("python3", ["-c", "import sys;sys.path.insert(0, sys.argv[1]);import gh_fixtures;gh_fixtures.write_fixtures(sys.argv[2])", path.join(root, "tests"), fx]);
// transcript: a request, three tool calls (two edits and a test run), the answer with a question
const use = (id, name, input) => ({ type: "assistant", timestamp: "2026-01-01T10:00:0" + id + "Z", cwd: repo, entrypoint: "cli", message: { id: "m" + id, role: "assistant", model: "claude-test", content: [{ type: "tool_use", id: "t" + id, name, input }] } });
const res = (id, text) => ({ type: "user", timestamp: "2026-01-01T10:00:0" + id + "Z", cwd: repo, entrypoint: "cli", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t" + id, content: text }] } });
const rows = [
  { type: "ai-title", aiTitle: "Sign-up form validation" },
  { type: "user", timestamp: "2026-01-01T10:00:00Z", cwd: repo, entrypoint: "cli", message: { role: "user", content: "Validate the email and the phone in the sign-up form and add tests." } },
  { type: "assistant", timestamp: "2026-01-01T10:00:01Z", cwd: repo, entrypoint: "cli", message: { id: "m0", role: "assistant", model: "claude-test", content: [{ type: "text", text: "I added the validation in `signup/validate.ts` and twelve new tests. Spec: `https://example.com/spec` (see https://example.com/guide). Related session `3f2a9c10-1234-4abc-9def-0123456789ab`, also claude:3f2a9c10-1234-4abc-9def-0123456789ab, and an unknown 9e9e9e9e-1111-4222-8333-444444444444.\n\n| Name | Meaning | Letter | Idea of the symbol |\n|---|---|---|---|\n| tigmmi (recommended) | «house» | ⵎ | An open portal toward one side: the atrium that gives way to every app, unlike the other marks of the family. |" }] } },
  // an HTML demo (#328): a 300 px block, so the frame's height shows that its script ran and reported the height
  { type: "assistant", timestamp: "2026-01-01T10:00:01Z", cwd: repo, entrypoint: "cli", message: { id: "m1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "A demo of the form:\n\n```html\n<!DOCTYPE html>\n<html><body style=\"margin:0;font-family:sans-serif\">\n<div id=\"box\" style=\"height:300px;background:#E0A84E;display:grid;place-items:center\">Sign up</div>\n<script>document.getElementById('box').textContent += ' ✓'; addEventListener('securitypolicyviolation', e => parent.postMessage({ pvTest: 'chat-blocked:' + e.effectiveDirective + ':' + document.compatMode }, '*')); fetch('http://127.0.0.1:9/x').catch(() => {});</script>\n<script>" + PINCH_SIM + "</script>\n</body></html>\n```" }] } },
  use(2, "Edit", { file_path: `${repo}/signup/validate.ts`, old_string: "b", new_string: "B" }), res(2, "ok"),
  use(3, "Write", { file_path: `${repo}/signup/validate.test.ts`, content: "t1" }), res(3, "ok"),
  use(4, "Bash", { command: "npm test", description: "Run the tests" }), res(4, "12 passed"),
  use(5, "Write", { file_path: `${tmp}/proj/site/index.html`, content: "<!doctype html>" }), res(5, "ok"),
  { type: "assistant", timestamp: "2026-01-01T10:00:09Z", cwd: repo, entrypoint: "cli", message: { id: "m9", role: "assistant", model: "claude-test", content: [{ type: "text", text: "The tests of this part pass. Shall I run the complete suite before opening the pull request?" }] } }];
fs.mkdirSync(`${tmp}/.claude/projects/p`, { recursive: true });
const SCREEN = "  Shall I run the complete suite before opening the pull request?\n\n ╭──────────────────────────────────────────────╮\n │ Run the complete suite first?\n │ ❯ 1. Yes, run it\n │   2. No, open the pull request\n │   3. Type something.\n ╰──────────────────────────────────────────────╯\n Esc to cancel\n";
fs.writeFileSync(`${tmp}/menu.txt`, SCREEN);
const sock = `ch${process.pid}`;
const env = { ...process.env, HOME: tmp, XDG_CONFIG_HOME: `${tmp}/c`, XDG_STATE_HOME: `${tmp}/s`, ADRAR_TMUX_SOCKET: sock, ADRAR_GITHUB: "1", FAKE_GH_DIR: fx, PATH: `${fx}:${process.env.PATH}` };
spawnSync("tmux", ["-L", sock, "new-session", "-d", "-s", "adrar-claude-chat", "-c", repo, "-x", "100", "-y", "30", "sh", "-c", `cat ${tmp}/menu.txt; sleep 600`], { env });
fs.writeFileSync(`${tmp}/.claude/projects/p/abc.jsonl`, rows.map(j).join("\n") + "\n");
// a second session, named by a UUID that the first one mentions: its id becomes a link, and `#s=` opens it
fs.writeFileSync(`${tmp}/.claude/projects/p/3f2a9c10-1234-4abc-9def-0123456789ab.jsonl`, [{ type: "ai-title", aiTitle: "Linked session" },
  { type: "user", timestamp: "2026-01-01T09:00:00Z", cwd: repo, entrypoint: "cli", message: { role: "user", content: "Plan the quetzal migration" } },
  { type: "assistant", timestamp: "2026-01-01T09:00:05Z", cwd: repo, entrypoint: "cli", message: { id: "l1", role: "assistant", model: "claude-test", content: [{ type: "text", text: "Una sesión única sobre zanahorias." }] } }].map(j).join("\n") + "\n");
const panePid = spawnSync("tmux", ["-L", sock, "display-message", "-p", "-t", "adrar-claude-chat", "#{pane_pid}"], { env }).stdout.toString().trim();
fs.mkdirSync(`${tmp}/.claude/sessions`, { recursive: true });
fs.writeFileSync(`${tmp}/.claude/sessions/${panePid}.json`, j({ sessionId: "abc" }));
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
  const shot = async n => { if (out) fs.writeFileSync(path.join(out, n + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); };
  const waitFor = async (expr, ms = 12000) => { for (let t = 0; t < ms; t += 250) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });   // a headless page otherwise turns hidden after a while, which pauses animations
  await send("Network.enable"); await send("Network.setExtraHTTPHeaders", { headers: { "X-Adrar-Token": tok } });
  const base = `http://127.0.0.1:${port}/`;
  await send("Page.navigate", { url: base }); await sleep(1500);
  await ev(`localStorage.setItem("adrar.lang","en");localStorage.setItem("adrar.welcomed","1")`);
  // size: [width, height, touch]; tag; scheme
  const open = async (w, h, touch, scheme) => {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    await ev(`localStorage.removeItem("adrar.ctx")`);
    await send("Page.navigate", { url: "about:blank" }); await sleep(200);
    await send("Page.navigate", { url: base + `#${encodeURIComponent(j({ tab: "home", v: [{ t: "term", name: "adrar-claude-chat", agent: "claude" }] }))}` });
    await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
    await waitFor(`document.querySelector('.ask .opt')`, 15000); await sleep(1800); };
  const q = s => ev(`document.querySelector(${j(s)})`);
  const vis = s => ev(`(()=>{const e=document.querySelector(${j(s)});if(!e)return false;const r=e.getBoundingClientRect();const c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=="hidden"&&c.display!=="none"})()`);
  const rect = s => ev(`(()=>{const e=document.querySelector(${j(s)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,r:r.right}})()`);
  const noScroll = async () => await ev(`document.documentElement.scrollWidth <= innerWidth`);
  // pinch (#420): two fingers on the large preview, from `a` to `b` px apart, in a few moves; returns the zoom label and widths
  const pinch = async (a, b) => {
    const sw = (await rect(".pv-sheet .pv-stage")).w, want = (+(await ev(`getComputedStyle(document.querySelector('.pv-sheet .pv-stage')).getPropertyValue('--pv-z')`)) || 1) * b / a;
    await ev(`document.querySelector('.pv-sheet .pv-big').contentWindow.postMessage({ pvPinchSim: [${a}, ${b}] }, '*')`);
    await waitFor(`(()=>{const f=document.querySelector('.pv-sheet .pv-big'),v=+getComputedStyle(f.parentElement).getPropertyValue('--pv-z');return v&&Math.abs(v-${want})<.05&&Math.abs(f.offsetWidth*v-f.parentElement.clientWidth)<=2})()`, 4000);
    return { label: await ev(`document.querySelector('.pv-sheet .pv-zl').textContent`), w: await ev(`document.querySelector('.pv-sheet .pv-big').offsetWidth`), vw: (await rect(".pv-sheet .pv-big")).w, sw };
  };
  // HTML file preview (#339): a chip under the actions, the large preview served sandboxed from /preview/ with its assets
  const pvFileChecks = async (tag, wide) => {
    await ev(`document.querySelector('.sessv .pv-file')?.scrollIntoView({block:'center'})`);
    const chip = await rect(".sessv .pv-file");
    check(`${tag}: the HTML file the agent wrote has a Preview chip, visible with the actions folded`, await vis(".sessv .pv-file") && /index\.html/.test(await ev(`document.querySelector('.sessv .pv-file').textContent`)) && (wide || chip.h >= 44), JSON.stringify(chip));
    await sleep(300); await shot(`${wide ? "pc" : "mob"}-${tag.split(" ")[1]}-file-chip`);
    await ev(`window.__pv=[];if(!window.__pvl){window.__pvl=1;addEventListener("message",e=>{if(e.data&&e.data.pvTest)__pv.push(e.data.pvTest)})}`);
    await ev(`document.querySelector('.sessv .pv-file').click()`);
    check(`${tag}: the chip opens the large preview from /preview/, sandboxed`, await waitFor(`/^\\/preview\\/[\\w-]+\\/index\\.html$/.test(document.querySelector('.pv-sheet .pv-big')?.getAttribute('src')||'')`, 6000)
      && await ev(`(()=>{const f=document.querySelector('.pv-sheet .pv-big');return f.getAttribute('sandbox')==='allow-scripts'&&f.contentDocument===null})()`) && await ev(`document.querySelector('.pv-sheet .k-sttl').textContent`) === "index.html");
    check(`${tag}: the page's module script, style sheet and fetch of its own files work`, await waitFor(`__pv.includes("loaded:rgb(243, 237, 230)")`, 8000), await ev(`JSON.stringify(__pv)`));
    check(`${tag}: the page is served with a CSP sandbox`, /^sandbox allow-scripts;/.test(await ev(`fetch(document.querySelector('.pv-sheet .pv-big').getAttribute('src')).then(r=>r.headers.get('content-security-policy'))`)));
    check(`${tag}: the page cannot fetch from another host`, await waitFor(`__pv.includes("blocked:connect-src")`, 6000), await ev(`JSON.stringify(__pv)`));
    check(`${tag}: Open in a new tab links to the same page without a referrer`, await ev(`(()=>{const a=document.querySelector('.pv-sheet a.pv-nt');return!!a&&a.getAttribute('href')===document.querySelector('.pv-sheet .pv-big').getAttribute('src')&&a.target==='_blank'&&/noreferrer/.test(a.rel)})()`));
    if (!wide) {
      const p = await pinch(200, 100);
      check(`${tag}: the file preview zooms with a pinch too`, /^(4[7-9]|5[0-3])%$/.test(p.label), JSON.stringify(p));
      await ev(`document.querySelector('.pv-sheet .pv-zl').click()`); await sleep(400);
    }
    check(`${tag}: no sideways scroll with the file preview open`, await noScroll());
    await sleep(400); await shot(`${wide ? "pc" : "mob"}-${tag.split(" ")[1]}-file-preview`);
    await ev(`document.querySelector('.pv-sheet .k-sclose').click()`); await sleep(700);
  };
  // HTML preview (#328): sandboxed frame without same-origin access, height from its content, Code tab, expanded view
  const pvChecks = async (tag, wide) => {
    await ev(`window.__pvc=window.__pvc||[];if(!window.__pvcl){window.__pvcl=1;addEventListener("message",e=>{if(e.data&&e.data.pvTest)__pvc.push(e.data.pvTest)})}`);
    await ev(`document.querySelector('.sessv .cb-pv')?.scrollIntoView({block:'center'})`);
    check(`${tag}: an HTML block shows a preview with a Preview / Code switch`, await ev(`[...document.querySelectorAll('.sessv .cb-pv .pv-t')].map(b=>b.textContent+':'+b.getAttribute('aria-selected')).join('|')`) === "Preview:true|Code:false" && !(await vis(".sessv .cb-pv pre")) && await vis(".sessv .cb-pv iframe.pv-f"));
    check(`${tag}: the frame is sandboxed with scripts only and the page cannot reach it`, await ev(`(()=>{const f=document.querySelector('.sessv .pv-f');return f.getAttribute('sandbox')==='allow-scripts'&&f.contentDocument===null})()`));
    check(`${tag}: the frame takes its content's height (its script ran)`, await waitFor(`Math.abs(document.querySelector('.sessv .pv-f').getBoundingClientRect().height-300)<=2`, 6000), JSON.stringify(await rect(".sessv .pv-f")));
    await shot(`${wide ? "pc" : "mob"}-${tag.split(" ")[1]}-preview`);
    await ev(`document.querySelector('.sessv .cb-pv .pv-t[data-v=code]').click()`); await sleep(200);
    check(`${tag}: Code shows the source and hides the preview`, await vis(".sessv .cb-pv pre") && !(await vis(".sessv .cb-pv .pv-f")) && /id="box"/.test(await ev(`document.querySelector('.sessv .cb-pv pre').textContent`)));
    await ev(`document.querySelector('.sessv .cb-pv .pv-t[data-v=pv]').click()`); await sleep(200);
    await ev(`__pvc.length=0;document.querySelector('.sessv .cb-pv .pv-x').click()`); await sleep(700);
    check(`${tag}: the expanded block cannot fetch from another host and keeps standards mode`, await waitFor(`__pvc.includes("chat-blocked:connect-src:CSS1Compat")`, 6000), await ev(`JSON.stringify(__pvc)`));

    const sh = await rect(".k-sheet.pv-sheet"), big = await rect(".pv-sheet .pv-big");
    check(`${tag}: Expand opens the preview large`, !!sh && !!big && (wide ? sh.w >= 1200 && big.h >= 600 : sh.w >= 389 && big.h >= 600) && await vis(".pv-sheet .pv-rl"), JSON.stringify({ sh, big }));
    if (wide) {
      await ev(`[...document.querySelectorAll('.pv-sheet .k-seg button')].find(b=>b.textContent==='Phone').click()`);
      await waitFor(`Math.abs(document.querySelector('.pv-sheet .pv-big').getBoundingClientRect().width-390)<=1`, 4000);
      const nb = await rect(".pv-sheet .pv-big");
      check(`${tag}: the Phone width shows the page 390 px wide`, Math.abs(nb.w - 390) <= 1, JSON.stringify(nb) + await ev(`document.querySelector('.pv-stage').className+' '+document.querySelectorAll('.pv-sheet').length`));
    } else check(`${tag}: no width switch on the phone`, !(await ev(`!!document.querySelector('.pv-sheet .k-seg')`)));
    // zoom (#409): zooming out lays the page out wider and scales it back into the stage
    for (let i = 0; i < 4; i++) await ev(`document.querySelector('.pv-sheet .pv-zb[aria-label="Zoom out"]').click()`);
    await waitFor(`(()=>{const f=document.querySelector('.pv-sheet .pv-big');return Math.abs(f.offsetWidth-2*f.getBoundingClientRect().width)<=2})()`, 4000);
    const zs = await rect(".pv-sheet .pv-stage"), zb = await rect(".pv-sheet .pv-big"), zw = await ev(`document.querySelector('.pv-sheet .pv-big').offsetWidth`);
    check(`${tag}: zooming out to 50% lays the page out twice as wide and fits it in the stage`, await ev(`document.querySelector('.pv-sheet .pv-zl').textContent`) === "50%"
      && Math.abs(zw - 2 * zb.w) <= 2 && zb.x >= zs.x - 1 && zb.r <= zs.r + 1, JSON.stringify({ zs, zb, zw }));
    await shot(`${wide ? "pc" : "mob"}-${tag.split(" ")[1]}-preview-zoom`);
    await ev(`document.querySelector('.pv-sheet .pv-zl').click()`);
    await waitFor(`(()=>{const f=document.querySelector('.pv-sheet .pv-big');return Math.abs(f.offsetWidth-f.getBoundingClientRect().width)<=1})()`, 4000);
    check(`${tag}: tapping the percentage goes back to 100%`, await ev(`document.querySelector('.pv-sheet .pv-zl').textContent`) === "100%" && Math.abs((await rect(".pv-sheet .pv-big")).w - await ev(`document.querySelector('.pv-sheet .pv-big').offsetWidth`)) <= 1);
    if (!wide) {
      const p = await pinch(200, 100);
      check(`${tag}: pinching in on the preview zooms out to about 50% and lays the page out wider`, /^(4[7-9]|5[0-3])%$/.test(p.label) && Math.abs(p.w * parseInt(p.label) / 100 - p.vw) <= 3 && p.w > 1.8 * p.sw, JSON.stringify(p));
      await shot(`mob-${tag.split(" ")[1]}-preview-pinch`);
      const q = await pinch(100, 200);
      check(`${tag}: pinching out zooms back in`, /^(9[4-9]|10[0-6])%$/.test(q.label), JSON.stringify(q));
      await ev(`document.querySelector('.pv-sheet .pv-zl').click()`); await sleep(400);
    }
    check(`${tag}: no sideways scroll with the preview open`, await noScroll());
    await shot(`${wide ? "pc" : "mob"}-${tag.split(" ")[1]}-preview-large`);
    await ev(`document.querySelector('.pv-sheet .k-sclose').click()`); await sleep(700);
    check(`${tag}: the expanded preview closes`, await ev(`!document.querySelector('.pv-sheet')`));
  };

  // ---- PC, 1440 px
  for (const scheme of ["light", "dark"]) {
    await open(1440, 900, false, scheme);
    await waitFor(`document.querySelector('.cb-ck')`, 20000); await sleep(400);
    const tag = `PC ${scheme}`;
    check(`${tag}: chat opens with the session sidebar next to it`, await ev(`document.documentElement.classList.contains('in-chat')`) && await vis("#dsk-side") && (await rect("#dsk-side")).w >= 200);
    check(`${tag}: details side panel is open, 360 px wide by default`, await vis("#dsk-ctx") && Math.abs((await rect("#dsk-ctx")).w - 360) <= 4, JSON.stringify(await rect("#dsk-ctx")));
    check(`${tag}: header has the title, agent and folder, branch, Chat/Terminal switch and the details toggle`,
      /Sign-up form validation/.test(await ev(`document.querySelector('.sessv .h-t')?.textContent||''`)) && /feature\/42-validacion/.test(await ev(`document.querySelector('.sessv .h-br')?.textContent||''`))
      && await ev(`[...document.querySelectorAll('.sessv .ch-seg button')].map(b=>b.textContent).join('|')`) === "Chat|Terminal" && await vis(".sessv .ch-det"));
    check(`${tag}: panel sections Branch, Pull request with checks, Changes`,
      await ev(`[...document.querySelectorAll('#dsk-ctx .cb-sec h3')].map(h=>h.textContent).slice(0,3).join('|')`) === "Branch|Pull request|Changes"
      && await ev(`document.querySelectorAll('#dsk-ctx .cb-ck').length`) === 2 && /#4705/.test(await ev(`document.querySelector('#dsk-ctx .cb-prl')?.textContent||''`))
      && await ev(`document.querySelectorAll('#dsk-ctx .cb-f').length`) === 3 && /\+3/.test(await ev(`document.querySelector('#dsk-ctx .cb-f:nth-of-type(2)')?.textContent||''`)));
    check(`${tag}: transcript is centred up to 760 px`, (await rect(".sessv .chat")).w <= 761 && (await rect(".sessv .chat")).w >= 600);
    check(`${tag}: addresses in a message are links, a code-styled one keeps its code style (#299)`, await ev(`JSON.stringify([...document.querySelectorAll('.sessv .chat .md a')].map(a=>[a.getAttribute('href'),a.target,a.rel,!!a.querySelector('code')]))`) === JSON.stringify([["https://example.com/spec", "_blank", "noopener", true], ["https://example.com/guide", "_blank", "noopener", false]]), await ev(`document.querySelector('.sessv .chat .md')?.innerHTML`));
    await pvChecks(tag, true);
    await pvFileChecks(tag, true);
    check(`${tag}: tool calls are compact rows`, await ev(`document.querySelectorAll('.sessv details.tool').length`) === 4 && (await rect(".sessv details.tool")).h <= 40);
    check(`${tag}: the question is a card in the transcript with numbered options and an "other answer" field`,
      await ev(`!!document.querySelector('.sessv .k-vsc .ask')`) && await ev(`document.querySelectorAll('.ask .opt').length`) === 2 && await vis(".ask .oth") && /Waiting for you/.test(await ev(`document.querySelector('.ask .ask-h')?.textContent||''`)));
    check(`${tag}: no sideways scroll`, await noScroll());
    await shot(`pc-${scheme}-chat`);
  }
  await open(1440, 900, false, "light");
  await ev(`document.querySelector('.sessv .ch-det').click()`); await sleep(500);
  check("PC: the toggle hides the details panel", !(await vis("#dsk-ctx")) && await ev(`document.querySelector('.sessv .ch-det').getAttribute('aria-pressed')`) === "false");
  await ev(`document.querySelector('.sessv .ch-det').click()`); await sleep(500);
  check("PC: the toggle shows it again", await vis("#dsk-ctx"));
  await ev(`document.querySelector('.sessv .ch-seg [data-m=term]').click()`); await sleep(1200);
  check("PC: the Terminal side of the switch shows the terminal", await ev(`document.querySelector('.sessv').classList.contains('tmode')&&document.querySelector('.sessv .ch-seg .on').dataset.m==='term'`));
  await ev(`document.querySelector('.sessv .ch-seg [data-m=chat]').click()`); await sleep(1200);
  check("PC: and back to the chat", await ev(`!document.querySelector('.sessv').classList.contains('tmode')&&!!document.querySelector('.sessv .k-vsc .ask')`));
  for (const scheme of ["light", "dark"]) {   // "Continue in a new chat (no AI)" on PC: same sheet, from the more menu (nothing is sent)
    await open(1440, 900, false, scheme); await waitFor(`document.querySelector('.cb-ck')`, 20000); await sleep(400);
    await ev(`document.querySelector('.sessv [data-k=more]').click()`); await sleep(500);
    await ev(`[...document.querySelectorAll('.k-cmenu [role=menuitem]')].find(b=>/Continue in a new chat/.test(b.textContent)).click()`);
    check(`PC ${scheme}: the more menu opens the draft sheet`, await waitFor(`document.querySelector('.k-sheet .hdf-ta')`, 8000)
      && await ev(`document.querySelector('.hdf-ta').value.startsWith('[adrar:handoff]')`) && await noScroll());
    await sleep(500); await shot(`pc-${scheme}-handoff`);
    await ev(`document.querySelector('.k-scrim').click()`); await sleep(900);
  }

  // #441: a second tap while the first send is still on its way sends nothing more (the request is answered here, slowly)
  await open(1440, 900, false, "light");
  await ev(`window.__sends=0;window.__f0=window.fetch;window.fetch=(u,o)=>String(u).endsWith('/api/send')?(__sends++,new Promise(r=>setTimeout(()=>r(new Response('{}',{headers:{'Content-Type':'application/json'}})),800))):__f0(u,o)`);
  await ev(`(()=>{const t=document.querySelector('.sessv .composer textarea');t.value='hello twice';t.dispatchEvent(new Event('input'));const b=document.querySelector('.sessv .csend');b.click();b.click();t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`);
  await sleep(1500);
  check("PC: tapping send again while the message is on its way sends it once, with one pending copy", await ev(`__sends`) === 1 && await ev(`document.querySelectorAll('.sessv .umsg.pending').length`) === 1,
    await ev(`__sends+' sends, '+document.querySelectorAll('.sessv .umsg.pending').length+' pending'`));
  await ev(`window.fetch=window.__f0`);

  // ---- tablet, 834 px: the sidebar stays, the details open over the chat
  for (const scheme of ["light", "dark"]) {
    await open(834, 1100, false, scheme);
    const tag = `Tablet ${scheme}`;
    check(`${tag}: sidebar is a column next to the chat, no permanent side panel`, await ev(`getComputedStyle(document.querySelector('#dsk-side')).position==='relative'`) && await vis("#dsk-side") && !(await vis("#dsk-ctx")), JSON.stringify(await rect("#dsk-side")));
    await shot(`tab-${scheme}-chat`);
    await ev(`document.querySelector('.sessv .ch-det').click()`); await waitFor(`document.querySelector('#dsk-ctx .cb-top')`, 15000); await sleep(600);
    check(`${tag}: the details toggle opens the panel as an overlay`, await vis("#dsk-ctx") && await ev(`getComputedStyle(document.querySelector('#dsk-ctx')).position==='fixed'`) && /Branch/.test(await ev(`document.querySelector('#dsk-ctx .cb-sec h3')?.textContent||''`)));
    await shot(`tab-${scheme}-details`);
    await ev(`document.querySelector('#dsk-ctx .wb-x').click()`); await sleep(500);
    check(`${tag}: the close button hides it`, !(await vis("#dsk-ctx")));
    check(`${tag}: no sideways scroll`, await noScroll());
  }

  // ---- phone, 390 px
  for (const scheme of ["light", "dark"]) {
    await open(390, 844, true, scheme);
    await waitFor(`document.querySelectorAll('.ch-chip').length>=3`, 20000); await sleep(400);
    const tag = `Phone ${scheme}`;
    check(`${tag}: back button and the title with its state`, await vis(".sessv .k-nav [data-k=back]") && /Sign-up form validation/.test(await ev(`document.querySelector('.sessv .k-ttl .h-t')?.textContent||''`)) && await vis(".sessv .k-ttl .k-si") && /Claude · api · waiting for you/.test(await ev(`document.querySelector('.sessv .k-ttl small')?.textContent||''`)), await ev(`document.querySelector('.sessv .k-ttl')?.textContent`));
    check(`${tag}: no tab bar and no permanent sidebar or panel`, !(await vis(".k-tabbar")) && !(await vis("#dsk-side")) && !(await vis("#dsk-ctx")));
    check(`${tag}: chips under the header: branch, pull request with checks, terminal`, await ev(`[...document.querySelectorAll('.ch-chips .ch-chip')].map(c=>c.textContent).join('|')`) === "feature/42-validacion|#4705 · checks failed|Terminal", await ev(`[...document.querySelectorAll('.ch-chips .ch-chip')].map(c=>c.textContent).join('|')`));
    await ev(`document.querySelector('.sessv .k-vsc').scrollTop=0`); await sleep(300);   // the transcript is longer than the screen
    const nav = await rect(".sessv .k-nav"), chips = await rect(".ch-chips"), first = await rect(".sessv .k-vsc .msg");
    check(`${tag}: chip row sits right under the header and above the transcript`, Math.abs(chips.y - nav.b) <= 2 && first.y >= chips.b - 1, JSON.stringify({ nav, chips, first }));
    check(`${tag}: tool calls are folded into one line`, await ev(`document.querySelector('.sessv .tools .lbl')?.textContent`) === "4 actions · 3 files · tests pass" && await ev(`document.querySelectorAll('.sessv details.tools').length`) === 1);
    const live = await rect(".composer .ask"), opt = await rect(".composer .ask .opt"), crow = await rect(".composer .crow");
    check(`${tag}: the question is above the composer with large full-width options`, !!live && live.b <= crow.y + 1 && opt.w >= 340 && opt.h >= 44 && await ev(`document.querySelectorAll('.composer .ask .opt').length`) === 2 && !(await ev(`!!document.querySelector('.sessv .k-vsc .ask')`)), JSON.stringify({ live, opt, crow }));
    check(`${tag}: the composer reads "Or type another answer"`, await ev(`document.querySelector('.composer textarea').placeholder`) === "Or type another answer");
    check(`${tag}: no sideways scroll`, await noScroll());
    // tables (#409): whole words in columns of a readable width, the table scrolls sideways inside the message
    await ev(`document.querySelector('.sessv .md table')?.scrollIntoView({block:'center'})`); await sleep(300);
    const tbl = await ev(`(()=>{const t=document.querySelector('.sessv .md table');if(!t)return null;const c=[...t.querySelectorAll('th,td')];return{min:Math.min(...c.map(e=>e.getBoundingClientRect().width)),name:t.querySelector('th').getBoundingClientRect().height,ox:getComputedStyle(t).overflowX}})()`);
    check(`${tag}: a table keeps whole words and scrolls sideways instead of squeezing its columns`, !!tbl && tbl.min >= 80 && tbl.ox === "auto" && await noScroll(), JSON.stringify(tbl));
    await shot(`mob-${scheme}-table`);
    await shot(`mob-${scheme}-chat`);
    await pvChecks(tag, false);
    await pvFileChecks(tag, false);
    await ev(`document.querySelector('.ch-chip.pr').click()`); await waitFor(`document.querySelector('.cd .cb-ck')`, 15000); await sleep(900);
    const sh = await rect(".k-sheet");
    check(`${tag}: details open as a bottom sheet with Checks / Changes / Branch and the terminal button`, !!sh && sh.b >= 843 && sh.y > 100 && await ev(`[...document.querySelectorAll('.cd .k-seg button')].map(b=>b.textContent).join('|')`) === "Checks|Changes|Branch" && await vis(".cd-term") && /#4705/.test(await ev(`document.querySelector('.cd-pr')?.textContent||''`)), JSON.stringify(sh));
    check(`${tag}: the sheet lists the checks and the changes`, await ev(`document.querySelectorAll('.cd .cb-ck').length`) === 2 && await ev(`document.querySelectorAll('.cd .cb-f').length`) === 3);
    await shot(`mob-${scheme}-details`);
    await ev(`[...document.querySelectorAll('.cd .k-seg button')].find(b=>b.textContent==='Branch').click()`); await sleep(300);
    check(`${tag}: the Branch tab shows the branch`, /feature\/42-validacion/.test(await ev(`document.querySelector('.cd-list')?.textContent||''`)));
    check(`${tag}: no sideways scroll with the sheet open`, await noScroll());
    await ev(`document.querySelector('.k-scrim').click()`); await sleep(900);
    check(`${tag}: tapping outside closes the sheet`, await ev(`!document.querySelector('.k-sheet')`));
  }
  // the terminal chip switches to the terminal, and the Chat chip comes back
  await open(390, 844, true, "light");
  await waitFor(`document.querySelectorAll('.ch-chip').length>=3`, 20000);
  await ev(`document.querySelector('.ch-chip.md').click()`); await sleep(1500);
  check("Phone: the Terminal chip opens the terminal view and turns into Chat", await ev(`document.querySelector('.sessv').classList.contains('tmode')&&document.querySelector('.ch-chip.md').textContent==='Chat'`));
  // #361: forcing the view dark must not leave --k-bg in a cycle (transparent view, Home showing through the terminal)
  check("Phone: the terminal view, its header and its pane are opaque and dark", await ev(`['.sessv','.sessv .k-nav','.sessv .tpane'].every(s=>{const e=document.querySelector(s);return !!e&&getComputedStyle(e).backgroundColor==='rgb(28, 23, 18)'})`),
    await ev(`['.sessv','.sessv .k-nav','.sessv .tpane'].map(s=>{const e=document.querySelector(s);return s+'='+(e&&getComputedStyle(e).backgroundColor)}).join(' ')`));
  // #381: long lines wrap to the screen, a box's border row is cut to the width and nothing scrolls sideways
  await waitFor(`/╭/.test(document.querySelector('.sessv .tpane').textContent)`, 8000);
  check("Phone: terminal lines wrap to the width, box borders are cut to it", await ev(`(()=>{const p=document.querySelector('.sessv .tpane'),s=document.createElement('span');s.style.cssText='position:absolute;visibility:hidden;white-space:pre';s.textContent='M'.repeat(50);p.append(s);const w=s.getBoundingClientRect().width/50;s.remove();
    const rows=p.textContent.split('\\n').filter(l=>/[╭╰]/.test(l));return p.scrollWidth<=p.clientWidth&&rows.length>=2&&rows.every(l=>l.length*w<=p.clientWidth)})()`),
    await ev(`(()=>{const p=document.querySelector('.sessv .tpane');return p.scrollWidth+'/'+p.clientWidth})()`));
  await shot("mob-light-term");
  await ev(`document.querySelector('.ch-chip.md').click()`); await sleep(1200);
  check("Phone: Chat brings the conversation back", await ev(`!document.querySelector('.sessv').classList.contains('tmode')&&!!document.querySelector('.sessv .k-vsc .msg')`));
  // "Continue in a new chat (no AI)": the more menu opens a sheet with the draft built from the transcript (nothing is sent)
  await ev(`document.querySelector('.sessv .k-nav [data-k=more]').click()`); await sleep(500);
  await ev(`[...document.querySelectorAll('.k-cmenu [role=menuitem]')].find(b=>/Continue in a new chat/.test(b.textContent)).click()`);
  check("Phone: the more menu offers Continue in a new chat (no AI) and its sheet shows the draft", await waitFor(`document.querySelector('.k-sheet .hdf-ta')`, 8000)
    && await ev(`document.querySelector('.hdf-ta').value.startsWith('[adrar:handoff]')&&/Sign-up form validation/.test(document.querySelector('.hdf-ta').value)&&/Validate the email and the phone/.test(document.querySelector('.hdf-ta').value)&&/signup\\/validate\\.ts/.test(document.querySelector('.hdf-ta').value)`),
    await ev(`document.querySelector('.hdf-ta')?'':'no sheet'`));
  check("Phone: the sheet has the count, the close option off by default and the start button", await ev(`/characters/.test(document.querySelector('.hdf-n').textContent)&&document.querySelector('.hdf-cl input').checked===false&&/Start new chat/.test(document.querySelector('.hdf .k-btn').textContent)`) && await noScroll());
  await shot("mob-light-handoff");
  await ev(`document.querySelector('.k-scrim').click()`); await sleep(900);
  // session links: ids in an agent message that name a session become links; unknown ones stay text
  await ev(`document.querySelector('.ch-chip.md')&&document.querySelector('.sessv').classList.contains('tmode')&&document.querySelector('.ch-chip.md').click()`); await sleep(600);
  check("a session id in an agent message becomes an in-app link (plain and in code), an unknown one does not", await waitFor(`document.querySelectorAll('.sessv .sess-lk').length===2`, 6000)
    && await ev(`document.querySelectorAll('.sessv .sid-c:not(.sess-lk)').length`) === 1 && await ev(`document.querySelector('.sessv .sess-lk').getAttribute('role')`) === "link",
    await ev(`document.querySelectorAll('.sessv .sid-c').length+'/'+document.querySelectorAll('.sessv .sess-lk').length`));
  await shot("mob-light-sesslink");
  await ev(`document.querySelector('.sessv .sess-lk').click()`);
  check("clicking the link opens that session in the app", await waitFor(`topOf(tab)?.kind==="sess"&&topOf(tab).id==="claude:3f2a9c10-1234-4abc-9def-0123456789ab"`, 6000));
  await send("Page.navigate", { url: "about:blank" }); await sleep(200);
  await send("Page.navigate", { url: base + "#s=" + encodeURIComponent("claude:3f2a9c10-1234-4abc-9def-0123456789ab") });
  await waitFor(`window.Adrar&&AdrarUI.visible!==undefined`); await ev(`Adrar.setVisibility(true)`);
  check("#s=<agent>:<id> opens the session on load", await waitFor(`topOf(tab)?.kind==="sess"&&topOf(tab).id==="claude:3f2a9c10-1234-4abc-9def-0123456789ab"`, 8000));
  check("the session menu copies a link", await ev(`sessUrl("claude:x1").endsWith("#s=claude%3Ax1")`));
  check("no console errors", errs.length === 0, errs.join(" | "));
} catch (e) { console.log("ERROR", e); process.exitCode = 1; }
done();
