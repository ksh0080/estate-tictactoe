"""Verify P1 guide navigation and isolation in six Chromium screen combinations."""
import os
from pathlib import Path
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('ESTATE_BASE_URL', 'http://127.0.0.1:3047/estate-tictactoe/')
CAPTURES = os.getenv('ESTATE_RULEBOOK_CAPTURES')
CASES = [('portrait', 390, 844, 1), ('landscape', 844, 390, 2), ('desktop', 1366, 768, 2)]


def snapshot(page):
    return page.evaluate("""() => ({
        game: JSON.stringify(Game),
        local: Object.fromEntries(Object.entries(localStorage).filter(([key]) => !key.startsWith('estate.rulebook.position.'))),
        session: {...sessionStorage}
    })""")


def start(game, developer, view):
    if developer:
        game.goto(urljoin(BASE, 'settings/'))
        game.click('#launchDeveloper')
        game.fill('#developerCode', 'DMTEST')
        game.click('#developerAccessForm [type=submit]')
        game.click('#startTest')
        game.locator(f'label:has(input[value="{view}"])').click()
        game.click('#viewForm button[type=submit]')
    else:
        game.goto(urljoin(BASE, 'game/?new=1'))
    expect(game.locator('#play')).to_have_attribute('data-view', view)
    game.click('#confirmReport')
    game.click('[data-tile="0"]')
    game.click('[data-quick-action="buy"]')
    game.click('[data-quick-confirm]')
    expect(game.locator('#gameSaveStatus')).to_have_attribute('data-state', 'saved')
    assert game.evaluate('Game.board[0].owner') == 1


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for developer in (False, True):
        mode = 'developer' if developer else 'normal'
        for view, width, height, visible_sheets in CASES:
            context = browser.new_context(viewport={'width': width, 'height': height},
                                          is_mobile=view != 'desktop', has_touch=view != 'desktop')
            errors = []

            def tracked_page():
                page = context.new_page()
                page.set_default_timeout(8000)
                page.on('pageerror', lambda error: errors.append(str(error)))
                return page

            game = tracked_page()
            start(game, developer, view)
            before = snapshot(game)

            # The developer entry is unlocked separately in the reader test tab.
            # Open the guide through the existing menus in the same tab, while
            # retaining a running game in the original isolated test tab.
            reader = tracked_page()
            reader.goto(BASE)
            if developer:
                reader.goto(urljoin(BASE, 'settings/'))
                reader.click('#launchDeveloper')
                reader.fill('#developerCode', 'DMTEST')
                reader.click('#developerAccessForm [type=submit]')
            entry = urljoin(BASE, 'developer/guide/' if developer else '')
            reader.locator('#home a[href$="guide/"]').click()
            if developer:
                reader.get_by_role('link', name='안내책자', exact=True).click()
            expect(reader.locator('[data-guide-intro]')).to_be_visible()
            expect(reader.locator('[data-diagram="cover"] path')).to_have_count(4)
            assert reader.evaluate("typeof Game === 'undefined'")
            assert reader.evaluate("""() => [...document.querySelectorAll('.reader-page a[href^="#"]')]
                .every(link => document.querySelector(link.hash))""")
            assert reader.locator('.reader-page').count() == 16
            reader.get_by_role('link', name='목차', exact=True).click()
            expect(reader.locator('#contents')).to_be_visible()
            reader.locator('#contents a[href="#turns"]').click()
            expect(reader.locator('#turns').get_by_text(
                '플레이어 한 명이 AI 라이벌과 번갈아 진행합니다.', exact=False
            )).to_be_visible()
            reader.get_by_role('link', name='목차', exact=True).click()
            reader.locator('#contents a[href="#ending"]').click()
            expect(reader.locator('#ending')).to_contain_text('결과 화면에서 게임 결과를 확인합니다.')
            expect(reader.locator('#ending')).not_to_contain_text('무승부')
            reader.locator('.reader-tools').get_by_role('link', name='빠른 시작', exact=True).click()
            expect(reader.locator('#quick-start')).to_be_visible()
            expect(reader.locator('.reader-page:visible')).to_have_count(visible_sheets)
            assert reader.evaluate('document.documentElement.scrollWidth === innerWidth')
            if CAPTURES:
                Path(CAPTURES).mkdir(exist_ok=True, parents=True)
                reader.screenshot(path=Path(CAPTURES) / f'{mode}-{view}.png', full_page=True)
            reader.locator('#nextPage').click()
            expect(reader.locator('#quick-start')).to_be_hidden()
            reader.locator('#previousPage').click()
            expect(reader.locator('#quick-start')).to_be_visible()

            reader.get_by_role('link', name='참조표', exact=True).click()
            expect(reader.locator('#action-reference tbody tr')).to_have_count(8)
            reader.reload()
            expect(reader.locator('#action-reference')).to_be_visible()
            reader.set_viewport_size({'width': 320, 'height': 640})
            expect(reader.locator('.reader-page:visible')).to_have_count(1)
            expect(reader.locator('#action-reference')).to_be_visible()
            assert reader.evaluate('document.documentElement.scrollWidth === innerWidth')

            storage = reader.evaluate("""() => Object.fromEntries(Object.entries(localStorage)
                .filter(([key]) => key.startsWith('estate.rulebook.position.')))""")
            assert storage == {f'estate.rulebook.position.{mode}': 'action-reference'}
            reader.keyboard.press('Escape')
            expect(reader).to_have_url(entry)
            reader.go_forward()
            expect(reader.locator('#action-reference')).to_be_visible()
            reader.get_by_role('link', name='닫기', exact=False).click()
            expect(reader).to_have_url(entry)

            # Reload a saved game as well as checking the untouched live tab.
            assert snapshot(game) == before
            game.reload()
            assert snapshot(game) == before
            assert not errors, errors
            print(f'{mode} {view} {width}×{height}: reader, navigation, shared graphics, no overflow, '
                  'isolated game/storage and resume PASS', flush=True)
            context.close()
