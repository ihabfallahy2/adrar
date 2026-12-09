// Shared by the browser checks (tests/*.mjs). Chromium picks its own free DevTools port (--remote-debugging-port=0)
// and writes it to DevToolsActivePort in the profile folder: no port guessed next to the server's, which another
// process may hold. Waits up to `ms` for the page target and fails with a readable message instead of a TypeError.
import fs from "node:fs";

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function devtoolsPages(profileDir, ms = 30000) {
  const end = Date.now() + ms;
  let port = 0;
  while (Date.now() < end) {
    if (!port) {
      try { port = +fs.readFileSync(`${profileDir}/DevToolsActivePort`, "utf8").split("\n")[0]; } catch {}
    }
    if (port) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        if (list.some(x => x.type === "page")) return list;
      } catch {}
    }
    await sleep(200);
  }
  throw new Error(`Chromium did not open its DevTools page within ${ms / 1000} s (profile ${profileDir})`);
}
