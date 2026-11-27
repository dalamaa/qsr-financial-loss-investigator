import type { BusinessDocument, CalculationEvidence, Dataset, DocumentRecord } from "./types";

export interface RecipeDefinition {
  product: string;
  sellingPrice: number;
  ingredients: Record<string, number>;
  units: Record<string, string>;
}

export interface StockVariance {
  ingredient: string;
  variance: number;
  unit: string;
  sourceIds: string[];
  method: string;
}

export interface SupplierShortfallEvidence extends CalculationEvidence {
  quantity: number;
  paidShortfallQuantity: number;
  invoicedShortfallQuantity: number;
  date: string;
  supplier: string;
}

export interface RecipeComparison {
  product: string;
  sellingPrice: number;
  baselineCost: number;
  currentCost: number;
  costChange: number;
  costChangePercent: number;
  baselineMargin: number;
  currentMargin: number;
  marginChange: number;
  sourceIds: string[];
}

export interface InvestigationCalculations {
  revenue: number;
  procurement: number;
  waste: number;
  exposure: number;
  potentialUnrecordedRevenue: number;
  supplierShortfalls: SupplierShortfallEvidence[];
  confirmedProcurementLosses: CalculationEvidence[];
  costChanges: CalculationEvidence[];
  wasteCosts: CalculationEvidence[];
  stockVariances: StockVariance[];
  recipeCosts: CalculationEvidence[];
  productMargins: CalculationEvidence[];
  recipeComparisons: RecipeComparison[];
  revenueTrendPercent: number;
  procurementTrendPercent: number;
  wasteTrendPercent: number;
}

export const recipeDefinitions: RecipeDefinition[] = [
  {
    product: "Chicken shawarma",
    sellingPrice: 4500,
    ingredients: { Chicken: 0.2, "Tortilla wraps": 1 / 6, Cabbage: 0.05, Sauce: 0.04 },
    units: { Chicken: "kg", "Tortilla wraps": "pack", Cabbage: "kg", Sauce: "L" },
  },
  {
    product: "Grilled chicken & fries",
    sellingPrice: 7200,
    ingredients: { Chicken: 0.6, Fries: 0.15, Sauce: 0.03 },
    units: { Chicken: "kg", Fries: "kg", Sauce: "L" },
  },
  {
    product: "Parfait",
    sellingPrice: 3500,
    ingredients: { Yoghurt: 0.25, Granola: 0.06, Fruit: 0.1 },
    units: { Yoghurt: "L", Granola: "kg", Fruit: "kg" },
  },
  {
    product: "Bottled yoghurt",
    sellingPrice: 1800,
    ingredients: { Yoghurt: 0.25 },
    units: { Yoghurt: "L" },
  },
];

function recordsFor(documents: BusinessDocument[], key: string): DocumentRecord[] {
  return documents.find((document) => document.key === key)?.records ?? [];
}

function numeric(record: DocumentRecord, key: string): number {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function text(record: DocumentRecord, key: string): string {
  return typeof record[key] === "string" ? String(record[key]) : "";
}

function percentChange(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function percentageChangeByDate(records: DocumentRecord[], valueForRecord: (record: DocumentRecord) => number, dateRange: Dataset["dateRange"]): number {
  const dates: string[] = [];
  const cursor = new Date(`${dateRange.from}T00:00:00Z`);
  const end = new Date(`${dateRange.to}T00:00:00Z`);
  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  if (dates.length < 2) return 0;
  const byDate = new Map(dates.map((date) => [date, 0]));
  records.forEach((record) => {
    if (byDate.has(record.date)) byDate.set(record.date, (byDate.get(record.date) ?? 0) + valueForRecord(record));
  });
  const midpoint = Math.floor(dates.length / 2);
  const firstPeriod = dates.slice(0, midpoint).reduce((sum, date) => sum + (byDate.get(date) ?? 0), 0);
  const secondPeriod = dates.slice(midpoint).reduce((sum, date) => sum + (byDate.get(date) ?? 0), 0);
  if (firstPeriod === 0) return secondPeriod === 0 ? 0 : 100;
  return Math.round(((secondPeriod - firstPeriod) / firstPeriod) * 1000) / 10;
}

export function calculateRecordedRevenue(dataset: Dataset): number {
  return recordsFor(dataset.documents, "sales").reduce((sum, record) => sum + numeric(record, "netRevenue"), 0);
}

export function calculateProcurementCost(dataset: Dataset): number {
  return recordsFor(dataset.documents, "purchases").reduce((sum, record) => sum + numeric(record, "receivedQty") * numeric(record, "unitCost"), 0);
}

export function calculateDocumentedWasteCost(dataset: Dataset): number {
  return recordsFor(dataset.documents, "waste").reduce((sum, record) => sum + numeric(record, "cost"), 0);
}

export function calculateSupplierShortfalls(dataset: Dataset): SupplierShortfallEvidence[] {
  return recordsFor(dataset.documents, "purchases")
    .filter((record) => numeric(record, "orderedQty") > numeric(record, "receivedQty"))
    .map((record) => {
      const quantity = numeric(record, "orderedQty") - numeric(record, "receivedQty");
      const receivedQuantity = numeric(record, "receivedQty");
      const paidQuantity = typeof record.paidQty === "number" ? numeric(record, "paidQty") : undefined;
      const invoicedQuantity = typeof record.invoicedQty === "number" ? numeric(record, "invoicedQty") : undefined;
      const paidShortfallQuantity = paidQuantity === undefined ? 0 : Math.max(0, paidQuantity - receivedQuantity);
      const invoicedShortfallQuantity = invoicedQuantity === undefined ? 0 : Math.max(0, invoicedQuantity - receivedQuantity);
      const unitCost = numeric(record, "unitCost");
      const paymentNote = paidQuantity === undefined
        ? "payment quantity is not recorded, so no cash loss is confirmed"
        : paidShortfallQuantity > 0
          ? `${paidShortfallQuantity} ${record.unit ?? "units"} were paid for but not received`
          : `paid quantity ${paidQuantity} matches received quantity ${receivedQuantity}; no overpayment is evidenced`;
      return {
        label: `${record.ingredient ?? "Ingredient"} delivery shortfall`,
        value: quantity,
        unit: `${record.unit ?? "units"} not received`,
        sourceIds: [record.id],
        method: `${text(record, "date")}: ${text(record, "supplier") || "Supplier"} ordered ${numeric(record, "orderedQty")} ${record.unit ?? "units"}, received ${receivedQuantity}, invoiced ${invoicedQuantity ?? "unknown"}, paid ${paidQuantity ?? "unknown"}; ${paymentNote}. Unit cost was ${unitCost.toLocaleString("en-NG")} NGN.`,
        ingredient: text(record, "ingredient"),
        quantity,
        paidShortfallQuantity,
        invoicedShortfallQuantity,
        date: text(record, "date"),
        supplier: text(record, "supplier"),
      };
    });
}

export function calculateConfirmedProcurementLosses(dataset: Dataset): CalculationEvidence[] {
  return calculateSupplierShortfalls(dataset)
    .filter((shortfall) => shortfall.paidShortfallQuantity > 0)
    .map((shortfall) => {
      const record = recordsFor(dataset.documents, "purchases").find((item) => item.id === shortfall.sourceIds[0]);
      const unitCost = numeric(record ?? { id: "", date: "", summary: "" }, "unitCost");
      return {
        label: `${shortfall.ingredient || "Ingredient"} paid-but-undelivered quantity`,
        value: Math.round(shortfall.paidShortfallQuantity * unitCost),
        unit: "NGN",
        sourceIds: shortfall.sourceIds,
        method: `${shortfall.paidShortfallQuantity} ${record?.unit ?? "units"} paid for but not received × ${unitCost.toLocaleString("en-NG")} NGN unit cost`,
        ingredient: shortfall.ingredient,
      };
    });
}

interface IngredientPricePoint {
  ingredient: string;
  value: number;
  date: string;
  sourceId: string;
  supplier: string;
}

function ingredientPricePoints(dataset: Dataset): Map<string, IngredientPricePoint[]> {
  const points = new Map<string, IngredientPricePoint[]>();
  for (const record of [...recordsFor(dataset.documents, "suppliers"), ...recordsFor(dataset.documents, "purchases")]) {
    const ingredient = text(record, "ingredient");
    const value = numeric(record, "quotedUnitCost") || numeric(record, "unitCost");
    if (!ingredient || value === 0 || ingredient.includes("/")) continue;
    const entries = points.get(ingredient) ?? [];
    entries.push({ ingredient, value, date: text(record, "date"), sourceId: record.id, supplier: text(record, "supplier") });
    points.set(ingredient, entries);
  }
  for (const entries of points.values()) {
    entries.sort((first, second) => first.date.localeCompare(second.date) || first.sourceId.localeCompare(second.sourceId));
  }
  return points;
}

function ingredientMasterCosts(dataset: Dataset): Map<string, number> {
  const costs = new Map<string, number>();
  for (const record of recordsFor(dataset.documents, "ingredients")) {
    const ingredient = text(record, "name");
    if (ingredient) costs.set(ingredient, numeric(record, "unitCost"));
  }
  return costs;
}

function ingredientPriceMaps(dataset: Dataset): { baseline: Map<string, number>; current: Map<string, number>; sourceIds: Map<string, string[]> } {
  const masterCosts = ingredientMasterCosts(dataset);
  const points = ingredientPricePoints(dataset);
  const baseline = new Map(masterCosts);
  const current = new Map(masterCosts);
  const sourceIds = new Map<string, string[]>();
  for (const [ingredient, entries] of points.entries()) {
    baseline.set(ingredient, entries[0].value);
    current.set(ingredient, entries[entries.length - 1].value);
    sourceIds.set(ingredient, [entries[0].sourceId, entries[entries.length - 1].sourceId]);
  }
  return { baseline, current, sourceIds };
}

export function calculateCostChanges(dataset: Dataset): CalculationEvidence[] {
  const changes: CalculationEvidence[] = [];
  for (const [ingredient, entries] of ingredientPricePoints(dataset).entries()) {
    if (entries.length < 2) continue;
    const first = entries[0];
    const last = entries[entries.length - 1];
    if (first.value === last.value) continue;
    const changePercent = percentChange(last.value, first.value);
    changes.push({
      label: `${ingredient} unit cost change`,
      value: last.value - first.value,
      unit: "NGN per unit",
      sourceIds: [first.sourceId, last.sourceId],
      method: `${ingredient} changed from ${first.value.toLocaleString("en-NG")} NGN on ${first.date} to ${last.value.toLocaleString("en-NG")} NGN on ${last.date} (${changePercent >= 0 ? "+" : ""}${changePercent}%); observed from ${first.supplier || "supplier/purchase"} to ${last.supplier || "supplier/purchase"}.`,
      ingredient,
      changePercent,
    });
  }
  return changes;
}

export function calculateWasteCosts(dataset: Dataset): CalculationEvidence[] {
  return recordsFor(dataset.documents, "waste").map((record) => ({
    label: `${record.ingredient ?? "Ingredient"} ${record.reason ?? "waste"}`,
    value: numeric(record, "cost"),
    unit: "NGN",
    sourceIds: [record.id],
    method: `Documented waste quantity ${numeric(record, "quantity")} ${record.unit ?? "units"} × recorded cost`,
  }));
}

export function calculateStockVariances(dataset: Dataset): StockVariance[] {
  const productionRecords = recordsFor(dataset.documents, "production");
  const wasteRecords = recordsFor(dataset.documents, "waste");
  const salesRecords = recordsFor(dataset.documents, "sales");
  const purchaseRecords = recordsFor(dataset.documents, "purchases");
  const variances: StockVariance[] = [];

  for (const stockRecord of recordsFor(dataset.documents, "stock")) {
    const ingredient = typeof stockRecord.ingredient === "string" ? stockRecord.ingredient : "";
    const opening = numeric(stockRecord, "openingQty");
    const received = numeric(stockRecord, "receivedQty");
    const closing = numeric(stockRecord, "closingQty");
    const actualConsumption = opening + received - closing;
    let expectedConsumption = 0;
    const sourceIds = [stockRecord.id];

    for (const productionRecord of productionRecords.filter((record) => record.date === stockRecord.date)) {
      if (ingredient === "Chicken") expectedConsumption += numeric(productionRecord, "chickenUsedKg");
      if (ingredient === "Yoghurt") expectedConsumption += numeric(productionRecord, "yoghurtUsedL");
      if (ingredient === "Fruit") expectedConsumption += numeric(productionRecord, "fruitUsedKg");
      sourceIds.push(productionRecord.id);
    }

    for (const wasteRecord of wasteRecords.filter((record) => record.date === stockRecord.date && record.ingredient === ingredient)) {
      expectedConsumption += numeric(wasteRecord, "quantity");
      sourceIds.push(wasteRecord.id);
    }

    for (const purchaseRecord of purchaseRecords.filter((record) => record.date === stockRecord.date && record.ingredient === ingredient)) {
      sourceIds.push(purchaseRecord.id);
    }

    if (ingredient === "Hot dogs") {
      for (const salesRecord of salesRecords.filter((record) => record.date === stockRecord.date)) {
        expectedConsumption += numeric(salesRecord, "hotDogQty");
        sourceIds.push(salesRecord.id);
      }
    }

    const variance = Math.round((actualConsumption - expectedConsumption) * 100) / 100;
    if (Math.abs(variance) > 0.01) {
      const unit = typeof stockRecord.unit === "string" ? stockRecord.unit : "units";
      variances.push({ ingredient, variance, unit, sourceIds: [...new Set(sourceIds)], method: `${stockRecord.date}: opening ${opening} + received ${received} − closing ${closing} = actual consumption ${actualConsumption}; expected ${expectedConsumption} from dated production, sales and waste records; unexplained difference ${variance} ${unit}.` });
    }
  }
  return variances;
}

export function calculateRecipeComparisons(dataset: Dataset): RecipeComparison[] {
  const { baseline, current, sourceIds } = ingredientPriceMaps(dataset);
  const ingredientRecords = recordsFor(dataset.documents, "ingredients");
  const menuRecords = recordsFor(dataset.documents, "menu");
  return recipeDefinitions.map((recipe) => {
    const baselineCost = Object.entries(recipe.ingredients).reduce((sum, [ingredient, quantity]) => sum + quantity * (baseline.get(ingredient) ?? 0), 0);
    const currentCost = Object.entries(recipe.ingredients).reduce((sum, [ingredient, quantity]) => sum + quantity * (current.get(ingredient) ?? 0), 0);
    const menuRecord = menuRecords.find((record) => record.product === recipe.product);
    const recipeSourceIds = [menuRecord?.id ?? "", ...ingredientRecords.filter((record) => typeof record.name === "string" && Object.prototype.hasOwnProperty.call(recipe.ingredients, record.name)).map((record) => record.id), ...Object.keys(recipe.ingredients).flatMap((ingredient) => sourceIds.get(ingredient) ?? [])];
    return {
      product: recipe.product,
      sellingPrice: recipe.sellingPrice,
      baselineCost: Math.round(baselineCost),
      currentCost: Math.round(currentCost),
      costChange: Math.round(currentCost - baselineCost),
      costChangePercent: percentChange(currentCost, baselineCost),
      baselineMargin: Math.round(recipe.sellingPrice - baselineCost),
      currentMargin: Math.round(recipe.sellingPrice - currentCost),
      marginChange: Math.round((recipe.sellingPrice - currentCost) - (recipe.sellingPrice - baselineCost)),
      sourceIds: [...new Set(recipeSourceIds.filter(Boolean))],
    };
  });
}

export function calculateRecipeCosts(dataset: Dataset): CalculationEvidence[] {
  return calculateRecipeComparisons(dataset).map((comparison) => ({
    label: `${comparison.product} recipe cost at latest prices`,
    value: comparison.currentCost,
    unit: "NGN per portion",
    sourceIds: comparison.sourceIds,
    method: `Baseline cost ${comparison.baselineCost.toLocaleString("en-NG")} NGN → current cost ${comparison.currentCost.toLocaleString("en-NG")} NGN per portion (${comparison.costChange >= 0 ? "+" : ""}${comparison.costChange.toLocaleString("en-NG")} NGN, ${comparison.costChangePercent >= 0 ? "+" : ""}${comparison.costChangePercent}%) using standardized recipe quantities and dated ingredient prices.`,
    changePercent: comparison.costChangePercent,
  }));
}

export function calculateProductMargins(dataset: Dataset): CalculationEvidence[] {
  return calculateRecipeComparisons(dataset).map((comparison) => ({
    label: `${comparison.product} ingredient margin at latest prices`,
    value: comparison.currentMargin,
    unit: "NGN per portion",
    sourceIds: comparison.sourceIds,
    method: `Selling price ${comparison.sellingPrice.toLocaleString("en-NG")} NGN; baseline margin ${comparison.baselineMargin.toLocaleString("en-NG")} NGN → current margin ${comparison.currentMargin.toLocaleString("en-NG")} NGN (${comparison.marginChange >= 0 ? "+" : ""}${comparison.marginChange.toLocaleString("en-NG")} NGN). This is ingredient margin, not net profit.`,
    changePercent: percentChange(comparison.currentMargin, comparison.baselineMargin),
  }));
}

function calculatePotentialUnrecordedRevenue(dataset: Dataset): number {
  return recordsFor(dataset.documents, "sales")
    .filter((record) => record.status === "sync gap" || record.status === "unrecorded candidate")
    .reduce((sum, record) => sum + numeric(record, "netRevenue"), 0);
}

export function calculateInvestigationNumbers(dataset: Dataset): InvestigationCalculations {
  const revenueRecords = recordsFor(dataset.documents, "sales");
  const procurementRecords = recordsFor(dataset.documents, "purchases");
  const wasteRecords = recordsFor(dataset.documents, "waste");
  const supplierShortfalls = calculateSupplierShortfalls(dataset);
  const confirmedProcurementLosses = calculateConfirmedProcurementLosses(dataset);
  const stockVariances = calculateStockVariances(dataset);
  const costChanges = calculateCostChanges(dataset);
  const wasteCosts = calculateWasteCosts(dataset);
  const recipeCosts = calculateRecipeCosts(dataset);
  const productMargins = calculateProductMargins(dataset);
  const recipeComparisons = calculateRecipeComparisons(dataset);
  const priceByIngredient = ingredientPriceMaps(dataset).current;

  // Only positive unexplained consumption is exposure. Overages are reconciliation exceptions, not losses.
  const stockExposure = stockVariances.reduce((sum, variance) => sum + Math.max(0, variance.variance) * (priceByIngredient.get(variance.ingredient) ?? 0), 0);

  return {
    revenue: calculateRecordedRevenue(dataset),
    procurement: calculateProcurementCost(dataset),
    waste: calculateDocumentedWasteCost(dataset),
    exposure: Math.round(stockExposure),
    potentialUnrecordedRevenue: calculatePotentialUnrecordedRevenue(dataset),
    supplierShortfalls,
    confirmedProcurementLosses,
    costChanges,
    wasteCosts,
    stockVariances,
    recipeCosts,
    productMargins,
    recipeComparisons,
    revenueTrendPercent: percentageChangeByDate(revenueRecords, (record) => numeric(record, "netRevenue"), dataset.dateRange),
    procurementTrendPercent: percentageChangeByDate(procurementRecords, (record) => numeric(record, "receivedQty") * numeric(record, "unitCost"), dataset.dateRange),
    wasteTrendPercent: percentageChangeByDate(wasteRecords, (record) => numeric(record, "cost"), dataset.dateRange),
  };
}

export function calculateDatasetMetrics(dataset: Dataset): Dataset["metrics"] {
  const numbers = calculateInvestigationNumbers(dataset);
  return {
    revenue: numbers.revenue,
    procurement: numbers.procurement,
    waste: numbers.waste,
    exposure: numbers.exposure,
    revenueDelta: numbers.revenueTrendPercent,
    procurementDelta: numbers.procurementTrendPercent,
    wasteDelta: numbers.wasteTrendPercent,
  };
}
