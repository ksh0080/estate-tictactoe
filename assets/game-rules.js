'use strict';

const ACTOR_NAMES={1:'플레이어',2:'라이벌'};
const ENTRY_NAMES={operating_income:'운영수익',initial_investment:'초기 투자금',investor_payment:'후속 투자금',land_purchase:'토지 매입',building_construction:'일반 건물 건설',sale_proceeds:'매각대금',maintenance_cost:'유지보수 비용',distribution:'수익 배분',conversion:'용도 전환',remodel:'리모델링',property_purchase:'건물 매입',property_sale:'건물 매각'};
function createGame() {
  const initialDeveloper = () => ({cash:Config.economy.initialCash, initialPaid:false, work:0, pendingInvestment:0, pendingEvaluationId:null});
  return {
    turn:1, actor:1, nextEntryId:1,
    board:Array.from({length:Config.size ** 2}, () => ({owner:0})),
    developers:{1:initialDeveloper(), 2:initialDeveloper()},
    result:null, stalled:0, currentTurn:null, turnRecords:[], journal:[], evaluations:[], audit:[]
  };
}
function developer(g,who=g.actor){return g.developers[who]}
function incomeItems(g,who=g.actor) {
  return operatingEconomy(g.board).flatMap((entry,index)=>g.board[index].owner === who && entry.amount>0
    ? [{property:index,amount:entry.amount}] : []);
}
function income(g,who=g.actor){return incomeItems(g,who).reduce((sum,p)=>sum+p.amount,0)}
function post(g,who,category,delta,property=null){
  if(!Number.isSafeInteger(delta)||!ENTRY_NAMES[category])throw Error('허용되지 않은 회계 항목');
  let d=developer(g,who);if(delta<0&&d.cash+delta<0)throw Error('자금 부족');
  d.cash+=delta;
  let entry={id:g.nextEntryId++,actor:who,turn:g.turn,turnActor:g.currentTurn.actor,phase:g.currentTurn.status,category,delta,property,buildingType:g.board[property]?.type,balance:d.cash};
  g.journal.push(entry);
  if(g.currentTurn&&g.currentTurn.actor===who&&g.currentTurn.turn===g.turn)g.currentTurn.entryIds.push(entry.id);
  return entry
}
function beginTurn(g) {
  if (g.result || (g.currentTurn && g.currentTurn.closingCash === null)) return false;
  const d = developer(g);
  d.work = 1;
  for (const property of g.board) {
    if (property.owner === g.actor) property.maintainedThisTurn = false;
  }
  const previousTurn = g.turnRecords.findLast(turn=>turn.actor===g.actor);
  const activity = previousTurn ? g.journal.filter(entry=>entry.actor===g.actor && entry.id>=previousTurn.openingEntryId &&
    !['operating_income','initial_investment','investor_payment'].includes(entry.category)) : [];
  const record = {
    actor:g.actor, turn:g.turn, openingEntryId:g.nextEntryId, openingCash:d.cash, entryIds:[], closingCash:null,
    status:'보고서', planUsed:false, actions:[], evaluationId:null, expectedIncomeAtEnd:0
  };
  g.currentTurn = record;
  g.turnRecords.push(record);

  const operatingBuildings = operatingEconomy(g.board).flatMap(({raw,amount},index)=>{
    const property=g.board[index];
    if (property.owner!==g.actor || property.type===undefined) return [];
    const baseline = property.remodelBaseLevel;
    const withoutRemodel = Number.isInteger(baseline)
      ? operatingEconomy(g.board.map((tile,i)=>i===index?{...tile,level:baseline}:tile))[index].amount
      : null;
    return [{index,type:property.type,grade:property.status,raw,amount,basis:propertyBasis(property),
      remodelIncome:withoutRemodel===null ? null : amount-withoutRemodel}];
  });
  const operatingEntries = operatingBuildings.filter(building=>building.amount>0).map(({index,amount})=>
    post(g,g.actor,'operating_income',amount,index));
  const landCount=g.board.filter(property=>property.owner===g.actor && property.type===undefined).length;
  const reservationId = d.pendingEvaluationId;
  const initial = !d.initialPaid;
  const cashBeforeInvestment = d.cash;
  const previousEvaluation = g.evaluations.find(entry=>entry.id === reservationId) ?? null;
  const initialPolicy = Config.economy.investment.initial;
  const reservedAmount = initial ? initialPolicy.amount : d.pendingInvestment;
  const payable = initial && initialPolicy.basis === null ? 0 : reservedAmount;
  const investment = payable > 0 ? post(g,g.actor,initial?'initial_investment':'investor_payment',payable) : null;
  d.initialPaid = true;
  d.pendingInvestment = 0;
  d.pendingEvaluationId = null;
  record.report = {
    actor:record.actor, turn:record.turn,
    operatingEntries, operatingBuildings, landCount, openingCash:record.openingCash, activity,
    grades:g.board.flatMap((property,index)=>property.owner===g.actor && property.type!==undefined
      ? [{index,grade:property.status}] : []),
    operatingTotal:operatingEntries.reduce((total, entry) => total + entry.delta, 0),
    investment,
    investmentDetails:{
      kind:initial?'초기 투자':'일반 투자',
      basis:initial?initialPolicy.basis:previousEvaluation?.investmentMode,
      reservedAmount, previousEvaluation, cashBeforeInvestment,
      paidAt:investment?.turn ?? null, entryId:investment?.id ?? null
    },
    cashAfterPayment:d.cash
  };
  return true;
}
function canAct(g) {
  return !g.result && g.currentTurn?.status === '자유 행동' && g.currentTurn.actor === g.actor;
}
function acknowledgeTurn(g) {
  if (g.currentTurn.status === '보고서') g.currentTurn.status = '자유 행동';
}
const ACTION_NAMES = {
  buy:'토지 매입',build:'건물 건설',purchase:'건물 매입',maintain:'유지보수',
  convert:'용도 전환',remodel:'리모델링',sell:'토지 매각',list:'매물 등록',unlist:'매물 취소'
};
const PURCHASE_ACTIONS = ['buy','build','purchase'];
function actionCost(index, action, g, type) {
  const e = Config.economy, property = g?.board[index];
  switch(action) {
    case 'buy': return e.landPrices[index];
    case 'build': return e.buildCost;
    case 'purchase': return property.sale.price;
    case 'maintain': return e.maintenance[property.status];
    case 'convert': return e.conversion[type];
    case 'remodel': return e.remodeling[property.level ?? 0];
    default: return 0;
  }
}
function listingPrice(property) {
  return Math.max(1,Math.floor(propertyBasis(property)*Config.economy.trade.buildingPrice[property.status]));
}
function capitalShortfall(cost,cash) {
  return cost>cash ? `자본 부족 (${cost-cash} G)` : '';
}
function actionRestrictions(g,index,action,type,actingDeveloper=g.actor) {
  const property = g.board[index];
  if (!Number.isInteger(index) || !property || !Object.hasOwn(ACTION_NAMES,action)) return [{code:'RE-11',message:'행동 대상을 선택하세요.',priority:2,engine:'잘못된 행동'}];
  if (g.result) return [{code:'RE-09',message:'게임 종료',priority:0}];
  if (g.actor!==actingDeveloper) return [{code:'RE-08',message:'라이벌 턴',priority:0}];
  if (!canAct(g)) return [{code:'RE-08',message:'턴 시작 보고서 확인 필요',priority:0}];
  const restrictions=[];
  const add=(code,priority,message)=>restrictions.push({code,priority,message});
  const own = property.owner === g.actor;
  const building = property.type !== undefined;
  if (PURCHASE_ACTIONS.includes(action) && g.currentTurn.planUsed) add('RE-02',4,'이번 턴 구입 완료');
  switch(action) {
    case 'buy': if (property.owner) add('RE-03',2,'미소유 토지만 매입할 수 있습니다'); break;
    case 'build':
      if (property.owner && !own) add('RE-03',2,'소유 부동산 아님');
      if (!own || building) add('RE-04',3,'자기 미개발 토지 필요');
      break;
    case 'purchase': if (!property.owner || own || !building || !property.sale) add('RE-07',3,'등록 매물만 매입 가능'); break;
    case 'sell': if (!own || building) add('RE-04',3,'자기 미개발 토지만 시스템에 매각할 수 있습니다'); break;
    case 'list':
      if (!own || !building || property.sale) add('RE-07',3,'등록되지 않은 자기 건물만 등록할 수 있습니다');
      break;
    case 'unlist': if (!own || !building || !property.sale) add('RE-07',3,'등록된 자기 건물만 취소할 수 있습니다'); break;
    case 'maintain':
    case 'convert':
    case 'remodel':
      if (!own) add('RE-03',2,'소유 부동산 아님');
      if (!building) add('RE-04',3,'자기 건물만 관리 가능');
      if (action === 'maintain' && property.maintainedThisTurn) add('RE-05',4,'이번 턴 관리 완료');
      if (action !== 'maintain') {
        if (!developer(g).work) add('RE-02',4,'작업 재화 부족');
        if (property.status === 'D') add('RE-04',3,'운영 중단 건물은 먼저 유지보수하세요');
        if (action === 'convert' && (property.type !== 0 || !Object.hasOwn(Config.economy.conversion,type))) add('RE-04',3,'일반 건물을 특수 건물로 전환할 수 있습니다');
        if (action === 'remodel' && property.type === 0) add('RE-04',3,'특수 건물 필요');
        if (action === 'remodel' && (property.level ?? 0)>=Config.economy.remodeling.length) add('RE-06',3,'최대 단계 도달');
      }
      break;
  }
  if (['sell','buy','list','unlist'].includes(action) &&
      g.currentTurn.actions.some(move=>move.index===index && move.action===({sell:'buy',buy:'sell',list:'unlist',unlist:'list'})[action])) {
    add('RE-07',3,'같은 턴에는 이 행동을 되돌릴 수 없습니다');
  }
  if (action!=='purchase' || property.sale) {
    const cost=actionCost(index,action,g,type);
    const shortfall=capitalShortfall(cost,developer(g).cash);
    if (shortfall) add('RE-01',5,shortfall);
  }
  return restrictions;
}
function check(g,index,action,type,actingDeveloper=g.actor) {
  const first=actionRestrictions(g,index,action,type,actingDeveloper)[0];
  return first?.engine ?? first?.message ?? '';
}
function act(g,index,action,type) {
  const error = check(g,index,action,type);
  if (error) return {ok:false,error};
  const p = g.board[index], owner = g.actor, cost = actionCost(index,action,g,type);
  if (PURCHASE_ACTIONS.includes(action)) g.currentTurn.planUsed=true;
  switch(action) {
    case 'buy':
      post(g,owner,'land_purchase',-cost,index);
      g.board[index]={owner,landBasis:cost};
      break;
    case 'build':
      post(g,owner,'building_construction',-cost,index);
      g.board[index]={...p,type:0,status:'A',age:0,maintainedThisTurn:false,constructionBasis:cost};
      break;
    case 'purchase': {
      const buyer = post(g,owner,'property_purchase',-cost,index);
      const seller = post(g,p.owner,'property_sale',cost,index);
      buyer.counterparty=p.owner; seller.counterparty=owner;
      buyer.transferId=buyer.id; seller.transferId=buyer.id;
      const landBasis=Math.min(p.landBasis,cost);
      g.board[index]={...p,owner,landBasis,constructionBasis:cost-landBasis,upgradeBasis:0,remodelBaseLevel:undefined,sale:null,maintainedThisTurn:false};
      break;
    }
    case 'sell':
      post(g,owner,'sale_proceeds',Math.floor(p.landBasis*Config.economy.trade.landRefund),index);
      g.board[index]={owner:0};
      break;
    case 'list': p.sale={price:listingPrice(p)}; break;
    case 'unlist': p.sale=null; break;
    default:
      post(g,owner,({maintain:'maintenance_cost',convert:'conversion',remodel:'remodel'})[action],-cost,index);
      if (action !== 'maintain') {
        developer(g).work--;
        p.upgradeBasis=(p.upgradeBasis ?? 0)+cost;
        if (action === 'convert') { p.type=type; p.level=0; }
        else {
          p.remodelBaseLevel ??= p.level ?? 0;
          p.level=(p.level ?? 0)+1;
        }
      }
      p.status='A';
      p.maintainedThisTurn=true;
  }
  g.currentTurn.actions.push({action,index,type});
  updateOutcome(g);
  return {ok:true,cost};
}
function maintainBatch(g,indices) {
  if (!indices.length || new Set(indices).size!==indices.length) return {ok:false,error:'유효한 관리 대상을 선택하세요'};
  for (const index of indices) {
    const error=check(g,index,'maintain');
    if (error) return {ok:false,error};
  }
  const cost=indices.reduce((sum,index)=>sum+actionCost(index,'maintain',g),0);
  if (cost>developer(g).cash) return {ok:false,error:'전체 유지보수 비용이 부족합니다'};
  // Defer the victory check until the confirmed batch is complete.
  for (const index of indices) {
    post(g,g.actor,'maintenance_cost',-actionCost(index,'maintain',g),index);
    const property=g.board[index];
    property.status='A';
    property.maintainedThisTurn=true;
    g.currentTurn.actions.push({action:'maintain',index});
  }
  updateOutcome(g);
  return {ok:true,cost};
}
function projectedGrades(g) {
  return g.board.flatMap((p,index)=>p.owner === g.actor && p.type !== undefined
    ? [[index,!p.maintainedThisTurn && (p.age ?? 0)>=Config.economy.graceTurns
      ? GRADES[Math.min(3,GRADES.indexOf(p.status)+1)] : p.status]] : []);
}
function calculateEvaluation(g) {
  const e=Config.economy, w=e.investment.weights, who=g.actor;
  const board=g.board.map(p=>({...p}));
  if (g.currentTurn.actor===who && g.currentTurn.status!=='종료') {
    for (const [index,grade] of projectedGrades(g)) board[index].status=grade;
  }
  const owned=board.filter(p=>p.owner===who);
  const buildings=owned.filter(p=>p.type!==undefined);
  const expectedIncome=income({board,actor:who});
  const management=buildings.length?buildings.reduce((sum,p)=>sum+e.gradeInvestment[p.status],0)/buildings.length:1;
  const factors={
    assetValue:Math.floor(owned.reduce((sum,p)=>sum+propertyBasis(p),0)*w.assetValue),
    operatingProfitability:Math.floor(expectedIncome*w.operatingProfitability),
    management:Math.floor(management*w.management),
    financialStability:Math.floor(Math.min(developer(g).cash,e.initialCash)*w.financialStability),
    growthPotential:owned.filter(p=>p.type===undefined || p.type===0 || (p.level ?? 0)<e.remodeling.length).length*w.growthPotential,
    development:g.currentTurn.actor===who ? g.currentTurn.actions.filter(move=>['build','convert','remodel','purchase'].includes(move.action)).length*w.development : 0
  };
  const raw=Object.values(factors).reduce((sum,value)=>sum+value,0);
  const expectedInvestment=owned.length?Math.floor(Math.min(e.investment.cap,raw)*management):0;
  const score=Math.round(expectedInvestment/e.investment.cap*100);
  return {actor:who,turn:g.turn,grade:Object.keys(e.investment.scoreGrades).find(grade=>score>=e.investment.scoreGrades[grade]) ?? 'D',score,
    change:score-(latestEvaluation(g,who)?.score ?? score),factors,expectedInvestment,investmentMode:'mvp',
    management,distribution:null,expectedIncome,cashAtReview:developer(g).cash,assetValuation:null};
}
function victoryLines(g,owner) {
  return WIN_LINES.filter(line=>line.every(index=>{
    const p=g.board[index];
    return p.owner===owner && p.type!==undefined && (p.status!=='D'||Config.ending.countStopped);
  }));
}
function updateOutcome(g) {
  if (g.result) return;
  const lines=victoryLines(g,g.actor);
  if (lines.length) g.result={winner:g.actor,lines,reason:'건물 3개 연결'};
}
function canDevelopEventually(g) {
  return [1,2].some(owner=>{
    const d=developer(g,owner);
    if (income(g,owner)>0 || d.pendingInvestment>0 || !d.initialPaid) return true;
    const future={...g,actor:owner,developers:{...g.developers,[owner]:{...d,work:1}},
      currentTurn:{actor:owner,status:'자유 행동',actions:[],planUsed:false}};
    return g.board.some((p,index)=>['buy','build','purchase','sell','maintain','remodel'].some(action=>!check(future,index,action)) ||
      [1,2,3].some(type=>!check(future,index,'convert',type)) ||
      (!check(future,index,'list') && developer(g,owner===1?2:1).cash>=listingPrice(p))) ||
      calculateEvaluation(future).expectedInvestment>0;
  });
}
function createEvaluation(g) {
  const evaluation = {...calculateEvaluation(g),id:g.evaluations.length+1};
  g.evaluations.push(evaluation);
  g.currentTurn.evaluationId=evaluation.id;
  g.currentTurn.expectedIncomeAtEnd=evaluation.expectedIncome;
  developer(g).pendingInvestment=evaluation.expectedInvestment;
  developer(g).pendingEvaluationId=evaluation.id;
}
function finishTurn(g) {
  if (!canAct(g)) return false;
  g.currentTurn.status = '종료';
  for (const [index,grade] of projectedGrades(g)) g.board[index].status = grade;
  for (const property of g.board) if (property.owner === g.actor && property.type !== undefined) {
    property.age = (property.age ?? 0)+1;
  }
  g.currentTurn.closingCash = developer(g).cash;
  createEvaluation(g);
  developer(g).work = 0;
  updateOutcome(g);
  if (!g.result) {
    g.stalled = canDevelopEventually(g) ? 0 : g.stalled+1;
    if (g.stalled >= Config.ending.stalledTurns) g.result = {winner:null,reason:'행동 및 향후 유입 없음'};
    else if (g.actor === 2 && g.turn >= Config.ending.maxRounds) g.result = {winner:null,reason:'잠정 최대 라운드 도달'};
  }
  return true;
}
function advanceDeveloper(g) {
  if (g.result || g.currentTurn.status !== '종료') return false;
  if (g.actor === 2) g.turn++;
  g.actor = g.actor === 1 ? 2 : 1;
  beginTurn(g);
  return true;
}
function entriesFor(g,turn=g.currentTurn,who=g.actor){if(!turn)return [];
  const ids=new Set(turn.entryIds);return g.journal.filter(e=>e.actor===who&&ids.has(e.id))}
function latestEvaluation(g,who=g.actor){return g.evaluations.filter(e=>e.actor===who).at(-1)||null}
function cashSummary(g,who=g.actor){let t=g.currentTurn&&g.currentTurn.actor===who?g.currentTurn:g.turnRecords.filter(t=>t.actor===who).at(-1);
  if(!t)return {opening:developer(g,who).cash,closing:developer(g,who).cash,entries:[]};
  let entries=entriesFor(g,t,who);return {opening:t.openingCash,closing:t.openingCash+entries.reduce((s,e)=>s+e.delta,0),entries,turn:t.turn}}
