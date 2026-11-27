import assert from "node:assert/strict";
import { InvestigationAdmission } from "./limits";
import { scheduleRunCleanup } from "./run-retention";

function assertRejected(decision: ReturnType<InvestigationAdmission["tryAdmit"]>, reason: "capacity" | "rate-limit" | "daily-budget") {
  if (decision.allowed) throw new Error(`Expected ${reason} rejection`);
  assert.equal(decision.reason, reason);
}

function runAdmissionTests() {
  let now = Date.UTC(2026, 0, 1, 12);
  const admission = new InvestigationAdmission({ maxActive: 2, startsPerMinute: 2, dailyLiveBudget: 2, now: () => now });

  assert.equal(admission.tryAdmit(true).allowed, true);
  assert.equal(admission.tryAdmit(true).allowed, true);
  assertRejected(admission.tryAdmit(true), "capacity");
  admission.release();
  assertRejected(admission.tryAdmit(true), "rate-limit");

  now += 61_000;
  assertRejected(admission.tryAdmit(true), "daily-budget");

  const offlineAdmission = new InvestigationAdmission({ maxActive: 1, startsPerMinute: 10, dailyLiveBudget: 1, now: () => now });
  assert.equal(offlineAdmission.tryAdmit(false).allowed, true, "offline runs should not consume the live budget");
  offlineAdmission.release();
  assert.equal(offlineAdmission.tryAdmit(true).allowed, true);
  offlineAdmission.release();
  assertRejected(offlineAdmission.tryAdmit(true), "daily-budget");
}

function runRetentionTests() {
  let timerCallback: (() => void) | undefined;
  type FakeRun = { isActive(): boolean };
  const runs = new Map<string, FakeRun>();
  let active = true;
  const run: FakeRun = { isActive: () => active };
  runs.set("active", run);
  scheduleRunCleanup(runs, "active", run, 900_000, (callback) => { timerCallback = callback; });
  timerCallback?.();
  assert.equal(runs.has("active"), true, "active runs must never be removed by retention cleanup");
  active = false;
  timerCallback?.();
  assert.equal(runs.has("active"), false, "terminal runs should be removed after retention");

  let replacementTimer: (() => void) | undefined;
  const oldRun: FakeRun = { isActive: () => false };
  const newRun = { isActive: () => true };
  runs.set("replaced", newRun);
  scheduleRunCleanup(runs, "replaced", oldRun, 900_000, (callback) => { replacementTimer = callback; });
  replacementTimer?.();
  assert.equal(runs.get("replaced"), newRun, "a stale cleanup timer must not delete a replacement run");
}

runAdmissionTests();
runRetentionTests();
console.log("resource protection cases: capacity, rate limit, daily live budget, and terminal retention passed");
