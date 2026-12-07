// Headless smoke test for the built Pixel Quiz app, driven over CDP (no extra dependencies).
// Usage: node scripts/smoke.mjs <base-url> <fixture-dir>
// The fixture dir must contain img0.png .. img4.png (any PNGs).
//
// Note on CDP.eval(): it only forwards an expression string to Chrome DevTools Protocol
// `Runtime.evaluate` and returns the value. It is not JavaScript `eval` on this process and never
// touches Node's scope; the strings passed to it are fixed literals written in this file.
import { spawn } from 'node:child_process';
import { readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const BASE = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const FIXTURES = process.argv[3] || '.';
const CHROME = process.env.CHROME_BIN ||
  `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
let failures = 0;

function record(name, value) {
  out[name] = value;
  console.log('  ' + name + ' = ' + JSON.stringify(value));
}

function check(name, ok, detail) {
  if (!ok) {
    failures++;
    console.log('  ASSERT FAILED: ' + name + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)));
  }
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(JSON.stringify(msg.error)));
        else entry.resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      const ex = r.exceptionDetails.exception;
      throw new Error('JS error in `' + expression + '`: ' + ((ex && ex.description) || r.exceptionDetails.text));
    }
    return r.result.value;
  }
  async waitEvent(method, timeout = 10000) {
    const start = Date.now();
    for (;;) {
      const hit = this.events.findIndex((e) => e.method === method);
      if (hit >= 0) return this.events.splice(hit, 1)[0];
      if (Date.now() - start > timeout) throw new Error('timeout waiting for ' + method);
      await sleep(40);
    }
  }
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'pq-chrome-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + port, '--user-data-dir=' + userDataDir,
    '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 120 && !version; i++) {
    try {
      version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
    } catch (e) {
      await sleep(100);
    }
  }
  if (!version) throw new Error('chromium did not come up');

  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');

  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'if (navigator.serviceWorker) { navigator.serviceWorker.register = function () { return Promise.resolve({}); }; }',
  });
  await cdp.send('Page.navigate', { url: BASE });
  await cdp.waitEvent('Page.loadEventFired');
  await sleep(600);

  record('title', await cdp.eval("document.querySelector('.title') && document.querySelector('.title').textContent"));

  // ---- settings overlay
  await cdp.eval("document.querySelector('.settings-open').click()");
  await sleep(200);
  record('overlayOpen', await cdp.eval("!!document.querySelector('.settings-overlay')"));
  check('overlay opens', out.overlayOpen === true);
  record('labels', await cdp.eval("Array.from(document.querySelectorAll('.settings-label')).map(function (n) { return n.textContent; })"));
  record('presets', await cdp.eval("Array.from(document.querySelectorAll('.preset')).map(function (n) { return n.textContent; })"));
  record('values', await cdp.eval("Array.from(document.querySelectorAll('.settings-value')).map(function (n) { return n.textContent; })"));
  record('hint', await cdp.eval("(document.querySelector('.settings-hint') || {}).textContent"));

  await cdp.eval("Array.from(document.querySelectorAll('.preset')).filter(function (n) { return n.textContent === 'Brutal'; })[0].click()");
  await sleep(200);
  record('afterPreset', await cdp.eval("Array.from(document.querySelectorAll('.settings-value')).map(function (n) { return n.textContent; })"));
  record('pressedPresets', await cdp.eval("Array.from(document.querySelectorAll('.preset')).map(function (n) { return n.textContent + ':' + n.getAttribute('aria-pressed'); })"));
  record('stored', await cdp.eval("localStorage.getItem('pixel-quiz-settings')"));
  check('preset persists steps=7', /"steps":7/.test(out.stored || ''));

  // a manual range change drops the preset highlight and updates the derived hint
  await cdp.eval("(function () { var r = document.querySelectorAll('.settings-body input[type=range]')[0]; r.value = 2; r.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await sleep(200);
  record('afterRange', await cdp.eval("Array.from(document.querySelectorAll('.settings-value')).map(function (n) { return n.textContent; })"));
  record('hintAfterRange', await cdp.eval("(document.querySelector('.settings-hint') || {}).textContent"));
  record('pressedAfterRange', await cdp.eval("Array.from(document.querySelectorAll('.preset')).map(function (n) { return n.textContent + ':' + n.getAttribute('aria-pressed'); })"));
  record('stored2', await cdp.eval("localStorage.getItem('pixel-quiz-settings')"));

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const shotPath = process.env.PQ_SHOT || join(tmpdir(), 'pixel-quiz-settings.png');
  writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  record('screenshot', shotPath);

  // scrim click must not close; Done must
  await cdp.eval("document.querySelector('.settings-overlay').click()");
  await sleep(200);
  record('stillOpenAfterScrim', await cdp.eval("!!document.querySelector('.settings-overlay')"));
  check('scrim click keeps overlay open', out.stillOpenAfterScrim === true);

  // Cancel must close the overlay too, without touching the stored settings
  await cdp.eval("document.querySelector('.settings-cancel').click()");
  await sleep(200);
  record('closedAfterCancel', await cdp.eval("!document.querySelector('.settings-overlay')"));
  check('Cancel closes overlay', out.closedAfterCancel === true);
  record('storedAfterCancel', await cdp.eval("localStorage.getItem('pixel-quiz-settings')"));
  await cdp.eval("document.querySelector('.settings-open').click()");
  await sleep(200);
  await cdp.eval("document.querySelector('.settings-save').click()");
  await sleep(250);
  record('closedAfterSave', await cdp.eval("!document.querySelector('.settings-overlay')"));
  check('Save closes overlay', out.closedAfterSave === true);

  // ---- five images, then start
  const doc = await cdp.send('DOM.getDocument', { depth: -1 });
  const input = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[type=file]' });
  const files = readdirSync(FIXTURES).filter((f) => /^img\d+\.png$/.test(f)).sort();
  await cdp.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: files.map((f) => join(FIXTURES, f)) });

  for (let i = 0; i < 100 && !(await cdp.eval("!!document.querySelector('button.start')")); i++) await sleep(100);
  record('startVisible', await cdp.eval("!!document.querySelector('button.start')"));
  check('start button appears', out.startVisible === true);

  await cdp.eval("document.querySelector('button.start').click()");
  await sleep(500);
  record('route', await cdp.eval('location.hash'));
  record('countdownVisible', await cdp.eval("(function () { var n = document.querySelector('.countdown-number'); return n ? n.textContent : null; })()"));
  await sleep(2600);
  record('countdownGone', await cdp.eval("!document.querySelector('.countdown-number')"));

  const canvasSize = "(function () { var c = document.querySelector('.image canvas'); return c ? c.width + 'x' + c.height : null; })()";
  record('canvasAtStart', await cdp.eval(canvasSize));
  await sleep(2600);
  record('canvasLater', await cdp.eval(canvasSize));
  check('image reveals over time', out.canvasAtStart !== out.canvasLater, [out.canvasAtStart, out.canvasLater]);

  await cdp.eval("document.querySelector('.image').click()");
  await sleep(500);
  record('pauseTitle', await cdp.eval("(function () { var t = document.querySelector('.pause-screen .title'); return t ? t.textContent : null; })()"));
  record('canvasAfterPause', await cdp.eval(canvasSize));
  check('pause resets to maximum pixelation', out.canvasAfterPause === out.canvasAtStart, [out.canvasAtStart, out.canvasAfterPause]);

  record('earnedBefore', await cdp.eval("document.querySelector('.points-value').textContent"));
  // the pause screen first offers the reveal; the verdict follows on the next click on the image
  await cdp.eval("document.querySelector('button.resolve').click()");
  await sleep(500);
  record('canvasAfterReveal', await cdp.eval(canvasSize));
  check('reveal still shows the full picture', out.canvasAfterReveal !== out.canvasAtStart, [out.canvasAtStart, out.canvasAfterReveal]);
  await cdp.eval("document.querySelector('.image').click()");
  await sleep(400);
  record('verdictScreen', await cdp.eval("!!document.querySelector('button.wrong') && !!document.querySelector('button.correct')"));
  check('verdict buttons appear after reveal', out.verdictScreen === true);
  record('canvasOnVerdict', await cdp.eval(canvasSize));
  check('verdict screen keeps the revealed picture', out.canvasOnVerdict === out.canvasAfterReveal, [out.canvasAfterReveal, out.canvasOnVerdict]);

  await cdp.eval("document.querySelector('button.wrong').click()");
  await sleep(600);
  record('earnedAfterWrong', await cdp.eval("document.querySelector('.points-value').textContent"));
  record('imageCounterAfterWrong', await cdp.eval("document.querySelector('.image-counter').textContent"));
  check('advances to the next image', /^2 \//.test(out.imageCounterAfterWrong || ''));

  // A wrong guess books nothing and must not touch the growing score.
  check('wrong guess leaves the score alone', parseInt(out.earnedAfterWrong, 10) === 0, out.earnedAfterWrong);

  // The card value is the worth of the current picture: it starts at the step count and drops by one
  // per reveal step, independent of the score.
  record('cardValueOnNextImage', await cdp.eval("document.querySelector('.card-value').textContent"));
  check('next image starts at the full card value', parseInt(out.cardValueOnNextImage, 10) === 7, out.cardValueOnNextImage);

  // A correct guess books the frozen worth of the picture into the score. Each new image runs its own
  // countdown first, and clicks are ignored while it is up, so wait it out.
  await sleep(3600);
  await cdp.eval("document.querySelector('.image').click()");
  await sleep(300);
  await cdp.eval("document.querySelector('button.resolve').click()");
  await sleep(300);
  await cdp.eval("document.querySelector('.image').click()");
  await sleep(300);
  await cdp.eval("document.querySelector('button.correct').click()");
  await sleep(600);
  record('earnedAfterCorrect', await cdp.eval("document.querySelector('.points-value').textContent"));
  check('correct guess adds the frozen worth to the score', parseInt(out.earnedAfterCorrect, 10) === 7, out.earnedAfterCorrect);
  record('cardValueAfterCorrect', await cdp.eval("document.querySelector('.card-value').textContent"));
  check('next image resets the card value', parseInt(out.cardValueAfterCorrect, 10) === 7, out.cardValueAfterCorrect);

  console.log(JSON.stringify(out, null, 2));
  console.log(failures === 0 ? 'SMOKE OK' : 'SMOKE FAILED: ' + failures + ' assertion(s)');
  ws.close();
  chrome.kill('SIGKILL');
  if (failures) process.exitCode = 1;
}

main().catch((err) => {
  console.error('SMOKE ERROR:', err.message);
  process.exit(1);
});
