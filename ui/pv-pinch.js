/* Pinch to zoom in the large preview (#420). Added to the previewed page, which runs sandboxed: its touches never reach
   adrar, so the page reports the distance between two fingers and adrar scales the preview by its change. The distance
   is taken in screen coordinates, which do not change with the preview's own scale. One finger is left to the page
   (scroll, taps). Opened on its own (a new tab), it has no parent and does nothing. */
(() => {
  if (window.parent === window) return;
  let on = false;
  const dist = t => Math.hypot(t[0].screenX - t[1].screenX, t[0].screenY - t[1].screenY);
  const say = (k, d) => window.parent.postMessage({ adrarPinch: k, d }, "*");
  const opt = { passive: false, capture: true };
  addEventListener("touchstart", e => { if (e.touches.length === 2) { on = true; e.preventDefault(); say("start", dist(e.touches)) } }, opt);
  addEventListener("touchmove", e => { if (on && e.touches.length === 2) { e.preventDefault(); say("move", dist(e.touches)) } }, opt);
  const end = e => { if (on && e.touches.length < 2) { on = false; say("end", 0) } };
  addEventListener("touchend", end, true);
  addEventListener("touchcancel", end, true);
  addEventListener("gesturestart", e => e.preventDefault());   // Safari: no zoom of the whole app
})();
