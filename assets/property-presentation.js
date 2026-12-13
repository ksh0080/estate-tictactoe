'use strict';

const companyNames={1:'Atlas',2:'Terra'};
const deedTabs=['기본','운영','가치','영향','거래'];
const deedAmount=value=>Number.isFinite(value)?value+' G':'기록 없음';
const deedLine=(label,value)=>`<div class="line"><span>${label}</span><strong>${value}</strong></div>`;

function renderDeveloperCards() {
  for (const actor of [1,2]) {
    const state=developer(Game,actor);
    const properties=Game.board.filter(tile=>tile.owner===actor);
    const buildings=properties.filter(tile=>tile.type!==undefined);
    const turn=Game.turnRecords.findLast(record=>record.actor===actor);
    const move=turn?.actions.at(-1);
    const active=!Game.result && Game.actor===actor;
    const stats=document.querySelector(actor===1?'#playerStats':'#rivalStats');
    const card=stats.parentElement;
    const summaryOpen=stats.querySelector('details')?.open ?? false;
    card.classList.add('gp2-card');
    card.classList.toggle('active',active);
    card.querySelector('header').innerHTML=`<span><b>${companyNames[actor]}</b> · ${ACTOR_NAMES[actor]}</span>
      <span class="gp2-state">${Game.result?'게임 종료':active?(actor===1?'현재 차례':'행동 중'):'대기'}</span>`;
    const expected=actor===1?income(Game,actor):null;
    stats.innerHTML=`<div class="gp2-kpis">${deedLine('보유 현금',state.cash+' G')}${actor===1?deedLine('예상 운영수익',expected+' G/턴'):''}</div>
      <div class="gp2-counts">${deedLine('미개발 토지',properties.length-buildings.length+'개')}${deedLine('건물',buildings.length+'개')}</div>
      ${move?deedLine('최근 행동',`${move.index+1}번 · ${ACTION_NAMES[move.action]}`):''}`;
    if (actor!==1) continue;
    const lastEntry=Game.journal.findLast(entry=>entry.actor===actor && entry.turn===Game.turn);
    const report=turn?.report;
    const evaluation=Game.evaluations.findLast(entry=>entry.actor===1);
    const maintenance=buildings.filter(tile=>!tile.maintainedThisTurn)
      .reduce((sum,tile)=>sum+(Config.economy.maintenance[tile.status] ?? 0),0);
    const actual=periodOperating(turn,entriesFor(Game,turn,actor));
    const expectedOpex=buildings.every(tile=>Number.isFinite(Config.economy.maintenance[tile.status]))
      ? buildings.reduce((sum,tile)=>sum+Config.economy.maintenance[tile.status],0) : null;
    const openTurn=Game.actor===actor && !Game.result && turn?.status!=='종료';
    const endIncome=openTurn ? calculateEvaluation(Game).expectedIncome : turn?.evaluationId!=null ? turn.expectedIncomeAtEnd : null;
    const accountingAmount=value=>Number.isFinite(value)?deedAmount(value):'미산정';
    const expectedAtStart=report?.operatingBuildings?.reduce((sum,item)=>sum+item.amount,0);
    const compared=Number.isFinite(expectedAtStart)?fmt(expected-expectedAtStart):'기록 없음';
    const countBaseline=(current,initial)=>Number.isInteger(initial)?String(current-initial).replace(/^([1-9])/,'+$1'):'기록 없음';
    const allowed=!Game.result && Game.actor===1 && !UIState.review;
    stats.insertAdjacentHTML('beforeend',`<div class="gp2-counts">
      ${deedLine('구입',Game.result?'종료':turn?.planUsed?'사용 완료':'미사용')}${deedLine('작업 재화',workToken(state.work))}</div>
      ${lastEntry?`<div class="line gp2-cash-change"><span>최근 현금 변동</span><strong>
        <span class="${lastEntry.delta<0?'neg':'pos'}">${fmt(lastEntry.delta)}</span><span>${ENTRY_NAMES[lastEntry.category]}</span>
      </strong></div>`:''}
      <details class="gp2-summary" ${summaryOpen?'open':''}><summary>경영 요약</summary>
      ${deedLine('턴 시작 대비 예상 수익 변화',compared)}
      ${deedLine('턴 시작 대비 토지·건물 변화',countBaseline(properties.length-buildings.length,report?.landCount)+' / '+countBaseline(buildings.length,report?.operatingBuildings?.length))}
      ${deedLine('이번 턴 실제 운영 지급 (EGI)',accountingAmount(actual.egi))}
      ${deedLine('실제 유지보수 지출 (OPEX)',accountingAmount(actual.opex))}
      ${deedLine('실제 NOI',accountingAmount(actual.noi))}
      ${deedLine('턴 종료 예상 EGI',accountingAmount(endIncome))}
      ${deedLine('현재 조건 예상 OPEX · 전체 건물 1회',accountingAmount(expectedOpex))}
      ${deedLine('현재 조건 예상 NOI',accountingAmount(expectedOpex===null?null:expected-expectedOpex))}
      ${deedLine('미이행 건물 유지보수 비용',deedAmount(maintenance))}
      ${deedLine('다음 자기 턴 예약 투자금',state.pendingEvaluationId!=null?deedAmount(state.pendingInvestment):'예약 없음')}
      ${deedLine('최근 확정 평가 등급',evaluation?.grade ?? '기록 없음')}
      <div class="gp2-links">${[['ledger','운영 수익 명세'],['invest','투자 평가서'],['status','관리 현황표']]
        .map(([system,label])=>`<button type="button" data-gp2-system="${system}" ${allowed&&lessonSystem(system)?'':'disabled'}>${label}</button>`).join('')}</div></details>`);
    stats.querySelectorAll('[data-gp2-system]').forEach(button=>button.onclick=event=>{
      const system=button.dataset.gp2System;
      if (system==='ledger') {
        UIState.ac=1;
        if (UIState.system==='ledger') {renderLedger();return;}
      }
      openSystem(system,event);
    });
  }
}

function deedTileIllustration(tile,className) {
  const ownerColor=['#BFA17A','#B6D0E1','#E1BDA5'][tile.owner];
  const graphic=tile.type===undefined?'':coin(50,47,31.25,tile.type,tile.level,tile.status==='D');
  return `<svg class="${className}" viewBox="0 0 100 100" aria-hidden="true">${rect(1,1,98,98,5,ownerColor)}${graphic}</svg>`;
}

function deedMap(selected,relations=[]) {
  return `<div class="gp3-map" role="img" aria-label="3×3 지도 · ${selected+1}번 부동산">
    ${Game.board.map((_,index)=>{
      const relation=relations.find(item=>item.index===index);
      return `<span data-current="${selected===index}" data-direction="${relation?.direction ?? ''}" aria-hidden="true">${index+1}${relation?relation.direction==='in'?' ↘':' ↗':''}</span>`;
    }).join('')}</div>`;
}

function deedRelationships(index) {
  const from=Game.board[index];
  const supplies=(a,b)=>a.type===1 && b.type===3 || a.type===3 && b.type===2;
  return Game.board.flatMap((other,target)=>{
    const distance=distanceImpact(index,target);
    if (index===target || !distance || !from.owner || !other.owner) return [];
    const direction=supplies(from,other)?'out':supplies(other,from)?'in':null;
    if (!direction) return [];
    return [{index:target,direction,distance,stopped:from.status==='D'||other.status==='D'}];
  });
}

function deedOperation(index,tile,economy) {
  if (tile.type===undefined) return '<p>미개발 토지 · 운영수익 적용 안 됨</p>';
  const rules=Config.economy;
  const normal=operatingEconomy(Game.board.map((p,i)=>i===index?{...p,status:'A'}:p))[index];
  const base=[rules.rent,rules.office.base,rules.commercial.base,rules.residential.base][tile.type];
  const turn=Game.turnRecords.findLast(record=>record.actor===tile.owner);
  const sameBuilding=turn?.report?.operatingBuildings.some(record=>record.index===index && record.type===tile.type);
  const paid=turn?.report?.operatingEntries.find(entry=>entry.property===index);
  const expenses=turn && entriesFor(Game,turn,tile.owner).filter(entry=>entry.property===index && entry.category==='maintenance_cost');
  const cost=actionCost(index,'maintain',Game);
  return (tile.status==='D'?'<p>운영 중단</p>':'')+
    deedLine('기본 수익',deedAmount(base))+deedLine('특수 용도 수익',tile.type===0?'적용 안 됨':tile.status==='D'?'중단':deedAmount(economy.raw-base))+
    deedLine('등급 보정',Math.round(rules.gradeRevenue[tile.status]*100)+'%')+
    deedLine('정상 A 예상 운영수익',deedAmount(normal.amount))+deedLine('현재 예상 운영수익',deedAmount(economy.amount))+
    deedLine('다음 유지보수 비용',deedAmount(cost))+
    deedLine('최근 자기 턴 실제 지급',sameBuilding?deedAmount(paid?.delta ?? 0):'기록 없음')+
    deedLine('최근 자기 턴 실제 유지비',expenses?.length?deedAmount(-expenses.reduce((sum,entry)=>sum+entry.delta,0)):'기록 없음')+
    (tile.type===3?deedLine('입주민 / 수용량',economy.residents+' / '+rules.residential.capacity)
      :tile.type===2?deedLine('유효 수요 / 수용량',economy.demand+' / '+rules.commercial.capacity)
      :tile.type===1?deedLine('거리·등급 보정 전 고정 증가',tile.status==='D'?'중단':
        `${rules.office.residents+rules.office.boost*(tile.level ?? 0)}명 · 강화 ${tile.level ?? 0}`):'');
}

function deedValue(index,tile) {
  if (!tile.owner) return '<p>보유 장부 원가 적용 안 됨</p>'+deedLine('시스템 매입가',deedAmount(actionCost(index,'buy',Game)));
  const basis=propertyBasis(tile);
  const land=tile.landBasis;
  const construction=tile.constructionBasis;
  const improvement=tile.upgradeBasis;
  const split=(amount)=>basis>0?(amount ?? 0)*100/basis:0;
  const graph=basis>0?`<div class="gp3-donut" role="img" aria-label="취득원가 구성" style="--land:${split(land)}%;--built:${split(land)+split(construction)}%"></div>`:'';
  return graph+deedLine('장부 원가 합계',deedAmount(basis))+deedLine('토지 취득원가',deedAmount(land))+
    (tile.type===undefined?'':deedLine('건설·인수 원가',deedAmount(construction))+deedLine('전환·리모델링 원가',deedAmount(improvement ?? 0)))+
    deedLine('시장 평가액','미확정')+deedLine('장부 대비 평가 차액·비율','미확정')+
    (tile.sale?deedLine('저장된 매물가',deedAmount(tile.sale.price)):'')+
    (tile.owner===1 && tile.type===undefined && Number.isFinite(land)
      ?deedLine('시스템 매각가',deedAmount(Math.floor(land*Config.economy.trade.landRefund))):'');
}

function deedImpact(index,tile) {
  const relationships=deedRelationships(index);
  const current=operatingEconomy(Game.board);
  const compare=(source,target)=>{
    const metric=Game.board[target].type===3?'residents':'demand';
    const without=operatingEconomy(Game.board.map((other,i)=>i===source?{...other,status:'D'}:other));
    return ` · 현재 배치 기여 ${current[target][metric]-without[target][metric]}${metric==='residents'?'명':' 수요'}`;
  };
  const limits=tile.type===3 && current[index].residents>=Config.economy.residential.capacity ||
    tile.type===2 && current[index].demand>=Config.economy.commercial.capacity;
  return deedMap(index,relationships)+(limits?'<p>수용량 상한 도달</p>':'')+
    (tile.status==='D'?'<p>운영 중단 · 영향 효과 중단</p>':'')+
    `<p>받는 관계 ${relationships.filter(r=>r.direction==='in').length}건 · 주는 관계 ${relationships.filter(r=>r.direction==='out').length}건</p>`+
    (relationships.map(({index:target,direction,distance,stopped})=>`<details><summary>${direction==='in'?'← 받는 영향':'→ 주는 영향'} · ${target+1}번</summary>
      <p>${stopped?'운영 중단으로 영향 없음':`거리 계수 ${Math.round(distance*100)}%${direction==='in'?compare(target,index):compare(index,target)}`}</p>
      <button type="button" data-deed-preview="${target}" ${canPlayerAct()&&lessonTile(target)?'':'disabled'}>대상 정보 확인</button>
      ${UIState.deedTarget===target?`<p>${target+1}번 · ${owners[Game.board[target].owner]} · ${names[Game.board[target].type]}</p><button type="button" data-deed-move="${target}">이 부동산의 증서 열기</button>`:''}</details>`).join('')||'<p>적용되는 관계 없음</p>');
}

function deedTrade(index,tile) {
  const action=!tile.owner?'buy':tile.owner===1?
    tile.type===undefined?'sell':tile.sale?'unlist':'list':tile.sale?'purchase':null;
  const routes={buy:'GP-7',sell:'GP-7',list:'GP-7',unlist:'GP-8',purchase:'GP-8'};
  const reasons=action?propertyActionRestrictions(index,action,undefined):[];
  const transfers=Game.journal.filter(entry=>entry.property===index && entry.category==='property_purchase');
  const last=transfers.at(-1);
  const nextOwner=action==='sell'?0:['buy','purchase'].includes(action)?1:tile.owner;
  const preview=nextOwner!==tile.owner?`<div class="gp3-trade-preview">
    <span>${deedTileIllustration(tile,'')}${owners[tile.owner]}</span><span aria-hidden="true">→</span>
    <span>${deedTileIllustration({...tile,owner:nextOwner},'')}${owners[nextOwner]}</span></div>`:'';

  return deedLine('현재 소유자',owners[tile.owner])+preview+
    (tile.sale?deedLine('저장된 매물가',deedAmount(tile.sale.price)):'')+
    (!tile.owner?deedLine('시스템 매입가',deedAmount(actionCost(index,'buy',Game))):'')+
    (action==='sell' && Number.isFinite(tile.landBasis)?deedLine('시스템 매각가',deedAmount(Math.floor(tile.landBasis*Config.economy.trade.landRefund))):'')+
    (action==='sell' && Number.isFinite(tile.landBasis)
      ?deedLine('장부 대비 예상 매각 손익',fmt(Math.floor(tile.landBasis*Config.economy.trade.landRefund)-propertyBasis(tile))):'')+
    (last?deedLine('최근 인수 기록',`${owners[last.counterparty]} → ${owners[last.actor]} · ${deedAmount(-last.delta)}`):deedLine('최근 인수 기록','기록 없음'))+
    `<details><summary>거래 근거 및 제한</summary>${action?`<p>${ACTION_NAMES[action]} · ${reasons[0]?.message ?? '실행 가능'}</p>
      <ul>${reasons.slice(1).map(reason=>`<li>${reason.message}</li>`).join('')}</ul>`:'<p>라이벌 미등록 부동산은 직접 거래할 수 없습니다.</p>'}
      <p>건물 인수 시 토지와 건물이 함께 이전됩니다. 등록과 취소는 현금과 소유권을 바꾸지 않습니다.</p></details>`+
    (action&&canPlayerAct()?`<button type="button" data-deed-action="${action}">${routes[action]} · ${ACTION_NAMES[action]} 열기</button>`:'');
}

function deedDetails(index,tile,economy) {
  const tab=UIState.deedTab ?? 0;
  const bodies=[()=>deedMap(index)+deedLine('개발 상태',tile.type===undefined?'미개발':'건물 보유')+
    (tile.type!==undefined?deedLine('리모델링 단계',tile.type===0?'적용 안 됨':String(tile.level ?? 0)):''),()=>deedOperation(index,tile,economy),
    ()=>deedValue(index,tile),()=>deedImpact(index,tile),()=>deedTrade(index,tile)];
  return `<details class="gp3-expand" ${UIState.deedExpanded?'open':''}><summary>상세 증서</summary><nav class="gp3-tabs" aria-label="부동산 증서 정보">${deedTabs.map((name,i)=>
    `<button type="button" data-deed-tab="${i}" aria-pressed="${tab===i}">${name}</button>`).join('')}</nav>
    <div class="gp3-detail">${bodies[tab]()}</div></details>`;
}

// Forecasts run the existing reducer against a copy. Successful engine records
// remain the only source of actual results.
function actionForecast(index, action, type) {
  const projected=structuredClone(Game);
  const result=action==='maintain'?maintainBatch(projected,[index]):act(projected,index,action,type);
  return result.ok?projected:null;
}
// The forecast keeps other actions and the rival's next turn out of both scenarios.
function maintenanceComparison(indices, planned = undefined) {
  const scenario=game=>{
    const grades=new Map(projectedGrades(game));
    const board=game.board.map((tile,index)=>grades.has(index)?{...tile,status:grades.get(index)}:tile);
    const ended=Boolean(game.result || victoryLines({board},game.actor).length);
    return {grades,operating:ended?null:operatingEconomy(board)};
  };
  const baseline=scenario(Game);
  if (!indices.length) return {baseline,selected:null,unavailable:'선택 없음'};
  let error;
  if (planned===undefined) {
    planned=structuredClone(Game);
    const result=maintainBatch(planned,indices);
    if (!result.ok) {
      error=result.error;
      planned=null;
    }
  }
  return {baseline,selected:planned?scenario(planned):null,unavailable:error || '미산정'};
}
function maintenanceGradeLabel(scenario,index) {
  const grade=scenario?.grades.get(index);
  return grade ? grade+(grade==='D'?' · 운영 중단':' · 운영 가능') : '미산정';
}
function maintenanceEffectLabel(scenario,index) {
  if (!scenario) return '미산정';
  if (!scenario.operating) return '해당 없음 · 게임 종료';
  const amount=scenario.operating[index]?.amount;
  return Number.isFinite(amount)?amount+' G':'미산정';
}
function maintenanceComparisonDetails(index,comparison,selected) {
  const {baseline,selected:plan,unavailable}=comparison;
  const tile=Game.board[index];
  const row=(label,value)=>`<div class="line flex between"><span>${label}</span><strong>${value}</strong></div>`;
  const paired=(label,display)=>row('추가 이행 없음 · '+label,display(baseline,index))+
    row((selected?'선택 대상 이행':'현재 선택 반영')+' · '+label,plan?display(plan,index):'미산정');
  return `<section aria-label="유지보수 예상 비교">
    <p>현재 확정 ${tile.status} · ${tile.maintainedThisTurn?'이번 턴 유지 완료':'이번 턴 유지 미이행'} · ${selected?'선택 대상':'미선택 대상'}</p>
    ${paired('턴 종료 예상 등급',maintenanceGradeLabel)}
    ${paired('다음 자기 턴 예상 운영수익',maintenanceEffectLabel)}
    <p>라이벌 행동과 이후 변화를 제외한 예상입니다.${plan?'':` 선택 반영 미산정 · ${unavailable}`}</p>
  </section>`;
}
const actionIconPaths={
  buy:'M12 22s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Z M12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  build:'M3 17h15l3 4H3z M7 17V9h6l3 8 M13 9l4-5 4 2v5',
  purchase:'M4 22V5h16v17 M1 22h22 M8 10h2m4 0h2m-8 5h2m4 0h2',
  maintain:'M15 3a5 5 0 0 0-5 7L3 17a2 2 0 0 0 4 4l7-7a5 5 0 0 0 7-5l-4 2-4-4z',
  convert:'M3 8h17m-4-4 4 4-4 4 M21 16H4m4-4-4 4 4 4',
  remodel:'M8 3h9l4 4-4 4-3-2L5 21l-3-3L11 7 8 6z'
};
function actionIcon(action) {
  const path=actionIconPaths[action];
  return path?'<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>':'';
}
function actionQuote(index, action, type) {
  const property=Game.board[index];
  if (action==='sell') return ['예상 매각대금',Math.floor(property.landBasis*Config.economy.trade.landRefund)];
  if (action==='list') return ['등록 가격',listingPrice(property)];
  if (action==='unlist') return ['거래 비용',null];
  return [action==='purchase'?'매입 가격':'비용', actionCost(index,action,Game,type)];
}
function actionAnalysis(index, action, type) {
  const projected=actionForecast(index,action,type);
  if (!projected) return '<p>실행 제한으로 예상 변화 미산정</p>'+
    (action==='maintain' && !lesson?maintenanceComparisonDetails(index,maintenanceComparison([index]),true):'');
  const before=Game.board[index], after=projected.board[index];
  const cash=developer(Game).cash, expectedCash=developer(projected).cash;
  const rows=[];
  const compare=(label,a,b,unit=' G')=>rows.push(deedLine(label,`${a}${unit} → ${b}${unit}`+
    (unit===' G'?` · ${fmt(b-a)}`:'')));
  const ownership=['buy','purchase','sell'].includes(action);
  if (cash!==expectedCash || ownership) compare('현재 → 예상 자본',cash,expectedCash);
  if (ownership) compare('소유권',owners[before.owner],owners[after.owner],'');
  if (action==='convert') compare('용도',names[before.type],names[after.type],'');
  if (action==='maintain') {
    compare('관리 등급',before.status,after.status,'');
    if (!lesson) rows.push(maintenanceComparisonDetails(index,maintenanceComparison([index],projected),true));
    else {
      const future=new Map(projectedGrades(Game)).get(index);
      if (future) rows.push(deedLine('미이행 시 턴 종료 예상 등급',future));
    }
  }
  if (action==='remodel') compare('강화 단계',before.level ?? 0,after.level,'');
  if (action==='list'||action==='unlist') {
    compare('매물 상태',before.sale?'등록':'미등록',after.sale?'등록':'미등록','');
    rows.push(deedLine('소유권 유지',owners[after.owner]));
  }
  if (['build','purchase','convert','remodel'].includes(action)) {
    const current=operatingEconomy(Game.board), forecast=operatingEconomy(projected.board);
    const beforeRent=before.owner===Game.actor && before.type!==undefined?current[index].amount:0;
    const beforeCost=before.owner===Game.actor && before.type!==undefined?Config.economy.maintenance[before.status]:0;
    const afterCost=Config.economy.maintenance[after.status];
    compare('현재 조건 → 행동 후 예상 운영수익',beforeRent,forecast[index].amount);
    if (action!=='remodel') compare('예상 표준 1회 유지비',beforeCost,afterCost);
    compare('예상 NOI',beforeRent-beforeCost,forecast[index].amount-afterCost);
    if (['convert','remodel'].includes(action)) {
      const related=projected.board.flatMap((tile,target)=>{
        if (target===index || !tile.owner) return [];
        const a=current[target], b=forecast[target];
        const changed=[['입주민','residents'],['수요','demand'],['예상 운영수익','amount']]
          .filter(([,key])=>a[key]!==b[key]);
        return changed.length?[{index:target,direction:'out',
          label:`${target+1}번 · ${Math.round(distanceImpact(index,target)*100)}% · `+
            changed.map(([label,key])=>`${label} ${a[key]} → ${b[key]}`).join(' · ')}]:[];
      });
      if (related.length) rows.push(deedMap(index,related)+related.map(item=>`<p>${item.label}</p>`).join(''));
    }
  }
  return rows.length?'<div class="action-analysis">'+rows.join('')+'</div>':'';
}

let tradeView;
function resetTrade() {
  tradeView={stage:'list', filter:'all', index:null, action:null, receipt:null, error:''};
}
function openTradeDetail(index,action) {
  if (UIState.system!=='trade') openSystem('trade',{detail:1});
  if (UIState.system!=='trade') return;
  if (tradeView.stage==='list') tradeView.listScroll=document.querySelector('#drawer').scrollTop;
  Object.assign(tradeView,{stage:'detail',index,action,turn:Game.currentTurn,error:''});
  renderTrade(true);
}
function tradeProperty(index,property) {
  return `${index+1}번 · ${owners[property.owner]} · ${names[property.type] ?? '미개발 토지'}`;
}
function tradeLedger() {
  const listings=Game.board.flatMap((property,index)=>property.sale?[{property,index}]:[]);
  const own=property=>property.owner===Game.actor;
  const shown=listings.filter(({property})=>tradeView.filter==='all'||own(property)===(tradeView.filter==='own'));
  const earnings=operatingEconomy(Game.board);
  const cards=shown.map(({property,index})=>{
    const action=own(property)?'unlist':'purchase';
    const reason=restrictionSummary(propertyActionReasons(index,action));
    return `<article class="trade-card">
      ${deedTileIllustration(property,'gp3-tile')}
      <h3>${tradeProperty(index,property)}</h3>
      <p>매물가 ${property.sale.price} G · 관리 ${property.status}</p>
      <p>현재 조건 예상 운영수익 ${earnings[index].amount} G/턴</p>
      <p class="${reason?'trade-reason':''}">${reason || '거래 가능'}</p>
      <button data-trade-index="${index}" data-trade-action="${action}">거래 명세서 열기</button>
    </article>`;
  });
  const register=Game.board.flatMap((property,index)=>own(property)&&property.type!==undefined&&!property.sale
    ? [`<button data-trade-index="${index}" data-trade-action="list">${tradeProperty(index,property)} · 매물 등록</button>`] : []);
  return `<h2>GP-8 · 매물대장</h2>
    <p>등록 매물 ${listings.length}건 · 보유 현금 ${developer(Game).cash} G</p>
    <label>소유자 <select data-trade-filter>${[['all','전체'],['own','내 매물'],['rival','라이벌 매물']]
      .map(([key,label])=>`<option value="${key}" ${tradeView.filter===key?'selected':''}>${label}</option>`).join('')}</select></label>
    <div class="trade-list">${cards.join('')||'<p>표시할 등록 매물이 없습니다.</p>'}</div>
    ${register.length?`<details data-trade-extra><summary>등록 가능한 보유 건물</summary>${register.join('')}</details>`:''}`;
}
function tradeComparison(before,after,index) {
  const rows=[
    ['보유 현금',developer(before).cash,developer(after).cash,'G'],
    ['보유 건물 수',...([before,after].map(game=>game.board.filter(p=>p.owner===1&&p.type!==undefined).length)),'개'],
    ['보유 부동산 장부 원가',...([before,after].map(game=>game.board
      .filter(property=>property.owner===1).reduce((sum, property)=>sum+propertyBasis(property),0))),'G'],
    ['현재 조건 예상 운영수익',income(before,1),income(after,1),'G/턴']
  ];

  return `<div class="trade-values">${rows.map(([label,a,b,unit])=>`<div>
    ${deedLine(label,`${a} → ${b} ${unit} · ${b-a>=0?'+':''}${b-a} ${unit}`)}
    <div class="trade-bars" aria-hidden="true"><i style="width:${a/Math.max(1,a,b)*100}%"></i><i style="width:${b/Math.max(1,a,b)*100}%"></i></div>
    </div>`).join('')}
    ${deedLine('대상 소유권',owners[before.board[index].owner]+' → '+owners[after.board[index].owner])}</div>`;
}
function tradeDetail() {
  const {index,action,stage,error}=tradeView;
  const property=Game.board[index];
  const reasons=propertyActionReasons(index,action);
  const [label,price]=action==='purchase' && !property.sale?['매입 가격',null]:actionQuote(index,action);
  const projected=reasons.length?null:actionForecast(index,action);
  const ownListing=action==='unlist' && property.sale;
  return `<h2>GP-8 · ${ACTION_NAMES[action]} 명세서</h2>
    <div class="trade-card">${deedTileIllustration(property,'gp3-tile')}
      <h3>${tradeProperty(index,property)}</h3>
      <p>관리 ${property.status ?? '—'}${Number.isFinite(price)?' · '+label+' '+price+' G':''}</p>
      <p class="${error || reasons.length?'trade-reason':''}" role="status">${error || restrictionSummary(reasons) || '거래 가능'}</p>
      ${action==='purchase'?'<p>거래 시 토지와 건물의 소유권이 함께 이전됩니다.</p>':'<p>이 작업은 현재 소유권과 현금을 변경하지 않습니다.</p>'}
      ${deedLine('현재 보유 현금',developer(Game).cash+' G')}
      ${projected?deedLine('거래 후 예상 현금',developer(projected).cash+' G'):''}
    </div>
    ${reasons.length?`<details data-trade-reasons><summary>제한 상세</summary><ul>${reasons.map(reason=>`<li>${reason.message}</li>`).join('')}</ul></details>`:''}
    <details data-trade-extra><summary>예상 변화 및 추가 정보</summary>
      ${projected?tradeComparison(Game,projected,index):'<p>현재 실행 조건에서 예상 변화 미산정</p>'}
      ${ownListing?deedLine('등록가 기준 예상 매각 손익',fmt(property.sale.price-propertyBasis(property)))+
        '<p>매물 취소에는 실현 손익이 없습니다.</p>':''}
    </details>
    <div class="trade-buttons">
      <button data-trade-return="list">매물대장</button>
      ${stage==='confirm'?`<p role="status">${ACTION_NAMES[action]}을 확정하시겠습니까?</p>
        <button data-trade-cancel>확인 취소</button>
        <button class="primary" data-trade-confirm ${reasons.length?'disabled':''}>${ACTION_NAMES[action]} 확정</button>`
        :`<button class="primary" data-trade-review ${reasons.length?'disabled':''}>${ACTION_NAMES[action]} 확인</button>`}
    </div>`;
}
function tradeReceipt() {
  const {index,action,receipt}=tradeView;
  const {before,after,entries}=receipt;
  const payment=entries.find(entry=>entry.category==='property_purchase'&&entry.actor===1&&entry.property===index);
  return `<h2>GP-8 · 요약 영수증</h2>
    <p role="status">제 ${after.turn}턴 · ${index+1}번 · ${ACTION_NAMES[action]} 완료</p>
    <div class="trade-tiles"><span>거래 전 ${deedTileIllustration(before.board[index],'gp3-tile')}</span>
      <span>거래 후 ${deedTileIllustration(after.board[index],'gp3-tile')}</span></div>
    ${payment?deedLine('실제 지급액',-payment.delta+' G'):
      action==='purchase'?'<p>실제 지급 기록 미확인</p>':'<p>현금 이동 없음</p>'}
    ${deedLine('잔여 현금',developer(after).cash+' G')}
    ${tradeComparison(before,after,index)}
    <div class="trade-buttons"><button data-trade-return="list">매물대장</button><button data-trade-return="board">게임판 돌아가기</button></div>`;
}
function renderTrade(resetScroll=false) {
  if (lesson) return renderLegacyTrade();
  if (!tradeView) resetTrade();
  const body=document.querySelector('#drawerBody');
  const drawer=body.parentElement;
  const scroll=drawer.scrollTop;
  const expanded=[...body.querySelectorAll('details[open]')].map(element=>element.getAttributeNames().find(name=>name.startsWith('data-trade-')));
  if (tradeView.stage==='receipt') body.innerHTML=`<div class="sheet trade-sheet">${tradeReceipt()}</div>`;
  else body.innerHTML=`<div class="sheet trade-sheet">${tradeView.stage==='list'?tradeLedger():tradeDetail()}</div>`;
  if (!resetScroll) for (const attr of expanded) body.querySelector(`details[${attr}]`)?.setAttribute('open','');
  drawer.scrollTop=resetScroll?0:scroll;
}
