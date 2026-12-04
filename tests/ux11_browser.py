import os

from playwright.sync_api import sync_playwright, expect
base=os.environ.get('ESTATE_GAME_URL','http://127.0.0.1:3001/estate-tictactoe/game/')
with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM','/usr/bin/chromium'))
  for width in (320,390,1280):
    touch=width<500
    page=browser.new_page(viewport={'width':width,'height':844},is_mobile=touch,has_touch=touch)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def click(s):
      loc=page.locator(s)
      loc.tap() if touch else loc.click()
    def snapshot(): return page.evaluate('JSON.stringify(Game)')
    def setup(action):
      assert page.goto(base).ok
      click('#confirmReport')
      page.evaluate('''action=>{
        const building={owner:1,type:0,status:'B',age:1,landBasis:250,constructionBasis:300};
        if(action==='build')Game.board[0]={owner:1,landBasis:250};
        if(['maintain','convert','remodel','purchase'].includes(action))Game.board[0]=building;
        if(action==='remodel')Game.board[0].type=3;
        if(action==='purchase') Object.assign(Game.board[0],{owner:2,sale:{price:450}});
        renderPlay();
      }''',action)
    def run(action,menu,route):
      setup(action)
      start=snapshot()
      if route=='menu':
        click('#'+menu)
        click(f'[data-select-action="{action}"]')
        expect(page.locator('#actionBody [role=status]')).to_contain_text('대상을 선택하세요')
        assert snapshot()==start
      click('[data-tile="0"]')
      if route=='quick': click(f'#quickActions [data-property-action="{action}"]')
      if route=='target-first': click(f'#actionBody [data-property-action="{action}"]')
      dialog='#managementConfirm' if action=='maintain' else '#propertyConfirm'
      expect(page.locator(dialog)).to_be_visible()
      if action=='convert': page.select_option('#conversionChoice','3')
      assert snapshot()==start
      detail=page.locator(dialog).inner_text()
      click('#executeMaintenance' if action=='maintain' else '#confirmProperty')
      assert snapshot()!=start
      return detail,snapshot()
    for action,menu in [('buy','plan'),('build','plan'),('purchase','plan'),('maintain','manage'),('convert','manage'),('remodel','manage')]:
      assert run(action,menu,'menu')==run(action,menu,'quick')==run(action,menu,'target-first'),action
    setup('build')
    click('#plan');click('[data-select-action="build"]');click('[data-tile="1"]')
    expect(page.locator('#actionBody [role=status]')).to_contain_text('자기 미개발 토지')
    expect(page.locator('#propertyConfirm')).to_be_hidden()
    click('[data-tile="0"]')
    before=snapshot();click('#cancelProperty');assert snapshot()==before
    for mode in ['single','multi','all']:
      setup('maintain')
      page.evaluate('Game.board[1]={...Game.board[0]};renderPlay()')
      click('#manage');click('[data-open-management]')
      click(f'[data-management-mode="{mode}"]')
      if mode=='single': click('[data-management-row="0"]')
      if mode=='multi':
        click('[data-management-row="0"]');click('[data-management-row="1"]')
      click('[data-management="preview"]')
      expect(page.locator('#maintenanceTotal')).to_have_text('15 G' if mode=='single' else '30 G')
      click('#executeMaintenance')
      assert page.evaluate('Game.board[0].maintainedThisTurn && developer(Game).work===1')
      assert page.evaluate('Game.board[1].maintainedThisTurn===true')==(mode!='single')
    setup('buy')
    page.evaluate('developer(Game).cash=0;renderPlay()')
    click('#plan');click('[data-select-action="buy"]');click('[data-tile="0"]')
    expect(page.locator('#actionBody [role=status]')).to_contain_text('자본 부족 (250 G)')
    expect(page.locator('#quickActions button')).to_be_disabled()
    assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
    assert not errors,errors
    print(width,'six actions, three routes; cancel, blocked targets and three maintenance modes pass',flush=True)
    page.close()
