import json
from pathlib import Path
import sqlite3
import pytest
from fastapi.testclient import TestClient
from fusion import read_file, describe, reconcile, convert


def sample():
    sources = [(f.name,*read_file(f.name,f.read_bytes())) for f in sorted(Path('examples').iterdir())]
    config = [describe(*s) for s in sources]
    config[0]['byBatch']=config[1]['byBatch']=True
    return sources, config


def test_batch_expansion_units_and_origin():
    sources, config=sample()
    preview,rows=reconcile(sources,config,{})
    assert not preview['issues'] and not preview['gaps']
    assert len(rows)==15
    assert [c['flags'] for c in preview['cards']]==[[],['wear'],['bias']]
    assert rows[0]['id']==rows[5]['id']=='CERT-71'
    assert rows[1]['temperature']==850 and rows[1]['duration']==60
    assert rows[7]['wear']==.425 and rows[8]['force']==4.95
    assert rows[8]['time']=='2026-06-18T08:47:00+00:00'
    assert rows[8]['sourceRow']==2 and rows[8]['sourceFile']=='4-assembly.csv'
    assert rows[8]['originalBatch']=='' and rows[8]['batch']=='L-71'
    assert convert('carbon',4500,'ppm')==.45
    assert convert('reference',1,'in')==25.4


def test_exact_matches_and_corrections():
    sources,config=sample()
    sources[3][1][0]['component']='ax-101'
    preview,_=reconcile(sources,config,{})
    assert preview['issues'] and len(preview['gaps'])==2
    preview,rows=reconcile(sources,config,{'3:1':{'part':'AX-101'}})
    assert not preview['issues'] and not preview['gaps']
    assert rows[3]['originalPart']=='ax-101'
    sources[2][1][0]['lot']='L-72'
    preview,_=reconcile(sources,config,{'3:1':{'part':'AX-101'}})
    assert any('Conflicting batches' in i['message'] for i in preview['issues'])


def test_duplicate_and_timestamp():
    sources,config=sample()
    sources[4][1].append(sources[4][1][0])
    preview,_=reconcile(sources,config,{})
    assert any('Duplicate source' in i['message'] for i in preview['issues'])
    assert any('Duplicate Inspection' in i['message'] for i in preview['issues'])
    changes={'4:4':{'skip':True},'4:1':{'time':'2020-01-02T12:00:00Z'}}
    assert any('must follow' in i['message'] for i in reconcile(sources,config,changes)[0]['issues'])
    changes.pop('4:1')
    preview,_=reconcile(sources,config,changes)
    assert not preview['issues'] and preview['excluded']==1


def test_column_mapping_and_invalid_inputs():
    sources,config=sample()
    config[2]['mapping']['part']='event_id'
    with pytest.raises(ValueError,match='once'):
        reconcile(sources,config,{})
    for name,raw in [('a.csv',b'id,id\n1,2'),('b.json',b'[{"a":1,"a":2}]'),('b.json',b'[{"a":[]}]')]:
        with pytest.raises(ValueError): read_file(name,raw)
    sources,config=sample()
    sources[2][1][0]['wear_um']='NaN'
    assert any('Invalid wear' in i['message'] for i in reconcile(sources,config,{})[0]['issues'])


def test_preview_is_read_only_and_commit_validates(tmp_path,monkeypatch):
    import main
    db=str(tmp_path/'etl.db')
    monkeypatch.setattr(main,'db',db)
    client=TestClient(main.app)
    files=[('files',(s['name'],s['data'])) for s in client.get('/api/examples').json()]
    with sqlite3.connect(db) as con:
        con.execute('CREATE TABLE datasets(id TEXT PRIMARY KEY,data TEXT)')
        def send(step):
            return client.post('/api/fusion/'+step,files=files,data={'config':json.dumps(cfg)})
        cfg={}
        sources=send('inspect').json()['sources']
        sources[0]['byBatch']=sources[1]['byBatch']=True
        cfg=dict(sources=sources,edits={})
        preview=send('preview').json()
        assert preview['total']==15
        cfg['digest']=preview['digest']
        cfg['edits']={'3:1':{'skip':True}}
        assert send('commit').status_code==422
        cfg['digest']=send('preview').json()['digest']
        assert send('commit').status_code==422
        assert con.execute('SELECT COUNT(*) FROM datasets').fetchone()[0]==0
        cfg['accept']=True
        key=send('commit').json()['key']
        parts=client.get('/api/data/'+key).json()['parts']
        assert len(parts)==3 and 'Assembly' not in parts[-1]['records']
        assert parts[1]['rank'][0]['source']=='C-02'
        assert con.execute('SELECT COUNT(*) FROM datasets').fetchone()[0]==1
