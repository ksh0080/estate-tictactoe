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

        def verify_deed_confirmation(index):
            next_button=page.locator('#tutorialNext')
            expect(next_button).to_have_text('확인 및 다음 단계')
            expect(next_button).to_be_enabled()
            expect(page.locator('#deed')).to_have_attribute('data-lesson-target','')
            expect(page.locator('#tutorialTarget')).to_be_hidden()
            click('#clearProperty')
            expect(next_button).to_be_disabled()
            expect(page.locator('#tutorialInstruction')).to_contain_text(f'{index+1}번 부동산 타일을 선택')
            expect(page.locator('#tutorialTarget')).to_be_visible()
            click(f'[data-tile="{index}"]')
            expect(next_button).to_be_enabled()
            expect(page.locator('#tutorialTarget')).to_be_hidden()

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
        expect(page.locator('#tutorialNext')).to_be_hidden()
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
        verify_deed_confirmation(4)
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
        expect(page.locator('#tutorialNext')).to_be_hidden()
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
        verify_deed_confirmation(4)
        click('#tutorialNext')
        expect(page.locator('#tutorialHeading')).to_have_text('CH01 학습 완료')
        expect(page.locator('#tutorialSegments [data-state="complete"]')).to_have_count(7)
        expect(page.locator('#tutorialSegments [aria-current="step"]')).to_have_count(0)
        expect(page.locator('#tutorialContinue')).to_have_text('CH02 이어서 시작')
        assert page.evaluate("""Game.journal.filter(entry=>entry.category==='building_construction').length===1 &&
             Game.journal.filter(entry=>entry.actor===1 && entry.category==='initial_investment').length===1 &&
             Tutorial.completed() && DeveloperMode.load(DefaultConfig.economy).economy.initialCash===123""")
        page.evaluate("""()=>{
            const key='estate-tictactoe.developer.tutorial.ch01';
            const saved=JSON.parse(localStorage.getItem(key));
            saved.schemaVersion=1;
            saved.contentVersion='ch01-1';
            delete saved.chapter;
            delete saved.history;
            localStorage.setItem(key, JSON.stringify(saved));
            localStorage.setItem('estate-tictactoe.developer.tutorial.completed',JSON.stringify(['CH01']));
        }""")
        page.reload()
        expect(page.locator('#tutorialHeading')).to_have_text('CH01 학습 완료')
        assert page.evaluate("Game.journal.filter(entry=>entry.category==='building_construction').length===1")
        def current(id):
            expect(page.locator('#tutorialProgress')).to_contain_text(id)

        def end_turn():
            click('#endTurn')
            click('[data-review="status"]')
            click('#confirmEnd')
            expect(page.locator('#report')).to_be_visible()

        def maintain():
            if page.evaluate('UIState.selected') is None:
                click('[data-tile="4"]')
            click('[data-quick-action="maintain"]')
            click('[data-quick-confirm]')
            expect(page.locator('#tutorialNext')).to_have_text('결과 확인')

        before = page.evaluate('JSON.stringify(Game)')
        click('#tutorialContinue')
        current('02-01')
        assert page.evaluate('JSON.stringify(Game)') == before
        end_turn()
        current('02-02')
        expect(page.locator('#confirmReport')).to_be_disabled()
        click('[data-report="income"]')
        page.reload()
        expect(page.locator('[data-report="income"]')).to_have_attribute('aria-pressed','true')
        expect(page.locator('#confirmReport')).to_be_disabled()
        click('[data-report="investment"]')
        click('#confirmReport')
        current('02-02')
        expect(page.locator('#tutorialNext')).to_have_text('확인 및 다음 단계')
        click('#tutorialNext')
        current('02-03')
        click('[data-tile="4"]')
        verify_deed_confirmation(4)
        expect(page.locator('#tutorialDetail')).to_contain_text('미이행')
        click('#tutorialNext')
        current('02-04')
        expect(page.locator('#tutorialNext')).to_be_hidden()
        maintain()
        pending = page.evaluate('JSON.stringify(Game)')
        page.reload()
        assert page.evaluate('JSON.stringify(Game)') == pending
        click('#tutorialNext')
        current('02-05')
        end_turn()
        current('02-05')
        click('#confirmReport')
        end_turn()
        current('02-06')
        click('#confirmReport')
        comparison = page.evaluate('JSON.stringify(Game)')
        for id in ['02-06','02-07']:
            current(id)
            expect(page.locator('#tutorialNext')).to_be_disabled()
            click('#tutorialConcept')
            expect(page.locator('#tutorialConceptText')).to_contain_text('운영')
            click('#tutorialConceptDialog button')
            click('#tutorialNext')
        assert page.evaluate('JSON.stringify(Game)') == comparison
        current('02-08')
        assert page.evaluate("Game.board[4].status!=='A'")
        maintain()
        page.evaluate("""()=>{
            window.originalSetItem=Storage.prototype.setItem;
            Storage.prototype.setItem=function(key,value) {
                if (key==='estate-tictactoe.developer.tutorial.ch01') throw Error('test storage failure');
                window.originalSetItem.call(this,key,value);
            };
        }""")
        click('#tutorialNext')
        expect(page.locator('#tutorialSaveStatus')).to_contain_text('학습 저장 실패')
        expect(page.locator('#tutorialContinue')).to_be_hidden()
        assert not page.evaluate("Tutorial.completed('CH02')")
        page.evaluate('()=>{Storage.prototype.setItem=window.originalSetItem;}')
        click('#tutorialRetrySave')
        expect(page.locator('#tutorialHeading')).to_have_text('CH02 학습 완료')
        before = page.evaluate('JSON.stringify(Game)')
        click('#tutorialContinue')
        current('03-01')
        assert page.evaluate('JSON.stringify(Game)') == before
        expect(page.locator('#tutorialDetail')).to_contain_text('장부 #')
        click('#tutorialNext')
        current('03-02')
        click('[data-system="invest"]')
        current('03-03')
        click('[data-iv="2"]')
        page.reload()
        expect(page.locator('[data-iv="2"]')).to_have_attribute('aria-pressed','true')
        click('#drawerClose')
        expect(page.locator('#tutorialDetail')).to_contain_text('실제 지급액')
        click('#tutorialNext')
        current('03-04')
        click('[data-system="ledger"]')
        current('03-05')
        click('[data-ac="5"]')
        expect(page.locator('#drawerBody')).to_contain_text('유지보수 비용')
        click('#drawerClose')
        current('03-06')
        expect(page.locator('#tutorialDetail')).to_contain_text('공사원가')
        click('#tutorialNext')
        current('03-07')
        click('#tutorialConcept')
        expect(page.locator('#tutorialConceptText')).to_contain_text('운영수익')
        click('#tutorialConceptDialog button')
        click('#tutorialNext')
        expect(page.locator('#tutorialInstruction')).to_contain_text('A구간 완료')
        assert page.evaluate("Tutorial.completed('CH03') && Tutorial.completed('A')")
        if os.environ.get('ESTATE_TUTORIAL_B'):
            if mobile:
                page.set_viewport_size({'width':width,'height':height})
                expect(page.locator('#play')).to_have_attribute('data-view',view)
            a_state = page.evaluate('JSON.stringify(Game)')
            click('#tutorialContinue')
            expect(page.locator('#tutorialTransition')).to_be_visible()
            click('#tutorialTransition button[value="cancel"]')
            assert page.evaluate('JSON.stringify(Game)') == a_state
            click('#tutorialContinue')
            click('#tutorialTransition button[value="start"]')
            current('04-01')
            expect(page.locator('#report')).to_be_visible()
            entry = page.evaluate('JSON.stringify(Game)')
            page.reload()
            assert page.evaluate('JSON.stringify(Game)') == entry
            assert page.locator('[data-tile]').count()==5
            assert page.evaluate("Game.turn===1 && Game.board[1].owner===1 && Game.board[1].type===undefined && !Game.result")
            click('#confirmReport')
            click('#tutorialNext')
            current('04-02')
            click('[data-tile="3"]')
            click('[data-tile="7"]')
            current('04-02')
            click('[data-tile="4"]')
            current('04-03')
            click('[data-tile="5"]')
            click('[data-quick-action="buy"]')
            expect(page.locator('[data-quick-confirm]')).to_be_disabled()
            click('[data-quick-cancel]')
            click('[data-tile="7"]')
            click('[data-quick-action="buy"]')
            click('[data-quick-confirm]')

            def result_checkpoint():
                state=page.evaluate('JSON.stringify(Game)')
                page.reload()
                assert page.evaluate('JSON.stringify(Game)')==state
                expect(page.locator('#tutorialNext')).to_have_text('결과 확인')
                click('#tutorialNext')

            result_checkpoint()
            current('04-04')
            if view=='portrait':
                click('#tutorialRestart')
                click('#viewForm button[type=submit]')
                current('04-01')
                assert page.evaluate('JSON.stringify(Game)')==entry
                click('#confirmReport')
                click('#tutorialNext')
                click('[data-tile="4"]')
                click('[data-tile="7"]')
                click('[data-quick-action="buy"]')
                click('[data-quick-confirm]')
                click('#tutorialNext')
            end_turn()
            click('#confirmReport')
            click('[data-tile="7"]')
            click('[data-quick-action="build"]')
            click('[data-quick-confirm]')
            result_checkpoint()
            assert page.evaluate('!Game.result && Game.board.filter(p=>p.type===0).length===3')
            current('04-05')
            click('[data-tile="1"]')
            click('#manage')
            click('[data-property-action="sell"]')
            click('#confirmProperty')
            result_checkpoint()
            assert page.evaluate('Game.board[1].owner===0')
            current('04-06')
            click('[data-system="status"]')
            current('04-07')
            expect(page.locator('[data-management="preview"]')).to_be_disabled()
            if view=='landscape':
                click('[data-management-mode="multi"]')
                click('[data-management="all"]')
            else:
                click('[data-management-mode="all"]')
            click('[data-management="preview"]')
            click('#executeMaintenance')
            result_checkpoint()
            current('04-08')
            if not page.locator('#managementPanel').is_visible():
                click('[data-system="status"]')
            expect(page.locator('#managementPanel')).to_contain_text('완료 3')
            click('[data-management="close"]')
            click('#tutorialNext')
            b_state=page.evaluate('JSON.stringify(Game)')
            click('#tutorialContinue')
            current('05-01')
            assert page.locator('[data-tile]').count()==9
            assert page.evaluate('JSON.stringify(Game)')==b_state
            click('#tutorialConcept')
            click('#tutorialConceptDialog button')
            click('#tutorialNext')
            current('05-02')
            for index, building_type in [(3,1),(4,2),(7,3)]:
                click(f'[data-tile="{index}"]')
                click('[data-quick-action="convert"]')
                page.locator('[data-quick-type]').select_option(str(building_type))
                click('[data-quick-confirm]')
                result_checkpoint()
                assert page.evaluate(f'Game.board[{index}].type==={building_type} && developer(Game).work===0')
                end_turn()
                click('#confirmReport')
            current('05-03')
            click('[data-tile="7"]')
            verify_deed_confirmation(7)
            expect(page.locator('#tutorialDetail')).to_contain_text('최대')
            click('#tutorialNext')
            current('05-04')
            click('[data-tile="3"]')
            expect(page.locator('#tutorialNext')).to_be_disabled()
            expect(page.locator('#showInfluence')).to_have_attribute('data-lesson-target','')
            click('#showInfluence')
            expect(page.locator('#tutorialTarget')).to_be_hidden()
            expect(page.locator('#tutorialDetail')).to_contain_text('입주민')
            click('#tutorialNext')
            current('05-05')
            click('[data-tile="4"]')
            verify_deed_confirmation(4)
            expect(page.locator('#tutorialDetail')).to_contain_text('유효 수요')
            click('#tutorialNext')
            current('05-06')
            comparison=page.evaluate('JSON.stringify(Game)')
            click('#tutorialConcept')
            for key in ['adjacent','diagonal','straight','corner','offset']:
                page.locator('#tutorialDistance select').select_option(key)
                expect(page.locator('#tutorialDistance output')).to_contain_text('영향')
            page.reload()
            expect(page.locator('#tutorialDistance select')).to_have_value('offset')
            click('#tutorialConceptDialog button')
            click('#tutorialNext')
            assert page.evaluate('JSON.stringify(Game)')==comparison
            current('05-07')
            remodel_index={'portrait':3,'landscape':4,'desktop':7}[view]
            click(f'[data-tile="{remodel_index}"]')
            click('[data-quick-action="remodel"]')
            click('[data-quick-confirm]')
            result_checkpoint()
            current('05-08')
            expect(page.locator('#tutorialDetail')).to_contain_text('작업 재화 0')
            click('#tutorialNext')
            current('05-09')
            click('[data-system="status"]')
            click('[data-management-mode="all"]')
            click('[data-management="preview"]')
            click('#executeMaintenance')
            click('[data-management="close"]')
            end_turn()
            effect_state=page.evaluate('JSON.stringify(Game)')
            page.reload()
            assert page.evaluate('JSON.stringify(Game)')==effect_state
            expect(page.locator('#confirmReport')).to_be_disabled()
            click('[data-report="income"]')
            expect(page.locator('#reportBody')).to_contain_text('강화 전 기준')
            click('#confirmReport')
            expect(page.locator('#tutorialInstruction')).to_contain_text('B구간 완료')
            assert page.evaluate("Tutorial.completed('A') && Tutorial.completed('B') && !Game.result")
            click('#tutorialRestart')
            click('#viewForm button[type=submit]')
            current('05-01')
            assert page.evaluate('JSON.stringify(Game)')==b_state
            click('#tutorialLeave')
            open_view('new')
            step(1)
            assert page.evaluate("Tutorial.completed('B') && Game.board.every(p=>p.owner===0)")
            assert not errors, errors
            print(f'{view}: 39 stages, real section B engine actions and checkpoints pass',flush=True)
            page.close()
            continue
        click('#tutorialRestart')
        click('#viewForm button[type=submit]')
        current('03-01')
        assert page.evaluate('JSON.stringify(Game)') == before
        click('#tutorialLeave')
        open_view('new')
        step(1)
        assert page.evaluate('Tutorial.completed() && Game.board.every(p=>p.owner===0)')
        page.goto(urljoin(BASE,'game/'))
        expect(page.locator('#tutorialPanel')).to_be_hidden()
        assert page.evaluate('Config===DefaultConfig && Game.board.every(p=>p.owner===0)')
        assert not errors, errors
        print(f'{view}: 22 CH01–03 steps, checkpoint, economy, display, isolation and restart pass',flush=True)
        page.close()
