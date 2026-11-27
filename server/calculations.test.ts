import assert from "node:assert/strict";
import { createDataset } from "../src/data";
import { calculateInvestigationNumbers } from "../src/calculations";
import { createInvestigationRun } from "./investigation";

async function waitForCompletion(run: ReturnType<typeof createInvestigationRun>): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (run.events.some((event) => event.type === "investigation.completed" || event.type === "investigation.error")) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out waiting for the offline investigation");
}

async function main() {
  process.env.MOCK_INFERENCE = "true";

  const healthy = createDataset("baseline");
  const healthyNumbers = calculateInvestigationNumbers(healthy);
  assert.equal(healthyNumbers.supplierShortfalls.length, 0, "healthy records should not show a supplier shortfall");
  assert.equal(healthyNumbers.stockVariances.length, 0, "healthy records should reconcile stock movements");
  assert.equal(healthyNumbers.exposure, 0, "healthy records should have no unexplained exposure");

  const risingCosts = calculateInvestigationNumbers(createDataset("rising-costs"));
  assert.ok(risingCosts.costChanges.length > 0, "rising-costs should create a deterministic unit cost change");
  assert.ok(risingCosts.costChanges.some((item) => item.method.includes("33.3%")), "cost change should include dated percentage detail");
  assert.ok(risingCosts.recipeComparisons.some((item) => item.product === "Chicken shawarma" && item.costChange > 0 && item.marginChange < 0), "recipe cost and margin impact should be calculated");

  const slowSales = calculateInvestigationNumbers(createDataset("slow-sales-waste"));
  assert.ok(slowSales.waste > healthyNumbers.waste, "slow-sales-waste should increase documented waste");

  const stockDiscrepancy = calculateInvestigationNumbers(createDataset("stock-discrepancy"));
  assert.ok(stockDiscrepancy.stockVariances.length > 0, "stock-discrepancy should create an unexplained movement");

  const combined = createDataset("combined");
  assert.ok((combined.documents.find((document) => document.key === "sales")?.records.length ?? 0) >= 14, "mixed scenario should cover daily sales history");
  assert.ok((combined.documents.find((document) => document.key === "purchases")?.records.length ?? 0) >= 14, "mixed scenario should cover daily purchase history");
  const combinedNumbers = calculateInvestigationNumbers(combined);
  assert.equal(combinedNumbers.confirmedProcurementLosses.length, 0, "short deliveries paid only to received quantity should not be cash losses");
  assert.ok(combinedNumbers.exposure > 0, "mixed scenario should retain separate unexplained stock exposure");

  const run = createInvestigationRun(combined);
  run.start();
  await waitForCompletion(run);
  const completion = run.events.find((event) => event.type === "investigation.completed");
  assert.ok(completion, "offline run should complete");
  assert.equal(completion?.details?.concurrent, true, "completion should report concurrent agent execution");
  assert.ok(run.events.filter((event) => event.type === "conclusion.revised").length >= 3, "each agent should revise after peer evidence");
  assert.ok(run.events.some((event) => event.type === "question.sent"), "agents should exchange evidence through the runtime");
  const reportEvent = run.events.find((event) => event.type === "report.ready");
  assert.ok(reportEvent, "offline run should produce a structured report");
  assert.deepEqual(new Set(reportEvent?.report?.findings.map((finding) => finding.agentName)), new Set([
    "Procurement Intelligence",
    "Stock & Production Intelligence",
    "Sales & Financial Intelligence",
  ]), "final report should preserve each investigator's final finding");
  assert.ok(reportEvent?.report?.problems.some((problem) => problem.title.includes("price changes")), "report should consolidate the price and margin problem");
  assert.ok(reportEvent?.report?.problems.some((problem) => problem.title.includes("overpayment")), "report should separate delivery shortfalls from cash losses");

  console.log("calculation cases: healthy, rising costs, slow sales/waste, and stock discrepancy passed");
  console.log("offline Mozaik run: concurrent peer review and structured report passed");
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
