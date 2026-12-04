
'use strict';
document.addEventListener('dragstart',e=>e.preventDefault());
const Config={version:'0.4.3',size:3,tile:100,coinRatio:.625,coinDepth:.0625,economy:{
  // DEV-03 계승 테스트값: 공식 밸런스 및 정식 화폐 단위가 아님
  initialCash:1000,landPrices:[250,200,250,200,300,200,250,200,250],buildCost:300,rent:50,
  // 투자금 미확정: 기본 0, UI 토글은 다음 '평가'부터 50 G 예약하는 개발 전용 장치
  investment:{mode:'off',testFixedAmount:50,initial:{basis:null,amount:null}}
}};
function createUIState() {
  return {
    review: null, selected: null, system: null, action: null, ac: 0, iv: 0, influence: false,
    management: {mode: 'single', targets: []}
  };
}
let UIState = createUIState();
const ACTOR_NAMES={1:'플레이어',2:'라이벌'};
const ENTRY_NAMES={operating_income:'운영수익',investor_payment:'투자금 지급',land_purchase:'토지 매입',building_construction:'일반 건물 건설',sale_proceeds:'매각대금',maintenance_cost:'유지보수 비용',distribution:'수익 배분'};
function createGame() {
  const initialDeveloper = () => ({cash:Config.economy.initialCash, work:0, pendingInvestment:0, pendingEvaluationId:null});
  return {
    turn:1, actor:1, nextEntryId:1,
    board:Array.from({length:Config.size ** 2}, () => ({owner:0})),
    developers:{1:initialDeveloper(), 2:initialDeveloper()},
    currentTurn:null, turnRecords:[], journal:[], evaluations:[], audit:[]
  };
}
let Game = createGame();
function developer(g,who=g.actor){return g.developers[who]}
function incomeItems(g,who=g.actor){return g.board.flatMap((p,i)=>p.owner===who&&p.type===0&&p.status!=='D'?[{property:i,amount:Config.economy.rent}]:[])}
function income(g,who=g.actor){return incomeItems(g,who).reduce((sum,p)=>sum+p.amount,0)}
function post(g,who,category,delta,property=null){
  if(!Number.isSafeInteger(delta)||!ENTRY_NAMES[category])throw Error('허용되지 않은 회계 항목');
  let d=developer(g,who);if(delta<0&&d.cash+delta<0)throw Error('자금 부족');
  d.cash+=delta;
  let entry={id:g.nextEntryId++,actor:who,turn:g.turn,phase:g.currentTurn.status,category,delta,property,balance:d.cash};
  g.journal.push(entry);
  if(g.currentTurn&&g.currentTurn.actor===who&&g.currentTurn.turn===g.turn)g.currentTurn.entryIds.push(entry.id);
  return entry
}
function beginTurn(g) {
  if (g.currentTurn && g.currentTurn.closingCash === null) return false;
  const d = developer(g);
  d.work = 1;
  for (const property of g.board) {
    if (property.owner === g.actor) property.maintainedThisTurn = false;
  }
  const record = {
    actor:g.actor, turn:g.turn, openingCash:d.cash, entryIds:[], closingCash:null,
    status:'보고서', planUsed:false, evaluationId:null, expectedIncomeAtEnd:0
  };
  g.currentTurn = record;
  g.turnRecords.push(record);

  const operatingEntries = incomeItems(g).map(({property, amount}) =>
    post(g,g.actor,'operating_income',amount,property)
  );
  const reservationId = d.pendingEvaluationId;
  const initial = record.turn === 1;
  const cashBeforeInvestment = d.cash;
  const previousEvaluation = g.evaluations.find(entry=>entry.id === reservationId) ?? null;
  const initialPolicy = Config.economy.investment.initial;
  const reservedAmount = initial ? initialPolicy.amount : d.pendingInvestment;
  const payable = initial && initialPolicy.basis === null ? 0 : reservedAmount;
  const investment = payable > 0 ? post(g,g.actor,'investor_payment',payable) : null;
  d.pendingInvestment = 0;
  d.pendingEvaluationId = null;
  record.report = {
    actor:record.actor, turn:record.turn,
    operatingEntries,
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
  return g.currentTurn?.status === '자유 행동' && g.currentTurn.actor === g.actor;
}
function actionCost(index, action) {
  return action === 'buy' ? Config.economy.landPrices[index] : Config.economy.buildCost;
}
function acknowledgeTurn(g) {
  if (g.currentTurn.status === '보고서') g.currentTurn.status = '자유 행동';
}
function canPlayerAct() {
  return Game.actor === 1 && canAct(Game) && !UIState.review;
}
function check(g,i,action){
  if(!Number.isInteger(i)||!g.board[i])return '잘못된 부동산';
  if(!['buy','build'].includes(action))return '잘못된 행동';
  if(!canAct(g) || (g === Game && UIState.review))return '현재 상태에서는 행동할 수 없습니다';
  let p=g.board[i];if(action==='buy'&&p.owner!==0)return '이미 소유된 토지입니다';
  if(action==='build'&&(p.owner!==g.actor||p.type!==undefined))return '현재 개발자의 미개발 토지에서만 건설 가능합니다';
  if(g.currentTurn.planUsed)return '이번 턴 구상 행동을 사용했습니다';
  const cost = actionCost(i,action);
  if(developer(g).cash<cost)return '자금 부족';return ''
}
function act(g,i,action){const error=check(g,i,action);if(error)return {ok:false,error};
  const cost = actionCost(i,action);
  post(g,g.actor,action==='buy'?'land_purchase':'building_construction',-cost,i);
  g.board[i]=action==='buy'?{owner:g.actor,landBasis:cost,maintainedThisTurn:false}:{...g.board[i],owner:g.actor,type:0,status:'A',constructionBasis:cost,maintainedThisTurn:false};
  g.currentTurn.planUsed=true;return {ok:true,cost}
}
function calculateEvaluation(g) {
  const who = g.actor;
  const investmentMode = Config.economy.investment.mode;
  return {
    actor:who,turn:g.turn,grade:null,score:null,change:null,
    factors:{assetValue:null,operatingProfitability:null,management:null,financialStability:null,growthPotential:null},
    expectedInvestment:investmentMode==='test-fixed'?Config.economy.investment.testFixedAmount:0,
    investmentMode,distribution:null,expectedIncome:income(g,who),
    cashAtReview:developer(g).cash,assetValuation:null
  };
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
  g.currentTurn.closingCash = developer(g).cash;
  createEvaluation(g);
  developer(g).work = 0;
  return true;
}
function advanceDeveloper(g) {
  if (g.currentTurn.status !== '종료') return false;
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
const paths=['M-30 -18 H30 V-12 H27 V18 H5 V5 H-5 V18 H-27 V-12 H-30Z M-21 -6 H-8 V5 H-21Z M8 -6 H21 V5 H8Z','M-19 -30 H19 V30 H-19Z M-12 -23 H-3 V-16 H-12Z M3 -23 H12 V-16 H3Z M-12 -10 H-3 V-3 H-12Z M3 -10 H12 V-3 H3Z M-12 3 H-3 V10 H-12Z M3 3 H12 V10 H3Z M-12 16 H-3 V23 H-12Z M3 16 H12 V23 H3Z','M-24 -25 H24 L30 -8 H-30Z M-17 -22 H-10 L-13 -11 H-21Z M-3 -22 H4 L5 -11 H-4Z M12 -22 H18 L23 -11 H14Z M-25 0 H25 V25 H-25Z M-18 6 H3 V18 H-18Z M10 6 H19 V25 H10Z','M-30 -5 L0 -30 L30 -5 H24 V30 H-24 V-5Z M-17 0 H-4 V13 H-17Z M7 8 H18 V30 H7Z'];
function rect(x,y,w,h,r,fill,stroke='none',sw=1){return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`}
function circle(x,y,r,fill,stroke='none',sw=1){return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`}
function coin(x,y,r,type,level=0,stopped=false){let normal=type===0,face=normal?'#E7E4D9':'#5D8067',edge=normal?'#AAA79B':'#45634F',ink=normal?'#626D65':'#F3EDDA';if(stopped){face=normal?'#C8C8C1':'#969C93';edge=normal?'#999B94':'#737970';ink=normal?'#777B75':'#D9DCD7'}let numeral=!normal&&level?['','I','II','III'][level]:'';return `<g transform="translate(${x} ${y})">${circle(0,r*.125,r,edge)}${circle(0,0,r,face)}${circle(0,0,r*.9,'none',edge,r*.03)}<path d="${paths[type]}" transform="translate(0 ${numeral?-r*.15:0}) scale(${2*r*(normal?.55:.5)/60})" fill="${ink}" fill-rule="evenodd"/>${numeral?`<text y="${r*.65}" text-anchor="middle" font-size="${r*.32}" font-weight="700" fill="${ink}">${numeral}</text>`:''}${stopped?`<g opacity=".9">${rect(-7,-9,14,18,3,'#39433B')}${rect(-4,-5,2.5,10,0,'#F8F7EA')}${rect(1.5,-5,2.5,10,0,'#F8F7EA')}</g>`:''}</g>`}
const dialog = document.querySelector('#notice');
document.querySelector('#close').onclick = () => dialog.close();
const names=['일반','업무','상업','주거'];const owners=['미소유','플레이어','라이벌'];const statusColors={A:'#91B18A',B:'#E5CA82',C:'#DCA16E',D:'#B9766D'};
function renderPlay(){
  let count=o=>Game.board.filter(p=>p.owner===o&&p.type!==undefined).length;
  let active=Game.actor,player=developer(Game,1),rival=developer(Game,2);
  document.querySelector('#rivalStats').innerHTML=`<div><span>보유 자본</span><strong>${rival.cash} G</strong></div><div><span>예상 수익</span>${income(Game,2)} G</div><div><span>건물</span>${count(2)}개</div>`;
  document.querySelector('#playerStats').innerHTML=`<div><span>보유 자본</span><strong>${player.cash} G</strong></div><div><span>예상 수익</span>${income(Game,1)} G</div><div><span>건물</span>${count(1)}개</div><div><span>작업 재화</span>${player.work}</div>`;
  document.querySelector('.rival').classList.toggle('active',active===2);document.querySelector('.player').classList.toggle('active',active===1);
  const activeTurn = Game.currentTurn;
  const allowed = canPlayerAct();
  document.querySelector('#turn').innerHTML = `<div>제 ${Game.turn}턴 · ${ACTOR_NAMES[active]} · ${activeTurn.status}</div>
    <div class="turnHint">구상 행동 ${activeTurn.planUsed?0:1}/1 · 작업 재화 ${developer(Game).work}/1</div>`;
  document.querySelector('#reopenReport').onclick = openReport;
  document.querySelector('#reopenReport').disabled = active !== 1;
  for (const button of document.querySelectorAll('[data-system]')) button.disabled = active !== 1;
  for (const action of ['plan', 'manage', 'endTurn', 'testInvest']) {
    document.querySelector('#' + action).disabled = !allowed;
  }
  document.querySelector('#testInvest').textContent='테스트 투자금: '+(Config.economy.investment.mode==='test-fixed'?'ON (50 G)':'OFF (0 G)');
  renderBoard();renderDeed();renderActionPanel();if(UIState.system)refreshOpenSystem()
}
function renderBoard(){
 const managementOpen = UIState.system === 'status';
 const targets = managementOpen ? managementTargets() : [];
 let out=rect(0,5,320,320,6,'#947959')+rect(0,0,320,320,6,'#CFB48D');Game.board.forEach((p,i)=>{
  let x=6+i%3*104,y=6+Math.floor(i/3)*104;
  out+=`<g class="tile" role="button" tabindex="${Game.actor === 1 ? 0 : -1}" aria-disabled="${Game.actor !== 1}" data-tile="${i}" aria-label="${i+1}번 ${owners[p.owner]} ${names[p.type]||'토지'}" aria-pressed="${UIState.selected===i}" transform="translate(${x} ${y})">${rect(0,0,100,100,4,'#9D805B')}${rect(1,2,98,98,4,'#BFA17A')}`;
  if(Game.actor === 1 && !p.owner&&!check(Game,i,'buy'))out+=`<text x="50" y="58" text-anchor="middle" font-size="26" fill="#594A36">+</text>`;
  if(p.owner){let f=p.owner===1?'#B6D0E1':'#E1BDA5',e=p.owner===1?'#658CA7':'#B17D60';
    out+=rect(0,3.5,100,100,4,e)+rect(0,0,100,100,4,f)+rect(6,6,88,88,3,'none',e,.8)+rect(9,9,82,82,2,'none',p.owner===1?'#EDF5F9':'#FAEEE5',.8);
    if(p.type!==undefined){out+=coin(50,50,31.25,p.type,p.level,p.status==='D');if(statusColors[p.status] && (p.status!=='A'||managementOpen&&p.owner===Game.actor))out+=`<g class="management-grade">`+circle(85,15,11,statusColors[p.status],'#727C6F',.7)+`<text x="85" y="19" text-anchor="middle" font-size="12" font-weight="700" fill="#39433B">${p.status}</text></g>`;
    if(p.maintainedThisTurn)out+='<g class="management-complete"><circle cx="15" cy="82" r="9" fill="#F8F5EB" stroke="#41634D" stroke-width="1.5"/><path d="M11 82L14 85L19 78" fill="none" stroke="#41634D" stroke-width="2"/></g>';
    if(p.sale)out+=rect(4,81,30,15,2,'#FFF6E4','#9E8061',.8)+`<text x="19" y="91.5" text-anchor="middle" font-size="9" fill="#98634C">매물</text>`}}
  if(UIState.influence&&i===4){out+=rect(3,3,94,94,4,'none','#237A78',2.75)+rect(60,80,36,16,2,'#237A78')+`<text x="78" y="91.5" text-anchor="middle" font-size="10" font-weight="700" fill="white">75%</text>`}
  if(targets.includes(i))out+='<g class="management-target"><rect x="7" y="7" width="86" height="82" rx="2" fill="none" stroke="#41634D" stroke-width="2.5"/><rect x="75" y="72" width="17" height="17" rx="2" fill="#41634D"/><path d="M79 80L83 84L89 76" fill="none" stroke="white" stroke-width="2"/></g>';
  if(UIState.selected===i)out+=managementOpen?rect(1.5,1.5,97,97,4,'none','#E9C45F',3):rect(-1,-1,102,102,5,'none','#E9C45F',3);
  out+=`<rect class="hit" width="100" height="100" rx="4" fill="transparent" stroke="none"/></g>`
 });document.querySelector('#board').innerHTML=out;
 document.querySelectorAll('[data-tile]').forEach(g=>{const select=()=>{selectProperty(Number(g.dataset.tile));document.querySelector(`[data-tile="${UIState.selected}"]`)?.focus({preventScroll:true})};g.onclick=select;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}}})
}
function renderDeed(){let i=UIState.selected,p=Game.board[i],el=document.querySelector('#deed');
  if(!p){el.innerHTML='<h2>부동산 정보</h2><p>게임판에서 부동산을 선택하세요. · 관리·평가는 후속 기능이 포함됩니다.</p>';return}
  let currentRent=p.type===0&&p.status!=='D'?Config.economy.rent:0;
  el.innerHTML=`<h2>부동산 증서 · ${i+1}번</h2><div class="line"><span>${owners[p.owner]} · ${names[p.type]||'미개발 토지'}</span><span>${p.status?'관리 '+p.status:'—'}</span></div><div class="line"><span>임대수익 ${currentRent} G/턴</span><span>토지 가격 ${Config.economy.landPrices[i]} G (임시)</span></div>`;
}
function renderActionPanel() {
  const panel = document.querySelector('#actionPanel');
  const mode = UIState.action;
  panel.hidden = !mode || !canPlayerAct();
  for (const id of ['plan', 'manage']) {
    document.querySelector('#' + id).setAttribute('aria-expanded', String(!panel.hidden && mode === id));
  }
  if (panel.hidden) return;

  const title = document.querySelector('#actionTitle');
  const body = document.querySelector('#actionBody');
  if (mode === 'manage') {
    title.textContent = '관리';
    const property = Game.board[UIState.selected];
    const building = property?.owner === Game.actor && property.type !== undefined;
    body.innerHTML = `${building ? `<p>${UIState.selected+1}번 · ${buildingLabel(UIState.selected)} · ${property.status ?? '—'} 등급</p>` : ''}
      <ul><li>유지보수 · ${building && property.maintainedThisTurn ? '이번 턴 이행 완료' : '실행 미구현'} · 작업 재화 미사용</li>
      <li>${building ? (property.type === 0 ? '용도 전환' : '리모델링') : '용도 전환 / 리모델링'} · 작업 재화 1개 · 미구현</li>
      <li>매물 등록 / 매물 등록 취소 / 토지 매각 · 미구현</li></ul>`;
    return;
  }

  title.textContent = '구상';
  const index = UIState.selected;
  const property = Game.board[index];
  const action = property?.owner === 0 ? 'buy' : 'build';
  const label = action === 'buy' ? '토지 매입' : '일반 건물 건설';
  const cost = action === 'buy' ? Config.economy.landPrices[index] : Config.economy.buildCost;
  const error = property ? check(Game,index,action) : '';
  const target = property?.owner && property.owner !== Game.actor
    ? `<p>${index+1}번 · 상대 소유 부동산 · ${property.sale ? '등록 매물 매입 미구현' : '열람 전용'}</p>`
    : property
    ? `<p>${index+1}번 · ${owners[property.owner]} ${names[property.type]||'토지'}</p>
      <button class="primary propertyAction" ${error?'disabled':''}>${label} · ${cost} G</button>
      ${error?`<p>${error}</p>`:''}`
    : '<p>게임판에서 매입할 빈 토지 또는 건설할 내 토지를 선택하세요.</p>';
  body.innerHTML = target + '<p>상대가 등록한 매물 매입 · 거래 미구현</p>';
  const button = body.querySelector('.propertyAction');
  const turn = Game.currentTurn;
  if (button) button.onclick = () => {
    if (!canPlayerAct() || Game.currentTurn !== turn || UIState.action !== 'plan' || UIState.selected !== index) return;
    const result = act(Game,index,action);
    if (!result.ok) {
      showNotice('행동 불가',result.error);
      return;
    }
    UIState.action = null;
    renderPlay();
    document.querySelector('#manage').focus({preventScroll:true});
  };
}
function showNotice(title,body){document.querySelector('#noticeTitle').textContent=title;document.querySelector('#noticeText').textContent=body;if(!dialog.open)dialog.showModal()}
const ledgerNames=['경영 요약','운영수익 명세서','현금흐름표','자산 현황표','수익성 분석서','거래 기록부'];const shortNames=['요약','수익','현금','자산','분석','기록'];const investmentNames=['종합 평가','세부 평가','투자금 명세서','수익 배분 명세서','평가 기록'];
const investmentTabs=['평가','심사','투자','배분','기록'];
const factorNames=[['assetValue','자산 가치'],['operatingProfitability','운영 수익성'],['management','관리 능력'],['financialStability','재무 안정성'],['growthPotential','성장 가능성']];
function fmt(n){return `${n<0?'−':n>0?'+':''}${Math.abs(n)} G`}
function rows(a){return a.map(([k,v])=>`<div class="record"><span>${k}</span><strong class="${String(v).startsWith('−')?'neg':'pos'}">${v}</strong></div>`).join('')}
function docNotice(s){return `<div class="noCalc">${s}</div>`}
const ledgerIcon = '<svg width="27" height="29" viewBox="0 0 28 30"><rect x="3" y="2" width="22" height="25" rx="2" fill="#657D63" stroke="#304E3C"/><path d="M8 3V25 M12 9H21 M12 13H21 M12 17H18" stroke="#F8F7EA" stroke-width="1.4"/><path d="M5 26H24V29H5Q1 28 5 26" fill="#F8F7EA" stroke="#304E3C"/></svg>';
function ledgerContent(i) {
  const game = Game;
  const owner = game.actor;
  const cash = cashSummary(game);
  const properties = game.board.map((property, index) => ({...property,index})).filter(p => p.owner === owner);
  const buildings = properties.filter(p => p.type !== undefined);
  const operating = cash.entries.filter(entry => entry.category === 'operating_income');
  const proceeds = operating.reduce((sum, entry) => sum + entry.delta, 0);
  const line = (label, value, style = '') => `<div class="line ${style === 'sum' ? style : ''}"><span>${label}</span><b class="${style === 'sum' ? '' : style}">${value}</b></div>`;
  const note = text => `<p class="note">${text}</p>`;
  const metric = (label, value) => `<div class="metric"><small>${label}</small><strong>${value}</strong></div>`;
  const record = entry => `<div class="line" data-entry-id="${entry.id}"><span>${ENTRY_NAMES[entry.category]}${entry.property === null ? '' : ' · '+(entry.property+1)+'번'}</span><b class="${entry.delta < 0 ? 'neg' : 'pos'}">${fmt(entry.delta)}</b></div>`;
  if (i === 0) {
    return `<div class="metrics">${metric('보유 현금',cash.closing+' G')}${metric('추정 순자산','미산정')}${metric('턴당 NOI','미산정')}${metric('현금 증감',fmt(cash.closing-cash.opening))}</div>
      <h3>NOI 추이</h3>${note('미산정')}
      <h3>운영 현황</h3>${line('운영 건물',buildings.filter(p=>p.status!=='D').length+'개')}${line('미개발 토지',(properties.length-buildings.length)+'개')}${line('이번 턴 운영 수익',fmt(proceeds))}`;
  }
  if (i === 1) {
    const amounts = new Map(operating.map(entry => [entry.property, entry.delta]));
    const operatingRows = buildings.map(p=>`<tr><td>${p.index+1}번 ${names[p.type]}</td><td>${amounts.get(p.index) ?? '—'}</td><td>미산정</td><td>미산정</td></tr>`).join('');
    return `<div class="section">건물별 운영수익 · G</div><table><thead><tr><th>건물</th><th>지급 수익</th><th>OPEX</th><th>NOI</th></tr></thead>
      <tbody>${operatingRows || '<tr><td colspan="4">보유 건물 없음</td></tr>'}<tr class="total"><td>합계</td><td>${proceeds}</td><td>미산정</td><td>미산정</td></tr></tbody></table>
      <h3>운영수익 합계</h3>${line('실제 지급 운영 수익',proceeds+' G','sum')}${line('유효 총수입 (EGI)','미산정')}
      ${line('다음 턴 예상 임대수익',income(game)+' G')}${note('—는 이번 턴 지급 기록이 없는 건물입니다. EGI·OPEX·NOI 산식은 미확정입니다.')}`;
  }
  if (i === 2) {
    const group = (label, entries) => `<div class="section">${label}</div>${entries.map(record).join('') || note('기록 없음')}`;
    return line('기초 현금',cash.opening+' G','sum') +
      group('수입',cash.entries.filter(entry=>entry.delta >= 0)) +
      group('지출',cash.entries.filter(entry=>entry.delta < 0)) +
      line('기말/현재 현금',cash.closing+' G','sum') + line('순현금 증감',fmt(cash.closing-cash.opening));
  }
  if (i === 3) {
    const cost = property => (property.landBasis ?? 0)+(property.constructionBasis ?? 0);
    const groups = [
      ['현금',cash.closing,'#739BAC'],
      ['미개발 토지 취득원가',properties.filter(p=>p.type === undefined).reduce((total,p)=>total+cost(p),0),'#BDA984'],
      ['건물 및 부속 토지 원가',buildings.reduce((total,p)=>total+cost(p),0),'#729374']
    ];
    const total = groups.reduce((sum,[,amount])=>sum+amount,0);
    const composition = groups.filter(([,amount])=>amount>0).map(([label,amount,color])=>`<span title="${label}" style="width:${amount/total*100}%;background:${color}">${Math.round(amount/total*100)}%</span>`).join('');
    return `${metric('총자산 · 평가액','미산정')}<h3>자산 구성 · 현금 및 장부 원가</h3>
      <div class="assetbar" aria-hidden="true">${composition}</div>${groups.map(([label,amount,color])=>line(`<i class="swatch" style="background:${color}"></i>${label}`,amount+' G')).join('')}
      ${properties.map(p=>line(`${p.index+1}번 · ${names[p.type] || '미개발 토지'}`,`${cost(p)} G`)).join('') || note('보유 부동산 없음')}
      <h3>순자산</h3>${line('부채','미산정')}${line('추정 순자산','미산정','sum')}${note('부동산 금액은 장부에 기록된 취득·공사원가입니다.')}`;
  }
  if (i === 4) {
    return `<div class="section">건물별 수익률 · 턴 기준</div>${names.map(name=>line(name+' 건물','미산정')+'<div class="track"></div>').join('')}
      <h3>리모델링 회수 현황</h3>${line('투입 비용','미구현')}${line('누적 추가 NOI','미산정')}${line('회수율','미산정','sum')}${note('예상 기본 임대수익 '+income(game)+' G · 공식 수익률과 회수율 산식은 미확정입니다.')}`;
  }
  const journal = game.turnRecords.filter(turn=>turn.actor === owner).slice().reverse().map(turn => {
    const entries = entriesFor(game,turn,owner);
    return `<div class="turntag">제${turn.turn}턴</div>${entries.map(entry=>record(entry)+line('거래 후 잔액',entry.balance+' G')).join('') || note('경제 활동 기록 없음')}${line('기말/현재 현금',(turn.closingCash ?? cash.closing)+' G','sum')}`;
  });
  return '<div class="section">LR-4 · 턴별 통합 기록</div>'+journal.join('');
}
function renderLedger() {
  const index = UIState.ac;
  document.querySelector('#drawerBody').innerHTML = `<div class="handlezone" data-swipe><div class="handle"></div></div><div class="book">
    <div class="head" data-swipe>${ledgerIcon}<strong id="drawerTitle">DEVELOPMENT LEDGER</strong><button id="drawerClose" class="close" aria-label="패널 닫기">×</button></div>
    <div class="body"><article class="paper"><div class="scroll" tabindex="0" aria-label="회계 장부 본문">
      <div class="meta">AC-${index} · 제${Game.turn}턴 · ${ACTOR_NAMES[Game.actor]}</div>
      <h2>${ledgerNames[index]}</h2>${ledgerContent(index)}</div>
      <div class="foot">DEVELOPER'S RECORD · AC-${index}</div></article>
      <nav class="index" aria-label="회계 문서">${shortNames.map((name,i)=>`<button data-ac="${i}" class="${i === index ? 'sel' : ''}" aria-pressed="${i === index}"><b>${i}</b><span>${name}</span></button>`).join('')}</nav>
    </div></div>`;
  document.querySelectorAll('[data-ac]').forEach(button=>button.onclick=()=>{
    UIState.ac = Number(button.dataset.ac);
    renderLedger();
    document.querySelector(`[data-ac="${UIState.ac}"]`).focus({preventScroll:true});
  });
}
function investmentPaymentRows(report, line) {
  const details = report.investmentDetails;
  const prior = details.previousEvaluation;
  const basis = details.basis === 'test-fixed' ? '기존 고정액 테스트'
    : details.basis === 'off' ? '기본 지급 없음 · 공식 산식 미확정' : details.basis ?? '미확정';
  const reserved = details.reservedAmount === null ? '미확정'
    : prior ? details.reservedAmount+' G (테스트)' : '해당 없음';
  return line('투자 구분',details.kind) + line('투자 기준',basis) +
    line('이전 턴 평가',prior ? `제${prior.turn}턴 · 등급 ${prior.grade ?? '미산정'}` : '해당 없음') +
    line('당시 예상 투자금',prior ? prior.expectedInvestment+' G (테스트)' : '해당 없음') +
    line('턴 시작 시 예약액',reserved) + line('이번 턴 실제 지급',(report.investment?.delta ?? 0)+' G') +
    line('지급 시점',details.paidAt !== null ? `제${details.paidAt}턴 시작 · 장부 #${details.entryId}` : '지급 없음') +
    line('지급 전 자본',details.cashBeforeInvestment+' G') + line('지급 후 자본',report.cashAfterPayment+' G');
}
function investmentContent(index) {
  const owner = Game.actor;
  const history = Game.evaluations.filter(entry=>entry.actor === owner);
  const preview = UIState.review?.evaluation;
  const current = preview ?? history.at(-1);
  const previous = history.at(preview ? -1 : -2);
  const developerState = developer(Game);
  const report = Game.currentTurn.report;
  const amount = entry => entry ? entry.expectedInvestment+' G (테스트)' : '미평가';
  const line = (label,value,tone='') => `<div class="line"><span>${label}</span><b class="${tone}">${value}</b></div>`;
  const note = html => `<div class="note">${html}</div>`;
  const placeholder = '<div class="track" style="height:13px" aria-hidden="true"></div>';
  if (index === 0) {
    return `<div class="rating"><svg viewBox="0 0 150 150" role="img" aria-label="평가 등급 미산정">
      <circle cx="75" cy="75" r="66" fill="#E5E9D9" stroke="#789277" stroke-width="1.5"/>
      <circle cx="75" cy="75" r="58" fill="none" stroke="#41634D"/>
      <text x="75" y="52" text-anchor="middle" font-size="10" letter-spacing="2" fill="#41634D">RATING</text>
      <text x="75" y="95" text-anchor="middle" font-size="24" font-weight="bold" fill="#344E3D">미산정</text>
      </svg><div class="muted">종합 평가 점수</div><div class="score">${current?.score ?? '미산정'}</div><div class="muted">이전 평가 대비 ${current?.change ?? '미산정'}</div></div>
      <div class="divider"></div>${line('예상 투자금',amount(current),'positive')}${line('예상 투자자 배분액','미산정')}
      ${note(`<b class="positive">INVESTOR'S COMMENT</b><p>${preview ? '턴 종료 검토용 예상 평가 · 미확정' : current ? '턴 종료 평가 기록 · 평가 산식 미확정' : '아직 완료된 투자 평가 없음'}</p>${line('현재 현금',developerState.cash+' G')}${line('보유 부동산',Game.board.filter(property=>property.owner===owner).length+'개')}`) }`;
  }
  if (index === 1) {
    const axis = factorNames.map((_,i) => (i*72-90)*Math.PI/180);
    const grid = [80,60,40,20].map((radius,i) => `<polygon points="${axis.map(angle=>`${130+radius*Math.cos(angle)},${108+radius*Math.sin(angle)}`).join(' ')}" fill="${i===0?'#EDF0E2':'none'}" stroke="#B7C0AE"/>`).join('');
    const positions = [[130,14],[223,72],[194,194],[66,194],[37,72]];
    return `<svg class="radar" viewBox="0 0 260 224" role="img" aria-label="평가 항목 틀 · 점수 미산정">${grid}${factorNames.map(([,label],i)=>`<text x="${positions[i][0]}" y="${positions[i][1]}" text-anchor="middle" font-size="10" fill="#344E3D">${label}</text>`).join('')}</svg>
      <div class="divider"></div>${factorNames.map(([key,label],i)=>line(`<small>IE-${i+1}</small>　${label}`,current?.factors[key] ?? '미산정')+'<div class="track" style="height:5px"></div>').join('')}`;
  }
  if (index === 2) {
    const reserved = developerState.pendingEvaluationId !== null;
    const comparison = current && previous ? fmt(current.expectedInvestment-previous.expectedInvestment) : '비교 자료 없음';
    return `<div class="muted">다음 턴 예상 투자금</div><div class="major positive">${amount(current)}</div>
      <div class="positive">이전 평가 대비 ${comparison}</div><div class="divider"></div>
      ${line('이전 평가',amount(previous),'positive')}${placeholder}${line('현재 평가',amount(current),'positive')}${placeholder}
      <div class="divider"></div><b>투자금 증가 요인</b><p class="muted">평가 산식 미확정</p>
      ${note(`<div class="muted">지급 상태</div>${line('다음 자기 턴 예약액',reserved?developerState.pendingInvestment+' G (테스트)':'예약 없음')}
      ${investmentPaymentRows(report,line)}`) }`;
  }
  if (index === 3) {
    return `<div class="muted">예상 배분 대상 수익</div><div class="major">미산정</div><div class="split track" aria-hidden="true"></div>
      ${line('<i class="legend" style="background:#789277"></i>개발자 몫','미산정')}
      ${line('<i class="legend" style="background:#B39C73"></i>투자자 몫','미산정')}
      <div class="divider"></div><b>투자 관련 현금 흐름</b>${line('예상 투자금',amount(current),'positive')}${line('투자자 배분액','미산정')}
      <div class="divider"></div>${line('예상 순유입','미산정')}${note('수익 배분 및 상환은 미구현입니다.')}`;
  }
  return `<div class="line"><div><div class="muted">최근 평가 등급</div><div class="major">${current?.grade ?? '미산정'}</div></div>
    <div style="text-align:right"><div class="muted">최근 예상 투자금</div><b class="positive">${amount(current)}</b></div></div>
    <div class="divider"></div><b>턴별 투자 평가 기록</b>${history.map(entry=>`<div class="history" data-evaluation-id="${entry.id}">${line(`TURN ${String(entry.turn).padStart(2,'0')} · ${entry.grade ?? '미산정'}`,amount(entry),'positive')}<div class="track" style="height:15px"></div></div>`).join('') || note('종료된 평가 기록이 없습니다.')}
    ${note('<div class="muted">최근 평가 변화</div>등급 변화 미산정')}`;
}
function renderInvestor() {
  const index = UIState.review?.index ?? UIState.iv;
  document.querySelector('#drawerBody').innerHTML = `<div class="cover">
    <div class="handlearea" data-swipe><div class="handle"></div></div>
    <div class="coverhead" data-swipe><span id="drawerTitle">INVESTOR REVIEW</span><button id="drawerClose" class="close" aria-label="패널 닫기">×</button></div>
    <div class="spread"><article class="paper">
      <div class="meta"><span>IV-${index} · ${ACTOR_NAMES[Game.actor]}</span><span>TURN ${String(Game.turn).padStart(2,'0')}</span></div>
      <h2>${investmentNames[index]}</h2><div class="content" tabindex="0" aria-label="투자 평가서 본문">${investmentContent(index)}</div>
      <div class="footer">INVESTMENT RECORD</div></article>
      <nav class="tabs" aria-label="투자 평가 문서">${investmentTabs.map((name,i)=>`<button data-iv="${i}" class="tab ${i === index ? 'selected' : ''}" aria-pressed="${i === index}"><b>0${i}</b><span>${name}</span></button>`).join('')}</nav>
    </div></div>`;
  document.querySelectorAll('[data-iv]').forEach(button=>button.onclick=()=>{
    const index = Number(button.dataset.iv);
    if (UIState.review) UIState.review.index = index;
    else UIState.iv = index;
    renderInvestor();
    document.querySelector(`[data-iv="${index}"]`).focus({preventScroll:true});
  });
}
function ownedBuildings() {
  return Game.board.flatMap((property,index)=>property.owner === Game.actor && property.type !== undefined ? [index] : []);
}
function eligibleBuildings() {
  return ownedBuildings().filter(index=>!Game.board[index].maintainedThisTurn);
}
function managementTargets() {
  const eligible = eligibleBuildings();
  const {mode, targets} = UIState.management;
  if (mode === 'all') return eligible;
  if (mode === 'multi') return targets.filter(index=>eligible.includes(index));
  return eligible.includes(UIState.selected) ? [UIState.selected] : [];
}
function selectProperty(index) {
  if (!canPlayerAct() || ['ledger','invest'].includes(UIState.system)) return;
  UIState.selected = index;
  UIState.influence = false;
  const management = UIState.management;
  if (UIState.system === 'status' && management.mode === 'multi' && eligibleBuildings().includes(index)) {
    management.targets = management.targets.includes(index)
      ? management.targets.filter(target=>target !== index)
      : [...management.targets,index];
  }
  if (UIState.system !== 'status') {
    const property = Game.board[index];
    UIState.action = !property.owner ? 'plan' : property.owner === Game.actor
      ? (property.type === undefined ? 'plan' : 'manage')
      : (property.sale ? 'plan' : null);
  }
  renderBoard();
  renderDeed();
  renderActionPanel();
  if (UIState.system === 'status') renderStatus();
}
function buildingLabel(index) {
  const property = Game.board[index];
  const level = ['','I','II','III'][property.level] || '';
  return [names[property.type]+' 건물',level].filter(Boolean).join(' ');
}
function gradeToken(status) {
  return statusColors[status] ? `<span class="grade" style="background:${statusColors[status]}">${status}</span>` : '<span>—</span>';
}
function renderStatus(resetScroll=false) {
  const panel = document.querySelector('#managementPanel');
  const scroll = resetScroll ? 0 : panel.querySelector('.scroll')?.scrollTop ?? 0;
  const owned = ownedBuildings();
  const eligible = eligibleBuildings();
  const selected = UIState.selected;
  const targets = managementTargets();
  const {mode} = UIState.management;
  const work = developer(Game).work;
  const done = owned.length-eligible.length;
  const options = [['single','개별 선택'],['multi','복수 선택'],['all','전체 선택']];
  panel.innerHTML = `<div class="paper">
    <div class="flex between"><h2 id="managementTitle">관리 현황표</h2><button data-management="close" aria-label="현황표 닫기">×</button></div>
    <div class="flex between"><span>보유 건물 ${owned.length}개</span><span class="small">완료 ${done} · 미이행 ${eligible.length} · 작업 ${work}</span></div>
    <div class="counts">${Object.keys(statusColors).map(status=>`<div class="count">${gradeToken(status)}<strong>${owned.filter(index=>Game.board[index].status === status).length}</strong></div>`).join('')}</div>
    <div class="modes" role="group" aria-label="관리 방식">${options.map(([value,label])=>`<button data-management-mode="${value}" class="${value === mode ? 'active' : ''}" aria-pressed="${value === mode}">${label}</button>`).join('')}</div>
    ${mode === 'multi' ? '<div class="flex between"><span class="small">유지보수 대상 선택</span><div class="flex"><button data-management="all">모두 선택</button><button data-management="clear">해제</button></div></div>' : ''}
    <div class="scroll" aria-label="보유 건물 목록" tabindex="0">${owned.map(index=>{
      const property = Game.board[index];
      const focused = index === selected;
      const target = targets.includes(index);
      const completed = property.maintainedThisTurn;
      return `<button class="entry ${focused?'focus':''} ${target?'target':''}" data-management-row="${index}" ${target?'aria-pressed="true"':'aria-pressed="false"'}>
        <span class="stripe" style="background:${focused?'#E9C45F':target?'#41634D':'#C5C9B9'}"></span>
        ${mode !== 'single' ? `<span class="check ${target?'checked':''}">${target?'✓':completed?'–':''}</span>` : ''}
        <span class="small">${index+1}번</span><svg class="building-coin" viewBox="-35 -35 70 74" aria-hidden="true">${coin(0,0,31.25,property.type,property.level,property.status==='D')}</svg>
        <span class="grow"><b>${buildingLabel(index)}</b>${focused?'<span class="small detail-label">상세 확인 중</span>':''}
        <span class="tag ${completed?'muted':''}">${completed?'✓ 유지 완료':'유지 미이행'}</span><span class="tag">${property.type===0?'전환':'개선'} 미구현</span></span>
        ${gradeToken(property.status)}<span class="small">${completed?'완료':'미산정'}</span></button>`;
    }).join('') || '<p class="small">보유 건물 없음</p>'}</div>
    <div class="line"></div><div class="flex between"><span>선택 / 가능 건물</span><b id="targetCount">${targets.length} / ${eligible.length}개</b></div>
    <div class="flex between"><span>유지보수 비용</span><b class="big expense">미산정</b></div>
    <div class="flex between"><span>예상 잔여 현금</span><b class="big balance">미산정</b></div>
    <button class="primary full" data-management="preview" ${targets.length ? '' : 'disabled'}>${mode==='single'?'개별':mode==='multi'?'선택 건물':'전체'} 유지보수 확인</button>
    <p class="small">실제 유지보수는 v0.5에서 제공됩니다.</p>
    <div class="line"></div>
    ${owned.includes(selected) ? `<b>${selected+1}번 · ${buildingLabel(selected)}</b>
      <div class="small">${Game.board[selected].maintainedThisTurn?'이번 턴 유지보수 완료':'이번 턴 유지보수 미이행'}</div>
      <button class="full" disabled>${Game.board[selected].type===0?'용도 전환':'리모델링'} · 작업 재화 1</button>`
    : '<p class="small">상세 확인할 자기 건물을 선택하세요.</p>'}</div>`;
  panel.querySelector('.scroll').scrollTop = scroll;
  if (UIState.review) {
    panel.querySelectorAll('button:not([data-management="close"])').forEach(button=>button.disabled=true);
  }
}
const managementPanel = document.querySelector('#managementPanel');
const managementConfirm = document.querySelector('#managementConfirm');
managementPanel.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (UIState.review) {
    if (button.dataset.management === 'close') cancelTurnReview();
    return;
  }
  const {management, managementMode, managementRow} = button.dataset;
  if (management === 'close') return dismissDrawer();
  if (management === 'preview') {
    const targets = managementTargets();
    if (!targets.length) return;
    managementConfirm.querySelector('.confirmation-targets').innerHTML = targets.map(index=>
      `<div class="flex between"><span>${index+1}번 · ${buildingLabel(index)}</span>${gradeToken(Game.board[index].status)}</div>`
    ).join('');
    managementConfirm.showModal();
    return;
  }
  if (managementRow !== undefined) {
    selectProperty(Number(managementRow));
    managementPanel.querySelector(`[data-management-row="${managementRow}"]`).focus({preventScroll:true});
    return;
  }
  if (managementMode) UIState.management.mode = managementMode;
  if (management === 'all') UIState.management.targets = eligibleBuildings();
  if (management === 'clear') UIState.management.targets = [];
  renderBoard();
  renderStatus(Boolean(managementMode));
  const selector = managementMode ? `[data-management-mode="${managementMode}"]` : `[data-management="${management}"]`;
  managementPanel.querySelector(selector)?.focus({preventScroll:true});
});
managementConfirm.addEventListener('cancel', event=>event.preventDefault());
managementConfirm.querySelectorAll('[data-confirm-close]').forEach(button=>button.onclick=()=>managementConfirm.close());
const systems={ledger:'DEVELOPMENT LEDGER',invest:'INVESTOR REVIEW',status:'현황표 · MS-4',trade:'거래 · GP-8'};
function closeDrawer() {
  const wasManagement = UIState.system === 'status';
  UIState.system = null;
  managementPanel.hidden = true;
  if (wasManagement) renderBoard();
  document.querySelector('#drawer').hidden = true;
  document.querySelector('#drawerBackdrop').hidden = true;
  document.querySelector('#play').classList.remove('document-open');
  for (const element of document.querySelector('#play').children) element.inert = false;
  document.querySelectorAll('[data-system]').forEach(b => b.setAttribute('aria-expanded','false'));
}
function refreshOpenSystem(){if(UIState.system==='ledger')renderLedger();else if(UIState.system==='invest')renderInvestor();else if(UIState.system==='status')renderStatus()}
function openSystem(k){
  if (UIState.review || Game.actor !== 1) return;
  if(UIState.system===k){dismissDrawer();return}
  closeDrawer();
  UIState.action = null;
  renderActionPanel();
  UIState.system=k;
  if (k === 'status') {
    managementPanel.hidden = false;
    document.querySelector('[data-system="status"]').setAttribute('aria-expanded','true');
    renderBoard();
    renderStatus(true);
    return;
  }
  const drawer = document.querySelector('#drawer');
  drawer.dataset.systemPanel = k;
  drawer.setAttribute('aria-label',systems[k]);
  document.querySelector('#drawerLegacyTitle').textContent=systems[k];
  drawer.hidden=false;
  const isDocument = k === 'ledger' || k === 'invest';
  drawer.setAttribute('role','region');
  document.querySelector('#play').classList.toggle('document-open',isDocument);
  for (const element of document.querySelector('#play').children) {
    element.inert = isDocument && !element.classList.contains('access');
  }
  drawerBackdrop.hidden = !isDocument;
  document.querySelectorAll('[data-system]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.system===k)));
  if(k==='ledger'){renderLedger()}else if(k==='invest'){renderInvestor()}else document.querySelector('#drawerBody').innerHTML='<div class="placeholder">부동산 거래 · GP-8: v0.6 구현 예정</div>';
  document.querySelector('#systemFoot').textContent=k==='trade'?'연결 구조 · 실제 거래 미구현':'실제 게임 데이터 · 미산정 항목은 공식 산식 미확정';
  document.querySelector('#drawer').scrollTop=0;document.querySelector('#drawer').focus({preventScroll:true})
}
document.querySelectorAll('[data-system]').forEach(b=>b.onclick=()=>openSystem(b.dataset.system));
function dismissDrawer() {
  const system = UIState.system;
  if (!system) return;
  closeDrawer();
  document.querySelector(`[data-system="${system}"]`)?.focus({preventScroll:true});
}
const systemDrawer = document.querySelector('#drawer');
systemDrawer.addEventListener('click', e => {
  if (!e.target.closest('#drawerClose, #drawerLegacyClose')) return;
  if (UIState.review) cancelTurnReview();
  else dismissDrawer();
});
const drawerBackdrop = document.querySelector('#drawerBackdrop');
drawerBackdrop.addEventListener('wheel', event=>event.preventDefault(), {passive:false});
for (const action of ['plan', 'manage']) {
  document.querySelector('#' + action).onclick = () => {
    if (!canPlayerAct()) return;
    closeDrawer();
    UIState.action = UIState.action === action ? null : action;
    renderActionPanel();
  };
}
document.querySelector('#closeAction').onclick = () => {
  const action = UIState.action;
  UIState.action = null;
  renderActionPanel();
  document.querySelector('#' + action)?.focus({preventScroll:true});
};

const report = document.querySelector('#report');
function showReportTab(tab) {
  const record = Game.currentTurn.report;
  const incomeTab = tab === 'income';
  const entries = record.operatingEntries.map(entry => [`${entry.property+1}번 건물`, fmt(entry.delta)]);
  document.querySelector('#reportBody').innerHTML = incomeTab
    ? `<h3>운영 수익</h3>${rows([...entries,['전체 운영 수익',fmt(record.operatingTotal)]])}`
    : `<h3>투자금 명세서</h3>${investmentPaymentRows(record,(label,value)=>rows([[label,value]]))}`;
  for (const button of report.querySelectorAll('[data-report]')) {
    button.setAttribute('aria-pressed', String(button.dataset.report === tab));
  }
}
function openReport() {
  if (Game.actor !== 1 || report.open || UIState.review || Game.currentTurn.status === '종료') return;
  const record = Game.currentTurn.report;
  document.querySelector('#reportSummary').textContent =
    `제 ${record.turn}턴 · ${ACTOR_NAMES[record.actor]} · 지급 후 보유 자본 ${record.cashAfterPayment} G`;
  showReportTab('income');
  report.showModal();
  document.querySelector('#confirmReport').focus({preventScroll:true});
}
for (const button of report.querySelectorAll('[data-report]')) {
  button.onclick = () => showReportTab(button.dataset.report);
}
report.addEventListener('cancel', e => e.preventDefault());
document.querySelector('#confirmReport').onclick = () => {
  report.close();
  if (Game.currentTurn.status === '보고서') {
    acknowledgeTurn(Game);
    renderPlay();
    document.querySelector('#plan').focus({preventScroll:true});
  }
};
const turnReview = document.querySelector('#turnReview');
const reviewContent = document.querySelector('#reviewContent');
const confirmEnd = document.querySelector('#confirmEnd');

function restoreReviewPanels() {
  systemDrawer.hidden = true;
  document.querySelector('#drawerBackdrop').after(systemDrawer);
  managementPanel.hidden = true;
  document.querySelector('#play .access').before(managementPanel);
}
function showReview(section) {
  const review = UIState.review;
  if (!review || review.confirming) return;
  restoreReviewPanels();
  for (const tab of turnReview.querySelectorAll('[data-review]')) {
    tab.setAttribute('aria-pressed',String(tab.dataset.review === section));
  }
  const panel = section === 'invest' ? systemDrawer : managementPanel;
  reviewContent.append(panel);
  panel.hidden = false;
  if (section === 'invest') {
    systemDrawer.dataset.systemPanel = 'invest';
    systemDrawer.setAttribute('aria-label',systems.invest);
    renderInvestor();
  } else {
    review.sawManagement = true;
    renderStatus(true);
  }
  confirmEnd.disabled = !review.sawManagement;
  reviewContent.scrollTop = 0;
}
function cancelTurnReview() {
  if (!UIState.review || UIState.review.confirming) return;
  restoreReviewPanels();
  UIState.review = null;
  turnReview.close();
  renderPlay();
  document.querySelector('#endTurn').focus({preventScroll:true});
}
document.querySelector('#endTurn').onclick = () => {
  if (!canPlayerAct()) return;
  closeDrawer();
  UIState.review = {turn:Game.currentTurn,evaluation:calculateEvaluation(Game),index:0,sawManagement:false,confirming:false};
  document.querySelector('#endTurn').disabled = true;
  showReview('invest');
  turnReview.showModal();
};
for (const button of turnReview.querySelectorAll('[data-review]')) {
  button.onclick=()=>showReview(button.dataset.review);
}
turnReview.addEventListener('cancel',event=>{
  event.preventDefault();
  cancelTurnReview();
});
document.querySelector('#cancelEnd').onclick = cancelTurnReview;
confirmEnd.onclick = () => {
  const review = UIState.review;
  if (!review || review.confirming || !review.sawManagement || review.turn !== Game.currentTurn || Game.actor !== 1 || !canAct(Game)) return;
  review.confirming = true;
  confirmEnd.disabled = true;
  finishTurn(Game);
  restoreReviewPanels();
  UIState.review = null;
  turnReview.close();
  UIState.action = null;
  UIState.selected = null;
  UIState.influence = false;
  UIState.management.targets = [];
  advanceDeveloper(Game);
  renderPlay();
  scheduleRivalStep();
};
document.querySelector('#testInvest').onclick=()=>{
  if (!canPlayerAct()) return;
  Config.economy.investment.mode=Config.economy.investment.mode==='off'?'test-fixed':'off';
  renderPlay();showNotice('테스트 전용 설정',`다음 턴 종료 평가부터 투자금 ${Config.economy.investment.mode==='test-fixed'?'50 G':'0 G'}를 예약합니다. 이미 기록된 평가 및 예약금은 변경되지 않습니다. 정식 산식이 아닙니다.`)
};

const RIVAL = 2;

function projectGame(game) {
  return {
    ...game,
    board: game.board.map(property => ({...property})),
    developers: {
      1: {...game.developers[1]},
      2: {...game.developers[2]}
    },
    currentTurn: {...game.currentTurn, entryIds: []},
    turnRecords: [], journal: [], evaluations: [], audit: []
  };
}

const rivalRules = {
  economy: Config.economy,
  check, cost: actionCost, income,
  investment: (game, actor) => calculateEvaluation({...game, actor}).expectedInvestment,
  project(game, option) {
    const projection = projectGame(game);
    if (option.action !== 'skip') act(projection, option.index, option.action);
    return projection;
  },
  nextTurn(game) {
    const projection = projectGame(game);
    finishTurn(projection);
    advanceDeveloper(projection);
    acknowledgeTurn(projection);
    return projection;
  }
};

let rivalRun = null;
let rivalTimer = null;
const rivalActivity = document.querySelector('#rivalActivity');

function scheduleRivalStep() {
  if (rivalTimer !== null || Game.actor !== RIVAL) return;
  if (rivalRun?.game !== Game || rivalRun.turn !== Game.currentTurn) {
    rivalRun = {game: Game, turn: Game.currentTurn, acted: false};
    rivalActivity.textContent = '라이벌 턴 시작 · 균형형 AI 판단 중';
  }
  const run = rivalRun;
  const delay = run.acted ? BalancedAI.config.delay.result : BalancedAI.config.delay.thinking;
  rivalTimer = setTimeout(() => {
    rivalTimer = null;
    if (Game !== run.game || Game.currentTurn !== run.turn || Game.actor !== RIVAL) return;
    if (!run.acted) {
      acknowledgeTurn(Game);
      const decision = BalancedAI.decide(Game, rivalRules);
      const {action, index} = decision.selected;
      const result = action === 'skip' ? {ok:true,skipped:true} : act(Game,index,action);
      Game.audit.push({...decision,execution:result});
      run.acted = true;
      rivalActivity.textContent = result.ok && !result.skipped
        ? `라이벌 · ${index+1}번 ${action === 'buy' ? '토지 매입' : '일반 건물 건설'}`
        : '라이벌 · 구상 행동 생략';
      renderPlay();
      scheduleRivalStep();
      return;
    }
    if (!finishTurn(Game) || !advanceDeveloper(Game)) return;
    rivalRun = null;
    rivalActivity.textContent += ' · 턴 종료';
    renderPlay();
    openReport();
  }, delay);
}

window.addEventListener('pagehide', () => {
  clearTimeout(rivalTimer);
  rivalTimer = null;
});
window.addEventListener('pageshow', event => {
  if (event.persisted && Game.actor === RIVAL) scheduleRivalStep();
});

beginTurn(Game);
renderPlay();
openReport();
