import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':1366,'height':768})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.environ['ESTATE_BASE_URL']+'game/?new=1')
    page.click('#confirmReport')
    result = page.evaluate("""() => {
      const p={owner:1,type:0,status:'B',landBasis:250,constructionBasis:300};
      const original=Game;
      Game.board[0]=p;
      Game.board[1]={...p,owner:2,sale:{price:450}};
      Game.board[2]={...p,type:1};
      Game.board[3]={owner:1,landBasis:250};
      Game.board[4]={...p,type:3,owner:2};
      developer(Game).cash=1900;
      const snapshot = () => JSON.stringify({
        game:Game,cash:Object.values(Game.developers).map(d=>d?.cash),owners:Game.board.map(p=>p.owner),
        work:developer(Game).work,journal:Game.journal,
        local:{...localStorage},session:{...sessionStorage}
      });
      const before=snapshot();
      const originalRandom=Math.random, originalUUID=crypto.randomUUID, originalValues=crypto.getRandomValues;
      const calls=[];
      Math.random=()=>{calls.push('Math.random');return originalRandom()};
      crypto.randomUUID=()=>{calls.push('randomUUID');return originalUUID.call(crypto)};
      crypto.getRandomValues=(...args)=>{calls.push('getRandomValues');return originalValues.apply(crypto,args)};
      const cases=[[0,'convert',2],[0,'maintain'],[1,'purchase'],[2,'remodel'],[3,'build'],[3,'sell'],[5,'buy'],[0,'list']];
      try {
        for (let round=0;round<10;round++) for (const [index,action,type] of cases) {
          if (!actionForecast(index,action,type)) throw Error('Forecast fixture: '+action);
          actionAnalysis(index,action,type);
          if (original!==Game || snapshot()!==before) throw Error('State changed after '+action);
        }
      } finally {
        Math.random=originalRandom;
        crypto.randomUUID=originalUUID;
        crypto.getRandomValues=originalValues;
      }
      return {rounds:10,cases:cases.map(x=>x[1]),calls};
    }""")
    print(result)
    assert not result['calls'], result
    assert not errors, errors
    print('PASS: live object identity, whole game, cash, owners, work, journal, local and session storage unchanged at each iteration')
