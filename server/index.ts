import { createReadStream } from "node:fs";
import { stat, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import { createInvestigationRun, type InvestigationRun } from "./investigation";
import { InvestigationAdmission } from "./limits";
import { scheduleRunCleanup } from "./run-retention";
import type { Dataset, InvestigationEvent } from "../src/types";

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "localhost";
const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const staticRoot = join(projectRoot, "dist");
const runs = new Map<string, InvestigationRun>();
const retentionMinutes = boundedInteger(process.env.INVESTIGATION_RETENTION_MINUTES, 15, 1, 1_440);
const admission = new InvestigationAdmission({
  maxActive: boundedInteger(process.env.MAX_ACTIVE_INVESTIGATIONS, 2, 1, 10),
  startsPerMinute: boundedInteger(process.env.INVESTIGATION_RATE_LIMIT_PER_MINUTE, 2, 1, 60),
  dailyLiveBudget: boundedInteger(process.env.DAILY_LIVE_INVESTIGATION_BUDGET, 10, 1, 10_000),
});
const terminalEventTypes = new Set(["investigation.completed", "investigation.incomplete", "investigation.error"]);

function boundedInteger(value: string | undefined, fallback: number, minimum: number, maximum: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

function json(response: ServerResponse, status: number, value: unknown, headers: Record<string, string> = {}) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(value));
}

function corsHeaders(request: IncomingMessage): Record<string, string> {
  const origin = request.headers.origin;
  if (!origin) return {};
  const configuredOrigin = process.env.ALLOWED_ORIGIN?.trim();
  const localOrigin = new Set(["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"]);
  if ((configuredOrigin && origin === configuredOrigin) || (!configuredOrigin && localOrigin.has(origin))) return { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  return {};
}

function liveProviderConfigured(): boolean {
  const provider = (process.env.INFERENCE_PROVIDER ?? "openai").toLowerCase();
  return provider === "gemini" ? Boolean(process.env.GEMINI_API_KEY) : provider === "openai" ? Boolean(process.env.OPENAI_API_KEY) : false;
}

function sendEvent(response: ServerResponse, event: InvestigationEvent) {
  response.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function requestBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > 10_000_000) throw new Error("Request body is too large");
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function isDataset(value: unknown): value is Dataset {
  if (!value || typeof value !== "object") return false;
  const dataset = value as Partial<Dataset>;
  return Array.isArray(dataset.documents) && typeof dataset.dateRange === "object";
}

async function serveStatic(requestPath: string, response: ServerResponse) {
  const requestedPath = requestPath === "/" ? "/index.html" : requestPath;
  const safePath = normalize(requestedPath).replace(/^([/\\])+/, "");
  const filePath = join(staticRoot, safePath);
  const rootPrefix = `${staticRoot}/`;
  if (!filePath.startsWith(rootPrefix)) {
    json(response, 403, { error: "Forbidden" });
    return;
  }

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error("Not a file");
    const contentType = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json" }[extname(filePath)] ?? "application/octet-stream";
    response.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-cache" });
    createReadStream(filePath).pipe(response);
  } catch {
    try {
      const index = await readFile(join(staticRoot, "index.html"));
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      response.end(index);
    } catch {
      json(response, 404, { error: "Frontend build not found. Run npm run build first." });
    }
  }
}

const server = createServer(async (request, response) => {
  const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

  if (request.method === "OPTIONS") {
    const headers = corsHeaders(request);
    if (request.headers.origin && !headers["Access-Control-Allow-Origin"]) {
      json(response, 403, { error: "This origin is not allowed." });
      return;
    }
    response.writeHead(204, { ...headers, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" });
    response.end();
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/health") {
    json(response, 200, { ok: true, service: "qsr-financial-loss-investigator", mozaikVersion: "6.0.0", mode: process.env.MOCK_INFERENCE === "true" ? "offline-demo" : "live-ai" });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/investigations") {
    let releaseAdmission: () => void = () => undefined;
    try {
      const body = await requestBody(request) as { dataset?: unknown };
      if (!isDataset(body.dataset)) {
        json(response, 400, { error: "A valid active dataset is required." });
        return;
      }
      const liveInference = process.env.MOCK_INFERENCE !== "true";
      if (liveInference && !liveProviderConfigured()) {
        json(response, 503, { error: "Live inference is not configured for the selected provider. Configure its server-side API key or enable offline mode explicitly." }, { "Retry-After": "60" });
        return;
      }
      const decision = admission.tryAdmit(liveInference);
      if (!decision.allowed) {
        json(response, decision.status, { error: decision.message, code: decision.reason, retryAfterSeconds: decision.retryAfterSeconds }, { "Retry-After": String(decision.retryAfterSeconds) });
        return;
      }
      let released = false;
      releaseAdmission = () => {
        if (released) return;
        released = true;
        admission.release();
      };
      const run = createInvestigationRun(body.dataset);
      runs.set(run.id, run);
      let removeTerminalListener: () => void = () => undefined;
      removeTerminalListener = run.addListener((event) => {
        if (!terminalEventTypes.has(event.type)) return;
        releaseAdmission();
        removeTerminalListener();
        scheduleRunCleanup(runs, run.id, run, retentionMinutes * 60_000);
      });
      run.start();
      json(response, 202, { investigationId: run.id });
      return;
    } catch (error) {
      releaseAdmission();
      json(response, 400, { error: error instanceof Error ? error.message : "Invalid JSON request" });
      return;
    }
  }

  const eventsMatch = requestUrl.pathname.match(/^\/api\/investigations\/([^/]+)\/events$/);
  if (request.method === "GET" && eventsMatch) {
    const run = runs.get(eventsMatch[1]);
    if (!run) {
      json(response, 404, { error: "Investigation not found." });
      return;
    }
    response.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", ...corsHeaders(request), "X-Accel-Buffering": "no" });
    // Keep browser and reverse-proxy connections alive while Gemini requests wait in the limiter.
    const heartbeat = setInterval(() => {
      if (!response.writableEnded) response.write(`: heartbeat ${Date.now()}\n\n`);
    }, 10_000);
    for (const event of run.events) sendEvent(response, event);
    if (run.events.some((event) => event.type === "investigation.completed" || event.type === "investigation.incomplete" || event.type === "investigation.error")) {
      clearInterval(heartbeat);
      response.end();
      return;
    }
    let removeListener: () => void = () => undefined;
    removeListener = run.addListener((event) => {
      sendEvent(response, event);
      if (event.type === "investigation.completed" || event.type === "investigation.incomplete" || event.type === "investigation.error") {
        removeListener();
        clearInterval(heartbeat);
        response.end();
      }
    });
    request.on("close", () => {
      removeListener();
      clearInterval(heartbeat);
    });
    return;
  }

  if (request.method === "GET") {
    await serveStatic(requestUrl.pathname, response);
    return;
  }

  json(response, 405, { error: "Method not allowed" });
});

// Investigations may wait several minutes when honoring a free-tier request budget.
// There is no server-side execution timeout; the SSE heartbeat keeps the connection active.
server.requestTimeout = 0;
server.timeout = 0;
server.keepAliveTimeout = 0;

server.listen(port, host, () => {
  console.log(`QSR Financial-Loss Investigator server listening on http://${host}:${port}`);
  const provider = process.env.INFERENCE_PROVIDER || "openai";
  const model = provider === "gemini" ? process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" : process.env.MOZAIK_MODEL || "gpt-5.4-mini";
  console.log(`Inference mode: ${process.env.MOCK_INFERENCE === "true" ? "offline mock" : `${provider} via Mozaik (${model})`}`);
});
