// CI probe: reads the running BrickWinter overlay through the DevTools port.
// Usage: node probe.mjs <port>   -> prints one JSON object
const port = process.argv[2] ?? '9222';
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const overlay = targets.find((t) => t.type === 'page' && !t.url.includes('#/'));
if (!overlay) {
  console.log(JSON.stringify({ error: 'overlay page not found', targets: targets.map((t) => t.url) }));
  process.exit(1);
}

const ws = new WebSocket(overlay.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text);
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  }
};
const call = (method, params = {}) =>
  new Promise((resolve) => {
    id += 1;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

await call('Runtime.enable');
const expression = `(async () => {
  let frames = 0;
  const t0 = performance.now();
  await new Promise((done) => {
    const tick = () => { frames += 1; performance.now() - t0 < 2000 ? requestAnimationFrame(tick) : done(); };
    requestAnimationFrame(tick);
  });
  const windows = await window.brickwinter.getWindows();
  const settings = await window.brickwinter.getSettings();
  return {
    fps: Math.round(frames / 2),
    size: [innerWidth, innerHeight],
    dpr: devicePixelRatio,
    canvas: !!document.querySelector('canvas'),
    pill: document.querySelector('.players-pill')?.textContent ?? null,
    windows,
    online: settings.multiplayerEnabled,
    profile: settings.profile?.name ?? null,
  };
})()`;
const res = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
// give late console errors a moment
await new Promise((r) => setTimeout(r, 500));
console.log(JSON.stringify({ ...(res.result?.value ?? { evalError: res.exceptionDetails }), errors }));
ws.close();
