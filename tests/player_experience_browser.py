"""Exercise safe saves, recovery and action explanations in the real game UI."""
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright

BASE=os.environ.get('ESTATE_BASE_URL','http://127.0.0.1:3042/estate-tictactoe/')
KEY='estate-tictactoe.play.normal'


with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv('ESTATE_CHROMIUM','/usr/bin/chromium'))
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))

    def tap(selector):
        page.locator(selector).tap()

    def saved():
        return page.evaluate('(key)=>localStorage.getItem(key)',KEY)

    page.goto(BASE)
    expect(page.locator('#continueGame')).to_be_disabled()
    tap('#start')
    tap('a[href="game/?new=1"]')
    expect(page.locator('#report')).to_be_visible()
    initial=page.evaluate('JSON.stringify(Game)')
    page.reload()
    assert page.evaluate('JSON.stringify(Game)')==initial
    tap('#confirmReport')
    expect(page.locator('#gameSaveStatus')).to_have_attribute('aria-label','저장 완료')
    original=saved()
    tap('[data-tile="4"]')
    tap('[data-quick-action="buy"]')
    tap('[data-quick-cancel]')
    assert saved()==original
    tap('[data-quick-action="buy"]')
    tap('[data-quick-confirm]')
    page.evaluate("document.querySelector('[data-quick-confirm]')?.click()")
    checkpoint=saved()
    assert checkpoint!=original
    assert page.evaluate("Game.journal.filter(e=>e.category==='land_purchase').length===1")
    tap('[data-tile="4"]')
    expect(page.locator('[data-quick-action="build"]')).to_have_attribute('aria-disabled','true')
    page.locator('[data-quick-action="build"]').press('Enter')
    expect(page.locator('#actionBody')).to_contain_text('이번 턴 구입 완료')
    assert saved()==checkpoint

    tap('#endTurn')
    tap('[data-review="status"]')
    tap('#cancelEnd')
    assert saved()==checkpoint
    tap('#endTurn')
    tap('[data-review="status"]')
    tap('#confirmEnd')
    page.reload()
    expect(page.locator('#report')).to_be_visible(timeout=12000)
    assert page.evaluate("Game.turn===2 && Game.turnRecords.filter(turn=>turn.actor===2).length===1")
    after_rival=page.evaluate('JSON.stringify(Game)')
    page.reload()
    assert page.evaluate('JSON.stringify(Game)')==after_rival
    tap('#confirmReport')
    tap('[data-tile="4"]')
    tap('[data-quick-action="build"]')
    tap('[data-quick-confirm]')
    assert page.evaluate('Game.board[4].type===0')

    tap('#back')
    expect(page.locator('#continueGame')).to_be_enabled()
    tap('#start')
    expect(page.locator('#replaceGameWarning')).to_be_visible()
    checkpoint=saved()
    tap('#cancelStart')
    assert saved()==checkpoint
    tap('#continueGame')
    expect(page.locator('#gameSaveStatus')).to_be_visible()
    assert page.evaluate('Game.board[4].type===0')

    page.evaluate('''key=>{
      const slot=JSON.parse(localStorage.getItem(key));
      slot.current.payload='corrupt';
      localStorage.setItem(key,JSON.stringify(slot));
    }''',KEY)
    tap('#back')
    expect(page.locator('#continueGame')).to_contain_text('복구 가능')
    page.once('dialog',lambda dialog:dialog.accept())
    tap('#continueGame')
    expect(page.locator('#gameSaveStatus')).to_be_visible()
    assert page.evaluate('Game.board[4].owner===1')
    assert page.evaluate('GameSave.inspect("normal").status')=='ready'

    # A failed overwrite leaves the existing envelope byte-for-byte intact.
    tap('#back')
    expect(page.locator('#home')).to_be_visible()
    checkpoint=saved()
    page.add_init_script("""if (new URLSearchParams(location.search).has('new')) {
      const save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value) {
        if (key==='estate-tictactoe.play.normal') throw new DOMException('test quota','QuotaExceededError');
        return save.call(this,key,value);
      };
    }""")
    tap('#start')
    tap('a[href="game/?new=1"]')
    expect(page.locator('#gameSaveDetails')).to_contain_text('저장 공간이 부족')
    assert saved()==checkpoint
    assert not errors,errors
    print('normal: initial payment, actions, duplicate protection, rival reload, resume, recovery and quota passed')

    # The first successful replacement clears the previous game's backup.
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.goto(BASE)
    tap('#start')
    tap('a[href="game/?new=1"]')
    tap('#confirmReport')
    original_id=page.evaluate('GameSave.inspect("normal").state.id')
    tap('#back')
    expect(page.locator('#home')).to_be_visible()
    tap('#start')
    tap('a[href="game/?new=1"]')
    expect(page.locator('#report')).to_be_visible()
    assert page.evaluate('GameSave.inspect("normal").state.id')!=original_id
    assert page.evaluate('GameSave.inspect("normal").slot.previous') is None
    tap('#confirmReport')
    page.evaluate('''()=>{
      for (const index of [0,1]) Game.board[index]={owner:1,type:0,status:'A',constructionBasis:300,landBasis:200};
      Game.board[2]={owner:1,landBasis:250};
      renderPlay();
    }''')
    tap('[data-tile="2"]')
    tap('[data-quick-action="build"]')
    tap('[data-quick-confirm]')
    expect(page.locator('#outcomeTitle')).to_have_text('승리')
    terminal=saved()
    page.reload()
    expect(page.locator('#outcomeTitle')).to_have_text('승리')
    assert saved()==terminal
    tap('#outcome a[href="../"]')
    expect(page.locator('#continueGame')).to_be_disabled()
    assert page.evaluate('JSON.parse(localStorage.getItem("estate-tictactoe.play.normal")).previous') is None
    page.evaluate('''key=>{
      const slot=JSON.parse(localStorage.getItem(key));
      slot.version=99;
      localStorage.setItem(key,JSON.stringify(slot));
    }''',KEY)
    page.reload()
    expect(page.locator('#continueGame')).to_contain_text('호환되지 않습니다')
    incompatible=saved()

    page.goto(urljoin(BASE,'settings/'))
    tap('#launchDeveloper')
    page.fill('#developerCode','DMTEST')
    tap('#developerAccessForm [type=submit]')
    tap('#startTest')
    tap('label:has(input[value="landscape"])')
    tap('#viewForm button[type=submit]')
    tap('#confirmReport')
    tap('[data-tile="4"]')
    tap('[data-quick-action="buy"]')
    tap('[data-quick-confirm]')
    tap('#back')
    tap('#startTest')
    expect(page.locator('#continueTest')).to_be_enabled()
    tap('#continueTest')
    expect(page.locator('#gameSaveStatus')).to_be_visible()
    assert page.evaluate('Game.board[4].owner===1 && Boolean(TestEconomy)')
    assert saved()==incompatible
    print('normal/developer: slot replacement, terminal reload, incompatible version and mode isolation passed')
    unavailable=page.evaluate('''key=>{
      const read=Storage.prototype.getItem;
      Storage.prototype.getItem=function(name) {
        if (name===key) throw new DOMException('test access denial','SecurityError');
        return read.call(this,name);
      };
      try { return GameSave.inspect('normal').status; }
      finally { Storage.prototype.getItem=read; }
    }''',KEY)
    assert unavailable=='unavailable'
    assert saved()==incompatible
