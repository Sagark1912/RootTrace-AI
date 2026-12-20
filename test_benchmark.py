from benchmark import mixed, summarize, compare, original
from engine import analyze, generate


def test_independent_labels_and_repeatability():
    rows, labels=mixed(700,4)
    assert (rows, labels)==mixed(700,4)
    assert rows!=mixed(701,4)[0]
    assert not any({'group','causes','truth','fault','seed'} & r.keys() for r in rows)
    results=compare([(rows,labels)])
    assert results['current']['normal']==4
    assert results['current']['multi']==4
    assert results['current']['valid']<results['current']['possible']
    assert any(c['ranked'] for c in results['cases'])
    assert any(len(c['truth'])>1 for c in results['cases'])


def test_passing_warning_and_abstention():
    rows=generate(8,1,5)
    rows[2]['wear']=.38
    rows[4].update(reference=25.075,diameter=25.075)
    p=analyze(rows)['parts'][0]
    assert p['status']=='Pass' and p['rank'][0]['key']=='wear'
    assert not analyze(rows,legacy=True)['parts'][0]['rank']
    rows[4].update(reference=25,diameter=25)
    assert not analyze(rows)['parts'][0]['rank']
    rows[2]['wear']=.2
    rows[4].update(reference=25.2,diameter=25.2)
    p=analyze(rows)['parts'][0]
    assert p['status']=='Reject' and not p['rank']


def test_no_temporal_leakage():
    rows=generate(7,45,5)
    rows[5*40+4]['time']=rows[5*39+4]['time']
    first=analyze(rows[:200])['parts'][0]
    assert first['score'] is not None
    rows[5*40+2]['wear']=10
    rows[-4]['temperature']=3000
    full=analyze(rows)['parts']
    assert first==next(p for p in full if p['part']==first['part'])
    assert full[-1]['baseline']=={} and full[-1]['score'] is None


def test_metrics_include_misses_and_partial_matches():
    def sample(truth,ranked,status='Reject'):
        return dict(truth=truth,ranked=ranked,status=status,valid=6,possible=7)
    s=summarize([sample(['a','b'],['z','a']),sample(['a'],[]),
                 sample([],['z'],'Pass'),sample(['c'],['c'],'Pass')])
    assert (s['faults'],s['detected'],s['falseAlerts'])==(3,2,1)
    assert (s['top1'],s['top3'],s['rejectTop1'],s['rejectTop3'])==(1,2,0,1)
    assert (s['correct'],s['predicted'],s['actual'],s['allFound'])==(1,2,2,0)
    assert s['abstained']==1


def test_legacy_gap_is_entirely_passes():
    result=compare(original())
    old=result['previous']
    assert old['top1']==old['top3']==old['rejectedFaults']
    assert old['competing']==0 and old['faults']>old['top1']
    assert result['current']['top1']>old['top1']
    assert result['current']['rejected']==old['rejected']
    assert result['current']['falseAlerts']==old['falseAlerts']
