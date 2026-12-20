from playwright.sync_api import sync_playwright
from pathlib import Path
import os
Path('docs').mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv('BROWSER','msedge'))
    page=browser.new_page(viewport=dict(width=1440,height=960))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(30000)
    page.goto(os.getenv('ROOTTRACE_URL','http://127.0.0.1:8082'))
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def shot(name):
        page.wait_for_timeout(900)
        page.screenshot(path=f'docs/{name}.png')
    def tour(start='Help & guide'):
        click(start)
        page.locator('.tour').wait_for()
        count=0
        while True:
            count+=1
            assert count<=24
            box=page.locator('.tipBox').bounding_box()
            spot=page.locator('.spotlight').bounding_box()
            assert spot['width']>0 and spot['height']>0
            assert box['x']>=0 and box['y']>=0 and box['x']+box['width']<=page.viewport_size['width']+1
            assert box['y']+box['height']<=page.viewport_size['height']+1
            if page.locator('.tour').get_by_text('Finish',exact=True).count():
                click('Finish')
                break
            click('Next')
        return count
    page.locator('.twin').wait_for()
    shot('overview')
    assert page.locator('aside .guideButton').count()==0
    page.locator('.top .guideButton').click()
    shot('guide')
    page.get_by_label('Jump to step').select_option('4')
    assert 'Calculate the rejection rate' in page.locator('.tour').inner_text()
    page.get_by_label('Jump to step').select_option('0')
    click('Next')
    click('Back')
    assert 'Start with one question' in page.locator('.tour').inner_text()
    page.keyboard.press('ArrowRight')
    assert 'Choose a time window' in page.locator('.tour').inner_text()
    page.keyboard.press('Escape')
    assert tour()>=12
    click('Open Factory Twin')
    assert tour()>=8
    click('Play')
    page.wait_for_timeout(1700)
    click('Pause')
    assert 'Heat-' in page.locator('.fields').inner_text()
    click('Rewind')
    click('Investigate')
    assert 'Challenger' in page.locator('main').inner_text()
    shot('investigation')
    click('Help & guide')
    page.get_by_label('Jump to step').select_option('2')
    assert 'mm' in page.locator('#tip-copy').inner_text()
    shot('guide-reading')
    click('Skip tour')
    assert tour()>=14
    page.locator('[name=cause]').select_option('wear')
    page.locator('[name=notes]').fill('Browser test case')
    page.get_by_label('Engineer verified').check()
    click('Save case')
    page.get_by_text('Browser test case').wait_for()
    page.get_by_placeholder('Search records').fill('RT-19195')
    page.locator('tbody button',has_text='RT-19195').click()
    page.get_by_text('Readings disagree.',exact=False).wait_for()
    page.get_by_label('Selected component').select_option('RT-19199')
    click('Evidence Explorer')
    page.locator('.react-flow__node').nth(2).click()
    assert 'CNC-' in page.locator('.fields').inner_text()
    shot('evidence')
    assert tour()>=8
    click('Scenario Lab')
    assert tour()>=8
    click('Correct to nominal')
    assert 'Simulated · Pass' in page.locator('main').inner_text()
    click('Restore original')
    assert 'Simulated · Reject' in page.locator('main').inner_text()
    click('Evaluation')
    click('Run evaluation')
    page.locator('tbody').wait_for(timeout=60000)
    assert page.locator('tbody tr').count()==7
    shot('evaluation')
    assert tour()>=10
    with page.expect_download() as download:
        click('Download case results')
    import json
    payload=json.load(open(download.value.path()))
    trial=payload['mixed']['current']
    assert len(payload['mixed']['cases'])==trial['n']
    assert trial['top3']>=trial['top1']
    assert f"{trial['top1']}/{trial['faults']}" in page.locator('main').inner_text()
    click('Original benchmark')
    assert 'Fixed seeds' in page.locator('main').inner_text()
    click('Reports')
    page.evaluate('window.print=()=>window.printed=true')
    click('Print / Save PDF')
    assert page.evaluate('window.printed')
    assert len(page.pdf())>5000
    assert tour()>=8
    click('Import data')
    assert tour('Help')>=5
    click('Use example files')
    with page.expect_download() as template:
        click('Download 1-supplier.csv')
    assert Path(template.value.path()).read_text()==Path('examples/1-supplier.csv').read_text()
    click('Map columns')
    click('2-furnace.csv')
    assert page.get_by_label('Temperature unit',exact=True).input_value()=='°F'
    assert tour('Help')>=8
    assert page.get_by_label('Temperature unit',exact=True).input_value()=='°F'
    click('Preview dataset')
    page.locator('.parts button').nth(1).click()
    assert 'Tool wear 0.425 mm' in page.locator('.joined').inner_text()
    shot('fusion')
    assert tour('Help')>=5
    assert page.locator('.joined .row b').all_text_contents()==['Supplier / material','Furnace','CNC','Assembly','Inspection']
    click('Import dataset')
    page.get_by_text('3 components',exact=True).wait_for()
    click('Evidence Explorer')
    page.get_by_label('Selected component').select_option('AX-102')
    page.locator('.react-flow__node').nth(2).click()
    assert '3-cnc.csv' in page.locator('.fields').inner_text()
    click('Import data')
    files=[dict(name=p.name,mimeType='text/plain',buffer=p.read_bytes().replace(b'component,',b'widget,').replace(b'A-02,AX-102',b'A-02,ax102')) for p in sorted(Path('examples').iterdir())]
    page.locator('[type=file]').set_input_files(files)
    click('Map columns')
    click('1-supplier.csv')
    page.get_by_label('Match by batch').check()
    click('2-furnace.csv')
    page.get_by_label('Match by batch').check()
    click('4-assembly.csv')
    page.get_by_label('Component ID',exact=True).select_option('widget')
    shot('mapping')
    click('Preview dataset')
    click('Resolve')
    assert tour('Help')>=5
    click('Use AX-102')
    assert page.get_by_label('Component ID',exact=True).input_value()=='AX-102'
    shot('resolve')
    click('Apply and recheck')
    click('Import dataset')
    page.locator('dialog').wait_for(state='detached')
    click('Evidence Explorer')
    page.get_by_label('Selected component').select_option('AX-102')
    page.locator('.react-flow__node').nth(3).click()
    assert 'ax102' in page.locator('.fields').inner_text()
    click('Import data')
    page.locator('[type=file]').set_input_files('sample.csv')
    click('Map columns')
    click('Preview dataset')
    click('Import dataset')
    page.get_by_text('10 components',exact=True).wait_for()
    page.set_viewport_size(dict(width=390,height=844))
    shot('mobile')
    click('Help & guide')
    shot('guide-mobile')
    click('Skip tour')
    assert tour()>=12
    click('Import data')
    click('Use example files')
    click('Map columns')
    click('Preview dataset')
    page.locator('.joined').wait_for()
    assert page.locator('.fusionBody').evaluate('e=>e.scrollWidth<=e.clientWidth')
    page.keyboard.press('Escape')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('Browser checks passed')
    browser.close()

