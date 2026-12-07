"""Exercise approved GP-8 document flow in six isolated Chromium contexts."""
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('ESTATE_BASE_URL', 'http://127.0.0.1:3044/estate-tictactoe/')
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for dev in (False, True):
        for view, width, height in [('portrait',390,844),('landscape',844,390),('desktop',1366,768)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=view!='desktop',has_touch=view!='desktop')
            page.set_default_timeout(8000)
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            if dev:
                page.goto(urljoin(BASE,'settings/'))
                page.click('#launchDeveloper')
                page.fill('#developerCode','DMTEST')
                page.click('#developerAccessForm [type=submit]')
                page.click('#startTest')
                page.locator(f'label:has(input[value="{view}"])').click()
                page.click('#viewForm button[type=submit]')
            else:
                page.goto(urljoin(BASE,'game/?new=1'))
            expect(page.locator('#play')).to_have_attribute('data-view',view)
            page.click('#confirmReport')
            page.evaluate("""() => {
                const building={owner:1,type:0,status:'A',landBasis:250,constructionBasis:300};
                Game.board[0]=building;
                Game.board[4]={...building,owner:2,sale:{price:450}};
                renderPlay();
            }""")
            game=lambda: page.evaluate('JSON.stringify(Game)')
            start=game()
            page.click('[data-system="trade"]')
            body=page.locator('#drawerBody')
            expect(body).to_contain_text('등록 매물 1건')
            page.select_option('[data-trade-filter]','own')
            expect(body).to_contain_text('표시할 등록 매물이 없습니다.')
            page.click('[data-trade-extra] summary')
            page.click('[data-trade-index="0"]')
            expect(body).to_contain_text('매물 등록 명세서')
            page.click('[data-trade-review]')
            page.click('[data-trade-cancel]')
            assert game()==start
            page.click('[data-trade-review]')
            page.click('[data-trade-confirm]')
            expect(body).to_contain_text('현금 이동 없음')
            assert page.evaluate('Game.board[0].sale.price===listingPrice(Game.board[0])&&Game.currentTurn.actions.length===1')
            page.click('[data-trade-return="list"]')
            expect(page.locator('[data-trade-filter]')).to_have_value('own')
            page.click('[data-trade-index="0"]')
            expect(body).to_contain_text('같은 턴에는 이 행동을 되돌릴 수 없습니다')
            expect(page.locator('[data-trade-review]')).to_be_disabled()
            page.click('[data-trade-return="list"]')
            page.select_option('[data-trade-filter]','rival')
            page.click('[data-trade-index="4"]')
            page.click('[data-trade-extra] summary')
            expect(body).to_contain_text('보유 부동산 장부 원가')
            page.click('[data-trade-review]')
            if view!='desktop':
                page.set_viewport_size({'width':height,'height':width})
                expect(page.locator('[data-trade-confirm]')).to_be_visible()
                page.set_viewport_size({'width':width,'height':height})
            page.evaluate('developer(Game).cash=0')
            failed=game()
            page.click('[data-trade-confirm]')
            expect(body).to_contain_text('자본 부족')
            assert game()==failed
            page.evaluate('developer(Game).cash=1300;renderTrade()')
            page.click('[data-trade-review]')
            page.locator('[data-trade-confirm]').evaluate('button=>{button.click();button.click()}')
            expect(body).to_contain_text('요약 영수증')
            expect(body).to_contain_text('450 G')
            assert page.evaluate("""Game.board[4].owner===1 && Game.board[4].sale===null &&
              developer(Game).cash===850 && Game.currentTurn.actions.filter(e=>e.action==='purchase').length===1 &&
              Game.journal.filter(e=>e.category==='property_purchase'&&e.delta===-450).length===1 &&
              Game.journal.filter(e=>e.category==='property_sale'&&e.delta===450).length===1""")
            page.click('[data-trade-return="board"]')
            expect(page.locator('#deed')).to_have_attribute('data-property','4')
            expect(page.locator('[data-tile="4"] [stroke="#41634D"]')).to_have_count(1)
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
            page.reload()
            assert page.evaluate("Game.board[4].owner===1 && developer(Game).cash===850")
            assert page.evaluate("Game.journal.filter(e=>e.category==='property_purchase'&&e.delta===-450).length===1")
            assert not errors,errors
            print('developer' if dev else 'normal',view,'ledger, filters, details, cancel, final validation, receipt and return PASS',flush=True)
            page.close()

    page = browser.new_page()
    page.goto(urljoin(BASE, 'game/?new=1'))
    page.click('#confirmReport')
    page.evaluate("""() => {
      const building={owner:1,type:0,status:'A',landBasis:250,constructionBasis:300};
      Game.board[0]={...building};
      Game.board[1]={...building};
      Game.board[2]={...building,owner:2,sale:{price:450}};
      renderPlay();
    }""")
    page.click('[data-system="trade"]')
    page.click('[data-trade-index="2"]')
    page.click('[data-trade-review]')
    page.click('[data-trade-confirm]')
    expect(page.locator('#outcomeTitle')).to_have_text('승리')
    expect(page.locator('#drawer')).to_be_hidden()
    assert page.evaluate("Game.journal.filter(e=>e.category==='property_purchase').length===1")
    print('GP-8 victory before receipt and single payment PASS')
