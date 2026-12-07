from gp7_controls import expand_action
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
    no_quick_action = page.get_by_text('현재 가능한 빠른 행동이 없습니다.', exact=True)
    expect(no_quick_action).to_be_visible()
    expect(page.locator('#quickActions button')).to_have_count(0)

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
    page.close()
    print('GP-7 tile-first, action-first, invalid target, retarget, ledger return and rotation passed.')

    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(urljoin(BASE, 'game/?new=1'))
    page.click('#confirmReport')
    page.evaluate("""() => {
      const own = {owner:1,type:0,status:'A',landBasis:250,constructionBasis:300};
      Game.board[1]={owner:1,landBasis:250};
      Game.board[2]=own;
      Game.board[3]={...own,type:1,sale:{price:450}};
      Game.board[4]={...own,owner:2};
      Game.board[5]={...own,owner:2,sale:{price:450}};
      renderPlay();
    }""")

    def actions(selector, attribute):
        return page.locator(selector).evaluate_all('(nodes,key)=>nodes.map(node=>node.getAttribute(key))', attribute)

    for index, general, quick in [
        (0, ['buy'], ['buy']), (1, ['build'], ['build']),
        (2, ['maintain','convert','list'], ['maintain','convert']),
        (3, ['maintain','remodel','unlist'], ['maintain','remodel']),
        (4, [], []), (5, ['purchase'], ['purchase']),
    ]:
        page.click(f'[data-tile="{index}"]')
        actual_general = [] if page.locator('#actionPanel').is_hidden() else actions(
            '#actionBody [data-property-action]', 'data-property-action')
        assert actual_general == general, (index, actual_general)
        assert actions('#quickActions [data-quick-action]', 'data-quick-action') == quick
        notice=page.get_by_text('현재 가능한 빠른 행동이 없습니다.', exact=True)
        if quick:
            expect(notice).to_have_count(0)
        else:
            expect(notice).to_be_visible()
        if general:
            expect(page.locator('#actionBody [data-select-action]')).to_have_count(0)

    for index, action, setup, reason in [
        (0, 'buy', 'developer(Game).cash=0', '자본 부족 (250 G)'),
        (2, 'convert', 'developer(Game).cash=1300;developer(Game).work=0', '작업 재화 부족'),
        (1, 'build', 'Game.currentTurn.planUsed=true', '이번 턴 구입 완료'),
    ]:
        page.evaluate(setup)
        page.click(f'[data-tile="{index}"]')
        quick = page.locator(f'[data-quick-action="{action}"]')
        expect(quick).to_be_disabled()
        expect(page.locator('#quickActions')).to_contain_text(reason)
        original = page.evaluate('JSON.stringify(Game)')
        quick.press('Enter')
        general = page.locator(f'#actionBody [data-property-action="{action}"]')
        expect(general).to_be_disabled()
        expect(page.locator('#actionBody')).to_contain_text(reason)
        expect(page.locator('#propertyConfirm')).not_to_be_visible()
        if action != 'build':
            expect(page.locator('[data-quick-confirm]')).to_be_disabled()
            page.click('[data-quick-cancel]')
        expand_action(page,f'#actionBody [data-property-action={general.get_attribute("data-property-action")}]')
        general.press('Enter')
        expect(page.locator('#propertyConfirm')).not_to_be_visible()
        assert page.evaluate('JSON.stringify(Game)') == original

    page.evaluate('Game.currentTurn.planUsed=false;developer(Game).work=0;developer(Game).cash=0')
    page.click('[data-tile="2"]')
    expect(page.locator('#actionBody .gp7-action-card').filter(
        has=page.locator('[data-property-action="convert"]'))).to_contain_text('작업 재화 부족 · 외 1건')
    quick = page.locator('[data-quick-action="convert"]')
    expect(quick).to_contain_text('작업 재화 부족 · 외 1건')
    quick.press('Enter')
    expect(page.locator('#quickActions [role="status"]')).to_have_text('작업 재화 부족 · 외 1건')
    expect(page.locator('#actionBody .restriction-details li')).to_have_count(2)
    expect(page.locator('#actionBody .restriction-details')).to_contain_text('자본 부족')
    expect(page.locator('[data-quick-confirm]')).to_be_disabled()
    print('GP-7 multi-reason summary and existing detailed restrictions passed.')

    assert not errors, errors
    page.close()
    for developer in (False, True):
        page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        if developer:
            page.goto(urljoin(BASE, 'settings/'))
            page.click('#launchDeveloper')
            page.fill('#developerCode','DMTEST')
            page.click('#developerAccessForm [type=submit]')
            page.click('#startTest')
            page.click('label:has(input[value="portrait"])')
            page.click('#viewForm button[type=submit]')
            expect(page.locator('#developerGameBadge')).to_be_visible()
        else:
            page.goto(urljoin(BASE,'game/?new=1'))
        page.click('#confirmReport')
        page.evaluate("""()=>{
            Game.board[2]={owner:1,type:0,status:'A',landBasis:250,constructionBasis:300};
            developer(Game).work=0;
            developer(Game).cash=0;
            renderPlay();
        }""")
        page.click('[data-tile="2"]')
        general = page.locator('#actionBody [data-property-action="convert"]')
        quick = page.locator('[data-quick-action="convert"]')
        disclosure = page.locator('#actionBody details.restriction-details')
        summary = disclosure.locator('summary')
        for trigger in (general, quick):
            if trigger==general:
                expand_action(page,'#actionBody [data-property-action="convert"]')
            expect(trigger).to_be_disabled()
            initial = page.evaluate('JSON.stringify(Game)')
            trigger.press('Enter')
            expect(disclosure).to_have_attribute('open','')
            expect(disclosure.locator('li')).to_have_count(2)
            expect(disclosure).to_contain_text('다음 자기 턴')
            expect(disclosure).to_contain_text('필요 금액 이상')
            cost = page.evaluate("actionCost(2,'convert',Game,3)")
            expect(disclosure).to_contain_text(f'필요 비용 {cost} G · 보유 현금 0 G · 부족 {cost} G')
            summary.press('Enter')
            expect(disclosure).not_to_have_attribute('open','')
            expect(disclosure.locator('ul')).not_to_be_visible()
            summary.press('Space')
            expect(disclosure.locator('ul')).to_be_visible()
            if page.locator('[data-quick-cancel]').count():
                expect(page.locator('[data-quick-confirm]')).to_be_disabled()
                page.click('[data-quick-cancel]')
            else:
                expect(page.locator('#propertyConfirm')).not_to_be_visible()
            assert page.evaluate('JSON.stringify(Game)')==initial
        expand_action(page,'#actionBody [data-property-action="convert"]')
        general.press('Enter')
        summary.press('Enter')
        expect(disclosure.locator('ul')).not_to_be_visible()
        page.evaluate('developer(Game).work=1;renderPlay()')
        expect(disclosure.locator('ul')).not_to_be_visible()
        summary.press('Space')
        expect(disclosure.locator('li')).to_have_count(1)
        expect(disclosure.locator('li')).to_contain_text('자본 부족')
        page.evaluate('developer(Game).cash=1300;renderPlay()')
        expect(disclosure).to_have_count(0)
        expect(general).to_be_enabled()
        expect(quick).to_be_enabled()

        page.evaluate('developer(Game).work=0;developer(Game).cash=0;renderPlay()')
        quick.press('Enter')
        expect(disclosure.locator('li')).to_have_count(2)
        page.evaluate('developer(Game).work=1;renderPlay()')
        expect(disclosure.locator('li')).to_have_count(1)
        expect(page.locator('[data-quick-confirm]')).to_be_disabled()
        page.evaluate('developer(Game).cash=1300;renderPlay()')
        expect(disclosure).to_have_count(0)
        expect(page.locator('[data-quick-confirm]')).to_be_enabled()
        page.click('[data-quick-cancel]')
        assert not errors, errors
        print('developer' if developer else 'normal',
              'GP-7 keyboard disclosure, actual costs, per-reason guidance and recovery passed.')
        page.close()
    browser.close()
    print('GP-7 eligible/hidden lists and cash, work and spent purchase restrictions passed on both routes.')
