import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width in (320, 360, 390, 430):
        page = browser.new_page(viewport={'width':width,'height':540}, is_mobile=width<500, has_touch=width<500)
        positions = []
        for developer in (False, True):
            if developer:
                page.goto(urljoin(BASE,'settings/'))
                page.click('#launchDeveloper')
                page.fill('#developerCode','DMTEST')
                page.click('#developerAccessForm [type=submit]')
                page.click('#startTest')
                page.locator('label:has(input[value="portrait"])').click()
                page.click('#viewForm button[type=submit]')
                expect(page.locator('.top #developerGameBadge')).to_be_visible()
            else:
                page.goto(urljoin(BASE,'game/?view=desktop'))
                expect(page.locator('#developerGameBadge')).to_be_hidden()
                expect(page.locator('#play')).to_have_attribute('data-view','portrait')
            page.click('#confirmReport')
            assert page.evaluate('developer(Game,1).cash===1300')
            expect(page.locator('#deed')).to_be_hidden()
            assert page.locator('.boardwrap + #deed').count()==1
            assert page.locator('.top + #developerGameBadge:visible').count()==0
            board = page.locator('#board')
            y = board.evaluate('element=>element.getBoundingClientRect().top+scrollY')
            assert board.bounding_box()['width']<=320
            assert page.locator('#play').bounding_box()['width']<=440
            page.evaluate('scrollTo(0,80)')
            prior = page.evaluate('scrollY')
            assert prior>0
            page.locator('[data-tile="0"]').click()
            expect(page.locator('#deed')).to_be_visible()
            positions.append((y,board.bounding_box()["width"],page.locator("#deed").bounding_box()["height"]))
            assert page.evaluate('scrollY')==prior
            assert board.evaluate('element=>element.getBoundingClientRect().top+scrollY')==y
            expect(page.locator('[data-quick-action="buy"]')).to_be_visible()
            # Dispatch the clear action without the automation driver's scroll-to-element.
            page.locator('#clearProperty').evaluate('element=>element.click()')
            expect(page.locator('#deed')).to_be_hidden()
            assert page.evaluate('scrollY')==prior
            assert board.evaluate('element=>element.getBoundingClientRect().top+scrollY')==y
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert positions[0]==positions[1], positions
        print(f'{width}px: shared portrait geometry, hidden deed and scroll position pass',flush=True)
        page.close()
