from playwright.sync_api import expect, sync_playwright

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':1366,'height':768})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://127.0.0.1:3044/estate-tictactoe/game/?new=1')
    page.click('#confirmReport')
    page.evaluate("""() => {
      const building={owner:1,type:1,status:'A',landBasis:250,constructionBasis:300};
      Game.board[0]={...building};
      Game.board[1]={...building,owner:2,type:3};
      Game.board[2]={...building,owner:2,type:2};
      renderPlay();
    }""")
    start=page.evaluate('JSON.stringify(Game)')
    page.click('[data-tile="0"]')
    page.click('[data-quick-action="remodel"]')
    page.click('[data-quick-details]')
    expected=page.evaluate("""() => {
      const after=structuredClone(Game);
      if (!act(after,0,'remodel').ok) throw Error('fixture invalid');
      const before=operatingEconomy(Game.board), next=operatingEconomy(after.board);
      return `입주민 ${before[1].residents} → ${next[1].residents}`;
    }""")
    detail=page.locator('#gp7-detail-remodel')
    expect(detail).to_contain_text(expected)
    expect(detail.get_by_role('img', name='3×3 지도 · 1번 부동산')).to_be_visible()
    assert start==page.evaluate('JSON.stringify(Game)')
    assert not errors,errors
    print('R03: affected rival property and rendered map match the cloned engine result without mutating game state.')
