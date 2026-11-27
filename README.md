# QSR Financial-Loss Investigator

## Product introduction

### Stay one step ahead.

**Protect your profits from theft, waste and mismanagement.**

QSR Financial-Loss Investigator is a prototype for quick-service restaurant owners who need to understand what is happening across purchases, stock, production and sales without being physically present at every branch.

Powered by [Mozaik](https://docs.jigjoy.ai/docs/installation), the application gives a fictional Nigerian restaurant three AI investigators. They examine the same business records from different perspectives, exchange evidence, challenge incomplete explanations and produce a source-linked financial investigation report.

| | |
| --- | --- |
| Built for | Quick-service restaurant owners and operators |
| Demonstration business | Meekay Shawarma & Grills, a fictional restaurant |
| Evidence | Synthetic records covering 14 days, from 2026-11-03 to 2026-11-16 |
| Investigation team | Sophie, Alex and Adam, running through Mozaik 6.0.0 |
| Output | Findings separated into confirmed facts, measured discrepancies, possible exposure and unknowns |
| Live demo | Not published in this repository yet |

> All records in the application are synthetic. The application is a finance-investigation prototype, not a claim about any real restaurant.

## Table of contents

- [Product introduction](#product-introduction)
- [The problem](#the-problem)
- [Our solution](#our-solution)
- [Meet your investigation team](#meet-your-investigation-team)
- [Product walkthrough](#product-walkthrough)
- [A simulation, not a scripted demonstration](#a-simulation-not-a-scripted-demonstration)
- [Try the demo](#try-the-demo)
- [Evidence, not suspicion](#evidence-not-suspicion)
- [Why Mozaik?](#why-mozaik)
- [System architecture](#system-architecture)
- [Design decisions](#design-decisions)
- [Financial integrity](#financial-integrity)
- [Getting started](#getting-started)
- [Inference modes](#inference-modes)
- [Reliability and verification](#reliability-and-verification)
- [Final acceptance audit](#final-acceptance-audit-27-november-2026)
- [Hackathon rubric alignment](#hackathon-rubric-alignment)
- [Current limitations](#current-limitations)
- [Future opportunities](#future-opportunities)
- [Closing statement](#closing-statement)

## The problem

You shouldn't have to be everywhere to protect what you've built.

Spend a few minutes on social media in Nigeria, and you may come across frustrated business owners who complain about staff theft, unauthorized discounts, unrecorded sales and financial mismanagement.

For this project, I decided to focus on Quick-Service Restaurants (QSRs), commonly known as fast-food restaurants.

In July 2026, Kabira Ilo, the owner of Pasta Xpress by Kabs in Ibadan, revealed that she had to temporarily close one of her branches because staff diverted business proceeds into their personal accounts.

This problem is not unique to Nigeria.

In October 2026, SFGATE reported that a former manager of a Jack in the Box fast-food restaurant in California admitted to taking $232,282 from restaurant income over several months.

**Sources:** [Zikoko, July 17, 2026](https://www.zikoko.com/money/chef-kabs-turned-her-last-5k-in-uni-into-a-multi-million-naira-business/) | [SFGATE, October 22, 2026](https://www.sfgate.com/bayarea/article/jack-in-the-box-redwood-city-embezzlement-22489366.php)

Imagine you own a shawarma and grills restaurant as a side business.

You have a full-time job, family responsibilities and other commitments. You employ people to manage your restaurant because you cannot be everywhere at once.

You install CCTV cameras, request daily sales reports and occasionally visit the restaurant to check your stock.

But even with these measures, how much can you really see?

A camera may show that your staff prepared a shawarma, but can it tell you whether the sale was properly recorded?

Can it tell you whether your supplier delivered the correct quantity of chicken, whether your kitchen uses more ingredients than necessary or whether your best-selling meal still makes you a profit?

These questions require more than surveillance.

And not every financial loss is a result of theft. Sometimes, it is waste, human error or poor business decisions.

**A busy restaurant doesn't always mean a profitable restaurant.**

[Back to top](#qsr-financial-loss-investigator)

## Our solution

QSR Financial-Loss Investigator gives fast-food restaurant owners a team of AI specialists who examine their business records, uncover financial discrepancies, investigate their possible causes and recommend practical actions.

Rather than examine purchases, stock and sales in isolation, the system connects evidence across these areas to give the owner a clearer picture of the business.

The current prototype lets a judge:

- review ten types of synthetic business records;
- load a healthy baseline or simulate a specific financial problem;
- edit an individual record and start a new investigation;
- watch three Mozaik agents investigate concurrently and exchange evidence;
- inspect a structured report with source IDs, financial impact, possible causes, recommended actions and unresolved questions;
- export a completed or incomplete report through the browser's native print-to-PDF flow.

The system is designed to help an owner ask, “What do the records establish?” before asking, “Who is responsible?”

[Back to top](#qsr-financial-loss-investigator)

## Meet your investigation team

Three AI specialists. One goal: protect your profits.

| Investigator | Role | Responsibility |
| --- | --- | --- |
| <img src="public/avatars/sophie.svg" width="84" alt="Sophie avatar"> | **Sophie**<br>Procurement Investigator | Checks supplier prices, purchase quantities, invoices and deliveries to identify unnecessary expenses and procurement discrepancies. |
| <img src="public/avatars/alex.svg" width="84" alt="Alex avatar"> | **Alex**<br>Stock & Production Investigator | Examines ingredient usage, stock levels, production records, waste and spoilage to identify operational losses. |
| <img src="public/avatars/adam.svg" width="84" alt="Adam avatar"> | **Adam**<br>Sales & Finance Investigator | Examines sales, revenue, discounts and product margins to identify financial discrepancies. |

Powered by Mozaik, these investigators work concurrently, share evidence and cross-check each other's findings.

When Sophie discovers an increase in ingredient costs, Adam can examine its impact on product margins. Alex can provide additional evidence about ingredient usage and waste.

Together, they establish a clearer picture than any investigator could achieve alone.

[Back to top](#qsr-financial-loss-investigator)

## Product walkthrough

### 1. Overview

The Overview screen presents the active scenario, the 14-day date range and a financial summary for recorded revenue, purchase costs, documented waste and unexplained stock value. It also introduces the investigation team and provides the main Start investigation action.

<!-- Screenshot slot: capture the Overview screen with the financial summary and investigator cards after the final acceptance audit. Do not add an image path until the screenshot is committed. -->

### 2. Business records

Business records is the evidence workspace. It exposes the active dataset through ten record types:

| Record type | What it contributes |
| --- | --- |
| Menu & recipes | Selling prices and standardized recipe quantities |
| Ingredient master | Tracked ingredients, unit costs and shelf-life assumptions |
| Supplier price lists | Supplier quotes, lead times and reliability notes |
| Purchases & deliveries | Ordered, received, invoiced and paid quantities |
| Daily stock records | Opening counts, receipts and closing counts |
| Production records | Recorded preparation and ingredient usage |
| Sales & revenue | Orders, revenue, discounts and payment status |
| Waste & spoilage | Recorded waste quantities, reasons and costs |
| Returns & cancellations | Exceptions that can explain production-to-sales gaps |
| Operational incidents | Equipment and operating context, such as POS sync delays or chiller alarms |

Each row has a source ID. The same IDs appear in streamed activity and in the final report so a judge can trace a finding back to the source record.

### 3. Financial scenario simulation

The records workspace includes a scenario selector and a Simulate scenario action. Available scenarios are:

- Healthy baseline
- Supplier shortage
- Equipment failure & spoilage
- Possible unrecorded sales
- Rising ingredient costs
- Slow sales & excess waste
- Unexplained stock discrepancy
- Multiple simultaneous problems

Simulation replaces the active in-memory dataset with another coherent synthetic dataset. It does not modify the application source data.

<!-- Screenshot slot: capture Business records with the scenario selector and source-ID table after the final acceptance audit. -->

### 4. Live agent collaboration

Starting an investigation sends the active dataset to the Node server. The server creates three Mozaik agents and starts their evidence reviews without awaiting them one after another.

The Investigation screen shows:

- each investigator's current status and latest finding;
- a collaboration map for Sophie, Alex and Adam;
- streamed finding, question, answer and revised-conclusion events;
- the source IDs attached to those events;
- the configured inference mode and any retry or incomplete-run status.

The first pass is independent. After findings are published, the runtime sends evidence to peers for a bounded review loop. Each investigator can revise its conclusion before the structured report is assembled.

<!-- Screenshot slot: capture the Investigation screen while peer-review events are streaming after the final acceptance audit. -->

### 5. Financial investigation report

The report consolidates the evidence without collapsing every discrepancy into theft. For each identified problem, it can show:

- what happened;
- what the deterministic calculations quantify;
- what evidence supports the finding;
- possible causes that remain hypotheses;
- recommended next actions;
- what remains unknown;
- the source IDs used to reach the conclusion.

Reports can be complete or incomplete. If a temporary live-provider failure interrupts a run, the application preserves available findings and offers Run again.

Use **Export report** on an available report to open the browser's native print dialog. The print view is a dedicated A4-friendly report containing the restaurant, investigation date, reviewed period, status, inference mode, existing financial summaries, detailed findings, source references, investigator attribution, synthetic-data notice and financial-advice disclaimer. Navigation, activity feed, controls and dashboard-only content are excluded. Export reads the existing results only; it does not run another inference or add new calculations.

<!-- Screenshot slot: capture a completed source-linked report with the synthetic-record notice visible after the final acceptance audit. -->

[Back to top](#qsr-financial-loss-investigator)

## A simulation, not a scripted demonstration

This prototype uses a fictional fast-food restaurant so the judge can inspect the whole evidence chain without exposing a real owner's records. The fictional Meekay Shawarma & Grills dataset is specific enough to feel like a real QSR, while remaining safe to reset, edit and replay.

### Why 14 days of connected records?

The visible review window runs from **2026-11-03 to 2026-11-16**. It contains daily sales, production, stock and purchase history, plus waste, returns, incidents, supplier prices, ingredients and recipes. These records share dates, ingredients, products and source IDs. That gives the investigators a small but connected business picture instead of isolated examples. A stock movement can be checked against receiving, production, waste and sales records on the same date.

### What the predefined scenarios do

The scenario selector starts from the same cloned base records and applies a named, deterministic set of changes. The eight presets cover a healthy baseline, supplier shortage, equipment failure and spoilage, possible unrecorded sales, rising ingredient costs, slow sales and excess waste, unexplained stock discrepancy, and multiple simultaneous problems.

Each preset changes only the records needed for its case. For example, the supplier-shortage preset changes received, invoiced and paid quantities on two chicken deliveries; the rising-costs preset adds a dated supplier price and, when selected alone, updates the latest chicken purchase cost; the combined preset applies several named conditions together. Once a preset is selected, its records and calculations are repeatable.

### What random simulation actually means

The **Simulate scenario** button does not generate every record from scratch. It calls `randomScenario` and uses `Math.random()` to choose one of the other seven named presets, excluding the currently selected scenario. The random part is the choice of preset.

The button does not randomly vary every date, quantity, employee name, supplier, record ID or problem severity. It cannot invent an arbitrary combination of conditions. It can show different predefined problem types on different clicks, and it can select the predefined **Multiple simultaneous problems** case, but it does not create new combinations or graded levels of severity.

### How a judge can verify the result

Manual record editing provides a second, independent check. A judge can open a source record, change its JSON, save it and run the investigation again. The application recalculates the active dataset from that edited record and clears the previous report when the dataset changes. This makes it possible to test a specific claim, such as changing a stock close or a net-revenue value, without relying on a preset.

The healthy baseline matters for the same reason. It gives the investigators a reconciled case to review. A useful investigator should be able to say that the checked records do not establish an unexplained loss, rather than inventing a problem because the user asked for one.

### Discovery, not hidden answers

In live mode, investigators receive role-specific instructions, not a scenario answer. Their initial prompt explicitly tells them not to use scenario labels as evidence. They retrieve relevant source records, call the deterministic calculation tools, write a structured finding and then cross-check peer evidence through Mozaik.

Offline mode uses deterministic local responses so the same Mozaik lifecycle can run without an API key or quota. It demonstrates the runtime, tools, shared state and peer-review flow; it is not presented as an evaluation of an LLM's reasoning quality. In both modes, the financial arithmetic comes from `src/calculations.ts`, which turns the connected records into reproducible revenue, procurement, waste, exposure, price and margin evidence. The investigators interpret and qualify those results; they do not invent the amounts.

[Back to top](#qsr-financial-loss-investigator)

## Try the demo

The fastest judge path is to start in offline mode. It uses the real Mozaik runtime with deterministic local responses and does not require an API key.

1. Follow the [Getting started](#getting-started) instructions and set `MOCK_INFERENCE=true` in `.env`.
2. Open the Vite URL and choose **Business records**.
3. Select **Multiple simultaneous problems** in the Demo scenario selector. Selecting a preset immediately loads that deterministic synthetic dataset; the **Simulate scenario** button intentionally chooses a different random preset when you want variety.
4. Start the investigation. On the Investigation screen, watch the three agents review their assigned evidence, send peer questions and publish revised conclusions.
5. Inspect the report. Look for source IDs, the difference between documented waste and unexplained stock exposure, the possible POS-gap revenue and the recommended owner actions.
6. Select **Export report** and use the browser print dialog's **Save to PDF** option. The exported report is limited to the actual investigation result and clearly labels synthetic data, status, inference mode and the financial-advice disclaimer.
7. Return to **Business records**, choose the record type that owns a cited source ID, search for that ID and select the row to inspect the original record.
8. Use **Edit record** to change a record's JSON, save it, and start a new investigation. The prior report is cleared when the active dataset changes, so compare the new findings against the edited evidence.
9. Choose **Healthy baseline**, start another investigation and confirm that the report says no confirmed unexplained loss was identified in the checked records.
10. To test provider behavior, remove `MOCK_INFERENCE=true`, configure one explicit live provider and run again with the required API key. This is optional and consumes provider quota.

The deterministic outcomes used by this walkthrough are:

| Dataset | Expected values from the active records |
| --- | --- |
| Healthy baseline | Recorded revenue **₦1,641,600**; purchase costs **₦551,200**; documented waste **₦19,020**; unexplained stock value **₦0**; no confirmed unexplained loss. |
| Multiple simultaneous problems | Recorded revenue **₦1,567,900**; purchase costs **₦596,560**; documented waste **₦46,260**; unexplained stock exposure **₦81,760**; possible POS-gap revenue **₦22,500**; six kilograms of delivery shortfall; **₦0** confirmed procurement cash loss. |
| Multiple simultaneous problems — chicken price effect | Chicken changes from **₦4,200/kg** to **₦5,600/kg** (**+33.3%**). Chicken shawarma ingredient margin changes from **₦2,975** to **₦2,695** per portion (**−₦280**); grilled chicken & fries changes from **₦4,194** to **₦3,354** (**−₦840**). |

The healthy baseline is important. It demonstrates that the system can report a reconciled dataset instead of inventing a problem simply because the user asked for an investigation.

## Evidence, not suspicion

The goal is not to find someone to blame. The goal is to establish what actually happened.

All examples in this section come from the application's synthetic records.

In the supplier-shortage and combined scenarios, the records show two chicken delivery shortfalls:

- `PO-1110`: 20 kg ordered and 18 kg received, a 2 kg shortfall;
- `PO-1116`: 20 kg ordered and 16 kg received, a 4 kg shortfall.

Six kilograms are missing from the deliveries. However, `paidQty` matches `receivedQty` for both records. The restaurant therefore has a supplier reliability problem, but the records establish **zero naira in confirmed cash loss from that shortage**. The report keeps the shortfall separate from confirmed procurement loss until an overpayment is evidenced.

That distinction matters.

The other scenarios make the same distinction in different ways:

- A price-list change can reduce recipe ingredient margins without proving theft.
- A chiller incident and waste record can establish documented spoilage without adding it to unexplained stock exposure.
- A POS sync-gap sale can create possible revenue exposure without proving that payment was missed.
- A stock-count difference can show measured unexplained consumption without establishing its cause.

The application labels causes and outcomes according to the available evidence. It does not treat an unexplained movement as confirmed theft.

[Back to top](#qsr-financial-loss-investigator)

## Why Mozaik?

Three independent AI assistants could each produce a useful summary, but isolated summaries would make it harder to connect a supplier change to recipe margins, or a stock discrepancy to production, sales, waste and returns on the same date.

Mozaik provides the runtime structure used in this prototype:

- three agents join the same runtime;
- each agent has record-retrieval and financial-calculation tools;
- a shared state holds the active dataset and published findings;
- agents start their initial evidence reviews concurrently;
- findings are sent to peers through runtime messages;
- each agent has one bounded review loop to question or revise its conclusion;
- the server emits the activity feed, preserves each agent's final finding, and builds a deterministic source-linked problem report after the run.

This architecture gives the product a practical reason to use multiple agents. Sophie can surface a procurement change, Adam can connect it to margins, and Alex can add stock or waste context. The activity feed and structured report preserve those final agent findings alongside the deterministic financial problems and the uncertainty that remains.

The final event records agent intervals and measured overlap so concurrency is observable in the application rather than only described in the README.

[Back to top](#qsr-financial-loss-investigator)

## System architecture

```mermaid
flowchart LR
    UI["React UI<br/>src/App.tsx"]
    HTTP["Node HTTP server<br/>server/index.ts"]
    RUN["Investigation run<br/>server/investigation.ts"]
    STATE["Mozaik shared runtime state<br/>dataset + findings"]
    SOPHIE["Sophie<br/>Procurement"]
    ALEX["Alex<br/>Stock & Production"]
    ADAM["Adam<br/>Sales & Finance"]
    TOOLS["Record retrieval and<br/>calculation tools"]
    CALC["Deterministic calculations<br/>src/calculations.ts"]
    INFERENCE["Explicit inference mode<br/>OpenAI, Gemini or offline mock"]
    EVENTS["Server-sent events<br/>activity stream"]
    REPORT["Source-linked structured report"]

    UI -->|POST active dataset| HTTP
    HTTP --> RUN
    RUN -->|initialize| STATE
    RUN -->|precompute active dataset| CALC
    RUN --> SOPHIE
    RUN --> ALEX
    RUN --> ADAM
    STATE <--> SOPHIE
    STATE <--> ALEX
    STATE <--> ADAM
    SOPHIE --> TOOLS
    ALEX --> TOOLS
    ADAM --> TOOLS
    TOOLS -->|read dataset + deterministic results| CALC
    SOPHIE <-->|Mozaik messages and peer review| ALEX
    ALEX <-->|Mozaik messages and peer review| ADAM
    SOPHIE <-->|Mozaik messages and peer review| ADAM
    STATE --> REPORT
    INFERENCE --> RUN
    RUN --> EVENTS
    EVENTS -->|GET event stream| UI
    REPORT --> UI
```

### What is implemented

- The frontend is a React application built with Vite.
- The backend is a small Node HTTP server. In production-style mode it serves `dist/` and the investigation endpoints from the same process.
- Each run receives the current in-memory dataset from the browser. There is no database.
- `server/investigation.ts` loads the published ESM build of `@mozaik-ai/core` version `6.0.0`, defines a typed runtime, joins the three agents and starts their loops.
- The agents use a record-retrieval tool and deterministic calculation tool. The model is asked to interpret evidence and classify findings; financial amounts in the consolidated problem report come from the calculation layer. The report also preserves the agents' final structured findings.
- The browser opens a server-sent event stream at `/api/investigations/:id/events` for live activity. The server sends heartbeats while provider requests wait.
- Live provider selection is explicit. OpenAI uses the Mozaik-supported model configured by `MOZAIK_MODEL`; Gemini uses the selected Mozaik-supported Google model with a compatibility mapper for function calling; offline mode uses a deterministic local runner.

There is no authentication, payment integration, external POS connection, bank connection or persistent investigation store in this prototype.

[Back to top](#qsr-financial-loss-investigator)

## Design decisions

These choices keep the prototype understandable to a restaurant owner, verifiable by a judge and dependable within its stated limits.

| Decision | Practical benefit |
| --- | --- |
| QSR-specific scope | A focused restaurant case makes the records, risks and recommended actions concrete instead of pretending to serve every type of business. |
| Standardized recipes and ingredient quantities | Owners can compare expected usage, recipe cost and ingredient margin using explicit quantities rather than vague estimates. |
| Interconnected business records | Dates, ingredients, products and source IDs let an investigator cross-check purchases, stock, production, waste and sales. |
| Scenario simulation and manual record edits | Judges get repeatable cases for comparison, then can change one source record to independently test how evidence affects the result. |
| Three specialist investigators | Procurement, stock and production, and sales and finance each have a clear review job, so the owner sees complementary perspectives. |
| Genuine Mozaik concurrency | The three initial reviews start without waiting for one another. The measured overlap makes the multi-agent design observable rather than cosmetic. |
| Shared evidence and bounded peer review | Investigators can challenge a peer's evidence and revise a conclusion, while the bounded loop keeps runtime and provider use controlled. |
| Humanized investigator names and avatars | Sophie, Alex and Adam make a streamed technical process easier for an owner and judge to follow without hiding that they are AI investigators. |
| Event-driven collaboration visualization | The map pulses during active work and shows directed signals only for streamed peer-review events, so the animation does not fabricate communication. |
| Deterministic financial calculations | Revenue, procurement, waste, stock exposure, price changes and margins are reproducible and are not left to model arithmetic. |
| Source record traceability | Record IDs and calculation methods let a judge or owner open the underlying business record and verify a finding. |
| Financial uncertainty and responsible conclusions | Confirmed facts, measured discrepancies, possible exposure and unknowns stay separate, reducing the risk of turning an unexplained movement into an accusation. |
| Browser-native PDF report export | Owners can retain or share the existing investigation result with a manager or accountant without adding a report database or a PDF service. |
| Automatic inference retries | Temporary provider failures get bounded retries and backoff, so a transient error is less likely to end a run immediately while permanent failures remain visible. |
| Offline inference support | A judge can run the real Mozaik lifecycle without a provider key, paid quota or network-dependent model response. |
| Intentional scope control and no database | In-memory data keeps the prototype small and easy to run locally. It also makes the limitation clear: there is no authentication, report history or persistent storage yet. |

[Back to top](#qsr-financial-loss-investigator)

## Financial integrity

The application is deliberately conservative about what it calls a loss.

### Deterministic calculations

`src/calculations.ts` calculates the numeric evidence used by the agents and report. The main calculations include:

- recorded revenue as the sum of `netRevenue`;
- procurement cost as `receivedQty × unitCost`;
- supplier delivery shortfalls from ordered quantity minus received quantity;
- confirmed procurement loss only for paid-but-undelivered quantity;
- dated supplier and ingredient unit-cost changes;
- documented waste cost from waste records;
- actual stock consumption from `opening + received − closing`;
- expected stock usage from dated production, sales and waste records;
- positive unexplained stock consumption valued at the latest tracked ingredient cost;
- standardized recipe costs and ingredient margins;
- possible POS-gap revenue, kept separate from confirmed loss and unexplained ingredient exposure.

Evidence calculations and report impact items return source IDs and a short method description. Aggregate dashboard totals are numeric summaries derived from the active records. The report displays the evidence methods and IDs so a judge can inspect how a number was produced.

### Confirmed loss versus possible exposure

The report distinguishes four evidence classifications:

| Classification | Meaning in this prototype |
| --- | --- |
| Confirmed | A source-backed fact or calculation supported by the available records |
| Inference | A measured discrepancy whose cause is not established |
| Possible | An exposure or explanation that requires reconciliation or owner review |
| Unknown | A question the available records cannot answer |

Documented waste, recipe price impact, possible unrecorded revenue and positive stock exposure remain separate so the same amount is not casually counted twice.

### Scope of financial advice

This prototype is an investigation aid, not accounting, audit, legal or investment advice. A business owner should verify source records, payment settlements, receiving logs, physical counts and local requirements before making financial, employment or legal decisions.

[Back to top](#qsr-financial-loss-investigator)

## Getting started

### Prerequisites

- Node.js 20 or newer
- npm

### Install and run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Open the Vite URL shown in the terminal. `npm run dev` starts both the Vite frontend and the Node API server. The Vite server proxies `/api` requests to the API server on port `8787` by default, or to the same `PORT` value when you override it.

For a production-style local run:

```bash
npm run build
npm run start
```

The API server serves the built frontend from `dist/` and the investigation endpoints from the same process.

### Environment variables

Copy `.env.example` to `.env`. Keep credentials in `.env`; never commit them.

| Variable | Purpose |
| --- | --- |
| `INFERENCE_PROVIDER` | `openai` by default, or `gemini` to select Gemini explicitly. There is no automatic provider fallback. |
| `OPENAI_API_KEY` | Required when `INFERENCE_PROVIDER=openai`. The key stays server-side. |
| `MOZAIK_MODEL` | Optional OpenAI model name supported by the installed Mozaik package. Defaults to `gpt-5.4-mini`. |
| `GEMINI_API_KEY` | Required when `INFERENCE_PROVIDER=gemini`. |
| `GEMINI_MODEL` | Optional Gemini model name. Defaults to `gemini-3.5-flash-lite`. It must be supported by the installed Mozaik package and support function calling. |
| `GEMINI_RPM_LIMIT` | Optional local request pacing limit. Defaults to 12 requests per minute and is shared by concurrent Gemini agents in the server process. Keep it at or below the active Google AI Studio limit. |
| `MOCK_INFERENCE` | Set to `true` for offline mode. It takes precedence over provider settings and API keys. |
| `PORT` | Optional API server port. Defaults to `8787`. |
| `HOST` | Optional bind host. Defaults to `localhost`; use `127.0.0.1` behind the VPS reverse proxy. |
| `ALLOWED_ORIGIN` | Optional exact browser origin allowed for cross-origin API and SSE calls. Same-origin production does not need this. |
| `MAX_ACTIVE_INVESTIGATIONS` | Maximum simultaneous investigations. Defaults to 2 and is checked before inference starts. |
| `INVESTIGATION_RATE_LIMIT_PER_MINUTE` | Maximum accepted investigation starts per server process per minute. Defaults to 2. |
| `DAILY_LIVE_INVESTIGATION_BUDGET` | Maximum accepted live investigations per UTC day. Defaults to 10; the in-memory counter resets when the process restarts. |
| `INVESTIGATION_RETENTION_MINUTES` | How long completed or failed runs remain available for report/SSE retrieval. Active runs are never removed. Defaults to 15 minutes. |

For a zero-cost offline run:

```bash
cp .env.example .env
# Edit .env and set MOCK_INFERENCE=true.
npm run dev
```

For a zero-cost Gemini run, set `INFERENCE_PROVIDER=gemini` and add `GEMINI_API_KEY`. Gemini free-tier availability and quotas are controlled by the Google project and can change.

Official references: [JigJoy finance track](https://build.jigjoy.ai/tracks/finance), [hackathon rules](https://build.jigjoy.ai/rules), [Mozaik installation and docs](https://docs.jigjoy.ai/docs/installation), [Google Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling), and [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).

[Back to top](#qsr-financial-loss-investigator)

## Inference modes

### Live Gemini mode

Set `INFERENCE_PROVIDER=gemini` and provide `GEMINI_API_KEY`. The server selects the configured Gemini model from Mozaik's supported function-calling models, applies the shared `GEMINI_RPM_LIMIT` pacing and uses the Gemini compatibility mapper in `server/investigation.ts`.

Temporary Gemini failures are retried only at the individual inference request: up to three retries after the initial request, with approximately 2, 4 and 8 second backoff plus small jitter. Provider `Retry-After` instructions are honored. Permanent configuration errors and explicit daily-quota exhaustion are not retried.

### OpenAI mode

OpenAI is the default live provider. Set `OPENAI_API_KEY`, optionally set `MOZAIK_MODEL`, and leave `INFERENCE_PROVIDER` unset or set it to `openai`. The application uses the selected model through Mozaik. It does not require a `MOZAIK_API_KEY` or cloud pairing to run.

### Offline mock mode

Set `MOCK_INFERENCE=true`. This mode:

- does not require an OpenAI or Gemini API key;
- still loads and runs the real Mozaik runtime;
- still creates concurrent agents, shared state, runtime messages and the bounded peer-review lifecycle;
- uses deterministic local responses instead of a provider model.

Offline mode demonstrates runtime and collaboration behavior. It is not an evaluation of an LLM's reasoning quality.

### Provider behavior

The selected live provider is used directly. A missing key, unsupported model, exhausted daily quota or other permanent provider error ends the investigation; the server does not silently switch to a different provider. When temporary retries are exhausted, available evidence is preserved in an incomplete report and the UI offers Run again.

The HTTP server rejects starts when two investigations are already active, when the start-rate limit is exceeded, or when the live daily budget is exhausted. These checks run before Mozaik or provider inference. Completed and failed runs are retained briefly so the full report can be fetched, then cleaned up; active runs are not cleaned up.

[Back to top](#qsr-financial-loss-investigator)

## Verified OVH deployment

The deployed application is available at [qsr.penipex.com](https://qsr.penipex.com/). This deployment was verified on 27 November 2026 using the pushed application commit `35f03ac`:

- HTTPS frontend, JavaScript assets and `/api/health` returned successfully.
- A public offline run produced a complete SSE stream, `report.ready`, `investigation.completed`, and all three investigator findings.
- One genuine Gemini run completed in 74.2 seconds with 27 SSE events, a complete report containing all three findings, no retries and no provider error.
- The service stayed within its 300 MB memory-high and 384 MB memory-max ceilings; the observed live cgroup peak was approximately 153 MB.
- The origin certificate is managed by Let’s Encrypt, and the app-specific Nginx proxy disables SSE buffering with long read/send timeouts.

Deployment limitations: the daily live-investigation counter is in memory and resets after a service restart; the application rate limiter is also process-local, with Nginx and the provider quota providing additional controls. The app intentionally has no authentication or database in this deployment scope. Cloudflare should remain configured for Full (strict) origin validation. No browser visual test is claimed here. `npm audit --omit=dev` still reports the existing Vite/esbuild advisories; a breaking Vite upgrade was not included in this deployment.

## Reliability and verification

The reliability behavior implemented in the server includes:

- temporary-provider retry classification for common 5xx responses, rate limits, timeouts and network interruptions;
- up to three retries after the initial inference request;
- exponential backoff of about 2, 4 and 8 seconds, plus small jitter;
- provider retry-delay instructions when present;
- a shared Gemini request limiter, defaulting to 3 requests per minute;
- server-sent event heartbeats while requests wait;
- partial report preservation when a live run cannot finish;
- an explicit Run again path for incomplete reports.

The repository's verification commands are:

```bash
npm run test:inference
npm run test:calculations
npm run build
```

The inference test covers temporary recovery, exhausted retries, permanent errors, daily-quota classification and provider retry instructions. The calculation test covers healthy reconciliation, rising costs, slow sales and waste, stock discrepancy, supplier shortfalls and an offline end-to-end Mozaik run with peer questions, revised conclusions and a structured report.

The final acceptance audit is recorded below. Its results distinguish automated, offline, live-provider, source-inspection and not-tested evidence.

[Back to top](#qsr-financial-loss-investigator)

## Final acceptance audit — 27 November 2026

This audit compares the README with the implementation, runs the repository tests, exercises the offline HTTP/SSE workflow, runs the requested single live Gemini investigation, and checks the documented references and assets. Broad scenario coverage uses deterministic offline calculations. The live-provider evidence below is from one combined-scenario Gemini run only.

### A. Eligibility and compliance — PASS

| Check | Evidence | Result |
| --- | --- | --- |
| Mozaik dependency | `package.json` pins `@mozaik-ai/core` to `6.0.0`; the server imports and initializes its runtime. | PASS |
| Concurrent agents | Three agents start without awaiting one another; the offline run measured 4 ms overlap and the live run measured 102,706 ms overlap. | PASS |
| Synthetic/public data | The dataset is generated in `src/data.ts` for the fictional Meekay Shawarma & Grills; there are no POS, bank, supplier-account or payment integrations. | PASS |
| Financial classification | The report separates confirmed facts, measured inferences, possible exposure and unknowns. | PASS |
| Disclaimer | README and UI state that the prototype is not accounting, audit, legal, employment, investment or financial advice. | PASS |
| Asset rights | Geist font files are local and accompanied by the SIL Open Font License; avatars are local SVG assets. | PASS |
| Secrets/public repository scope | `.env` is ignored, `.env.example` contains placeholders, and a scan of public-scope source files found no key values. This workspace is not a Git checkout, so remote history and commit contents could not be audited. | PASS with repository-history caveat |

The official finance track and rules links are included in the README and resolved during this audit. The rules require Mozaik, two or more concurrent agents, and synthetic or public data; this implementation meets those requirements.

### B. Test results

| Test | Expected outcome | Actual outcome | Status |
| --- | --- | --- | --- |
| `npm run test:calculations` | Healthy reconciliation, scenario calculations, concurrent offline Mozaik run and structured report pass. | Passed; the post-fix assertion also confirms the report preserves Procurement, Stock & Production, and Sales & Financial findings. | PASS |
| `npm run test:inference` | Temporary recovery, rate-limit classification, provider retry hints, permanent errors, daily quota classification and exhausted retries behave as specified. | Passed with simulated provider errors; no additional live provider call was made. | PASS |
| Offline scenario matrix | Every preset produces the expected independent deterministic values. | All eight presets passed, including healthy, shortage, spoilage, POS-gap sales, rising costs, slow sales/waste, stock discrepancy and combined. | PASS |
| Manual record edit | Changed records alter the calculated totals and investigation evidence. | A +₦1,000 sales edit changed revenue by exactly ₦1,000; changing `STK-1116` closing chicken to 7 kg produced ₦4,200 exposure. | PASS |
| Incomplete evidence | Missing payment fields must not become confirmed cash loss. | Removing `paidQty` and `invoicedQty` from `PO-1110` kept confirmed procurement loss at ₦0 and produced “no cash loss is confirmed.” | PASS |
| Source-ID integrity and deduplication | Calculated IDs exist in the active dataset; repeated financial amounts are not duplicated in the consolidated report. | All scenario calculation IDs resolved; report financial-impact keys were unique. | PASS |
| Offline HTTP/SSE walkthrough | Health, POST, streamed activity, peer review and terminal report complete without an API key. | Clean local server returned health 200, POST 202, and a complete event stream with concurrent starts, peer questions, revisions and report completion. | PASS |
| Report export implementation | Available reports expose native `window.print()` export and a dedicated print-only A4 stylesheet that hides navigation, controls, activity and dashboard content while preserving report fields. | Source inspection confirms the button, report timestamp, metadata, summaries, findings, source references, attribution, synthetic-data notice, disclaimer and incomplete status handling. No extra inference or calculations are called by export. | PASS — source verified; print preview pending |
| Retry UI, failure recovery, heartbeat under a long wait and duplicate tool-call behavior | Browser-visible temporary failure/retry/recovery behavior is verified end to end. | Code paths and retry tests exist; browser-level and provider-failure recovery were not exercised end to end. | NOT TESTED |
| Browser acceptance path | Overview → records → scenario → investigation → report → source record, responsive layout, console and accessibility behavior pass in a browser. | No browser automation or browser inspection capability was available in this workspace. | NOT TESTED |
| Internal links and local assets | README anchors and referenced local assets resolve. | Anchor targets were checked against headings; `public/avatars/*`, Geist fonts and production-served `/avatars/*` and `/fonts/*` loaded successfully. | PASS |
| External references | Official rules, finance track, Mozaik docs, Gemini docs and the two real-world articles resolve. | All referenced URLs opened successfully during the audit. | PASS |

### C. Financial integrity audit

All amounts below are independently calculated from the active synthetic records by `src/calculations.ts`; they are not model-generated arithmetic.

| Scenario / check | Expected outcome | Actual outcome | Status |
| --- | --- | --- | --- |
| Healthy baseline | No unexplained exposure or confirmed supplier cash loss. | Revenue ₦1,641,600; purchase costs ₦551,200; waste ₦19,020; exposure ₦0; confirmed procurement loss ₦0. | PASS |
| Supplier shortfall | Six kilograms short across `PO-1110` (2 kg) and `PO-1116` (4 kg); paid quantity equals received quantity, so confirmed cash loss is ₦0. | Exactly 6 kg shortfall; confirmed procurement loss ₦0. | PASS |
| Rising chicken price | ₦4,200/kg → ₦5,600/kg, +33.3%; shawarma margin −₦280/portion; grilled chicken & fries margin −₦840/portion. | Exactly those values: margins ₦2,975 → ₦2,695 and ₦4,194 → ₦3,354. | PASS |
| Equipment failure & spoilage | Recorded waste is reported separately from unexplained exposure. | Waste ₦36,060; exposure ₦0; chiller incident and waste records remain source-linked. | PASS |
| Possible unrecorded sales | POS sync gap is possible exposure, not confirmed missing revenue. | Possible revenue exposure ₦22,500 from `SAL-1113`; no confirmed missing revenue. | PASS |
| Slow sales & excess waste | Additional documented waste changes waste totals without inventing theft. | Waste ₦46,260; exposure ₦0. | PASS |
| Unexplained stock discrepancy | Positive unexplained consumption is an inference, not theft. | 14.6 kg chicken variance valued at ₦61,320; classification remains measured discrepancy/inference. | PASS |
| Multiple simultaneous problems | Components remain separate and are not added into one unsupported loss total. | Revenue ₦1,567,900; purchase costs ₦596,560; waste ₦46,260; stock exposure ₦81,760; possible POS-gap revenue ₦22,500; confirmed procurement loss ₦0. | PASS |

The dashboard metrics and daily chart read the active dataset. The final report uses the same dataset snapshot and deterministic calculations. Ingredient margin is explicitly labelled as ingredient margin, not net profit. No tested scenario fabricated a supplier-quality fact, employee accusation, theft conclusion or source record.

### D. Mozaik collaboration evidence

The runtime creates Sophie (`Procurement Intelligence`), Alex (`Stock & Production Intelligence`) and Adam (`Sales & Financial Intelligence`) with distinct instructions and the same runtime state. Each receives record-retrieval and deterministic-calculation tools. Initial loops start without awaiting one another; runtime messages then trigger one bounded peer-review loop per agent.

The final live configuration used Gemini `gemini-3.5-flash-lite` with the existing `.env` `GEMINI_RPM_LIMIT=12` setting. No provider fallback was enabled.

| Run | Agent start times | Agent end times | Measured overlap | Result |
| --- | --- | --- | --- | --- |
| Offline combined scenario | 09:40:51.895Z / .896Z / .897Z | 09:40:51.900Z for all three | 4 ms | Complete; 3 peer questions and 3 revised conclusions. |
| One live Gemini combined scenario | 09:41:57.668Z / .669Z / .670Z | Sophie 09:43:25.740Z; Adam 09:43:40.376Z; Alex 09:43:50.638Z | 102,706 ms | Complete in 113,397 ms; six recorded HTTP 503 retry events; no terminal failure. |

Verified cross-agent evidence from the live run:

- Alex sent Procurement and Sales the 14.6 kg stock/production discrepancy evidence (`STK-1116`, `PRD-1116`, with waste and incident context). Procurement revised its conclusion to connect that variance to the delivery context while retaining the no-overpayment qualification. Sales revised its conclusion to keep the `SAL-1113` POS gap as possible exposure and account for valid returns.
- Procurement sent Alex the dated delivery and supplier-price evidence (`PO-1110`, `PO-1116`, `SUP-001`, `SUP-002`, `SUP-005`); Alex’s revision cross-checked that against stock and production records.
- After the report-preservation fix, the offline regression test confirmed the structured report contains all three final agent findings. The live run itself was captured immediately before that small report-shape fix; its live collaboration timings and evidence remain valid, while the post-fix offline test is the evidence for the final report contributor shape.

The UI’s collaboration map derives sender/receiver signals from streamed `question.sent` event details; it does not create a fixed animation independent of runtime events. Without shared evidence, each investigator could still produce an isolated summary, but the procurement-to-stock and stock-to-sales qualifications above would not be available to the peer-review loop.

### E. Browser and usability audit

Browser automation was unavailable, so this section is not a browser pass. Source and HTTP inspection found responsive breakpoints for desktop, tablet and mobile, `prefers-reduced-motion` rules, accessible labels for the primary controls and collaboration map, local fonts, and local SVG avatars. The source now invalidates stale reports on scenario changes, resets and edits, and guards against concurrent duplicate starts. The export button uses native `window.print()` and `src/print.css` defines A4 sizing, print-only content, page-break controls and the report disclaimer. Console errors, pixel-level layout, screen-reader behavior, browser print preview and the complete first-time-owner browser journey remain NOT TESTED.

### F. Fresh installation and reproducibility

- A separate temporary copy, without the workspace `node_modules`, `dist` or `.env`, installed successfully with `npm ci` using the lockfile and a fresh temporary npm cache.
- The clean copy passed `npm run test:calculations`, `npm run test:inference` and `npm run build`.
- `npm run start` served the production build; health returned 200, the frontend returned 200, and local SVG/font assets were served.
- `npm run dev` was verified in offline mode. A custom `PORT=8801` was proxied correctly through Vite after fixing the previously hard-coded proxy target.
- Node.js 20.15.0 was the audit runtime; the README requires Node.js 20 or newer. `package-lock.json` is present and the Mozaik version is exact.
- Offline mode works without a provider key. Live OpenAI and Gemini configuration is documented, explicit, and does not silently fall back or switch to paid inference.
- `npm audit` reports two unresolved vulnerabilities in the installed Vite/esbuild dependency chain; the suggested force-fix would be a breaking Vite upgrade and was not applied during this critical-defect audit.

### G. Security and deployment readiness

No key values or personal/customer/account data were found in the public source scope. `.env` is ignored and credentials are read server-side; the frontend bundle contains no provider key. The production-style server serves `dist/` and the investigation API from one process, and SSE uses keep-alive heartbeats.

The principal deployment risk is intentional prototype scope: the API has no authentication or authorization, and the investigation endpoint accepts public requests. An unrestricted live deployment could exhaust the configured Gemini or OpenAI quota. The smallest practical mitigation without adding infrastructure is to publish/use the offline demo for judging and keep live-provider deployment private or protected externally; do not expose the configured live endpoint publicly.

### H. Provisional hackathon score — 90/100

| Official criterion | Score | Evidence and deduction |
| --- | ---: | --- |
| Useful finance problem | **27/30** | Concrete QSR owner problem, emotionally clear product narrative, eight deterministic scenarios and source-linked actions. Deduction: one fictional outlet, 14-day synthetic window and no real-system integrations. |
| Multi-agent design on Mozaik | **29/30** | Three distinct agents, real concurrent Mozaik loops, shared state, runtime messages, peer cross-checks, measured overlap and final findings preserved. Deduction: one bounded review round and no persistent multi-run collaboration history. |
| Functional and reproducible implementation | **20/25** | Clean install, lockfile, offline no-key path, build, tests, API/SSE and configurable dev port pass. Deduction: browser acceptance, deployment and screenshots were not tested/included; data is in memory. |
| Financial data integrity, source references and no invented figures | **14/15** | Deterministic calculations, source IDs, conservative classifications, verified shortfall/margin figures and no invented records. Deduction: incomplete evidence and latest-cost valuation still require owner reconciliation; this is not an accounting system. |

This is an evidence-based provisional score, not an official judging result. NOT TESTED browser items were not awarded points as if they passed.

### I. Remaining limitations

- No browser automation was available for this audit; console, visual layout and full UI acceptance remain unverified.
- No deployment URL or committed screenshots are included.
- The app has no authentication, authorization, database, persistent report store, audit log or multi-user workspace. Report export is browser-native print-to-PDF only; there is no report history or external storage.
- Browser print preview and PDF visual output were not available for verification in this audit; the source-level export path is verified and this remains a submission disclosure.
- The live endpoint is not safe to expose without external access control and quota protection.
- The Vite/esbuild dependency advisory remains unresolved because the available force fix is a breaking upgrade.
- The data is synthetic, one-outlet, 14-day evidence. A discrepancy does not establish theft, intent, employee responsibility or supplier fault.
- Live provider results depend on model availability, credentials, quotas and transient provider failures. The final live run did recover from actual HTTP 503 responses, but that is not a guarantee of future availability.

### J. Final verdict — READY TO SUBMIT

The audit found and fixed two critical user-journey defects: stale reports could survive an active-dataset change, and duplicate investigations could be started while a run was already in flight. It also corrected the Vite custom-port proxy, preserved the three agents’ final findings in the structured report and added a source-verified native print-to-PDF export. Automated, offline, clean-install and one live Gemini evidence path now pass. Submit with the offline demo as the reproducible judge path, disclose that browser acceptance and print-preview visuals were not tested, and do not publish the live provider endpoint without external access control.

---

## Hackathon rubric alignment

| Criterion | How the implementation addresses it |
| --- | --- |
| Useful finance problem | It focuses on a concrete QSR problem: connecting procurement, stock, production, waste and sales evidence for owners who cannot supervise every transaction in person. |
| Genuine Mozaik multi-agent architecture | The server uses `defineRuntime`, `RuntimeState`, `createAgent`, `join`, `runLoop` and runtime messages from `@mozaik-ai/core` 6.0.0. Three agents investigate concurrently and review peer evidence. |
| Functional and reproducible application | A judge can run the frontend and API locally, select a scenario, edit records, run offline without an API key and inspect the streamed investigation and report. |
| Financial data integrity | Numeric amounts come from deterministic functions with source IDs and method descriptions. Supplier shortfalls, confirmed losses, documented waste, possible revenue exposure, ingredient margins and unknowns are kept separate. |

This section describes implementation evidence. It does not assign or imply an official score.

[Back to top](#qsr-financial-loss-investigator)

## Current limitations

- The records are synthetic and represent one fictional restaurant, one outlet and a limited 14-day window.
- The prototype has no direct integration with a real POS, bank account, inventory system, supplier portal or accounting platform.
- Live AI mode depends on the selected provider, configured model, credentials, availability and applicable quotas.
- Conclusions depend on the quality, completeness and consistency of the records supplied to the active run.
- An unexplained discrepancy does not establish theft, intent or a responsible person.
- The prototype stores active datasets and investigation runs in memory. Data disappears when the server stops.
- There is no authentication, authorization, multi-user workspace, audit log, database, report history or persistent report export. The implemented export is browser-native print-to-PDF only.
- A publicly exposed live-provider endpoint could consume provider quota because this prototype has no authentication or authorization; use the offline mode for public judging or protect the endpoint externally.
- The current Vite/esbuild dependency chain has unresolved `npm audit` findings; the available force fix would be a breaking Vite upgrade.
- The application does not provide accounting, legal, employment or investment advice.
- No deployment URL or committed application screenshots are included yet.

[Back to top](#qsr-financial-loss-investigator)

## Future opportunities

The current prototype could evolve into a production tool with clear separation between implemented behavior and future work. Possible next steps include:

- connectors for POS, bank settlement, inventory, accounting and supplier systems;
- scheduled daily or weekly investigations across multiple outlets;
- owner-configurable thresholds and controls for discounts, stock counts and receiving;
- persistent report history, server-side export, alerting and approval workflows;
- stronger user access controls, audit history and persistent storage;
- human review workflows for disputes, supplier credits, refunds and employee investigations.

These are opportunities, not current features of this repository.

[Back to top](#qsr-financial-loss-investigator)

## Closing statement

Every small business represents someone's hard work, savings, sacrifice and ambition.

Business owners deserve to understand what happens to their money without the need for constant physical supervision.

They don't have to be everywhere.

They need the right information, the right insights and the right team.

**Protect what you've worked so hard to build.**
