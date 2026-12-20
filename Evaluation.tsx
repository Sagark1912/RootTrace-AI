import React, { useState } from "react";

type Counts = Record<string, number>;
type Result = Counts & { groups: (Counts & { name: string })[] };
type Pair = { previous: Result; current: Result; cases: any[] };
type Run = { mixed: Pair; original: Pair; seeds: number[] };
const pct = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "—";
const measures = [
  ["Top-1 · all faults", "top1", "faults"],
  ["Top-3 · all faults", "top3", "faults"],
  ["Detection recall", "detected", "faults"],
  ["Normal false alerts", "falseAlerts", "normal"],
  ["Top-1 · rejected", "rejectTop1", "rejectedFaults"],
  ["Top-3 · rejected", "rejectTop3", "rejectedFaults"],
  ["Rejected abstentions", "abstained", "rejectedFaults"],
  ["Evidence coverage", "valid", "possible"],
  ["Multi-fault precision", "correct", "predicted"],
  ["Multi-fault recall", "correct", "actual"],
  ["All causes in top 3", "allFound", "multi"],
];
export default function Evaluation({
  staticDemo,
  result,
  busy,
  start,
}: {
  staticDemo: boolean;
  result?: Run;
  busy: boolean;
  start: (seed: number) => void;
}) {
  const [seed, setSeed] = useState("91801");
  const [suite, setSuite] = useState<"mixed" | "original">("mixed");
  const pair = result?.[suite];
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "roottrace-" + result?.seeds[0] + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <section>
        <header>
          <h2>Blind investigation lab</h2>
          {staticDemo ? (
            <button
              disabled={busy}
              className="primary"
              onClick={() => start(Number(seed))}
            >
              View saved results
            </button>
          ) : (
            <form
              className="tools"
              onSubmit={(e) => {
                e.preventDefault();
                start(Number(seed));
              }}
            >
              <label>
                First seed{" "}
                <input
                  aria-label="First seed"
                  disabled={busy}
                  type="number"
                  style={{ width: 120 }}
                  required
                  min={0}
                  max={2147483647}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  setSeed(String(Math.floor(Math.random() * 2147483647)))
                }
              >
                Randomize
              </button>
              <button className="primary" disabled={busy}>
                Run evaluation
              </button>
            </form>
          )}
        </header>
        <p>
          {staticDemo &&
            "This demo shows synthetic results calculated during the build. File imports and new trials require the FastAPI server. "}
          Both engines see identical production events. Fault labels stay hidden
          until scoring. The mixed trial uses three consecutive seeds, noisy
          readings, missing evidence, broken timelines and competing deviations.
          The original trial uses fixed records. Evaluations use synthetic
          faults with known causes, independent of your imported production
          data.
        </p>
      </section>
      {!busy && pair && result && (
        <>
          <div className="tools">
            <button
              className={suite === "mixed" ? "active" : ""}
              onClick={() => setSuite("mixed")}
            >
              Mixed trials
            </button>
            <button
              className={suite === "original" ? "active" : ""}
              onClick={() => setSuite("original")}
            >
              Original benchmark
            </button>
            <button onClick={download}>Download case results</button>
            <small>
              {suite === "mixed"
                ? "Seeds " + result.seeds.join(", ")
                : "Fixed seeds"}{" "}
              · {pair.current.n} parts · {pair.current.ms} ms analysis
            </small>
          </div>
          <div className="kpis">
            {measures.slice(0, 4).map(([title, key, den]) => (
              <section key={key}>
                <h3>{title}</h3>
                <strong>{pct(pair.current[key], pair.current[den])}</strong>
                <div>
                  <small>
                    Previous {pct(pair.previous[key], pair.previous[den])} ·{" "}
                    {pair.current[key]}/{pair.current[den]}
                  </small>
                </div>
              </section>
            ))}
          </div>
          <section>
            <header>
              <h2>Attribution by injected fault</h2>
              <small>Top K counts any matching cause</small>
            </header>
            <div className="overflow-auto">
              <table>
                <thead>
                  <tr>
                    {[
                      "Scenario",
                      "Cases",
                      "Rejected",
                      "Previous top-1",
                      "Top-1",
                      "Top-3",
                      "False alerts",
                      "Coverage",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pair.current.groups.map((x, i) => (
                    <tr key={x.name}>
                      <td>{x.name}</td>
                      <td>{x.n}</td>
                      <td>{x.rejected}</td>
                      <td>{pct(pair.previous.groups[i].top1, x.faults)}</td>
                      <td>{pct(x.top1, x.faults)}</td>
                      <td>{pct(x.top3, x.faults)}</td>
                      <td>{pct(x.falseAlerts, x.normal)}</td>
                      <td>{pct(x.valid, x.possible)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4">
              {pair.current.passHits} correct first choices came from process
              warnings on passing parts. {pair.current.competing} fault cases
              had competing hypotheses. Considering ranks 2 and 3 recovered{" "}
              {pair.current.top3 - pair.current.top1} additional cases.
            </p>
          </section>
          <section>
            <header>
              <h2>Paired results</h2>
              <small>Previous analysis took {pair.previous.ms} ms</small>
            </header>
            {measures.map(([title, key, den]) => (
              <div className="row" key={key}>
                <b>{title}</b>
                <span>
                  Previous {pct(pair.previous[key], pair.previous[den])} →{" "}
                  {pct(pair.current[key], pair.current[den])} (
                  {pair.current[key]}/{pair.current[den]})
                </span>
              </div>
            ))}
            <p className="mt-4">
              Detection counts any hypothesis on an injected case. Attribution
              requires the correct cause. Rejected metrics include abstentions.
              Multi-fault precision and recall pool the first three predictions
              per multi-fault case. Coverage counts available, connected
              measurements. Synthetic results do not establish factory
              performance.
            </p>
          </section>
        </>
      )}
    </>
  );
}
