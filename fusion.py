"""Stateless file inspection and reconciliation. Never persist a preview."""
import csv
import hashlib
import io
import json
import math
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from engine import STAGES, NUM, FIELDS, parse, passport

STAGE_FIELDS = {
    "Material": ["supplier", "carbon"],
    "Heat": ["temperature", "duration"],
    "CNC": ["rpm", "wear", "tool", "fixture", "cycles"],
    "Assembly": ["force", "fixture"],
    "Inspection": ["diameter", "reference", "tolerance", "gauge"],
}
COMMON = ["id", "part", "batch", "time", "machine", "ambient"]
STAGE_FIELDS["Combined"] = ["stage"] + sorted(FIELDS - set(COMMON) - {"stage"})
ALIASES = {
    "id": "recordid eventid sourceid rowid logid inspectionid certificateid",
    "part": "partid component componentid serial serialno serialnumber pieceid partnumber partno unitid",
    "batch": "batchid lot lotid lotnumber batchnumber heatno materiallot batchno lotno",
    "time": "timestamp datetime eventtime recordedat measuredat inspectedat date utc timeutc",
    "machine": "machineid equipment equipmentid station furnaceid pressid",
    "ambient": "ambienttemperature ambienttemp",
    "supplier": "suppliername supplierid vendor vendorname",
    "carbon": "carbonpct carbonpercent carboncontent composition",
    "temperature": "temp furnacetemp furnacetemperature temperaturec tempc tempf temperaturef",
    "duration": "dwell dwelltime durationmin soakminutes heattime minutes durationseconds",
    "rpm": "speed spindlerpm spindlespeed",
    "wear": "toolwear wearmm wearum toolwearmm toolwearum",
    "force": "assemblyforce pressforce forcekn forcen load",
    "diameter": "diametermm measureddiameter measuredsize actualdiameter reading diameterum",
    "reference": "referencemm independentreference refdiameter referencevalue",
    "tolerance": "tolerancemm allowed toleranceum tol limit",
    "tool": "toolid", "fixture": "fixtureid jig", "cycles": "cyclecount",
    "gauge": "instrument gaugeid gaugetype instrumentid", "stage": "process operation"
}
STAGE_HINTS = {
    "Material": "supplier material vendor rawmaterial",
    "Heat": "furnace heat thermal heattreatment",
    "CNC": "cnc machining",
    "Assembly": "assembly press",
    "Inspection": "inspection quality qc metrology",
}
UNITS = {
    "temperature": ["°C","°F","K"], "ambient": ["°C","°F","K"],
    "carbon": ["%","fraction","ppm"], "duration": ["min","s","h"],
    "force": ["kN","N"], "rpm": ["rpm","rev/s"],
    **{k:["mm","µm","in"] for k in ("diameter","reference","wear","tolerance")}
}
FACTORS = {"fraction":100, "ppm":.0001, "s":1/60, "h":60, "N":.001,
           "rev/s":60, "µm":.001, "in":25.4}


def norm(value):
    return re.sub("[^a-z0-9]", "", value.lower().replace("µ","u"))


def unique_object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return obj


def excel_csv(raw):
    from zipfile import ZipFile
    from openpyxl import load_workbook
    try:
        with ZipFile(io.BytesIO(raw)) as archive:
            if sum(f.file_size for f in archive.infolist()) > 32_000_000:
                raise ValueError("Expanded workbook exceeds 32 MB")
        book = load_workbook(io.BytesIO(raw), read_only=True, keep_links=False)
        try:
            if len(book.worksheets) != 1:
                raise ValueError("Export each worksheet as a separate file")
            sheet = book.worksheets[0]
            if (sheet.max_column or 0) > 120 or (sheet.max_row or 0) > 15001:
                raise ValueError("Maximum 120 columns and 15,000 records")
            out = io.StringIO(newline="")
            writer = csv.writer(out)
            for index, row in enumerate(sheet.rows):
                if len(row) > 120 or index > 15000:
                    raise ValueError("Maximum 120 columns and 15,000 records")
                if any(cell.data_type in ("f", "e") for cell in row):
                    raise ValueError("Replace formulas and errors with values before importing")
                values = [c.value.isoformat() if isinstance(c.value, datetime) else c.value for c in row]
                if any(v is not None for v in values):
                    writer.writerow(values)
                if out.tell() > 8_000_000:
                    raise ValueError("Expanded sheet exceeds 8 MB")
            return out.getvalue().encode("utf-8")
        finally:
            book.close()
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("Choose a valid, unencrypted XLSX workbook") from exc


def read_file(name, raw):
    if name.lower().endswith(".xlsx"):
        raw = excel_csv(raw)
        name = name[:-5] + ".csv"
    data = raw.decode("utf-8-sig")
    if name.lower().endswith(".csv"):
        reader = csv.reader(io.StringIO(data), strict=True)
        columns = next(reader, [])
        if len(set(columns)) != len(columns):
            raise ValueError("Duplicate column name")
        rows = [dict(zip(columns, values, strict=True)) for values in reader if values]
    elif name.lower().endswith(".json"):
        rows = json.loads(data, object_pairs_hook=unique_object,
                          parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Invalid number")))
    else:
        raise ValueError("Use CSV, XLSX or JSON files")
    if not isinstance(rows,list) or not rows or len(rows)>15000:
        raise ValueError("Expected 1 to 15,000 data rows")
    columns = {}
    for r in rows:
        if not isinstance(r,dict) or not r:
            raise ValueError("Expected flat records")
        for k,v in r.items():
            if not k.strip() or len(k)>128 or isinstance(v,(list,dict)) or (isinstance(v,float) and not math.isfinite(v)):
                raise ValueError("Check column names and flat values")
            columns[k] = True
    if len(columns)>120:
        raise ValueError("Too many columns (maximum 120)")
    return rows, list(columns)


def describe(name, rows, columns):
    mapping, units = {}, {}
    for field, aliases in ALIASES.items():
        matched = [c for c in columns if norm(c) in [field,*aliases.split()]]
        if len(matched)!=1:
            continue
        col = matched[0]
        mapping[field] = col
        if field in UNITS:
            key = norm(col)
            unit = UNITS[field][0]
            if key.endswith("um"): unit = "µm"
            if key in ("tempf","temperaturef"): unit = "°F"
            if key=="forcen": unit = "N"
            if key=="durationseconds": unit = "s"
            units[field] = unit
    scores = {s:sum(k in mapping for k in STAGE_FIELDS[s] if k!="fixture")+
              2*any(w in norm(Path(name).stem) for w in words.split())
              for s,words in STAGE_HINTS.items()}
    best = max(scores.values())
    winners = [s for s in scores if scores[s]==best and best]
    stage = "Combined" if "stage" in mapping else winners[0] if len(winners)==1 else ""
    return dict(name=name,columns=columns,count=len(rows),sample=rows[0],stage=stage,
                mapping=mapping,units=units,byBatch=False)


def convert(field, value, unit):
    if isinstance(value,bool):
        raise ValueError("Boolean value")
    if field not in NUM:
        return str(value)
    x = float(value)
    if field in UNITS and unit not in UNITS[field]:
        raise ValueError("Select a unit")
    if unit=="°F": x=(x-32)*5/9
    elif unit=="K": x-=273.15
    else: x*=FACTORS.get(unit,1)
    if not math.isfinite(x) or abs(x)>1e7 or (field=="tolerance" and x<=0):
        raise ValueError("Out of range")
    return round(x,10)


def reconcile(sources, configs, edits):
    if not isinstance(configs,list) or len(sources)!=len(configs) or not isinstance(edits,dict):
        raise ValueError("Check source configuration")
    entries, issues, gaps = [], [], []
    known = defaultdict(set)
    ids = defaultdict(list)
    excluded = 0

    def issue(e,msg):
        issues.append(dict(key=e["key"], message=msg))

    for index,((name,rows,columns),cfg) in enumerate(zip(sources,configs)):
        stage=cfg["stage"]
        bulk=cfg.get("byBatch",False)
        if stage not in STAGE_FIELDS or (bulk and stage not in ["Heat","Material"]):
            raise ValueError(f"{name} · Select the correct stage")
        fields=COMMON+STAGE_FIELDS[stage]
        mapping={k:cfg["mapping"].get(k) for k in fields if cfg["mapping"].get(k)}
        if bulk: mapping.pop("part",None)
        required=["id","time","batch" if bulk else "part"]+(["stage"] if stage=="Combined" else [])
        for k in required:
            if k not in mapping:
                raise ValueError(f"{name} · Map {k}")
        if len(set(mapping.values()))!=len(mapping) or set(mapping.values())-set(columns):
            raise ValueError(f"{name} · Map each source column once")
        for number,raw in enumerate(rows,1):
            key=f"{index}:{number}"
            edit=edits.get(key,{})
            if not isinstance(edit,dict) or set(edit)-{"part","batch","time","skip"}:
                raise ValueError("Invalid row correction")
            e=dict(key=key,file=name,row=number,bulk=bulk,skip=bool(edit.get("skip")),values={})
            entries.append(e)
            if e["skip"]:
                excluded+=1
                continue
            r=e["values"]
            if stage!="Combined": r["stage"]=stage
            for k,c in mapping.items():
                val=raw.get(c)
                if val is None or val=="": continue
                unit=cfg["units"].get(k,UNITS.get(k,[None])[0]) if k in UNITS else None
                try:
                    r[k]=convert(k,val,unit)
                except (ValueError,TypeError,OverflowError):
                    issue(e,f"Invalid {k} in {c}. Remap or correct the source.")
            e["original"]={k:r.get(k,"") for k in ("part","batch","time")}
            for k in ("part","batch","time"):
                if k in edit and not (bulk and k=="part"):
                    if not isinstance(edit[k],str): raise ValueError("Invalid correction")
                    r[k]=edit[k]
            for k in required+["stage"]:
                if not isinstance(r.get(k),str) or not r[k].strip():
                    issue(e,f"Missing {k}")
            if any(isinstance(v,str) and len(v)>128 for v in r.values()):
                issue(e,"Text exceeds 128 characters")
            if r.get("stage") not in STAGES:
                issue(e,"Unknown stage. Use Material, Heat, CNC, Assembly or Inspection.")
            try:
                dt=datetime.fromisoformat(r["time"])
                r["time"]=(dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).isoformat()
            except (KeyError,TypeError,ValueError,OverflowError):
                issue(e,"Use an ISO timestamp with an optional UTC offset")
            if r.get("id"):
                ids[r.get("stage"),r["id"]].append(e)
            if not bulk and r.get("part") and r.get("batch"):
                known[r["part"]].add(r["batch"])
    for duplicates in ids.values():
        if len(duplicates)>1:
            for e in duplicates: issue(e,"Duplicate source ID in this stage")
    groups=defaultdict(dict)
    batches=defaultdict(set)
    for e in entries:
        if e["skip"] or e["bulk"]: continue
        r=e["values"]
        part=r.get("part")
        if not part: continue
        if len(known[part])==1 and not r.get("batch"):
            r["batch"]=next(iter(known[part]))
        if not r.get("batch"): issue(e,"Batch unavailable. Enter a batch ID.")
        elif len(known[part])>1: issue(e,"Conflicting batches for this component")
        else: batches[r["batch"]].add(part)

    links=0
    for e in entries:
        if e["skip"]: continue
        r=e["values"]
        stage=r.get("stage")
        targets=batches.get(r.get("batch"),()) if e["bulk"] else [r.get("part")]
        links+=len(targets)
        if links>15000: raise ValueError("Over 15,000 linked records. Check duplicate batch files.")
        if not targets: issue(e,"No component matches this batch")
        for part in targets:
            if not part or stage not in STAGES: continue
            if stage in groups[part]:
                issue(e,f"Duplicate {stage} for {part}")
                issue(groups[part][stage],f"Duplicate {stage} for {part}")
            else: groups[part][stage]=e

    combined=[]
    cards=[]
    for part,by in sorted(groups.items()):
        missing=[s for s in STAGES if s not in by]
        if missing: gaps.append(dict(part=part,missing=missing))
        prior=None
        linked=[]
        for stage in STAGES:
            if stage not in by: continue
            e=by[stage]
            r=dict(e["values"],part=part)
            if prior and prior["values"].get("time","")>=r.get("time",""):
                issue(e,f"{stage} must follow {prior['values']['stage']} for {part}")
            prior=e
            r.update(sourceFile=e["file"],sourceRow=e["row"],sourceID=r.get("id"),
                     originalPart=e["original"]["part"],originalBatch=e["original"]["batch"],
                     originalTime=e["original"]["time"])
            combined.append(r)
            linked.append(r)
        cards.append(dict(part=part,batch=linked[0].get("batch"),missing=missing,
                          sources={s:e["key"] for s,e in by.items()}))
    if not combined and not issues: raise ValueError("No records selected")
    if len(combined)>15000: raise ValueError("Over 15,000 linked records")
    if not issues:
        # Validate normalized rows with the same schema as the existing importer.
        # Source IDs are stage-local and batch certificates may be shared.
        parse(json.dumps([{**{k:v for k,v in r.items() if k in FIELDS},"id":str(i)}
                          for i,r in enumerate(combined)]).encode(),False,normalized_utc=True)
        for card in cards:
            p=passport([dict(entries_by_key["values"],part=card["part"])
                        for entries_by_key in groups[card["part"]].values()])
            card.update(status=p["status"],flags=p["flags"],missingFields=[k for k,v in p["x"].items() if v is None])
    digest=hashlib.sha256(json.dumps(combined,sort_keys=True).encode()).hexdigest()
    return dict(entries=entries,issues=issues,gaps=gaps,cards=cards,excluded=excluded,
                total=len(combined),digest=digest),combined
