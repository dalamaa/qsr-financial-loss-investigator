import { randomUUID } from "node:crypto";
import type {
  Agent as MozaikAgent,
  InferenceInput,
  InferenceOutput,
  InferenceRunner,
  ModelContext,
  Participant as MozaikParticipant,
  RuntimeState,
  SemanticEvent,
  SituationHandler,
  Tool,
} from "@mozaik-ai/core";
import { calculateInvestigationNumbers } from "../src/calculations";
import type {
  AgentCard,
  Dataset,
  FindingClassification,
  InvestigationEvent,
  InvestigationFinding,
  InvestigationProblem,
  InvestigationReport,
} from "../src/types";

const MOZAIK_VERSION = "6.0.0";
const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GEMINI_RPM_LIMIT = 12;

type InferenceProvider = "openai" | "gemini";

interface InferenceConfiguration {
  provider: InferenceProvider;
  model: string;
}

interface RequestLimiter {
  waitForSlot(): Promise<void>;
}

const MAX_INFERENCE_RETRIES = 3;
const INITIAL_RETRY_DELAY_MS = 2_000;
const RETRY_JITTER_MS = 250;

export interface InferenceRetryEvent {
  agentName: string;
  reason: string;
  attempt: number;
  maxAttempts: number;
  delayMs: number;
}

export interface InferenceRetryOptions {
  agentName?: string;
  maxRetries?: number;
  initialDelayMs?: number;
  jitterMs?: number;
  waitForSlot?: () => Promise<void>;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
  onRetry?: (event: InferenceRetryEvent) => void;
}

export interface InferenceFailureClassification {
  retryable: boolean;
  reason: string;
  providerDelayMs?: number;
}

function errorRecord(error: unknown): Record<string, unknown> {
  return error && typeof error === "object" ? error as Record<string, unknown> : {};
}

function errorStatus(error: unknown): number | undefined {
  const record = errorRecord(error);
  const nested = errorRecord(record.error);
  const candidates = [record.status, record.statusCode, nested.status, nested.statusCode];
  for (const candidate of candidates) {
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === "string" && /^\d{3}$/.test(candidate)) return Number(candidate);
  }
  return undefined;
}

function errorText(error: unknown): string {
  const record = errorRecord(error);
  const values = [error instanceof Error ? error.message : undefined, record.name, record.code, record.status, record.statusCode, record.error, record.details, record.body];
  return values.map((value) => {
    if (typeof value === "string" || typeof value === "number") return String(value);
    try { return value ? JSON.stringify(value) : ""; } catch { return ""; }
  }).join(" ").toLowerCase();
}

function parseDelay(value: unknown, numericValueIsMilliseconds = false): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return numericValueIsMilliseconds ? value : value * 1_000;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed) * (numericValueIsMilliseconds ? 1 : 1_000);
  const duration = trimmed.match(/^(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|second|seconds)$/i);
  if (duration) return Number(duration[1]) * (duration[2].toLowerCase() === "ms" ? 1 : 1_000);
  const date = Date.parse(trimmed);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

function structuredRetryDelay(value: unknown): number | undefined {
  const directDelay = parseDelay(value);
  if (directDelay !== undefined) return directDelay;
  if (Array.isArray(value)) {
    for (const item of value) {
      const delay = structuredRetryDelay(item);
      if (delay !== undefined) return delay;
    }
    return undefined;
  }
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  for (const key of ["retryDelay", "retry_delay", "retryAfter", "retry_after"]) {
    const delay = parseDelay(record[key]);
    if (delay !== undefined) return delay;
  }
  return undefined;
}

function providerRetryDelay(error: unknown): number | undefined {
  const record = errorRecord(error);
  const nested = errorRecord(record.error);
  const response = errorRecord(record.response);
  const headers = record.headers ?? response.headers;
  if (headers && typeof headers === "object") {
    const headerRecord = headers as Record<string, unknown>;
    const getHeader = (name: string): unknown => {
      if (typeof headers === "object" && "get" in headers && typeof headers.get === "function") return headers.get(name);
      return headerRecord[name] ?? headerRecord[name.toLowerCase()];
    };
    const retryAfterMilliseconds = parseDelay(getHeader("retry-after-ms"), true);
    if (retryAfterMilliseconds !== undefined) return retryAfterMilliseconds;
    const retryAfter = parseDelay(getHeader("retry-after"));
    if (retryAfter !== undefined) return retryAfter;
  }

  const structuredValues = [record.retryAfterMs, record.retry_after_ms, nested.retryAfterMs, nested.retry_after_ms];
  for (const value of structuredValues) {
    const delay = parseDelay(value, true);
    if (delay !== undefined) return delay;
  }
  const retryValues = [record.retryAfter, record.retry_after, record.retryDelay, record.retry_delay, nested.retryAfter, nested.retry_after, nested.retryDelay, nested.retry_delay, record.details, nested.details];
  for (const value of retryValues) {
    const delay = structuredRetryDelay(value);
    if (delay !== undefined) return delay;
  }
  const messageDelay = errorText(error).match(/retry(?:-after| after)[^\d]*(\d+(?:\.\d+)?)\s*(ms|s|seconds?)/i);
  return messageDelay ? Number(messageDelay[1]) * (messageDelay[2].toLowerCase() === "ms" ? 1 : 1_000) : undefined;
}

export function classifyInferenceError(error: unknown): InferenceFailureClassification {
  const status = errorStatus(error);
  const text = errorText(error);
  const dailyQuota = /daily|per[_ -]?day|requests?\s+per\s+day|generate(requests|content).*day/i.test(text);
  const timeout = /timeout|timed out|deadline exceeded|aborterror|requesttimeout/i.test(text);
  const network = /econnreset|econnrefused|eai_again|enetunreach|network|fetch failed|socket|connection error|connection reset/i.test(text);
  const statusReason = status ? `HTTP ${status}` : "Gemini request";

  if (dailyQuota && (status === 429 || /resource exhausted|quota/i.test(text))) return { retryable: false, reason: "daily Gemini quota exhausted" };
  if (status === 502 || status === 503 || status === 504 || status === 500) {
    return { retryable: true, reason: `${statusReason} temporary provider unavailability`, providerDelayMs: providerRetryDelay(error) };
  }
  if (status === 429) return { retryable: true, reason: "HTTP 429 Gemini rate limit", providerDelayMs: providerRetryDelay(error) };
  if (status === 408 || timeout) return { retryable: true, reason: "Gemini request timeout", providerDelayMs: providerRetryDelay(error) };
  if (network) return { retryable: true, reason: "network interruption", providerDelayMs: providerRetryDelay(error) };
  if (/temporarily unavailable|service unavailable|resource exhausted|unavailable/i.test(text)) {
    return { retryable: true, reason: "temporary Gemini provider failure", providerDelayMs: providerRetryDelay(error) };
  }
  return { retryable: false, reason: status ? `${statusReason} permanent provider error` : "permanent Gemini request error" };
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function retryInferenceRequest<T>(request: () => Promise<T>, options: InferenceRetryOptions = {}): Promise<T> {
  const maxRetries = options.maxRetries ?? MAX_INFERENCE_RETRIES;
  const initialDelayMs = options.initialDelayMs ?? INITIAL_RETRY_DELAY_MS;
  const jitterMs = options.jitterMs ?? RETRY_JITTER_MS;
  const waitForSlot = options.waitForSlot ?? (async () => undefined);
  const sleep = options.sleep ?? wait;
  const random = options.random ?? Math.random;
  const maxAttempts = maxRetries + 1;
  let retryCount = 0;

  while (true) {
    await waitForSlot();
    try {
      return await request();
    } catch (error) {
      const classification = classifyInferenceError(error);
      if (!classification.retryable || retryCount >= maxRetries) throw error;
      const exponentialDelay = initialDelayMs * (2 ** retryCount);
      const jitter = Math.round(Math.max(0, Math.min(1, random())) * jitterMs);
      const delayMs = Math.max(exponentialDelay + jitter, classification.providerDelayMs ?? 0);
      retryCount += 1;
      options.onRetry?.({ agentName: options.agentName ?? "Mozaik agent", reason: classification.reason, attempt: retryCount + 1, maxAttempts, delayMs });
      await sleep(delayMs);
    }
  }
}

function getInferenceConfiguration(): InferenceConfiguration {
  const provider = (process.env.INFERENCE_PROVIDER || "openai").trim().toLowerCase();
  if (provider !== "openai" && provider !== "gemini") {
    throw new Error(`Unsupported INFERENCE_PROVIDER: ${provider}. Use openai or gemini.`);
  }

  return {
    provider,
    model: provider === "gemini"
      ? process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
      : process.env.MOZAIK_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
  };
}

function getPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function createRequestLimiter(requestsPerMinute: number): RequestLimiter {
  // Add one millisecond so a request exactly on the window boundary does not create a burst.
  const intervalMilliseconds = Math.floor(60_000 / requestsPerMinute) + 1;
  let nextRequestAt = 0;

  return {
    async waitForSlot() {
      const currentTime = Date.now();
      const waitMilliseconds = Math.max(0, nextRequestAt - currentTime);
      nextRequestAt = Math.max(currentTime, nextRequestAt) + intervalMilliseconds;
      if (waitMilliseconds > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMilliseconds));
      }
    },
  };
}

let geminiRequestLimiter: RequestLimiter | undefined;

function getGeminiRequestLimiter(): RequestLimiter {
  if (!geminiRequestLimiter) {
    const requestsPerMinute = getPositiveInteger(process.env.GEMINI_RPM_LIMIT, DEFAULT_GEMINI_RPM_LIMIT);
    geminiRequestLimiter = createRequestLimiter(requestsPerMinute);
  }
  return geminiRequestLimiter;
}

interface GeminiFunctionCallPart {
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
  thoughtSignature?: string;
}

interface GeminiResponsePart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: GeminiFunctionCallPart;
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: GeminiResponsePart[] } }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
    cachedContentTokenCount?: number;
    thoughtsTokenCount?: number;
  };
}

type GeminiFunctionCallItem = ReturnType<MozaikModule["FunctionCallItem"]["rehydrate"]> & {
  thoughtSignature?: string;
};

function createGeminiCompatibilityMapper(mozaik: MozaikModule) {
  function addPart(contents: Array<{ role: string; parts: Array<Record<string, unknown>> }>, role: string, part: Record<string, unknown>) {
    const lastContent = contents[contents.length - 1];
    if (lastContent?.role === role) {
      lastContent.parts.push(part);
      return;
    }
    contents.push({ role, parts: [part] });
  }

  function parseFunctionResponse(output: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(output);
      // Gemini function responses require an object; wrap calculation arrays under output.
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : { output: parsed };
    } catch {
      return { output };
    }
  }

  function toRequest(inferenceInput: InferenceInput): Record<string, unknown> {
    const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
    const systemInstructions: string[] = [];
    const callNames = new Map<string, string>();

    for (const item of inferenceInput.context.getItems()) {
      if (item instanceof mozaik.DeveloperMessageItem || item instanceof mozaik.SystemMessageItem) {
        systemInstructions.push(item.content.text);
        continue;
      }
      if (item instanceof mozaik.UserMessageItem) {
        addPart(contents, "user", { text: item.content.text });
        continue;
      }
      if (item instanceof mozaik.ModelMessageItem) {
        addPart(contents, "model", { text: item.content.text });
        continue;
      }
      if (item instanceof mozaik.FunctionCallItem) {
        const functionCallItem = item as GeminiFunctionCallItem;
        callNames.set(functionCallItem.callId, functionCallItem.name);
        let args: Record<string, unknown>;
        try {
          args = JSON.parse(functionCallItem.args) as Record<string, unknown>;
        } catch {
          args = {};
        }
        const functionCall: Record<string, unknown> = {
          id: functionCallItem.callId,
          name: functionCallItem.name,
          args,
        };
        // Gemini 3 requires this signature beside the functionCall part when it is sent back.
        addPart(contents, "model", {
          functionCall,
          ...(functionCallItem.thoughtSignature ? { thoughtSignature: functionCallItem.thoughtSignature } : {}),
        });
        continue;
      }
      if (item instanceof mozaik.FunctionCallOutputItem) {
        addPart(contents, "user", {
          functionResponse: {
            id: item.callId,
            name: callNames.get(item.callId) ?? "",
            response: parseFunctionResponse(item.output.text),
          },
        });
      }
    }

    const config: Record<string, unknown> = {};
    if (systemInstructions.length > 0) config.systemInstruction = systemInstructions.join("\n\n");
    if (inferenceInput.tools && inferenceInput.tools.length > 0) {
      config.tools = [{
        functionDeclarations: inferenceInput.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          parametersJsonSchema: tool.parameters,
        })),
      }];
    }
    if (inferenceInput.structuredOutput) {
      config.responseMimeType = "application/json";
      config.responseSchema = inferenceInput.structuredOutput.schema;
    }
    if (inferenceInput.reasoningEffort) {
      config.thinkingConfig = { thinkingLevel: inferenceInput.reasoningEffort, includeThoughts: true };
    }

    return {
      model: inferenceInput.model,
      contents,
      config,
      ...(inferenceInput.streaming ? { stream: true } : {}),
    };
  }

  function toResponse(rawResponse: unknown): InferenceOutput {
    const response = rawResponse as GeminiResponse;
    const items: Array<ReturnType<MozaikModule["FunctionCallItem"]["rehydrate"]> | ReturnType<MozaikModule["ModelMessageItem"]["rehydrate"]> | ReturnType<MozaikModule["ReasoningItem"]["rehydrate"]>> = [];
    const parts = response.candidates?.[0]?.content?.parts ?? [];

    for (const part of parts) {
      if (part.thought && part.text) {
        items.push(mozaik.ReasoningItem.rehydrate({ content: undefined, encryptedContent: undefined, summary: [] }));
        continue;
      }
      if (part.text) {
        items.push(mozaik.ModelMessageItem.rehydrate({ text: part.text }));
        continue;
      }
      if (part.functionCall) {
        const functionCallItem = mozaik.FunctionCallItem.rehydrate({
          callId: part.functionCall.id ?? "",
          name: part.functionCall.name ?? "",
          args: JSON.stringify(part.functionCall.args ?? {}),
        }) as GeminiFunctionCallItem;
        if (part.thoughtSignature) {
          functionCallItem.thoughtSignature = part.thoughtSignature;
        }
        items.push(functionCallItem);
      }
    }

    const usage = response.usageMetadata;
    const tokenUsage = usage
      ? new mozaik.TokenUsage(
        usage.promptTokenCount ?? 0,
        usage.candidatesTokenCount ?? 0,
        usage.totalTokenCount ?? 0,
        new mozaik.InputTokenDetails(usage.cachedContentTokenCount ?? 0),
        new mozaik.OutputTokenDetails(usage.thoughtsTokenCount ?? 0),
      )
      : undefined;

    return { items, tokenUsage, rowResponse: rawResponse };
  }

  return { toRequest, toResponse };
}

class InvestigationStoppedError extends Error {}

type TaggedInferenceInput = InferenceInput & { agentName?: string };

function tagInferenceInput(agentName: string, input: InferenceInput): InferenceInput {
  return { ...input, agentName } as TaggedInferenceInput;
}

function inferenceAgentName(input: InferenceInput): string {
  const taggedName = (input as TaggedInferenceInput).agentName;
  if (taggedName) return taggedName;
  const contextText = input.context.getItems().map((item) => {
    const content = (item as unknown as { content?: { text?: unknown } }).content;
    return typeof content?.text === "string" ? content.text : "";
  }).join(" ");
  return agentDefinitions.find((definition) => contextText.includes(definition.name))?.name ?? "Mozaik agent";
}

function retryEventMessage(event: InferenceRetryEvent): string {
  return `Gemini request for ${event.agentName} hit a ${event.reason}; retrying attempt ${event.attempt} of ${event.maxAttempts} in about ${Math.ceil(event.delayMs / 1_000)}s.`;
}

function createThrottledGeminiModel(mozaik: MozaikModule, modelName: string, shouldStop: () => boolean, reportError: (error: unknown, agentName: string, attempts: number) => void, emit: (event: Omit<InvestigationEvent, "id" | "occurredAt">) => void) {
  const selectedModel = mozaik.supportedModels.find((model) => (
    model.specification.name === modelName
    && model.specification.provider === "google"
    && model.specification.supportsFunctionCalling
  ));
  if (!selectedModel) {
    const availableModels = mozaik.supportedModels
      .filter((model) => model.specification.provider === "google" && model.specification.supportsFunctionCalling)
      .map((model) => model.specification.name)
      .join(", ");
    throw new Error(`Gemini model "${modelName}" is not available in Mozaik ${MOZAIK_VERSION} with function calling. Available models: ${availableModels}`);
  }

  const limiter = getGeminiRequestLimiter();
  const notifyRetry = (event: InferenceRetryEvent) => {
    emit({ type: "inference.retrying", agent: event.agentName, status: "active", message: retryEventMessage(event), details: { reason: event.reason, attempt: event.attempt, maxAttempts: event.maxAttempts, delayMs: event.delayMs } });
  };
  // Mozaik 6.0.0 creates @google/genai without httpOptions.retryOptions. The
  // installed SDK therefore does not add another HTTP retry loop here.
  const endpoint = new mozaik.GeminiGenerateContent(createGeminiCompatibilityMapper(mozaik));
  return {
    specification: selectedModel.specification,
    endpoint: {
      endpointMapper: endpoint.endpointMapper,
      async infer(input: InferenceInput) {
        const agentName = inferenceAgentName(input);
        if (shouldStop()) return createProviderErrorOutput(mozaik, "The investigation stopped after another provider request failed.");
        try {
          return await retryInferenceRequest(() => {
            if (shouldStop()) throw new InvestigationStoppedError();
            return endpoint.infer(input);
          }, { agentName, waitForSlot: limiter.waitForSlot, onRetry: notifyRetry });
        } catch (error) {
          if (error instanceof InvestigationStoppedError || shouldStop()) return createProviderErrorOutput(mozaik, "The investigation stopped after another provider request failed.");
          const attempts = classifyInferenceError(error).retryable ? MAX_INFERENCE_RETRIES + 1 : 1;
          reportError(error, agentName, attempts);
          return createProviderErrorOutput(mozaik, "Gemini inference failed. The investigation was stopped.");
        }
      },
      async *stream(input: InferenceInput) {
        const agentName = inferenceAgentName(input);
        if (shouldStop()) {
          yield mozaik.SemanticEvent.create("inference.output", input.model, createProviderErrorOutput(mozaik, "The investigation stopped after another provider request failed."));
          return;
        }
        let retryCount = 0;
        let emittedStreamEvent = false;
        while (true) {
          if (shouldStop()) {
            yield mozaik.SemanticEvent.create("inference.output", input.model, createProviderErrorOutput(mozaik, "The investigation stopped after another provider request failed."));
            return;
          }
          await limiter.waitForSlot();
          if (shouldStop()) {
            yield mozaik.SemanticEvent.create("inference.output", input.model, createProviderErrorOutput(mozaik, "The investigation stopped after another provider request failed."));
            return;
          }
          try {
            for await (const event of endpoint.stream(input)) {
              // Once Mozaik has seen a stream event, replaying the request could
              // duplicate model output or a tool call, so only retry open failures.
              emittedStreamEvent = true;
              yield event;
            }
            return;
          } catch (error) {
            const classification = classifyInferenceError(error);
            if (emittedStreamEvent || !classification.retryable || retryCount >= MAX_INFERENCE_RETRIES) {
              if (!shouldStop()) reportError(error, agentName, classification.retryable ? MAX_INFERENCE_RETRIES + 1 : 1);
              yield mozaik.SemanticEvent.create("inference.output", input.model, createProviderErrorOutput(mozaik, "Gemini inference failed. The investigation was stopped."));
              return;
            }
            const exponentialDelay = INITIAL_RETRY_DELAY_MS * (2 ** retryCount);
            const jitter = Math.round(Math.random() * RETRY_JITTER_MS);
            const delayMs = Math.max(exponentialDelay + jitter, classification.providerDelayMs ?? 0);
            retryCount += 1;
            const retryEvent: InferenceRetryEvent = { agentName, reason: classification.reason, attempt: retryCount + 1, maxAttempts: MAX_INFERENCE_RETRIES + 1, delayMs };
            notifyRetry(retryEvent);
            await wait(delayMs);
          }
        }
      },
    },
  };
}

function createProviderErrorOutput(mozaik: MozaikModule, message: string): InferenceOutput {
  return {
    items: [mozaik.ModelMessageItem.rehydrate({
      text: JSON.stringify({
        classification: "unknown",
        summary: message,
        evidence: [],
        sourceIds: [],
        financialImpact: [],
        possibleCauses: [],
        recommendations: [],
        unresolvedQuestions: [],
        messageToTeam: message,
      }),
    })],
    tokenUsage: undefined,
    rowResponse: { providerError: true },
  };
}

interface AgentDefinition {
  name: string;
  role: string;
  instruction: string;
}

interface AgentResponse {
  classification: FindingClassification;
  summary: string;
  evidence: string[];
  sourceIds: string[];
  financialImpact: Array<{ label: string; value: number; unit: string; sourceIds: string[]; method: string }>;
  possibleCauses: string[];
  recommendations: string[];
  unresolvedQuestions: string[];
  messageToTeam: string;
}

interface CollaborationMessage {
  kind: "finding";
  phase: "initial" | "review";
  from: string;
  agentName: string;
  finding: AgentResponse;
}

interface AgentInterval {
  agentName: string;
  startedAt: number;
  completedAt?: number;
}

interface InvestigationRunState {
  dataset: Dataset;
  calculations: ReturnType<typeof calculateInvestigationNumbers>;
  findings: Map<string, InvestigationFinding>;
  initialAnswers: Set<string>;
  reviewAnswers: Set<string>;
  reviewStarted: Set<string>;
  intervals: Map<string, AgentInterval>;
  failed: boolean;
  finished: boolean;
}

export interface InvestigationRun {
  readonly id: string;
  readonly events: InvestigationEvent[];
  isActive(): boolean;
  start(): void;
  addListener(listener: (event: InvestigationEvent) => void): () => void;
}

type MozaikModule = typeof import("@mozaik-ai/core");

const agentDefinitions: AgentDefinition[] = [
  {
    name: "Procurement Intelligence",
    role: "Procurement",
    instruction: `You are the Procurement Intelligence investigator for a fictional Nigerian QSR.
Review purchase orders, actual deliveries, supplier price lists, ingredient costs and shelf life.
Look for dated delivery shortfalls, dated cost changes, and practical supplier alternatives supported by price and reliability records.
Use actual received quantities, not ordered quantities, in your reasoning. Do not invent market conditions.
Start with one batched retrieval of purchases, suppliers and ingredients when those records are relevant.
Do not suggest exploitation, scarcity, fraud, human error or supplier intent unless a source record supports it. If the cause is not recorded, say it is unknown. Never call an unexplained variance theft. Separate delivery shortfalls from confirmed cash losses: check invoicedQty and paidQty against receivedQty before calling anything a loss.
You must use the available retrieval and calculation tools before writing your JSON response.
Your JSON response must include a concise messageToTeam that another investigator can challenge.`,
  },
  {
    name: "Stock & Production Intelligence",
    role: "Stock and production",
    instruction: `You are the Stock and Production Intelligence investigator for a fictional Nigerian QSR.
Review stock counts, production records, recipes, waste, returns and operational incidents.
Compare actual available stock with documented consumption and expected production output.
Start with one batched retrieval of stock, production, waste and incident records when those records are relevant.
Investigate portion variance, spoilage, equipment faults, incorrect counts, returns and possible undocumented production.
Recognize documented waste as an explanation when it fully accounts for a movement, but still identify why the waste happened.
Do not suggest fraud or human error without evidence. If a stock movement is not explained, describe the measured quantity and say the cause is unknown. Never call an unexplained variance theft. Keep documented waste separate from unexplained consumption exposure.
You must use the available retrieval and calculation tools before writing your JSON response.
Your JSON response must include a concise messageToTeam that another investigator can challenge.`,
  },
  {
    name: "Sales & Financial Intelligence",
    role: "Sales and finance",
    instruction: `You are the Sales and Financial Intelligence investigator for a fictional Nigerian QSR.
Review recorded sales, revenue, discounts, returns, cancellations, recipe costs and supplier cost changes.
Compare sales trends with production and ingredient movements. Investigate possible unrecorded sales only after checking documented returns, refunds, sync gaps and other legitimate explanations.
Start with one batched retrieval of sales, menu, ingredients and returns when those records are relevant.
Use deterministic calculations for revenue, ingredient costs and margins. Ingredient margin is not net profit.
Do not suggest fraud, market scarcity or supplier exploitation without source evidence. Treat a POS sync gap as possible revenue exposure, not missing revenue, until payment and refund records are reconciled. Never call an unexplained variance theft. Separate price impact, documented waste and possible revenue from unexplained stock exposure.
You must use the available retrieval and calculation tools before writing your JSON response.
Your JSON response must include a concise messageToTeam that another investigator can challenge.`,
  },
];

const responseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["classification", "summary", "evidence", "sourceIds", "financialImpact", "possibleCauses", "recommendations", "unresolvedQuestions", "messageToTeam"],
  properties: {
    classification: { type: "string", enum: ["confirmed", "inference", "possible", "unknown"] },
    summary: { type: "string" },
    evidence: { type: "array", items: { type: "string" } },
    sourceIds: { type: "array", items: { type: "string" } },
    financialImpact: { type: "array", items: { type: "object", additionalProperties: false, required: ["label", "value", "unit", "sourceIds", "method"], properties: { label: { type: "string" }, value: { type: "number" }, unit: { type: "string" }, sourceIds: { type: "array", items: { type: "string" } }, method: { type: "string" } } } },
    possibleCauses: { type: "array", items: { type: "string" } },
    recommendations: { type: "array", items: { type: "string" } },
    unresolvedQuestions: { type: "array", items: { type: "string" } },
    messageToTeam: { type: "string" },
  },
};

function now(): string {
  return new Date().toISOString();
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function recordMatches(record: Record<string, unknown>, query: Record<string, unknown>): boolean {
  for (const [key, expected] of Object.entries(query)) {
    if (expected === undefined || expected === null || expected === "") continue;
    if (String(record[key] ?? "").toLowerCase() !== String(expected).toLowerCase()) return false;
  }
  return true;
}

function createRecordTool(dataset: Dataset, emit: (event: Omit<InvestigationEvent, "id" | "occurredAt">) => void, agentName: string): Tool {
  return {
    type: "function",
    name: "retrieve_records",
    description: "Retrieve source records from one or more logical business documents in one call. Prefer batching related documents with documentKeys. Optional filters apply to every selected document.",
    strict: false,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        documentKeys: { type: "array", items: { type: "string", enum: ["menu", "ingredients", "suppliers", "purchases", "stock", "production", "sales", "waste", "returns", "incidents"] }, minItems: 1 },
        documentKey: { type: "string", enum: ["menu", "ingredients", "suppliers", "purchases", "stock", "production", "sales", "waste", "returns", "incidents"] },
        filters: { type: "object", additionalProperties: { type: "string" } },
      },
      required: ["documentKeys"],
    },
    async invoke(argumentsObject: { documentKeys?: string[]; documentKey?: string; filters?: Record<string, unknown> }) {
      const documentKeys = argumentsObject.documentKeys?.length
        ? argumentsObject.documentKeys
        : argumentsObject.documentKey
          ? [argumentsObject.documentKey]
          : [];
      const documents = documentKeys.map((documentKey) => {
        const document = dataset.documents.find((item) => item.key === documentKey);
        const records = document?.records.filter((record) => recordMatches(record, argumentsObject.filters ?? {})) ?? [];
        return { documentKey, label: document?.label ?? documentKey, records };
      });
      const records = documents.flatMap((document) => document.records);
      emit({ type: "record.retrieved", agent: agentName, message: `${agentName} retrieved ${records.length} record(s) from ${documents.map((document) => document.label).join(", ") || "no collections"}.`, sourceIds: records.map((record) => record.id), details: { documentKeys, count: records.length } });
      return JSON.stringify({ documents, records });
    },
  };
}

function createCalculationTool(dataset: Dataset, calculations: InvestigationRunState["calculations"], emit: (event: Omit<InvestigationEvent, "id" | "occurredAt">) => void, agentName: string): Tool {
  return {
    type: "function",
    name: "calculate_financials",
    description: "Run deterministic financial calculations. Never estimate arithmetic in prose; use these results and cite the returned source IDs.",
    strict: false,
    parameters: { type: "object", additionalProperties: false, properties: { calculation: { type: "string", enum: ["all", "supplier_shortfalls", "stock_variances", "recipe_costs", "product_margins", "waste_costs", "cost_changes"] } }, required: ["calculation"] },
    async invoke(argumentsObject: { calculation?: string }) {
      const calculation = argumentsObject.calculation ?? "all";
      const result = calculation === "supplier_shortfalls" ? calculations.supplierShortfalls
        : calculation === "stock_variances" ? calculations.stockVariances
          : calculation === "recipe_costs" ? calculations.recipeCosts
            : calculation === "product_margins" ? calculations.productMargins
              : calculation === "waste_costs" ? calculations.wasteCosts
                : calculation === "cost_changes" ? calculations.costChanges
                  : calculations;
      emit({ type: "record.retrieved", agent: agentName, message: `${agentName} ran deterministic calculation: ${calculation}.`, sourceIds: sourceIdsFromCalculation(result), details: { calculation } });
      return JSON.stringify(result);
    },
  };
}

function sourceIdsFromCalculation(value: unknown): string[] {
  const sourceIds: string[] = [];
  function collect(item: unknown) {
    if (Array.isArray(item)) {
      item.forEach(collect);
      return;
    }
    if (!item || typeof item !== "object") return;
    const record = item as Record<string, unknown>;
    const ids = record.sourceIds;
    if (Array.isArray(ids)) sourceIds.push(...ids.filter((id): id is string => typeof id === "string"));
    Object.values(record).forEach(collect);
  }
  collect(value);
  return [...new Set(sourceIds)];
}

function toAgentFinding(agentName: string, response: AgentResponse): InvestigationFinding {
  return {
    agentName,
    classification: response.classification,
    summary: response.summary,
    evidence: response.evidence,
    sourceIds: response.sourceIds,
    financialImpact: response.financialImpact,
    possibleCauses: response.possibleCauses,
    recommendations: response.recommendations,
    unresolvedQuestions: response.unresolvedQuestions,
  };
}

function parseResponse(text: string): AgentResponse {
  try {
    return JSON.parse(text) as AgentResponse;
  } catch {
    const firstBrace = text.indexOf("{");
    const lastBrace = text.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(text.slice(firstBrace, lastBrace + 1)) as AgentResponse;
      } catch {
        // Fall through to a safe unknown finding. The report will not treat this as a fact.
      }
    }
    return { classification: "unknown", summary: "The agent returned an unreadable response.", evidence: [], sourceIds: [], financialImpact: [], possibleCauses: [], recommendations: ["Review the agent error and rerun the investigation."], unresolvedQuestions: [text.slice(0, 240)], messageToTeam: "I could not produce a structured finding." };
  }
}

function normalizeResponse(response: AgentResponse, fallbackSourceIds: string[] = []): AgentResponse {
  const speculativeCausePattern = /market|scarcity|exploitation|fraud|human error|counting inaccuracy|measurement|network|connectivity|operational constraints|undocumented kitchen|unrecorded batch|customer dissatisfaction|upward pressure/i;
  const groundedCauses = Array.isArray(response.possibleCauses)
    ? response.possibleCauses.filter((item): item is string => typeof item === "string" && !speculativeCausePattern.test(item))
    : [];
  return {
    classification: ["confirmed", "inference", "possible", "unknown"].includes(response.classification) ? response.classification : "unknown",
    summary: textValue(response.summary) || "No summary returned.",
    evidence: Array.isArray(response.evidence) ? response.evidence.filter((item): item is string => typeof item === "string") : [],
    sourceIds: [...new Set(Array.isArray(response.sourceIds) ? response.sourceIds.filter((item): item is string => typeof item === "string") : fallbackSourceIds)],
    financialImpact: Array.isArray(response.financialImpact) ? response.financialImpact : [],
    possibleCauses: groundedCauses.length ? groundedCauses : ["Cause is unknown in the available records."],
    recommendations: Array.isArray(response.recommendations) ? response.recommendations.filter((item): item is string => typeof item === "string") : [],
    unresolvedQuestions: Array.isArray(response.unresolvedQuestions) ? response.unresolvedQuestions.filter((item): item is string => typeof item === "string") : [],
    messageToTeam: textValue(response.messageToTeam) || "Please cross-check this finding against your records.",
  };
}

function conciseActivityText(parts: string[]): string {
  const text = parts.filter(Boolean).join(" ");
  return text.length > 420 ? `${text.slice(0, 417)}…` : text;
}

function findingActivityMessage(response: AgentResponse, revised: boolean): string {
  return conciseActivityText([
    revised ? "Revised finding:" : "Finding:",
    response.summary,
    response.evidence[0] ? `Evidence: ${response.evidence[0]}` : "Evidence review completed.",
    response.recommendations[0] ? `Recommendation: ${response.recommendations[0]}` : "Recommendation: none recorded.",
    response.messageToTeam ? `Team note: ${response.messageToTeam}` : "",
  ]);
}

function sharedFindingSummary(state: InvestigationRunState): string {
  return [...state.findings.values()].map((finding) => `${finding.agentName}: ${finding.summary} [${finding.sourceIds.join(", ")}]`).join("\n") || "No peer findings are available yet.";
}

function buildInitialPrompt(definition: AgentDefinition): string {
  return `Start your independent investigation as ${definition.role} Intelligence.
The active dataset is synthetic. Do not use scenario labels as evidence; inspect source records through tools.
You are one of three concurrent investigators. Retrieve the records relevant to your playbook, run deterministic calculations where useful, and return one structured JSON finding.
Your peer investigators will receive your messageToTeam and may challenge or revise your conclusion.
Batch related record types in one retrieval_records call whenever possible, then use deterministic calculations before requesting more records.
Assigned role: ${definition.name}`;
}

function buildReviewPrompt(agentName: string, peerMessage: CollaborationMessage, state: InvestigationRunState): string {
  return `You are revising your investigation as ${agentName}.
A peer sent this evidence-backed message:
${JSON.stringify(peerMessage.finding)}

Shared findings currently visible to the team:
${sharedFindingSummary(state)}

Cross-check the peer claim against source records and deterministic calculations. Keep confirmed facts separate from inferences and possible explanations. Return the revised structured JSON finding and explain your revised messageToTeam.`;
}

function buildMockResponse(agentName: string, calculations: InvestigationRunState["calculations"]): AgentResponse {
  const sourceIds = [...calculations.supplierShortfalls.flatMap((item) => item.sourceIds), ...calculations.stockVariances.flatMap((item) => item.sourceIds), ...calculations.wasteCosts.flatMap((item) => item.sourceIds)];
  if (agentName === "Procurement Intelligence") {
    return { classification: calculations.supplierShortfalls.length ? "confirmed" : "unknown", summary: calculations.supplierShortfalls.length ? calculations.supplierShortfalls.map((item) => item.method).join(" ") : "No supplier shortfall is shown in the active purchase records.", evidence: calculations.supplierShortfalls.map((item) => item.method), sourceIds: calculations.supplierShortfalls.flatMap((item) => item.sourceIds), financialImpact: calculations.confirmedProcurementLosses, possibleCauses: ["The cause of any delivery shortfall is unknown in the available purchase and receiving records."], recommendations: ["Reconcile receiving evidence against invoices, paid quantities and supplier credit or replacement records."], unresolvedQuestions: ["Were short deliveries credited or replaced after receipt?"] , messageToTeam: "I found dated delivery evidence. Please check whether stock and production records explain the resulting movements." };
  }
  if (agentName === "Stock & Production Intelligence") {
    return { classification: calculations.stockVariances.length ? "inference" : "confirmed", summary: calculations.stockVariances.length ? calculations.stockVariances.map((item) => item.method).join(" ") : "Available stock movements reconcile to the documented production, sales and waste records.", evidence: calculations.stockVariances.map((item) => item.method), sourceIds, financialImpact: [], possibleCauses: ["The cause of any unreconciled stock movement is unknown in the available records."], recommendations: ["Repeat the physical count and reconcile same-day receiving, production, waste and return records."], unresolvedQuestions: ["Can the remaining movement be tied to a source record?"], messageToTeam: "I checked the stock movements. Please cross-check any supplier shortfall against the counted quantities." };
  }
  return { classification: calculations.potentialUnrecordedRevenue ? "possible" : "confirmed", summary: calculations.potentialUnrecordedRevenue ? "A sales record is marked as a POS sync gap, so the amount is possible revenue exposure rather than confirmed loss." : "Recorded revenue and ingredient margins can be calculated from source records without calling any amount net profit.", evidence: [...calculations.costChanges.map((item) => item.method), ...calculations.recipeCosts.map((item) => item.method), ...calculations.productMargins.map((item) => item.method)], sourceIds: [...calculations.costChanges.flatMap((item) => item.sourceIds), ...calculations.recipeCosts.flatMap((item) => item.sourceIds)], financialImpact: [...calculations.productMargins], possibleCauses: ["The reason for any supplier price change is unknown in the available records."], recommendations: ["Compare supplier price and reliability records, validate quality, and update selling prices using current recipe costs."], unresolvedQuestions: ["Does the POS sync gap have a matching payment or refund record?"], messageToTeam: "I calculated dated price changes, recipe costs and ingredient margins. Please send procurement or stock evidence that changes the margin context." };
}

function createMockRunner(mozaik: MozaikModule, state: InvestigationRunState): InferenceRunner {
  return {
    async run(input: InferenceInput): Promise<InferenceOutput> {
      const lastItem = input.context.getItems().at(-1) as { content?: { text?: string } } | undefined;
      const prompt = lastItem?.content?.text ?? "";
      const definition = agentDefinitions.find((item) => prompt.includes(item.name));
      const response = buildMockResponse(definition?.name ?? "Sales & Financial Intelligence", state.calculations);
      return { items: [mozaik.ModelMessageItem.rehydrate({ text: JSON.stringify(response) })], tokenUsage: undefined, rowResponse: { mock: true } };
    },
    async *stream(input: InferenceInput): AsyncGenerator<SemanticEvent> {
      const output = await this.run(input);
      yield mozaik.SemanticEvent.create("inference.completed", "offline-mock", output);
    },
  };
}

function createEventSpecification(mozaik: MozaikModule, type: string, source: "any" | "own" | "other" = "any") {
  return new (class extends mozaik.SituationSpecification {
    isSatisfiedBy({ event, participant }: { event: SemanticEvent; participant: { getId(): string } }): boolean {
      if (event.type !== type) return false;
      if (source === "own") return event.producerId === participant.getId();
      if (source === "other") return event.producerId !== participant.getId();
      return true;
    }
  })();
}

function createAgentHandlers(mozaik: MozaikModule, state: InvestigationRunState, emit: (event: Omit<InvestigationEvent, "id" | "occurredAt">) => void, sendMessage: (message: string, senderId: string) => void, runLoop: (agentId: string, message: string, input: InferenceInput) => void, modelName: string): SituationHandler[] {
  const modelAnswerSpecification = createEventSpecification(mozaik, "model.answer", "own");
  const messageSpecification = createEventSpecification(mozaik, "message.sent", "other");

  const handleModelAnswer = ({ event, participant }: { event: SemanticEvent; participant: { getId(): string; getManifest(): { name: string } } }) => {
    if (state.failed) return;
    const payload = event.payload as { answer?: { content?: { text?: string } }; loopId?: string };
    const response = normalizeResponse(parseResponse(payload.answer?.content?.text ?? ""));
    const agentId = participant.getId();
    const agentName = participant.getManifest().name;
    const isInitialAnswer = !state.initialAnswers.has(agentId);
    if (isInitialAnswer) state.initialAnswers.add(agentId);
    else state.reviewAnswers.add(agentId);

    state.findings.set(agentId, toAgentFinding(agentName, response));
    emit({ type: isInitialAnswer ? "finding.created" : "conclusion.revised", agent: agentName, status: isInitialAnswer ? "active" : "complete", message: findingActivityMessage(response, !isInitialAnswer), sourceIds: response.sourceIds, finding: toAgentFinding(agentName, response), details: { loopId: payload.loopId, phase: isInitialAnswer ? "initial" : "review" } });

    const collaborationMessage: CollaborationMessage = { kind: "finding", phase: isInitialAnswer ? "initial" : "review", from: agentId, agentName, finding: response };
    if (isInitialAnswer && state.initialAnswers.size === agentDefinitions.length) {
      // Wait until every initial answer exists, then fan out the same shared round.
      // This keeps the first review loop separate from an agent's own initial loop.
      for (const [peerId, peerFinding] of state.findings.entries()) {
        const peerMessage: CollaborationMessage = { kind: "finding", phase: "initial", from: peerId, agentName: peerFinding.agentName, finding: { ...peerFinding, messageToTeam: "Please cross-check this shared finding." } };
        sendMessage(JSON.stringify(peerMessage), peerId);
      }
    }

    if (!isInitialAnswer) {
      const interval = state.intervals.get(agentId);
      if (interval && !interval.completedAt) interval.completedAt = Date.now();
      emit({ type: "agent.completed", agent: agentName, status: "complete", message: `${agentName} completed its bounded review.` });
      maybeFinish(state, emit, modelName);
    }
  };

  const handleMessage = ({ event, participant }: { event: SemanticEvent; participant: MozaikParticipant }) => {
    if (!("getMemory" in participant) || !("getTools" in participant)) return;
    const agent = participant as MozaikAgent;
    const payload = event.payload as { message?: string };
    if (!payload.message) return;
    let collaborationMessage: CollaborationMessage;
    try {
      collaborationMessage = JSON.parse(payload.message) as CollaborationMessage;
    } catch {
      return;
    }
    if (collaborationMessage.kind !== "finding" || collaborationMessage.phase !== "initial") return;
    if (state.initialAnswers.size < agentDefinitions.length) return;
    const agentId = agent.getId();
    if (state.reviewStarted.has(agentId)) return;
    state.reviewStarted.add(agentId);
    emit({ type: "question.sent", agent: agent.getManifest().name, message: conciseActivityText([
      `Cross-checking ${collaborationMessage.agentName}'s finding: ${collaborationMessage.finding.summary}`,
      collaborationMessage.finding.evidence[0] ? `Peer evidence: ${collaborationMessage.finding.evidence[0]}` : "",
      collaborationMessage.finding.recommendations[0] ? `Peer recommendation: ${collaborationMessage.finding.recommendations[0]}` : "",
    ]), sourceIds: collaborationMessage.finding.sourceIds, details: { fromAgent: collaborationMessage.agentName, finding: collaborationMessage.finding } });
    runLoop(agentId, buildReviewPrompt(agent.getManifest().name, collaborationMessage, state), tagInferenceInput(agent.getManifest().name, { model: modelName, maxOutputTokens: 1600, reasoningEffort: "low", context: agent.getMemory().getContext(), tools: agent.getTools(), structuredOutput: { name: "investigation_finding", schema: responseSchema, strict: true }, streaming: false }));
  };

  return [
    { specification: modelAnswerSpecification, processor: { apply: handleModelAnswer } },
    { specification: messageSpecification, processor: { apply: handleMessage } },
  ];
}

function overlapMilliseconds(intervals: AgentInterval[]): number {
  let overlap = 0;
  for (let index = 0; index < intervals.length; index += 1) {
    for (let nextIndex = index + 1; nextIndex < intervals.length; nextIndex += 1) {
      const first = intervals[index];
      const second = intervals[nextIndex];
      if (!first.completedAt || !second.completedAt) continue;
      const start = Math.max(first.startedAt, second.startedAt);
      const end = Math.min(first.completedAt, second.completedAt);
      if (end > start) overlap = Math.max(overlap, end - start);
    }
  }
  return overlap;
}

function maybeFinish(state: InvestigationRunState, emit: (event: Omit<InvestigationEvent, "id" | "occurredAt">) => void, modelName: string) {
  if (state.failed || state.finished || state.reviewAnswers.size < agentDefinitions.length) return;
  state.finished = true;
  const report = buildReport(state);
  const intervals = [...state.intervals.values()];
  const overlap = overlapMilliseconds(intervals);
  emit({ type: "report.ready", message: "The structured investigation report is ready for review.", report, details: { mozaikVersion: MOZAIK_VERSION, model: modelName, concurrentAgents: agentDefinitions.length, overlapMilliseconds: overlap, agentIntervals: intervals } });
  emit({ type: "investigation.completed", message: `Investigation completed with ${agentDefinitions.length} concurrent Mozaik agents.`, details: { concurrent: true, overlapMilliseconds: overlap, agentIntervals: intervals } });
}

function uniqueStrings(items: string[], limit = 12): string[] {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))].slice(0, limit);
}

function latestIngredientCost(dataset: Dataset, ingredient: string): number {
  const ingredientRecord = dataset.documents.find((document) => document.key === "ingredients")?.records.find((record) => record.name === ingredient);
  const prices = [...(dataset.documents.find((document) => document.key === "suppliers")?.records ?? []), ...(dataset.documents.find((document) => document.key === "purchases")?.records ?? [])]
    .filter((record) => record.ingredient === ingredient)
    .map((record) => ({ date: String(record.date), value: typeof record.quotedUnitCost === "number" ? record.quotedUnitCost : record.unitCost, id: record.id }))
    .filter((record): record is { date: string; value: number; id: string } => typeof record.value === "number")
    .sort((first, second) => first.date.localeCompare(second.date) || first.id.localeCompare(second.id));
  return prices.at(-1)?.value ?? (typeof ingredientRecord?.unitCost === "number" ? ingredientRecord.unitCost : 0);
}

function buildReport(state: InvestigationRunState, status: InvestigationReport["status"] = "complete", incompleteReason?: string): InvestigationReport {
  const calculations = state.calculations;
  const problems: InvestigationProblem[] = [];

  if (calculations.supplierShortfalls.length) {
    const shortfallQuantity = calculations.supplierShortfalls.reduce((sum, item) => sum + item.quantity, 0);
    const confirmedLosses = calculations.confirmedProcurementLosses;
    const shortfallSources = calculations.supplierShortfalls.flatMap((item) => item.sourceIds);
    problems.push({
      title: "Supplier deliveries were short, but no overpayment is evidenced",
      classification: "confirmed",
      whatHappened: `${shortfallQuantity} kg of Chicken was not received across ${calculations.supplierShortfalls.length} dated Olam Foods deliveries. The records show paid quantities matching received quantities, so the undelivered quantity is an operational shortfall, not a confirmed procurement cash loss.${confirmedLosses.length ? ` Confirmed paid-but-undelivered value is ${confirmedLosses.reduce((sum, item) => sum + item.value, 0).toLocaleString("en-NG")} NGN.` : " No paid-but-undelivered quantity is recorded."}`,
      sourceIds: shortfallSources,
      financialImpact: confirmedLosses,
      possibleCauses: ["The cause of the short deliveries is unknown in the available purchase and receiving records."],
      supportingEvidence: calculations.supplierShortfalls.map((item) => `${item.method} [${item.sourceIds.join(", ")}]`),
      recommendedActions: ["Reconcile each short delivery to receiving logs, invoices and supplier credit or replacement records before recording a cash loss."],
      unresolvedQuestions: ["Were the undelivered Chicken quantities credited or replaced after the recorded deliveries?"],
    });
  }

  if (calculations.costChanges.length) {
    const changedIngredients = new Set(calculations.costChanges.map((item) => item.ingredient).filter((item): item is string => Boolean(item)));
    const affectedRecipes = calculations.recipeComparisons.filter((comparison) => comparison.costChange !== 0);
    const recipeImpact = affectedRecipes.map((comparison) => ({
      label: `${comparison.product} recipe cost increase`,
      value: Math.abs(comparison.costChange),
      unit: "NGN per portion",
      sourceIds: comparison.sourceIds,
      method: `${comparison.baselineCost.toLocaleString("en-NG")} NGN baseline recipe cost → ${comparison.currentCost.toLocaleString("en-NG")} NGN current recipe cost (${comparison.costChangePercent >= 0 ? "+" : ""}${comparison.costChangePercent}%); ingredient margin changes from ${comparison.baselineMargin.toLocaleString("en-NG")} NGN to ${comparison.currentMargin.toLocaleString("en-NG")} NGN per portion.`,
      changePercent: comparison.costChangePercent,
    }));
    const supplierRecords = state.dataset.documents.find((document) => document.key === "suppliers")?.records ?? [];
    const greenField = supplierRecords.find((record) => record.supplier === "Green Field Foods" && record.ingredient === "Chicken");
    const latestOlam = supplierRecords.filter((record) => record.supplier === "Olam Foods" && record.ingredient === "Chicken").sort((first, second) => String(first.date).localeCompare(String(second.date))).at(-1);
    const supplierComparison = greenField && latestOlam
      ? `Green Field Foods quoted ${Number(greenField.quotedUnitCost).toLocaleString("en-NG")} NGN/kg with ${greenField.reliability} reliability and ${greenField.leadTimeDays}-day lead time on ${greenField.date}; Olam Foods quoted ${Number(latestOlam.quotedUnitCost).toLocaleString("en-NG")} NGN/kg with ${latestOlam.reliability} reliability and ${latestOlam.leadTimeDays}-day lead time on ${latestOlam.date}. Quality evidence is not recorded.`
      : "The available supplier records do not contain a complete price, reliability and quality comparison.";
    problems.push({
      title: `${[...changedIngredients].join(" and ")} price changes reduced recipe margins`,
      classification: "confirmed",
      whatHappened: `${calculations.costChanges.map((item) => item.method).join(" ")} ${recipeImpact.map((item) => `${item.label} is ${item.value.toLocaleString("en-NG")} ${item.unit} higher.`).join(" ")}`,
      sourceIds: [...new Set([...calculations.costChanges.flatMap((item) => item.sourceIds), ...affectedRecipes.flatMap((item) => item.sourceIds), greenField?.id, latestOlam?.id].filter((item): item is string => Boolean(item)))],
      financialImpact: [...calculations.costChanges, ...recipeImpact],
      possibleCauses: ["The records show a higher supplier quote and changed reliability, but they do not record why the price changed."],
      supportingEvidence: [...calculations.costChanges.map((item) => `${item.method} [${item.sourceIds.join(", ")}]`), ...calculations.recipeCosts.filter((item) => item.changePercent !== 0).map((item) => `${item.label}: ${item.method} [${item.sourceIds.join(", ")}]`), ...calculations.productMargins.filter((item) => item.changePercent !== 0).map((item) => `${item.label}: ${item.method} [${item.sourceIds.join(", ")}]`), `${supplierComparison} [${[greenField?.id, latestOlam?.id].filter(Boolean).join(", ")}]`],
      recommendedActions: ["Compare the dated Green Field Foods and Olam Foods offers, validate quality with a controlled trial, and update Chicken-based menu pricing using the current recipe costs."],
      unresolvedQuestions: ["Have the current Chicken recipe costs and ingredient margins been reflected in the menu pricing and forecast?"],
    });
  }

  const positiveStockVariances = calculations.stockVariances.filter((item) => item.variance > 0);
  if (positiveStockVariances.length) {
    const stockEvidence = positiveStockVariances.map((item) => {
      const unitCost = latestIngredientCost(state.dataset, item.ingredient);
      const value = Math.round(item.variance * unitCost);
      return { label: `${item.ingredient} unexplained consumption exposure`, value, unit: "NGN", sourceIds: item.sourceIds, method: `${item.variance} ${item.unit} unexplained consumption × latest tracked ${item.ingredient} cost ${unitCost.toLocaleString("en-NG")} NGN/${item.unit}.`, ingredient: item.ingredient };
    });
    problems.push({
      title: "Chicken stock consumption is not fully explained",
      classification: "inference",
      whatHappened: positiveStockVariances.map((item) => `${item.ingredient} on ${item.sourceIds[0]} shows ${item.variance} ${item.unit} more actual consumption than documented production, sales and waste evidence.`).join(" "),
      sourceIds: [...new Set(positiveStockVariances.flatMap((item) => item.sourceIds))],
      financialImpact: stockEvidence,
      possibleCauses: ["The cause of the unexplained stock movement is unknown in the available records."],
      supportingEvidence: positiveStockVariances.map((item) => `${item.method} [${item.sourceIds.join(", ")}]`),
      recommendedActions: ["Repeat the physical Chicken count and reconcile the same-day receiving, production, waste and return records before classifying the exposure as a confirmed loss."],
      unresolvedQuestions: ["Can the unexplained Chicken quantity be tied to a receiving, production, waste, return or count record?"],
    });
  }

  if (calculations.waste > 0) {
    const incidentRecords = state.dataset.documents.find((document) => document.key === "incidents")?.records ?? [];
    const chillerEvidence = incidentRecords.filter((record) => String(record.area) === "Cold storage").map((record) => `${record.date}: ${record.summary} — ${record.detail} [${record.id}]`);
    problems.push({
      title: "Documented waste cost is separate from unexplained exposure",
      classification: "confirmed",
      whatHappened: `${calculations.waste.toLocaleString("en-NG")} NGN of recorded waste is documented across ${calculations.wasteCosts.length} waste entries: ${calculations.wasteCosts.map((item) => `${item.label} ${item.value.toLocaleString("en-NG")} NGN`).join(", ")}.`,
      sourceIds: [...new Set([...calculations.wasteCosts.flatMap((item) => item.sourceIds), ...chillerEvidence.flatMap((item) => { const match = item.match(/\[([^\]]+)\]$/); return match ? match[1].split(", ").map((sourceId) => sourceId.trim()) : []; })])],
      financialImpact: [{ label: "Documented waste cost", value: calculations.waste, unit: "NGN", sourceIds: calculations.wasteCosts.flatMap((item) => item.sourceIds), method: "Sum of recorded waste costs; this is a documented operating cost and is not included in unexplained stock exposure." }],
      possibleCauses: [chillerEvidence.length ? "The Chicken spoilage record is supported by a cold-storage temperature incident; the root cause of the other recorded waste remains unknown." : "Waste reasons are recorded, but the underlying causes are not independently established in the available records."],
      supportingEvidence: [...calculations.wasteCosts.map((item) => `${item.label}: ${item.method} [${item.sourceIds.join(", ")}]`), ...chillerEvidence],
      recommendedActions: ["Close the documented cold-storage issue and review prep quantities and waste verification for the remaining ingredients."],
      unresolvedQuestions: ["Did the cold-storage maintenance resolve the repeated temperature excursions, and what control will prevent repeat waste?"],
    });
  }

  if (calculations.potentialUnrecordedRevenue > 0) {
    const sourceIds = recordsForSales(state.dataset, "sync gap");
    problems.push({
      title: "A POS sync gap creates possible, not confirmed, revenue exposure",
      classification: "possible",
      whatHappened: `${calculations.potentialUnrecordedRevenue.toLocaleString("en-NG")} NGN from ${sourceIds.length} sales record(s) is marked as a POS sync gap. The dataset does not establish whether payment was missed, delayed or later reconciled.`,
      sourceIds,
      financialImpact: [{ label: "Possible revenue not in POS", value: calculations.potentialUnrecordedRevenue, unit: "NGN", sourceIds, method: "Sum of records marked sync gap; this is possible revenue exposure, not confirmed missing revenue." }],
      possibleCauses: ["The record identifies a POS synchronization exception; the final revenue outcome is unknown."],
      supportingEvidence: sourceIds.map((sourceId) => `${sourceId} is marked sync gap in the sales records.`),
      recommendedActions: ["Reconcile the sync-gap orders to payment settlement, POS retry logs, refunds and the daily cash close."],
      unresolvedQuestions: ["Was the POS sync-gap amount later captured in payment or settlement records?"],
    });
  }

  const financialImpact = problems.flatMap((problem) => problem.financialImpact);
  const noProblem = problems.length === 0;
  return {
    status,
    ...(incompleteReason ? { incompleteReason } : {}),
    executiveSummary: noProblem ? "The active records reconcile within the checked evidence. No confirmed unexplained loss was identified." : "The report groups source-backed financial problems and keeps supplier shortfalls, confirmed cash losses, unexplained stock exposure, documented waste, price impact and possible revenue separate. It does not label unexplained movement as theft.",
    identifiedProblems: noProblem ? ["No confirmed unexplained loss was identified in the checked records."] : problems.map((problem) => `${problem.title}: ${problem.whatHappened}`),
    financialImpact: [...new Map(financialImpact.map((item) => [`${item.label}|${item.value}|${item.unit}`, item])).values()],
    supportingEvidence: uniqueStrings(problems.flatMap((problem) => problem.supportingEvidence)),
    possibleCauses: uniqueStrings(problems.flatMap((problem) => problem.possibleCauses)),
    evidenceConfidence: noProblem ? "High for the checked reconciliations across the 14-day synthetic record set." : "High for deterministic calculations and source-linked movements; causes and possible revenue outcomes remain subject to owner review.",
    recommendedActions: uniqueStrings(problems.flatMap((problem) => problem.recommendedActions)),
    unresolvedQuestions: uniqueStrings(problems.flatMap((problem) => problem.unresolvedQuestions)),
    problems,
    findings: state.findings.size > 0 ? [...state.findings.values()] : problems.map((problem) => ({
      agentName: "Deterministic financial consolidation",
      classification: problem.classification,
      summary: `${problem.title}: ${problem.whatHappened}`,
      evidence: problem.supportingEvidence,
      sourceIds: problem.sourceIds,
      financialImpact: problem.financialImpact,
      possibleCauses: problem.possibleCauses,
      recommendations: problem.recommendedActions,
      unresolvedQuestions: problem.unresolvedQuestions,
    })),
  };
}

function recordsForSales(dataset: Dataset, status: string): string[] {
  return dataset.documents.find((document) => document.key === "sales")?.records.filter((record) => record.status === status).map((record) => record.id) ?? [];
}

export function createInvestigationRun(dataset: Dataset): InvestigationRun {
  const listeners = new Set<(event: InvestigationEvent) => void>();
  const events: InvestigationEvent[] = [];
  const state: InvestigationRunState = { dataset, calculations: calculateInvestigationNumbers(dataset), findings: new Map(), initialAnswers: new Set(), reviewAnswers: new Set(), reviewStarted: new Set(), intervals: new Map(), failed: false, finished: false };
  const id = randomUUID();

  const emit = (event: Omit<InvestigationEvent, "id" | "occurredAt">) => {
    const completeEvent: InvestigationEvent = { ...event, id: randomUUID(), occurredAt: now() };
    events.push(completeEvent);
    for (const listener of listeners) listener(completeEvent);
  };

  async function start() {
    try {
      const mozaik = await loadMozaik();
      const { defineRuntime, createAgent } = mozaik;
      const useOfflineMock = process.env.MOCK_INFERENCE === "true";
      // Offline mode does not inspect provider settings or require a provider key.
      const configuration = useOfflineMock
        ? { provider: "openai" as InferenceProvider, model: "offline-mock" }
        : getInferenceConfiguration();
      const modelName = useOfflineMock ? "offline-mock" : configuration.model;
      const reportProviderError = (error: unknown, agentName: string, attempts: number) => {
        if (state.failed || state.finished) return;
        state.failed = true;
        state.finished = true;
        const failure = classifyInferenceError(error);
        const report = buildReport(state, "incomplete", failure.reason);
        emit({ type: "report.ready", message: "A partial report preserves the evidence collected before the Gemini request failed.", report, details: { mozaikVersion: MOZAIK_VERSION, model: modelName, incomplete: true, failedAgent: agentName, attempts } });
        emit({ type: "investigation.incomplete", agent: agentName, status: "error", message: `Gemini could not complete ${agentName} after ${attempts} attempt${attempts === 1 ? "" : "s"} (${failure.reason}). Available findings were preserved. Run again to retry.`, details: { reason: failure.reason, failedAgent: agentName, attempts, retryable: failure.retryable } });
      };

      if (!useOfflineMock) {
        const requiredKey = configuration.provider === "gemini" ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
        if (!requiredKey) {
          const keyName = configuration.provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY";
          state.failed = true;
          state.finished = true;
          emit({ type: "investigation.error", message: `${keyName} is not configured for ${configuration.provider} inference. Set it in .env, choose another explicit provider, or run with MOCK_INFERENCE=true for the offline Mozaik demonstration.` });
          return;
        }
      }

      class SharedState extends mozaik.RuntimeState {
        dataset = state.dataset;
        findings = state.findings;
        investigationId = id;
      }

      const runtimeDefinition = defineRuntime<SharedState>();
      const runtimeState = new SharedState();
      const inferenceRunnerConfig = useOfflineMock
        ? { runner: createMockRunner(mozaik, state) }
        : configuration.provider === "gemini"
          ? { supportedModels: [createThrottledGeminiModel(mozaik, configuration.model, () => state.failed, reportProviderError, emit)] }
          : undefined;
      runtimeDefinition.initializeRuntime({ state: runtimeState, inferenceRunnerConfig });

      const agents: MozaikAgent[] = [];
      for (const definition of agentDefinitions) {
        let agent: MozaikAgent;
        const tools = [createRecordTool(dataset, emit, definition.name), createCalculationTool(dataset, state.calculations, emit, definition.name)];
        const handlers = createAgentHandlers(mozaik, state, emit, runtimeDefinition.sendMessage, runtimeDefinition.runLoop, modelName);
        agent = createAgent({ name: definition.name, capabilities: ["inference", "record-retrieval", "financial-calculation"], instruction: definition.instruction, tools, handlers });
        agents.push(agent);
      }

      for (const agent of agents) runtimeDefinition.join(agent);
      emit({ type: "investigation.started", message: `Started ${agents.length} concurrent Mozaik agents using ${useOfflineMock ? "offline mock inference" : `${configuration.provider} / ${modelName}`}.`, details: { mozaikVersion: MOZAIK_VERSION, provider: useOfflineMock ? "offline-mock" : configuration.provider, model: modelName, concurrentAgents: agents.length } });

      // runLoop is deliberately called once for every agent without awaiting the calls.
      // Mozaik gives each loop its own cursor, so the three investigations overlap.
      agents.forEach((agent, index) => {
        const definition = agentDefinitions[index];
        state.intervals.set(agent.getId(), { agentName: definition.name, startedAt: Date.now() });
        emit({ type: "agent.started", agent: definition.name, status: "active", message: `${definition.name} started its independent evidence review.` });
        try {
          runtimeDefinition.runLoop(agent.getId(), buildInitialPrompt(definition), tagInferenceInput(definition.name, { model: modelName, maxOutputTokens: 1600, reasoningEffort: "low", context: agent.getMemory().getContext(), tools: agent.getTools(), structuredOutput: { name: "investigation_finding", schema: responseSchema, strict: true }, streaming: false }));
        } catch (error) {
          emit({ type: "agent.error", agent: definition.name, status: "error", message: `${definition.name} could not start: ${error instanceof Error ? error.message : String(error)}` });
        }
      });
    } catch (error) {
      state.failed = true;
      state.finished = true;
      emit({ type: "investigation.error", message: error instanceof Error ? error.message : String(error) });
    }
  }

  return {
    id,
    events,
    isActive() { return !state.failed && !state.finished; },
    start() { void start(); },
    addListener(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}

async function loadMozaik(): Promise<MozaikModule> {
  // v6.0.0 exposes an ESM build beside its declared CommonJS entry.
  // Loading that published ESM file avoids a Node 20 CJS/ESM cloud-sdk mismatch.
  const moduleUrl = new URL("../node_modules/@mozaik-ai/core/dist/index.mjs", import.meta.url);
  return await import(moduleUrl.href) as MozaikModule;
}
