from gp7_controls import expand_action
import os
from urllib.parse import parse_qs, urljoin, urlparse

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')
MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
SIZES = [(320,844,True), (360,844,True), (390,844,True), (430,844,True),
         (844,390,True), (1280,720,False), (1920,1080,False)]


def saves(page):
    return page.evaluate("Object.keys(sessionStorage).filter(key=>key.startsWith('estate-tictactoe.developer.game.')).sort()")


def boot(page, selected=None):
    page.locator('#startTest').click()
    expect(page).to_have_url(urljoin(BASE,'developer/view/'))
    if selected:
        page.locator(f'label:has(input[value="{selected}"])').click()
    page.locator('#viewForm button[type=submit]').click()
    expect(page.locator('#developerGameBadge')).to_be_visible()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width, height, mobile in SIZES:
        viewport = {'width':width, 'height':height}
        options = {'user_agent':MOBILE_UA} if mobile else {}
        page = browser.new_page(viewport=viewport, is_mobile=mobile, has_touch=mobile, **options)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def click(selector):
            control = page.locator(selector)
            control.tap() if mobile else control.click()

        def fits():
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth')

        page.goto(urljoin(BASE,'developer/view/'))
        expect(page).to_have_url(urljoin(BASE,'settings/'))
        page.goto(urljoin(BASE,'game/?view=desktop&developer=123'))
        inferred = ('portrait' if height > width else 'landscape') if mobile else 'desktop'
        expect(page.locator('#developerGameBadge')).to_be_hidden()
        expect(page.locator('#play')).to_have_attribute('data-view', inferred)
        assert page.locator('.boardwrap + #deed' if inferred=='portrait' else '.landscape-right > #deed').count() == 1
        assert page.evaluate('Config===DefaultConfig')
        page.goto(urljoin(BASE,'settings/'))
        click('#launchDeveloper')
        page.fill('#developerCode','DMTEST')
        click('#developerAccessForm [type=submit]')
        expect(page.locator('#startTest')).to_be_visible()
        initial_saves = saves(page)
        click('#startTest')
        expect(page).to_have_url(urljoin(BASE,'developer/view/'))
        expected = ('portrait' if width < height else 'landscape') if mobile else 'desktop'
        expect(page.locator(f'[name=view][value={expected}]')).to_be_checked()
        cards = page.locator('.view-card').evaluate_all('elements=>elements.map(e=>({x:e.offsetLeft,w:e.offsetWidth,h:e.offsetHeight}))')
        assert len({(card['w'],card['h']) for card in cards}) == 1
        positions = page.locator('.view-card').evaluate_all('elements=>elements.map(e=>e.getBoundingClientRect().top)')
        assert len(set(positions)) == (3 if width<=460 else 1)
        fits()

        for view in ['portrait','landscape','desktop']:
            click(f'label:has(input[value="{view}"])')
            expect(page.locator(f'[name=view][value="{view}"]')).to_be_checked()
            assert page.locator(f'label:has(input[value="{view}"]) .view-card').evaluate(
                'e=>getComputedStyle(e).borderTopColor') == 'rgb(65, 99, 77)'
        page.keyboard.press('Tab')
        # Native radio keyboard interaction updates the selected checked state.
        page.locator('[name=view][value=desktop]').focus()
        page.keyboard.press('ArrowLeft')
        expect(page.locator('[name=view][value=landscape]')).to_be_checked()
        click('.view-controls a')
        expect(page).to_have_url(urljoin(BASE,'developer/'))
        assert saves(page) == initial_saves
        click('#openBalance')
        page.fill('[id="balance-initialCash"]','1500')
        click('#balanceForm button[type=submit]')
        expect(page.locator('#balanceMessage')).to_contain_text('저장했습니다')
        click('#backToDeveloper')

        selected = 'desktop' if width == 390 or not mobile else expected
        boot(page, selected)
        launched = page.url
        query = parse_qs(urlparse(launched).query)
        assert query['view'] == [selected] and len(saves(page)) == len(initial_saves)+1
        expect(page.locator('#play')).to_have_attribute('data-view',selected)
        assert page.evaluate('developer(Game,1).cash===1800')
        if selected in ('landscape','desktop'):
            assert page.locator('.landscape-left .player, .landscape-right #deed').count() == 2
        else:
            assert page.evaluate('''() => {
              const ids=['.top','.rival','#turn','.turn-buttons','.actions','#quickActions','#board','.player','.access','#gameVersion'];
              return ids.map(selector=>document.querySelector(selector).getBoundingClientRect().top)
                .every((top,i,all)=>i===0 || top>=all[i-1]);
            }''')
        if selected == 'portrait':
            expect(page.locator('#deed')).to_be_hidden()
        else:
            assert page.locator('#deed').bounding_box()['height'] >= 160
        assert page.locator('#board').bounding_box()['width'] <= (640 if selected=='desktop' else 320)
        click('#confirmReport')
        # Selection changes the contents in place without resizing the reserved deed.
        board_y = page.locator('#board').evaluate('board=>board.getBoundingClientRect().top+scrollY')
        click('[data-tile="0"]')
        expect(page.locator('#deed')).to_be_visible()
        if selected != 'portrait':
            assert page.locator('#deed').bounding_box()['height'] >= 160
        assert page.locator('#board').evaluate('board=>board.getBoundingClientRect().top+scrollY') == board_y
        click('[data-quick-action="buy"]')
        before = page.evaluate('JSON.stringify({Game,UIState,Config})')
        page.evaluate("window.viewRegressionForm=document.querySelector('#quickActions fieldset')")
        page.set_viewport_size({'width':height,'height':width})
        effective = ('landscape' if width<height else 'portrait') if mobile else selected
        expect(page.locator('#play')).to_have_attribute('data-view',effective)
        assert page.evaluate('JSON.stringify({Game,UIState,Config})') == before
        assert page.evaluate("window.viewRegressionForm===document.querySelector('#quickActions fieldset')")
        assert saves(page)[-1] == 'estate-tictactoe.developer.game.'+query['developer'][0]
        fits()

        click('[data-quick-cancel]')
        click('[data-system="invest"]')
        click('[data-iv="1"]')
        before = page.evaluate('JSON.stringify({Game,UIState,Config})')
        page.set_viewport_size(viewport)
        expect(page.locator('#play')).to_have_attribute('data-view',expected if mobile else selected)
        expect(page.locator('[data-iv="1"]')).to_have_attribute('aria-pressed','true')
        assert page.evaluate('JSON.stringify({Game,UIState,Config})') == before
        click('#drawerClose')

        if width == 390:
            rotated = {'width':height,'height':width}
            for opener, dialog, closer in [
                ('#reopenReport','#report','#confirmReport'),
                ('#actionBody [data-property-action=buy]','#propertyConfirm','#cancelProperty'),
                ('#endTurn','#turnReview','#cancelEnd')
            ]:
                click('[data-tile="0"]')
                expand_action(page,opener)
                click(opener)
                snapshot = page.evaluate('JSON.stringify({Game,UIState,Config})')
                page.set_viewport_size(rotated)
                expect(page.locator('#play')).to_have_attribute('data-view','landscape')
                expect(page.locator(dialog)).to_be_visible()
                assert page.evaluate('JSON.stringify({Game,UIState,Config})') == snapshot
                page.set_viewport_size(viewport)
                expect(page.locator('#play')).to_have_attribute('data-view','portrait')
                click(closer)
        page.goto(launched.replace('view='+selected,'view=invalid'))
        expect(page.locator('#play')).to_have_attribute('data-view','portrait')
        page.goto(launched.replace('&view='+selected,''))
        expect(page.locator('#play')).to_have_attribute('data-view','portrait')
        expect(page.locator('#report')).to_be_hidden()
        click('#reopenReport')
        click('#confirmReport')
        page.evaluate('Game.result={winner:1,reason:"테스트 판 종료"};renderPlay()')
        count = len(saves(page))
        click('#outcome a.primary')
        expect(page).to_have_url(urljoin(BASE,'developer/view/'))
        expect(page.locator(f'[name=view][value={expected}]')).to_be_checked()
        assert len(saves(page)) == count
        click('.view-controls a')
        expect(page).to_have_url(urljoin(BASE,'developer/'))
        assert not errors, errors
        print(f'{width}x{height}: picker, defaults, layout, rotation, state and restart pass',flush=True)
        page.close()
