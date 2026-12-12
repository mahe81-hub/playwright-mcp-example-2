import test from "node:test";
import assert from "node:assert/strict";
import { reconcileAssessments } from "../src/consensus-engine.ts";

const assessment = (source, status = "supported", evidence = true) => ({
  source,
  summary: "Unabhängige Prüfung",
  findings: [{
    id: "claim-1",
    statement: "Die Aussage ist belegt.",
    status,
    evidence: evidence ? [{ description: "Primärquelle geprüft", source: "Dokument A" }] : [],
    caveats: [],
  }],
  unknowns: [],
  proposedNextChecks: [],
});

test("only calls agreement when both sides support the same evidenced finding", () => {
  const result = reconcileAssessments([
    assessment("chatgpt"),
    assessment("claude"),
  ]);
  assert.equal(result.state, "agreement");
  assert.equal(result.findings[0].status, "supported");
  assert.match(result.userNotice, /keine Garantie/);
});

test("preserves disagreement instead of manufacturing consensus", () => {
  const result = reconcileAssessments([
    assessment("chatgpt", "supported"),
    assessment("claude", "disputed"),
  ]);
  assert.equal(result.state, "conflict");
  assert.equal(result.findings[0].status, "disputed");
  assert.equal(result.findings[0].disputedBy[0], "claude");
  assert.ok(result.unresolved.length > 0);
});

test("does not mark unsupported or evidence-free matching claims as agreement", () => {
  const result = reconcileAssessments([
    assessment("chatgpt", "supported", false),
    assessment("claude", "supported", false),
  ]);
  assert.equal(result.state, "partial_agreement");
  assert.equal(result.findings[0].status, "unverified");
});

test("requires two independent assessments", () => {
  const result = reconcileAssessments([assessment("chatgpt")]);
  assert.equal(result.state, "insufficient_input");
});

test("does not mistake duplicate ChatGPT assessments for independent review", () => {
  const result = reconcileAssessments([
    assessment("chatgpt"),
    assessment("chatgpt"),
  ]);
  assert.equal(result.state, "insufficient_input");
  assert.match(result.userNotice, /keine ausreichende Zahl unabhängiger Bewertungen/);
});

test("a tool assessment cannot replace Claude as the independent reviewer", () => {
  const result = reconcileAssessments([
    assessment("chatgpt"),
    assessment("tool"),
  ]);
  assert.equal(result.state, "insufficient_input");
});
