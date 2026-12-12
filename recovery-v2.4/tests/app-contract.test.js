const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
const core = fs.readFileSync(path.join(__dirname, "..", "core.js"), "utf8");

test("app delegates handoff filtering and formatting to the tested Core implementation", () => {
  assert.match(app, /DoppelblickCore\.handoffMessages\(conversation\.messages\)/);
  assert.match(app, /DoppelblickCore\.buildHandoffText\(provider, activeConversation\(\)\)/);
  assert.doesNotMatch(app, /\.filter\(\s*\(?message\)?\s*=>\s*message\.role\s*!==\s*["']note["']\s*\)/);
});

test("import rechecks the storage snapshot after the confirmation dialog", () => {
  const confirmAt = app.indexOf("window.confirm(confirmation)");
  const rereadAt = app.indexOf("immediatelyBeforeWrite", confirmAt);
  const writeAt = app.indexOf("localStorage.setItem(STORAGE_KEY, raw)", rereadAt);
  assert.ok(confirmAt >= 0 && rereadAt > confirmAt && writeAt > rereadAt);
});

test("import size is checked before reading the file into memory", () => {
  const sizeAt = app.indexOf("file.size > MAX_IMPORT_FILE_BYTES");
  const readAt = app.indexOf("await file.arrayBuffer()");
  assert.ok(sizeAt >= 0 && readAt > sizeAt);
});

test("failed import read-back delegates previous-value restoration to Core", () => {
  assert.match(app, /const previousRaw = immediatelyBeforeWrite/);
  assert.match(app, /DoppelblickCore\.restoreStorageValue\(localStorage, STORAGE_KEY, previousRaw\)/);
  assert.match(core, /function restoreStorageValue\(storage, key, previousRaw\)/);
});

test("storage events are restricted to the localStorage area", () => {
  assert.match(app, /event\.storageArea !== localStorage/);
});

test("iPhone conflict guidance includes closing and reopening the installed app", () => {
  assert.match(app, /schließe die App vollständig und öffne sie erneut/i);
});

test("mobile stylesheet sets 44px minimum touch targets", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  assert.match(css, /min-height:44px/);
});

test("import decodes UTF-8 strictly and rejects malformed byte sequences", () => {
  assert.match(app, /new TextDecoder\(["']utf-8["'],\s*\{\s*fatal:\s*true\s*\}\)/);
  assert.match(app, /decode\(await file\.arrayBuffer\(\)\)/);
});

test("app renders user-controlled content without HTML parsing or dynamic code execution", () => {
  assert.doesNotMatch(app, /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/);
  assert.doesNotMatch(app, /\b(?:eval|new Function)\s*\(/);
});
test("app does not initiate network connections to external services", () => {
  assert.doesNotMatch(app, /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
});
test("CSP is the first policy after charset and blocks forms and connections", () => {
  const charsetAt = html.indexOf('<meta charset="utf-8">');
  const cspAt = html.indexOf('http-equiv="Content-Security-Policy"');
  assert.ok(charsetAt >= 0 && cspAt > charsetAt && html.indexOf('name="viewport"') > cspAt);
  assert.match(html, /script-src 'self'/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /object-src 'none'/);
  assert.match(html, /form-action 'none'/);
  assert.match(html, /worker-src 'self'/);
  assert.match(html, /manifest-src 'self'/);
});
test("service worker caches only the local application shell and never user backup data", () => {
  assert.ok(sw.includes('const ASSETS = ["./"'));
  assert.match(sw, /if \(request\.method !== "GET"\) return/);
  assert.match(sw, /if \(url\.origin !== self\.location\.origin\) return/);
  assert.doesNotMatch(sw, /localStorage|indexedDB|backup|export-data/i);
});

test("Core rollback helper verifies existing data before writing", () => {
  assert.match(core, /storage\.getItem\(key\) !== previousRaw/);
  assert.match(core, /storage\.removeItem\(key\)/);
  assert.match(core, /storage\.setItem\(key, previousRaw\)/);
  assert.match(core, /return storage\.getItem\(key\) === previousRaw/);
});

test("normal conversation writes are read back and restored on mismatch", () => {
  const persistStart = app.indexOf("function persist()");
  const persistEnd = app.indexOf("function makeId()", persistStart);
  const persist = app.slice(persistStart, persistEnd);
  assert.ok(persistStart >= 0 && persistEnd > persistStart);
  assert.match(persist, /localStorage\.setItem\(STORAGE_KEY, nextRaw\)/);
  assert.match(persist, /const verifiedRaw = localStorage\.getItem\(STORAGE_KEY\)/);
  assert.match(persist, /verifiedRaw !== nextRaw/);
  assert.match(persist, /DoppelblickCore\.restoreStorageValue\(localStorage, STORAGE_KEY, previousRaw\)/);
  assert.match(persist, /storageSnapshot = verifiedRaw/);
});

test("backup export warns about plaintext before starting and does not claim save success", () => {
  const exportStart = app.indexOf('document.querySelector("#export-data")');
  const importStart = app.indexOf("const importInput", exportStart);
  const exportBlock = app.slice(exportStart, importStart);
  const warningAt = exportBlock.indexOf("window.confirm(");
  const blobAt = exportBlock.indexOf("new Blob(");
  assert.ok(exportStart >= 0 && warningAt >= 0 && blobAt > warningAt);
  assert.match(exportBlock, /private Notizen im Klartext/);
  assert.match(exportBlock, /Download wurde angestoßen/);
  assert.match(exportBlock, /Bitte kontrolliere, ob die Datei tatsächlich gespeichert wurde/);
  assert.doesNotMatch(exportBlock, /Rohdaten-Sicherung wurde erstellt/);
});
