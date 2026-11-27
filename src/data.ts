import { calculateDatasetMetrics } from "./calculations";
import type { BusinessDocument, Dataset, DocumentKey, ScenarioKey } from "./types";

const dateRange = { from: "2026-11-03", to: "2026-11-16" };

const ingredients = [
  { id: "ING-001", date: "2026-11-03", summary: "Chicken · 600 g unit", name: "Chicken", unit: "kg", unitCost: 4200, shelfLifeDays: 3 },
  { id: "ING-002", date: "2026-11-03", summary: "Hot dogs · 45 g unit", name: "Hot dogs", unit: "pack", unitCost: 5600, shelfLifeDays: 14 },
  { id: "ING-003", date: "2026-11-03", summary: "Tortilla wraps · 6 in pack", name: "Tortilla wraps", unit: "pack", unitCost: 2800, shelfLifeDays: 7 },
  { id: "ING-004", date: "2026-11-03", summary: "Cabbage · washed", name: "Cabbage", unit: "kg", unitCost: 1800, shelfLifeDays: 5 },
  { id: "ING-005", date: "2026-11-03", summary: "Sauce · 1 L bottle", name: "Sauce", unit: "L", unitCost: 3200, shelfLifeDays: 30 },
  { id: "ING-006", date: "2026-11-03", summary: "Fries · 2.5 kg carton", name: "Fries", unit: "kg", unitCost: 2600, shelfLifeDays: 90 },
  { id: "ING-007", date: "2026-11-03", summary: "Yoghurt · 1 L bottle", name: "Yoghurt", unit: "L", unitCost: 3900, shelfLifeDays: 14 },
  { id: "ING-008", date: "2026-11-03", summary: "Granola · 1 kg bag", name: "Granola", unit: "kg", unitCost: 5200, shelfLifeDays: 45 },
  { id: "ING-009", date: "2026-11-03", summary: "Fruit · mixed cut", name: "Fruit", unit: "kg", unitCost: 3400, shelfLifeDays: 4 },
];

const documents: BusinessDocument[] = [
  {
    key: "menu",
    label: "Menu & recipes",
    description: "Standard recipes and selling prices used for expected usage.",
    records: [
      { id: "REC-001", date: "2026-11-03", summary: "Chicken shawarma", product: "Chicken shawarma", price: 4500, recipe: "200 g chicken · 1 wrap · 50 g cabbage · 40 ml sauce", sourceType: "recipe" },
      { id: "REC-002", date: "2026-11-03", summary: "Grilled chicken & fries", product: "Grilled chicken & fries", price: 7200, recipe: "600 g chicken · 150 g fries · 30 ml sauce", sourceType: "recipe" },
      { id: "REC-003", date: "2026-11-03", summary: "Parfait", product: "Parfait", price: 3500, recipe: "250 ml yoghurt · 60 g granola · 100 g fruit", sourceType: "recipe" },
      { id: "REC-004", date: "2026-11-03", summary: "Bottled yoghurt", product: "Bottled yoghurt", price: 1800, recipe: "250 ml yoghurt", sourceType: "recipe" },
    ],
  },
  {
    key: "ingredients",
    label: "Ingredient master",
    description: "Unit costs and shelf-life assumptions for the nine tracked ingredients.",
    records: ingredients,
  },
  {
    key: "suppliers",
    label: "Supplier price lists",
    description: "Quoted prices and lead times from the restaurant's suppliers.",
    records: [
      { id: "SUP-001", date: "2026-11-03", summary: "Olam Foods · chicken", supplier: "Olam Foods", ingredient: "Chicken", quotedUnitCost: 4200, leadTimeDays: 1, reliability: "94%" },
      { id: "SUP-002", date: "2026-11-10", summary: "Olam Foods · chicken", supplier: "Olam Foods", ingredient: "Chicken", quotedUnitCost: 4200, leadTimeDays: 1, reliability: "94%" },
      { id: "SUP-003", date: "2026-11-03", summary: "Fresh Basket · produce", supplier: "Fresh Basket", ingredient: "Cabbage / fruit", quotedUnitCost: 1800, leadTimeDays: 2, reliability: "96%" },
      { id: "SUP-004", date: "2026-11-03", summary: "Green Field · chicken alternative", supplier: "Green Field Foods", ingredient: "Chicken", quotedUnitCost: 4500, leadTimeDays: 2, reliability: "92%" },
    ],
  },
  {
    key: "purchases",
    label: "Purchases & deliveries",
    description: "Purchase orders reconciled against quantities actually received.",
    records: [
      { id: "PO-1103", date: "2026-11-03", summary: "Chicken delivery · 20 kg received", ingredient: "Chicken", orderedQty: 20, receivedQty: 20, invoicedQty: 20, paidQty: 20, unit: "kg", unitCost: 4200, supplier: "Olam Foods", status: "matched" },
      { id: "PO-1110", date: "2026-11-10", summary: "Chicken delivery · 20 kg received", ingredient: "Chicken", orderedQty: 20, receivedQty: 20, invoicedQty: 20, paidQty: 20, unit: "kg", unitCost: 4200, supplier: "Olam Foods", status: "matched" },
      { id: "PO-1112", date: "2026-11-12", summary: "Yoghurt delivery · 12 L received", ingredient: "Yoghurt", orderedQty: 12, receivedQty: 12, invoicedQty: 12, paidQty: 12, unit: "L", unitCost: 3900, supplier: "Dairy Direct", status: "matched" },
      { id: "PO-1115", date: "2026-11-15", summary: "Produce delivery · 10 kg received", ingredient: "Fruit", orderedQty: 10, receivedQty: 10, invoicedQty: 10, paidQty: 10, unit: "kg", unitCost: 3400, supplier: "Fresh Basket", status: "matched" },
      { id: "PO-1116", date: "2026-11-16", summary: "Chicken delivery · 8 kg received", ingredient: "Chicken", orderedQty: 8, receivedQty: 8, invoicedQty: 8, paidQty: 8, unit: "kg", unitCost: 4200, supplier: "Olam Foods", status: "matched" },
    ],
  },
  {
    key: "stock",
    label: "Daily stock records",
    description: "Opening counts, receipts, and closing counts for tracked ingredients.",
    records: [
      { id: "STK-1110", date: "2026-11-10", summary: "Chicken stock close", ingredient: "Chicken", openingQty: 4, receivedQty: 20, closingQty: 14.4, unit: "kg", countedBy: "Amina", sourceType: "physical count" },
      { id: "STK-1110B", date: "2026-11-10", summary: "Hot dogs stock close", ingredient: "Hot dogs", openingQty: 8, receivedQty: 0, closingQty: 0, unit: "pack", countedBy: "Amina", sourceType: "physical count" },
      { id: "STK-1114", date: "2026-11-14", summary: "Fruit stock close", ingredient: "Fruit", openingQty: 5, receivedQty: 10, closingQty: 13.2, unit: "kg", countedBy: "Chidi", sourceType: "physical count" },
      { id: "STK-1116", date: "2026-11-16", summary: "Chicken stock close", ingredient: "Chicken", openingQty: 4, receivedQty: 8, closingQty: 8, unit: "kg", countedBy: "Chidi", sourceType: "physical count" },
    ],
  },
  {
    key: "production",
    label: "Production records",
    description: "Recorded production counts and ingredient usage by day.",
    records: [
      { id: "PRD-1110", date: "2026-11-10", summary: "Monday prep · 24 shawarmas", product: "Chicken shawarma", producedQty: 24, chickenUsedKg: 4.8, recordedBy: "Chidi", note: "Normal prep" },
      { id: "PRD-1110B", date: "2026-11-10", summary: "Monday prep · 8 grilled meals", product: "Grilled chicken & fries", producedQty: 8, chickenUsedKg: 4.8, recordedBy: "Chidi", note: "Normal prep" },
      { id: "PRD-1114", date: "2026-11-14", summary: "Friday prep · 18 parfaits", product: "Parfait", producedQty: 18, yoghurtUsedL: 4.5, fruitUsedKg: 1.8, recordedBy: "Amina", note: "High prep" },
      { id: "PRD-1116", date: "2026-11-16", summary: "Sunday prep · 20 shawarmas", product: "Chicken shawarma", producedQty: 20, chickenUsedKg: 4, recordedBy: "Chidi", note: "Normal prep" },
    ],
  },
  {
    key: "sales",
    label: "Sales & revenue",
    description: "Recorded sales, revenue, discounts, and payment status.",
    records: [
      { id: "SAL-1110", date: "2026-11-10", summary: "Monday sales · 31 orders", orders: 31, shawarmaQty: 18, grilledQty: 7, parfaitQty: 4, yoghurtQty: 2, hotDogQty: 6, grossRevenue: 160300, discount: 4200, netRevenue: 156100, status: "closed" },
      { id: "SAL-1114", date: "2026-11-14", summary: "Friday sales · 47 orders", orders: 47, shawarmaQty: 25, grilledQty: 10, parfaitQty: 7, yoghurtQty: 5, hotDogQty: 0, grossRevenue: 232500, discount: 3500, netRevenue: 229000, status: "closed" },
      { id: "SAL-1116", date: "2026-11-16", summary: "Sunday sales · 26 orders", orders: 26, shawarmaQty: 16, grilledQty: 5, parfaitQty: 3, yoghurtQty: 2, hotDogQty: 0, grossRevenue: 131500, discount: 2200, netRevenue: 129300, status: "closed" },
    ],
  },
  {
    key: "waste",
    label: "Waste & spoilage",
    description: "Verified waste, spoilage reasons, and disposal costs.",
    records: [
      { id: "WST-1110", date: "2026-11-10", summary: "2 hot dogs · prep error", ingredient: "Hot dogs", quantity: 2, unit: "pack", cost: 11200, reason: "prep error", verifiedBy: "Amina" },
      { id: "WST-1113", date: "2026-11-13", summary: "2.6 kg chicken · chiller fault", ingredient: "Chicken", quantity: 2.6, unit: "kg", cost: 10920, reason: "spoilage", verifiedBy: "Chidi" },
      { id: "WST-1114", date: "2026-11-14", summary: "1.8 kg fruit · over-prep", ingredient: "Fruit", quantity: 1.8, unit: "kg", cost: 6120, reason: "over-prep", verifiedBy: "Amina" },
    ],
  },
  {
    key: "returns",
    label: "Returns & cancellations",
    description: "Order exceptions that can explain a production-to-sales gap.",
    records: [
      { id: "RET-1110", date: "2026-11-10", summary: "2 cancelled shawarmas", product: "Chicken shawarma", quantity: 2, value: 9000, reason: "late delivery", resolution: "refunded" },
      { id: "RET-1114", date: "2026-11-14", summary: "1 parfait returned", product: "Parfait", quantity: 1, value: 3500, reason: "quality complaint", resolution: "replaced" },
    ],
  },
  {
    key: "incidents",
    label: "Operational incidents",
    description: "Equipment and operating notes that add context to the numbers.",
    records: [
      { id: "INC-1113", date: "2026-11-13", summary: "Chiller temperature alarm", area: "Cold storage", severity: "high", status: "maintenance booked", detail: "Temperature held at 9°C for 3h 20m." },
      { id: "INC-1110", date: "2026-11-10", summary: "Prep station retraining", area: "Kitchen", severity: "medium", status: "open", detail: "Two hot dogs discarded after incorrect prep." },
      { id: "INC-1115", date: "2026-11-15", summary: "POS sync delay", area: "Front counter", severity: "low", status: "resolved", detail: "Sync recovered after 14 minutes." },
    ],
  },
];

interface DailyHistoryRow {
  date: string;
  orders: number;
  shawarmaQty: number;
  grilledQty: number;
  parfaitQty: number;
  yoghurtQty: number;
  hotDogQty: number;
  grossRevenue: number;
  discount: number;
  netRevenue: number;
  chickenUsedKg: number;
  yoghurtUsedL: number;
  fruitUsedKg: number;
  chickenReceivedKg: number;
  fruitWasteKg?: number;
}

const dailyHistoryRows: DailyHistoryRow[] = [
  { date: "2026-11-03", orders: 22, shawarmaQty: 12, grilledQty: 4, parfaitQty: 2, yoghurtQty: 1, hotDogQty: 2, grossRevenue: 103000, discount: 2000, netRevenue: 101000, chickenUsedKg: 4.8, yoghurtUsedL: 0.75, fruitUsedKg: 0.2, chickenReceivedKg: 6 },
  { date: "2026-11-04", orders: 24, shawarmaQty: 13, grilledQty: 5, parfaitQty: 3, yoghurtQty: 1, hotDogQty: 3, grossRevenue: 115500, discount: 2500, netRevenue: 113000, chickenUsedKg: 5.6, yoghurtUsedL: 1, fruitUsedKg: 0.3, chickenReceivedKg: 6, fruitWasteKg: 0.6 },
  { date: "2026-11-05", orders: 18, shawarmaQty: 10, grilledQty: 3, parfaitQty: 2, yoghurtQty: 1, hotDogQty: 2, grossRevenue: 85000, discount: 1500, netRevenue: 83500, chickenUsedKg: 3.8, yoghurtUsedL: 0.75, fruitUsedKg: 0.2, chickenReceivedKg: 6 },
  { date: "2026-11-06", orders: 26, shawarmaQty: 15, grilledQty: 5, parfaitQty: 3, yoghurtQty: 2, hotDogQty: 4, grossRevenue: 123000, discount: 2000, netRevenue: 121000, chickenUsedKg: 6, yoghurtUsedL: 1.25, fruitUsedKg: 0.3, chickenReceivedKg: 8 },
  { date: "2026-11-07", orders: 29, shawarmaQty: 17, grilledQty: 6, parfaitQty: 4, yoghurtQty: 2, hotDogQty: 5, grossRevenue: 140000, discount: 3000, netRevenue: 137000, chickenUsedKg: 7, yoghurtUsedL: 1.5, fruitUsedKg: 0.4, chickenReceivedKg: 8, fruitWasteKg: 0.5 },
  { date: "2026-11-08", orders: 21, shawarmaQty: 11, grilledQty: 4, parfaitQty: 2, yoghurtQty: 1, hotDogQty: 3, grossRevenue: 98000, discount: 1500, netRevenue: 96500, chickenUsedKg: 4.6, yoghurtUsedL: 0.75, fruitUsedKg: 0.2, chickenReceivedKg: 6 },
  { date: "2026-11-09", orders: 23, shawarmaQty: 13, grilledQty: 4, parfaitQty: 3, yoghurtQty: 1, hotDogQty: 2, grossRevenue: 108000, discount: 1800, netRevenue: 106200, chickenUsedKg: 5, yoghurtUsedL: 1, fruitUsedKg: 0.3, chickenReceivedKg: 6, fruitWasteKg: 0.8 },
  { date: "2026-11-10", orders: 31, shawarmaQty: 18, grilledQty: 7, parfaitQty: 4, yoghurtQty: 2, hotDogQty: 6, grossRevenue: 160300, discount: 4200, netRevenue: 156100, chickenUsedKg: 9.6, yoghurtUsedL: 1, fruitUsedKg: 0.4, chickenReceivedKg: 20 },
  { date: "2026-11-11", orders: 19, shawarmaQty: 10, grilledQty: 3, parfaitQty: 2, yoghurtQty: 1, hotDogQty: 2, grossRevenue: 90000, discount: 2000, netRevenue: 88000, chickenUsedKg: 3.8, yoghurtUsedL: 0.75, fruitUsedKg: 0.2, chickenReceivedKg: 6, fruitWasteKg: 0.4 },
  { date: "2026-11-12", orders: 14, shawarmaQty: 8, grilledQty: 2, parfaitQty: 2, yoghurtQty: 2, hotDogQty: 0, grossRevenue: 67500, discount: 1500, netRevenue: 66000, chickenUsedKg: 2.8, yoghurtUsedL: 1, fruitUsedKg: 0.2, chickenReceivedKg: 6 },
  { date: "2026-11-13", orders: 20, shawarmaQty: 11, grilledQty: 4, parfaitQty: 3, yoghurtQty: 1, hotDogQty: 2, grossRevenue: 98000, discount: 1800, netRevenue: 96200, chickenUsedKg: 4.6, yoghurtUsedL: 1, fruitUsedKg: 0.3, chickenReceivedKg: 6 },
  { date: "2026-11-14", orders: 47, shawarmaQty: 25, grilledQty: 10, parfaitQty: 7, yoghurtQty: 5, hotDogQty: 0, grossRevenue: 232500, discount: 3500, netRevenue: 229000, chickenUsedKg: 11, yoghurtUsedL: 3, fruitUsedKg: 1.8, chickenReceivedKg: 12 },
  { date: "2026-11-15", orders: 25, shawarmaQty: 14, grilledQty: 5, parfaitQty: 3, yoghurtQty: 2, hotDogQty: 3, grossRevenue: 121000, discount: 2200, netRevenue: 118800, chickenUsedKg: 5.8, yoghurtUsedL: 1.25, fruitUsedKg: 0.3, chickenReceivedKg: 8 },
  { date: "2026-11-16", orders: 26, shawarmaQty: 16, grilledQty: 5, parfaitQty: 3, yoghurtQty: 2, hotDogQty: 0, grossRevenue: 131500, discount: 2200, netRevenue: 129300, chickenUsedKg: 4, yoghurtUsedL: 1.25, fruitUsedKg: 0.3, chickenReceivedKg: 8 },
];

function addDailyHistory(cloned: BusinessDocument[]): void {
  const sales = cloned.find((document) => document.key === "sales");
  const purchases = cloned.find((document) => document.key === "purchases");
  const production = cloned.find((document) => document.key === "production");
  const stock = cloned.find((document) => document.key === "stock");
  const waste = cloned.find((document) => document.key === "waste");
  let chickenOpening = 4;

  for (const row of dailyHistoryRows) {
    if (sales && !sales.records.some((record) => record.date === row.date)) {
      sales.records.push({ id: `HST-SAL-${row.date.slice(5).replace("-", "")}`, date: row.date, summary: `Daily sales · ${row.orders} orders`, orders: row.orders, shawarmaQty: row.shawarmaQty, grilledQty: row.grilledQty, parfaitQty: row.parfaitQty, yoghurtQty: row.yoghurtQty, hotDogQty: row.hotDogQty, grossRevenue: row.grossRevenue, discount: row.discount, netRevenue: row.netRevenue, status: "closed" });
    }

    const hasChickenProduction = production?.records.some((record) => record.date === row.date && typeof record.chickenUsedKg === "number");
    if (production && !hasChickenProduction) {
      production.records.push({ id: `HST-PRD-${row.date.slice(5).replace("-", "")}`, date: row.date, summary: `Daily prep · ${row.orders} orders`, product: "Daily mixed prep", producedQty: row.orders, chickenUsedKg: row.chickenUsedKg, yoghurtUsedL: row.date === "2026-11-14" ? 0 : row.yoghurtUsedL, fruitUsedKg: row.date === "2026-11-14" ? 0 : row.fruitUsedKg, recordedBy: "Daily close", note: "Aggregated daily production" });
    }

    const existingChickenStock = stock?.records.find((record) => record.date === row.date && record.ingredient === "Chicken");
    if (existingChickenStock) {
      chickenOpening = typeof existingChickenStock.closingQty === "number" ? existingChickenStock.closingQty : chickenOpening;
    } else if (stock) {
      const chickenWaste = waste?.records.filter((record) => record.date === row.date && record.ingredient === "Chicken").reduce((sum, record) => sum + (typeof record.quantity === "number" ? record.quantity : 0), 0) ?? 0;
      const closing = Math.round((chickenOpening + row.chickenReceivedKg - row.chickenUsedKg - chickenWaste) * 100) / 100;
      stock.records.push({ id: `HST-STK-${row.date.slice(5).replace("-", "")}`, date: row.date, summary: "Chicken stock close · daily count", ingredient: "Chicken", openingQty: chickenOpening, receivedQty: row.chickenReceivedKg, closingQty: closing, unit: "kg", countedBy: "Daily close", sourceType: "physical count" });
      chickenOpening = closing;
    }

    if (purchases && !purchases.records.some((record) => record.date === row.date)) {
      purchases.records.push({ id: `HST-PO-${row.date.slice(5).replace("-", "")}`, date: row.date, summary: `Chicken delivery · ${row.chickenReceivedKg} kg received`, ingredient: "Chicken", orderedQty: row.chickenReceivedKg, receivedQty: row.chickenReceivedKg, invoicedQty: row.chickenReceivedKg, paidQty: row.chickenReceivedKg, unit: "kg", unitCost: 4200, supplier: "Olam Foods", status: "matched" });
    }

    if (waste && row.fruitWasteKg && !waste.records.some((record) => record.date === row.date)) {
      waste.records.push({ id: `HST-WST-${row.date.slice(5).replace("-", "")}`, date: row.date, summary: `${row.fruitWasteKg} kg fruit · daily close`, ingredient: "Fruit", quantity: row.fruitWasteKg, unit: "kg", cost: Math.round(row.fruitWasteKg * 3400), reason: "spoilage", verifiedBy: "Daily close" });
    }
  }
}

const scenarioLabels: Record<ScenarioKey, string> = {
  baseline: "Healthy baseline",
  "supplier-shortage": "Supplier shortage",
  spoilage: "Equipment failure & spoilage",
  "unrecorded-sales": "Possible unrecorded sales",
  "rising-costs": "Rising ingredient costs",
  "slow-sales-waste": "Slow sales & excess waste",
  "stock-discrepancy": "Unexplained stock discrepancy",
  combined: "Multiple simultaneous problems",
};

export const scenarioOptions: { key: ScenarioKey; label: string }[] = Object.entries(scenarioLabels).map(([key, label]) => ({ key: key as ScenarioKey, label }));

function cloneDocuments(): BusinessDocument[] {
  return structuredClone(documents);
}

export function createDataset(scenario: ScenarioKey = "combined"): Dataset {
  const cloned = cloneDocuments();

  if (scenario === "baseline") {
    const waste = cloned.find((document) => document.key === "waste");
    if (waste) waste.records = waste.records.filter((record) => record.id === "WST-1110");
  } else {
    const stock = cloned.find((document) => document.key === "stock");
    const fruitClose = stock?.records.find((record) => record.id === "STK-1114");
    if (fruitClose) fruitClose.closingQty = 11.4;
  }

  if (scenario === "spoilage" || scenario === "combined") {
    const incidents = cloned.find((document) => document.key === "incidents");
    incidents?.records.push({ id: "INC-1116", date: "2026-11-16", summary: "Chiller reset not logged", area: "Cold storage", severity: "high", status: "open", detail: "Repeated 8°C reading after maintenance visit." });
  }

  if (scenario === "unrecorded-sales" || scenario === "combined") {
    const sales = cloned.find((document) => document.key === "sales");
    sales?.records.push({ id: "SAL-1113", date: "2026-11-13", summary: "POS sync gap · 6 orders", orders: 6, shawarmaQty: 4, grilledQty: 1, parfaitQty: 1, yoghurtQty: 0, hotDogQty: 0, grossRevenue: 22500, discount: 0, netRevenue: 22500, status: "sync gap" });
  }

  if (scenario === "supplier-shortage" || scenario === "combined") {
    const purchases = cloned.find((document) => document.key === "purchases");
    const firstChickenDelivery = purchases?.records.find((record) => record.id === "PO-1110");
    if (firstChickenDelivery) {
      firstChickenDelivery.summary = "Chicken delivery · 18 kg received";
      firstChickenDelivery.receivedQty = 18;
      firstChickenDelivery.invoicedQty = 18;
      firstChickenDelivery.paidQty = 18;
      firstChickenDelivery.unitCost = 4680;
      firstChickenDelivery.status = "short";
    }
    const latestChickenDelivery = purchases?.records.find((record) => record.id === "PO-1116");
    if (latestChickenDelivery) {
      latestChickenDelivery.summary = "Chicken delivery · 16 kg received";
      latestChickenDelivery.orderedQty = 20;
      latestChickenDelivery.receivedQty = 16;
      latestChickenDelivery.invoicedQty = 16;
      latestChickenDelivery.paidQty = 16;
      latestChickenDelivery.unitCost = 4920;
      latestChickenDelivery.status = "short";
    }
    const firstStockClose = cloned.find((document) => document.key === "stock")?.records.find((record) => record.id === "STK-1110");
    if (firstStockClose) {
      firstStockClose.receivedQty = 18;
      firstStockClose.closingQty = 12.4;
    }
    const latestStockClose = cloned.find((document) => document.key === "stock")?.records.find((record) => record.id === "STK-1116");
    if (latestStockClose) {
      latestStockClose.receivedQty = 16;
      latestStockClose.closingQty = 16;
    }
  }

  if (scenario === "rising-costs" || scenario === "combined") {
    const suppliers = cloned.find((document) => document.key === "suppliers");
    suppliers?.records.push({ id: "SUP-005", date: "2026-11-16", summary: "Olam Foods · chicken price rise", supplier: "Olam Foods", ingredient: "Chicken", quotedUnitCost: 5600, leadTimeDays: 1, reliability: "86%" });
    if (scenario === "rising-costs") {
      const latestChickenDelivery = cloned.find((document) => document.key === "purchases")?.records.find((record) => record.id === "PO-1116");
      if (latestChickenDelivery) latestChickenDelivery.unitCost = 5600;
    }
  }

  if (scenario === "slow-sales-waste" || scenario === "combined") {
    const sales = cloned.find((document) => document.key === "sales");
    sales?.records.push({ id: "SAL-1112", date: "2026-11-12", summary: "Slow Tuesday · 14 orders", orders: 14, shawarmaQty: 8, grilledQty: 2, parfaitQty: 2, yoghurtQty: 2, hotDogQty: 0, grossRevenue: 67500, discount: 1500, netRevenue: 66000, status: "closed" });
    const waste = cloned.find((document) => document.key === "waste");
    waste?.records.push({ id: "WST-1112", date: "2026-11-12", summary: "3 kg fruit · slow sales", ingredient: "Fruit", quantity: 3, unit: "kg", cost: 10200, reason: "spoilage", verifiedBy: "Chidi" });
  }

  if (scenario === "stock-discrepancy" || scenario === "combined") {
    const stock = cloned.find((document) => document.key === "stock");
    const latestStockClose = stock?.records.find((record) => record.id === "STK-1116");
    if (latestStockClose) {
      latestStockClose.summary = "Chicken stock close · variance";
      latestStockClose.receivedQty = 16;
      latestStockClose.closingQty = 1.4;
    }
    const production = cloned.find((document) => document.key === "production");
    const latestProduction = production?.records.find((record) => record.id === "PRD-1116");
    if (latestProduction) latestProduction.summary = "Sunday prep · 20 shawarmas";
  }

  addDailyHistory(cloned);

  const dataset = { scenario, scenarioLabel: scenarioLabels[scenario], dateRange, documents: cloned, metrics: { revenue: 0, procurement: 0, waste: 0, exposure: 0, revenueDelta: 0, procurementDelta: 0, wasteDelta: 0 } };
  dataset.metrics = calculateDatasetMetrics(dataset);
  return dataset;
}

export function randomScenario(excluding?: ScenarioKey): ScenarioKey {
  const keys = Object.keys(scenarioLabels) as ScenarioKey[];
  const candidates = keys.filter((key) => key !== excluding);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function documentByKey(documentsToSearch: BusinessDocument[], key: DocumentKey) {
  return documentsToSearch.find((document) => document.key === key);
}
