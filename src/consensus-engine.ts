/**
 * Doppelblick's model-independent reasoning and synthesis policy.
 *
 * This is the new product's decision layer: model adapters provide independent
 * assessments; this module tracks support, dissent, evidence and unresolved
 * questions without pretending that two matching answers prove truth.
 */
export type AssessmentSource = "chatgpt" | "claude" | "user" | "tool";
export type FindingStatus = "supported" | "disputed" | "unverified" | "rejected";

export interface EvidenceItem {
  description: string;
  source?: string;
  url?: string;
  checkedAt?: string;
}

export interface Finding {
  id: string;
  statement: string;
  status: FindingStatus;
  evidence: EvidenceItem[];
  caveats: string[];
}

export interface IndependentAssessment {
  source: AssessmentSource;
  summary: string;
  findings: Finding[];
  unknowns: string[];
  proposedNextChecks: string[];
}

export interface ReconciledFinding {
  id: string;
  statement: string;
  status: FindingStatus;
  supportedBy: AssessmentSource[];
  disputedBy: AssessmentSource[];
  evidence: EvidenceItem[];
  caveats: string[];
}

export interface Reconciliation {
  state: "agreement" | "partial_agreement" | "conflict" | "insufficient_input";
  findings: ReconciledFinding[];
  unresolved: string[];
  nextChecks: string[];
  userNotice: string;
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

/**
 * Reconcile only explicit, identically identified findings. It never silently
 * equates similar wording, and agreement is not a truth guarantee.
 */
export function reconcileAssessments(
  assessments: IndependentAssessment[],
): Reconciliation {
  const valid = assessments.filter((assessment) =>
    assessment && typeof assessment.summary === "string" &&
    Array.isArray(assessment.findings) && Array.isArray(assessment.unknowns) &&
    ["chatgpt", "claude", "user", "tool"].includes(assessment.source)
  );
  // Two entries are not necessarily two independent reviewers: a duplicated
  // ChatGPT payload must never count as ChatGPT + Claude.
  const independentReviewers = new Set(
    valid.map((assessment) => assessment.source)
      .filter((source) => source === "chatgpt" || source === "claude")
  );

  if (!independentReviewers.has("chatgpt") || !independentReviewers.has("claude")) {
    return {
      state: "insufficient_input",
      findings: [],
      unresolved: ["Für eine unabhängige Gegenprüfung werden mindestens zwei gültige Bewertungen benötigt."],
      nextChecks: unique(valid.flatMap((item) => item.proposedNextChecks ?? [])),
      userNotice: "Noch keine Doppelprüfung: Es liegt keine ausreichende Zahl unabhängiger Bewertungen vor.",
    };
  }

  const byId = new Map<string, Finding[]>();
  for (const assessment of valid) {
    for (const finding of assessment.findings) {
      if (!finding || typeof finding.id !== "string" || !finding.id.trim()) continue;
      const key = finding.id.trim();
      byId.set(key, [...(byId.get(key) ?? []), finding]);
    }
  }

  const findings: ReconciledFinding[] = [];
  const unresolved: string[] = [];
  for (const [id, entries] of byId) {
    const statements = unique(entries.map((entry) => entry.statement));
    const supportedBy = valid
      .filter((assessment) => assessment.findings.some((finding) =>
        finding.id === id && finding.status === "supported"
      ))
      .map((assessment) => assessment.source);
    const disputedBy = valid
      .filter((assessment) => assessment.findings.some((finding) =>
        finding.id === id && ["disputed", "rejected"].includes(finding.status)
      ))
      .map((assessment) => assessment.source);
    const evidence = entries.flatMap((entry) => entry.evidence ?? []);
    const caveats = unique(entries.flatMap((entry) => entry.caveats ?? []));
    let status: FindingStatus;

    if (statements.length > 1 || (supportedBy.length > 0 && disputedBy.length > 0)) {
      status = "disputed";
      unresolved.push(`Widerspruch zu Befund ${id}: ${statements.join(" / ")}`);
    } else if (
      supportedBy.includes("chatgpt") &&
      supportedBy.includes("claude") &&
      evidence.length > 0
    ) {
      status = "supported";
    } else if (entries.every((entry) => entry.status === "rejected")) {
      status = "rejected";
    } else {
      status = "unverified";
      unresolved.push(`Befund ${id} ist noch nicht ausreichend belegt.`);
    }

    findings.push({
      id,
      statement: statements[0] ?? id,
      status,
      supportedBy: unique(supportedBy) as AssessmentSource[],
      disputedBy: unique(disputedBy) as AssessmentSource[],
      evidence,
      caveats,
    });
  }

  const unknowns = unique(valid.flatMap((assessment) => assessment.unknowns));
  const nextChecks = unique(valid.flatMap((assessment) => assessment.proposedNextChecks ?? []));
  unresolved.push(...unknowns.map((item) => `Offene Frage: ${item}`));

  const hasConflict = findings.some((finding) => finding.status === "disputed");
  const allAgree = findings.length > 0 && findings.every((finding) =>
    finding.status === "supported" &&
    finding.supportedBy.includes("chatgpt") &&
    finding.supportedBy.includes("claude")
  ) && unknowns.length === 0;

  const state = hasConflict
    ? "conflict"
    : allAgree
      ? "agreement"
      : findings.length > 0
        ? "partial_agreement"
        : "insufficient_input";

  const userNotice = state === "agreement"
    ? "Beide Bewertungen stimmen bei den aufgeführten, belegten Befunden überein. Das ist keine Garantie für Wahrheit oder Vollständigkeit."
    : state === "conflict"
      ? "Es gibt widersprüchliche Befunde. Doppelblick gibt keine künstliche Einigkeit aus; die Streitpunkte bleiben sichtbar."
      : state === "partial_agreement"
        ? "Es gibt teilweise Übereinstimmung. Ungeprüfte Punkte und offene Fragen bleiben ausdrücklich gekennzeichnet."
        : "Die Daten reichen noch nicht für eine belastbare gemeinsame Bewertung.";

  return {
    state,
    findings,
    unresolved: unique(unresolved),
    nextChecks,
    userNotice,
  };
}
