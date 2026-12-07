"""Verify GP-7 selection without executing an action."""
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(urljoin(BASE, 'game/?new=1'))
    page.click('#confirmReport')
    original = page.evaluate('JSON.stringify(Game)')

    page.click('#plan')
    page.click('[data-select-action="build"]')
    page.click('[data-tile="0"]')
    expect(page.locator('#actionBody')).to_contain_text('건물 건설: 1번 부동산 선택')
    expect(page.locator('[data-property-action="build"]')).to_have_count(0)
    expect(page.locator('#deed')).to_have_attribute('data-property', '0')
    page.click('[data-cancel-target]')
    expect(page.locator('[data-property-action="buy"]')).to_be_visible()
    expect(page.locator('[data-quick-action="buy"]')).to_be_visible()
    page.click('#clearProperty')

    page.click('#plan')
    page.click('[data-select-action="buy"]')
    page.click('[data-tile="4"]')
    expect(page.locator('#actionBody')).to_contain_text('토지 매입: 5번 부동산 선택')
    expect(page.locator('[data-property-action="buy"]')).to_have_attribute('data-property-index', '4')
    expect(page.locator('#propertyConfirm')).not_to_be_visible()
    page.click('[data-system="ledger"]')
    page.click('#drawerClose')
    expect(page.locator('#actionBody')).to_contain_text('토지 매입: 5번 부동산 선택')
    page.set_viewport_size({'width': 844, 'height': 390})
    expect(page.locator('#play')).to_have_attribute('data-view', 'landscape')
    expect(page.locator('#actionBody')).to_contain_text('토지 매입: 5번 부동산 선택')
    page.click('[data-tile="5"]')
    expect(page.locator('#deed')).to_have_attribute('data-property', '5')
    expect(page.locator('[data-property-action="buy"]')).to_have_attribute('data-property-index', '5')
    expect(page.locator('#propertyConfirm')).not_to_be_visible()
    assert page.evaluate('JSON.stringify(Game)') == original
    assert not errors, errors
    browser.close()
    print('GP-7 tile-first, action-first, invalid target, retarget, ledger return and rotation passed.')
