import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflow = await readFile(
  new URL("../.github/workflows/claude-collaboration.yml", import.meta.url),
  "utf8",
);

test("Claude collaboration bridge is opt-in and owner-triggered", () => {
  assert.match(workflow, /issue_comment:\s*\n\s*types:\s*\[created\]/);
  assert.match(workflow, /github\.event\.issue\.pull_request/);
  assert.match(workflow, /github\.event\.comment\.user\.login\s*==\s*'mahe81-hub'/);
  assert.match(workflow, /contains\(github\.event\.comment\.body, '@claude'\)/);
});

test("Claude collaboration bridge cannot write repository contents", () => {
  assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(workflow, /pull-requests:\s*write/);
  assert.match(workflow, /issues:\s*write/);
  assert.match(workflow, /--permission-mode plan/);
  assert.match(workflow, /--max-turns 5/);
  assert.match(workflow, /persist-credentials:\s*false/);
});

test("Claude collaboration bridge uses only a subscription OAuth secret", () => {
  assert.match(workflow, /claude_code_oauth_token:\s*\$\{\{\s*secrets\.CLAUDE_CODE_OAUTH_TOKEN\s*\}\}/);
  assert.doesNotMatch(workflow, /secrets\.ANTHROPIC_API_KEY/);
  assert.doesNotMatch(workflow, /anthropic_api_key:/);
});

test("third-party actions are pinned to full commit SHAs", () => {
  const actionRefs = [...workflow.matchAll(/uses:\s*([^\s]+)/g)].map((match) => match[1]);
  assert.equal(actionRefs.length, 2);
  for (const ref of actionRefs) {
    assert.match(ref, /@[0-9a-f]{40}$/);
  }
});
