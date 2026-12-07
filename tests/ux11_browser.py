from gp7_controls import expand_action
import os

from playwright.sync_api import sync_playwright, expect
base=os.environ.get('ESTATE_GAME_URL','http://127.0.0.1:3001/estate-tictactoe/game/')
with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('ESTATE_CHROMIUM','/usr/bin/chromium'))
  for width in (320,360,390,430,1280):
    touch=width<500
    page=browser.new_page(viewport={'width':width,'height':844},is_mobile=touch,has_touch=touch)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def click(s):
      loc=page.locator(s)
      loc.tap() if touch else loc.click()
    def snapshot(): return page.evaluate('JSON.stringify(Game)')
    def outcome():
      return page.evaluate('''JSON.stringify(Game,(key,value)=>
        key==='actions' ? value.map(move=>move.action==='convert' ? move : {...move,type:undefined}) : value)''')
    def setup(action):
      assert page.goto(base+("?new=1" if "?" not in base else "&new=1")).ok
      click('#confirmReport')
      page.evaluate('''action=>{
        const building={owner:1,type:0,status:'B',age:1,landBasis:250,constructionBasis:300};
        if(action==='build')Game.board[0]={owner:1,landBasis:250};
        if(['maintain','convert','remodel','purchase'].includes(action))Game.board[0]=building;
        if(action==='remodel')Game.board[0].type=3;
        if(action==='purchase') Object.assign(Game.board[0],{owner:2,sale:{price:450}});
        renderPlay();
      }''',action)
    def assert_purchase_spent():
      expect(page.locator('#plan')).to_be_disabled()
      expect(page.locator('#plan')).to_have_attribute('aria-expanded','false')
      expect(page.locator('#manage')).to_be_enabled()
      expect(page.locator('#turn')).to_contain_text('구입 행동 0/1')
      assert page.evaluate('UIState.actionTarget===null && UIState.quickAction===null && proposedAction===null')
      click('[data-tile="1"]')
      expect(page.locator('#actionPanel')).to_be_hidden()
      expect(page.locator('#deed')).to_contain_text('2번')
      expect(page.locator('[data-quick-action="buy"]')).to_be_disabled()
      expect(page.locator('#quickActionReason')).to_have_text('이번 턴 구입 완료')

    def run(action,menu,route):
      setup(action)
      start=snapshot()
      if route=='menu':
        click('#'+menu)
        click(f'[data-select-action="{action}"]')
        expect(page.locator('#actionBody [role=status]')).to_contain_text('대상을 선택하세요')
        assert snapshot()==start
      click('[data-tile="0"]')
      if route=='quick':
        click(f'[data-quick-action="{action}"]')
        expect(page.locator('#quickActions legend')).to_contain_text('1번')
        expect(page.locator('#propertyConfirm[open], #managementConfirm[open]')).to_have_count(0)
        if action=='convert': page.select_option('[data-quick-type]','3')
        cost=page.evaluate('action=>actionCost(0,action,Game,3)',action)
        expect(page.locator('#quickActions fieldset')).to_contain_text(f'{cost} G')
        expect(page.locator('#quickActions fieldset')).to_contain_text(f'예상 자본 {1300-cost} G')
        if action!='purchase':
          expect(page.locator('#quickActions fieldset')).to_contain_text('현재 자본 1300 G')
          expect(page.locator('#quickActions fieldset')).to_contain_text(f'예상 증감 −{cost} G')
        assert snapshot()==start
        click('[data-quick-confirm]')
        if action=='purchase':
          expect(page.locator('#drawerBody')).to_contain_text('건물 매입 명세서')
          assert snapshot()==start
          click('[data-trade-review]')
          click('[data-trade-confirm]')
          click('[data-trade-return="board"]')
        if menu=='plan': assert_purchase_spent()
        return None,outcome()
      expect(page.locator('#propertyConfirm[open], #managementConfirm[open]')).to_have_count(0)
      expand_action(page,f'#actionBody [data-property-action="{action}"]')
      click(f'#actionBody [data-property-action="{action}"]')
      if action=='purchase':
        detail=page.locator('#drawerBody').inner_text()
        expect(page.locator('#drawerBody')).to_contain_text('건물 매입 명세서')
        assert snapshot()==start
        click('[data-trade-review]')
        click('[data-trade-confirm]')
        click('[data-trade-return="board"]')
        assert snapshot()!=start
        assert_purchase_spent()
        return detail,outcome()
      dialog='#managementConfirm' if action=='maintain' else '#propertyConfirm'
      expect(page.locator(dialog)).to_be_visible()
      if action=='convert': page.select_option('#conversionChoice','3')
      assert snapshot()==start
      detail=page.locator(dialog).inner_text()
      click('#executeMaintenance' if action=='maintain' else '#confirmProperty')
      assert snapshot()!=start
      if menu=='plan': assert_purchase_spent()
      return detail,outcome()
    for action,menu in [('buy','plan'),('build','plan'),('purchase','plan'),('maintain','manage'),('convert','manage'),('remodel','manage')]:
      normal=run(action,menu,'menu')
      assert normal==run(action,menu,'target-first'),action
      assert normal[1]==run(action,menu,'quick')[1],action
    setup('build')
    click('#plan');click('[data-select-action="build"]');click('[data-tile="1"]')
    expect(page.locator('#actionBody [role=status]')).to_contain_text('자기 미개발 토지')
    expect(page.locator('#propertyConfirm')).to_be_hidden()
    click('[data-tile="0"]')
    expand_action(page,'#actionBody [data-property-action="build"]')
    click('#actionBody [data-property-action="build"]')
    before=snapshot();click('#cancelProperty');assert snapshot()==before
    expect(page.locator('#plan')).to_be_enabled()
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
    blocked_buy=page.locator('[data-quick-action="buy"]')
    expect(blocked_buy).to_be_disabled()
    blocked_buy.press('Enter')
    expect(page.locator('#quickActions fieldset')).to_contain_text('자본 부족 (250 G)')
    expect(page.locator('[data-quick-confirm]')).to_be_disabled()
    expect(page.locator('#plan')).to_be_enabled()
    expect(page.locator('#quickActions fieldset')).to_contain_text('비용 250 G')
    setup('buy')
    initial=snapshot()
    click('[data-tile="0"]')
    click('[data-quick-action="buy"]')
    click('[data-quick-cancel]')
    assert snapshot()==initial
    for exit_control in ('[data-tile="1"]','[data-system="ledger"]','#endTurn'):
      setup('buy')
      initial=snapshot()
      click('[data-tile="0"]')
      click('[data-quick-action="buy"]')
      click(exit_control)
      if width==1280 and exit_control=='[data-system="ledger"]':
        expect(page.locator('#quickActions[inert] fieldset')).to_have_count(1)
        click('#drawerClose')
        expect(page.locator('[data-quick-confirm]')).to_be_enabled()
        click('[data-quick-cancel]')
      expect(page.locator('#quickActions fieldset')).to_have_count(0)
      assert snapshot()==initial
    setup('buy')
    click('[data-tile="0"]')
    click('[data-quick-action="buy"]')
    page.evaluate('developer(Game).cash=249')
    initial=snapshot()
    click('[data-quick-confirm]')
    assert snapshot()==initial
    expect(page.locator('#quickActions [role=status]')).to_have_text('자본 부족 (1 G)')
    expect(page.locator('#plan')).to_be_enabled()
    page.evaluate('developer(Game).cash=250;renderPlay()')
    expect(page.locator('[data-quick-confirm]')).to_be_enabled()
    page.evaluate('''()=>{const button=document.querySelector('[data-quick-confirm]');
      button.click();button.click()}''')
    assert page.evaluate("developer(Game).cash===0 && Game.currentTurn.actions.length===1")
    click('#endTurn')
    click('[data-review="status"]')
    click('#confirmEnd')
    expect(page.locator('#plan')).to_be_disabled()
    click('#confirmReport')
    expect(page.locator('#plan')).to_be_enabled()
    expect(page.locator('#turn')).to_contain_text('구입 행동 1/1')

    setup('buy')
    page.evaluate('''()=>{
      const land={owner:1,landBasis:250};
      const building={...land,type:0,status:'A',constructionBasis:300};
      Game.board.splice(1,6,land,building,{...building,type:1},{...building,status:'D'},
        {...building,owner:2,sale:{price:450}},{...building,owner:2});
      renderPlay();
    }''')
    initial=snapshot()
    for index, mode, actions in [
      (0,'plan',['buy']),(1,'plan',['build']),(2,'manage',['maintain','convert','list']),
      (3,'manage',['maintain','remodel','list']),(4,'manage',['maintain','list']),
      (5,'plan',['purchase']),(6,None,[])
    ]:
      click(f'[data-tile="{index}"]')
      for button in ['plan','manage']:
        expect(page.locator('#'+button)).to_have_attribute('aria-expanded',str(button==mode).lower())
      if mode:
        expect(page.locator('#actionBody [data-select-action]')).to_have_count(0)
        assert page.locator('#actionBody [data-property-action]').evaluate_all(
          'buttons=>buttons.map(button=>button.dataset.propertyAction)')==actions
      else:
        expect(page.locator('#actionPanel')).to_be_hidden()
      assert snapshot()==initial
    click('[data-tile="1"]')
    click('#manage')
    page.evaluate('Game.currentTurn.planUsed=true;renderPlay()')
    expect(page.locator('#manage')).to_have_attribute('aria-expanded','true')
    expand_action(page,'#actionBody [data-property-action="sell"]')
    click('#actionBody [data-property-action="sell"]')
    click('#confirmProperty')
    assert page.evaluate('Game.board[1].owner===0 && Game.currentTurn.planUsed')
    assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
    assert not errors,errors
    print(width,'six actions, three routes; cancel, blocked targets and three maintenance modes pass',flush=True)
    page.close()
