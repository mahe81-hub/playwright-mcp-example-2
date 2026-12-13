import test from "node:test";
import assert from "node:assert/strict";
import { compareAnswers } from "../app/compare.js";

test("finds substantially similar statements", () => {
  const result = compareAnswers(
    "Die Erde umkreist die Sonne und benötigt dafür ungefähr ein Jahr.",
    "Die Erde benötigt etwa ein Jahr, um einmal die Sonne zu umrunden."
  );
  assert.equal(result.shared.length, 1);
  assert.equal(result.onlyChatGPT.length, 0);
  assert.equal(result.onlyClaude.length, 0);
});

test("keeps unrelated statements separate", () => {
  const result = compareAnswers(
    "Der Vertrag endet am ersten Januar des kommenden Jahres.",
    "Die Temperatur steigt morgen auf ungefähr dreißig Grad Celsius."
  );
  assert.equal(result.shared.length, 0);
  assert.equal(result.onlyChatGPT.length, 1);
  assert.equal(result.onlyClaude.length, 1);
});

test("does not match one Claude sentence more than once", () => {
  const result = compareAnswers(
    "Die Anwendung speichert alle Nachrichten lokal im Browser. Die Anwendung speichert alle Nachrichten lokal auf dem Gerät.",
    "Alle Nachrichten werden lokal im Browser gespeichert."
  );
  assert.equal(result.shared.length, 1);
  assert.equal(result.onlyChatGPT.length, 1);
});

test("handles empty and short text safely", () => {
  const result = compareAnswers("", "Ja. Nein.");
  assert.deepEqual(result, { shared: [], onlyChatGPT: [], onlyClaude: [] });
});

test("preserves sentence boundaries across newlines", () => {
  const result = compareAnswers(
    "Die Anwendung speichert Nachrichten lokal und verschlüsselt sie nicht.\\nSie sendet keine Daten an externe Server.",
    "Die Anwendung speichert Nachrichten lokal und verschlüsselt sie nicht."
  );
  assert.equal(result.shared.length, 1);
  assert.equal(result.onlyChatGPT.length, 1);
});
