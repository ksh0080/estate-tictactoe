import os
from urllib.parse import urljoin
from playwright.sync_api import expect, sync_playwright

base = os.environ['ESTATE_BASE_URL']
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.goto(urljoin(base,'guide/'))
    page.click('.reader-tools a[href="#quick-start"]')
    page.goto(urljoin(base,'guide/?entry=developer'))
    expect(page.locator('#cover')).to_be_visible()
    page.click('.reader-tools a[href="#action-reference"]')
    page.goto(urljoin(base,'guide/'))
    expect(page.locator('#quick-start')).to_be_visible()
    page.goto(urljoin(base,'guide/?entry=developer'))
    expect(page.locator('#action-reference')).to_be_visible()
    assert page.evaluate('Object.fromEntries(Object.entries(localStorage))') == {
        'estate.rulebook.position.normal': 'quick-start',
        'estate.rulebook.position.developer': 'action-reference',
    }
    assert page.evaluate('sessionStorage.length') == 0
print('Shared browser context: route positions restored independently; only the two rulebook keys exist')
