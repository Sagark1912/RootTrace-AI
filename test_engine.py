import pytest,json,os
from engine import generate,analyze,parse,evaluate
from fastapi.testclient import TestClient

def test_normal_and_determinism():
    data=generate(11,30,5)
    assert data==generate(11,30,5)
    assert all(p['status']=='Pass' and not p['rank'] for p in analyze(data)['parts'])

@pytest.mark.parametrize('case,key',[(0,'wear'),(1,'temperature'),(2,'carbon'),(3,'force'),(4,'wear'),(6,'bias')])
def test_fault(case,key):
    parts=analyze(generate(4,35,case))['parts']
    assert any(key in [h['key'] for h in p['rank']] for p in parts)
    if case==6:
        assert all(abs(p['records']['Inspection']['reference']-25)<.1 for p in parts)

def test_missing_and_time():
    rows=generate(4,1,4)
    del rows[1]['temperature']
    rows[2]['time']=rows[-1]['time']
    assert not analyze(rows)['parts'][0]['rank']
    del rows[-1]['diameter']
    assert analyze(rows)['parts'][0]['status']=='Unknown'

def test_counterexample():
    rows=generate(2,2,4)
    rows[4].update(reference=25,diameter=25)
    part=analyze(rows)['parts'][0]
    assert part['rank'][0]['counter']==[rows[0]['part']]
    assert part['rank'][0]['source'] in [r['id'] for r in rows[5:]]

def test_invalid():
    rows=generate(0,1)
    for invalid in [rows*2,[dict(rows[0],carbon='nan')],[dict(rows[0],time='bad')],[],[{}]]:
        with pytest.raises(ValueError): parse(json.dumps(invalid).encode(),False)

def test_strict_csv_and_simultaneous_events():
    with pytest.raises(ValueError):
        parse(b'id,part,batch,stage,time\nx,y,z,CNC,2024-05-01,extra',True)
    rows=generate(2,2,4)
    rows[4].update(reference=25,diameter=25,time=rows[9]['time'])
    assert not analyze(rows)['parts'][0]['rank'][0]['counter']

def test_api(tmp_path,monkeypatch):
    monkeypatch.setenv('ROOTTRACE_DB',str(tmp_path/'test.db'))
    import main
    client=TestClient(main.app)
    for name,raw in [('source.csv',open('sample.csv','rb').read()),('source.json',json.dumps(generate(2,10)).encode())]:
        r=client.post('/api/import',files={'file':(name,raw)})
        assert r.status_code==200
        parts=client.get('/api/data/'+r.json()['key']).json()['parts']
        assert len(parts)==10 and parts[-1]['records']['Material']['id']=='Material-18000'
    assert client.post('/api/import',files={'file':('broken.json',b'[')}).status_code==422
    trials=client.get('/api/evaluate').json()
    assert len(trials)==7 and trials[5]['alerts']==0
    print(trials)
