"""FIX-03 layout, document return and isolated save/load."""
import os
from pathlib import Path
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')
ARTIFACTS = os.getenv('ESTATE_SCREENSHOTS')
CASES = [('portrait', 390, 844), ('landscape', 844, 390), ('desktop', 1366, 768)]
BOUNDARIES = {'portrait': (320, 700), 'landscape': (568, 320), 'desktop': (1000, 650)}


def verify_layout(page, view):
    expect(page.locator('#play')).to_have_attribute('data-view', view)
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    if view == 'portrait':
        expect(page.locator('.boardwrap + #deed')).to_have_count(1)
        expect(page.locator('.top #gameSaveStatus')).to_be_visible()
        assert page.locator('#board').bounding_box()['width'] <= 320
        return
    expect(page.locator('.landscape-right > #deed')).to_be_visible()
    assert page.evaluate("""() => {
      const center = document.querySelector('.boardwrap');
      const controls = center.querySelector('.board-turn-controls');
      const order = [...controls.querySelectorAll('#gameSaveStatus,#turn,#reopenReport,#endTurn')];
      const bounds = element => element.getBoundingClientRect();
      const board = bounds(center.querySelector('#board'));
      const quick = bounds(center.querySelector('#quickActions'));
      const deed = bounds(document.querySelector('#deed'));
      return order.map(element => element.id).join(',') === 'gameSaveStatus,turn,reopenReport,endTurn'
        && order.every(element => bounds(element).bottom <= quick.top + 1)
        && quick.bottom <= board.top + 1 && board.right <= deed.left + 1
        && board.width > 0 && board.bottom <= innerHeight + 1;
    }""")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for developer in (False, True):
        mode = 'developer' if developer else 'normal'
        for view, width, height in CASES:
            mobile = view != 'desktop'
            page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=mobile,
                                    has_touch=mobile, reduced_motion='reduce')
            page.set_default_timeout(8000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            if developer:
                page.goto(urljoin(BASE, 'settings/'))
                page.click('#launchDeveloper')
                page.fill('#developerCode', 'DMTEST')
                page.click('#developerAccessForm [type=submit]')
                page.click('#startTest')
                page.locator(f'label:has(input[value="{view}"])').click()
                page.click('#viewForm button[type=submit]')
                expect(page.locator('#developerGameBadge')).to_be_visible()
            else:
                page.goto(urljoin(BASE, 'game/?new=1'))
                expect(page.locator('#developerGameBadge')).to_be_hidden()
            page.click('#confirmReport')
            expect(page.locator('#gameSaveStatus')).to_have_attribute('aria-label', '저장 완료')
            page.click('#gameSaveStatus')
            expect(page.locator('#gameSaveDetails')).to_be_visible()
            page.click('#gameSaveStatus')
            page.click('[data-tile="0"]')
            expect(page.locator('#deed')).to_have_attribute('data-property', '0')
            expect(page.locator('#actionPanel')).to_be_visible()
            page.click('.gp3-expand summary')
            page.click('[data-deed-tab="2"]')
            verify_layout(page, view)
            if ARTIFACTS:
                page.evaluate("scrollTo(0,0); document.querySelector('.landscape-right')?.scrollTo(0,0)")
                page.screenshot(path=Path(ARTIFACTS) / f'{mode}-{view}.png', full_page=True)

            page.click('[data-system="ledger"]')
            page.click('[data-ac="1"]')
            expect(page.locator('[data-ac="1"]')).to_have_attribute('aria-pressed', 'true')
            page.click('#drawerClose')
            expect(page.locator('#deed')).to_have_attribute('data-property', '0')
            expect(page.locator('[data-deed-tab="2"]')).to_have_attribute('aria-pressed', 'true')
            page.click('#reopenReport')
            page.click('#confirmReport')
            page.click('#endTurn')
            page.click('#cancelEnd')

            game = page.evaluate('JSON.stringify(Game)')
            if mobile:
                page.set_viewport_size({'width': height, 'height': width})
                expect(page.locator('#play')).to_have_attribute('data-view', 'landscape' if view == 'portrait' else 'portrait')
                expect(page.locator('#deed')).to_have_attribute('data-property', '0')
                page.set_viewport_size({'width': width, 'height': height})
                expect(page.locator('#play')).to_have_attribute('data-view', view)
            boundary_width, boundary_height = BOUNDARIES[view]
            page.set_viewport_size({'width': boundary_width, 'height': boundary_height})
            expect(page.locator('[data-deed-tab="2"]')).to_have_attribute('aria-pressed', 'true')
            assert page.evaluate('JSON.stringify(Game)') == game
            page.evaluate("scrollTo(0,0); document.querySelector('.landscape-right')?.scrollTo(0,0)")
            verify_layout(page, view)
            if ARTIFACTS:
                page.screenshot(path=Path(ARTIFACTS) / f'{mode}-{view}-boundary.png', full_page=True)

            page.click('[data-quick-action="buy"]')
            page.click('[data-quick-confirm]')
            expect(page.locator('#gameSaveStatus')).to_have_attribute('aria-label', '저장 완료')
            assert page.evaluate("(mode)=>GameSave.inspect(mode).status", mode) == 'ready'
            assert page.evaluate("(mode)=>GameSave.inspect(mode).status", 'normal' if developer else 'developer') == 'empty'
            game = page.evaluate('JSON.stringify(Game)')
            page.reload()
            assert page.evaluate('JSON.stringify(Game)') == game
            assert page.evaluate('Game.board[0].owner') == 1
            assert not errors, errors
            page.close()
            print(f'{mode} {view}: layout, controls, deed, documents, resize and isolated save/load pass', flush=True)
