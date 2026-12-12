const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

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

test("failed import read-back has an explicit previous-value restoration path", () => {
  assert.match(app, /const previousRaw = immediatelyBeforeWrite/);
  assert.match(app, /localStorage\.removeItem\(STORAGE_KEY\)/);
  assert.match(app, /localStorage\.setItem\(STORAGE_KEY, previousRaw\)/);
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
