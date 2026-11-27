export type View = "overview" | "records" | "investigation";

export type ScenarioKey =
  | "baseline"
  | "supplier-shortage"
  | "spoilage"
  | "unrecorded-sales"
  | "rising-costs"
  | "slow-sales-waste"
  | "stock-discrepancy"
  | "combined";

export type DocumentKey =
  | "menu"
  | "ingredients"
  | "suppliers"
  | "purchases"
  | "stock"
  | "production"
  | "sales"
  | "waste"
  | "returns"
  | "incidents";

export type AgentStatus = "idle" | "active" | "complete" | "error";

export interface DocumentRecord {
  id: string;
  date: string;
  summary: string;
  [key: string]: unknown;
}

export interface BusinessDocument {
  key: DocumentKey;
  label: string;
  description: string;
  records: DocumentRecord[];
}

export interface Dataset {
  scenario: ScenarioKey;
  scenarioLabel: string;
  dateRange: { from: string; to: string };
  documents: BusinessDocument[];
  metrics: {
    revenue: number;
    procurement: number;
    waste: number;
    exposure: number;
    revenueDelta: number;
    procurementDelta: number;
    wasteDelta: number;
  };
}

export interface AgentCard {
  name: string;
  shortName: string;
  role: string;
  accent: "blue" | "amber" | "green";
  status: AgentStatus;
  line: string;
  checks: string[];
}

export type FindingClassification = "confirmed" | "inference" | "possible" | "unknown";

export interface CalculationEvidence {
  label: string;
  value: number;
  unit: string;
  sourceIds: string[];
  method: string;
  ingredient?: string;
  changePercent?: number;
}

export interface InvestigationFinding {
  agentName: string;
  classification: FindingClassification;
  summary: string;
  evidence: string[];
  sourceIds: string[];
  financialImpact: CalculationEvidence[];
  possibleCauses: string[];
  recommendations: string[];
  unresolvedQuestions: string[];
}

export interface InvestigationProblem {
  title: string;
  classification: FindingClassification;
  whatHappened: string;
  sourceIds: string[];
  financialImpact: CalculationEvidence[];
  possibleCauses: string[];
  supportingEvidence: string[];
  recommendedActions: string[];
  unresolvedQuestions: string[];
}

export interface InvestigationReport {
  status: "complete" | "incomplete";
  incompleteReason?: string;
  executiveSummary: string;
  identifiedProblems: string[];
  financialImpact: CalculationEvidence[];
  supportingEvidence: string[];
  possibleCauses: string[];
  evidenceConfidence: string;
  recommendedActions: string[];
  unresolvedQuestions: string[];
  problems: InvestigationProblem[];
  findings: InvestigationFinding[];
}

export type InvestigationEventType =
  | "investigation.started"
  | "agent.started"
  | "record.retrieved"
  | "finding.created"
  | "question.sent"
  | "answer.received"
  | "conclusion.revised"
  | "agent.completed"
  | "agent.error"
  | "inference.retrying"
  | "report.ready"
  | "investigation.completed"
  | "investigation.incomplete"
  | "investigation.error";

export interface InvestigationEvent {
  id: string;
  type: InvestigationEventType;
  occurredAt: string;
  agent?: string;
  status?: AgentStatus;
  message: string;
  sourceIds?: string[];
  finding?: InvestigationFinding;
  report?: InvestigationReport;
  details?: Record<string, unknown>;
}
