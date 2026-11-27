import { useEffect, useMemo, useRef, useState } from "react";
import { calculateDatasetMetrics } from "./calculations";
import { createDataset, documentByKey, randomScenario, scenarioOptions } from "./data";
import type { AgentCard, BusinessDocument, Dataset, DocumentKey, DocumentRecord, InvestigationEvent, InvestigationReport, ScenarioKey, View } from "./types";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 1 });
const RESTAURANT_NAME = "Meekay Shawarma & Grills";

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
    nodes: <><circle cx="5" cy="12" r="2.5" /><circle cx="19" cy="5" r="2.5" /><circle cx="19" cy="19" r="2.5" /><path d="m7.3 10.7 9.4-4.4M7.3 13.3l9.4 4.4" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    refresh: <><path d="M20 11a8.1 8.1 0 0 0-14.8-3L3 11" /><path d="M3 5v6h6M4 13a8.1 8.1 0 0 0 14.8 3L21 13" /><path d="M21 19v-6h-6" /></>,
    play: <path d="m8 5 11 7-11 7z" />,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    alert: <><path d="M10.3 3.7 2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    external: <><path d="M14 3h7v7M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

const AGENT_PROFILES: Record<string, { displayName: string; role: string; description: string; accent: "blue" | "amber" | "green"; avatar: string }> = {
  "Procurement Intelligence": {
    displayName: "Sophie",
    role: "Procurement Investigator",
    description: "Checks your supplier prices, deliveries and purchase quantities to identify avoidable costs.",
    accent: "blue",
    avatar: "/avatars/sophie.svg",
  },
  "Stock & Production Intelligence": {
    displayName: "Alex",
    role: "Stock & Production Investigator",
    description: "Checks how your business uses ingredients and investigates waste, spoilage and missing stock.",
    accent: "amber",
    avatar: "/avatars/alex.svg",
  },
  "Sales & Financial Intelligence": {
    displayName: "Adam",
    role: "Sales & Finance Investigator",
    description: "Reviews your sales, revenue and product margins to identify financial discrepancies.",
    accent: "green",
    avatar: "/avatars/adam.svg",
  },
};

const initialAgents: AgentCard[] = Object.entries(AGENT_PROFILES).map(([name, profile]) => ({
  name,
  shortName: profile.displayName,
  role: profile.role,
  accent: profile.accent,
  status: "idle",
  line: "Ready to review the active records",
  checks: [],
}));

type InvestigationStatus = "idle" | "starting" | "running" | "completed" | "incomplete" | "error";
type RuntimeMode = "unknown" | "live-ai" | "offline-demo";

function agentProfile(agentName: string) {
  return AGENT_PROFILES[agentName] ?? { displayName: agentName, role: "AI Investigator", description: "Reviews the active business records.", accent: "blue" as const, avatar: "/avatars/sophie.svg" };
}

function displayMessage(message: string): string {
  return Object.entries(AGENT_PROFILES).reduce((result, [internalName, profile]) => result.split(internalName).join(profile.displayName), message);
}

function formatCell(value: unknown): string {
  if (typeof value === "number") return value.toLocaleString("en-NG");
  if (typeof value === "object" && value !== null) return JSON.stringify(value);
  return String(value ?? "—");
}

function statusLabel(agent: AgentCard, activity: InvestigationEvent[]): string {
  const latest = [...activity].reverse().find((event) => event.agent === agent.name);
  if (latest?.type === "inference.retrying") return "Retrying AI request";
  if (latest?.type === "question.sent") return "Cross-checking findings";
  if (latest?.type === "agent.completed" || agent.status === "complete") return "Complete";
  if (latest?.type === "agent.error" || agent.status === "error") return "Needs attention";
  if (agent.status === "active") return "Investigating";
  return "Ready";
}

function formatImpactValue(value: number, unit: string): string {
  return unit === "NGN" ? naira.format(value) : `${number.format(value)} ${unit}`;
}

function App() {
  const [view, setView] = useState<View>("overview");
  const [dataset, setDataset] = useState<Dataset>(() => createDataset("combined"));
  const [selectedDoc, setSelectedDoc] = useState<DocumentKey>("purchases");
  const [selectedRecordId, setSelectedRecordId] = useState<string>("PO-1110");
  const [query, setQuery] = useState("");
  const [agents, setAgents] = useState(initialAgents);
  const [activity, setActivity] = useState<InvestigationEvent[]>([]);
  const [investigationReport, setInvestigationReport] = useState<InvestigationReport | null>(null);
  const [investigationReportDate, setInvestigationReportDate] = useState<string | null>(null);
  const [investigationStatus, setInvestigationStatus] = useState<InvestigationStatus>("idle");
  const [investigationError, setInvestigationError] = useState("");
  const [inferenceMode, setInferenceMode] = useState("unknown");
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>("unknown");
  const eventSource = useRef<EventSource | null>(null);
  const [toast, setToast] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editedJson, setEditedJson] = useState("");
  const [simulationReady, setSimulationReady] = useState(false);
  const investigationInFlight = useRef(false);
  const investigationRequest = useRef(0);

  useEffect(() => {
    let mounted = true;
    fetch("/api/health")
      .then((response) => response.json() as Promise<{ mode?: string }>)
      .then((body) => {
        if (!mounted) return;
        setRuntimeMode(body.mode === "offline-demo" ? "offline-demo" : body.mode === "live-ai" ? "live-ai" : "unknown");
      })
      .catch(() => {
        if (mounted) setRuntimeMode("unknown");
      });
    return () => { mounted = false; };
  }, []);

  const currentDocument = documentByKey(dataset.documents, selectedDoc) ?? dataset.documents[0];
  const selectedRecord = currentDocument.records.find((record) => record.id === selectedRecordId) ?? currentDocument.records[0];

  const visibleRecords = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return currentDocument.records;
    return currentDocument.records.filter((record) => JSON.stringify(record).toLowerCase().includes(term));
  }, [currentDocument, query]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }

  function setScenario(scenario: ScenarioKey, announceReady = false) {
    invalidateInvestigation();
    const next = createDataset(scenario);
    setDataset(next);
    setSelectedDoc("purchases");
    setSelectedRecordId(next.documents.find((document) => document.key === "purchases")?.records[0]?.id ?? "");
    setSimulationReady(announceReady);
    showToast(`${next.scenarioLabel} loaded`);
  }

  function resetDataset() {
    invalidateInvestigation();
    setDataset(createDataset("baseline"));
    setSelectedDoc("purchases");
    setSelectedRecordId("PO-1103");
    setSimulationReady(false);
    showToast("Dataset reset to healthy baseline");
  }

  function invalidateInvestigation() {
    investigationInFlight.current = false;
    investigationRequest.current += 1;
    eventSource.current?.close();
    eventSource.current = null;
    setAgents(initialAgents);
    setActivity([]);
    setInvestigationReport(null);
    setInvestigationReportDate(null);
    setInvestigationStatus("idle");
    setInvestigationError("");
    setInferenceMode("unknown");
  }

  function handleInvestigationEvent(event: InvestigationEvent) {
    setActivity((currentActivity) => [...currentActivity, event]);
    if (event.details?.model === "offline-mock") {
      setInferenceMode("offline mock");
      setRuntimeMode("offline-demo");
    }
    if (event.details?.model && event.details.model !== "offline-mock") {
      setInferenceMode(String(event.details.model));
      setRuntimeMode("live-ai");
    }

    if (event.type === "investigation.started") setInvestigationStatus("running");
    if (event.type === "investigation.error") {
      setInvestigationStatus("error");
      setInvestigationError(event.message);
    }
    if (event.type === "investigation.incomplete") {
      setInvestigationStatus("incomplete");
      setInvestigationError(event.message);
    }
    if (event.type === "report.ready" && event.report) {
      setInvestigationReport(event.report);
      setInvestigationReportDate(event.occurredAt);
    }
    if (event.type === "investigation.completed") setInvestigationStatus("completed");

    if (event.agent) {
      setAgents((currentAgents) => currentAgents.map((agent) => {
        if (agent.name !== event.agent) return agent;
        const nextChecks = event.type === "record.retrieved" || event.type === "finding.created" || event.type === "conclusion.revised"
          ? [...new Set([event.message, ...agent.checks])].slice(0, 3)
          : agent.checks;
        return { ...agent, status: event.status ?? agent.status, line: event.message, checks: nextChecks };
      }));
    }
  }

  async function startInvestigation() {
    if (investigationInFlight.current || investigationStatus === "starting" || investigationStatus === "running") {
      showToast("An investigation is already running");
      return;
    }
    investigationInFlight.current = true;
    const requestId = investigationRequest.current + 1;
    investigationRequest.current = requestId;
    eventSource.current?.close();
    setView("investigation");
    setAgents(initialAgents.map((agent) => ({ ...agent, status: "active", line: "Starting Mozaik runtime…" })));
    setActivity([]);
    setInvestigationReport(null);
    setInvestigationReportDate(null);
    setInvestigationError("");
    setInferenceMode("unknown");
    setSimulationReady(false);
    setInvestigationStatus("starting");

    try {
      const response = await fetch("/api/investigations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataset }) });
      const body = await response.json() as { investigationId?: string; error?: string };
      if (!response.ok || !body.investigationId) throw new Error(body.error ?? "The investigation could not start.");
      if (requestId !== investigationRequest.current) return;

      const stream = new EventSource(`/api/investigations/${body.investigationId}/events`);
      eventSource.current = stream;
      let streamCompleted = false;
      stream.onmessage = (message) => {
        if (requestId !== investigationRequest.current) {
          stream.close();
          return;
        }
        const event = JSON.parse(message.data) as InvestigationEvent;
        handleInvestigationEvent(event);
        if (event.type === "investigation.completed" || event.type === "investigation.incomplete" || event.type === "investigation.error") {
          streamCompleted = true;
          investigationInFlight.current = false;
          stream.close();
        }
      };
      stream.onerror = () => {
        if (!streamCompleted) {
          investigationInFlight.current = false;
          setInvestigationStatus("error");
          setInvestigationError("The event stream closed before the investigation completed.");
        }
        stream.close();
      };
    } catch (error) {
      if (requestId !== investigationRequest.current) return;
      investigationInFlight.current = false;
      setInvestigationStatus("error");
      setInvestigationError(error instanceof Error ? error.message : "The investigation could not start.");
    }
  }

  function resetInvestigation() {
    invalidateInvestigation();
  }

  function openEditor(record: DocumentRecord) {
    setSelectedRecordId(record.id);
    setEditedJson(JSON.stringify(record, null, 2));
    setIsEditing(true);
  }

  function saveRecord() {
    try {
      const nextRecord = JSON.parse(editedJson) as DocumentRecord;
      const nextDocuments = dataset.documents.map((document) => {
        if (document.key !== currentDocument.key) return document;
        return { ...document, records: document.records.map((record) => record.id === selectedRecordId ? nextRecord : record) };
      });
      const nextDataset = { ...dataset, documents: nextDocuments };
      invalidateInvestigation();
      setDataset({ ...nextDataset, metrics: calculateDatasetMetrics(nextDataset) });
      setIsEditing(false);
      showToast(`${selectedRecordId} saved to active dataset`);
    } catch {
      showToast("Record is not valid JSON");
    }
  }

  return <>
    <div className="app-shell">
      <aside className="side-rail">
        <div className="brand-lockup">
          <div className="brand-mark"><span /><span /><span /></div>
          <div><strong>Financial-Loss Investigator</strong><small>QSR financial intelligence</small></div>
        </div>

        <div className="workspace-switcher">
          <span className="workspace-dot" />
          <div><small>Fictional restaurant</small><strong>Meekay Shawarma &amp; Grills</strong></div>
          <Icon name="chevron" size={15} />
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          <p className="rail-label">Investigator desk</p>
          <NavItem icon="grid" label="Overview" active={view === "overview"} onClick={() => setView("overview")} />
          <NavItem icon="file" label="Business records" active={view === "records"} onClick={() => setView("records")} count={10} />
          <NavItem icon="nodes" label="Investigation" active={view === "investigation"} onClick={() => setView("investigation")} />
        </nav>

          <div className="rail-bottom">
          <div className="dataset-state"><span className="pulse-dot" /> <span>Dataset active</span><span className="dataset-count">14d</span></div>
          <div className="rail-note"><Icon name="lock" size={14} /><span>Synthetic evidence only</span></div>
          <p className="version">QSR INVESTIGATOR / DEMO</p>
        </div>
      </aside>

      <main className="main-column">
        <header className="topbar">
          <div className="breadcrumb"><span>Meekay Shawarma &amp; Grills</span><Icon name="chevron" size={14} /><strong>{view === "overview" ? "Overview" : view === "records" ? "Business records" : "Financial investigation"}</strong></div>
          <div className="topbar-actions"><span className={`environment-badge ${runtimeMode}`}><span className="pulse-dot" /> {runtimeMode === "offline-demo" ? "Offline demo mode" : runtimeMode === "live-ai" ? "Live AI mode" : "Checking AI mode"}</span><span className="powered-by">Powered by Mozaik</span><button className="icon-button" aria-label="Open help"><span>?</span></button><div className="avatar" aria-label="Owner workspace">MT</div></div>
        </header>

        <div className="page-content">
          {view === "overview" && <Overview dataset={dataset} onInvestigate={startInvestigation} onNavigate={setView} />}
          {view === "records" && <RecordsView dataset={dataset} selectedDoc={selectedDoc} selectedRecord={selectedRecord} visibleRecords={visibleRecords} query={query} isEditing={isEditing} editedJson={editedJson} simulationReady={simulationReady} onQuery={setQuery} onSelectDoc={(key) => { setSelectedDoc(key); setQuery(""); }} onSelectRecord={setSelectedRecordId} onEdit={openEditor} onCloseEditor={() => setIsEditing(false)} onChangeJson={setEditedJson} onSaveRecord={saveRecord} onSimulate={() => setScenario(randomScenario(dataset.scenario), true)} onReset={resetDataset} onScenario={setScenario} onStartInvestigation={startInvestigation} />}
          {view === "investigation" && <InvestigationView dataset={dataset} agents={agents} activity={activity} status={investigationStatus} error={investigationError} inferenceMode={inferenceMode} runtimeMode={runtimeMode} report={investigationReport} reportDate={investigationReportDate} onBack={() => setView("overview")} onStart={startInvestigation} onReset={resetInvestigation} />}
        </div>
      </main>
      {toast && <div className="toast" role="status"><Icon name="check" size={16} /> {toast}</div>}
    </div>
    {view === "investigation" && investigationReport && <PrintableReport dataset={dataset} report={investigationReport} reportDate={investigationReportDate} inferenceMode={inferenceMode} />}
  </>;
}

function NavItem({ icon, label, count, active, onClick }: { icon: string; label: string; count?: number; active?: boolean; onClick: () => void }) {
  return <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}><Icon name={icon} size={17} /><span>{label}</span>{count && <em>{count}</em>}</button>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>{action && <div className="header-action">{action}</div>}</div>;
}

function MetricCard({ label, value, delta, helper, accent, icon, deltaTone = "neutral" }: { label: string; value: string; delta: string; helper: string; accent: string; icon: string; deltaTone?: "positive" | "negative" | "neutral" }) {
  return <div className={`metric-card ${accent}`}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon name={icon} size={15} /></span></div><strong>{value}</strong><div className="metric-bottom"><span className={`delta ${deltaTone}`}>{delta}</span><span>{helper}</span></div></div>;
}

function Overview({ dataset, onInvestigate, onNavigate }: { dataset: Dataset; onInvestigate: () => void; onNavigate: (view: View) => void }) {
  const dailySeries = buildDailySeries(dataset);
  const maxChartValue = Math.max(100_000, Math.ceil(Math.max(...dailySeries.flatMap((point) => [point.revenue, point.procurement]), 0) / 50_000) * 50_000);
  const yAxisLabels = [maxChartValue, Math.round(maxChartValue * 2 / 3), Math.round(maxChartValue / 3), 0];
  return <>
    <PageHeader eyebrow="QSR / fictional business / synthetic records" title="Stay one step ahead." description="Protect your profits from theft, waste and mismanagement. Let Sophie, Alex and Adam review your purchases, stock and sales to uncover financial discrepancies, explain their possible causes and recommend what to do next." action={<button className="primary-button" onClick={onInvestigate}><Icon name="play" size={16} /> Start investigation</button>} />

    <section className="case-strip"><div className="case-strip-copy"><span className="case-kicker"><span className="signal-dot" /> Demo scenario</span><h2>{dataset.scenarioLabel}</h2><p>Meekay Shawarma &amp; Grills <span className="sep">/</span> {dataset.dateRange.from} — {dataset.dateRange.to} <span className="sep">/</span> 14 days</p></div><div className="case-strip-status"><strong>Fictional restaurant</strong><span>Synthetic business records for demonstration</span><small className="mozaik-attribution">Powered by Mozaik</small></div></section>

    <div className="section-heading"><div><p className="eyebrow">Financial overview</p><h2>Financial overview</h2></div><button className="text-button" onClick={() => onNavigate("records")}>View business records <Icon name="arrow" size={15} /></button></div>
    <section className="metric-grid">
      <MetricCard label="Recorded revenue" value={naira.format(dataset.metrics.revenue)} delta={`${dataset.metrics.revenueDelta > 0 ? "+" : ""}${dataset.metrics.revenueDelta}%`} helper="last 7 vs first 7 days" accent="blue" icon="arrow" deltaTone={dataset.metrics.revenueDelta >= 0 ? "positive" : "negative"} />
      <MetricCard label="Purchase costs" value={naira.format(dataset.metrics.procurement)} delta={`${dataset.metrics.procurementDelta > 0 ? "+" : ""}${dataset.metrics.procurementDelta}%`} helper="last 7 vs first 7 days" accent="slate" icon="file" />
      <MetricCard label="Recorded waste cost" value={naira.format(dataset.metrics.waste)} delta={`${dataset.metrics.wasteDelta > 0 ? "+" : ""}${dataset.metrics.wasteDelta}%`} helper="last 7 vs first 7 days" accent="amber" icon="alert" />
      <MetricCard label="Unexplained stock value" value={naira.format(dataset.metrics.exposure)} delta={dataset.metrics.exposure ? "review" : "clear"} helper="not a confirmed loss" accent="red" icon="search" />
    </section>

    <section className="overview-grid">
      <div className="panel trend-panel"><div className="panel-heading"><div><p className="eyebrow">14-day record history</p><h3>Revenue against purchase costs</h3></div><span className="legend"><i className="legend-blue" /> Revenue <i className="legend-amber" /> Purchase costs</span></div><div className="chart-wrap"><div className="y-axis">{yAxisLabels.map((label) => <span key={label}>{formatCompactNaira(label)}</span>)}</div><div className="chart"><div className="chart-grid"><i /><i /><i /><i /></div><svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-labelledby="trend-title trend-desc"><title id="trend-title">Daily revenue and purchase costs</title><desc id="trend-desc">Daily values calculated from the active synthetic sales and purchase records.</desc><path className="chart-area" d={`${seriesPath(dailySeries.map((point) => point.revenue), maxChartValue)} L600 180 L0 180Z`} /><path className="chart-line blue-line" d={seriesPath(dailySeries.map((point) => point.revenue), maxChartValue)} /><path className="chart-line amber-line" d={seriesPath(dailySeries.map((point) => point.procurement), maxChartValue)} /></svg><div className="x-axis">{[dailySeries[0], dailySeries[Math.floor(dailySeries.length / 2)], dailySeries[dailySeries.length - 1]].filter(Boolean).map((point) => <span key={point!.date}>{point!.label}</span>)}</div></div></div><p className="chart-caption"><span className="caption-marker" /> Calculated from active synthetic records <button className="info-link" onClick={() => onNavigate("records")}>View business records</button></p></div>
      <TeamPanel />
    </section>

    <section className="bottom-callout"><div className="callout-icon"><Icon name="nodes" size={20} /></div><div><strong>Ready to examine the records?</strong><p>Start the investigation and watch the three AI specialists cross-check the case.</p></div><button className="secondary-button" onClick={onInvestigate}>Start investigation <Icon name="arrow" size={15} /></button></section>
  </>;
}

function formatCompactNaira(value: number): string {
  if (value >= 1_000_000) return `₦${Math.round(value / 100_000) / 10}m`;
  if (value >= 1_000) return `₦${Math.round(value / 1_000)}k`;
  return `₦${Math.round(value)}`;
}

function buildDailySeries(dataset: Dataset): { date: string; label: string; revenue: number; procurement: number }[] {
  const dates: string[] = [];
  const cursor = new Date(`${dataset.dateRange.from}T00:00:00Z`);
  const end = new Date(`${dataset.dateRange.to}T00:00:00Z`);
  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const sales = dataset.documents.find((document) => document.key === "sales")?.records ?? [];
  const purchases = dataset.documents.find((document) => document.key === "purchases")?.records ?? [];
  return dates.map((date) => ({
    date,
    label: new Date(`${date}T00:00:00Z`).toLocaleDateString("en-NG", { day: "2-digit", month: "short", timeZone: "UTC" }),
    revenue: sales.filter((record) => record.date === date).reduce((sum, record) => sum + (typeof record.netRevenue === "number" ? record.netRevenue : 0), 0),
    procurement: purchases.filter((record) => record.date === date).reduce((sum, record) => sum + (typeof record.receivedQty === "number" ? record.receivedQty : 0) * (typeof record.unitCost === "number" ? record.unitCost : 0), 0),
  }));
}

function seriesPath(values: number[], max: number): string {
  if (values.length === 0) return "M0 180";
  return values.map((value, index) => {
    const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 600;
    const y = 166 - (Math.min(value, max) / max) * 146;
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");
}

function AgentAvatar({ agentName, size = "medium" }: { agentName: string; size?: "small" | "medium" | "large" }) {
  const profile = agentProfile(agentName);
  return <img className={`agent-avatar-image ${size}`} src={profile.avatar} alt={`${profile.displayName}, AI ${profile.role}`} />;
}

function TeamPanel() {
  return <div className="panel team-panel"><div className="panel-heading"><div><p className="eyebrow">Your AI investigators</p><h3>Meet your investigation team</h3></div><span className="mini-status"><span className="pulse-dot" /> ready</span></div><p className="team-intro">Three AI specialists. One goal: protect your profits.</p><div className="team-list">{Object.keys(AGENT_PROFILES).map((agentName) => { const profile = agentProfile(agentName); return <div className="team-member" key={agentName}><AgentAvatar agentName={agentName} /><div><strong>{profile.displayName}</strong><span>{profile.role}</span><small>{profile.description}</small></div></div>; })}</div><div className="team-footer"><Icon name="lock" size={14} /> Sophie, Alex and Adam are AI investigators reviewing synthetic records.</div></div>;
}

function RecordsView({ dataset, selectedDoc, selectedRecord, visibleRecords, query, isEditing, editedJson, simulationReady, onQuery, onSelectDoc, onSelectRecord, onEdit, onCloseEditor, onChangeJson, onSaveRecord, onSimulate, onReset, onScenario, onStartInvestigation }: { dataset: Dataset; selectedDoc: DocumentKey; selectedRecord: DocumentRecord; visibleRecords: DocumentRecord[]; query: string; isEditing: boolean; editedJson: string; simulationReady: boolean; onQuery: (value: string) => void; onSelectDoc: (key: DocumentKey) => void; onSelectRecord: (id: string) => void; onEdit: (record: DocumentRecord) => void; onCloseEditor: () => void; onChangeJson: (value: string) => void; onSaveRecord: () => void; onSimulate: () => void; onReset: () => void; onScenario: (scenario: ScenarioKey) => void; onStartInvestigation: () => void }) {
  const tableKeys = selectedDoc === "menu" ? ["id", "product", "price", "recipe"] : Object.keys(visibleRecords[0] ?? {}).filter((key) => key !== "id" && key !== "summary").slice(0, 4);
  return <>
    <PageHeader eyebrow="Business documents / 10 record types" title="Business records" description="Explore the restaurant's business records, simulate different financial problems or edit individual records to test how your AI investigators respond." action={<div className="header-actions"><button className="secondary-button" onClick={onReset}><Icon name="refresh" size={15} /> Reset records</button><button className="primary-button" onClick={onSimulate}><Icon name="play" size={15} /> Simulate scenario</button></div>} />
    <section className="records-toolbar"><div className="scenario-control"><label htmlFor="scenario">Demo scenario</label><select id="scenario" value={dataset.scenario} onChange={(event) => onScenario(event.target.value as ScenarioKey)}>{scenarioOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}</select></div><div className="records-toolbar-note"><span className="signal-dot" /> {dataset.documents.reduce((sum, document) => sum + document.records.length, 0)} synthetic records loaded</div></section>
    {simulationReady && <section className="simulation-success" role="status"><span className="success-icon"><Icon name="check" size={17} /></span><div><strong>New business records are ready.</strong><p>Sophie, Alex and Adam can now review the updated records.</p></div><button className="primary-button" onClick={onStartInvestigation}>Start investigation <Icon name="arrow" size={15} /></button></section>}
    <div className="records-layout"><aside className="document-index"><div className="document-index-heading"><span>Record types</span><span>10</span></div>{dataset.documents.map((document) => <button key={document.key} className={`document-item ${selectedDoc === document.key ? "selected" : ""}`} onClick={() => onSelectDoc(document.key)}><span className="document-icon"><Icon name={document.key === "incidents" ? "alert" : document.key === "sales" ? "arrow" : "file"} size={15} /></span><span><strong>{document.label}</strong><small>{document.records.length} records</small></span><Icon name="chevron" size={14} /></button>)}<div className="index-footer"><Icon name="lock" size={14} /><span>Fictional records only</span></div></aside><section className="records-table-panel"><div className="table-panel-head"><div><p className="eyebrow">{selectedDoc}</p><h2>{currentLabel(dataset.documents, selectedDoc)}</h2><p>{currentDescription(dataset.documents, selectedDoc)}</p></div><div className="search-control"><Icon name="search" size={15} /><input aria-label="Search records" placeholder="Search records" value={query} onChange={(event) => onQuery(event.target.value)} /></div></div><div className="table-scroll"><table><thead><tr><th>Record ID</th><th>Summary</th>{tableKeys.map((key) => <th key={key}>{key.replace(/[A-Z]/g, (letter) => ` ${letter}`).replace(/^./, (letter) => letter.toUpperCase())}</th>)}<th aria-label="Actions" /></tr></thead><tbody>{visibleRecords.map((record) => <tr key={record.id} className={selectedRecord.id === record.id ? "active-row" : ""} onClick={() => onSelectRecord(record.id)}><td><span className="source-id">{record.id}</span></td><td><strong>{record.summary}</strong><small>{record.date}</small></td>{tableKeys.map((key) => <td key={key}>{formatCell(record[key])}</td>)}<td><button className="row-edit" aria-label={`Edit ${record.id}`} onClick={(event) => { event.stopPropagation(); onEdit(record); }}><Icon name="edit" size={15} /></button></td></tr>)}</tbody></table>{visibleRecords.length === 0 && <div className="empty-table">No records match “{query}”.</div>}</div><div className="table-footer"><span>Showing {visibleRecords.length} of {currentDocumentCount(dataset.documents, selectedDoc)} records</span><span><Icon name="edit" size={14} /> Click a row to inspect</span></div></section></div>
    {selectedRecord && !isEditing && <section className="record-inspector"><div><p className="eyebrow">Selected record / {selectedRecord.id}</p><h2>{selectedRecord.summary}</h2><p>This synthetic record is shown exactly as it exists in the active dataset. Its ID can be traced from findings in the investigation.</p></div><div className="inspector-meta"><span className="confidence-badge"><span className="signal-dot" /> Selected record</span><button className="secondary-button" onClick={() => onEdit(selectedRecord)}><Icon name="edit" size={15} /> Edit record</button></div></section>}
    {isEditing && <div className="editor-backdrop" role="presentation"><section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title"><div className="editor-head"><div><p className="eyebrow">Record edit</p><h2 id="editor-title">{selectedRecord.id}</h2></div><button className="icon-button" onClick={onCloseEditor} aria-label="Close editor"><Icon name="close" size={18} /></button></div><p className="editor-copy">Edit the record directly. The active dataset updates when you save.</p><textarea aria-label={`Edit ${selectedRecord.id} record JSON`} value={editedJson} onChange={(event) => onChangeJson(event.target.value)} spellCheck={false} /><div className="editor-actions"><button className="text-button" onClick={onCloseEditor}>Cancel</button><button className="primary-button" onClick={onSaveRecord}><Icon name="check" size={15} /> Save record</button></div></section></div>}
  </>;
}

function currentLabel(documents: BusinessDocument[], key: DocumentKey) { return documentByKey(documents, key)?.label ?? "Records"; }
function currentDescription(documents: BusinessDocument[], key: DocumentKey) { return documentByKey(documents, key)?.description ?? ""; }
function currentDocumentCount(documents: BusinessDocument[], key: DocumentKey) { return documentByKey(documents, key)?.records.length ?? 0; }

function InvestigationView({ dataset, agents, activity, status, error, inferenceMode, runtimeMode, report, reportDate, onBack, onStart, onReset }: { dataset: Dataset; agents: AgentCard[]; activity: InvestigationEvent[]; status: InvestigationStatus; error: string; inferenceMode: string; runtimeMode: RuntimeMode; report: InvestigationReport | null; reportDate: string | null; onBack: () => void; onStart: () => void; onReset: () => void }) {
  const isRunning = status === "starting" || status === "running";
  const activityEvents = activity.filter(isSubstantiveEvent);
  const modeLabel = runtimeMode === "offline-demo" ? "Offline demo mode" : runtimeMode === "live-ai" ? "Live AI mode" : "AI mode";
  const noticeTitle = error
    ? status === "incomplete" ? "Investigation incomplete" : "The AI service needs attention"
    : status === "idle" ? `Ready for ${modeLabel.toLowerCase()}`
      : status === "completed" ? `${modeLabel} complete`
        : `${modeLabel} in progress`;
  const noticeCopy = error || (status === "idle"
    ? runtimeMode === "offline-demo" ? "This run will use the real Mozaik runtime with deterministic offline responses." : "Start a run to review the active records with the configured AI provider."
    : `Inference: ${inferenceMode === "unknown" ? "connecting" : inferenceMode}. Meaningful findings and peer-review events appear below as they arrive.`);
  return <>
    <PageHeader eyebrow={`Financial investigation / ${status === "idle" ? "ready" : status}`} title="Financial investigation" description="Sophie, Alex and Adam work together to review your business records, share their discoveries and cross-check each other's findings." action={<div className="header-actions"><button className="secondary-button" onClick={onBack}><Icon name="arrow" size={15} /> Back to overview</button>{status === "completed" || status === "incomplete" || status === "error" ? <button className="primary-button" onClick={onStart}><Icon name="refresh" size={15} /> Run again</button> : status === "idle" ? <button className="primary-button" onClick={onStart}><Icon name="play" size={15} /> Start investigation</button> : null}</div>} />
    <div className={`preview-notice ${error ? "error-notice" : ""}`}><span className="notice-icon"><Icon name={error ? "alert" : "nodes"} size={16} /></span><div><strong>{noticeTitle}</strong><p>{noticeCopy}</p></div><span className="notice-tag">{error ? status === "incomplete" ? "INCOMPLETE" : "NEEDS ATTENTION" : runtimeMode === "offline-demo" ? "OFFLINE DEMO" : runtimeMode === "live-ai" ? "LIVE AI" : "AI MODE"}</span></div>
    <section className="investigator-grid">{agents.map((agent) => <AgentCardView key={agent.name} agent={agent} activity={activity} />)}</section>
    <CollaborationMap agents={agents} activity={activity} status={status} />
    <section className={`investigation-main-grid ${report ? "has-report" : ""}`}><div className="panel activity-panel"><div className="panel-heading"><div><p className="eyebrow">Investigation activity</p><h2>Live agent collaboration</h2></div><span className="live-badge"><span className="pulse-dot" /> {isRunning ? "streaming" : status === "completed" ? "complete" : status === "incomplete" ? "incomplete" : status === "error" ? "needs attention" : "ready"}</span></div><div className="activity-list" aria-live={isRunning ? "polite" : "off"}>{activityEvents.length === 0 && <div className="investigation-empty"><Icon name="nodes" size={18} /><p>{status === "idle" ? "Start an investigation to see discoveries and peer review here." : "The investigators are reviewing the records. Substantive findings will appear here."}</p></div>}{activityEvents.map((item) => <ActivityItem item={item} key={item.id} />)}</div><div className="activity-footer"><Icon name="lock" size={14} /> Record IDs in this feed point to the active synthetic dataset.</div></div><ReportPreview dataset={dataset} report={report} reportDate={reportDate} inferenceMode={inferenceMode} status={status} onStart={onStart} onReset={onReset} /></section>
  </>;
}

function isSubstantiveEvent(event: InvestigationEvent): boolean {
  return ["finding.created", "question.sent", "answer.received", "conclusion.revised", "report.ready", "investigation.completed", "investigation.incomplete", "investigation.error", "agent.error"].includes(event.type);
}

function ActivityItem({ item }: { item: InvestigationEvent }) {
  const receiver = item.agent ? agentProfile(item.agent).displayName : "Mozaik runtime";
  const senderValue = item.details?.fromAgent;
  const sender = typeof senderValue === "string" ? agentProfile(senderValue).displayName : "";
  return <div className="activity-item"><div className={`activity-avatar ${activityTone(item)}`}>{item.agent ? <AgentAvatar agentName={item.agent} size="small" /> : <Icon name="nodes" size={13} />}</div><div className="activity-body"><div className="activity-meta"><strong>{receiver}</strong>{sender && <span className="activity-context">reviewing {sender}'s evidence</span>}<time>{formatEventTime(item.occurredAt)}</time></div><p>{displayMessage(item.message)}{item.sourceIds?.length ? <span className="event-sources"> · {item.sourceIds.join(", ")}</span> : null}</p></div></div>;
}

function formatEventTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function activityTone(event: InvestigationEvent): string {
  if (event.type === "agent.error" || event.type === "investigation.error" || event.type === "investigation.incomplete") return "red";
  if (event.type === "inference.retrying") return "amber";
  if (event.type === "question.sent" || event.type === "conclusion.revised") return "amber";
  if (event.type === "report.ready" || event.type === "investigation.completed") return "green";
  if (!event.agent) return "neutral";
  if (event.agent.startsWith("Procurement")) return "blue";
  if (event.agent.startsWith("Stock")) return "amber";
  return "green";
}

function AgentCardView({ agent, activity }: { agent: AgentCard; activity: InvestigationEvent[] }) {
  const profile = agentProfile(agent.name);
  const latestFinding = [...activity].reverse().find((event) => event.agent === agent.name && (event.type === "finding.created" || event.type === "conclusion.revised"));
  return <article className={`agent-card ${agent.accent}`}><div className="agent-card-head"><div className={`agent-avatar-shell ${agent.status} ${agent.accent}`}><AgentAvatar agentName={agent.name} size="medium" /></div><div><span className="agent-role">{profile.role}</span><h2>{profile.displayName}</h2><small className="agent-ai-label">AI investigator</small></div><span className={`agent-status ${agent.status}`}><i /> {statusLabel(agent, activity)}</span></div><p className="agent-line"><span>{latestFinding ? "Latest finding" : "Current activity"}</span>{displayMessage(latestFinding?.message ?? agent.line)}</p><div className="agent-checks">{agent.checks.slice(0, 2).map((check) => <div key={check}><Icon name="check" size={14} /> <span>{displayMessage(check)}</span></div>)}</div></article>;
}

function ReportPreview({ dataset, report, reportDate, inferenceMode, status, onStart, onReset }: { dataset: Dataset; report: InvestigationReport | null; reportDate: string | null; inferenceMode: string; status: InvestigationStatus; onStart: () => void; onReset: () => void }) {
  if (!report) {
    return <div className="panel report-panel report-empty"><div className="panel-heading"><div><p className="eyebrow">Investigation report</p><h2>Investigation report</h2></div><span className="report-status">{status === "error" ? "Needs attention" : status === "incomplete" ? "Incomplete" : status === "idle" ? "Not started" : "In progress"}</span></div><div className="report-wait"><span className="summary-mark"><Icon name={status === "error" || status === "incomplete" ? "alert" : "clock"} size={18} /></span><div><strong>{status === "error" ? "The run did not produce a complete report." : status === "incomplete" ? "The available findings are incomplete." : "Your report will explain the financial problems found, their possible causes, supporting records and recommended actions."}</strong><p>{status === "idle" ? "Start an investigation using the current dataset." : "Financial amounts come from deterministic calculations, not model arithmetic."}</p></div></div><div className="report-footer"><span><Icon name="file" size={14} /> {dataset.documents.length} record types available</span>{status === "idle" ? <button className="text-button" onClick={onStart}>Start investigation <Icon name="arrow" size={15} /></button> : status === "error" ? <button className="text-button" onClick={onReset}>Clear investigation <Icon name="refresh" size={15} /></button> : null}</div></div>;
  }

  return <div className="panel report-panel report-screen"><div className="panel-heading"><div><p className="eyebrow">Investigation report</p><h2>Investigation report</h2></div><div className="report-heading-actions"><span className="report-status">{report.status === "incomplete" ? "Incomplete — retry" : "Source-linked"}</span><button className="secondary-button report-export-button" type="button" onClick={() => window.print()}><Icon name="file" size={15} /> Export report</button></div></div><div className="report-summary"><span className="summary-mark"><Icon name={report.status === "incomplete" || !report.identifiedProblems[0]?.startsWith("No confirmed") ? "alert" : "check"} size={18} /></span><div><strong>{report.executiveSummary}</strong><p>{report.status === "incomplete" ? `${report.evidenceConfidence} Available findings are preserved; run again to complete the review.` : report.evidenceConfidence}</p></div></div><ReportContributors findings={report.findings} /><div className="report-sections">{report.problems.length > 0 ? <div className="problem-list">{report.problems.map((problem) => <ReportProblem problem={problem} key={problem.title} />)}</div> : <ReportQuestion title="What happened?" items={report.identifiedProblems} tone="confirmed" />}</div><div className="report-footer"><span><Icon name="file" size={14} /> {report.problems.length} consolidated problems · record IDs included</span><button className="text-button" onClick={onStart}>Run again <Icon name="refresh" size={15} /></button></div></div>;
}

function formatReportDate(value: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleDateString("en-NG", { day: "2-digit", month: "long", year: "numeric" });
}

function classificationLabel(classification: InvestigationReport["problems"][number]["classification"]): string {
  if (classification === "possible") return "Possible financial exposure";
  if (classification === "inference") return "Measured discrepancy";
  if (classification === "unknown") return "Unknown / unresolved";
  return "Source-backed finding";
}

function PrintableReport({ dataset, report, reportDate, inferenceMode }: { dataset: Dataset; report: InvestigationReport; reportDate: string | null; inferenceMode: string }) {
  const contributors = [...new Map(report.findings.map((finding) => [finding.agentName, finding])).values()];
  const statusLabel = report.status === "incomplete" ? "Incomplete — available findings only" : "Complete";
  return <article className={`print-report ${report.status}`}>
    <header className="print-report-header">
      <div><p className="print-report-kicker">QSR Financial-Loss Investigator</p><p className="print-report-subtitle">Source-linked financial investigation report</p></div>
      <p className="print-report-generated">Investigation date<br /><strong>{formatReportDate(reportDate)}</strong></p>
      <h1>{RESTAURANT_NAME}</h1>
      <p className="print-report-period">{dataset.scenarioLabel} · reviewed {dataset.dateRange.from} to {dataset.dateRange.to}</p>
    </header>

    <section className="print-report-meta" aria-label="Investigation details">
      <div><span>Restaurant</span><strong>{RESTAURANT_NAME}</strong></div>
      <div><span>Reviewed period</span><strong>{dataset.dateRange.from} — {dataset.dateRange.to}</strong></div>
      <div><span>Investigation status</span><strong>{statusLabel}</strong></div>
      <div><span>Inference mode</span><strong>{inferenceMode === "unknown" ? "Not recorded" : inferenceMode}</strong></div>
    </section>

    {report.status === "incomplete" && <section className="print-report-alert"><strong>This report is incomplete.</strong><p>{report.incompleteReason ?? "The investigation did not finish successfully. Available findings are preserved; run the investigation again before relying on this report."}</p></section>}

    <PrintSection title="Executive summary">
      <p className="print-lede">{report.executiveSummary}</p>
      <p><strong>Evidence confidence:</strong> {report.evidenceConfidence}</p>
    </PrintSection>

    <PrintSection title="Financial summary">
      <div className="print-summary-grid">
        <PrintMetric label="Recorded revenue" value={naira.format(dataset.metrics.revenue)} />
        <PrintMetric label="Purchase costs" value={naira.format(dataset.metrics.procurement)} />
        <PrintMetric label="Documented waste cost" value={naira.format(dataset.metrics.waste)} />
        <PrintMetric label="Unexplained stock value" value={naira.format(dataset.metrics.exposure)} note="Not a confirmed loss" />
      </div>
      <p className="print-note">These summary values are read from the active dataset's existing deterministic calculations. No additional inference or calculation is performed during export.</p>
    </PrintSection>

    {report.financialImpact.length > 0 && <PrintSection title="Calculated impacts">
      <div className="print-impact-table">{report.financialImpact.map((impact) => <div className="print-impact-row" key={`${impact.label}-${impact.value}-${impact.unit}`}><div><strong>{impact.label}</strong><span>{impact.method}</span><small>Source records: {impact.sourceIds.join(", ") || "not available"}</small></div><strong>{formatImpactValue(impact.value, impact.unit)}</strong></div>)}</div>
    </PrintSection>}

    <PrintSection title="Detailed findings">
      {report.problems.length > 0 ? report.problems.map((problem) => <PrintableProblem problem={problem} key={problem.title} />) : <PrintList title="What happened?" items={report.identifiedProblems} />}
    </PrintSection>

    <PrintSection title="Investigator attribution">
      {contributors.length > 0 ? <div className="print-team-list">{contributors.map((finding) => <div className="print-team-member" key={finding.agentName}><strong>{agentProfile(finding.agentName).displayName}</strong><span>{agentProfile(finding.agentName).role} · AI investigator</span><p>{finding.summary}</p><small>Source records: {finding.sourceIds.join(", ") || "not available"}</small></div>)}</div> : <p>No final investigator findings were preserved in this report.</p>}
      <p className="print-attribution">Investigation team: Sophie, Alex and Adam, operating through the Mozaik runtime.</p>
    </PrintSection>

    <footer className="print-report-footer">
      <p><strong>Synthetic data:</strong> This report is based on fictional business records for demonstration. It is not a statement about a real restaurant, person, employee or supplier.</p>
      <p><strong>Financial advice disclaimer:</strong> This prototype is an investigation aid, not accounting, audit, legal, employment, investment or financial advice. Verify source records, payment settlements, receiving logs, physical counts and local requirements before acting.</p>
      <p>Powered by Mozaik · Report export uses the browser's native print-to-PDF capability.</p>
    </footer>
  </article>;
}

function PrintSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="print-report-section"><h2>{title}</h2>{children}</section>;
}

function PrintMetric({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="print-metric"><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}

function PrintList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return <div className="print-list-block"><h3>{title}</h3><ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul></div>;
}

function PrintableProblem({ problem }: { problem: InvestigationReport["problems"][number] }) {
  return <article className={`print-problem ${problem.classification}`}>
    <p className={`print-classification ${problem.classification}`}>{classificationLabel(problem.classification)}</p>
    <h3>{problem.title}</h3>
    <p><strong>What happened:</strong> {problem.whatHappened}</p>
    <div className="print-list-block"><h4>Financial impact</h4>{problem.financialImpact.length > 0 ? <div className="print-impact-table">{problem.financialImpact.map((impact) => <div className="print-impact-row" key={`${problem.title}-${impact.label}-${impact.value}`}><div><strong>{impact.label}</strong><span>{impact.method}</span><small>Source records: {impact.sourceIds.join(", ") || "not available"}</small></div><strong>{formatImpactValue(impact.value, impact.unit)}</strong></div>)}</div> : <p>No separate financial amount is calculated for this finding.</p>}</div>
    <PrintList title="Possible causes" items={problem.possibleCauses} />
    <PrintList title="Supporting evidence" items={problem.supportingEvidence} />
    <PrintList title="Recommended actions" items={problem.recommendedActions} />
    <PrintList title="Unknowns" items={problem.unresolvedQuestions} />
    <p className="print-source-refs"><strong>Source record references:</strong> {problem.sourceIds.join(", ") || "not available"}</p>
  </article>;
}

function ReportContributors({ findings }: { findings: InvestigationReport["findings"] }) {
  const contributors = [...new Map(findings.map((finding) => [finding.agentName, finding])).values()];
  if (contributors.length === 0) return null;
  return <div className="report-contributors"><span>Contributors</span><div>{contributors.map((finding) => <span className="contributor" key={finding.agentName}><AgentAvatar agentName={finding.agentName} size="small" />{agentProfile(finding.agentName).displayName}</span>)}</div></div>;
}

function ReportProblem({ problem }: { problem: InvestigationReport["problems"][number] }) {
  return <article className="report-problem"><p className={`report-classification ${problem.classification}`}>{problem.classification === "inference" ? "Measured discrepancy" : problem.classification === "possible" ? "Possible exposure" : "Source-backed finding"}</p><h3>{problem.title}</h3><ReportQuestion title="What happened?" items={[problem.whatHappened]} tone="confirmed" /><div className="report-question"><h4>What did it cost?</h4>{problem.financialImpact.length > 0 ? <div className="impact-list">{problem.financialImpact.map((impact) => <div className="impact-item" key={`${problem.title}-${impact.label}-${impact.value}`}><div><strong>{impact.label}</strong><small>{impact.method} · Record IDs: {impact.sourceIds.join(", ") || "not available"}</small></div><span>{formatImpactValue(impact.value, impact.unit)}</span></div>)}</div> : <p>No separate financial amount is calculated for this finding.</p>}</div><ReportQuestion title="What could have caused it?" items={problem.possibleCauses} tone="inference" /><ReportQuestion title="What evidence supports the finding?" items={problem.supportingEvidence} tone="confirmed" /><ReportQuestion title="What should I do next?" items={problem.recommendedActions} tone="action" /><ReportQuestion title="What remains unknown?" items={problem.unresolvedQuestions} tone="inference" /><p className="problem-sources">Record IDs: {problem.sourceIds.join(", ") || "not available"}</p></article>;
}

function ReportQuestion({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (items.length === 0) return null;
  return <section className={`report-question ${tone}`}><h4>{title}</h4>{items.map((item) => <p key={item}>{item}</p>)}</section>;
}

function CollaborationMap({ agents, activity, status }: { agents: AgentCard[]; activity: InvestigationEvent[]; status: InvestigationStatus }) {
  const latestCollaboration = [...activity].reverse().find((event) => event.type === "question.sent");
  const senderValue = latestCollaboration?.details?.fromAgent;
  const sender = typeof senderValue === "string" ? senderValue : undefined;
  const receiver = latestCollaboration?.agent;
  const isRunning = status === "starting" || status === "running";
  const collaborationState = isRunning ? "live" : status === "completed" ? "complete" : status === "incomplete" || status === "error" ? "settled" : "ready";
  const collaborationStateLabel = isRunning ? "live" : status === "completed" ? "complete" : status === "incomplete" ? "incomplete" : status === "error" ? "needs attention" : "ready";
  const latestFinding = [...activity].reverse().find((event) => event.type === "finding.created" || event.type === "conclusion.revised");
  const collaborationMessage = sender && receiver
    ? `${agentProfile(sender).displayName} shared evidence with ${agentProfile(receiver).displayName}.`
    : latestCollaboration
      ? "An investigator shared evidence for peer review."
      : status === "completed" ? "Peer review is complete. The report preserves the evidence exchanged during the run." : isRunning ? "The three investigators are reviewing their assigned records independently." : "All three investigators are ready to review the active records.";
  const connectionState = (from: string, to: string) => {
    if (!isRunning || !latestCollaboration) return "";
    if (!sender || !receiver) return "active shared";
    if (sender && receiver && sender === from && receiver === to) return `active ${agentProfile(sender).accent}`;
    if (sender && receiver && sender === to && receiver === from) return `active ${agentProfile(sender).accent} reverse`;
    return "";
  };
  const signalFor = (from: string, to: string, forwardPath: string, reversePath: string) => {
    if (!isRunning || !latestCollaboration || !sender || !receiver) return null;
    const forward = sender === from && receiver === to;
    const reverse = sender === to && receiver === from;
    if (!forward && !reverse) return null;
    return <circle className={`network-signal ${agentProfile(sender).accent}`} r="1.7"><animateMotion dur="1.15s" repeatCount="1" path={forward ? forwardPath : reversePath} /></circle>;
  };
  const agentAt = (agentName: string) => {
    const agent = agents.find((item) => item.name === agentName) ?? initialAgents[0];
    const profile = agentProfile(agentName);
    const latestAgentEvent = [...activity].reverse().find((event) => event.agent === agentName);
    const nodeState = latestAgentEvent?.type === "inference.retrying" ? "retrying" : latestAgentEvent?.type === "question.sent" ? "cross-checking" : isRunning && agent.status === "active" ? "investigating" : status === "error" ? "failed" : status === "incomplete" ? "incomplete" : "settled";
    const shellState = isRunning ? agent.status : status === "error" || status === "incomplete" ? "error" : agent.status === "active" ? "complete" : agent.status;
    const nodeLabel = status === "error" ? "Needs attention" : status === "incomplete" ? "Incomplete" : statusLabel(agent, activity);
    return <div className={`collab-node ${profile.displayName.toLowerCase()} ${nodeState}`} key={agentName}><div className={`collab-avatar-shell ${shellState} ${profile.accent}`}><AgentAvatar agentName={agentName} size="large" /></div><strong>{profile.displayName}</strong><span>{nodeLabel}</span></div>;
  };
  return <section className="panel collaboration-panel" aria-labelledby="collaboration-title"><div className="panel-heading"><div><p className="eyebrow">Mozaik runtime</p><h2 id="collaboration-title">Live agent collaboration</h2><p className="collaboration-subtitle">Independent investigation first. Peer review second.</p></div><span className={`collaboration-state ${collaborationState}`}>{collaborationStateLabel}</span></div><div className="collaboration-stage" role="img" aria-label="Triangular network connecting Sophie, Alex and Adam. Avatars pulse while agents are active. Signals appear only after streamed peer-review events; a directed signal identifies the sender and recipient when available."><svg key={latestCollaboration?.id ?? "no-collaboration"} className="collaboration-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path className={`network-line ${connectionState("Procurement Intelligence", "Stock & Production Intelligence")}`} d="M22 49 L78 49" /><path className={`network-line ${connectionState("Procurement Intelligence", "Sales & Financial Intelligence")}`} d="M24 53 L50 82" /><path className={`network-line ${connectionState("Stock & Production Intelligence", "Sales & Financial Intelligence")}`} d="M76 53 L50 82" />{signalFor("Procurement Intelligence", "Stock & Production Intelligence", "M22 49 L78 49", "M78 49 L22 49")}{signalFor("Procurement Intelligence", "Sales & Financial Intelligence", "M24 53 L50 82", "M50 82 L24 53")}{signalFor("Stock & Production Intelligence", "Sales & Financial Intelligence", "M76 53 L50 82", "M50 82 L76 53")}{isRunning && latestCollaboration && (!sender || !receiver) && <circle className="network-broadcast" cx="50" cy="59" r="2.5"><animate attributeName="r" values="2.5;7;2.5" dur="1.2s" repeatCount="1" /><animate attributeName="opacity" values=".75;0;.75" dur="1.2s" repeatCount="1" /></circle>}</svg>{agentAt("Procurement Intelligence")}{agentAt("Stock & Production Intelligence")}{agentAt("Sales & Financial Intelligence")}</div><div className="collaboration-caption"><strong>{collaborationMessage}</strong>{latestFinding && <p>{displayMessage(latestFinding.message)}</p>}</div></section>;
}

function ReportSection({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return <div className={`report-section ${tone}`}><h3><span />{title}</h3>{items.map((item) => <p key={item}>{item}</p>)}</div>;
}

export default App;
