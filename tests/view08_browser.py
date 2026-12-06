import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')
MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
SIZES = [(667,375,True), (740,360,True), (844,390,True), (932,430,True), (1024,600,False)]


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width, height, mobile in SIZES:
        viewport = {'width':width, 'height':height}
        options = {'user_agent':MOBILE_UA} if mobile else {}
        page = browser.new_page(viewport=viewport, is_mobile=mobile, has_touch=mobile,
                                reduced_motion='reduce', **options)
        page.set_default_timeout(9000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def click(selector):
            target = page.locator(selector)
            target.tap() if mobile else target.click()

        def bounds(selector):
            return page.locator(selector).bounding_box()

        def state():
            return page.evaluate('JSON.stringify({Game,UIState,Config})')

        def check_board():
            board = bounds('#board')
            fast = bounds('#quickActions')
            left = bounds('.landscape-left')
            right = bounds('.landscape-right')
            assert left['x']+left['width'] <= board['x']
            assert board['x']+board['width'] <= right['x']+.1
            assert 0 < board['width'] <= 320 and abs(board['height']-board['width']*326/320) < .2, board
            assert board['y'] >= fast['y']+fast['height']-.1, (board,fast)
            if board['y']+board['height'] > height+.1:
                # LTB-2 and an expanded quick confirmation can exceed a short viewport.
                wrap = page.locator('.boardwrap')
                before = wrap.evaluate('element=>element.scrollTop')
                wrap.evaluate('element=>element.scrollTop=element.scrollHeight')
                scrolled = bounds('#board')
                assert scrolled['y']+scrolled['height'] <= height+.1, (width,height,scrolled)
                wrap.evaluate('(element, value)=>element.scrollTop=value', before)
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth')

        page.goto(urljoin(BASE,'settings/'))
        click('#launchDeveloper')
        page.fill('#developerCode','DMTEST')
        click('#developerAccessForm [type=submit]')
        click('#startTest')
        click('label:has(input[value="landscape"])')
        click('#viewForm button[type=submit]')
        expect(page.locator('#play')).to_have_attribute('data-view','landscape')
        expect(page.locator('.top #developerGameBadge')).to_be_visible()
        click('#confirmReport')
        check_board()
        click('[data-tile="0"]')
        click('[data-quick-action="buy"]')
        expect(page.locator('#quickActions legend')).to_contain_text('1번')
        check_board()
        click('[data-quick-confirm]')
        assert page.evaluate('Game.board[0].owner===1 && Game.currentTurn.planUsed')
        expect(page.locator('#plan')).to_be_disabled()

        # Include every property category and a two-building maintenance batch.
        page.evaluate('''()=>{
          const own={owner:1,type:0,status:'B',landBasis:250,constructionBasis:300};
          Game.board[1]=own;
          Game.board[3]={...own,type:1,status:'C'};
          Game.board[4]={...own,owner:2,sale:{price:450}};
          renderPlay();
        }''')
        for index, text in [(0,'미개발 토지'),(1,'일반'),(3,'업무'),(4,'라이벌')]:
            click(f'[data-tile="{index}"]')
            expect(page.locator('#deed')).to_contain_text(text)
            assert bounds('#deed')['height']>=160

        for system,tab in [('ledger','[data-ac="2"]'),('invest','[data-iv="1"]'),('trade',None)]:
            economy=page.evaluate('JSON.stringify(Game)')
            click(f'[data-system="{system}"]')
            expect(page.locator('#drawer')).to_be_visible()
            assert bounds('#drawer')['x']>width/3
            if tab:
                click(tab)
                expect(page.locator(tab)).to_have_attribute('aria-pressed','true')
            if system=='invest' and mobile:
                saved=state()
                page.set_viewport_size({'width':height,'height':width})
                expect(page.locator('#play')).to_have_attribute('data-view','portrait')
                expect(page.locator('[data-iv="1"]')).to_have_attribute('aria-pressed','true')
                assert state()==saved
                page.set_viewport_size(viewport)
                expect(page.locator('#play')).to_have_attribute('data-view','landscape')
                assert state()==saved
            assert page.evaluate('JSON.stringify(Game)')==economy
        click('[data-system="status"]')
        expect(page.locator('#drawer')).to_be_hidden()
        expect(page.locator('#managementPanel')).to_be_visible()
        assert bounds('#managementPanel')['x'] >= bounds('#board')['x']+bounds('#board')['width']-.1
        click('[data-management-mode="multi"]')
        click('[data-tile="1"]')
        click('[data-tile="3"]')
        expect(page.locator('#targetCount')).to_have_text('2 / 2개')
        if mobile:
            saved=state()
            page.set_viewport_size({'width':height,'height':width})
            expect(page.locator('#play')).to_have_attribute('data-view','portrait')
            assert page.locator('#managementPanel + .access').count()==1
            page.set_viewport_size(viewport)
            expect(page.locator('#play')).to_have_attribute('data-view','landscape')
            assert state()==saved
        click('[data-management="preview"]')
        expect(page.locator('#maintenanceTotal')).to_have_text('35 G')
        click('#executeMaintenance')
        expect(page.locator('#targetCount')).to_have_text('0 / 0개')
        assert page.evaluate('[1,3].every(index=>Game.board[index].maintainedThisTurn)')
        click('[data-management="close"]')
        click('[data-tile="1"]')
        click('[data-quick-action="convert"]')
        page.select_option('[data-quick-type]','2')
        assert page.locator('[data-quick-type]').input_value()=='2'
        check_board()
        if mobile:
            saved=state()
            page.set_viewport_size({'width':height,'height':width})
            expect(page.locator('#play')).to_have_attribute('data-view','portrait')
            expect(page.locator('[data-quick-type]')).to_have_value('2')
            page.set_viewport_size(viewport)
            expect(page.locator('#play')).to_have_attribute('data-view','landscape')
            assert state()==saved
        else:
            page.set_viewport_size({'width':900,'height':650})
            expect(page.locator('#play')).to_have_attribute('data-view','landscape')
            page.set_viewport_size(viewport)
        click('[data-quick-cancel]')
        click('#endTurn')
        click('[data-review="status"]')
        assert page.locator('#reviewContent #managementPanel').count()==1
        if mobile:
            saved=state()
            page.set_viewport_size({'width':height,'height':width})
            expect(page.locator('#play')).to_have_attribute('data-view','portrait')
            assert page.locator('#reviewContent #managementPanel').count()==1
            page.set_viewport_size(viewport)
            expect(page.locator('#play')).to_have_attribute('data-view','landscape')
            assert state()==saved
        click('#confirmEnd')
        expect(page.locator('#report')).to_be_visible()
        assert page.evaluate('Game.turn===2 && Game.audit.length===1')
        click('#confirmReport')
        page.evaluate('Game.result={winner:1,reason:"테스트 종료"};renderPlay()')
        click('#outcome a.primary')
        expect(page).to_have_url(urljoin(BASE,'developer/view/'))
        assert not errors,errors
        print(f'{width}x{height}: ML-1 board, LS-2 panels, maintenance, state and AI pass',flush=True)
        page.close()
