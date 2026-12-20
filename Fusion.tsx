import Tour from "./Tour";
import { browserMode, netlifyBuild, request } from "./api";
import { imports } from "./GuideSteps";
import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Upload,
  ChevronRight,
  CircleHelp,
  FileText,
  ArrowLeft,
  Check,
  Database,
  Download,
  TriangleAlert,
} from "lucide-react";
import "./fusion.css";

type Source = {
  name: string;
  count: number;
  columns: string[];
  sample: Record<string, unknown>;
  stage: string;
  byBatch: boolean;
  mapping: Record<string, string>;
  units: Record<string, string>;
};
type Schema = {
  common: string[];
  stages: Record<string, string[]>;
  units: Record<string, string[]>;
};
type Entry = {
  key: string;
  file: string;
  row: number;
  bulk: boolean;
  values: Record<string, string | number>;
  original: Record<string, string>;
  skip: boolean;
};
type Card = {
  part: string;
  batch: string;
  sources: Record<string, string>;
  missing: string[];
  status: string;
  flags: string[];
  missingFields: string[];
};
type Preview = {
  entries: Entry[];
  cards: Card[];
  issues: { key: string; message: string }[];
  gaps: any[];
  digest: string;
  total: number;
  excluded: number;
};
type Edit = { part?: string; batch?: string; time?: string; skip?: boolean };
const names: Record<string, string> = {
  Material: "Supplier / material",
  Heat: "Furnace",
  CNC: "CNC",
  Assembly: "Assembly",
  Inspection: "Inspection",
  Combined: "Combined records",
};
const stages = Object.keys(names).slice(0, 5);
const fields: Record<string, string> = {
  id: "Record ID",
  part: "Component ID",
  batch: "Batch ID",
  time: "Event time",
  rpm: "Spindle speed",
  ambient: "Ambient temperature",
  wear: "Tool wear",
  carbon: "Carbon content",
  force: "Assembly force",
};
const label = (k: string) => fields[k] || k[0].toUpperCase() + k.slice(1);
const display = (x: any) => (x == null || x === "" ? "—" : String(x));
function comparable(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[\s._/-]/g, "");
}
function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const exampleFiles = async () => {
  const response = await request("/api/examples");
  if (!response.ok) throw Error("Examples unavailable");
  const data = await response.json();
  if (!data.length) throw Error("Example files are missing");
  return data.map((s: any) => new File([s.data], s.name));
};
export default function Fusion({
  close,
  load,
}: {
  close: () => void;
  load: (key: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [guide, setGuide] = useState(false),
    [step, move] = useState(0),
    [files, setFiles] = useState<File[]>([]),
    [configs, configure] = useState<Source[]>([]),
    [schema, describe] = useState<Schema>(),
    [active, choose] = useState(0);
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [preview, setPreview] = useState<Preview>(),
    [edits, correct] = useState<Record<string, Edit>>({}),
    [accept, ack] = useState(false),
    [example, demo] = useState(false);
  const [editing, edit] = useState<Entry>(),
    [draft, change] = useState<Edit>({}),
    [query, search] = useState(""),
    [limit, more] = useState(30),
    [selected, pick] = useState(""),
    [issuesOnly, filter] = useState(false);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [step, editing, active, preview]);
  async function task(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e: any) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function replace(list: File[], practice = false) {
    setFiles(list);
    demo(practice);
    correct({});
    setPreview(undefined);
    configure([]);
    choose(0);
    ack(false);
    fail("");
  }
  function go(i: number) {
    move(i);
    fail("");
    edit(undefined);
  }
  async function post(action: string, changes = edits) {
    const body = new FormData();
    files.forEach((f) => body.append("files", f));
    body.append(
      "config",
      JSON.stringify({
        sources: configs.map(({ stage, mapping, units, byBatch }) => ({
          stage,
          mapping,
          units,
          byBatch,
        })),
        edits: changes,
        digest: preview?.digest,
        accept,
      }),
    );
    const res = await request("/api/fusion/" + action, {
      method: "POST",
      body,
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      throw Error(
        typeof detail.detail === "string"
          ? detail.detail
          : "Check the files and mappings. The server could not read this request.",
      );
    }
    return res.json();
  }
  async function inspect() {
    if (configs.length === 0) {
      const info = await post("inspect");
      describe(info);
      configure(
        info.sources.map((s: Source) => ({
          ...s,
          byBatch: example && ["Material", "Heat"].includes(s.stage),
        })),
      );
    }
    go(1);
  }
  async function review(changes = edits) {
    const next: Preview = await post("preview", changes);
    setPreview(next);
    correct(changes);
    ack(false);
    search("");
    more(30);
    filter(false);
    pick(next.gaps[0]?.part || next.cards[0]?.part || "");
    go(2);
  }
  const src = configs[active];
  function patch(value: Partial<Source>) {
    configure(configs.map((s, i) => (i === active ? { ...s, ...value } : s)));
    setPreview(undefined);
    correct({});
    fail("");
  }
  function begin(e: Entry) {
    edit(e);
    change(edits[e.key] || {});
    fail("");
  }
  const records = new Map(preview?.entries.map((e) => [e.key, e]));
  const suggestions =
    editing && !editing.bulk && !editing.skip && comparable(editing.values.part)
      ? preview?.cards.filter(
          (c) =>
            c.part !== editing.values.part &&
            comparable(c.part) === comparable(editing.values.part) &&
            (!editing.values.batch || c.batch === editing.values.batch) &&
            c.missing.includes(String(editing.values.stage)),
        )
      : [];
  const matches =
    preview?.cards.filter(
      (c) =>
        (!issuesOnly || c.missing.length || c.missingFields?.length) &&
        [c.part, c.batch].join(" ").toLowerCase().includes(query.toLowerCase()),
    ) || [];
  const card = matches.find((c) => c.part === selected) || matches[0];
  const dirty = Boolean(preview?.gaps.length || preview?.excluded);
  const canCommit = preview && !preview.issues.length && (!dirty || accept);
  const [issueLimit, showMore] = useState(12);
  const required = (s: Source) => [
    "id",
    "time",
    s.byBatch ? "batch" : "part",
    ...(s.stage === "Combined" ? ["stage"] : []),
  ];
  const incomplete = configs.findIndex(
    (s) => !s.stage || required(s).some((k) => !s.mapping[k]),
  );
  return (
    <dialog
      className="fusion"
      ref={dialog}
      aria-labelledby="wizard-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          if (editing && !guide) edit(undefined);
          else if (guide) setGuide(false);
          else close();
        }
      }}
    >
      <header>
        <h2 id="wizard-title">
          <Database /> Import production data
        </h2>
        <div className="tools">
          <button disabled={busy} onClick={() => setGuide(true)}>
            <CircleHelp /> Help
          </button>
          <button aria-label="Close" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
      </header>
      <div className="steps">
        {["Add files", "Map columns", "Review & import"].map((name, i) => (
          <span key={name} className={i === step ? "current" : ""}>
            <b>{i < step ? <Check /> : i + 1}</b>
            {name}
          </span>
        ))}
      </div>
      <div ref={panel} className="fusionBody">
        {step === 0 ? (
          <>
            <h2>Connect your production records</h2>
            {browserMode ? (
              <p>
                Files are analyzed in this tab. Refreshing clears the imported
                dataset. For Excel, use one sheet per file and replace formulas
                with values.
              </p>
            ) : (
              netlifyBuild && (
                <p className="amber">
                  Public demo. Use synthetic files only. Files are sent to the
                  hosted API for processing. Saved datasets can disappear when
                  the service restarts.
                </p>
              )
            )}
            <p>
              Add supplier, furnace, CNC, assembly and inspection exports
              together or one at a time. A single combined file also works.
            </p>
            <label className="drop">
              <Upload />
              <b>Choose CSV, XLSX or JSON files</b>
              <small>Up to 12 files · 8 MB total · 15,000 records</small>
              <input
                type="file"
                multiple
                accept=".csv,.xlsx,.json"
                disabled={busy}
                onChange={(e) => {
                  if (e.target.files?.length)
                    replace([...files, ...Array.from(e.target.files)]);
                  e.target.value = "";
                }}
              />
            </label>
            {files.map((f, i) => (
              <div className="row" key={i}>
                <FileText />
                <b className="grow">{f.name}</b>
                <small>{(f.size / 1024).toFixed(1)} KB</small>
                {example && (
                  <button
                    aria-label={"Download " + f.name}
                    onClick={() => downloadFile(f)}
                  >
                    <Download />
                  </button>
                )}
                <button
                  aria-label={"Remove " + f.name}
                  disabled={busy}
                  onClick={() => replace(files.filter((_, j) => i !== j))}
                >
                  <X />
                </button>
              </div>
            ))}
            {!files.length && (
              <div className="intro">
                <h2>Try a guided import</h2>
                <p>
                  Connect five sample files for three components. The example
                  includes batch certificates, mixed units and a gauge
                  disagreement.
                </p>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() =>
                    task(async () => replace(await exampleFiles(), true))
                  }
                >
                  Use example files <ChevronRight />
                </button>
              </div>
            )}
            {example && (
              <p className="notice">
                Example loaded. Supplier and furnace records will match by
                batch. Check their units on the next step.
              </p>
            )}
            <p>
              Use only authorized, non-sensitive data. Preview does not save
              records. Imports stay in the local database.
            </p>
          </>
        ) : step === 1 && schema && src ? (
          <>
            <div className="sources">
              {configs.map((s, i) => (
                <button
                  className={active === i ? "chosen" : ""}
                  key={i}
                  onClick={() => choose(i)}
                >
                  {s.name}
                  {(!s.stage || required(s).some((k) => !s.mapping[k])) && (
                    <TriangleAlert />
                  )}
                </button>
              ))}
            </div>
            <div className="tools">
              <label>
                Source stage{" "}
                <select
                  aria-label="Source stage"
                  value={src.stage}
                  onChange={(e) =>
                    patch({ stage: e.target.value, byBatch: false })
                  }
                >
                  <option value="">Select stage</option>
                  {Object.keys(names).map((s) => (
                    <option value={s} key={s}>
                      {names[s]}
                    </option>
                  ))}
                </select>
              </label>
              {["Material", "Heat"].includes(src.stage) && (
                <label>
                  <input
                    type="checkbox"
                    checked={src.byBatch}
                    onChange={(e) => patch({ byBatch: e.target.checked })}
                  />{" "}
                  Match by batch
                </label>
              )}
              <small>{src.count} source rows</small>
            </div>
            <p>
              {src.byBatch
                ? "Each row applies to every component in its batch. "
                : "Component IDs must match exactly. "}
              Check suggested columns and input units. * Required. Changing
              mappings resets row corrections.
            </p>
            {src.stage && (
              <div className="mapgrid">
                <b>RootTrace field</b>
                <b>File column</b>
                <b>Input unit</b>
                <b>First value</b>
                {[...schema.common, ...schema.stages[src.stage]]
                  .filter((k) => !(src.byBatch && k === "part"))
                  .map((k) => (
                    <React.Fragment key={k}>
                      <span>
                        {label(k)}
                        {required(src).includes(k) ? " *" : ""}
                      </span>
                      <select
                        aria-label={label(k)}
                        value={src.mapping[k] || ""}
                        onChange={(e) =>
                          patch({
                            mapping: { ...src.mapping, [k]: e.target.value },
                            units: { ...src.units, [k]: schema.units[k]?.[0] },
                          })
                        }
                      >
                        <option value="">Unmapped</option>
                        {src.columns.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                      {schema.units[k] ? (
                        <select
                          aria-label={label(k) + " unit"}
                          disabled={!src.mapping[k]}
                          value={src.units[k] || schema.units[k][0]}
                          onChange={(e) =>
                            patch({
                              units: { ...src.units, [k]: e.target.value },
                            })
                          }
                        >
                          {schema.units[k].map((u) => (
                            <option key={u}>{u}</option>
                          ))}
                        </select>
                      ) : (
                        <small>—</small>
                      )}
                      <small>{display(src.sample[src.mapping[k]])}</small>
                    </React.Fragment>
                  ))}
              </div>
            )}
          </>
        ) : preview && editing ? (
          <>
            <h2>Resolve source row</h2>
            <p>
              {editing.file} · data row {editing.row} · {editing.values.id}
            </p>
            {preview.issues
              .filter((x) => x.key === editing.key)
              .map((x, i) => (
                <p className="amber" key={i}>
                  {x.message}
                </p>
              ))}
            <p>
              Enter the verified identifier or ISO time. Only this source row
              changes. A batch row affects every linked component.
            </p>
            {!!suggestions?.length && (
              <div className="intro">
                <b>Similar IDs missing this stage</b>
                <p>
                  Check the source records first. Selecting a match fills the
                  component field for your review.
                </p>
                <div className="tools">
                  {suggestions.map((c) => (
                    <button
                      disabled={draft.skip}
                      key={c.part}
                      onClick={() => change({ ...draft, part: c.part })}
                    >
                      Use {c.part}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(["part", "batch", "time"] as const)
              .filter((k) => k !== "part" || !editing.bulk)
              .map((k) => (
                <label className="row" key={k}>
                  <span>
                    {label(k)}
                    <small className="block">
                      Original · {display(editing.original?.[k])}
                    </small>
                  </span>
                  <input
                    aria-label={label(k)}
                    list={k + "Options"}
                    disabled={draft.skip}
                    value={draft[k] ?? editing.original?.[k] ?? ""}
                    onChange={(e) => change({ ...draft, [k]: e.target.value })}
                  />
                </label>
              ))}
            {(["part", "batch"] as const).map((k) => (
              <datalist key={k} id={k + "Options"}>
                {Array.from(new Set(preview.cards.map((c) => c[k]))).map(
                  (v) => (
                    <option key={v} value={v} />
                  ),
                )}
              </datalist>
            ))}
            <label className="row">
              <span>Exclude this source row</span>
              <input
                type="checkbox"
                checked={!!draft.skip}
                onChange={(e) => change({ ...draft, skip: e.target.checked })}
              />
            </label>
            <button className="link" onClick={() => change({})}>
              Restore original values
            </button>
          </>
        ) : (
          preview && (
            <>
              <div className="summary">
                {[
                  [preview.cards.length, "Components"],
                  [preview.total, "Linked events"],
                  [preview.issues.length, "Conflicts"],
                  [preview.gaps.length, "Partial paths"],
                  [preview.excluded, "Excluded rows"],
                ].map(([n, title]) => (
                  <div key={title}>
                    <strong>{n}</strong>
                    <small>{title}</small>
                  </div>
                ))}
              </div>
              {preview.issues.length > 0 && (
                <div className="intro">
                  <h2 className="amber">Resolve conflicts before importing</h2>
                  {preview.issues
                    .slice(0, issueLimit)
                    .map(({ key, message }, i) => {
                      const e = records.get(key)!;
                      return (
                        <div className="row" key={i}>
                          <span>
                            {e.file} · {e.row} ·{" "}
                            {e.values.part || e.values.batch}
                            <small className="block">{message}</small>
                          </span>
                          <button className="link" onClick={() => begin(e)}>
                            Resolve
                          </button>
                        </div>
                      );
                    })}
                  {preview.issues.length > issueLimit && (
                    <button
                      className="link"
                      onClick={() => showMore(issueLimit + 30)}
                    >
                      Show more conflicts
                    </button>
                  )}
                </div>
              )}
              {preview.entries
                .filter((e) => e.skip)
                .map((e) => (
                  <button className="link" key={e.key} onClick={() => begin(e)}>
                    Review excluded row · {e.file} · {e.row}
                  </button>
                ))}
              <h2>Combined dataset</h2>
              <p>
                Select a component to verify its stages. For unmatched IDs, edit
                the affected source row. A missing stage stays disconnected.
              </p>
              <div className="tools">
                <input
                  placeholder="Find component or batch"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={issuesOnly}
                    onChange={(e) => filter(e.target.checked)}
                  />{" "}
                  Missing stages or measurements
                </label>
              </div>
              <div className="joined">
                <div className="parts">
                  {matches.slice(0, limit).map((c) => (
                    <button
                      key={c.part}
                      className={card?.part === c.part ? "chosen" : ""}
                      onClick={() => pick(c.part)}
                    >
                      <b>{c.part}</b>
                      <small>
                        {c.batch} ·{" "}
                        {c.missing.length
                          ? "Missing " +
                            c.missing.map((k) => names[k]).join(", ")
                          : c.status || "Pending"}
                      </small>
                    </button>
                  ))}
                  {matches.length > limit && (
                    <button className="link" onClick={() => more(limit + 50)}>
                      Show more
                    </button>
                  )}
                  {!matches.length && "No matching parts"}
                </div>
                {card && (
                  <div>
                    <h2>
                      {card.part} · {card.batch}
                    </h2>
                    {card.missingFields?.length > 0 && (
                      <p className="amber">
                        Unavailable · {card.missingFields.map(label).join(", ")}
                      </p>
                    )}
                    {stages.map((stage) => {
                      const e = records.get(card.sources[stage]);
                      return (
                        <div key={stage} className="row">
                          <div>
                            <b>{names[stage]}</b>
                            {e ? (
                              <>
                                <small className="block">
                                  {e.file} · row {e.row} · {e.values.id} ·{" "}
                                  {e.values.time}
                                </small>
                                <span className="readings">
                                  {Object.entries(e.values)
                                    .filter(
                                      ([k]) =>
                                        ![
                                          "id",
                                          "part",
                                          "time",
                                          "stage",
                                          "batch",
                                        ].includes(k),
                                    )
                                    .map(
                                      ([k, v]) =>
                                        label(k) +
                                        " " +
                                        v +
                                        " " +
                                        (schema?.units[k]?.[0] || ""),
                                    )
                                    .join(" · ")}
                                </span>
                              </>
                            ) : (
                              <small className="amber"> · Missing stage</small>
                            )}
                          </div>
                          {e && (
                            <button
                              className="link"
                              aria-label={"Edit " + stage}
                              onClick={() => begin(e)}
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )
        )}
      </div>
      {error && (
        <div role="alert" className="warning red">
          {error}
        </div>
      )}
      {step === 2 && dirty && !editing && (
        <label className="warning">
          <input
            type="checkbox"
            checked={accept}
            onChange={(e) => ack(e.target.checked)}
          />{" "}
          I reviewed the {preview?.gaps.length} partial paths and{" "}
          {preview?.excluded} excluded rows.
        </label>
      )}
      <div className="actions">
        {busy ? (
          <span role="status">
            {browserMode
              ? "Processing in this tab… The first import downloads the analysis engine."
              : "Processing files…"}
          </span>
        ) : editing ? (
          <>
            <button onClick={() => edit(undefined)}>Cancel edit</button>
            <button
              className="primary"
              onClick={() =>
                task(() => review({ ...edits, [editing.key]: draft }))
              }
            >
              Apply and recheck
            </button>
          </>
        ) : step === 0 ? (
          <>
            <button className="link" onClick={() => task(() => load("demo"))}>
              Return to synthetic dataset
            </button>
            <button
              className="primary"
              disabled={!files.length}
              onClick={() => task(inspect)}
            >
              Map columns <ChevronRight />
            </button>
          </>
        ) : step === 1 ? (
          <>
            <button onClick={() => go(0)}>
              <ArrowLeft />
              Files
            </button>
            {incomplete >= 0 ? (
              <button className="link" onClick={() => choose(incomplete)}>
                Check {configs[incomplete].name}
              </button>
            ) : (
              <button className="primary" onClick={() => task(() => review())}>
                Preview dataset <ChevronRight />
              </button>
            )}
          </>
        ) : (
          <>
            <button onClick={() => go(1)}>
              <ArrowLeft />
              Mappings
            </button>
            <button
              className="primary"
              disabled={!canCommit}
              onClick={() => task(async () => load((await post("commit")).key))}
            >
              Import dataset
            </button>
          </>
        )}
      </div>
      {guide && (
        <Tour
          name="Import data"
          tips={imports[editing ? 3 : step]}
          close={() => setGuide(false)}
        />
      )}
    </dialog>
  );
}
