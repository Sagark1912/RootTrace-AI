import os, json, sqlite3, uuid
from functools import lru_cache
from fastapi import FastAPI, HTTPException, UploadFile, Query, Form
from pathlib import Path
import csv
import fusion
from benchmark import benchmark
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from engine import generate, parse, analyze, evaluate

app=FastAPI()
db=os.getenv('ROOTTRACE_DB','roottrace.db')
with sqlite3.connect(db) as conn:
    conn.execute('CREATE TABLE IF NOT EXISTS datasets(id TEXT PRIMARY KEY, data TEXT)')
    conn.execute('INSERT OR IGNORE INTO datasets VALUES (?,?)',('demo',json.dumps(generate())))

@lru_cache(maxsize=3)
def result(key):
    with sqlite3.connect(db) as conn:
        row=conn.execute('SELECT data FROM datasets WHERE id=?',(key,)).fetchone()
    if not row: raise HTTPException(404,'Dataset unavailable')
    return json.dumps(analyze(json.loads(row[0])),allow_nan=False)

@app.get('/api/data/{key}')
def data(key:str):
    return Response(result(key),media_type='application/json')

@app.post('/api/import')
def upload(file:UploadFile):
    raw=file.file.read(8000001)
    if len(raw)>8000000 or not file.filename.lower().endswith(('.csv','.json')):
        raise HTTPException(400,'Choose CSV or JSON up to 8 MB')
    try:
        rows=parse(raw,file.filename.lower().endswith('.csv'))
        analyze(rows)
    except (ValueError,TypeError,OverflowError,RecursionError,KeyError) as e:
        raise HTTPException(422,str(e)[:180])
    return save(rows)

def save(rows):
    key=uuid.uuid4().hex
    with sqlite3.connect(db) as conn:
        conn.execute('INSERT INTO datasets VALUES (?,?)',(key,json.dumps(rows)))
    return dict(key=key)


@app.get('/api/examples')
def examples():
    return [{"name":f.name,"data":f.read_text(encoding="utf-8")}
            for f in sorted(Path("examples").glob("*")) if f.suffix in (".csv",".json")]


@app.post('/api/fusion/{step}')
def combine(step:str, files:list[UploadFile], config:str=Form("{}")):
    if step not in ('inspect','preview','commit'):
        raise HTTPException(404,"Unknown import step")
    if not 1<=len(files)<=12:
        raise HTTPException(400,"Choose up to 12 files")
    try:
        sources=[]
        remaining=8000000
        for file in files:
            name=file.filename
            if not name or len(name)>200 or any(s[0]==name for s in sources):
                raise ValueError("Choose distinct source file names under 201 characters")
            raw=file.file.read(remaining+1)
            remaining-=len(raw)
            if remaining<0: raise ValueError("Files exceed 8 MB combined")
            try:
                rows,columns=fusion.read_file(name,raw)
            except (ValueError,csv.Error) as exc:
                raise ValueError(f"{name} · {exc}") from exc
            sources.append((name,rows,columns))
        if sum(len(s[1]) for s in sources)>15000:
            raise ValueError("Maximum 15,000 source records")
        if step=="inspect":
            return dict(sources=[fusion.describe(*s) for s in sources],
                        stages=fusion.STAGE_FIELDS,common=fusion.COMMON,units=fusion.UNITS)
        settings=json.loads(config)
        preview,combined=fusion.reconcile(sources,settings["sources"],settings["edits"])
        if step=="preview": return preview
        if preview["issues"] or preview["digest"]!=settings.get("digest"):
            raise ValueError("Resolve conflicts and preview the current files before importing")
        if (preview["gaps"] or preview["excluded"]) and settings.get("accept") is not True:
            raise ValueError("Acknowledge incomplete or excluded records before importing")
        analyze(combined)
        return save(combined)
    except (ValueError,TypeError,KeyError,OverflowError,RecursionError,AttributeError) as exc:
        raise HTTPException(422,str(exc)[:240])

@app.get('/api/evaluate')
def lab():
    return evaluate()

@app.get('/api/benchmark')
def blind(seed:int=Query(91801,ge=0,le=2147483647)):
    return benchmark(seed)

if os.path.isdir('dist'):
    app.mount('/',StaticFiles(directory='dist',html=True))
