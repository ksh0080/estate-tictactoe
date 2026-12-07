from gp7_controls import expand_action
import os
from playwright.sync_api import sync_playwright, expect

url = os.environ.get('ESTATE_GAME_URL', 'http://127.0.0.1:3001/estate-tictactoe/game/')
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM', '/usr/bin/chromium'))
    for width in (320, 360, 390, 430, 1280):
        mobile = width < 500
        page = browser.new_page(viewport={'width':width,'height':844}, is_mobile=mobile, has_touch=mobile)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def click(selector):
            target = page.locator(selector)
            target.tap() if mobile else target.click()

        def check_reason(action, expected):
            expand_action(page, f'#actionBody [data-property-action="{action}"]')
            button = page.locator(f'#actionBody [data-property-action="{action}"]')
            expect(button).to_be_disabled()
            reason = button.locator('..').locator('.action-reason')
            expect(reason).to_have_text(expected)
            assert reason.bounding_box()['x'] < button.bounding_box()['x']
            quick = page.locator(f'[data-quick-action="{action}"]')
            expect(quick).to_be_disabled()
            quick.press('Enter')
            expect(page.locator('#quickActions .action-reason')).to_have_text(expected)
            expect(page.locator('[data-quick-confirm]')).to_be_disabled()
            click('[data-quick-cancel]')

        page.goto(url)
        expect(page.locator('#reportBody')).to_contain_text('초기 시드머니')
        expect(page.locator('#reportBody')).to_contain_text('1300 G')
        click('[data-report="investment"]')
        expect(page.locator('#reportBody')).to_contain_text('이전 턴 평가 없음')
        expect(page.locator('#reportBody')).to_contain_text('초기 투자')
        expect(page.locator('#reportBody')).to_contain_text('300 G')
        click('#confirmReport')
        assert page.evaluate('Game.journal.length===1 && developer(Game).cash===1300')
        deed_position = '.boardwrap + #deed' if mobile else '.landscape-right > #deed'
        expect(page.locator(deed_position)).to_have_count(1)
        if mobile:
            expect(page.locator('#deed')).to_be_hidden()
        else:
            expect(page.locator('#deed')).to_contain_text('게임판에서 부동산을 선택하세요.')
        assert page.locator('#deed').count() == 1
        main = page.locator('#plan').bounding_box()
        report = page.locator('#reopenReport').bounding_box()
        finish = page.locator('#endTurn').bounding_box()
        assert report['width'] < main['width'] and report['height'] >= 44
        assert page.locator('#reopenReport .control-face').bounding_box()['height'] < main['height']
        assert report['height'] == finish['height']
        if mobile:
            assert report['width'] == finish['width']
        else:
            expect(page.locator('.board-turn-controls .turn-buttons button')).to_have_count(2)
        page.evaluate('window.scrollTo(0,0)')
        click('[data-tile="0"]')
        assert page.evaluate('scrollY===0')
        expect(page.locator('#deed')).to_contain_text('1번')
        board = page.locator('#board').bounding_box()
        deed = page.locator('#deed').bounding_box()
        if mobile:
            assert board['y'] + board['height'] <= deed['y']
        else:
            assert board['x'] + board['width'] <= deed['x']
        page.evaluate('developer(Game).cash=200;renderPlay()')
        check_reason('buy', '자본 부족 (50 G)')
        assert page.evaluate('Game.journal.length===1')
        page.evaluate('developer(Game).cash=250;renderPlay()')
        expect(page.locator('[data-quick-action="buy"]')).to_be_enabled()
        expect(page.locator('#quickActions .action-reason')).to_have_count(0)
        click('[data-quick-action="buy"]')
        click('[data-quick-confirm]')
        expect(page.locator('#plan')).to_be_disabled()
        expect(page.locator('#actionPanel')).to_be_hidden()
        expect(page.locator('[data-quick-action="build"]')).to_be_disabled()
        expect(page.locator('#quickActions .action-reason')).to_have_text('이번 턴 구입 완료 · 외 1건')

        # Test-only fixture, with the normal turn processing and report generation.
        page.evaluate('''()=>{
          developer(Game).cash=1000;
          Game.board[0]={owner:1,type:3,level:Config.economy.remodeling.length,status:'B',age:1,maintainedThisTurn:true};
          finishTurn(Game);advanceDeveloper(Game);acknowledgeTurn(Game);
          finishTurn(Game);advanceDeveloper(Game);renderPlay();openReport();
        }''')
        expect(page.locator('#reportBody')).to_contain_text('경영 요약')
        click('[data-report="income"]')
        expect(page.locator('#reportBody')).to_contain_text('등급 보정')
        click('[data-report="investment"]')
        expect(page.locator('#reportBody')).to_contain_text('일반 투자')
        expect(page.locator('#reportBody')).to_contain_text('제한 적용')
        expect(page.locator('#reportBody')).to_contain_text('턴 시작 시 예약액')
        expect(page.locator('#reportBody')).to_contain_text('이번 턴 실제 지급')
        start_cash, start_entries, operating, investment = page.evaluate(
            '[developer(Game).cash,Game.journal.length,Game.currentTurn.report.operatingTotal,Game.currentTurn.report.investment.delta]'
        )
        click('#confirmReport')
        click('[data-system="ledger"]')
        click('[data-ac="2"]')
        expect(page.locator('#drawerBody')).to_contain_text(f'+{operating} G')
        expect(page.locator('#drawerBody')).to_contain_text(f'+{investment} G')
        click('#drawerClose')
        click('[data-system="invest"]')
        click('[data-iv="2"]')
        expect(page.locator('#drawerBody')).to_contain_text(f'{investment} G')
        click('#drawerClose')
        click('#reopenReport')
        click('#confirmReport')
        assert page.evaluate('[developer(Game).cash,Game.journal.length]') == [start_cash,start_entries]
        click('[data-tile="0"]')
        check_reason('remodel', '최대 단계 도달')
        page.evaluate('developer(Game).work=0;Game.board[0].maintainedThisTurn=true;renderPlay()')
        check_reason('remodel', '최대 단계 도달 · 외 1건')
        expand_action(page,'#actionBody [data-property-action="remodel"]')
        page.locator('#actionBody [data-property-action="remodel"]').press('Enter')
        expect(page.locator('#actionBody .restriction-details')).to_contain_text('작업 재화 부족')
        check_reason('maintain', '이번 턴 관리 완료')
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert not errors, errors
        print(f'{width}px: deed, action reasons, control sizes, accounting/report and reopen pass', flush=True)
        page.close()
