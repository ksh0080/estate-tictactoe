'use strict';

const companyNames={1:'Atlas',2:'Terra'};
const deedTabs=['기본','운영','가치','영향','거래'];
const deedAmount=value=>Number.isFinite(value)?value+' G':'기록 없음';
const deedLine=(label,value)=>`<div class="line"><span>${label}</span><strong>${value}</strong></div>`;

function workToken(amount) {
  return `<span class="gp2-work" data-used="${!amount}"><svg viewBox="0 0 28 32" aria-hidden="true"><path class="work-face" d="M14 1 27 8.5v15L14 31 1 23.5v-15Z"/>
    ${amount?'<path class="work-tool" d="M22 6a6 6 0 0 0-7 7L6 22a2 2 0 0 0 3 3l9-9a6 6 0 0 0 7-7l-4 4-3-3Z"/>':''}</svg>${amount}/1</span>`;
}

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
