import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3042/estate-tictactoe/')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM','/usr/bin/chromium'))
    for view,width,height in (
        [('normal',width,844) for width in (320,360,390,430)] +
        [('portrait',width,844) for width in (320,390,430)] +
        [('landscape',width,height) for width,height in ((667,375),(844,390),(932,430))] +
        [('desktop',width,height) for width,height in ((1024,768),(1366,768),(1920,1080))]
    ):
        touch = view!='desktop'
        page = browser.new_page(viewport={'width':width,'height':height},is_mobile=touch,has_touch=touch,reduced_motion='reduce')
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))

        def click(selector):
            node=page.locator(selector)
            node.tap() if touch else node.click()

        def tab(selector,label):
            click(selector)
            expect(page.locator('#drawerBody')).to_contain_text(label)

        def field(document,label,value):
            row=page.locator(f'#drawerBody {document}').filter(has_text=label).first
            expect(row).to_contain_text(value)

        def swipe():
            handle=page.locator('#drawer [data-swipe]').first
            box=handle.bounding_box()
            x,y=box['x']+box['width']/2,box['y']+box['height']/2
            if touch:
                cdp=page.context.new_cdp_session(page)
                cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
                cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y+80}]})
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                cdp.detach()
            else:
                page.mouse.move(x,y)
                page.mouse.down()
                page.mouse.move(x,y+80,steps=4)
                page.mouse.up()

        if view=='normal':
            page.goto(urljoin(BASE,'game/'))
        else:
            page.goto(urljoin(BASE,'settings/'))
            click('#launchDeveloper')
            page.fill('#developerCode','DMTEST')
            click('#developerAccessForm [type=submit]')
            click('#startTest')
            click(f'label:has(input[value="{view}"])')
            click('#viewForm button[type=submit]')
        click('#confirmReport')
        click('[data-system="ledger"]')
        field('.metric','장부 기준 총자산','1300 G')
        field('.metric','턴당 NOI','0 G')
        tab('[data-ac="2"]','+300 G')
        assert page.locator('#drawer .scroll').evaluate('e=>e.scrollTop')==0
        snapshot=page.evaluate('JSON.stringify(Game)')
        page.mouse.click(2,2)
        expect(page.locator('#drawer')).to_be_visible()
        assert page.evaluate('JSON.stringify(Game)')==snapshot
        swipe()
        expect(page.locator('#drawer')).to_be_hidden()
        click('[data-system="ledger"]')
        expect(page.locator('[data-ac="2"]')).to_have_attribute('aria-pressed','true')
        click('[data-system="invest"]')
        expect(page.locator('#drawerBody')).to_contain_text('평가 전')
        tab('[data-iv="1"]','평가 전')
        expect(page.locator('[data-factor-series]')).to_have_count(0)
        page.mouse.click(2,2)
        expect(page.locator('#drawer')).to_be_hidden()
        assert page.evaluate('JSON.stringify(Game)')==snapshot

        # Fixture the property mix and use only the existing actions and turn functions to create records.
        values=page.evaluate('''()=>{
          const own={owner:1,type:0,status:'A',age:0,landBasis:200,constructionBasis:300};
          Game.board[0]={...own,status:'D'};
          Game.board[1]={...own,type:3,status:'B'};
          Game.board[3]={...own,status:'C'};
          Game.board[7]={...own,owner:2,sale:{price:400}};
          const next=(rival)=>{
            finishTurn(Game);advanceDeveloper(Game);acknowledgeTurn(Game);
            rival?.();
            finishTurn(Game);advanceDeveloper(Game);acknowledgeTurn(Game);
          };
          if (!act(Game,1,'remodel').ok || !act(Game,4,'buy').ok) throw Error('fixture');
          next();
          const prior=Game.currentTurn.report.operatingBuildings.find(p=>p.index===1);
          if (!prior.remodelIncome || prior.basis!==610) throw Error('remodel payout snapshot');
          const before=developer(Game).work;
          const paid=maintainBatch(Game,[0,3]);
          if (!paid.ok || paid.cost!==50 || developer(Game).work!==before) throw Error('batch');
          if (!act(Game,7,'purchase').ok || !act(Game,3,'convert',2).ok) throw Error('fixture actions');
          const purchaseTurn=cashSummary(Game);
          const egi=Game.currentTurn.report.operatingTotal;
          if (purchaseTurn.closing!==developer(Game).cash) throw Error('cash reconciliation');
          renderPlay();
          return {cash:developer(Game).cash,assets:developer(Game).cash+Game.board
            .filter(p=>p.owner===1).reduce((sum,p)=>sum+propertyBasis(p),0),egi,noi:egi-50,
            payout:prior.remodelIncome,work:developer(Game).work};
        }''')
        click('[data-system="ledger"]')
        tab('[data-ac="0"]','장부 기준 총자산')
        field('.metric','장부 기준 총자산',f'{values["assets"]} G')
        field('.metric','턴당 NOI',f'{values["noi"]} G')
        assert page.locator('#drawer [data-noi]').count()==2
        tab('[data-ac="1"]','다음 턴 예상 운영수익')
        field('.line','운영비용 (OPEX)', '50 G')
        field('.line','순영업소득 (NOI)',f'{values["noi"]} G')
        tab('[data-ac="2"]','부동산 인수비')
        field('.line','부동산 인수비','−400 G')
        field('.line','기말/현재 현금',f'{values["cash"]} G')
        tab('[data-ac="3"]','자산 구성')
        assert page.locator('#drawer .assetbar span').count()==3
        assert abs(page.locator('#drawer .assetbar span').evaluate_all(
            'items=>items.reduce((sum, item)=>sum+parseFloat(item.style.width),0)')-100)<0.001
        expect(page.locator('#drawerBody')).to_contain_text('용도 전환·리모델링 누적 원가')
        tab('[data-ac="4"]','리모델링 효과')
        field('.line','이번 턴 모델상 추가 수익',f'{values["payout"]} G')
        field('.line','투입 비용','110 G')
        tab('[data-ac="5"]','LR-4')
        ids=page.locator('#drawer [data-entry-id]').evaluate_all('items=>items.map(e=>e.dataset.entryId)')
        assert len(ids)==len(set(ids))==page.evaluate('Game.journal.filter(e=>e.actor===1).length')

        click('[data-system="invest"]')
        tab('[data-iv="1"]','표시용 비율')
        assert page.locator('[data-factor-series]').count()==1
        assert page.locator('#drawer .track i').count()==6
        tab('[data-iv="2"]','이번 턴 실제 지급')
        tab('[data-iv="3"]','공식 산식이 미확정')
        expect(page.locator('#drawerBody')).to_contain_text('수익 배분과 투자금 상환은 미도입')
        assert page.locator('#drawer .track i').count()==0
        tab('[data-iv="4"]','턴별 확정 투자 평가 기록')
        assert page.locator('[data-evaluation-id]').count()==1
        payment=page.evaluate('Game.currentTurn.report.investment')
        if payment:
            field('.line','실제 지급',f'제{payment["turn"]}턴 · {payment["delta"]} G')
            field('.line','장부 기록',f'#{payment["id"]}')
        swipe()
        expect(page.locator('#drawer')).to_be_hidden()

        page.locator('[data-system="status"]').press('Enter')
        expect(page.locator('#managementPanel')).to_contain_text('완료 2')
        click('[data-management-mode="multi"]')
        click('[data-management="all"]')
        expect(page.locator('#targetCount')).to_have_text('2 / 2개')
        page.evaluate('developer(Game).cash=0;renderPlay()')
        expect(page.locator('[data-management="preview"]')).to_be_disabled()
        expect(page.locator('#managementPanel')).to_contain_text('자본 부족')
        click('[data-management="close"]')

        sale = page.evaluate('''cash=>{
          developer(Game).cash=cash;
          if (!act(Game,1,'list').ok) throw Error('listing');
          finishTurn(Game);advanceDeveloper(Game);acknowledgeTurn(Game);
          if (!act(Game,1,'purchase').ok) throw Error('rival purchase');
          const entry=Game.journal.findLast(e=>e.actor===1 && e.category==='property_sale');
          finishTurn(Game);advanceDeveloper(Game);acknowledgeTurn(Game);
          if (cashSummary(Game).closing!==developer(Game).cash) throw Error('external sale reconciliation');
          renderPlay();
          return entry.id;
        }''',values['cash'])
        click('[data-system="ledger"]')
        tab('[data-ac="5"]','상대 턴')
        expect(page.locator(f'[data-entry-id="{sale}"]')).to_have_count(1)
        click('#drawerClose')
        click('#endTurn')
        expect(page.locator('[data-review="summary"]')).to_have_attribute('aria-pressed','true')
        click('[data-review="invest"]')
        tab('[data-iv="4"]','턴별 확정 투자 평가 기록')
        assert page.locator('[data-evaluation-id]').count()==2
        click('#cancelEnd')
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        print(f'{view} {width}×{height}: financial data, graphs, gestures and maintenance passed',flush=True)
        page.close()
