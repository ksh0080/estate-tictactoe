"""Exercise approved GP-2/3 presentation against existing game state and actions."""
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE=os.environ.get('ESTATE_BASE_URL','http://127.0.0.1:3042/estate-tictactoe/')

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM','/usr/bin/chromium'))
    for view,width,height in [('normal',320,740),('portrait',390,844),('landscape',844,390),('desktop',1366,768)]:
        page=browser.new_page(viewport={'width':width,'height':height},is_mobile=view!='desktop',has_touch=view!='desktop')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        if view=='normal':
            page.goto(urljoin(BASE,'game/'))
        else:
            page.goto(urljoin(BASE,'settings/'))
            page.click('#launchDeveloper')
            page.fill('#developerCode','DMTEST')
            page.click('#developerAccessForm [type=submit]')
            page.click('#startTest')
            page.locator(f'label:has(input[value="{view}"])').click()
            page.click('#viewForm button[type=submit]')
        page.click('#confirmReport')
        expect(page.locator('.gp2-card.player')).to_contain_text('Atlas')
        expect(page.locator('.gp2-card.rival')).to_contain_text('Terra')
        assert '예상 운영수익' not in page.locator('#rivalStats').inner_text()
        page.click('.gp2-summary summary')
        for actor in ('player','rival'):
            card=page.locator(f'.gp2-card.{actor}')
            widths=card.evaluate("""card => {
              const width = element => element.getBoundingClientRect().width;
              const stats = card.querySelector('.stats');
              const padding = getComputedStyle(stats);
              const kpis = card.querySelector('.gp2-kpis');
              return {
                content: width(stats) - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight),
                kpis: width(kpis), counts: width(card.querySelector('.gp2-counts')),
                cells: [...kpis.children].map(width),
                summary: card.querySelector('.gp2-summary')?.getBoundingClientRect().width,
                fits: stats.scrollWidth === stats.clientWidth,
                background: getComputedStyle(card).backgroundColor,
                stripe: getComputedStyle(card).borderInlineStartColor
              };
            }""")
            assert widths['fits'], (view,actor,widths)
            assert abs(widths['kpis']-widths['content'])<1, (view,actor,widths)
            assert abs(widths['counts']-widths['content'])<1, (view,actor,widths)
            assert widths['background']=='rgb(248, 247, 234)', (view,actor,widths)
            if actor=='player':
                assert abs(widths['cells'][0]-widths['cells'][1])<1, (view,actor,widths)
                assert abs(widths['summary']-widths['content'])<1, (view,actor,widths)
                assert widths['stripe']=='rgb(101, 140, 167)', (view,actor,widths)
            else:
                assert abs(widths['cells'][0]-widths['content'])<1, (view,actor,widths)
                assert widths['stripe']=='rgb(177, 125, 96)', (view,actor,widths)
            print(view,actor,'GP-2 full-width layout and palette passed',flush=True)
        expect(page.locator('.gp2-summary')).to_contain_text('이번 턴 실제 운영 지급')
        expect(page.locator('#playerStats')).to_contain_text('예상 운영수익')
        expect(page.locator('.gp2-summary')).to_contain_text('미이행 건물 유지보수 비용')
        expect(page.locator('.gp2-summary')).to_contain_text('실제 NOI')
        expect(page.locator('.gp2-summary')).to_contain_text('현재 조건 예상 NOI')
        expect(page.locator('.gp2-summary')).to_contain_text('턴 종료 예상 EGI')
        expect(page.locator('.gp2-summary')).not_to_contain_text('잠정 예상 NOI')
        page.click('[data-gp2-system="ledger"]')
        expect(page.locator('[data-ac="1"]')).to_have_attribute('aria-pressed','true')
        page.click('#drawerClose')
        expect(page.locator('.gp2-summary')).to_have_attribute('open','')
        page.evaluate("""()=>{
          const building={type:0,status:'A',landBasis:200,constructionBasis:300};
          Game.board[1]={...building,owner:2,type:1};
          Game.board[4]={...building,owner:1,type:3};
          Game.board[7]={...building,owner:2,type:2,sale:{price:530}};
          developer(Game).work=0;
          renderPlay();
        }""")
        page.evaluate("""()=>{
          Game.board[4].maintainedThisTurn=true;
          renderPlay();
        }""")
        summary=page.locator('.gp2-summary')
        expect(summary.locator('.line').filter(has_text='예상 OPEX')).to_contain_text('10 G')
        expect(summary.locator('.line').filter(has_text='미이행 건물 유지보수 비용')).to_contain_text('0 G')
        page.evaluate("""()=>{
          const report=Game.currentTurn.report;
          Game.currentTurn.report=null;
          renderDeveloperCards();
          Game.currentTurn.report=report;
        }""")
        expect(summary.locator('.line').filter(has_text='실제 NOI')).to_contain_text('미산정')
        page.evaluate('renderDeveloperCards()')
        expect(page.locator('.gp2-work')).to_have_text('0/1')
        page.click('[data-tile="4"]')
        page.click('.gp3-expand summary')
        expect(page.locator('.gp3-map span')).to_have_count(9)
        page.click('[data-deed-tab="1"]')
        expect(page.locator('.gp3-detail')).to_contain_text('입주민 / 수용량')
        expect(page.locator('.gp3-detail')).to_contain_text('현재 예상 운영수익')
        expect(page.locator('.gp3-detail')).to_contain_text('다음 유지보수 비용')
        expect(page.locator('.gp3-detail')).not_to_contain_text('NOI')
        expect(page.locator('.gp3-detail')).to_contain_text('기록 없음')
        page.click('[data-deed-tab="2"]')
        expect(page.locator('.gp3-donut')).to_be_visible()
        expect(page.locator('.gp3-detail')).to_contain_text('500 G')
        page.click('[data-deed-tab="3"]')
        expect(page.locator('.gp3-map [data-direction="in"]')).to_have_count(1)
        expect(page.locator('.gp3-map [data-direction="out"]')).to_have_count(1)
        page.locator('.gp3-detail details').first.locator('summary').click()
        page.click('[data-deed-preview="1"]')
        expect(page.locator('#deed')).to_have_attribute('data-property','4')
        page.click('[data-deed-move="1"]')
        expect(page.locator('#deed')).to_have_attribute('data-property','1')
        expect(page.locator('[data-deed-tab="3"]')).to_have_attribute('aria-pressed','true')
        if view=='portrait':
            page.set_viewport_size({'width':844,'height':390})
            expect(page.locator('#play')).to_have_attribute('data-view','landscape')
            expect(page.locator('#deed')).to_have_attribute('data-property','1')
            expect(page.locator('[data-deed-tab="3"]')).to_have_attribute('aria-pressed','true')
        page.click('[data-deed-tab="4"]')
        expect(page.locator('.gp3-detail')).to_contain_text('직접 거래할 수 없습니다')
        page.click('[data-tile="7"]')
        expect(page.locator('.gp3-detail')).to_contain_text('530 G')
        model=page.evaluate('JSON.stringify(Game)')
        page.click('[data-deed-action="purchase"]')
        expect(page.locator('#drawerBody')).to_contain_text('GP-8 · 건물 매입 명세서')
        page.click('[data-trade-review]')
        page.click('[data-trade-cancel]')
        page.click('#drawerLegacyClose')
        assert page.evaluate('JSON.stringify(Game)')==model
        page.evaluate("""()=>{
          const building={owner:1,type:0,status:'A',landBasis:200,constructionBasis:300};
          Game.board[0]={owner:1,landBasis:250};
          Game.board[3]=building;
          Game.board[6]={...building,sale:{price:500}};
          renderPlay();
        }""")
        for index,action,system in [(2,'buy','GP-7'),(0,'sell','GP-7'),(3,'list','GP-7'),(6,'unlist','GP-8')]:
            page.click(f'[data-tile="{index}"]')
            before=page.evaluate('JSON.stringify(Game)')
            page.click(f'[data-deed-action="{action}"]')
            if system=='GP-8':
                expect(page.locator('#drawerBody')).to_contain_text('GP-8 · 매물 취소 명세서')
                page.click('[data-trade-review]')
                page.click('[data-trade-cancel]')
                page.click('#drawerLegacyClose')
            else:
                expect(page.locator('#propertyConfirmTitle')).to_contain_text(system)
                page.click('#cancelProperty')
            assert page.evaluate('JSON.stringify(Game)')==before
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert not errors,errors
        page.close()
        print(view,'GP-2 data disclosure, GP-3 tabs, relationship travel and transaction confirmation passed',flush=True)
