const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");

function fixture() {
  return [{
    id: "c1", title: "Test", updatedAt: 1700000000000,
    messages: [
      { id: "m1", role: "user", author: "Du", text: "Hallo", createdAt: 1700000000000 },
      { id: "m2", role: "note", author: "Notiz", text: "GEHEIM", createdAt: 1700000000001 }
    ]
  }];
}

test("valid conversation data is accepted unchanged", () => {
  const value = fixture();
  const result = Core.validateConversations(value);
  assert.equal(result.ok, true);
  assert.strictEqual(result.value, value);
});
test("corrupt JSON is rejected", () => assert.equal(Core.parseStored("{bad").ok, false));
test("null storage becomes an empty list", () => assert.deepEqual(Core.parseStored(null).value, []));
test("non-array storage is rejected", () => assert.equal(Core.validateConversations({}).ok, false));
test("unknown conversation fields are rejected", () => {
  const value = fixture(); value[0].surprise = true;
  assert.equal(Core.validateConversations(value).ok, false);
});
test("unknown message fields are rejected", () => {
  const value = fixture(); value[0].messages[0].extra = "x";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("duplicate conversation IDs are rejected", () => {
  const value = fixture(); value.push({ ...value[0] });
  assert.equal(Core.validateConversations(value).ok, false);
});
test("duplicate message IDs are rejected", () => {
  const value = fixture(); value[0].messages[1].id = "m1";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("invalid timestamps are rejected", () => {
  const value = fixture(); value[0].updatedAt = "yesterday";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("invalid message role is rejected", () => {
  const value = fixture(); value[0].messages[0].role = "system";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("overlong message text is rejected", () => {
  const value = fixture(); value[0].messages[0].text = "x".repeat(12001);
  assert.equal(Core.validateConversations(value).ok, false);
});
test("more than 50 conversations are rejected", () => {
  const value = Array.from({length:51}, (_,i) => ({...fixture()[0],id:"c"+i}));
  assert.equal(Core.validateConversations(value).ok, false);
});
test("more than 200 messages are rejected", () => {
  const value = fixture(); value[0].messages = Array.from({length:201}, (_,i) => ({
    id:"m"+i,role:"user",author:"Du",text:"x",createdAt:1700000000000
  }));
  assert.equal(Core.validateConversations(value).ok, false);
});
test("private notes are excluded from handoff", () => {
  const result = Core.handoffMessages(fixture()[0].messages);
  assert.equal(result.messages.length, 1);
  assert.equal(result.privateNoteCount, 1);
  assert.equal(result.messages.some(m => m.text === "GEHEIM"), false);
});
test("empty conversation titles are rejected", () => {
  const value = fixture(); value[0].title = " ";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("blank message text is rejected", () => {
  const value = fixture(); value[0].messages[0].text = "   ";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("overlong author names are rejected", () => {
  const value = fixture(); value[0].messages[0].author = "a".repeat(33);
  assert.equal(Core.validateConversations(value).ok, false);
});
test("negative timestamps are rejected", () => {
  const value = fixture(); value[0].messages[0].createdAt = -1;
  assert.equal(Core.validateConversations(value).ok, false);
});
test("fractional timestamps are rejected", () => {
  const value = fixture(); value[0].updatedAt = 1700000000000.5;
  assert.equal(Core.validateConversations(value).ok, false);
});
test("empty conversation IDs are rejected", () => {
  const value = fixture(); value[0].id = "";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("overlong conversation IDs are rejected", () => {
  const value = fixture(); value[0].id = "c".repeat(81);
  assert.equal(Core.validateConversations(value).ok, false);
});
test("overlong conversation titles are rejected", () => {
  const value = fixture(); value[0].title = "t".repeat(81);
  assert.equal(Core.validateConversations(value).ok, false);
});
test("empty message IDs are rejected", () => {
  const value = fixture(); value[0].messages[0].id = "";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("empty author names are rejected", () => {
  const value = fixture(); value[0].messages[0].author = "";
  assert.equal(Core.validateConversations(value).ok, false);
});
test("timestamps beyond the JavaScript date range are rejected", () => {
  const value = fixture(); value[0].updatedAt = 8640000000000001;
  assert.equal(Core.validateConversations(value).ok, false);
});
test("a message at the 12000-character limit is accepted", () => {
  const value = fixture(); value[0].messages[0].text = "x".repeat(12000);
  assert.equal(Core.validateConversations(value).ok, true);
});
test("null storage exports in-memory conversations rather than a false empty backup", () => {
  const result = Core.exportPayload(null, fixture());
  assert.equal(result.ok, true);
  assert.equal(result.source, "memory");
  assert.deepEqual(JSON.parse(result.raw), fixture());
});
test("null empty storage does not create a misleading backup", () => {
  assert.equal(Core.exportPayload(null, []).ok, false);
});
test("corrupt raw storage is preserved byte-for-byte as text export", () => {
  const raw = "{broken";
  const result = Core.exportPayload(raw, []);
  assert.equal(result.raw, raw);
  assert.equal(result.format, "txt");
  assert.equal(result.valid, false);
});
test("storage race is detected by a changed raw value", () => {
  assert.equal(Core.importConflict("new", "old", false), true);
});
test("storage event conflict flag blocks import even if raw matches", () => {
  assert.equal(Core.importConflict("same", "same", true), true);
});
test("corrupt import confirmation warns and includes raw character count", () => {
  const text = Core.importConfirmation({storageLoadError:true,storageSnapshot:"bad-data",conversations:[],importCount:1});
  assert.match(text, /beschädigt oder nicht lesbar/i);
  assert.match(text, /8 Rohzeichen/);
});
test("normal import confirmation reports current conversation count", () => {
  const text = Core.importConfirmation({storageLoadError:false,storageSnapshot:"[]",conversations:fixture(),importCount:2});
  assert.match(text, /Gespräche \(1\)/);
});
test("handoff text excludes private note contents", () => {
  const text = Core.buildHandoffText("Claude", fixture()[0]);
  assert.match(text, /private Notiz/);
  assert.doesNotMatch(text, /GEHEIM/);
});
test("handoff output never exceeds the hard character limit", () => {
  const conversation = fixture()[0];
  conversation.messages[0].text = "x".repeat(12000);
  const text = Core.buildHandoffText("Claude", conversation, 500);
  assert.ok(text.length <= 500);
});
test("handoff handles an absent conversation safely", () => {
  assert.equal(Core.buildHandoffText("Claude", null), "");
});
test("emoji title truncation can use code points", () => {
  const title = Array.from("😀".repeat(30)).slice(0, 20).join("");
  assert.equal(Array.from(title).length, 20);
  assert.equal(title.includes("\uFFFD"), false);
});
test("duplicate JSON keys in one object are rejected before JSON.parse can discard them", () => {
  const raw = '[{"id":"first","id":"second","title":"T","updatedAt":1700000000000,"messages":[]}]';
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"duplicate-json-key"});
});
test("duplicate JSON keys are detected after escape decoding", () => {
  const raw = '[{"id":"first","\\u0069d":"second","title":"T","updatedAt":1700000000000,"messages":[]}]';
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"duplicate-json-key"});
});
test("duplicate keys in nested message objects are rejected", () => {
  const raw = '[{"id":"c","title":"T","updatedAt":1700000000000,"messages":[{"id":"m","id":"n","role":"user","author":"Du","text":"x","createdAt":1700000000000}]}]';
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"duplicate-json-key"});
});
test("duplicate-looking text inside JSON string values is not mistaken for duplicate keys", () => {
  const value = fixture();
  value[0].messages[0].text = '{"id":"one","id":"two"}';
  assert.equal(Core.parseStored(JSON.stringify(value)).ok, true);
});


function nestedObjects(depth, inner) {
  return '{"x":'.repeat(depth) + inner + "}".repeat(depth);
}
test("scanner accepts exactly 64 simultaneously open containers", () => {
  const raw = "[" + nestedObjects(62, '{"x":1}') + "]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"invalid-conversation"});
});
test("scanner rejects 65 simultaneously open containers before parsing", () => {
  const raw = "[" + nestedObjects(63, '{"x":1}') + "]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"invalid-json"});
});
test("duplicate keys are detected at the maximum permitted depth", () => {
  const raw = "[" + nestedObjects(62, '{"same":1,"same":2}') + "]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"duplicate-json-key"});
});
test("excessive nesting fails closed even when a duplicate appeared earlier", () => {
  const raw = '[{"a":1,"a":2,"x":' + "[".repeat(10000) + "]".repeat(10000) + "}]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"invalid-json"});
});
test("malformed JSON containing a duplicate is classified as invalid JSON", () => {
  assert.deepEqual(Core.parseStored('{"a":1,"a":2'), {ok:false,reason:"invalid-json"});
});
test("duplicate keys followed by trailing junk are classified as invalid JSON", () => {
  assert.deepEqual(Core.parseStored('{"a":1,"a":2}x'), {ok:false,reason:"invalid-json"});
});
test("duplicate empty keys are rejected", () => {
  assert.deepEqual(Core.parseStored('{"":1,"":2}'), {ok:false,reason:"duplicate-json-key"});
});
test("prototype-named duplicate keys are rejected", () => {
  assert.deepEqual(Core.parseStored('{"__proto__":1,"__proto__":2}'), {ok:false,reason:"duplicate-json-key"});
});
test("raw and escaped backslash keys compare after JSON decoding", () => {
  assert.deepEqual(Core.parseStored('{"\\\\":1,"\\u005c":2}'), {ok:false,reason:"duplicate-json-key"});
});
test("short and Unicode newline escapes compare after JSON decoding", () => {
  assert.deepEqual(Core.parseStored('{"\\n":1,"\\u000a":2}'), {ok:false,reason:"duplicate-json-key"});
});
test("separate sibling objects may reuse the same key", () => {
  const raw = '[{"id":"c","title":"T","updatedAt":1700000000000,"messages":[{"id":"m1","role":"user","author":"A","text":"x","createdAt":1700000000000},{"id":"m2","role":"user","author":"A","text":"y","createdAt":1700000000000}]}]';
  assert.equal(Core.parseStored(raw).ok, true);
});
test("brackets and duplicate-looking text inside strings do not affect nesting", () => {
  const raw = JSON.stringify([{id:"c",title:"T",updatedAt:1700000000000,messages:[{id:"m",role:"user",author:"A",text:'[[[[ {"x":1,"x":2}',createdAt:1700000000000}]}]);
  assert.equal(Core.parseStored(raw).ok, true);
});

test("scanner accepts 63 simultaneously open containers", () => {
  const raw = "[" + nestedObjects(61, '{"x":1}') + "]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"invalid-conversation"});
});
test("scanner rejects 66 simultaneously open containers", () => {
  const raw = "[" + nestedObjects(64, '{"x":1}') + "]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"invalid-json"});
});
test("mixed object and array nesting is counted toward the same depth limit", () => {
  const raw = "[" + '{"x":'.repeat(30) + "[".repeat(32) + "0" + "]".repeat(32) + "}".repeat(30) + "]";
  assert.deepEqual(Core.parseStored(raw), {ok:false,reason:"invalid-conversation"});
});

test("duplicate keys followed by an invalid scalar are classified as invalid JSON", () => {
  for (const token of ["notjson", "01", "+1", "1e", "NaN", "undefined", "truee"]) {
    assert.deepEqual(Core.parseStored('{"a":1,"a":2,"x":' + token + '}'), {ok:false,reason:"invalid-json"});
  }
});
test("duplicate keys followed by an invalid scalar inside an array are classified as invalid JSON", () => {
  assert.deepEqual(Core.parseStored('[{"a":1,"a":2},notjson]'), {ok:false,reason:"invalid-json"});
});
test("valid JSON number forms remain accepted by the scanner", () => {
  for (const token of ["0", "-0", "12", "-12", "1.25", "1e3", "-2.5E-2"]) {
    assert.deepEqual(Core.parseStored('{"n":' + token + ',"a":1,"a":2}'), {ok:false,reason:"duplicate-json-key"});
  }
});

test("rollback verification does not write when the previous value is already present", () => {
  let writes = 0;
  const storage = {
    getItem: () => "old",
    setItem: () => { writes++; },
    removeItem: () => { writes++; }
  };
  assert.equal(Core.restoreStorageValue(storage, "key", "old"), true);
  assert.equal(writes, 0);
});
test("rollback restores a changed value and verifies the result", () => {
  let value = "new";
  const storage = {
    getItem: () => value,
    setItem: (key, next) => { value = next; },
    removeItem: () => { value = null; }
  };
  assert.equal(Core.restoreStorageValue(storage, "key", "old"), true);
  assert.equal(value, "old");
});
test("rollback removes a key when the previous value was absent", () => {
  let value = "new";
  const storage = {
    getItem: () => value,
    setItem: (key, next) => { value = next; },
    removeItem: () => { value = null; }
  };
  assert.equal(Core.restoreStorageValue(storage, "key", null), true);
  assert.equal(value, null);
});
test("rollback reports false when storage cannot be read or restored", () => {
  const storage = {
    getItem: () => { throw new Error("SecurityError"); },
    setItem: () => { throw new Error("QuotaExceededError"); },
    removeItem: () => { throw new Error("SecurityError"); }
  };
  assert.equal(Core.restoreStorageValue(storage, "key", "old"), false);
});
test("rollback retries verification after a storage write exception", () => {
  let reads = 0;
  const storage = {
    getItem: () => { reads++; if (reads === 1) throw new Error("transient"); return "old"; },
    setItem: () => { throw new Error("QuotaExceededError"); },
    removeItem: () => { throw new Error("SecurityError"); }
  };
  assert.equal(Core.restoreStorageValue(storage, "key", "old"), true);
});

test("rollback detects a storage implementation that silently refuses setItem", () => {
  let value = "new";
  const storage = {
    getItem: () => value,
    setItem: () => {},
    removeItem: () => {}
  };
  assert.equal(Core.restoreStorageValue(storage, "key", "old"), false);
  assert.equal(value, "new");
});
test("rollback detects a storage implementation that silently refuses removeItem", () => {
  let value = "new";
  const storage = {
    getItem: () => value,
    setItem: () => {},
    removeItem: () => {}
  };
  assert.equal(Core.restoreStorageValue(storage, "key", null), false);
  assert.equal(value, "new");
});
