"""Paired, reproducible experiments. Only event dictionaries enter analyze()."""
import argparse
import json
import math
import random
import time
from datetime import datetime, timedelta, timezone
from engine import analyze, generate, CASES

# Physical units and nominal operation for an independent test fixture.
# No engine thresholds, simulator effects or ranking scores are read here.
CHANNELS = {
    'wear': (.20, .10), 'temperature': (850, 30), 'carbon': (.45, .05),
    'force': (5, 1), 'duration': (60, 6), 'rpm': (3000, 300)
}
STATIONS = ('Material', 'Heat', 'CNC', 'Assembly', 'Inspection')
SCENARIOS = ('wear','temperature','carbon','force','multiple','normal','bias')
GAUGES = ('Air gauge','Contact probe','Vision')


def mixed(seed, per_group=60):
    rng = random.Random(seed)
    schedule = list(SCENARIOS) * per_group
    rng.shuffle(schedule)
    events, labels = [], {}
    for i, group in enumerate(['warmup'] * 80 + schedule):
        part = f'P-{i:05d}'
        causes = [] if group in ('normal','warmup') else [group]
        if group == 'multiple':
            causes = rng.sample([*CHANNELS, 'bias'], rng.choice([2,2,3]))
        if group != 'warmup':
            labels[part] = group, causes
        # Process variation with lot drift and correlated station noise.
        drift = .18 * math.sin(i/18)
        values = {k:rng.gauss(drift,.38) for k in CHANNELS}
        # Unrelated excursions can be larger than real contributors.
        other = [k for k in CHANNELS if k not in causes]
        for k in rng.sample(other, min(len(other),rng.choices([0,1,2,3],[40,35,20,5])[0])):
            values[k] = rng.choice([-1,1])*rng.uniform(1.01,2.2)
        distortion = rng.gauss(.006*math.sin(i/9),.018)
        for k in causes:
            if k == 'bias':
                continue
            stress = rng.uniform(.45,1.65)
            values[k] = 1 + stress + rng.gauss(0,.16)
            # Saturating response, variable sensitivity, partial cancellation.
            distortion += (.17 * math.tanh(stress) * rng.uniform(.72,1.25)
                           * (-1 if k in ('rpm','force') else 1))
        x = {k:round(center+scale*values[k],5) for k,(center,scale) in CHANNELS.items()}
        gauge = GAUGES[i%3]
        offset = rng.gauss(0,.009)
        if 'bias' in causes:
            magnitude = rng.uniform(.055,.165)
            offset += {'Air gauge':magnitude, 'Contact probe':-magnitude,
                       'Vision':magnitude*(1+distortion/25)}[gauge]
        end = datetime(2026,7,1,tzinfo=timezone.utc)+timedelta(seconds=i*88)
        records = [
            dict(carbon=x['carbon'],supplier=f'S-{i//30%4}'),
            dict(temperature=x['temperature'],duration=x['duration']),
            dict(wear=x['wear'],rpm=x['rpm'],tool=f'T-{i//24}'),
            dict(force=x['force'],fixture=f'F-{i%6}'),
            dict(gauge=gauge,diameter=round(25+distortion+offset,5),
                 reference=round(25+distortion+rng.gauss(0,.006),5),tolerance=.1)
        ]
        for j,r in enumerate(records):
            if j<4 and rng.random()<.012:
                continue
            for key in list(r):
                if key in CHANNELS and rng.random()<.035 or key=='reference' and rng.random()<.10:
                    del r[key]
            stamp=end-timedelta(minutes=[120,90,22,8,0][j])
            if j<4 and rng.random()<.013:
                stamp=end+timedelta(minutes=1)
            events.append(dict(id=f'{part}-{j}',stage=STATIONS[j],part=part,
                               batch=f'L-{i//30}',machine=f'M-{j}-{i%3}',
                               time=stamp.isoformat(),**r))
    rng.shuffle(events)
    return events, labels


def original():
    for i, causes in enumerate(CASES):
        rows = generate(83+i,60,5)+generate(100+i,100,i)[300:]
        yield rows, {r['part']:(SCENARIOS[i],causes) for r in rows[300::5]}


def predict(rows,legacy):
    start=time.perf_counter()
    # Isolation Forest is a dashboard diagnostic only. It never enters the rankings.
    parts=analyze(rows,legacy=legacy,anomaly_scores=False)['parts']
    return {p['part']:p for p in parts}, (time.perf_counter()-start)*1000


def summarize(samples):
    out = dict(n=0,faults=0,normal=0,rejected=0,rejectedFaults=0,detected=0,
               falseAlerts=0,top1=0,top3=0,rejectTop1=0,rejectTop3=0,
               abstained=0,multi=0,allFound=0,correct=0,predicted=0,actual=0,
               valid=0,possible=0,competing=0,passHits=0)
    for row in samples:
        truth=set(row['truth'])
        ranked=row['ranked']
        rejected=row['status']=='Reject'
        chosen=set(ranked[:3])
        out['n']+=1
        out['valid']+=row['valid']
        out['possible']+=row['possible']
        out['rejected']+=rejected
        if not truth:
            out['normal']+=1
            out['falseAlerts']+=bool(ranked)
            continue
        out['faults']+=1
        out['detected']+=bool(ranked)
        out['competing']+=bool(set(ranked)-truth)
        hit1=bool(truth.intersection(ranked[:1]))
        hit3=bool(truth & chosen)
        out['top1']+=hit1
        out['top3']+=hit3
        out['passHits']+=hit1 and not rejected
        if rejected:
            out['rejectedFaults']+=1
            out['rejectTop1']+=hit1
            out['rejectTop3']+=hit3
            out['abstained']+=not ranked
        if len(truth)>1:
            out['multi']+=1
            out['predicted']+=len(chosen)
            out['actual']+=len(truth)
            out['correct']+=len(chosen & truth)
            out['allFound']+=truth<=chosen
    return out


def compare(batches):
    samples={key:[] for key in ('previous','current')}
    ms=dict.fromkeys(samples,0.)
    for run,(rows,labels) in enumerate(batches):
        for mode in samples:
            predictions,elapsed=predict(rows,mode=='previous')
            ms[mode]+=elapsed
            # Join ground truth only after the engine has returned.
            for part,(group,truth) in labels.items():
                p=predictions[part]
                samples[mode].append(dict(run=run,part=part,group=group,truth=truth,
                    ranked=[h['key'] for h in p['rank']],status=p['status'],
                    valid=len(p['valid']),possible=len(p['x'])))
    result={}
    for key,items in samples.items():
        result[key]=dict(**summarize(items),ms=round(ms[key],2),
            groups=[dict(name=g,**summarize(r for r in items if r['group']==g))
                    for g in SCENARIOS])
    # Include failures and successes so all reported metrics can be audited.
    result['cases']=[dict(**new,previous=old['ranked'])
                     for new,old in zip(samples['current'],samples['previous'],strict=True)]
    return result


def benchmark(seed=91801,runs=3):
    seeds=list(range(seed,seed+runs))
    return dict(seeds=seeds,original=compare(original()),
                mixed=compare(mixed(s) for s in seeds))


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--seed',type=int,default=91801)
    cli.add_argument('--runs',type=int,default=3)
    args=cli.parse_args()
    print(json.dumps(benchmark(args.seed,args.runs),indent=2))
