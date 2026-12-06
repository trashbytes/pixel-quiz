// Localisation + settings footer check: loads the app with a forced navigator language and verifies the
// translated strings, the html lang attribute and the Cancel/Save footer.
// Usage: node scripts/i18n-check.mjs <base-url>
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const BASE = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const CHROME = process.env.CHROME_BIN ||
  `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || detail === undefined ? '' : ' -> ' + JSON.stringify(detail)));
  if (!ok) failures++;
}

async function withBrowser(languages, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'pq-i18n-'));
  const port = 9800 + Math.floor(Math.random() * 150);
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
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'if (navigator.serviceWorker) { navigator.serviceWorker.register = function () { return Promise.resolve({}); }; }' +
      'Object.defineProperty(navigator, "languages", { get: function () { return ' + JSON.stringify(languages) + '; } });' +
      'Object.defineProperty(navigator, "language", { get: function () { return ' + JSON.stringify(languages[0]) + '; } });',
  });
  await send('Page.navigate', { url: BASE });
  await sleep(1500);

  try {
    await fn({ evaluate, send, shot: async (name) => {
      const s = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync('/tmp/' + name + '.png', Buffer.from(s.data, 'base64'));
    } });
  } finally {
    ws.close();
    chrome.kill('SIGKILL');
  }
}

async function run() {
  console.log('German browser (de-DE):');
  await withBrowser(['de-DE', 'de', 'en'], async ({ evaluate, shot }) => {
    check('html lang is de', (await evaluate('document.documentElement.lang')) === 'de');
    // the primary buttons render their label through a ::after pseudo element (content: attr(text))
    const chooseLabel = await evaluate("getComputedStyle(document.querySelector('.load-images'), '::after').content");
    check('home button translated', chooseLabel.replace(/^"|"$/g, '') === 'Bilder wählen', chooseLabel);
    await evaluate('document.querySelector(".settings-open").click()');
    await sleep(250);
    check('title translated', (await evaluate('document.querySelector(".settings-title").textContent')) === 'Einstellungen');
    check('no Close button in the header', (await evaluate('!document.querySelector(".settings-close")')) === true);
    const labels = await evaluate('Array.from(document.querySelectorAll(".settings-label")).map(function (n) { return n.textContent; })');
    check('all labels are German', labels[0] === 'Sprache' && labels[1] === 'Zeit pro Stufe', labels);
    check('no penalty row in German UI', labels.every(function (l) { return !/Punkteabzug/.test(l); }), labels);
    check('no time limit row in German UI', labels.every(function (l) { return !/Zeitlimit/.test(l); }), labels);
    check('presets translated', JSON.stringify(await evaluate('Array.from(document.querySelectorAll(".preset")).map(function (n) { return n.textContent; })')) === JSON.stringify(['Entspannt', 'Standard', 'Brutal']));
    check('no closest hint while a preset matches', (await evaluate('!!document.querySelector(".preset--closest")')) === false);
    check('closest hint has a German tooltip available', (await evaluate('typeof I18N.de["settings.preset.closest"] === "string" && I18N.de["settings.preset.closest"].length > 0')) === true);
    check('cancel button present', (await evaluate('(document.querySelector(".settings-cancel") || {}).textContent')) === 'Abbrechen');
    check('save button present', (await evaluate('(document.querySelector(".settings-save") || {}).textContent')) === 'Speichern');
    check('done button gone', (await evaluate('!document.querySelector(".settings-done")')) === true);
    check('steps hint translated and interpolated', /etwa \d+ s, bis das Bild/.test(await evaluate('(function () { var row = Array.from(document.querySelectorAll(".settings-row")).find(function (r) { return /Aufdeck-Stufen/.test(r.textContent); }); return row.querySelector(".settings-hint").textContent; })()')));
    check('coarseness translated', JSON.stringify(await evaluate('Array.from(document.querySelectorAll(".settings-row")).find(function (r) { return /Verpixelung zu Beginn/.test(r.textContent); }).querySelectorAll(".seg button")[0].textContent')) === JSON.stringify('Fein'));
    await shot('pq-i18n-de');
  });

  console.log('Language override in the settings overlay (de browser -> English):');
  await withBrowser(['de-DE', 'de'], async ({ evaluate, shot }) => {
    await evaluate('document.querySelector(".settings-open").click()');
    await sleep(250);
    const rows = await evaluate('Array.from(document.querySelectorAll(".settings-label")).map(function (n) { return n.textContent; })');
    check('language row sits at the top', rows[0] === 'Sprache', rows[0]);
    const selectState = await evaluate('(function () { var sel = document.querySelector(".settings-select"); return { value: sel.value, text: sel.options[sel.selectedIndex].textContent }; })()');
    check('auto selected by default', selectState.value === 'auto', selectState);
    check('auto names the detected language', /Deutsch/.test(selectState.text), selectState.text);
    check('hint names the detected language', /Deutsch/.test(await evaluate('(function () { var row = Array.from(document.querySelectorAll(".settings-row")).find(function (r) { return r.querySelector(".settings-select"); }); return row.querySelector(".settings-hint").textContent; })()')));

    // pick English explicitly
    await evaluate('(function () { var sel = document.querySelector(".settings-select"); sel.value = "en"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await sleep(300);
    check('UI switched to English', (await evaluate('document.querySelector(".settings-title").textContent')) === 'Settings');
    check('html lang switched', (await evaluate('document.documentElement.lang')) === 'en');
    check('language row is English now', (await evaluate('document.querySelector(".settings-label").textContent')) === 'Language');
    check('choice persisted', (await evaluate('localStorage.getItem("pixel-quiz-language")')) === 'en');
    check('game settings untouched', /"secondsPerStep"/.test(await evaluate('localStorage.getItem("pixel-quiz-settings")')));

    // reload keeps it
    await evaluate('location.reload()');
    await sleep(1400);
    check('choice survives reload', (await evaluate('document.documentElement.lang')) === 'en');
    check('home button still English', (await evaluate("getComputedStyle(document.querySelector('.load-images'), '::after').content")).replace(/^"|"$/g, '') === 'Choose images');

    // back to auto -> German again
    await evaluate('document.querySelector(".settings-open").click()');
    await sleep(250);
    await evaluate('(function () { var sel = document.querySelector(".settings-select"); sel.value = "auto"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await sleep(300);
    check('auto restores German', (await evaluate('document.querySelector(".settings-title").textContent')) === 'Einstellungen');
    check('auto persisted', (await evaluate('localStorage.getItem("pixel-quiz-language")')) === 'auto');
    await shot('pq-i18n-picker');
  });

  console.log('English browser (en-US):');
  await withBrowser(['en-US', 'en'], async ({ evaluate }) => {
    check('html lang is en', (await evaluate('document.documentElement.lang')) === 'en');
    await evaluate('document.querySelector(".settings-open").click()');
    await sleep(250);
    check('title is English', (await evaluate('document.querySelector(".settings-title").textContent')) === 'Settings');
    check('cancel is English', (await evaluate('document.querySelector(".settings-cancel").textContent')) === 'Cancel');
    check('save is English', (await evaluate('document.querySelector(".settings-save").textContent')) === 'Save');
  });

  console.log('Unsupported language (fr-FR) falls back to English:');
  await withBrowser(['fr-FR', 'fr'], async ({ evaluate }) => {
    check('html lang is en', (await evaluate('document.documentElement.lang')) === 'en');
    check('title falls back', (await evaluate('document.querySelector(".settings-open") && "ok"')) === 'ok');
    await evaluate('document.querySelector(".settings-open").click()');
    await sleep(250);
    check('title is English', (await evaluate('document.querySelector(".settings-title").textContent')) === 'Settings');
  });

  console.log('Austrian German (de-AT) matches the de package:');
  await withBrowser(['de-AT', 'en'], async ({ evaluate }) => {
    check('html lang is de', (await evaluate('document.documentElement.lang')) === 'de');
  });

  console.log(failures === 0 ? 'I18N OK' : 'I18N FAILED: ' + failures);
  if (failures) process.exitCode = 1;
}

run().catch((err) => {
  console.error('I18N ERROR:', err.message);
  process.exit(1);
});
