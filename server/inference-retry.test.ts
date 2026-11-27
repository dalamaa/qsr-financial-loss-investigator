import assert from "node:assert/strict";
import { classifyInferenceError, retryInferenceRequest, type InferenceRetryEvent } from "./investigation";

function providerError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

async function runTests() {
  const retryEvents: InferenceRetryEvent[] = [];
  const delays: number[] = [];
  let attempts = 0;
  let limiterCalls = 0;
  const successfulValue = await retryInferenceRequest(async () => {
    attempts += 1;
    if (attempts === 1) throw providerError(503, "UNAVAILABLE");
    return "successful response";
  }, {
    agentName: "Procurement Intelligence",
    waitForSlot: async () => { limiterCalls += 1; },
    sleep: async (milliseconds) => { delays.push(milliseconds); },
    random: () => 0,
    onRetry: (event) => retryEvents.push(event),
  });
  assert.equal(successfulValue, "successful response");
  assert.equal(attempts, 2);
  assert.equal(limiterCalls, 2);
  assert.deepEqual(delays, [2_000]);
  assert.equal(retryEvents[0]?.agentName, "Procurement Intelligence");
  assert.equal(retryEvents[0]?.attempt, 2);

  attempts = 0;
  delays.length = 0;
  retryEvents.length = 0;
  await assert.rejects(() => retryInferenceRequest(async () => {
    attempts += 1;
    throw providerError(503, "service unavailable");
  }, { sleep: async (milliseconds) => { delays.push(milliseconds); }, random: () => 0, onRetry: (event) => retryEvents.push(event) }));
  assert.equal(attempts, 4);
  assert.deepEqual(delays, [2_000, 4_000, 8_000]);
  assert.deepEqual(retryEvents.map((event) => event.attempt), [2, 3, 4]);

  attempts = 0;
  retryEvents.length = 0;
  await assert.rejects(() => retryInferenceRequest(async () => {
    attempts += 1;
    throw providerError(400, "invalid request");
  }, { sleep: async () => undefined, onRetry: (event) => retryEvents.push(event) }));
  assert.equal(attempts, 1);
  assert.equal(retryEvents.length, 0);

  const dailyQuota = classifyInferenceError(providerError(429, "Requests per day quota exhausted"));
  assert.equal(dailyQuota.retryable, false);
  assert.match(dailyQuota.reason, /daily Gemini quota/);

  const rateLimit = classifyInferenceError(providerError(429, "Too many requests"));
  assert.equal(rateLimit.retryable, true);

  const providerInstruction = classifyInferenceError(Object.assign(providerError(503, "UNAVAILABLE"), {
    details: [{ retryDelay: "7s" }],
  }));
  assert.equal(providerInstruction.providerDelayMs, 7_000);

  console.log("inference retry cases: temporary recovery, exhausted retries, permanent errors, and quota classification passed");
}

void runTests();
