import json
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('ESTATE_BASE_URL', 'http://127.0.0.1:3034/')
WIDTHS = (320, 360, 390, 430, 1280)
CHANGES = {
    'initialCash': 1500, 'investment.initial.amount': 420, 'landPrices.0': 333,
    'landPrices.1': 1, 'buildCost': 350, 'maintenance.B': 25, 'rent': 80,
    'investment.cap': 155, 'investment.weights.assetValue': 2,
    'residential.residents': 9, 'residential.rate': 7, 'office.residents': 10,
    'trade.landRefund': 62.5, 'trade.buildingPrice.B': 82.5
}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width in WIDTHS:
        touch = width < 500
        context = browser.new_context(viewport={'width': width, 'height': 844}, is_mobile=touch, has_touch=touch)
        context.grant_permissions(['clipboard-read', 'clipboard-write'])
        page = context.new_page()
        page.set_default_timeout(7000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda response: errors.append(response.url) if response.status >= 400 else None)

        def click(selector):
            node = page.locator(selector)
            node.tap() if touch else node.click()

        def fit():
            assert page.evaluate('document.documentElement.scrollWidth === innerWidth')

        def input_for(path):
            return page.locator(f'[id="balance-{path}"]')

        def fill(path, value):
            field = input_for(path)
            field.evaluate('(input) => input.closest("details").open=true')
            field.fill(str(value))

        def enter():
            click('#launchDeveloper')
            page.fill('#developerCode', 'DMTEST')
            click('#developerAccessForm [type=submit]')
            expect(page.locator('#home')).to_be_visible()

        def quick(index, action, amount):
            click(f'[data-tile="{index}"]')
            click(f'[data-quick-action="{action}"]')
            expect(page.locator('#quickActions fieldset')).to_contain_text(f'{amount} G')
            click('[data-quick-confirm]')
            if action=='purchase':
                click('[data-trade-review]')
                click('[data-trade-confirm]')
                click('[data-trade-return="board"]')

        for path in ('developer/', 'developer/guide/', 'developer/settings/'):
            page.goto(urljoin(BASE, path))
            expect(page).to_have_url(urljoin(BASE, 'settings/'))
            expect(page.locator('#launchDeveloper')).to_be_visible()
        page.goto(urljoin(BASE, 'guide/'))
        expect(page.locator('[data-guide-intro]')).to_be_visible()
        expect(page.locator('a[href*="github.com"],a[href*="tutorial"]')).to_have_count(0)
        rules_url = 'https://github.com/ksh0080/estate-tictactoe/blob/main/docs/GAME_RULES.md'
        click('a:has-text("시작 화면")')
        expect(page).to_have_url(BASE)
        page.goto(urljoin(BASE, 'settings/'))
        click('#launchDeveloper')
        page.fill('#developerCode', 'wrong')
        click('#developerAccessForm [type=submit]')
        expect(page.locator('#developerAccessMessage')).to_contain_text('올바르지 않습니다')
        click('#cancelDeveloper')
        expect(page.locator('#developerAccess')).to_be_hidden()
        enter()
        page.go_back()
        expect(page.locator('#launchDeveloper')).to_be_visible()
        page.go_forward()
        expect(page.locator('#home')).to_be_visible()
        fit()
        assert page.locator('#hero').evaluate('(img) => img.naturalWidth > 0')
        page.reload()
        expect(page.locator('#home')).to_be_visible()
        rows = page.locator('#home nav').evaluate('''nav=>{
          const items=Array.from(nav.children,e=>e.getBoundingClientRect());
          return {
            rowCount:new Set(items.map(r=>r.top)).size,
            full:items[0].width===items[5].width,
            pairs:items[1].top===items[2].top && items[3].top===items[4].top &&
              items.slice(1,5).every(r=>r.width===items[1].width),
            spans:items[0].left===items[1].left && items[0].right===items[2].right
          };
        }''')
        assert rows == {'rowCount':4,'full':True,'pairs':True,'spans':True}, rows
        click('#openBalance')
        fit()
        expect(input_for('initialCash')).to_have_value('1000')
        fill('residential.residents', 19)
        click('#balanceForm [type=submit]')
        expect(page.locator('#balanceMessage')).to_contain_text('최대 수용량')
        fill('initialCash', -1)
        click('#balanceForm [type=submit]')
        expect(page.locator('#balanceMessage')).to_contain_text('허용 범위')
        click('#resetBalance')
        expect(input_for('initialCash')).to_have_value('1000')
        fill('initialCash', 1400)
        click('[data-reset="initialCash"]')
        expect(input_for('initialCash')).to_have_value('1000')
        for path, value in CHANGES.items():
            fill(path, value)
        fit()
        expect(page.locator('#balanceStatus')).to_contain_text('저장하지 않은 변경사항이 있습니다')
        click('#balanceForm [type=submit]')
        expect(page.locator('#balanceMessage')).to_contain_text('저장했습니다')
        click('#balance [data-export]')
        payload = json.loads(page.input_value('#exportText'))
        assert payload['gameVersion'] == '0.6.2' and payload['mode'] == 'developer' and payload['schemaVersion'] == 1
        assert payload['defaults']['trade']['landRefund'] == .7 and payload['current']['trade']['landRefund'] == .625
        assert {entry['path'] for entry in payload['changes']} == {'Config.economy.'+path for path in CHANGES}
        assert 'DMTEST' not in json.dumps(payload)
        click('#copyBalance')
        expect(page.locator('#exportMessage')).to_contain_text('복사했습니다')
        assert json.loads(page.evaluate('navigator.clipboard.readText()')) == payload
        with page.expect_download() as download:
            click('#downloadBalance')
        assert json.loads(download.value.path().read_text()) == payload
        click('#developerExport form button')
        click('#backToDeveloper')
        click('#home [data-export]')
        assert json.loads(page.input_value('#exportText'))['changes'] == payload['changes']
        click('#developerExport form button')
        click('#home a[href="./guide/"]')
        expect(page).to_have_url(urljoin(BASE, 'developer/guide/'))
        expect(page.locator('a[href="../tutorial/"]')).to_be_visible()
        expect(page.locator('a[href="../rules/"]')).to_be_visible()
        expect(page.locator(f'a[href="{rules_url}"]')).to_be_visible()
        page.reload()
        expect(page.locator(f'a[href="{rules_url}"]')).to_be_visible()
        fit()
        # The rule resource keeps its original destination and browser Back keeps the session.
        page.route(rules_url, lambda route: route.fulfill(body='게임 규칙 자료'))
        click(f'a[href="{rules_url}"]')
        expect(page).to_have_url(rules_url)
        page.go_back()
        expect(page.locator(f'a[href="{rules_url}"]')).to_be_visible()
        click('a:has-text("시작 화면")')
        expect(page).to_have_url(urljoin(BASE, 'developer/'))
        click('#home a[href="./settings/"]')
        expect(page).to_have_url(urljoin(BASE, 'developer/settings/'))
        expect(page.locator('#launchDeveloper')).to_have_count(0)
        expect(page.locator('#developerDisplayTitle')).to_be_visible()
        page.reload()
        expect(page.locator('#developerDisplayTitle')).to_be_visible()
        fit()
        page.go_back()
        expect(page.locator('#home')).to_be_visible()
        page.go_forward()
        expect(page.locator('#developerDisplayTitle')).to_be_visible()
        click('a:has-text("시작 화면")')
        expect(page).to_have_url(urljoin(BASE, 'developer/'))
        click('#openBalance')
        expect(input_for('initialCash')).to_have_value('1500')
        click('#backToDeveloper')
        click('#startTest')
        click('#viewForm button[type=submit]')
        expect(page.locator('#developerGameBadge')).to_be_visible()
        expect(page.locator('#report')).to_be_visible()
        assert page.evaluate('developer(Game,1).cash===1920 && developer(Game,2).cash===1500')
        game_url = page.url
        page.reload()
        expect(page.locator('#developerGameBadge')).to_be_visible()
        click('#confirmReport')
        quick(0, 'buy', 333)
        expect(page.locator('#plan')).to_be_disabled()
        expect(page.locator('[data-quick-action="build"]')).to_be_disabled()
        expect(page.locator('#quickActionReason')).to_have_text('이번 턴 구입 완료')
        assert page.evaluate('Game.journal.at(-1).delta===-333 && Game.board[0].landBasis===333')
        fit()
        assert page.evaluate('document.querySelector("#board").getBoundingClientRect().width<=(document.querySelector("#play").dataset.view==="desktop"?640:320)')
        # Put both developers into the same cost comparison without waiting for multiple setup rounds.
        page.evaluate('''()=>{
          const enemy={owner:2,landBasis:333};
          Game.board=Array.from({length:9},()=>({...enemy}));
          Game.board[0]={owner:1,landBasis:333};
          Game.board[1]={owner:0};
          Game.currentTurn.planUsed=false;
          renderPlay();
        }''')
        quick(0, 'build', 350)
        click('#endTurn')
        click('[data-review="status"]')
        click('#confirmEnd')
        expect(page.locator('#report')).to_be_visible(timeout=12000)
        assert page.evaluate('''Game.turn===2 &&
          Game.journal.some(e=>e.actor===2 && e.category==='initial_investment' && e.delta===420) &&
          Game.journal.some(e=>e.actor===2 && (e.delta===-350 || e.delta===-1)) &&
          Game.journal.some(e=>e.actor===1 && e.category==='investor_payment' && e.delta===155) &&
          Game.journal.some(e=>e.actor===1 && e.category==='operating_income' && e.delta===80)''')
        click('#confirmReport')
        click('[data-system=ledger]')
        click('[data-ac="2"]')
        expect(page.locator('#drawer')).to_contain_text('155 G')
        click('#drawerClose')
        page.evaluate('''()=>{
          Game.board[0].status='B';
          Game.board[1]={owner:1,type:1,status:'A'};
          Game.board[4]={owner:1,type:3,status:'A'};
          Game.board[3]={owner:2,type:2,status:'B',landBasis:200,constructionBasis:300};
          renderPlay();
        }''')
        quick(0, 'maintain', 25)
        assert page.evaluate('''operatingEconomy(Game.board)[4].residents===18 &&
          operatingEconomy(Game.board)[4].amount===176 && listingPrice(Game.board[3])===412 &&
          Config.economy.trade.landRefund===.625 && rivalRules.economy===Config.economy''')
        page.evaluate("""()=>{
          Game.board[3].sale={price:listingPrice(Game.board[3])};
          Game.board[5]={owner:1,landBasis:200};
          renderPlay();
        }""")
        quick(3, 'purchase', 412)
        assert page.evaluate("""Game.board[3].owner===1 && Game.journal.at(-2).delta===-412 &&
          act(Game,5,'sell').ok && Game.journal.at(-1).delta===125""")
        # Local saved values can change without mutating the current or reloaded test snapshot.
        page.evaluate('''()=>{
          const data=DeveloperMode.load(DefaultConfig.economy).economy;
          data.buildCost=399;
          DeveloperMode.save(data,DefaultConfig.economy);
        }''')
        assert page.evaluate('Config.economy.buildCost') == 350
        page.reload()
        expect(page.locator('#developerGameBadge')).to_be_visible()
        assert page.evaluate('Config.economy.buildCost') == 350
        expect(page.locator('#report')).to_be_hidden()
        click('#reopenReport')
        click('#confirmReport')
        page.evaluate('Game.result={winner:1,reason:"테스트 판 종료"};renderPlay()')
        click('#outcome a.primary')
        click('#viewForm button[type=submit]')
        expect(page.locator('#report')).to_be_visible()
        assert page.url != game_url and page.evaluate('Config.economy.buildCost===399 && Game.turn===1')
        click('#confirmReport')
        click('#back')
        click('#openBalance')
        expect(input_for('buildCost')).to_have_value('399')
        click('#backToDeveloper')
        click('#exitDeveloper')
        expect(page.locator('#home')).to_be_visible()
        page.goto(urljoin(BASE, 'developer/settings/'))
        expect(page).to_have_url(urljoin(BASE, 'settings/'))
        page.goto(game_url)
        expect(page.locator('#developerGameBadge')).to_be_hidden()
        assert page.evaluate('Config===DefaultConfig && developer(Game,1).cash===1300')
        page.goto(urljoin(BASE, 'dev/'))
        assert page.evaluate('Config===DefaultConfig && developer(Game,1).cash===1300')
        page.goto(urljoin(BASE, 'settings/'))
        enter()
        click('#openBalance')
        expect(input_for('buildCost')).to_have_value('399')
        # Corrupt or obsolete storage must never reach the engine.
        assert page.evaluate('''()=>{
          const key='estate-tictactoe.developer.settings';
          const defaults=DefaultConfig.economy;
          const original=localStorage.getItem(key);
          const invalid=[
            '{"schemaVersion":0}', 'not JSON',
            JSON.stringify({schemaVersion:1,economy:{...defaults,landPrices:[1,2]}}),
            JSON.stringify({schemaVersion:1,economy:{...defaults,buildCost:NaN}}),
            JSON.stringify({schemaVersion:1,economy:{...defaults,buildCost:Infinity}}),
            JSON.stringify({schemaVersion:1,economy:{...defaults,buildCost:-1}})
          ];
          try {
            return invalid.every(raw=>{
              localStorage.setItem(key,raw);
              const loaded=DeveloperMode.load(defaults);
              return loaded.warning && loaded.economy.buildCost===300;
            });
          } finally { localStorage.setItem(key,original); }
        }''')
        page.goto(urljoin(BASE, 'game/'))
        assert page.evaluate('Config===DefaultConfig && developer(Game,1).cash===1300')
        assert not errors, errors
        context.close()
        print(f'{width}px developer access, settings, export, snapshot, economy, AI and normal-mode isolation pass', flush=True)
