import json, random, math, io, time, csv as csv_reader
from datetime import datetime, timezone, timedelta
import networkx as nx

STAGES = ['Material','Heat','CNC','Assembly','Inspection']
# stage, nominal, allowed +/- , units, inspection, minutes
SPEC = {
 'wear': (2,.2,.1,'mm','Measure tool wear',2),
 'temperature': (1,850,30,'°C','Verify furnace log',3),
 'carbon': (0,.45,.05,'%','Test material composition',10),
 'force': (3,5,1,'kN','Verify press load cell',4),
 'duration': (1,60,6,'min','Verify dwell time',3),
 'rpm': (2,3000,300,'rpm','Check spindle speed',4),
 'bias': (4,0,.03,'mm','Remeasure on an independent gauge',2)}
KEYS=list(SPEC)
CASES=[['wear'],['temperature'],['carbon'],['force'],['wear','temperature'],[],['bias']]
GAUGES=['Air gauge','Contact probe','Vision','Multigauge','Fixture']
NUM=set(KEYS+['ambient','diameter','reference','tolerance','cycles'])-{'bias'}
REQ=['id','part','batch','stage','time']
FIELDS=set(REQ+['supplier','machine','tool','fixture','gauge'])|NUM

def effect(k,x):
    _,center,limit,*_=SPEC[k]
    return max(0,abs(x-center)/limit-1)*.115 if k!='bias' else x

def generate(seed=42,n=1200,case=None):
    rng=random.Random(seed)
    rows=[]
    for i in range(n):
        hour=i//50
        faults=case if case is not None else (rng.choice([0,0,0,1,2,3,4,6]) if rng.random()<(.025+.11*math.sin(hour*.48)**4) else 5)
        if case is None and i>=n-5:
            faults=[6,5,1,5,4][i-n]
        x={k:round(c+l*(rng.uniform(1.45,2.5) if k in CASES[faults] else rng.uniform(-.65,.65)),4) for k,(_,c,l,*_) in SPEC.items()}
        if faults==6: x["bias"]=round(rng.uniform(.11,.17),4)
        if faults==5 and rng.random()<.09:
            k=rng.choice(KEYS[:4])
            _,c,l,*_=SPEC[k]
            x[k]=round(c+1.14*l,4)
        actual=25+rng.uniform(-.035,.035)+sum(effect(k,x[k]) for k in KEYS[:-1])
        end=datetime(2026,6,18,tzinfo=timezone.utc)+timedelta(seconds=i*72)
        for j,extra in enumerate([dict(supplier=['Atlas','Meridian','ForgeWorks'][hour%3],carbon=x['carbon']),
            dict(temperature=x['temperature'],duration=x['duration']),
            dict(wear=x['wear'],rpm=x['rpm'],tool=f'T-{i//20}',cycles=i%20+1,fixture=f'J-{i%8}'),
            dict(force=x['force'],fixture=f'F-{i%6}'),
            dict(diameter=round(actual+x['bias'],4),reference=round(actual,4),tolerance=.1,gauge=GAUGES[i%5])]):
            rows.append(dict(id=f'{STAGES[j]}-{18000+i}',part=f'RT-{18000+i}',batch=f'B-{420+hour}',stage=STAGES[j],
                        time=(end-timedelta(minutes=[110,90,17,7,0][j])).isoformat(),machine=f'{STAGES[j]}-0{1+hour%3}',ambient=round(rng.uniform(20,24),1),**extra))
    return rows

def parse(raw,csv,*,normalized_utc=False):
    if not normalized_utc:
        import pandas as pd
    data=raw.decode('utf-8-sig')
    if csv:
        try:
            reader=csv_reader.reader(io.StringIO(data),strict=True)
            columns=next(reader,[])
            if len(set(columns))!=len(columns):
                raise ValueError('Duplicate column')
            rows=[dict(zip(columns,r,strict=True)) for r in reader if r]
        except csv_reader.Error as exc:
            raise ValueError('Malformed CSV') from exc
    else:
        rows=json.loads(data)
    if not isinstance(rows,list) or not 0<len(rows)<=15000: raise ValueError('Expected 1–15000 rows')
    seen=set()
    batches={}
    out=[]
    for i,r in enumerate(rows,1):
        if not isinstance(r,dict) or set(r)-FIELDS or any(not isinstance(r.get(k),str) or not r[k].strip() for k in REQ):
            raise ValueError(f'Row {i}: check columns and required text fields')
        a={}
        for k,v in r.items():
            if v in ('',None): continue
            if k in NUM:
                if isinstance(v,bool): raise ValueError(f'Invalid {k}')
                v=float(v)
                if not math.isfinite(v) or abs(v)>1e7 or (k=='tolerance' and v<=0): raise ValueError(f'Invalid {k}')
            elif not isinstance(v,str) or len(v)>128: raise ValueError(f'Invalid {k}')
            a[k]=v
        p,s=a['part'],a['stage']
        if s not in STAGES or a['id'] in seen or (p,s) in seen or batches.setdefault(p,a['batch'])!=a['batch']:
            raise ValueError(f'Row {i}: duplicate ID/stage, unknown stage or conflicting batch')
        seen.update([a['id'],(p,s)])
        if normalized_utc:
            if datetime.fromisoformat(a['time']).utcoffset()!=timedelta(0):
                raise ValueError('Expected normalized UTC time')
        else:
            a['time']=pd.to_datetime(a['time'],utc=True,errors='raise').isoformat()
        if a['time']=='NaT': raise ValueError('Invalid timestamp')
        out.append(a)
    return out

def passport(records):
    by={r['stage']:r for r in records}
    q=by.get('Inspection',{})
    d,t=q.get('diameter'),q.get('tolerance')
    graph=nx.DiGraph()
    graph.add_nodes_from(by)
    for a,b in zip(STAGES,STAGES[1:]):
        if a in by and b in by and datetime.fromisoformat(by[a]['time'])<datetime.fromisoformat(by[b]['time']):
            graph.add_edge(a,b)
    x={k:by.get(STAGES[j],{}).get(k) for k,(j,*_) in SPEC.items()}
    if d is not None and 'reference' in q: x['bias']=round(d-q['reference'],6)
    valid=[k for k,(j,*_) in SPEC.items() if x[k]!=None and 'Inspection' in by and nx.has_path(graph,STAGES[j],'Inspection')]
    violations=[k for k in valid if abs(x[k]-SPEC[k][1])>SPEC[k][2]+1e-9]
    status='Unknown' if None in (d,t) else ('Reject' if abs(d-25)>t+1e-9 else 'Pass')
    return dict(part=records[0]['part'],batch=records[0]['batch'],time=q.get('time',max(r['time'] for r in records)),status=status,
                records=by,x=x,valid=valid,flags=violations,edges=list(graph.edges))

def challenge(p,k,history):
    source=p['records'][STAGES[SPEC[k][0]]]
    field={'wear':'tool','carbon':'batch','bias':'gauge','force':'fixture'}.get(k,'machine')
    return [h for h in history if h['status']=='Pass' and k in h['flags'] and source.get(field)
            and h['records'][source['stage']].get(field)==source[field]]

def historical_scores(parts, scorer=None):
    # Freeze a reference cohort. Never score its members or concurrent records.
    train = []
    for p in parts:
        if p['status']=='Pass' and len(p['valid'])==len(KEYS):
            train.append([p['x'][k] for k in KEYS])
            if len(train)==32:
                cutoff=datetime.fromisoformat(p['time'])
                break
    else:
        return {}
    test = {i:[p['x'][k] for k in KEYS] for i,p in enumerate(parts)
            if datetime.fromisoformat(p['time'])>cutoff and len(p['valid'])==len(KEYS)}
    if not test:
        return {}
    if scorer:
        return dict(zip(test, scorer(train, list(test.values())), strict=True))
    from sklearn.ensemble import IsolationForest
    model=IsolationForest(random_state=12,n_estimators=48).fit(train)
    return dict(zip(test,model.decision_function(list(test.values())).round(4).tolist()))

def priority(p,k,severity,counts,passed,directional):
    # Check whether prior excursions in the same direction shifted the
    # independent measurement in the direction now observed.
    a,b,u,v=counts
    shift_sum, support=directional
    lift=(a-b*u/v)/(b+8) if v else 0
    q=p['records']['Inspection']
    physical=abs(q.get('reference',q['diameter'])-25)/q['tolerance']
    if k=='bias':
        # A large primary/reference separation can itself warrant review.
        if p['status']=='Pass' and severity<2:
            return None
        agreement=1.5 if physical<=1 and p['status']=='Reject' else 0
    else:
        # A warning does not change the dimensional disposition.
        if p['status']=='Pass' and (severity<1.35 or physical<.4):
            return None
        agreement=0
    alignment=0
    if k!='bias' and 'reference' in q:
        direction=max(-1,min(1,(q['reference']-25)/q['tolerance']))
        alignment=direction*shift_sum/(support+8)
    return min(4,severity)+lift+agreement+alignment-min(.35,passed*.04)

def analyze(rows, *, legacy=False, anomaly_scores=True, scorer=None):
    grouped={}
    for r in rows: grouped.setdefault(r['part'],[]).append(r)
    parts=sorted([passport(g) for g in grouped.values()],key=lambda p:datetime.fromisoformat(p['time']))
    scores=historical_scores(parts, scorer) if anomaly_scores else {}
    moments={k:[0,0.,0.] for k in KEYS}
    history=[]
    counts={k:[0,0,0,0] for k in KEYS}
    shifts={(k,side):[0.,0] for k in KEYS for side in [False,True]}
    def update_history(p):
        if p['status']!='Unknown':
            history.append(p)
            for k in p['valid']:
                if p['status']=='Pass':
                    n,mean,m2=moments[k]
                    delta=p['x'][k]-mean
                    mean+=delta/(n+1)
                    moments[k]=[n+1,mean,m2+delta*(p['x'][k]-mean)]
                idx=0 if k in p['flags'] else 2
                counts[k][idx]+=int(p['status']=='Reject')
                counts[k][idx+1]+=1
                q=p['records']['Inspection']
                if k in p['flags'] and k!='bias' and 'reference' in q:
                    stats=shifts[k,p['x'][k]>SPEC[k][1]]
                    stats[0]+=max(-1,min(1,(q['reference']-25)/q['tolerance']))
                    stats[1]+=1

    pending=[]
    for i,p in enumerate(parts):
        if pending and pending[0]['time']!=p['time']:
            for previous in pending:
                update_history(previous)
            pending.clear()
        pending.append(p)
        p.update(score=scores.get(i),deviations=[],rank=[],baseline={})
        for k,(n,mean,m2) in moments.items():
            if n:
                p['baseline'][k]=mean
            if k in p['valid'] and n>=2 and m2>0 and abs(p['x'][k]-mean)>3*math.sqrt(m2/(n-1)):
                p['deviations'].append(k)
        if p['status']=='Reject' or (not legacy and p['status']=='Pass'):
            for k in p['flags']:
                j,c,l,*_=SPEC[k]
                passed=challenge(p,k,history)
                a,b,u,v=counts[k]
                severity=abs(p['x'][k]-c)/l
                if legacy:
                    lift=a/b-u/v if b and v else 0
                    score=min(4,severity)+lift+.25*len(p['valid'])/7-min(.5,len(passed)*.1)
                    if k=='bias' and abs(p['records']['Inspection']['reference']-25)<=p['records']['Inspection']['tolerance']: score+=2
                else:
                    score=priority(p,k,severity,counts[k],len(passed),shifts[k,p['x'][k]>c])
                    if score is None:
                        continue
                # Validate source and chronological path again before publishing
                check=passport(list(p['records'].values()))
                if k in check['flags'] and all(k in h['flags'] and h['status']=='Pass' for h in passed):
                    p['rank'].append(dict(key=k,points=round(score,3),source=p['records'][STAGES[j]]['id'],counts=counts[k].copy(),
                                        directional=shifts[k,p['x'][k]>c].copy(),
                                        counter=[h['part'] for h in passed[:10]],total=len(passed)))
            p['rank'].sort(key=lambda h:-h['points'])
    return dict(parts=parts[::-1],spec=SPEC)

def evaluate():
    results=[]
    for j,truth in enumerate(CASES):

        # use a normal reference population and separate labeled examples
        rows=generate(83+j,60,5)+generate(100+j,100,j)[300:]
        start=time.perf_counter()
        parts=analyze(rows,legacy=True)['parts'][:40]
        ms=(time.perf_counter()-start)*1000
        hits=lambda n:sum(bool(set(truth)&{h['key'] for h in p['rank'][:n]}) for p in parts)
        results.append(dict(name=' + '.join(truth) or 'normal',top1=hits(1),top3=hits(3),alerts=sum(p['status']=='Reject' for p in parts),
          ms=round(ms,2),coverage=sum(len(p['valid']) for p in parts)/280))
    return results

if __name__=='__main__':
    with open('production.json','w') as f: json.dump(generate(),f)
    import pandas as pd
    pd.DataFrame(generate()[:50]).to_csv('sample.csv',index=False)
