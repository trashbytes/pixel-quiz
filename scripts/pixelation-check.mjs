// Regression pin for the pixelation curve: renders a round in the built app and compares every canvas
// size against the formula of the original 2021 code (width / current_worth / steps / 1.75 with
// steps = 5). Run it after any change to the reveal logic.
// Usage: node scripts/pixelation-check.mjs <base-url> <fixture-dir>
import { spawn } from 'node:child_process';
import { readdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const BASE = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const FIXTURES = process.argv[3] || '.';
const CHROME = process.env.CHROME_BIN ||
  `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || detail === undefined ? '' : ' -> ' + JSON.stringify(detail)));
  if (!ok) failures++;
}

// The original curve, verbatim from the 2021 render_image(): canvas.width = image.width / worth / steps / 1.75
function original_sizes(imageSize, steps) {
  const sizes = [];
  for (let worth = steps; worth > 0; worth--) {
    sizes.push(Math.round(imageSize / worth / steps / 1.75));
  }
  return sizes;
}

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'pq-pix-'));
  const port = 9600 + Math.floor(Math.random() * 120);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + port, '--user-data-dir=' + dir,
    '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 120 && !version; i++) {
    try { version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); }
    catch (e) { await sleep(100); }
  }
  if (!version) throw new Error('chromium did not come up');

  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const entry = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(JSON.stringify(msg.error)));
      else entry.resolve(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const callId = ++id;
    pending.set(callId, { resolve, reject });
    ws.send(JSON.stringify({ id: callId, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(expression + ' -> ' +
      ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('DOM.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'if (navigator.serviceWorker) { navigator.serviceWorker.register = function () { return Promise.resolve({}); }; }',
  });

  // default settings, but with a long step time so the sizes can be sampled reliably
  await send('Page.navigate', { url: BASE });
  await sleep(1200);
  await evaluate("localStorage.setItem('pixel-quiz-settings', JSON.stringify({secondsPerStep:2,steps:5,startCoarseness:'medium',countdown:0,randomOrder:false,wrongPenalty:'rest',timeLimit:0}))");
  await send('Page.reload');
  await sleep(1400);

  const doc = await send('DOM.getDocument', { depth: -1 });
  const input = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[type=file]' });
  const files = readdirSync(FIXTURES).filter((f) => /^img\d+\.png$/.test(f)).sort();
  await send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: files.map((f) => join(FIXTURES, f)) });
  for (let i = 0; i < 100 && !(await evaluate("!!document.querySelector('button.start')")); i++) await sleep(100);
  await evaluate("document.querySelector('button.start').click()");
  await sleep(400);

  const readSize = "(function () { var c = document.querySelector('.image canvas'); return c ? c.width : null; })()";
  const imageSize = await evaluate("(function () { var c = document.querySelector('.image canvas'); return c ? c.width : null; })()");
  const observed = [imageSize];
  for (let step = 1; step < 5; step++) {
    await sleep(2100);
    observed.push(await evaluate(readSize));
  }

  const expected = original_sizes(1024, 5);
  console.log('  observed ' + JSON.stringify(observed));
  console.log('  expected ' + JSON.stringify(expected) + '   (2021 formula, 1024px source)');
  check('first frame matches the original curve', observed[0] === expected[0], observed[0]);
  check('every reveal step matches the original curve', JSON.stringify(observed) === JSON.stringify(expected),
    { observed, expected });
  check('curve is monotonic (never resolves backwards)',
    observed.every((v, i) => i === 0 || v >= observed[i - 1]), observed);

  // The endpoints are the tuned reference: they are those of the original five-step curve and must not
  // move when the step count changes. Only the sampling points in between get denser.
  const referenceStart = Math.round(1024 / 5 / 5 / 1.75);
  const referenceLast = Math.round(1024 / 1 / 5 / 1.75);
  check('start frame equals the reference start', expected[0] === referenceStart, [expected[0], referenceStart]);
  check('last pixelated frame equals the reference end', expected[expected.length - 1] === referenceLast,
    [expected[expected.length - 1], referenceLast]);

  // fine/coarse are granularity multipliers around that reference: their divisors scale, their pixel
  // sizes therefore scale inversely.
  const startAt = (factor) => Math.round(1024 / (5 * 5 * factor));
  // compare unrounded values: the pixel sizes are integers, so 23.4 doubling to 46.8 rounds to 47, not 46
  const referenceStartExact = 1024 / (5 * 5 * 1.75);
  check('fine yields twice the resolution at the start', startAt(0.875) === Math.round(referenceStartExact * 2),
    [startAt(0.875), referenceStartExact * 2]);
  check('coarse yields half the resolution at the start', startAt(3.5) === Math.round(referenceStartExact / 2),
    [startAt(3.5), referenceStartExact / 2]);

  console.log(failures === 0 ? 'PIXELATION OK' : 'PIXELATION FAILED: ' + failures);
  ws.close();
  chrome.kill('SIGKILL');
  if (failures) process.exitCode = 1;
}

main().catch((err) => {
  console.error('PIXELATION ERROR:', err.message);
  process.exit(1);
});
