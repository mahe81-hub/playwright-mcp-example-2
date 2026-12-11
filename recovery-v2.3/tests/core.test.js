const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");

function fixture() {
  return [{
    id: "c1", title: "Test", updatedAt: 1700000000000,
    messages: [
      { id: "m1", role: "user", author: "Du", text: "Hallo", createdAt: 1700000000000 },
      { id: "m2", role: "note", author: "Notiz", text: "Privat", createdAt: 1700000000001 }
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
  assert.equal(result.messages.some(m => m.text === "Privat"), false);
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
