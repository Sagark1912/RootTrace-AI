import { browserMode, netlifyBuild, request, staticDemo } from "./api";
import Tour from "./Tour";
import { pageTips } from "./GuideSteps";
import Fusion from "./Fusion";
import Evaluation from "./Evaluation";
import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Factory,
  ScanSearch,
  Workflow,
  FlaskConical,
  ChartNoAxesCombined,
  FileText,
  Layers,
  Upload,
  ChevronRight,
  ArrowUpRight,
  Boxes,
  TriangleAlert,
  Target,
  CircleCheck,
  CalendarDays,
  Activity,
  Search,
  Menu,
  Database,
  Download,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  CircleHelp,
} from "lucide-react";
import { ReactFlow, Background, Controls, Position } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ResponsiveContainer,
  AreaChart,
  Tooltip,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import "@fontsource-variable/inter";
import "./style.css";
import Machine from "./Machines";

const pages = [
  "Overview",
  "Factory Twin",
  "Investigations",
  "Evidence Explorer",
  "Scenario Lab",
  "Evaluation",
  "Reports",
];
const icons = [
  LayoutDashboard,
  Factory,
  ScanSearch,
  Workflow,
  FlaskConical,
  ChartNoAxesCombined,
  FileText,
];
const stages = ["Material", "Heat", "CNC", "Assembly", "Inspection"],
  labels = [
    "Raw material",
    "Heat treatment",
    "CNC machining",
    "Assembly",
    "Quality inspection",
  ];
const names: any = {
  wear: "Tool wear",
  temperature: "Furnace temperature",
  carbon: "Material variation",
  force: "Assembly force",
  duration: "Heat duration",
  rpm: "Spindle speed",
  bias: "Gauge offset",
};
const keys = Object.keys(names);
const pct = (a: number, b: number) =>
  b ? ((100 * a) / b).toFixed(1) + "%" : "—";
const clock = (s: string) => s.slice(0, 19).replace("T", " ");
const get = async (url: string) => {
  const r = await request(url);
  if (!r.headers.get("content-type")?.includes("application/json")) {
    throw Error(
      `Expected JSON from ${url} (HTTP ${r.status}). Check the deployment configuration.`,
    );
  }
  if (!r.ok) throw Error((await r.json()).detail || r.statusText);
  return r.json();
};
type Part = {
  part: string;
  batch: string;
  status: string;
  time: string;
  records: Record<string, any>;
  x: Record<string, number>;
  flags: string[];
  valid: string[];
  baseline: Record<string, number>;
  rank: any[];
  edges: string[][];
  score: number;
  deviations: string[];
};
function App() {
  const [page, go] = state(0),
    [data, set] = state<any>(),
    [id, pick] = state(""),
    [err, error] = state(""),
    [busy, wait] = state(false),
    [stage, focus] = state(0),
    [hours, range] = state(0),
    [search, query] = state(""),
    [filter, select] = state("All"),
    [limit, more] = state(12),
    [evals, metrics] = state<any>(undefined),
    [open, toggle] = state(false),
    [play, run] = state(false),
    [speed, rate] = state(1),
    [modal, show] = state(false),
    [help, guide] = state(false),
    [dataset, key] = state("demo");
  async function task(f: () => Promise<void>) {
    wait(true);
    error("");
    try {
      await f();
    } catch (e: any) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  async function load(k: string) {
    let d = await get(
      netlifyBuild && k === "demo" ? "/demo.json" : "/api/data/" + k,
    );
    set(d);
    pick(
      d.parts.find((a: Part) => a.status === "Reject")?.part || d.parts[0].part,
    );
    key(k);
    if (!staticDemo && !browserMode) localStorage.dataset = k;
    range(0);
    query("");
    select("All");
    focus(0);
    run(false);
    toggle(false);
    go(0);
    show(false);
  }
  useEffect(() => {
    task(() =>
      load(staticDemo || browserMode ? "demo" : localStorage.dataset || "demo"),
    );
  }, []);
  useEffect(() => {
    if (!play) return;
    let t = setTimeout(
      () => (stage >= 4 ? run(false) : focus(stage + 1)),
      1500 / speed,
    );
    return () => clearTimeout(t);
  }, [stage, speed, play]);
  function nav(i: number) {
    go(i);
    toggle(false);
    run(false);
    window.scrollTo(0, 0);
  }
  if (!data)
    return (
      <main>
        {err ? (
          <button onClick={() => task(() => load("demo"))}>
            {err} · Load demo
          </button>
        ) : (
          "Tracing production records…"
        )}
      </main>
    );
  const all: Part[] = data.parts,
    p = all.find((a) => a.part === id)!,
    spec = data.spec;
  const last = Date.parse(all[0].time),
    list = all.filter(
      (a) => !hours || last - Date.parse(a.time) < hours * 36e5,
    );
  const rejected = list.filter((a) => a.status === "Reject"),
    passed = list.filter((a) => a.status === "Pass"),
    known = rejected.length + passed.length;
  const causes = keys
    .map((k) => ({ k, n: rejected.filter((a) => a.rank[0]?.key === k).length }))
    .sort((a, b) => b.n - a.n);
  const start = Date.parse(list.at(-1)!.time),
    span = Math.max(1, last - start + 1);
  const bins = Math.min(list.length, 24);
  const trend = Array.from({ length: bins }, (_, i) => {
    let chunk = list.filter(
        (a) => Math.floor((bins * (Date.parse(a.time) - start)) / span) === i,
      ),
      r = chunk.filter((a) => a.status === "Reject").length,
      g = chunk.filter((a) => a.status === "Pass").length;
    return {
      time: new Date(start + (span * i) / bins)
        .toISOString()
        .slice(span > 86400000 ? 5 : 11, 16),
      count: chunk.length,
      rejects: r,
      rate: r + g ? +((100 * r) / (r + g)).toFixed(1) : null,
      pass: g,
    };
  });
  const view = (a: Part, i = 2) => {
    pick(a.part);
    focus(0);
    nav(i);
  };
  const rec = p.records[stages[stage]];
  const filtered = all.filter(
    (a) =>
      (filter === "All" ||
        a.status === filter ||
        (filter === "Process warning" &&
          a.status === "Pass" &&
          a.rank.length > 0)) &&
      JSON.stringify([a.part, a.batch, a.records])
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const table = (rows: Part[]) => (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {[
              "Component",
              "Batch",
              "Time (UTC)",
              "Inspection",
              "Leading hypothesis",
              "",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.part} onClick={() => view(a)}>
              <td>
                <button className="link">{a.part}</button>
              </td>
              <td>{a.batch}</td>
              <td>{clock(a.time)}</td>
              <td>
                <span className={a.status}>{a.status}</span>
              </td>
              <td>
                {names[a.rank[0]?.key] ||
                  (a.status === "Reject" ? "Insufficient evidence" : "—")}
              </td>
              <td>
                <ChevronRight size={15} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No matching records</p>}
    </div>
  );
  const twin = (
    <section>
      <header>
        <h2>
          <Factory /> Production line
        </h2>
        {page === 0 ? (
          <button className="link" onClick={() => nav(1)}>
            Open Factory Twin <ArrowUpRight />
          </button>
        ) : (
          <small>{id} · Historical replay</small>
        )}
      </header>
      <div className="twin">
        {stages.map((s, i) => {
          let faults =
            page === 0
              ? rejected.filter((a) => a.rank.some((h) => spec[h.key][0] === i))
                  .length
              : p.flags.filter((k) => spec[k][0] === i).length;
          let issue =
            i === 4
              ? page === 0
                ? rejected.length
                : p.status === "Reject"
                  ? 1
                  : 0
              : faults;
          return (
            <button
              key={s}
              className={page === 1 && stage === i ? "selected" : ""}
              onClick={() => {
                focus(i);
                nav(1);
              }}
            >
              <Machine i={i} active={page === 0 || stage === i} />
              <b>{labels[i]}</b>
              <small className={issue ? (i === 4 ? "red" : "amber") : ""}>
                {page === 1
                  ? !p.records[s]
                    ? "Missing"
                    : i === 4
                      ? p.status
                      : faults
                        ? "Deviation"
                        : "Recorded"
                  : i === 4
                    ? issue + " rejected"
                    : faults
                      ? faults + " flagged"
                      : list.some((a) => a.records[s])
                        ? "No flags"
                        : "No data"}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
  const record = (
    <section>
      <header data-tip="source">
        <h2>{labels[stage]}</h2>
        <small>{rec?.id}</small>
      </header>
      {rec ? (
        <div className="fields">
          {Object.entries(rec).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              {String(v)}
            </div>
          ))}
        </div>
      ) : (
        <p>Source record unavailable</p>
      )}
    </section>
  );
  const selector = (
    <select
      aria-label="Selected component"
      value={id}
      onChange={(e) => {
        pick(e.target.value);
        focus(0);
        run(false);
      }}
    >
      {all.map((a) => (
        <option key={a.part} value={a.part}>
          {a.part} · {a.status}
        </option>
      ))}
    </select>
  );
  const timeline = (
    <section>
      <header data-tip="timeline">
        <h2>Event timeline · UTC</h2>
      </header>
      {stages.map((s, i) => (
        <button
          className={"row " + (stage === i ? "selected" : "")}
          key={s}
          onClick={() => focus(i)}
        >
          {labels[i]}
          <span>{p.records[s] ? clock(p.records[s].time) : "Missing"}</span>
        </button>
      ))}
    </section>
  );
  const overview = (
    <>
      <div className="kpis">
        {[
          "Components",
          "Rejected parts",
          "Rejection rate",
          "Passed inspection",
        ].map((name, i) => {
          let I = [Boxes, TriangleAlert, Target, CircleCheck][i],
            color = ["#6255ed", "#f16b35", "#ff9154", "#847af4"][i];
          return (
            <section key={name}>
              <h3>
                <I style={{ color }} />
                {name}
              </h3>
              <div className="flex items-end justify-between">
                <strong>
                  {
                    [
                      list.length.toLocaleString(),
                      rejected.length,
                      pct(rejected.length, known),
                      passed.length.toLocaleString(),
                    ][i]
                  }
                </strong>
                <div className="spark">
                  <ResponsiveContainer>
                    <AreaChart data={trend}>
                      <defs>
                        <linearGradient id={"s" + i} x2="0" y2="1">
                          <stop stopColor={color} stopOpacity=".32" />
                          <stop offset="1" stopColor={color} stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <Area
                        dataKey={["count", "rejects", "rate", "pass"][i]}
                        stroke={color}
                        strokeWidth={1.7}
                        fill={"url(#s" + i + ")"}
                        type="monotone"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          );
        })}
      </div>
      {twin}
      <div className="grid2">
        <section>
          <header>
            <h2>Rejection trend</h2>
            <small className="red">Rejection rate (%)</small>
          </header>
          <div className="chart">
            <ResponsiveContainer>
              <AreaChart
                data={trend}
                margin={{ top: 8, right: 14, left: -22, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="r" x2="0" y2="1">
                    <stop stopColor="#ff843e" stopOpacity=".25" />
                    <stop offset="1" stopColor="#ff843e" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#dae2ef"
                  strokeDasharray="4 5"
                />
                <XAxis
                  dataKey="time"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={26}
                  dy={7}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(x) => x + "%"}
                />
                <Tooltip
                  contentStyle={{
                    background: "#ffffff",
                    border: "1px solid #dee4f2",
                  }}
                />
                <Area
                  type="monotone"
                  isAnimationActive={false}
                  dot={list.length < 24}
                  dataKey="rate"
                  unit="%"
                  stroke="#ec692d"
                  strokeWidth={2}
                  fill="url(#r)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section>
          <header>
            <h2>Suspected causes</h2>
            <small>Top-ranked parts</small>
          </header>
          <div className="bars">
            {causes
              .filter((c) => c.n)
              .slice(0, 5)
              .map(({ k, n }) => (
                <button
                  key={k}
                  onClick={() =>
                    view(rejected.find((a) => a.rank[0]?.key === k)!)
                  }
                >
                  <span>{names[k]}</span>
                  <div>
                    <div style={{ width: (n / causes[0].n) * 100 + "%" }} />
                  </div>
                  {n}
                </button>
              ))}
            {!causes[0].n && "Insufficient evidence"}
          </div>
        </section>
      </div>
      <section>
        <header data-tip="recent">
          <h2>Recent rejections</h2>
          <button
            className="link"
            onClick={() => {
              select("Reject");
              query("");
              nav(2);
            }}
          >
            View all <ArrowUpRight />
          </button>
        </header>
        {table(rejected.slice(0, 5))}
      </section>
    </>
  );

  const q = p.records.Inspection,
    missing = keys.filter((k) => !p.valid.includes(k));
  const conflict =
    q?.reference != null &&
    p.status !== "Unknown" &&
    Math.abs(q.reference - 25) > q.tolerance + 1e-9 !== (p.status === "Reject");
  const exposed = all
    .filter((a) => a !== p)
    .map((a) => {
      let why: string[] = [];
      if (p.batch === a.batch) why.push(p.batch);
      stages.forEach((s) => {
        let r = p.records[s],
          other = a.records[s];
        if (!r || !other) return;
        for (let f of ["tool", "fixture", "machine"])
          if (
            r[f] &&
            r[f] === other[f] &&
            (f === "tool" ||
              Math.abs(Date.parse(r.time) - Date.parse(other.time)) <= 1800000)
          )
            why.push(r[f]);
      });
      return { a, why };
    })
    .filter((x) => x.why.length)
    .sort((a, b) => b.why.length - a.why.length);
  const plan = [
    ...new Set<string>([
      ...p.rank.map((h) => h.key),
      ...missing,
      ...((p.status === "Reject" && !p.rank.length) || conflict
        ? ["bias"]
        : []),
    ]),
  ].sort(
    (a, b) =>
      (b === "bias" && conflict
        ? 50
        : p.rank.find((h) => h.key === b)?.points || 1) /
        spec[b][5] -
      (a === "bias" && conflict
        ? 50
        : p.rank.find((h) => h.key === a)?.points || 1) /
        spec[a][5],
  );
  const report = (
    <>
      <section>
        <header data-tip="readings">
          <h2>
            {p.part} · {p.batch}
          </h2>
          <span className={p.status}>{p.status}</span>
        </header>
        <p>
          {q?.gauge || "Inspection"} · Ø {q?.diameter ?? "—"} mm · Target 25 ±{" "}
          {q?.tolerance ?? "—"} mm · Independent reference{" "}
          {q?.reference ?? "unavailable"} mm
        </p>
        <p className={conflict ? "amber" : ""}>
          {conflict
            ? "Readings disagree. Remeasure independently before changing production."
            : q?.reference == null || p.status === "Unknown"
              ? "Insufficient evidence to separate process and measurement faults."
              : "Both readings give the same classification. Shared measurement errors remain possible."}
        </p>
        <p>
          Missing or disconnected evidence ·{" "}
          {missing.map((k) => names[k]).join(", ") || "None"}
          <br />
          Isolation Forest decision score · {p.score ?? "unavailable"} (negative
          means anomalous) · Beyond 3σ of earlier passes ·{" "}
          {p.deviations.join(", ") || "None detected"}
        </p>
      </section>
      <section>
        <header data-tip="evidence">
          <h2>Detective vs Challenger</h2>
          <small>Association only</small>
        </header>
        {p.status === "Pass" && p.rank.length > 0 && (
          <p className="amber">
            Process warning · This component passed inspection. Verify the
            deviation independently before intervening.
          </p>
        )}
        {!p.rank.length && (
          <p>
            {p.status === "Pass"
              ? "Within inspection tolerance."
              : "Insufficient evidence for a cause."}
          </p>
        )}
        {p.rank.map(
          (
            {
              key: k,
              points,
              source,
              counts: [a, b, u, v],
              counter,
              total,
              directional,
            },
            i,
          ) => (
            <article key={k}>
              <h2>
                {i + 1}. {names[k]} · {points} points
              </h2>
              <p>
                Detective · {source} recorded {p.x[k]} {spec[k][3]} against{" "}
                {spec[k][1]} ± {spec[k][2]}. Earlier rejects with this violation{" "}
                {a}/{b}, without it {u}/{v}. Zero samples means unknown.{" "}
                {directional?.[1] > 0 && (
                  <>
                    Earlier excursions in this direction averaged{" "}
                    {(directional[0] / directional[1]).toFixed(2)} reference
                    tolerance bands across {directional[1]} readings, clipped to
                    ±1.
                  </>
                )}
              </p>
              <p>
                Challenger · {total} earlier passes shared the flagged condition
                and source.{" "}
                {counter.map((c: string) => (
                  <button
                    className="link"
                    key={c}
                    onClick={() => view(all.find((a) => a.part === c)!)}
                  >
                    {c}{" "}
                  </button>
                ))}{" "}
                {p.rank.length > 1 &&
                  "Other deviations could explain the result."}{" "}
                {conflict && "Inspection classification is disputed."}
              </p>
              <button
                className="link"
                onClick={() => {
                  focus(spec[k][0]);
                  nav(3);
                }}
              >
                Validated source · {source} <ArrowUpRight />
              </button>
            </article>
          ),
        )}
        <p>
          Priority points are heuristic, not probabilities. Records establish
          sequence and associations only. Missing evidence, confounding and
          gauge error can change the ranking.
        </p>
      </section>
      <section>
        <header data-tip="planner">
          <h2>Inspection planner</h2>
          <small>Priority per minute · estimated</small>
        </header>
        {plan.map((k) => (
          <div key={k} className="row">
            {spec[k][4]}
            <span>{spec[k][5]} min</span>
          </div>
        ))}
        {!plan.length && <p>No follow-up indicated</p>}
      </section>
    </>
  );
  const dna = (
    <section>
      <header data-tip="dna">
        <h2>Defect DNA</h2>
        <small>Earlier connected passes only</small>
      </header>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Parameter</th>
              <th>Observed</th>
              <th>Pass mean</th>
              <th>Limit</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr
                key={k}
                onClick={() => {
                  focus(spec[k][0]);
                  nav(3);
                }}
              >
                <td className={p.flags.includes(k) ? "amber" : ""}>
                  {names[k]}
                </td>
                <td>
                  {p.x[k] ?? "—"} {spec[k][3]}
                </td>
                <td>{p.baseline[k]?.toFixed(4) ?? "—"}</td>
                <td>
                  {spec[k][1]} ± {spec[k][2]}
                </td>
                <td>
                  <button className="link">
                    {p.records[stages[spec[k][0]]]?.id || "Missing"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
  const evaluation = (
    <Evaluation
      staticDemo={staticDemo}
      result={evals}
      busy={busy}
      start={(seed) =>
        task(async () =>
          metrics(
            await get(
              staticDemo ? "/benchmark.json" : "/api/benchmark?seed=" + seed,
            ),
          ),
        )
      }
    />
  );
  return (
    <>
      <aside className={open ? "open" : ""}>
        <div className="brand">
          <Layers /> RootTrace <em>AI</em>
        </div>
        <small>Workspace</small>
        {pages.map((x, i) => {
          let I = icons[i];
          return (
            <button
              className={i === page ? "active" : ""}
              onClick={() => nav(i)}
              key={x}
            >
              <I />
              {x}
            </button>
          );
        })}
        <footer>
          <Database />
          <div>
            {dataset === "demo" ? "Synthetic data" : "Imported data"}
            <small>{all.length.toLocaleString()} components</small>
          </div>
        </footer>
      </aside>
      <main>
        <div className="top">
          <button
            aria-label="Toggle navigation"
            className="mobile"
            onClick={() => toggle(!open)}
          >
            <Menu />
          </button>
          <Factory /> {dataset === "demo" ? "Plant 01" : "Workspace"}{" "}
          <ChevronRight />
          {dataset === "demo" ? "Production line 01" : "Imported records"}
          <div className="grow" />
          <small className="badge">
            {staticDemo
              ? "Static demo"
              : dataset === "demo"
                ? "Demo mode"
                : "Imported data"}
          </small>
          <button
            className="guideButton"
            aria-label="Help & guide"
            onClick={() => {
              toggle(false);
              guide(true);
            }}
          >
            <CircleHelp />
            <span>Help &amp; guide</span>
          </button>
          {staticDemo ? (
            <button className="link" onClick={() => nav(5)}>
              Evaluation <ArrowUpRight />
            </button>
          ) : (
            <button
              className="primary"
              onClick={() => {
                error("");
                show(true);
              }}
            >
              <Upload />
              Import data
            </button>
          )}
        </div>
        <div className="body">
          <div className="title">
            <h1>{pages[page]}</h1>
            {page === 0 ? (
              <div className="flex items-center gap-3">
                <CalendarDays />
                {all[0].time.slice(0, 10)}
                <select
                  aria-label="Period"
                  value={hours}
                  onChange={(e) => range(+e.target.value)}
                >
                  <option value={0}>All records</option>
                  {[24, 12, 6, 1].map((n) => (
                    <option key={n} value={n}>
                      Last {n}h
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              page !== 5 && selector
            )}
          </div>
          {busy && (
            <p role="status">
              {browserMode
                ? "Running in this tab… The first run downloads the analysis engine."
                : "Processing records…"}
            </p>
          )}
          {err && !modal && <p className="red">{err}</p>}
          {page === 0 ? (
            overview
          ) : page === 1 ? (
            <>
              {twin}
              <div className="tools">
                <button
                  onClick={() => {
                    run(false);
                    focus(0);
                  }}
                >
                  <RotateCcw />
                  Rewind
                </button>
                <button
                  onClick={() => {
                    if (stage === 4) focus(0);
                    run(!play);
                  }}
                >
                  {play ? <Pause /> : <Play />}
                  {play ? "Pause" : "Play"}
                </button>
                <select
                  aria-label="Replay speed"
                  value={speed}
                  onChange={(e) => rate(+e.target.value)}
                >
                  {[0.5, 1, 2].map((x) => (
                    <option key={x} value={x}>
                      {x}×
                    </option>
                  ))}
                </select>
                <button onClick={() => nav(2)}>
                  Investigate <ArrowUpRight />
                </button>
              </div>
              <div className="grid2">
                {timeline}
                {record}
              </div>
            </>
          ) : page === 2 ? (
            <>
              <div className="tools">
                {[3, 4, 6].map((i) => (
                  <button key={i} onClick={() => nav(i)}>
                    {pages[i]} <ArrowUpRight />
                  </button>
                ))}
              </div>
              {report}
              {dna}
              <section>
                <header data-tip="containment">
                  <h2>Containment radar · {exposed.length} exposed</h2>
                </header>
                <p>
                  Shared batch or tool, or same machine or fixture within 30
                  minutes. Prioritize more matches for inspection. Exposure does
                  not imply failure.
                </p>
                <div className="scroll">
                  {exposed.map(({ a, why }) => (
                    <button
                      key={a.part}
                      className="row"
                      onClick={() => view(a)}
                    >
                      {a.part} · {a.status}
                      <span>{why.join(" · ")}</span>
                    </button>
                  ))}
                </div>
              </section>
              <Memory key={dataset + id} dataset={dataset} p={p} jump={pick} />
              <section>
                <header>
                  <h2>Records ({filtered.length})</h2>
                  <input
                    placeholder="Search records"
                    value={search}
                    onChange={(e) => query(e.target.value)}
                  />
                  <select
                    value={filter}
                    aria-label="Status"
                    onChange={(e) => select(e.target.value)}
                  >
                    {[
                      "All",
                      "Pass",
                      "Reject",
                      "Unknown",
                      "Process warning",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </header>
                {table(filtered.slice(0, limit))}
                {filtered.length > limit && (
                  <button className="link m-5" onClick={() => more(limit + 30)}>
                    Show more
                  </button>
                )}
              </section>
            </>
          ) : page === 3 ? (
            <>
              <section>
                <header>
                  <h2>Evidence graph</h2>
                  <small>Chronological dependencies · select a stage</small>
                </header>
                <div style={{ height: 280 }}>
                  <ReactFlow
                    key={id}
                    colorMode="light"
                    fitView
                    nodesDraggable={false}
                    nodesConnectable={false}
                    onNodeClick={(_, n) => focus(stages.indexOf(n.id))}
                    nodes={stages.map((s, i) => ({
                      id: s,
                      position: { x: i * 205, y: (i % 2) * 70 },
                      sourcePosition: Position.Right,
                      targetPosition: Position.Left,
                      style: {
                        borderColor: stage === i ? "#6054ec" : "#a3aec8",
                      },
                      data: {
                        label: (
                          <div>
                            {labels[i]}
                            <br />
                            {p.records[s]?.id || "Missing"}
                            <br />
                            <span className="amber">
                              {i === 4
                                ? p.status
                                : p.flags
                                    .filter((k) => spec[k][0] === i)
                                    .join(", ")}
                            </span>
                          </div>
                        ),
                      },
                    }))}
                    edges={p.edges.map(([source, target]) => ({
                      id: source,
                      source,
                      target,
                      animated: true,
                      style: { stroke: "#695fe9" },
                    }))}
                  >
                    <Background />
                    <Controls />
                  </ReactFlow>
                </div>
              </section>
              <div className="grid2">
                {timeline}
                {record}
              </div>
              {dna}
            </>
          ) : page === 4 ? (
            <Simulation key={dataset + id} p={p} spec={spec} />
          ) : page === 5 ? (
            evaluation
          ) : (
            <>
              <div className="tools">
                <button onClick={() => window.print()}>
                  <Download />
                  Print / Save PDF
                </button>
              </div>
              {report}
              {dna}
              {timeline}
            </>
          )}
        </div>
      </main>
      {modal && <Fusion load={load} close={() => show(false)} />}
      {help && (
        <Tour
          name={pages[page]}
          tips={pageTips(page, {
            part: p.part,
            batch: p.batch,
            status: p.status,
            count: list.length,
            passed: passed.length,
            rejected: rejected.length,
            first: rejected[0]?.part,
            diameter: q?.diameter,
            tolerance: q?.tolerance,
            reference: q?.reference,
            conflict,
            leading: names[p.rank[0]?.key],
            reading: p.rank.length
              ? names[p.rank[0].key] +
                " measured " +
                p.x[p.rank[0].key] +
                " " +
                spec[p.rank[0].key][3] +
                ". Compare it with the target of " +
                spec[p.rank[0].key][1] +
                " ± " +
                spec[p.rank[0].key][2] +
                "."
              : undefined,
            counter: p.rank[0]?.total,
            check: plan.length ? spec[plan[0]][4] : undefined,
            exposed: exposed.length,
            source: rec?.id,
            stage: labels[stage],
            missing: missing.map((k) => names[k]),
          })}
          close={() => guide(false)}
        />
      )}
    </>
  );
}
function Memory({
  p,
  dataset,
  jump,
}: {
  p: Part;
  dataset: string;
  jump: (id: string) => void;
}) {
  const storage = "confirmed-" + dataset;
  const [cases, save] = state<any[]>(() =>
    JSON.parse(localStorage.getItem(storage) || "[]"),
  );
  const [search, query] = state("");
  const matches = (c: any) => p.flags.includes(c.cause);
  const results = cases
    .filter((c) =>
      [c.id, names[c.cause], c.notes]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) => Number(matches(b)) - Number(matches(a)));
  return (
    <section>
      <header data-tip="memory">
        <h2>Defect memory</h2>
        <input
          placeholder="Search confirmed cases"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
      </header>
      <p>
        Engineer confirmations stay in this browser for this dataset. Matching
        deviations appear first. Notes are excluded from automated ranking.
      </p>
      {p.status === "Reject" && (
        <form
          className="tools m-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const notes = String(f.get("notes")).trim();
            if (!notes) return;
            const next = [
              { id: p.part, cause: f.get("cause"), notes },
              ...cases,
            ];
            localStorage.setItem(storage, JSON.stringify(next));
            save(next);
            query("");
            e.currentTarget.reset();
          }}
        >
          <select
            aria-label="Confirmed cause"
            required
            name="cause"
            defaultValue=""
          >
            <option value="" disabled>
              Confirmed cause
            </option>
            {keys.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
          <input
            name="notes"
            className="grow"
            maxLength={500}
            required
            placeholder="Corrective action and result"
          />
          <label>
            <input type="checkbox" required /> Engineer verified
          </label>
          <button className="primary">Save case</button>
        </form>
      )}
      {!results.length && <p>No confirmed cases found</p>}
      {results.map((c, i) => (
        <button
          className="row text-left"
          key={i}
          onClick={() => {
            jump(c.id);
            window.scrollTo(0, 0);
          }}
        >
          {c.id} · {names[c.cause]} {matches(c) ? "· Shared deviation" : ""}
          <span>{c.notes}</span>
        </button>
      ))}
    </section>
  );
}
function Simulation({ p, spec }: { p: Part; spec: any }) {
  const [x, change] = state(p.x),
    [cost, price] = state(150);
  if (p.valid.length !== 7 || p.status === "Unknown")
    return (
      <section>
        <p>
          Insufficient evidence. A complete connected passport and tolerance are
          required.
        </p>
      </section>
    );
  const q = p.records.Inspection;
  const effect = (k: string, v: number) =>
    k === "bias"
      ? v
      : 0.115 * Math.max(0, Math.abs(v - spec[k][1]) / spec[k][2] - 1);
  const d = keys.reduce(
    (s, k) => s + effect(k, x[k]) - effect(k, p.x[k]),
    q.diameter,
  );
  const reject = Math.abs(d - 25) > q.tolerance + 1e-9;
  return (
    <div className="grid2">
      <section>
        <header>
          <h2>Counterfactual factory</h2>
        </header>
        {keys.map((k) => (
          <label className="row" key={k}>
            {names[k]} ({spec[k][3]})
            <input
              type="number"
              step="any"
              value={x[k]}
              onChange={(e) => change({ ...x, [k]: +e.target.value })}
            />
          </label>
        ))}
        <label className="row">
          Rejection cost ($)
          <input
            type="number"
            min="0"
            value={cost}
            onChange={(e) => price(Math.max(0, +e.target.value))}
          />
        </label>
        <div className="tools m-4">
          <button
            className="primary"
            onClick={() =>
              change(Object.fromEntries(keys.map((k) => [k, spec[k][1]])))
            }
          >
            Correct to nominal
          </button>
          <button onClick={() => change(p.x)}>Restore original</button>
        </div>
      </section>
      <section>
        <header>
          <h2>Simulated outcome</h2>
        </header>
        <article>
          Recorded · {p.status}
          <h1>
            {q.diameter} mm · ${p.status === "Reject" ? cost : 0}
          </h1>
        </article>
        <article>
          Simulated · {reject ? "Reject" : "Pass"}
          <h1>
            {d.toFixed(4)} mm · ${reject ? cost : 0}
          </h1>
        </article>
        <p>
          Target 25 ± {q.tolerance} mm. Each parameter contributes 0.115 mm per
          normalized unit outside its band. Add the change in contributions and
          gauge bias to the observed reading. Residual variation stays fixed.
          Gauge correction changes the reading only. Fictional model and
          editable cost assumption, unsuitable for production decisions.
        </p>
      </section>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
