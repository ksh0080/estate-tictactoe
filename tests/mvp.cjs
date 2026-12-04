'use strict';

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createContext, runInContext} = require('node:vm');
const context = createContext({assert:require('node:assert/strict'),console});
for (const file of ['economy.js','game-rules.js','balanced-ai.js']) {
  runInContext(readFileSync(join(__dirname,'../assets',file),'utf8'),context,{filename:file});
}

runInContext(`
function active() {
  const g=createGame();
  assert(beginTurn(g));
  acknowledgeTurn(g);
  return g;
}
function building(owner,type=0,status='A',level=0) {
  return {owner,type,status,level,age:1,landBasis:200,constructionBasis:300,maintainedThisTurn:false};
}
function next(g) {
  assert(finishTurn(g));
  assert(advanceDeveloper(g));
  acknowledgeTurn(g);
}
function reconcile(g) {
  for (const owner of [1,2]) assert.equal(developer(g,owner).cash,Config.economy.initialCash+
    g.journal.filter(entry=>entry.actor===owner).reduce((sum,entry)=>sum+entry.delta,0));
  assert.equal(new Set(g.journal.map(entry=>entry.id)).size,g.journal.length);
}
{
  const g=active();
  assert.equal(developer(g).cash,1300);
  assert.equal(g.journal[0].category,'initial_investment');
  assert(!beginTurn(g));
  assert(act(g,0,'buy').ok);
  assert(!act(g,0,'build').ok);
  next(g);
  assert.equal(developer(g).cash,1300);
  next(g);
  assert(act(g,0,'build').ok);
  const preview=calculateEvaluation(g);
  assert.equal(g.evaluations.length,2);
  next(g);
  assert.equal(g.evaluations.at(-1).expectedInvestment,preview.expectedInvestment);
  next(g);
  assert(g.currentTurn.report.investment.delta>0);
  assert(g.currentTurn.report.activity.some(entry=>entry.category==='building_construction'));
  assert.deepEqual(entriesFor(g).map(entry=>entry.category),['operating_income','investor_payment']);
  assert.equal(g.journal.filter(entry=>entry.category==='initial_investment').length,2);
  reconcile(g);
}
{
  const g=active();
  g.board[0]=building(1,0,'D');
  g.board[1]=building(1);
  g.board[3]=building(2);
  assert(!maintainBatch(g,[0,3]).ok);
  assert(!maintainBatch(g,[0,0]).ok);
  const cash=developer(g).cash;
  developer(g).cash=30;
  assert(!maintainBatch(g,[0,1]).ok);
  assert.equal(g.board[0].status,'D');
  developer(g).cash=cash;
  assert(maintainBatch(g,[0,1]).ok);
  assert.equal(developer(g).work,1);
  assert(!act(g,1,'maintain').ok);
  assert(act(g,0,'convert',3).ok);
  assert(!act(g,0,'remodel').ok);
  next(g);next(g);
  assert(act(g,0,'remodel').ok);
  assert.equal(g.board[0].level,1);
  assert.equal(g.board[0].type,3);
  assert.equal(g.board[0].status,'A');
  assert(income(g)>0);
  assert.equal(new Map(projectedGrades(g)).get(1),'B');
  assert.equal(g.board[1].status,'A');
  for (let i=0;i<3;i++) { next(g);next(g); }
  assert.equal(g.board[1].status,'D');
  assert(!incomeItems(g).some(entry=>entry.property===1));
  assert(act(g,1,'maintain').ok);
  assert.equal(g.board[1].status,'A');
  reconcile(g);
}
{
  const g=active();
  g.board[0]=building(1,1);
  g.board[1]=building(2,3);
  g.board[2]=building(1,2);
  g.board[4]=building(2,1,'A',3);
  const live=operatingEconomy(g.board);
  assert(live[1].residents>Config.economy.residential.residents);
  assert(live[1].residents<=Config.economy.residential.capacity);
  assert(live[2].amount>Config.economy.commercial.base);
  assert.deepEqual(live,operatingEconomy(g.board));
  g.board[0].status='D';g.board[4].status='D';
  assert.equal(operatingEconomy(g.board)[1].residents,Config.economy.residential.residents);
  assert.equal(operatingEconomy(g.board)[0].amount,0);
  assert(act(g,0,'maintain').ok);
  assert(operatingEconomy(g.board)[1].residents>Config.economy.residential.residents);
  const original=JSON.stringify(g);
  BalancedAI.decide(g,rivalRules);BalancedAI.manage(g,rivalRules);
  assert.equal(JSON.stringify(g),original);
}
{
  const g=active();
  g.board[0]=building(1,3,'B',2);
  g.board[1]={owner:1,landBasis:200};
  g.board[2]={owner:2,landBasis:250};
  assert(act(g,1,'sell').ok);
  assert(g.board[1].owner===0 && g.journal.at(-1).delta===140);
  assert(!act(g,2,'purchase').ok);
  assert(act(g,0,'list').ok);
  assert.equal(g.board[0].owner,1);
  assert(!act(g,0,'unlist').ok);
  const price=g.board[0].sale.price;
  next(g);
  const before=developer(g).cash;
  assert(act(g,0,'purchase').ok);
  assert.equal(developer(g).cash,before-price);
  assert.equal(g.board[0].owner,2);
  assert.equal(g.board[0].level,2);
  assert.equal(g.board[0].type,3);
  assert.equal(g.board[0].sale,null);
  assert.deepEqual(g.journal.slice(-2).map(e=>[e.actor,e.delta]),[[2,-price],[1,price]]);
  assert.equal(g.journal.at(-1).transferId,g.journal.at(-2).id);
  assert(!act(g,3,'buy').ok);
  next(g);
  assert(g.currentTurn.report.activity.some(entry=>entry.category==='property_sale'));
  assert(act(g,0,'list').ok===false);
  reconcile(g);
}
{
  const g=active();
  g.board[0]=building(1);
  assert(act(g,0,'list').ok);
  next(g);next(g);
  assert(act(g,0,'unlist').ok);
  assert.equal(g.board[0].sale,null);
}
{
  const g=active();
  g.board[0]=building(1,1);g.board[1]=building(1,2);g.board[2]={owner:1,landBasis:200};
  assert(!victoryLines(g,1).length);
  assert(act(g,2,'build').ok);
  assert.equal(g.result.winner,1);
  const snapshot=JSON.stringify(g);
  assert(!act(g,3,'buy').ok && !finishTurn(g) && !advanceDeveloper(g) && !beginTurn(g));
  assert.equal(JSON.stringify(g),snapshot);
  const crossing=active();
  for (const index of [0,1,2,3,6]) crossing.board[index]=building(1);
  crossing.board[0].status='D';
  assert(act(crossing,0,'maintain').ok);
  assert.equal(crossing.result.lines.length,2);
  const filled=active();
  filled.board.forEach((_,index)=>filled.board[index]={owner:index%2+1,landBasis:200});
  next(filled);
  assert(!filled.result);
  const stalled=active();
  stalled.board=stalled.board.map(()=>({owner:0}));
  for (const owner of [1,2]) Object.assign(developer(stalled,owner),{cash:0,initialPaid:true});
  for (let i=1;i<Config.ending.stalledTurns;i++) next(stalled);
  finishTurn(stalled);
  assert.equal(stalled.result.winner,null);
  assert.match(stalled.result.reason,/유입/);
  const cap=active();
  cap.actor=2; cap.currentTurn.actor=2; cap.turn=Config.ending.maxRounds;
  finishTurn(cap);
  assert.match(cap.result.reason,/라운드/);
}
{
  const g=active();
  g.board[0]=building(1,1,'D');
  g.board[1]=building(1,3);
  g.board[2]=building(1,2);
  executeBalancedTurn(g);
  assert.equal(g.result.winner,1);
  assert.equal(g.audit[0].management[0].action,'maintain');
}
console.log('MVP rules: economy, maintenance, conversion, remodeling, influence, trade, victory/draw and AI repair pass');

const matches=[];
for (const first of [1,2]) {
  // Deterministic legal one-move openings. Mirror actor identities for each same opening.
  for (const opening of [0,1,4]) {
    const g=createGame();g.actor=first;beginTurn(g);acknowledgeTurn(g);
    assert(act(g,opening,'buy').ok);
    finishTurn(g);advanceDeveloper(g);acknowledgeTurn(g);
    let plies=1;
    while (!g.result) {
      executeBalancedTurn(g);plies++;
      if (g.result) break;
      finishTurn(g);
      if (!advanceDeveloper(g)) break;
      acknowledgeTurn(g);
    }
    reconcile(g);
    matches.push({first,opening,winner:g.result.winner,round:g.turn,plies,reason:g.result.reason,
      firstBuild:g.journal.find(e=>e.category==='building_construction')?.turn ?? null,
      peakCash:Math.max(...g.journal.map(e=>e.balance)),
      maintenance:g.journal.filter(e=>e.category==='maintenance_cost').length,
      conversions:g.journal.filter(e=>e.category==='conversion').length,
      remodels:g.journal.filter(e=>e.category==='remodel').length,
      trades:g.journal.filter(e=>e.category==='property_purchase').length});
  }
}
console.log(JSON.stringify(matches,null,2));
`,context);
