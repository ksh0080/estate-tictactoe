from gp7_controls import expand_action
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')
BLUE = 'rgb(36, 76, 134)'

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width in (320, 390, 1280):
        for developer in (False, True):
            touch = width < 500
            page = browser.new_page(viewport={'width': width, 'height': 844}, is_mobile=touch, has_touch=touch)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def click(selector):
                control = page.locator(selector)
                control.tap() if touch else control.click()

            def no_button_ring():
                assert not page.evaluate('''[...document.querySelectorAll('button:focus-visible,a.button:focus-visible')]
                  .some(el=>getComputedStyle(el).outlineStyle!=='none')''')

            if developer:
                page.goto(urljoin(BASE, 'settings/'))
                click('#launchDeveloper')
                expect(page.locator('#developerCode')).to_be_focused()
                page.fill('#developerCode', 'DMTEST')
                click('#developerAccessForm [type=submit]')
                click('#openBalance')
                expect(page.locator('#backToDeveloper')).not_to_be_focused()
                click('#backToDeveloper')
                click('#startTest')
                click('#viewForm button[type=submit]')
                expect(page.locator('#developerGameBadge')).to_be_visible()
            else:
                page.goto(urljoin(BASE, 'game/'))
            expect(page.locator('#reportTitle')).to_be_focused()
            no_button_ring()
            click('#confirmReport')
            expect(page.locator('#plan')).not_to_be_focused()
            click('#plan')
            expect(page.locator('#plan')).to_have_attribute('aria-expanded', 'true')
            no_button_ring()
            click('#manage')
            expect(page.locator('#manage')).to_have_attribute('aria-expanded', 'true')
            no_button_ring()

            click('[data-tile="0"]')
            tile = page.locator('[data-tile="0"]')
            expect(tile).to_have_attribute('aria-pressed', 'true')
            expect(tile.locator('[stroke="#E9C45F"]')).to_have_count(1)
            expect(tile).not_to_be_focused()
            click('[data-quick-action="buy"]')
            expect(page.locator('[data-quick-confirm]')).not_to_be_focused()
            click('[data-quick-cancel]')
            expect(page.locator('[data-quick-action="buy"]')).not_to_be_focused()
            expand_action(page,'#actionBody [data-property-action="buy"]')
            click('#actionBody [data-property-action="buy"]')
            expect(page.locator('#propertyConfirmTitle')).to_be_focused()
            click('#cancelProperty')
            no_button_ring()
            click('[data-quick-action="buy"]')
            click('[data-quick-confirm]')
            expect(tile.locator('[stroke="#E9C45F"]')).to_have_count(1)
            no_button_ring()

            for system, tab in [('ledger','[data-ac="1"]'), ('invest','[data-iv="1"]'), ('status','[data-management-mode="multi"]')]:
                click(f'[data-system="{system}"]')
                click(tab)
                expect(page.locator(tab)).not_to_be_focused()
                click('[data-management="close"]' if system == 'status' else '#drawerClose')
                expect(page.locator(f'[data-system="{system}"]')).not_to_be_focused()

            click('#endTurn')
            expect(page.locator('#turnReviewTitle')).to_be_focused()
            click('[data-review="status"]')
            click('#cancelEnd')
            expect(page.locator('#endTurn')).not_to_be_focused()
            click('#endTurn')
            click('[data-review="status"]')
            click('#confirmEnd')
            expect(page.locator('#reportTitle')).to_be_focused()
            no_button_ring()
            click('#confirmReport')
            expect(page.locator('#plan')).not_to_be_focused()
            assert page.evaluate('Game.turn===2')

            # The keyboard route retains a visible focus ring and context after rerendering.
            page.locator('#reopenReport').focus()
            page.keyboard.press('Tab')
            expect(page.locator('#endTurn')).to_be_focused()
            assert page.locator('#endTurn').evaluate('el=>getComputedStyle(el).outlineColor') == BLUE
            page.keyboard.press('Enter')
            expect(page.locator('#turnReviewTitle')).to_be_focused()
            page.keyboard.press('Escape')
            expect(page.locator('#endTurn')).to_be_focused()
            index = page.evaluate('Game.board.findIndex(property=>!property.owner)')
            page.locator(f'[data-tile="{index}"]').focus()
            page.keyboard.press('Enter')
            keyboard_tile = page.locator(f'[data-tile="{index}"]')
            expect(keyboard_tile).to_be_focused()
            expect(keyboard_tile.locator('[stroke="#E9C45F"]')).to_have_count(1)
            assert keyboard_tile.locator('.tile-focus').evaluate('el=>getComputedStyle(el).stroke') == BLUE
            for _ in range(index+1):
                page.keyboard.press('Shift+Tab')
            expect(page.locator('[data-quick-action="buy"]')).to_be_focused()
            page.keyboard.press('Enter')
            expect(page.locator('[data-quick-confirm]')).to_be_focused()
            page.keyboard.press('Tab')
            page.keyboard.press('Enter')
            expect(page.locator('[data-quick-action="buy"]')).to_be_focused()
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
            assert not errors,errors
            print(f'{width}px {"developer" if developer else "normal"} mode pointer and keyboard focus pass', flush=True)
            page.close()
