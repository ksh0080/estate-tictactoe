from gp7_controls import expand_action
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get('ESTATE_GAME_URL', 'http://127.0.0.1:3042/estate-tictactoe/game/')
CAPTURES = os.environ.get('ESTATE_MS4_CAPTURES')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width in (320, 360, 390, 430, 1280):
        page = browser.new_page(viewport={'width': width, 'height': 844}, is_mobile=width < 500, has_touch=width < 500)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        panel = page.locator('#managementPanel')
        close = panel.locator('[data-management="close"]')

        def measure():
            return panel.locator('h2').evaluate('''title => {
                const header = title.parentElement;
                const button = header.querySelector('button');
                const [t,b,h] = [title,button,header].map(node => node.getBoundingClientRect());
                const range = document.createRange();
                range.selectNodeContents(title);
                return {
                  lines: range.getClientRects().length, titleFont: getComputedStyle(title).fontSize, buttonWidth: b.width, buttonHeight: b.height,
                  margin: getComputedStyle(button).marginTop, titleAtLeft: Math.abs(t.left-h.left)<1,
                  buttonAtRight: Math.abs(b.right-h.right)<1, separated: t.right<b.left,
                  centered: Math.abs(t.top+t.height/2-b.top-b.height/2)<1
                };
            }''')

        def capture(name):
            if CAPTURES:
                folder = Path(CAPTURES)
                folder.mkdir(parents=True, exist_ok=True)
                panel.screenshot(path=folder/f'{width}-{name}.png')

        assert page.goto(BASE).ok
        page.click('#confirmReport')
        for count in (0, 2):
            if count:
                page.evaluate('''()=>{
                  const lot={owner:1,type:0,age:1,landBasis:250,constructionBasis:300};
                  Game.board[0]={...lot,status:'B'};
                  Game.board[1]={...lot,status:'C'};
                  renderPlay();
                }''')
            page.click('[data-system="status"]')
            expect(panel).to_contain_text(f'보유 건물 {count}개')
            normal = measure()
            capture(f'normal-{count}')
            if count:
                page.click('[data-management-mode="multi"]')
                page.click('[data-management="all"]')
                page.click('[data-management="preview"]')
                expect(page.locator('#managementConfirm')).to_be_visible()
                expect(page.locator('#maintenanceTotal')).to_have_text('35 G')
                page.click('#managementConfirm .grow[data-confirm-close]')
                expect(page.locator('#managementConfirm')).to_be_hidden()
            close.click()

            initial = page.evaluate('JSON.stringify(Game)')
            page.click('#endTurn')
            expect(page.locator('#confirmEnd')).to_be_disabled()
            expect(page.locator('[data-review="summary"]')).to_have_attribute('aria-pressed', 'true')
            page.click('[data-review="invest"]')
            assert page.locator('#drawerClose, [data-iv]').evaluate_all(
                '(buttons) => buttons.every(button=>getComputedStyle(button).marginTop==="0px")')
            page.click('[data-iv="1"]')
            expect(page.locator('[data-iv="1"]')).to_have_attribute('aria-pressed', 'true')
            page.click('[data-review="status"]')
            expect(panel).to_contain_text(f'보유 건물 {count}개')
            capture(f'review-{count}')
            actual = measure()
            assert actual == normal and actual['lines'] == 1 and actual['margin'] == '0px', (width, normal, actual)
            assert all(actual[key] for key in ['titleAtLeft','buttonAtRight','separated','centered']), actual
            assert actual['buttonWidth'] < 44 and actual['buttonHeight'] < 44, actual
            assert panel.locator('[data-management-mode]').evaluate_all(
                '(buttons) => buttons.every(button=>!button.disabled && getComputedStyle(button).marginTop==="0px")')
            assert page.locator('#reviewContent').evaluate('e=>e.scrollWidth===e.clientWidth')
            page.click('[data-review="invest"]')
            expect(page.locator('#drawerClose')).to_be_visible()
            page.click('[data-review="status"]')
            if count:
                page.click('#cancelEnd')
            else:
                close.click()
            assert page.evaluate('JSON.stringify(Game)') == initial

        page.click('[data-tile="2"]')
        if page.get_attribute('#plan', 'aria-expanded') == 'false':
            page.click('#plan')
        expand_action(page,'#actionBody [data-property-action="buy"]')
        page.click('#actionBody [data-property-action="buy"]')
        expect(page.locator('#propertyConfirm')).to_be_visible()
        assert page.locator('#cancelProperty').evaluate('e=>getComputedStyle(e).marginTop==="20px"')
        page.click('#cancelProperty')
        page.click('#endTurn')
        page.click('[data-review="status"]')
        page.click('#confirmEnd')
        expect(page.locator('#report')).to_be_visible(timeout=12000)
        assert page.evaluate('Game.turn===2')
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert not errors, errors
        print(f'{width}px: MS-4 geometry, panels, dialogs, cancellation and turn completion pass', flush=True)
        page.close()
