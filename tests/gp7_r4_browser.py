"""Check the approved GP-7 cards, forecasts, quick links and restriction tokens."""
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('ESTATE_BASE_URL', 'http://127.0.0.1:3044/estate-tictactoe/')
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for size in [(390, 844), (844, 390), (1366, 768)]:
        page = browser.new_page(viewport=dict(zip(('width', 'height'), size)))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(urljoin(BASE, 'game/?new=1'))
        page.click('#confirmReport')
        page.evaluate("""() => {
          Game.board[0]={owner:1,type:0,status:'B',landBasis:250,constructionBasis:300};
          Game.board[1]={...Game.board[0]};
          developer(Game).cash=1900;
          renderPlay();
        }""")
        page.click('[data-tile="0"]')
        page.click('[data-quick-action="convert"]')
        page.select_option('[data-quick-type]', '2')
        start = page.evaluate('JSON.stringify(Game)')
        page.click('[data-quick-details]')
        card = page.locator('[data-action-card="convert"]')
        expect(card).to_have_attribute('aria-expanded', 'true')
        expect(card.locator('svg')).to_be_visible()
        expect(page.locator('#actionBody button[aria-expanded=true][data-action-card]')).to_have_count(1)
        expect(page.locator('#gp7-detail-convert')).to_contain_text('예상 NOI')
        expect(page.locator('#gp7-detail-convert')).to_contain_text('상업')
        assert page.evaluate('JSON.stringify(Game)') == start
        page.click('#gp7-detail-convert [data-property-action="convert"]')
        expect(page.locator('#conversionChoice')).to_have_value('2')
        page.click('#cancelProperty')
        page.click('[data-tile="1"]')
        expect(card).to_have_attribute('aria-expanded', 'true')
        expect(page.locator('#gp7-detail-convert')).to_contain_text('2번 부동산')
        page.evaluate('developer(Game).cash=0;renderPlay()')
        expect(card.locator('.gp7-action-name')).to_have_css('color', 'rgb(112, 123, 103)')
        expect(card.locator('svg')).to_have_css('color', 'rgb(146, 158, 136)')
        expect(page.locator('#gp7-detail-convert .action-reason')).to_have_css('color', 'rgb(174, 115, 85)')
        expect(page.locator('#gp7-detail-convert .propertyAction')).to_have_attribute('aria-disabled', 'true')
        expect(page.locator('[data-quick-action=convert] .gp7-action-name')).to_have_css('color', 'rgb(112, 123, 103)')
        page.evaluate('developer(Game).cash=1900;renderPlay()')
        expect(card.locator('.gp7-action-name')).to_have_css('color', 'rgb(48, 78, 60)')
        expect(card.locator('.gp7-available')).to_have_css('color', 'rgb(48, 78, 60)')
        assert not errors, errors
        print(f'{size}: single card, quick link, matching engine forecast and ARL-3 recovery PASS')
        page.close()
