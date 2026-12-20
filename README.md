# RootTrace AI

**HACKDAY 2.0 · IND06 · Cross-System Root-Cause Analysis for Multi-Stage Production Defects**

Don't just detect defects. Understand, trace and prevent them.

Manufacturing, supplier and quality systems record different parts of a component's journey. A rejected diameter alone cannot tell an engineer whether machining, heat treatment or the gauge needs attention. RootTrace links five stages, tests candidate explanations against historical passes and identifies other parts worth inspecting.

![Production overview](docs/overview.png)

## Run locally

Use Python 3.12, Node 22.23 or compatible, and npm. From this directory in PowerShell run

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
npm ci
npm run build
python -m uvicorn main:app --host 127.0.0.1 --port 8082
```

On macOS or Linux use `python3 -m venv .venv` and `source .venv/bin/activate` instead of the first two commands. Visit [RootTrace](http://127.0.0.1:8082) or [API docs](http://127.0.0.1:8082/docs). Package installation requires network access. The application runs locally without AI keys, cloud inference or external fonts.

For hot reload, run `python -m uvicorn main:app --reload --port 8000` and `npm run dev` in separate terminals. Vite proxies /api to port 8000. Build before starting the single-server version so FastAPI can mount dist.

## Three-minute demo

1. Open the latest rejection **RT-19199** in Overview. Compare heat treatment and wear against the passing population in Defect DNA. Check the Challenger's passing examples where available. Inspect the containment list and its shared assets.
2. In Evidence Explorer select the CNC node to see its source ID, tool, cycle count and readings. In Factory Twin rewind and play the five stage snapshots. Playback uses equal intervals. Timestamps show the actual recorded spacing.
3. In Scenario Lab correct both deviations to nominal and compare the simulated diameter and single-part rejection cost. Restore the original to repeat.
4. Select **RT-19195** in Investigations. The primary and independent classifications disagree. Verify the gauge before ordering a tool change. Print the report or save as PDF through the browser.
5. Open Evaluation and run the blind lab. Compare mixed trials to the original benchmark and download the cases. To practice ingestion, open Import data → Use example files → Map columns → Preview dataset. Inspect AX-102 before importing. Import data also offers a return to the original demo.

![Investigation and counterevidence](docs/investigation.png)
![Selectable source records](docs/evidence.png)

## Architecture and innovation

```mermaid
flowchart LR
  A[Seeded Python generator] --> D[(SQLite datasets)]
  B[Multiple CSV and JSON exports] --> C[Map fields and normalize units and UTC]
  C --> R[Exact part or explicit batch joins]
  R --> V[Resolve conflicts and preview]
  V -->|User commits validated snapshot| D
  D --> E[NetworkX component paths]
  E --> F[Pandas statistics and sklearn Isolation Forest]
  F --> G[Detective threshold and history ranking]
  G --> H[Challenger shared-source passes]
  H --> I[Deterministic source and path checks]
  I --> J[React and TypeScript workspace]
  J --> K[React Flow evidence and SVG replay]
  J --> L[Recharts overview and printable reports]
  J --> M[Containment and counterfactual model]
  J --> N[Browser-local confirmed cases]
  O[Independent mixed generator] -->|Events only| E
  O -->|Hidden labels| P[Post-analysis scoring]
  I -->|Paired predictions| P --> J
```

* **engine.py** generates records, validates exports, constructs chronological paths and evaluates hypotheses. **main.py** stores normalized datasets as SQLite JSON snapshots, caches up to three analyses and serves the built app. GET /api/data/demo or /api/data/{key} reads a dataset. POST /api/import accepts multipart field file. GET /api/evaluate reproduces the original scoring. GET /api/benchmark?seed=91801 runs both engines on both suites.
* **src.tsx**, **Machines.tsx** and **style.css** implement the Vite, React, TypeScript and Tailwind interface. Process and gauge evidence appear together in the component passport. The local case log requires explicit engineer confirmation and retrieves shared deviations first. It does not automatically retrain a model.
* The Detective and Challenger are deterministic analytical routines. The Detective ranks connected violations on rejects and checks additional warning criteria on passing parts. Stage times must strictly increase. Unknown inspection status causes abstention. The Challenger searches prior passes with the same violation and tool, batch, fixture, gauge or machine, depending on the parameter. Up to ten examples are linked. The validator recomputes candidate paths and checks counterexample flags. These checks cannot authenticate source instruments.
* Severity is distance from nominal in tolerance bands, capped at four for scoring. The engine adds the historical difference in reject rates with and without a violation, shrunk by n/(n+8) for n earlier exposed observations. When reference data exists, its signed displacement in tolerance bands (clipped to ±1) is multiplied by the average earlier clipped displacement for same-direction excursions, with eight neutral pseudo-observations. This favors process deviations consistent with the observed direction of distortion. Comparable passes subtract 0.04 each up to 0.35. A gauge deviation gains 1.5 points if the primary reading fails and the reference passes. No injected labels are used. Points rank associations and are uncalibrated.
* Passing parts get a process warning only for deviations of at least 1.35 bands accompanied by displacement of at least 40% of the inspection tolerance (reference preferred, primary fallback), or a primary/reference offset of at least twice the allowed gauge difference. These are provisional engineering heuristics. Use the Process warning filter in Investigations. The overview rejection count remains based on the primary reading.
* The planner sorts candidate points or missing-field weight 1 by estimated minutes, prioritizing independent checks on disagreement. This is a heuristic proxy for information value. Containment lists shared batches or tools and machines or fixtures shared within 30 minutes, ordered by match count. Inspect before quarantining.
* Passing-part means and sample standard deviations use strictly earlier connected observations per parameter. Equal timestamps are held back together. Absolute z-scores over three trigger a deviation flag. Isolation Forest freezes the first 32 complete connected passes and scores only complete observations strictly later than the training cutoff. Negative decision scores indicate atypical observations. Neither signal alone determines rejection or supplies a cause. Only the primary diameter outside 25 mm ± the row's tolerance triggers rejection.
* The simulator holds the measured residual fixed. Each process contribution is 0.115 mm times max(0, absolute distance from nominal / allowed deviation − 1). The new reading equals the original plus changes in these contributions and signed gauge offset. Cost is one editable rejection charge, initially $150, or zero on pass. This synthetic equation is shared with generation. It has no industrial calibration.

## Data contract

Use only synthetic or authorized non-sensitive records. Run `python engine.py` to reproduce **production.json** (seed 42, 1,200 parts, 6,000 events) and **sample.csv** (10 parts). The server seeds demo at database creation. Regenerating files leaves saved datasets alone.

### Import separate manufacturing files

Choose **Help & guide** in the top header beside **Import data**. On mobile, tap the question mark. Each page has its own pop-up walkthrough. Use Next and Back or the left and right arrow keys. Open Steps to jump directly to a topic. The progress bar shows how far you have come. The Overview has 12 steps. Investigations has up to 17, depending on the available evidence. The guide uses the current component’s actual readings, reference and tolerance and skips controls that are unavailable. Press Escape or Skip tour to exit. Reopen Help & guide to start again. Inside the import window, choose **Help** to see the steps for your current task without losing mappings or edits. Closing the import window discards the draft.

![Header help and contextual tour](docs/guide.png)

![Reading the selected part’s tolerance](docs/guide-reading.png)

1. **Add files.** Choose up to 12 distinctly named UTF-8 CSV exports, single-sheet XLSX workbooks with values only, or JSON arrays of flat records, up to 8 MB in total. Both the source and expanded dataset are capped at 15,000 events. Add files together or individually. For a guided trial choose **Use example files**. Download the individual templates there or open [examples](examples/). The original combined format in [sample.csv](sample.csv) still works.
2. **Map columns.** Select each file tab. Filename hints and unambiguous column aliases suggest the stage and fields. Confirm the source's actual units. Unmapped columns are ignored. Every event needs a record ID unique within its stage and an ISO timestamp. Times without offsets use UTC. A combined export must use the exact stage names below. Keep identifiers as text to preserve leading zeros.
3. **Choose how to join.** Default joins use exact component IDs. Supply a batch in at least one row per component. A unique known batch fills blank batch fields for that component. For a supplier certificate or a furnace log covering an entire lot, explicitly select **Match by batch**. One record then applies to every component with that exact lot ID. This is preselected only for the two bundled batch examples. Every part can have at most one record per stage.
4. **Preview dataset.** Select a component to review its normalized events in process order, IDs, UTC times, measurements and disposition. Check the missing-data filter. Select **Resolve** or **Edit** to correct a verified component, batch or timestamp. IDs that differ by punctuation or case may be suggested when the destination lacks that stage. They are never automatically merged. Exclude a duplicate only after checking the source. Choose **Apply and recheck**. Changing mappings resets corrections.
5. **Import dataset.** Fix conflicting IDs, batch assignments, unmapped required fields and reversed timestamps. For invalid numeric readings or missing source record IDs, correct the file or exclude the row. Acknowledge any incomplete paths or exclusions before saving. Missing measurements remain unknown. Missing stages break the corresponding graph paths. The original dataset stays separate.

![Source mapping](docs/mapping.png)
![Reviewing linked records](docs/fusion.png)
![Confirming a possible identifier match](docs/resolve.png)

The built-in example links 11 input records to 15 events on three components. AX-101 passes. AX-102 has 425 µm of tool wear (0.425 mm). AX-103 has a gauge disagreement. Open Evidence Explorer to verify the original source filename, one-based data row (header excluded), source ID, component, batch and timestamp. Source IDs may repeat across stages or when a batch event is shared. Identify an event by its stage, file, row and component together.

**Units.** Map temperature or ambient to °C, °F or K, carbon to percent, fraction or ppm, duration to minutes, seconds or hours, spindle speed to rpm or rev/s, force to kN or N, and diameter, reference, tolerance and wear to mm, µm or inches. RootTrace converts values into the units below. A mapping applies to an entire column. Split mixed-unit exports first.

**FastAPI mode.** The wizard submits multipart files to POST /api/fusion/inspect, /api/fusion/preview and /api/fusion/commit. Preview and commit also send a JSON config field with source mappings and row edits. A digest of the combined events must match at commit. Only commit persists the normalized snapshot and source references. The application does not archive complete input files or discarded columns. GET /api/examples provides the five templates. POST /api/import remains the direct single-file API for pre-normalized records with globally unique IDs. It bypasses the preview and only accepts known columns.

### Canonical fields

| Exact stage | Other supported columns | Nominal ± band |
|---|---|---|
| Material | supplier, carbon | 0.45 ± 0.05 % |
| Heat | temperature, duration | 850 ± 30 °C, 60 ± 6 min |
| CNC | rpm, wear, tool, cycles, fixture | 3000 ± 300 rpm, 0.2 ± 0.1 mm |
| Assembly | force, fixture | 5 ± 1 kN |
| Inspection | diameter, tolerance, reference, gauge | 25 mm ± positive tolerance, primary minus reference 0 ± 0.03 mm |

The gauge field identifies an air gauge, contact probe, vision system, multigauge or fixture measurement in the demo. Offsets are simulated generically. Missing diameter or tolerance gives Unknown. Missing stages and reversed timestamps break upstream links. A rejection without connected violations returns insufficient evidence. The overview period ends at the latest timestamp and filters summary panels only. Containment can include later exposed parts. Ranking and historical baselines exclude them.

## Verification

Run `python -m pytest -q -s` and `npm run build`. For end-to-end tests start the compiled server on 8082, install Playwright with `python -m pip install playwright` and run `python browser_check.py` with Edge installed. Alternatively run `python -m playwright install chromium` and set the BROWSER environment variable to chromium. The test refreshes docs screenshots.

The local run passed 22 Python tests covering repeatability, six injected fault patterns, missing evidence, chronology, conflicting passes, duplicates, malformed data, CSV/JSON ingestion and API evaluation. The TypeScript and Vite build and Edge end-to-end checks passed, including example import, field mapping, ID reconciliation, source traceability, mobile preview, the help guide and benchmark download. Vite warns about the size of the bundled chart and graph libraries.

### Archived original results

| Synthetic trial | Top-1 hits | Top-3 hits | Rejected / 40 |
|---|---:|---:|---:|
| Tool wear | 27 | 27 | 27 |
| Overheating | 25 | 25 | 25 |
| Composition | 23 | 23 | 23 |
| Force | 21 | 21 | 21 |
| Wear plus temperature | 40 | 40 | 40 |
| Gauge bias | 39 | 39 | 39 |
| Normal | — | — | 0 |

Each scenario includes 60 prior normal parts and 40 labeled test parts. Top-1 and top-3 both reached **175/240 (72.9%)**. All injected cases count, even if residual variation keeps the part within tolerance. Either injected cause counts for the dual fault. The benchmark rarely introduces competing unrelated violations, so it provides little evidence of ranking discrimination. Normal false positives were **0/40**. Evidence coverage was **100%** of seven connected fields on these complete synthetic records. Processing time is measured per run including reference analysis, excluding generation and transport.

### Blind paired evaluation

![Paired results](docs/evaluation.png)

Run `python benchmark.py --seed 91801 --runs 3` to reproduce [evaluation.json](evaluation.json). Use `--seed 91804 --runs 10` for [replication.json](replication.json). Times vary. Each download includes both sets of predicted keys, ground truth, status, coverage and run number per part. Evaluation.tsx displays calculated counters. The archived endpoint retains its original output format.

The original trial generated no distractor candidates. All 175 rejected fault cases had a correct first choice and the other 65 had no predictions. That made top-1 and top-3 identical. On the unchanged records, the new process warnings recover 59 more correct first choices for 234/240 (97.5%) at both ranks. The strict rejection-plus-hit result remains 175/240 for both engines. No dimensional limits were changed.

The independent generator in benchmark.py shuffles six fault groups and a normal group, each with 60 parts per seed after 80 unscored warmup parts. It models lot drift, unrelated positive and negative excursions, a saturating physical response, partial cancellation, gauge offsets and noise, missing stages and measurements, broken chronology and shuffled rows. Two or three simultaneous causes can include RPM, duration or gauge bias. It does not call the simulator or read engine thresholds. Ground truth is joined by part only after prediction. The comparator preserves the old rejection gate and ranking formula. Both runs use identical events and the historical data fix, which does not affect the old ranking formula.

| Mixed trial metric, seeds 91801–91803 | Previous | Updated |
|---|---:|---:|
| Any alert on a fault | 709/1080 | 960/1080 (88.9%) |
| Top-1 on all faults | 633/1080 (58.6%) | 884/1080 (81.9%) |
| Top-3 on all faults | 674/1080 (62.4%) | 923/1080 (85.5%) |
| Top-1 on rejected faults | 633/744 (85.1%) | 657/744 (88.3%) |
| Top-3 on rejected faults | 674/744 (90.6%) | 675/744 (90.7%) |
| No hypothesis on rejected faults | 42/744 | 42/744 |
| False warnings on normal parts | 0/180 | 2/180 (1.1%) |
| Multi-fault top-3 precision | 193/238 | 288/353 (81.6%) |
| Multi-fault top-3 recall | 193/415 | 288/415 (69.4%) |
| All injected causes in top 3 | 67/180 | 108/180 |
| Available connected fields | 7979/8820 | 7979/8820 (90.5%) |

An alert is any ranked hypothesis. Top K requires at least one true cause. All-fault denominators include passing parts, wrong answers and abstentions. Rejected denominators include abstentions. Multi-fault metrics pool predicted and true causes across multi-fault cases. The 251 additional first-choice hits include 227 on passing parts and a net 24 on rejects. In 518 fault cases the updated engine proposed at least one unrelated candidate. Ranks two and three recovered 39 additional cases.

A separate ten-seed replication without retuning yielded 2947/3600 (81.9%) top-1 and 3120/3600 (86.7%) top-3, with 6/600 normal false alerts. Per-seed top-1 ranged from 80.6% to 83.1%. Rejected-only top-1 rose from 2089/2483 (84.1%) to 2174/2483 (87.6%). These tests share a synthetic generator, balanced fault prevalence and assumed physical relationships. They do not measure real factory performance or prove causation. Missing links remain a major reason to abstain.

## Deployment and limitations

### Netlify-only deployment

Keep the existing Netlify project and its production branch. Push the source, including the new Python and TypeScript modules, compute.js, runtime-files.json, package.json, netlify.toml, runtime.txt, requirements.txt, examples and public assets. The repository root is the base, `npm run build:netlify` is the build command and `dist-static` is the publish directory. No API URL, Netlify Functions or separate host is required. The browser build ignores VITE_API_ORIGIN. Keep .runtime-cache, output directories, database files and ZIP archives out of the commit.

The build generates the synthetic dashboard and bundles a pinned Pyodide runtime from jsDelivr and pure Python packages from PyPI. SHA-256 checksums are verified during the build. The first import or evaluation downloads approximately 15 MB of runtime files from this site, then runs Python inside a web worker. Imported files stay in the tab. Reloading returns to synthetic data. Confirmation notes and IDs use local storage. Use authorized, non-sensitive data.

Under Import data, choose Use example files, Map columns, Preview dataset and Import dataset. Expect three components. The wizard shares the Python reconciliation, evidence checks and ranking engine with FastAPI. Imported browser data uses a lightweight Python Isolation Forest for the separate anomaly indicator. Its random splits and numeric score may differ from scikit-learn. Neither is used for ranking. Under Evaluation, choose Randomize and Run evaluation to generate labeled synthetic trials independent of uploads. Ranking benchmarks omit the unused anomaly diagnostic. Download case results to inspect all cases.

For a local production check, install dependencies and run `npm run build:netlify` then `python check_netlify.py` with Playwright and Edge installed. This serves only the built folder on a temporary loopback port, checks imports and compares two fresh browser evaluations against native Python. For interactive use, run `npm run preview:netlify`.

### Full application

Build with npm ci and npm run build on the deployment host or in CI. Ship dist, main.py, engine.py, benchmark.py, fusion.py, imports.py, examples/ and requirements.txt. Install Python dependencies and run the single-worker Uvicorn command above under a service manager from the release directory. Set ROOTTRACE_DB in the process environment to an absolute persistent writable SQLite path before launch. See .env.example for the default. No automatic .env loader is required. Back up the database before upgrades. Bind to loopback for demonstrations.

This prototype has no authentication, tenant isolation, upload retention policy or signed audit trail. Keep it private. Before network deployment add an authenticated TLS reverse proxy, request limits, backups and access controls. Uploaded snapshots persist in SQLite. Confirmation notes stay in browser local storage on that origin. There is no live machine connection, automatic intervention, independent metrology model or validated prediction of savings.

Future scope includes live MES and QMS connectors, repeated operations and rework paths, gauge-specific calibration and repeatability studies, external validation against engineer-labeled incidents, engineer identity and audited corrective actions.
