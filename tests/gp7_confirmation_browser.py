from gp7_controls import expand_action
"""Check GP-7 confirmation, state preservation and outcome priority."""
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def start():
        page.goto(urljoin(BASE, 'game/?new=1'))
        page.click('#confirmReport')

    def state():
        return page.evaluate("""JSON.stringify({
          Game, saved:localStorage.getItem('estate-tictactoe.play.normal')
        })""")

    start()
    page.click('#plan')
    page.click('[data-select-action="buy"]')
    page.click('[data-tile="4"]')
    buy = page.locator('#actionBody [data-property-action="buy"]')
    cost = page.evaluate("actionCost(4,'buy',Game)")
    before = state()
    buy.click()
    expect(page.locator('#confirmProperty')).to_have_text(f'토지 매입 · {cost} G')
    page.click('#cancelProperty')
    # Try a stale click before the dialog close event clears the proposal.
    page.locator('#confirmProperty').evaluate('button=>button.click()')
    assert state() == before
    expect(page.locator('#actionBody')).to_contain_text('토지 매입: 5번 부동산 선택')

    buy.click()
    page.evaluate('developer(Game).cash=0')
    blocked = state()
    page.click('#confirmProperty')
    expect(page.locator('#notice')).to_contain_text('자본 부족')
    assert state() == blocked
    expect(page.locator('#deed')).to_have_attribute('data-property','4')
    page.click('#close')
    page.evaluate('developer(Game).cash=1300;renderPlay()')

    page.click('[data-quick-action="buy"]')
    confirm = page.locator('[data-quick-confirm]')
    expect(confirm).to_have_text(f'토지 매입 · {cost} G')
    confirm.evaluate('button=>{button.click();button.click()}')
    assert page.evaluate("""cost=>Game.board[4].owner===1 &&
      developer(Game).cash===1300-cost && Game.currentTurn.actions.length===1 &&
      Game.journal.filter(e=>e.category==='land_purchase').length===1""", cost)
    expect(page.locator('#deed')).to_have_attribute('data-property','4')
    expect(page.locator('#deed [role="status"]')).to_contain_text(f'토지 매입 완료 · 토지 소유권 취득 · 지출 {cost} G')
    page.click('[data-system="ledger"]')
    page.click('#drawerClose')
    expect(page.locator('#deed [role="status"]')).to_contain_text('토지 매입 완료')

    start()
    page.evaluate("""() => {
      const building={owner:1,type:0,status:'A',landBasis:250,constructionBasis:300};
      Game.board[0]={...building};
      Game.board[1]={...building};
      Game.board[2]={owner:1,landBasis:250};
      renderPlay();
    }""")
    page.click('[data-tile="2"]')
    expand_action(page,'#actionBody [data-property-action="build"]')
    page.click('#actionBody [data-property-action="build"]')
    page.locator('#confirmProperty').evaluate('button=>{button.click();button.click()}')
    expect(page.locator('#outcome')).to_be_visible()
    expect(page.locator('#outcomeTitle')).to_have_text('승리')
    expect(page.locator('#deed [role="status"]')).to_have_count(0)
    assert page.evaluate("Game.journal.filter(e=>e.category==='building_construction').length===1")

    start()
    page.evaluate("""() => {
      Game.board[4]={owner:1,type:0,status:'B',landBasis:250,constructionBasis:300};
      renderPlay();
    }""")
    page.click('[data-tile="4"]')
    expand_action(page,'#actionBody [data-property-action="list"]')
    page.click('#actionBody [data-property-action="list"]')
    quote = page.evaluate('listingPrice(Game.board[4])')
    expect(page.locator('#confirmProperty')).to_have_text('매물 등록')
    expect(page.locator('#propertyConfirmText')).to_contain_text(f'등록 가격 {quote} G')
    before = state()
    page.click('#cancelProperty')
    page.locator('#confirmProperty').evaluate('button=>button.click()')
    assert state() == before
    expand_action(page,'#actionBody [data-property-action="list"]')
    page.click('#actionBody [data-property-action="list"]')
    page.locator('#confirmProperty').evaluate('button=>{button.click();button.click()}')
    result = page.locator('#deed [role="status"]')
    expect(result).to_have_text(f'5번 · 매물 등록 완료 · 매물가 {quote} G')
    assert page.evaluate("""price=>Game.board[4].sale.price===price &&
      Game.board[4].owner===1 && developer(Game).cash===1300 &&
      Game.currentTurn.actions.length===1 && Game.journal.length===1""", quote)

    expand_action(page,'#actionBody [data-property-action="maintain"]')

    page.click('#actionBody [data-property-action="maintain"]')
    page.evaluate('developer(Game).cash=0')
    blocked = state()
    page.click('#executeMaintenance')
    expect(page.locator('#notice')).to_contain_text('자본 부족')
    expect(result).to_have_count(0)
    assert state() == blocked
    page.click('#close')
    expect(result).to_have_count(0)

    start()
    page.evaluate("""price => {
      Game.board[4]={owner:1,type:0,status:'B',landBasis:250,constructionBasis:300,sale:{price}};
      renderPlay();
    }""", quote)
    page.click('[data-tile="4"]')
    expand_action(page,'#actionBody [data-property-action="unlist"]')
    page.click('#actionBody [data-property-action="unlist"]')
    expect(page.locator('#drawerBody')).to_contain_text('매물 취소 명세서')
    expect(page.locator('#drawerBody')).to_contain_text('현재 소유권과 현금을 변경하지 않습니다')
    page.click('[data-trade-review]')
    page.locator('[data-trade-confirm]').evaluate('button=>{button.click();button.click()}')
    expect(page.locator('#drawerBody')).to_contain_text('매물 취소 완료')
    page.click('[data-trade-return="board"]')
    expect(result).to_have_text('5번 · 매물 취소 완료 · 매물 등록 해제')
    assert page.evaluate("""Game.board[4].sale===null && Game.board[4].owner===1 &&
      developer(Game).cash===1300 && Game.currentTurn.actions.length===1 && Game.journal.length===1""")
    print('GP-7 listing/unlisting, actual price, no payment, duplicate guard and stale-result removal pass.')

    start()
    page.evaluate("""() => {
      Game.board[4]={owner:1,landBasis:250};
      renderPlay();
    }""")
    page.click('[data-tile="4"]')
    page.click('#manage')
    expand_action(page,'#actionBody [data-property-action="sell"]')
    page.click('#actionBody [data-property-action="sell"]')
    sale_label = page.locator('#confirmProperty').inner_text()
    expect(page.locator('#propertyConfirmText')).to_contain_text(sale_label.replace('토지 매각 · ', '시스템 매각대금 '))
    before_sale = page.evaluate('({cash:developer(Game).cash, entries:Game.journal.length})')
    page.locator('#confirmProperty').evaluate('button=>{button.click();button.click()}')
    after_sale = page.evaluate("""start=>({
      cash:developer(Game).cash, entries:Game.journal.slice(start), property:Game.board[4],
      actions:Game.currentTurn.actions.map(({action,index})=>({action,index}))
    })""", before_sale['entries'])
    assert after_sale['property'] == {'owner':0}
    assert after_sale['actions'] == [{'action':'sell','index':4}]
    assert len(after_sale['entries']) == 1
    receipt = after_sale['entries'][0]
    assert (receipt['category'], receipt['property'], receipt['actor']) == ('sale_proceeds', 4, 1)
    assert after_sale['cash'] == before_sale['cash'] + receipt['delta']
    assert sale_label == f'토지 매각 · {receipt["delta"]} G'
    expect(result).to_have_text(f'5번 · 토지 매각 완료 · 미소유 토지 · 매각대금 {receipt["delta"]} G')
    print(f'GP-7 land sale: result matches one sale_proceeds entry ({receipt["delta"]} G).')
    assert not errors, errors
    print('GP-7 cost, cancel/stale click, final validation, duplicate confirmation, context return and victory priority pass.')
    browser.close()
