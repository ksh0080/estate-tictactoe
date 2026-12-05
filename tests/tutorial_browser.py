import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM','/usr/bin/chromium'))
    for view, width, height in [('portrait',390,844),('landscape',844,390),('desktop',1366,768)]:
        mobile = view != 'desktop'
        page = browser.new_page(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile)
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))

        def click(selector):
            node=page.locator(selector)
            node.tap() if mobile else node.click()

        def step(number):
            expect(page.locator('#tutorialProgress')).to_contain_text(f'01-0{number}')
            expect(page.locator('#tutorialSegments li')).to_have_count(7)
            expect(page.locator('#tutorialSegments [aria-current="step"]')).to_have_text(str(number))
            expect(page.locator('#tutorialSegments [data-state="complete"]')).to_have_count(number-1)

        def open_view(action):
            click(f'a[href$="?tutorial={action}"]')
            click(f'label:has(input[value="{view}"])')
            click('#viewForm button[type=submit]')

        page.goto(urljoin(BASE,'developer/tutorial/basic/'))
        expect(page).to_have_url(urljoin(BASE,'settings/'))
        click('#launchDeveloper')
        page.fill('#developerCode','DMTEST')
        click('#developerAccessForm [type=submit]')
        expect(page.locator('#home')).to_be_visible()
        page.evaluate('''()=>{const defaults=DefaultConfig.economy;const config=structuredClone(defaults);
            config.initialCash=123;DeveloperMode.save(config,defaults)}''')
        click('#home a[href="./guide/"]')
        click('a[href="../tutorial/"]')
        click('a[href="basic/"]')
        open_view('new')
        expect(page.locator('#play')).to_have_attribute('data-view',view)
        click('#confirmReport')
        step(1)
        assert page.evaluate('Config===DefaultConfig && developer(Game,1).cash===1300')
        assert page.locator('.tutorial-covered').count()==8
        assert page.locator('[data-tile]').count()==1
        if view!='portrait':
            assert page.locator('.landscape-right #tutorialPanel').count()==1
            buttons=page.locator('.access button').evaluate_all(
                'buttons=>buttons.map(el=>[el.offsetLeft,el.offsetTop])')
            assert len({position[0] for position in buttons})==2 and len({position[1] for position in buttons})==2
        click('#tutorialConcept')
        concept=page.locator('#tutorialConceptDialog')
        expect(concept).to_be_visible()
        assert concept.bounding_box()['width']<=400
        assert concept.bounding_box()['height']<=height*.8+1
        assert concept.evaluate('el=>getComputedStyle(el).overflowY')=='auto'
        assert concept.locator('button').bounding_box()['height']>=44
        assert page.locator('#tutorialHeading').evaluate('el=>getComputedStyle(el).fontSize')=='17px'
        assert page.locator('#tutorialInstruction').evaluate('el=>getComputedStyle(el).fontSize')=='14px'
        click('#tutorialConceptDialog button')
        click('#tutorialNext')
        step(2)
        expect(page.locator('#tutorialTarget')).to_contain_text('5번')
        expect(page.locator('.tile[data-lesson-target] .lesson-tile-marker')).to_be_visible()
        click('#tutorialTarget')
        expect(page.locator('[data-tile="4"]')).to_be_focused()
        step(2)
        click('[data-tile="4"]')
        step(3)
        expect(page.locator('#deed')).to_contain_text('300 G')
        click('[data-quick-action="buy"]')
        click('[data-quick-cancel]')
        step(3)
        page.evaluate('developer(Game,1).cash=0;renderPlay()')
        click('[data-quick-action="buy"]')
        expect(page.locator('[data-quick-confirm]')).to_be_disabled()
        step(3)
        click('[data-quick-cancel]')
        page.evaluate('developer(Game,1).cash=1300;renderPlay()')
        click('[data-quick-action="buy"]')
        click('[data-quick-confirm]')
        step(4)
        assert page.evaluate('Game.board[4].owner===1 && developer(Game,1).cash===1000')
        click('#tutorialLeave')
        expect(page).to_have_url(urljoin(BASE,'developer/tutorial/basic/'))
        open_view('resume')
        step(4)
        assert page.evaluate("Game.journal.filter(entry=>entry.category==='land_purchase').length===1")
        click('#tutorialNext')
        step(5)
        click('#endTurn')
        expect(page.locator('#turnReview:modal')).to_be_visible()
        assert not page.locator('#tutorialConceptDialog').evaluate('el=>el.open')
        click('[data-review="status"]')
        click('#confirmEnd')
        expect(page.locator('#report')).to_be_visible()
        assert page.evaluate('Game.turn===2 && !Game.currentTurn.planUsed && Game.board.every((p,i)=>i===4 || p.owner===0)')
        page.reload()
        expect(page.locator('#report')).to_be_visible()
        click('#confirmReport')
        step(6)
        click('[data-tile="4"]')
        click('#actionBody [data-property-action="build"]')
        click('#cancelProperty')
        step(6)
        click('#actionBody [data-property-action="build"]')
        click('#confirmProperty')
        step(7)
        if mobile:
            position=page.evaluate('JSON.stringify(Game)')
            page.set_viewport_size({'width':height,'height':width})
            expect(page.locator('#play')).to_have_attribute('data-view','landscape' if view=='portrait' else 'portrait')
            step(7)
            assert page.evaluate('JSON.stringify(Game)')==position
        expect(page.locator('#deed')).to_contain_text('일반')
        click('#tutorialNext')
        expect(page.locator('#tutorialHeading')).to_have_text('CH01 학습 완료')
        expect(page.locator('#tutorialSegments [data-state="complete"]')).to_have_count(7)
        expect(page.locator('#tutorialSegments [aria-current="step"]')).to_have_count(0)
        expect(page.locator('#tutorialInstruction')).to_contain_text('CH02는 준비 중')
        assert page.evaluate("""Game.journal.filter(entry=>entry.category==='building_construction').length===1 &&
             Game.journal.filter(entry=>entry.actor===1 && entry.category==='initial_investment').length===1 &&
             Tutorial.completed() && DeveloperMode.load(DefaultConfig.economy).economy.initialCash===123""")
        page.reload()
        expect(page.locator('#tutorialHeading')).to_have_text('CH01 학습 완료')
        assert page.evaluate("Game.journal.filter(entry=>entry.category==='building_construction').length===1")
        click('#tutorialRestart')
        click('#viewForm button[type=submit]')
        step(1)
        assert page.evaluate('Tutorial.completed() && Game.board.every(p=>p.owner===0)')
        page.goto(urljoin(BASE,'game/'))
        expect(page.locator('#tutorialPanel')).to_be_hidden()
        assert page.evaluate('Config===DefaultConfig && Game.board.every(p=>p.owner===0)')
        assert not errors, errors
        print(f'{view}: seven CH01 steps, checkpoint, economy, display, isolation and restart pass',flush=True)
        page.close()
