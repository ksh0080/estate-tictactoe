import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')
VIEWPORTS = [(1024,768),(1280,720),(1366,768),(1920,1080),(2560,1440)]
MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'


def launch(page, mobile=False):
    def click(selector):
        target = page.locator(selector)
        target.tap() if mobile else target.click()
    page.goto(urljoin(BASE,'settings/'))
    click('#launchDeveloper')
    page.fill('#developerCode','DMTEST')
    click('#developerAccessForm [type=submit]')
    click('#startTest')
    click('label:has(input[value="desktop"])')
    click('#viewForm button[type=submit]')
    expect(page.locator('#play')).to_have_attribute('data-view','desktop')
    return click


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width,height in VIEWPORTS:
        page = browser.new_page(viewport={'width':width,'height':height})
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        click = launch(page)
        docked = width>=1120
        expect(page.locator('#play')).to_have_attribute('data-dock',str(docked).lower())
        click('#confirmReport')
        board = page.locator('#board')
        board_box = board.bounding_box()
        assert 320 < board_box['width'] <= 640 and abs(board_box['height']-board_box['width']*326/320)<.2
        if width>=1920:
            assert board_box['width']==640
        assert page.locator('#play').bounding_box()['width']<=1440
        assert page.locator('.landscape-left .access').count()==1
        assert page.locator('#quickActions').bounding_box()['y'] < board_box['y']
        assert page.locator('.landscape-right .actions').bounding_box()['y'] < page.locator('#deed').bounding_box()['y']
        deed_height = page.locator('#deed').bounding_box()['height']
        assert deed_height>=160
        tile = page.locator('[data-tile="0"]')
        before_hover = page.evaluate('JSON.stringify({Game,UIState})')
        tile.hover()
        assert page.evaluate('JSON.stringify({Game,UIState})')==before_hover
        assert tile.locator('.hit').evaluate('element=>getComputedStyle(element).fill')!='rgba(0, 0, 0, 0)'
        page.keyboard.press('Tab')
        tile.focus()
        assert tile.locator('.tile-focus').evaluate('element=>getComputedStyle(element).stroke')=='rgb(36, 76, 134)'
        click('[data-tile="0"]')
        expect(tile.locator('[stroke="#E9C45F"]')).to_have_count(1)
        assert page.locator('#deed').bounding_box()['height']>=160
        assert board.bounding_box()==board_box
        click('[data-quick-action="buy"]')
        pending_board_box = board.bounding_box()
        pending = page.evaluate('JSON.stringify(UIState.quickAction)')
        original_game = page.evaluate('JSON.stringify(Game)')
        for system, tab in [('ledger','[data-ac="2"]'),('invest','[data-iv="1"]'),('trade',None)]:
            click(f'[data-system="{system}"]')
            expect(page.locator('#drawer')).to_be_visible()
            assert page.locator('.landscape-right > #drawer').count()==int(docked)
            if docked:
                expect(page.locator('#deed')).to_be_hidden()
                assert board.bounding_box()['x']==pending_board_box['x']
                assert page.locator('#drawer').bounding_box()['x']>=board.bounding_box()['x']+board.bounding_box()['width']
                expect(page.locator('#drawerBackdrop')).to_be_hidden()
            else:
                expect(page.locator('#deed')).to_be_visible()
                if tab:
                    assert abs(page.locator('#drawer').bounding_box()['x']+page.locator('#drawer').bounding_box()['width']/2-width/2)<1
                    expect(page.locator('#drawerBackdrop')).to_be_visible()
            if tab:
                assert board.evaluate('element=>Boolean(element.closest("[inert]"))')
                click(tab)
                expect(page.locator(tab)).to_have_attribute('aria-pressed','true')
            assert page.evaluate('JSON.stringify(UIState.quickAction)')==pending
            assert page.evaluate('JSON.stringify(Game)')==original_game
            if width==1280 and system=='invest':
                page.set_viewport_size({'width':1000,'height':650})
                expect(page.locator('#play')).to_have_attribute('data-view','desktop')
                expect(page.locator('#play')).to_have_attribute('data-dock','false')
                expect(page.locator('[data-iv="1"]')).to_have_attribute('aria-pressed','true')
                page.set_viewport_size({'width':width,'height':height})
                expect(page.locator('#play')).to_have_attribute('data-dock','true')
                expect(page.locator('[data-iv="1"]')).to_have_attribute('aria-pressed','true')
        click('#drawerLegacyClose')
        expect(page.locator('#deed')).to_be_visible()
        expect(page.locator('#plan')).to_have_attribute('aria-expanded','true')
        expect(page.locator('#quickActions legend')).to_contain_text('1번')
        click('[data-quick-confirm]')
        expect(page.locator('#plan')).to_be_disabled()
        assert page.evaluate('Game.board[0].owner===1')
        page.evaluate('''()=>{
          const building={owner:1,type:0,status:'B',landBasis:250,constructionBasis:300};
          Game.board[1]=building;Game.board[3]={...building,status:'C'};
          renderPlay();
        }''')
        click('[data-system="status"]')
        expect(page.locator('#managementPanel')).to_be_visible()
        if docked:
            expect(page.locator('#deed')).to_be_hidden()
        else:
            expect(page.locator('#deed')).to_be_visible()
            assert page.locator('#managementPanel').bounding_box()['y'] >= board.bounding_box()['y']+board.bounding_box()['height']
        click('[data-management-mode="multi"]')
        click('[data-tile="1"]')
        click('[data-tile="3"]')
        expect(page.locator('#targetCount')).to_have_text('2 / 2개')
        click('[data-management="preview"]')
        expect(page.locator('#maintenanceTotal')).to_have_text('35 G')
        click('#executeMaintenance')
        assert page.evaluate('[1,3].every(index=>Game.board[index].maintainedThisTurn)')
        click('[data-management="close"]')
        expect(page.locator('#deed')).to_be_visible()
        click('#endTurn')
        click('[data-review="status"]')
        assert page.locator('#reviewContent #managementPanel').count()==1
        click('#confirmEnd')
        expect(page.locator('#report')).to_be_visible()
        assert page.evaluate('Game.turn===2 && Game.audit.length===1')
        if width==1920:
            session=page.context.new_cdp_session(page)
            session.send('Emulation.setDeviceMetricsOverride',{'width':960,'height':540,'deviceScaleFactor':2,'mobile':False})
            expect(page.locator('#play')).to_have_attribute('data-dock','false')
            assert board.bounding_box()['width'] < 640
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert not errors, errors
        print(f'{width}x{height}: PC-1, PS-3a, fallback, inputs, maintenance and AI pass',flush=True)
        page.close()

    mobile = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, user_agent=MOBILE_UA)
    click = launch(mobile,True)
    click('#confirmReport')
    click('[data-tile="0"]')
    click('[data-quick-action="buy"]')
    click('[data-system="invest"]')
    click('[data-iv="1"]')
    snapshot = mobile.evaluate('JSON.stringify({Game,UIState,Config})')
    mobile.set_viewport_size({'width':844,'height':390})
    expect(mobile.locator('#play')).to_have_attribute('data-view','landscape')
    expect(mobile.locator('[data-iv="1"]')).to_have_attribute('aria-pressed','true')
    assert mobile.evaluate('JSON.stringify({Game,UIState,Config})')==snapshot
    mobile.set_viewport_size({'width':390,'height':844})
    expect(mobile.locator('#play')).to_have_attribute('data-view','portrait')
    expect(mobile.locator('[data-iv="1"]')).to_have_attribute('aria-pressed','true')
    assert mobile.evaluate('JSON.stringify({Game,UIState,Config})')==snapshot
    click('#drawerClose')
    expect(mobile.locator('#quickActions legend')).to_contain_text('1번')
    print('Mobile desktop selection, document, snapshot and pending action survive rotation',flush=True)
