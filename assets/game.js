
'use strict';
document.title += ' · v'+Config.version;
document.querySelector('#gameVersion').textContent='v'+Config.version;
document.addEventListener('dragstart',e=>e.preventDefault());
function createUIState() {
  return {
    review: null, selected: null, system: null, action: null, actionTarget: null, quickAction: null, ac: 0, iv: 0, influence: false,
    management: {mode: 'single', targets: []}
  };
}
let UIState = createUIState();
const lesson = typeof Tutorial==='undefined' ? null : Tutorial.open();
const lessonMenu = '../developer/tutorial/basic/';
if (lesson) UIState.selected=lesson.selected;
if (TestEconomy || lesson) {
  document.querySelector('#developerGameBadge').hidden=false;
  document.querySelector('#back').href=lesson ? lessonMenu : '../developer/';
  document.querySelector('#outcome a[href="../"]').href='../developer/';
  document.querySelector('#outcome a[href="./"]').href='../developer/view/';
  GameView.applyDeveloperLayout(syncDocumentInteraction);
  window.addEventListener('pageshow',()=>{
    if (!DeveloperMode.unlocked()) location.replace('./');
  });
} else if (document.body.hasAttribute('data-developer-game')) {
  const normal=new URL(location.href);
  if (normal.searchParams.has('tutorial') && DeveloperMode.unlocked()) {
    location.replace(lessonMenu);
  }
  if (normal.searchParams.has('developer') || normal.searchParams.has('view') || normal.searchParams.has('tutorial')) {
    normal.searchParams.delete('tutorial');
    normal.searchParams.delete('developer');
    normal.searchParams.delete('view');
    history.replaceState(history.state,'',normal);
  }
}
let Game = lesson?.game ?? createGame();
function lessonStep() { return lesson && Tutorial.current(lesson); }
function lessonAllows(event) { return !lesson || lessonStep()?.event===event; }
function lessonTile(index) {
  return !lesson || index===Tutorial.center && Boolean(lessonStep()) && lessonStep().id!=='01-01';
}
function lessonActionError(index,action) {
  return lesson && (index!==Tutorial.center || !lessonStep()?.allowed.includes(action))
    ? '학습 제한 · 현재 단계의 안내를 따라 주세요.' : '';
}
function saveLesson() {
  if (!lesson) return true;
  try {
    Tutorial.save(lesson,Game,UIState.selected);
    document.querySelector('#tutorialSaveStatus').textContent='';
    return true;
  } catch (error) {
    document.querySelector('#tutorialSaveStatus').textContent='학습 저장 실패 · '+error.message;
    return false;
  }
}
function progressLesson(event,data) {
  if (!lesson || !Tutorial.advance(lesson,event,Game,UIState.selected,data)) return false;
  saveLesson();
  return true;
}
function renderLesson() {
  if (!lesson) return;
  const step=lessonStep();
  const panel=document.querySelector('#tutorialPanel');
  const number=step ? Tutorial.steps.indexOf(step)+1 : Tutorial.steps.length;
  panel.hidden=false;
  document.querySelector('#tutorialProgress').textContent=`CH01 · ${number}/${Tutorial.steps.length}${step?' · '+step.id:''}`;
  document.querySelector('#tutorialHeading').textContent=step?.goal ?? 'CH01 학습 완료';
  document.querySelector('#tutorialInstruction').textContent=step?.instruction ?? '토지 매입, 다음 자기 턴 진행, 일반 건물 건설을 완료했습니다. CH02는 준비 중입니다.';
  document.querySelector('#tutorialDetail').textContent=step?.detail ?? '획득한 부동산은 이 학습 기록에만 남습니다.';
  const next=document.querySelector('#tutorialNext');
  next.hidden=step?.type!=='TA-1';
  next.disabled=Game.actor!==1 || !canAct(Game) || Boolean(step?.event.startsWith('read-') && UIState.selected!==Tutorial.center);
  for (const element of document.querySelectorAll('[data-lesson-target]')) delete element.dataset.lessonTarget;
  document.querySelector(step?.target ?? '#tutorialLeave')?.setAttribute('data-lesson-target','');
}
function executePropertyAction(index, action, type) {
  const restriction=lessonActionError(index,action);
  if (restriction) return {ok:false,error:restriction};
  const cashBefore=developer(Game).cash;
  const result=action==='maintain'?maintainBatch(Game,[index]):act(Game,index,action,type);
  progressLesson(action,{result,cashBefore});
  return result;
}
function focusAfterKeyboard(event, target) {
  if (event.detail===0 || event.type==='cancel') target?.focus({preventScroll:true});
}
function canPlayerAct() {
  return Game.actor === 1 && canAct(Game) && !UIState.review;
}
function canPlayerPlan() {
  return canPlayerAct() && !Game.currentTurn.planUsed && (!lesson || Boolean(lessonStep()?.allowed.length));
}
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
  document.querySelector('#turn').innerHTML = `<div>제 ${Game.turn}턴 · ${ACTOR_NAMES[active]} · ${Game.result?'게임 종료':activeTurn.status}</div>
    <div class="turnHint">구입 행동 ${activeTurn.planUsed?0:1}/1 · 작업 재화 ${developer(Game).work}/1</div>`;
  document.querySelector('#reopenReport').onclick = openReport;
  document.querySelector('#reopenReport').disabled = active !== 1 || Boolean(Game.result);
  for (const button of document.querySelectorAll('[data-system]')) button.disabled = Boolean(lesson) || active !== 1 || Boolean(Game.result);
  document.querySelector('#plan').disabled = !canPlayerPlan();
  for (const action of ['manage', 'endTurn']) {
    document.querySelector('#' + action).disabled = !allowed || (action==='endTurn'?!lessonAllows('turn'):Boolean(lesson));
  }
  if (activeTurn.planUsed) {
    if (UIState.action==='plan') UIState.action=null;
    if (PURCHASE_ACTIONS.includes(UIState.actionTarget)) UIState.actionTarget=null;
    if (PURCHASE_ACTIONS.includes(proposedAction?.action)) {
      proposedAction=null;
      propertyConfirm.close();
    }
  }
  renderBoard();renderDeed();renderActionPanel();renderQuickActions();
  if (UIState.system) refreshOpenSystem();
  renderLesson();
  if (Game.result) showOutcome();
}
function renderBoard(){
 const managementOpen = UIState.system === 'status';
 const targets = managementOpen ? managementTargets() : [];
 const source=UIState.influence ? Game.board[UIState.selected] : null;
 let out=rect(0,5,320,320,6,'#947959')+rect(0,0,320,320,6,'#CFB48D');Game.board.forEach((p,i)=>{
  let x=6+i%3*104,y=6+Math.floor(i/3)*104;
  if (lesson && i!==Tutorial.center) {
    out+=`<g class="tutorial-covered" aria-hidden="true" transform="translate(${x} ${y})">${rect(0,0,100,100,4,'#8f806a')}${rect(6,6,88,88,3,'none','#b8aa90')}</g>`;
    return;
  }
  const selectable=canPlayerAct() && lessonTile(i);
  out+=`<g class="tile" role="button" tabindex="${selectable ? 0 : -1}" aria-disabled="${!selectable}" data-tile="${i}" aria-label="${i+1}번 ${owners[p.owner]} ${names[p.type]||'토지'}" aria-pressed="${UIState.selected===i}" transform="translate(${x} ${y})">${rect(0,0,100,100,4,'#9D805B')}${rect(1,2,98,98,4,'#BFA17A')}`;
  if(Game.actor === 1 && !p.owner&&!check(Game,i,'buy'))out+=`<text x="50" y="58" text-anchor="middle" font-size="26" fill="#594A36">+</text>`;
  if(p.owner){let f=p.owner===1?'#B6D0E1':'#E1BDA5',e=p.owner===1?'#658CA7':'#B17D60';
    out+=rect(0,3.5,100,100,4,e)+rect(0,0,100,100,4,f)+rect(6,6,88,88,3,'none',e,.8)+rect(9,9,82,82,2,'none',p.owner===1?'#EDF5F9':'#FAEEE5',.8);
    if(p.type!==undefined){out+=coin(50,50,31.25,p.type,p.level,p.status==='D');if(statusColors[p.status] && (p.status!=='A'||managementOpen&&p.owner===Game.actor))out+=`<g class="management-grade">`+circle(85,15,11,statusColors[p.status],'#727C6F',.7)+`<text x="85" y="19" text-anchor="middle" font-size="12" font-weight="700" fill="#39433B">${p.status}</text></g>`;
    if(p.maintainedThisTurn)out+='<g class="management-complete"><circle cx="15" cy="82" r="9" fill="#F8F5EB" stroke="#41634D" stroke-width="1.5"/><path d="M11 82L14 85L19 78" fill="none" stroke="#41634D" stroke-width="2"/></g>';
    if(p.sale)out+=rect(4,81,30,15,2,'#FFF6E4','#9E8061',.8)+`<text x="19" y="91.5" text-anchor="middle" font-size="9" fill="#98634C">매물</text>`}}
  const effect=source && source.status!=='D' && p.status!=='D' &&
    (source.type===1&&p.type===3 || source.type===3&&p.type===2)
    ? distanceImpact(UIState.selected,i)*Config.economy.gradeImpact[source.status] : 0;
  if(effect>0) out+=rect(3,3,94,94,4,'none','#237A78',2.75)+rect(60,80,36,16,2,'#237A78')+
    `<text x="78" y="91.5" text-anchor="middle" font-size="10" font-weight="700" fill="white">${Math.round(effect*100)}%</text>`;
  if(Game.result?.lines?.some(line=>line.includes(i))) out+=rect(3,3,94,94,4,'none','#41634D',4);
  if(targets.includes(i))out+='<g class="management-target"><rect x="7" y="7" width="86" height="82" rx="2" fill="none" stroke="#41634D" stroke-width="2.5"/><rect x="75" y="72" width="17" height="17" rx="2" fill="#41634D"/><path d="M79 80L83 84L89 76" fill="none" stroke="white" stroke-width="2"/></g>';
  if(UIState.selected===i)out+=managementOpen?rect(1.5,1.5,97,97,4,'none','#E9C45F',3):rect(-1,-1,102,102,5,'none','#E9C45F',3);
  out+=`<rect class="tile-focus" x="5" y="5" width="90" height="90" rx="4" fill="none"/>
    <rect class="hit" width="100" height="100" rx="4" fill="transparent" stroke="none"/></g>`
 });document.querySelector('#board').innerHTML=out;
 document.querySelectorAll('[data-tile]').forEach(tile=>{
   const index=Number(tile.dataset.tile);
   tile.onclick=()=>selectProperty(index);
   tile.onkeydown=event=>{
     if (!canPlayerAct() || !['Enter',' '].includes(event.key)) return;
     event.preventDefault();
     selectProperty(index);
     if (!document.querySelector('dialog[open]')) {
       focusAfterKeyboard(event,document.querySelector(`[data-tile="${index}"]`));
     }
   };
 });
}
function renderDeed(){let i=UIState.selected,p=Game.board[i],el=document.querySelector('#deed');
  el.classList.toggle('is-unselected',!p);
  if(!p){el.innerHTML='<h2>부동산 정보</h2><p>게임판에서 부동산을 선택하세요. · 관리·평가는 후속 기능이 포함됩니다.</p>';return}
  const {amount:currentRent,residents,demand}=operatingEconomy(Game.board)[i];
  el.innerHTML=`<h2>부동산 증서 · ${i+1}번</h2><div class="line"><span>${owners[p.owner]} · ${names[p.type]||'미개발 토지'}</span><span>${p.status?'관리 '+p.status:'—'}</span></div><div class="line"><span>임대수익 ${currentRent} G/턴</span><span>토지 가격 ${Config.economy.landPrices[i]} G (임시)</span></div>`;
  el.innerHTML += p.type === 3 ? `<p>입주민 ${residents}명</p>` : p.type === 2 ? `<p>유효 수요 ${demand}</p>` : '';
  if (canPlayerAct() && UIState.system!=='status') {
    el.insertAdjacentHTML('beforeend','<button id="clearProperty">선택 해제</button>');
    document.querySelector('#clearProperty').onclick=event=>{
      UIState.selected=null;UIState.influence=false;UIState.action=null;UIState.actionTarget=null;UIState.quickAction=null;
      renderPlay();
      focusAfterKeyboard(event,document.querySelector(`[data-tile="${i}"]`));
    };
  }
  if ((p.type===1 || p.type===3) && canPlayerAct()) {
    el.insertAdjacentHTML('beforeend',`<button id="showInfluence" aria-pressed="${UIState.influence}">영향력 보기</button>`);
    document.querySelector('#showInfluence').onclick=event=>{
      UIState.influence=!UIState.influence;
      renderBoard();renderDeed();
      focusAfterKeyboard(event,document.querySelector('#showInfluence'));
    };
  }

}
const menuActions = {
  plan:PURCHASE_ACTIONS,
  manage:['maintain','convert','remodel','sell','list','unlist']
};

function renderActionPanel() {
  const panel=document.querySelector('#actionPanel');
  const mode=UIState.action;
  panel.hidden=!mode || !canPlayerAct();
  for (const id of ['plan','manage']) document.querySelector('#'+id).setAttribute('aria-expanded',String(!panel.hidden && mode===id));
  if (panel.hidden) return;
  const index=UIState.selected;
  const property=Game.board[index];
  const title=document.querySelector('#actionTitle');
  title.textContent=mode==='plan'?'구입':'관리';
  const options=property && (mode==='plan'?makePurchaseOptions(property):makeManagementOptions(property));
  const pending=UIState.actionTarget;
  const error=pending && property ? propertyActionError(index,pending) : '';
  const targetOptions=property ? '' : (lesson ? lessonStep()?.allowed ?? [] : menuActions[mode]).map(action=>
    `<button type="button" data-select-action="${action}" aria-pressed="${pending===action}">${ACTION_NAMES[action]}</button>`).join('');
  const selectedOptions=options?.length
    ? `<div aria-label="${index+1}번 부동산 행동">${options.map(option=>propertyActionButton(index,option)).join('')}</div>`
    : '';
  document.querySelector('#actionBody').innerHTML=`
    ${targetOptions? `<div class="action-choices" role="group" aria-label="대상 선택 전 행동">${targetOptions}</div>` : ''}
    ${pending ? `<p role="status">${ACTION_NAMES[pending]}: 게임판에서 대상을 선택하세요.${error?' '+error:''}</p>`
      : !property ? '<p role="status">행동을 먼저 고르거나 게임판에서 부동산을 선택하세요.</p>' : ''}
    ${pending ? '<button type="button" data-cancel-target>대상 선택 취소</button>' : selectedOptions}
    ${mode==='manage'?'<button type="button" data-open-management>관리 현황표</button>':''}`;
}

function makePurchaseOptions(property) {
  if (!property.owner) return [{action:'buy'}];
  if (property.owner===Game.actor && property.type===undefined) return [{action:'build'}];
  if (property.owner!==Game.actor && property.sale) return [{action:'purchase'}];
  return [];
}
function makeManagementOptions(property) {
  if (property.owner!==Game.actor) return [];
  if (property.type===undefined) return [{action:'sell'}];
  return [...quickManagementOptions(property),{action:property.sale?'unlist':'list'}];
}
function quickManagementOptions(property) {
  return [{action:'maintain'},...(property.status==='D'?[]:[{action:property.type===0?'convert':'remodel'}])];
}
function availableConversion(index) {
  return [1,2,3].find(type=>!check(Game,index,'convert',type)) ?? 3;
}
function propertyActionError(index,action) {
  return lessonActionError(index,action) || check(Game,index,action,action==='convert'?availableConversion(index):undefined,1);
}
function propertyActionButton(index,{action}) {
  const type=action==='convert'?availableConversion(index):undefined;
  const error=propertyActionError(index,action);
  const cost=error?'':actionCost(index,action,Game,type);
  const label=ACTION_NAMES[action];
  const suffix=action==='convert'?'용도별 비용 확인':cost?cost+' G':'';
  const button=`<button class="propertyAction" data-property-action="${action}" data-property-index="${index}" ${error?'disabled':''}>${label}${!error && suffix?' · '+suffix:''}</button>`;
  return error ? `<span class="action-with-reason"><span class="action-reason">${error}</span>${button}</span>` : button;
}
function currentQuickAction() {
  const pending=UIState.quickAction;
  return pending && canPlayerAct() && !UIState.system &&
    pending.turn===Game.currentTurn && pending.index===UIState.selected &&
    (!PURCHASE_ACTIONS.includes(pending.action) || canPlayerPlan()) ? pending : null;
}

function quickActionOptions() {
  const property=Game.board[UIState.selected];
  if (!property || !canPlayerAct() || UIState.system) return [];
  const options=property.owner===Game.actor && property.type!==undefined
    ? quickManagementOptions(property) : makePurchaseOptions(property);
  return lesson ? options.filter(({action})=>lessonStep()?.allowed.includes(action)) : options;
}

function renderQuickActions() {
  const quick=document.querySelector('#quickActions');
  quick.inert=Boolean(UIState.system && (isDesktopView() || UIState.quickAction));
  if (UIState.system && UIState.quickAction) return;
  const pending=currentQuickAction();
  if (!pending) {
    UIState.quickAction=null;
    quick.innerHTML=quickActionOptions().map(({action})=>{
      const blocked=PURCHASE_ACTIONS.includes(action) && !canPlayerPlan();
      const button=`<button type="button" data-quick-action="${action}" ${blocked?'disabled aria-describedby="quickActionReason"':''}><span class="control-face">${ACTION_NAMES[action]}</span></button>`;
      return blocked ? `<span class="action-with-reason"><span id="quickActionReason" class="action-reason" role="status">${propertyActionError(UIState.selected,action)}</span>${button}</span>` : button;
    }).join('');
    return;
  }
  const {index,action,type}=pending;
  const property=Game.board[index];
  const reason=lessonActionError(index,action) || check(Game,index,action,type,1);
  const amount=action==='purchase' && !property.sale ? null : actionCost(index,action,Game,type);
  const price=Number.isFinite(amount)?amount:null;
  const after=price===null ? '—' : developer(Game).cash-price;
  quick.innerHTML=`<fieldset><legend>${index+1}번 부동산 · ${ACTION_NAMES[action]}</legend>
    ${action==='convert'?`<label>전환 용도 <select data-quick-type>
      ${[3,2,1].map(option=>`<option value="${option}" ${type===option?'selected':''}>${names[option]}용</option>`).join('')}
    </select></label>`:''}
    <p>${action==='purchase'?'거래대금':'비용'} ${price===null?'—':price+' G'} · 예상 자본 ${after==='—'?'—':after+' G'}</p>
    ${reason?`<p class="action-reason" role="status">${reason}</p>`:''}
    <div class="quick-controls">
      <button type="button" data-quick-confirm ${reason?'disabled':''}><span class="control-face">확정</span></button>
      <button type="button" data-quick-cancel><span class="control-face">취소</span></button>
    </div>
  </fieldset>`;
}

const quickActions=document.querySelector('#quickActions');
quickActions.addEventListener('change',event=>{
  const pending=currentQuickAction();
  if (!pending || pending.action!=='convert' || !event.target.matches('[data-quick-type]')) return;
  const hadFocus=document.activeElement===event.target;
  pending.type=Number(event.target.value);
  renderQuickActions();
  if (hadFocus) quickActions.querySelector('[data-quick-type]').focus({preventScroll:true});
});
quickActions.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.quickAction) {
    const action=button.dataset.quickAction;
    if (!quickActionOptions().some(option=>option.action===action)) return;
    const index=UIState.selected;
    UIState.quickAction={turn:Game.currentTurn,index,action,
      type:action==='convert'?availableConversion(index):undefined};
    renderQuickActions();
    focusAfterKeyboard(event,quickActions.querySelector('[data-quick-type], [data-quick-confirm]:enabled') ??
      quickActions.querySelector('[data-quick-cancel]'));
    return;
  }
  const pending=currentQuickAction();
  if (!pending) return;
  const {index,action,type}=pending;
  if (button.hasAttribute('data-quick-confirm')) {
    if (lessonActionError(index,action) || check(Game,index,action,type,1)) {
      renderQuickActions();
      focusAfterKeyboard(event,quickActions.querySelector('[data-quick-cancel]'));
      return;
    }
    // Clear the pending action before calling the shared executor.
    UIState.quickAction=null;
    UIState.actionTarget=null;
    const result=executePropertyAction(index,action,type);
    if (!result.ok) showNotice('행동 불가',result.error);
    renderPlay();
  } else if (button.hasAttribute('data-quick-cancel')) {
    UIState.quickAction=null;
    renderQuickActions();
  }
  focusAfterKeyboard(event,quickActions.querySelector(`[data-quick-action="${action}"]:enabled`) ??
    document.querySelector(`[data-tile="${index}"]`));
});
const propertyConfirm=document.querySelector('#propertyConfirm');
const confirmProperty=document.querySelector('#confirmProperty');
let proposedAction=null;
function openPropertyAction(index,action) {
  if (!canPlayerAct() || propertyConfirm.open || managementConfirm.open) return;
  const error=propertyActionError(index,action);
  if (error) return showNotice('행동 불가',error);
  if (UIState.actionTarget) {
    UIState.actionTarget=null;
    renderActionPanel();
  }
  UIState.quickAction=null;
  renderQuickActions();
  if (action==='maintain') return openMaintenanceConfirmation([index]);
  const type=action==='convert'?availableConversion(index):undefined;
  proposedAction={index,action,turn:Game.currentTurn};
  document.querySelector('#propertyConfirmTitle').textContent=
    `${['purchase','list','unlist','sell'].includes(action)?'GP-8':'GP-7'} · ${ACTION_NAMES[action]}`;
  document.querySelector('#conversionType').hidden=action!=='convert';
  if (action==='convert') document.querySelector('#conversionChoice').value=type;
  updatePropertyConfirmation();
  propertyConfirm.showModal();
}
function updatePropertyConfirmation() {
  const {index,action}=proposedAction;
  const type=Number(document.querySelector('#conversionChoice').value);
  const error=check(Game,index,action,type);
  const property=Game.board[index];
  const amount=error?0:actionCost(index,action,Game,type);
  const detail=action==='sell'?`시스템 매각대금 ${Math.floor(property.landBasis*Config.economy.trade.landRefund)} G`
    :action==='list'?`등록 가격 ${listingPrice(property)} G · 등록 중 운영 유지`
    :action==='purchase'?`거래대금 ${amount} G · 토지와 건물 함께 이전`
    :`비용 ${amount} G`;
  document.querySelector('#propertyConfirmText').textContent=`${index+1}번 부동산 · ${error || detail}`;
  confirmProperty.disabled=Boolean(error);
}
document.querySelector('#conversionChoice').onchange=updatePropertyConfirmation;
document.querySelector('#cancelProperty').onclick=()=>propertyConfirm.close();
propertyConfirm.addEventListener('close',()=>{proposedAction=null;});
confirmProperty.onclick=()=>{
  if (!proposedAction || proposedAction.turn!==Game.currentTurn || !canPlayerAct()) return;
  const {index,action}=proposedAction;
  proposedAction=null;
  propertyConfirm.close();
  const result=executePropertyAction(index,action,Number(document.querySelector('#conversionChoice').value));
  if (!result.ok) showNotice('행동 불가',result.error);
  renderPlay();
};
document.querySelector('#actionBody').addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button || !canPlayerAct()) return;
  if (button.hasAttribute('data-open-management')) return openSystem('status',event);
  if (button.hasAttribute('data-select-action')) {
    UIState.actionTarget=button.dataset.selectAction;
    UIState.selected=null;
    UIState.influence=false;
    renderPlay();
    focusAfterKeyboard(event,document.querySelector(`[data-select-action="${UIState.actionTarget}"]`));
  } else if (button.hasAttribute('data-cancel-target')) {
    const action=UIState.actionTarget;
    UIState.actionTarget=null;
    renderActionPanel();
    focusAfterKeyboard(event,document.querySelector(`[data-select-action="${action}"]`) ??
      document.querySelector('#closeAction'));
  }
});
document.querySelector('#play').addEventListener('click',event=>{
  const button=event.target.closest('[data-property-action]');
  if (button && !button.disabled && !button.closest('#drawer')) openPropertyAction(Number(button.dataset.propertyIndex),button.dataset.propertyAction);
});
function renderTrade() {
  const listings=Game.board.flatMap((property,index)=>property.sale?
    [`<li>${index+1}번 · ${owners[property.owner]} · ${buildingLabel(index)} · ${property.sale.price} G
      ${propertyActionButton(index,{action:property.owner===Game.actor?'unlist':'purchase'})}</li>`]:[]);
  document.querySelector('#drawerBody').innerHTML=`<div class="panel"><h2>GP-8 · 매물 목록</h2>
    ${listings.length?`<ul>${listings.join('')}</ul>`:'<p>등록된 매물이 없습니다.</p>'}
    <p>자기 건물 매물 등록과 미개발 토지 매각은 관리 메뉴에서 할 수 있습니다.</p></div>`;
  document.querySelectorAll('#drawerBody [data-property-action]').forEach(button=>{
    button.onclick=()=>openPropertyAction(Number(button.dataset.propertyIndex),button.dataset.propertyAction);
  });
}

const outcomeDialog = document.querySelector('#outcome');
function showOutcome() {
  if (!Game.result || outcomeDialog.open) return;
  clearTimeout(rivalTimer);
  rivalTimer=null;
  closeDrawer();
  document.querySelector('#outcomeTitle').textContent=Game.result.winner===1?'승리':Game.result.winner===2?'라이벌 승리':'무승부';
  document.querySelector('#outcomeReason').textContent=Game.result.reason;
  outcomeDialog.showModal();
}
outcomeDialog.addEventListener('cancel',event=>event.preventDefault());
function showNotice(title,body){document.querySelector('#noticeTitle').textContent=title;document.querySelector('#noticeText').textContent=body;if(!dialog.open)dialog.showModal()}
const ledgerNames=['경영 요약','운영수익 명세서','현금흐름표','자산 현황표','수익성 분석서','거래 기록부'];const shortNames=['요약','수익','현금','자산','분석','기록'];const investmentNames=['종합 평가','세부 평가','투자금 명세서','수익 배분 명세서','평가 기록'];
const investmentTabs=['평가','심사','투자','배분','기록'];
const factorNames=[['assetValue','자산 가치'],['operatingProfitability','운영 수익성'],['management','관리 능력'],['financialStability','재무 안정성'],['growthPotential','성장 가능성']];
function fmt(n){return `${n<0?'−':n>0?'+':''}${Math.abs(n)} G`}
function rows(a){return a.map(([k,v])=>`<div class="record"><span>${k}</span><strong class="${String(v).startsWith('−')?'neg':'pos'}">${v}</strong></div>`).join('')}
function docNotice(s){return `<div class="noCalc">${s}</div>`}
const ledgerIcon = '<svg width="27" height="29" viewBox="0 0 28 30"><rect x="3" y="2" width="22" height="25" rx="2" fill="#657D63" stroke="#304E3C"/><path d="M8 3V25 M12 9H21 M12 13H21 M12 17H18" stroke="#F8F7EA" stroke-width="1.4"/><path d="M5 26H24V29H5Q1 28 5 26" fill="#F8F7EA" stroke="#304E3C"/></svg>';
function amountFor(entries,...categories) {
  return entries.reduce((sum,entry)=>sum+(categories.includes(entry.category)?entry.delta:0),0);
}
function chartTrack(value, max, height=9) {
  const width=max>0?Math.min(100,Math.abs(value)/max*100):0;
  return `<div class="track" aria-hidden="true" style="height:${height}px"><i class="${value<0?'negative':''}" style="width:${width}%"></i></div>`;
}
function periodOperating(entries) {
  const egi=amountFor(entries,'operating_income');
  const opex=-amountFor(entries,'maintenance_cost');
  return {egi,opex,noi:egi-opex};
}
function ledgerContent(i) {
  const game = Game;
  const owner = game.actor;
  const cash = cashSummary(game);
  const properties = game.board.map((property,index)=>({...property,index})).filter(p=>p.owner===owner);
  const buildings = properties.filter(p=>p.type!==undefined);
  const periods=game.turnRecords.filter(turn=>turn.actor===owner);
  const paidBuildings=game.currentTurn.report?.operatingBuildings ?? [];
  const {egi,opex,noi}=periodOperating(cash.entries);
  const bookAssets=cash.closing+properties.reduce((sum,p)=>sum+propertyBasis(p),0);
  const line=(label,value,style='')=>`<div class="line ${style==='sum'?style:''}"><span>${label}</span><b class="${style==='sum'?'':style}">${value}</b></div>`;
  const note=text=>`<p class="note">${text}</p>`;
  const metric=(label,value)=>`<div class="metric"><small>${label}</small><strong>${value}</strong></div>`;
  const record=entry=>`<div class="line" data-entry-id="${entry.id}"><span>${ENTRY_NAMES[entry.category]}${entry.property===null?'':' · '+(entry.property+1)+'번'}</span><b class="${entry.delta<0?'neg':'pos'}">${fmt(entry.delta)}</b></div>`;
  const operatingNote='잠정 기준 · EGI는 실제 운영 지급액, OPEX는 유지보수 지출, NOI는 두 값의 차이입니다.';
  if (i===0) {
    const recent=periods.slice(-6).map(turn=>({turn:turn.turn,...periodOperating(entriesFor(game,turn,owner))}));
    const highest=Math.max(0,...recent.map(entry=>Math.abs(entry.noi)));
    const trend=recent.map(({turn,noi:value})=>`<div><span>${value} G</span>
      <div class="noi-axis" aria-hidden="true"><i data-noi="${value}" class="${value<0?'negative':''}" style="height:${highest?Math.abs(value)/highest*50:0}%"></i></div>
      <span>제${turn}턴</span></div>`).join('');
    return `<div class="metrics">${metric('보유 현금',cash.closing+' G')}${metric('장부 기준 총자산',bookAssets+' G')}${metric('턴당 NOI · 잠정',noi+' G')}${metric('현금 증감',fmt(cash.closing-cash.opening))}</div>
      <h3>NOI 추이</h3>${trend?`<div class="noi-plot">${trend}</div>`:note('기록 없음')}
      <h3>운영 현황</h3>${line('운영 건물',buildings.filter(p=>p.status!=='D').length+'개')}${line('미개발 토지',(properties.length-buildings.length)+'개')}${line('이번 턴 실제 운영 수익',egi+' G')}${note(operatingNote)}`;
  }
  if (i===1) {
    const operatingRows = new Map(paidBuildings.map(p=>[p.index,{...p,expense:0}]));
    for (const entry of cash.entries.filter(entry=>entry.category==='maintenance_cost')) {
      const row=operatingRows.get(entry.property) ?? {index:entry.property,type:entry.buildingType,amount:0,expense:0};
      row.expense-=entry.delta;
      operatingRows.set(row.index,row);
    }
    const details=[...operatingRows.values()].map(p=>`<tr><td>${p.index+1}번 ${names[p.type]??'건물'}</td><td>${p.amount} G</td><td>${p.expense} G</td><td>${p.amount-p.expense} G</td></tr>`).join('');
    return `<div class="section">건물별 실제 지급·유지보수</div><table><thead><tr><th>건물</th><th>EGI</th><th>OPEX</th><th>NOI</th></tr></thead>
      <tbody>${details||'<tr><td colspan="4">기록 없음</td></tr>'}<tr class="total"><td>합계</td><td>${egi} G</td><td>${opex} G</td><td>${noi} G</td></tr></tbody></table>
      <h3>운영수익 합계</h3>${line('실제 지급 운영 수익',egi+' G','sum')}${line('유효 총수입 (EGI) · 잠정',egi+' G')}
      ${line('운영비용 (OPEX) · 잠정',opex+' G')}${line('순영업소득 (NOI) · 잠정',noi+' G')}
      ${line('다음 턴 예상 운영수익',income(game)+' G')}${note(operatingNote+' 예상액은 현재 상태 기준입니다.')}`;
  }
  if (i===2) {
    const incomeGroups=[['운영 수익','operating_income'],['투자금','initial_investment','investor_payment']];
    const expenseGroups=[['토지 매입비','land_purchase'],['건설비','building_construction'],['유지보수비','maintenance_cost'],
      ['용도 전환비','conversion'],['리모델링비','remodel'],['부동산 인수비','property_purchase']];
    const categoryLines=(groups,sign)=>groups.map(([label,...keys])=>line(label,fmt(amountFor(cash.entries,...keys)),sign<0?'neg':'pos')).join('');
    const other=(groups,incoming)=>cash.entries.filter(e=>(e.delta>=0)===incoming&&!groups.some(([, ...keys])=>keys.includes(e.category)))
      .reduce((total,e)=>total+Math.abs(e.delta),0);
    return line('기초 현금',cash.opening+' G','sum')+
      '<div class="section">수입</div>'+categoryLines(incomeGroups,1)+line('기타 수입',other(incomeGroups,true)+' G')+
      '<div class="section">지출</div>'+categoryLines(expenseGroups,-1)+line('기타 지출',other(expenseGroups,false)+' G')+
      line('순현금 증감',fmt(cash.closing-cash.opening))+line('기말/현재 현금',cash.closing+' G','sum')+
      note('자기 턴 기준입니다. 그전에 발생한 상대 턴 거래는 기초 현금에 포함되며 통합 기록에서 확인할 수 있습니다.');
  }
  if (i===3) {
    const groups=[
      ['보유 현금',cash.closing,'#739BAC'],
      ['미개발 토지 취득원가',properties.filter(p=>p.type===undefined).reduce((total,p)=>total+propertyBasis(p),0),'#BDA984'],
      ['건물 및 부속 토지 원가',buildings.reduce((total,p)=>total+propertyBasis(p),0),'#729374']
    ];
    const share=amount=>bookAssets>0?amount/bookAssets*100:0;
    const composition=groups.filter(([,amount])=>amount>0).map(([label,amount,color])=>`<span title="${label}" style="width:${share(amount)}%;background:${color}"></span>`).join('');
    return `${metric('장부 기준 총자산',bookAssets+' G')}<h3>자산 구성 · 현금 및 장부 원가</h3>
      ${composition?`<div class="assetbar" aria-hidden="true">${composition}</div>`:note('해당 없음')}
      ${groups.map(([label,amount,color])=>line(`<i class="swatch" style="background:${color}"></i>${label}`,amount+' G'+(bookAssets>0?' · '+share(amount).toFixed(1)+'%':''))).join('')}
      ${properties.map(p=>line(`${p.index+1}번 · ${names[p.type]||'미개발 토지'}`,propertyBasis(p)+' G')).join('')||note('보유 부동산 없음')}
      <h3>평가 및 순자산</h3>${line('부채','해당 없음')}${line('부동산 시장 평가액','—')}${line('공식 순자산','—','sum')}${note('—는 공식 산식 미확정입니다. 장부 합계는 현금과 실제 취득·공사·강화원가입니다.')}`;
  }
  if (i===4) {
    const rate=(amount,basis)=>Number.isFinite(basis)&&basis>0?amount/basis*100:null;
    const rateLabel=value=>value===null?'해당 없음':value.toFixed(1)+'%';
    const byType=names.map((name,type)=>{
      const group=paidBuildings.filter(p=>p.type===type);
      const value=group.length&&group.every(p=>Number.isFinite(p.basis))
        ? rate(group.reduce((sum,p)=>sum+p.amount,0),group.reduce((sum,p)=>sum+p.basis,0)) : null;
      return line(name+' 건물',rateLabel(value))+(value===null?'':chartTrack(value,100));
    }).join('');
    const recorded=periods.flatMap(turn=>turn.report?.operatingBuildings??[]).filter(p=>Number.isFinite(p.remodelIncome));
    const remodelCost=-amountFor(game.journal.filter(e=>e.actor===owner),'remodel');
    const increment=recorded.reduce((sum,p)=>sum+p.remodelIncome,0);
    const currentIncrement=paidBuildings.filter(p=>Number.isFinite(p.remodelIncome));
    return `<div class="section">건물별 수익률 · 잠정</div>
      ${paidBuildings.map(p=>line(`${p.index+1}번 ${names[p.type]}`,p.amount+' G / '+(Number.isFinite(p.basis)?p.basis+' G':'기록 없음')+' · '+rateLabel(rate(p.amount,p.basis)))).join('')||note('기록 없음')}
      <h3>유형별 수익률</h3>${byType}
      <h3>리모델링 효과</h3>${line('투입 비용',remodelCost+' G')}${line('이번 턴 모델상 추가 수익',currentIncrement.length?currentIncrement.reduce((sum,p)=>sum+p.remodelIncome,0)+' G':'기록 없음')}
      ${line('누적 추가 NOI · 잠정',recorded.length?increment+' G':'기록 없음')}${line('공식 누적 추가 NOI','—')}${line('공식 회수율','—','sum')}
      ${note('잠정 수익률은 턴 실제 지급액 ÷ 지급 시 장부 원가입니다. 리모델링은 등급·주변·수요를 고정해 자기 건물 수익의 증분을 비교합니다. 잠정 추가 NOI는 OPEX가 동일하다고 가정합니다. —는 공식 산식 미확정입니다.')}`;
  }
  const history = [...new Set(game.journal.filter(e=>e.actor===owner).map(e=>e.turn))].reverse();
  return '<div class="section">LR-4 · 턴별 통합 기록</div>'+(
    history.map(turn=>{
      const entries=game.journal.filter(e=>e.actor===owner&&e.turn===turn);
      return `<div class="turntag">제${turn}턴</div>${entries.map(entry=>
        (entry.turnActor!==undefined&&entry.turnActor!==owner || entry.turnActor===undefined&&entry.category==='property_sale' ? line('상대 턴',''):'')+
        record(entry)+line('거래 후 잔액',entry.balance+' G')).join('')}`;
    }).join('')||note('기록 없음'));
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
  document.querySelector('#drawer').scrollTop=0;
  document.querySelectorAll('[data-ac]').forEach(button=>button.onclick=event=>{
    UIState.ac = Number(button.dataset.ac);
    renderLedger();
    focusAfterKeyboard(event,document.querySelector(`[data-ac="${UIState.ac}"]`));
  });
}
function investmentPaymentRows(report, line) {
  const details = report.investmentDetails;
  const prior = details.previousEvaluation;
  const basis = details.basis === 'test-fixed' ? '기존 고정액 테스트'
    : details.basis === 'mvp' ? 'MVP 자산·수익·관리·재무·개발 평가' : details.basis ?? '해당 없음';
  const reserved = details.reservedAmount === null ? '미확정'
    : details.reservedAmount+' G';
  return line('투자 구분',details.kind) + line('투자 기준',basis) +
    line('이전 턴 평가',prior ? `제${prior.turn}턴 · 등급 ${prior.grade ?? '평가 전'}` : '해당 없음') +
    line('당시 예상 투자금',prior ? prior.expectedInvestment+' G' : '해당 없음') +
    line('턴 시작 시 예약액',reserved) + line('이번 턴 실제 지급',(report.investment?.delta ?? 0)+' G') +
    line('지급 시점',details.paidAt !== null ? `제${details.paidAt}턴 시작 · 장부 #${details.entryId}` : '지급 없음') +
    line('지급 전 자본',details.cashBeforeInvestment+' G') + line('지급 후 자본',report.cashAfterPayment+' G');
}
function investmentRating(current,previous) {
  return `<div class="rating"><svg viewBox="0 0 150 150" role="img" aria-label="평가 등급 ${current?.grade ?? '해당 없음'}">
      <circle cx="75" cy="75" r="66" fill="#E5E9D9" stroke="#789277" stroke-width="1.5"/>
      <circle cx="75" cy="75" r="58" fill="none" stroke="#41634D"/>
      <text x="75" y="52" text-anchor="middle" font-size="10" letter-spacing="2" fill="#41634D">RATING</text>
      <text x="75" y="95" text-anchor="middle" font-size="24" font-weight="bold" fill="#344E3D">${current?.grade ?? '—'}</text>
      </svg><div class="muted">종합 평가 점수</div><div class="score">${current?.score ?? '평가 전'}</div><div class="muted">이전 평가 대비 ${previous && current ? current.change+'점' : '기록 없음'}</div></div>`;
}
function investmentContent(index) {
  const owner = Game.actor;
  const history = Game.evaluations.filter(entry=>entry.actor === owner);
  const preview = UIState.review?.evaluation;
  const current = preview ?? history.at(-1);
  const previous = history.at(preview ? -1 : -2);
  const developerState = developer(Game);
  const report = Game.currentTurn.report;
  const amount = entry => entry ? entry.expectedInvestment+' G' : '평가 전';
  const line = (label,value,tone='') => `<div class="line"><span>${label}</span><b class="${tone}">${value}</b></div>`;
  const note = html => `<div class="note">${html}</div>`;
  if (index === 0) {
    return `${investmentRating(current,previous)}
      <div class="divider"></div>${line('예상 투자금',amount(current),'positive')}${line('예상 투자자 배분액','—')}
      ${note(`<b class="positive">INVESTOR'S COMMENT</b><p>${preview?'턴 종료 검토용 예상 평가 · MVP 잠정 기준':current?'제'+current.turn+'턴 확정 평가 · MVP 잠정 기준':'평가 전'}</p>${line('관리 지급 적용률',current?Math.round(current.management*100)+'%':'평가 전')}${line('현재 현금',developerState.cash+' G')}${line('보유 부동산',Game.board.filter(property=>property.owner===owner).length+'개')}`)}`;
  }
  if (index === 1) {
    if (!current) return note('평가 전');
    const axis = factorNames.map((_,i) => (i*72-90)*Math.PI/180);
    const cap=Config.economy.investment.cap;
    const points=ratios=>axis.map((angle,i)=>`${130+80*ratios[i]*Math.cos(angle)},${108+80*ratios[i]*Math.sin(angle)}`).join(' ');
    const grid=[1,.75,.5,.25].map((ratio,i)=>`<polygon points="${points(axis.map(()=>ratio))}" fill="${i===0?'#EDF0E2':'none'}" stroke="#B7C0AE"/>`).join('');
    const scores=factorNames.map(([key])=>current.factors[key]);
    const ratios=scores.map(value=>cap>0?Math.min(1,Math.max(0,value/cap)):0);
    const positions = [[130,14],[223,72],[194,194],[66,194],[37,72]];
    return `<svg class="radar" viewBox="0 0 260 224" role="img" aria-label="정규화한 투자 평가 항목">${grid}
      <polygon data-factor-series points="${points(ratios)}" fill="#78927755" stroke="#41634D"/>
      ${factorNames.map(([,label],i)=>`<text x="${positions[i][0]}" y="${positions[i][1]}" text-anchor="middle" font-size="10" fill="#344E3D">${label}</text>`).join('')}</svg>
      <div class="divider"></div>${factorNames.map(([,label],i)=>line(`<small>IE-${i+1}</small>　${label}`,scores[i]+'점 · '+Math.round(ratios[i]*100)+'%')+chartTrack(scores[i],cap,5)).join('')}
      ${line('개발 활동',current.factors.development+'점')}${chartTrack(current.factors.development,cap,5)}
      ${note('막대와 오각형은 가중치 적용 후 항목 점수를 투자 상한으로 나눈 표시용 비율입니다. 100%에서 표시를 제한합니다.')}`;
  }
  if (index === 2) {
    const reserved = developerState.pendingEvaluationId !== null;
    const comparison = current && previous ? fmt(current.expectedInvestment-previous.expectedInvestment) : '기록 없음';
    const maximum=Math.max(current?.expectedInvestment??0,previous?.expectedInvestment??0);
    const compare=(label,e)=>line(label,e?amount(e):'기록 없음','positive')+(e?chartTrack(e.expectedInvestment,maximum,13):'');
    return `<div class="muted">${preview?'턴 종료 검토 예상 투자금':'최근 평가 예상 투자금'}</div><div class="major positive">${amount(current)}</div>
      <div class="positive">이전 평가 대비 ${comparison}</div><div class="divider"></div>
      ${compare('이전 평가',previous)}${compare('현재 평가',current)}
      <div class="divider"></div><b>투자금 증가 요인</b><p class="muted">자산·운영 수익·관리·현금·개발 잠재력·활동 반영</p>
      ${note(`<div class="muted">지급 상태</div>${line('다음 자기 턴 예약액',reserved?developerState.pendingInvestment+' G':'예약 없음')}
      ${investmentPaymentRows(report,line)}`)}`;
  }
  if (index === 3) {
    const distributions=Game.journal.filter(entry=>entry.actor===owner && entry.category==='distribution');
    const actual=-amountFor(distributions,'distribution');
    const maximum=Math.max(0,...distributions.map(entry=>Math.abs(entry.delta)));
    return `<div class="muted">예상 배분 대상 수익</div><div class="major">—</div>
      ${line('개발자 몫','—')}${line('투자자 몫','—')}
      <div class="divider"></div><b>투자 관련 현금 흐름</b>${line('예상 투자금',amount(current),'positive')}
      ${line('현재까지 실제 투자자 배분',distributions.length?actual+' G':'기록 없음')}
      ${distributions.map(entry=>line('제'+entry.turn+'턴 배분',fmt(entry.delta))+chartTrack(entry.delta,maximum)).join('')}${line('예상 순유입','—')}${note('—는 배분 비율·지급 조건·상환 방식의 공식 산식이 미확정임을 뜻합니다.')}`;
  }
  const latest=history.at(-1);
  const prior=history.at(-2);
  const maximum=Math.max(0,...history.map(entry=>entry.expectedInvestment));
  return `<div class="line"><div><div class="muted">최근 확정 등급</div><div class="major">${latest?.grade??'평가 전'}</div></div>
    <div><div class="muted">최근 예상 투자금</div><b class="positive">${amount(latest)}</b></div></div>
    <div class="divider"></div><b>턴별 확정 투자 평가 기록</b>${history.map((entry,i)=>`<div class="history" data-evaluation-id="${entry.id}">${line(`제${entry.turn}턴 · ${entry.grade} · ${entry.score}점`,amount(entry),'positive')}${line('이전 대비',i===0?'기록 없음':`${entry.change>=0?'+':''}${entry.change}점`)}${chartTrack(entry.expectedInvestment,maximum,15)}</div>`).join('')||note('기록 없음')}
    ${note('<div class="muted">최근 등급 변화</div>'+(prior&&latest?prior.grade+' → '+latest.grade:'기록 없음'))}`;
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
  document.querySelector('#drawer').scrollTop=0;
  document.querySelectorAll('[data-iv]').forEach(button=>button.onclick=event=>{
    const index = Number(button.dataset.iv);
    if (UIState.review) UIState.review.index = index;
    else UIState.iv = index;
    renderInvestor();
    focusAfterKeyboard(event,document.querySelector(`[data-iv="${index}"]`));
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
  if (!canPlayerAct() || !lessonTile(index) || ['ledger','invest'].includes(UIState.system)) return;
  UIState.quickAction=null;
  UIState.selected = index;
  UIState.influence = false;
  const management = UIState.management;
  if (UIState.system === 'status' && management.mode === 'multi' && eligibleBuildings().includes(index)) {
    management.targets = management.targets.includes(index)
      ? management.targets.filter(target=>target !== index)
      : [...management.targets,index];
  }
  if (UIState.system !== 'status' && !UIState.actionTarget) {
    const property = Game.board[index];
    UIState.action = makePurchaseOptions(property).length ? (canPlayerPlan() ? 'plan' : null)
      : property.owner === Game.actor && property.type !== undefined ? 'manage' : null;
  }
  renderBoard();
  renderDeed();
  if (progressLesson('select')) {
    UIState.action='plan';
    renderPlay();
    return;
  }
  renderLesson();
  renderActionPanel();
  renderQuickActions();
  if (UIState.system === 'status') renderStatus();
  else if (UIState.actionTarget && !propertyActionError(index,UIState.actionTarget)) {
    openPropertyAction(index,UIState.actionTarget);
  }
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
  const costs = targets.reduce((sum,index)=>sum+actionCost(index,'maintain',Game),0);
  const remaining = developer(Game).cash-costs;
  const batchError = targets.length ? capitalShortfall(costs,developer(Game).cash) : '관리 대상 선택';
  const previewButton = `<button class="primary ${batchError?'':'full'}" data-management="preview" ${batchError?'disabled':''}>${mode==='single'?'개별':mode==='multi'?'선택 건물':'전체'} 유지보수 확인</button>`;
  const grades = UIState.review ? new Map(projectedGrades(Game)) : null;
  const options = [['single','개별 선택'],['multi','복수 선택'],['all','전체 선택']];
  panel.innerHTML = `<div class="paper">
    <div class="flex between"><h2 id="managementTitle" tabindex="-1">관리 현황표</h2><button data-management="close" aria-label="현황표 닫기">×</button></div>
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
        <span class="tag ${completed?'muted':''}">${completed?'✓ 유지 완료':'유지 미이행'}</span><span class="tag">${grades?'종료 예상 '+grades.get(index):property.type===0?'전환':'리모델링'}</span></span>
        ${gradeToken(property.status)}<span class="small">${completed?'완료':actionCost(index,'maintain',Game)+' G'}</span></button>`;
    }).join('') || '<p class="small">보유 건물 없음</p>'}</div>
    <div class="line"></div><div class="flex between"><span>선택 / 가능 건물</span><b id="targetCount">${targets.length} / ${eligible.length}개</b></div>
    <div class="flex between"><span>유지보수 비용</span><b class="big expense">${costs} G</b></div>
    <div class="flex between"><span>예상 잔여 현금</span><b class="big balance">${remaining} G</b></div>
    ${batchError?`<span class="action-with-reason"><span class="action-reason">${batchError}</span>${previewButton}</span>`:previewButton}
    <p class="small">${remaining<0?'총비용 부족 · 일부 실행 없음':'일반 유지보수는 작업 재화를 소모하지 않습니다.'}</p>
    <div class="line"></div>
    ${owned.includes(selected) ? `<b>${selected+1}번 · ${buildingLabel(selected)}</b>
      <div class="small">${Game.board[selected].maintainedThisTurn?'이번 턴 유지보수 완료':'이번 턴 유지보수 미이행'}</div>
      ${propertyActionButton(selected,{action:Game.board[selected].type===0?'convert':'remodel'})}`
    : '<p class="small">상세 확인할 자기 건물을 선택하세요.</p>'}</div>`;
  panel.querySelector('.scroll').scrollTop = scroll;
  if (UIState.review) {
    panel.querySelectorAll('button:not([data-management="close"])').forEach(button=>button.disabled=true);
  }
}
const managementPanel = document.querySelector('#managementPanel');
let pendingMaintenance=null;
const managementConfirm = document.querySelector('#managementConfirm');
function openMaintenanceConfirmation(indices) {
  if (!canPlayerAct() || managementConfirm.open || propertyConfirm.open || !indices.length) return;
  for (const index of indices) {
    const error=propertyActionError(index,'maintain');
    if (error) return showNotice('행동 불가',error);
  }
  const cost=indices.reduce((sum,index)=>sum+actionCost(index,'maintain',Game),0);
  if (cost>developer(Game).cash) return showNotice('행동 불가','전체 유지보수 비용이 부족합니다');
  managementConfirm.querySelector('.confirmation-targets').innerHTML = indices.map(index=>
    `<div class="flex between"><span>${index+1}번 · ${buildingLabel(index)}</span>${gradeToken(Game.board[index].status)}</div>`
  ).join('');
  pendingMaintenance={turn:Game.currentTurn,indices:[...indices]};
  document.querySelector('#maintenanceTotal').textContent=cost+' G';
  document.querySelector('#maintenanceRemaining').textContent=(developer(Game).cash-cost)+' G';
  managementConfirm.showModal();
}
managementPanel.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (UIState.review) {
    if (button.dataset.management === 'close') cancelTurnReview(event);
    return;
  }
  const {management, managementMode, managementRow} = button.dataset;
  if (management === 'close') return dismissDrawer(event);
  if (management === 'preview') return openMaintenanceConfirmation(managementTargets());
  if (managementRow !== undefined) {
    selectProperty(Number(managementRow));
    focusAfterKeyboard(event,managementPanel.querySelector(`[data-management-row="${managementRow}"]`));
    return;
  }
  if (managementMode) UIState.management.mode = managementMode;
  if (management === 'all') UIState.management.targets = eligibleBuildings();
  if (management === 'clear') UIState.management.targets = [];
  renderBoard();
  renderStatus(Boolean(managementMode));
  const selector = managementMode ? `[data-management-mode="${managementMode}"]` : `[data-management="${management}"]`;
  focusAfterKeyboard(event,managementPanel.querySelector(selector));
});
document.querySelector('#executeMaintenance').onclick=()=>{
  const pending=pendingMaintenance;
  if (!pending || pending.turn!==Game.currentTurn || !canPlayerAct()) return;
  pendingMaintenance=null;
  managementConfirm.close();
  const result=maintainBatch(Game,pending.indices);
  if (!result.ok) showNotice('행동 불가',result.error);
  renderPlay();
};
managementConfirm.addEventListener('close',()=>{pendingMaintenance=null;});
managementConfirm.addEventListener('cancel', event=>event.preventDefault());
managementConfirm.querySelectorAll('[data-confirm-close]').forEach(button=>button.onclick=()=>managementConfirm.close());
const systems={ledger:'DEVELOPMENT LEDGER',invest:'INVESTOR REVIEW',status:'현황표 · MS-4',trade:'거래 · GP-8'};
function isDesktopView() {
  return document.querySelector('#play').dataset.view==='desktop';
}
function syncDocumentInteraction() {
  const play=document.querySelector('#play');
  const isDocument=play.classList.contains('document-open');
  for (const element of play.children) {
    if (element.matches('.landscape-left,.landscape-right')) {
      for (const module of element.children) {
        module.inert=isDocument && !module.matches('.access,#drawer,#managementPanel');
      }
    } else {
      element.inert=isDocument && !element.matches('.access,#drawer,#managementPanel');
    }
  }
  document.querySelector('#drawerBackdrop').hidden=!isDocument || play.dataset.dock==='true';
}
function closeDrawer() {
  const wasManagement = UIState.system === 'status';
  UIState.system = null;
  managementPanel.hidden = true;
  if (wasManagement) renderBoard();
  document.querySelector('#drawer').hidden = true;
  document.querySelector('#drawerBackdrop').hidden = true;
  document.querySelector('#play').classList.remove('document-open');
  syncDocumentInteraction();
  document.querySelectorAll('[data-system]').forEach(b => b.setAttribute('aria-expanded','false'));
}
function refreshOpenSystem(){if(UIState.system==='ledger')renderLedger();else if(UIState.system==='invest')renderInvestor();else if(UIState.system==='status')renderStatus();else if(UIState.system==='trade')renderTrade()}
function openSystem(k,event){
  if (lesson || UIState.review || Game.actor !== 1 || Game.result) return;
  if(UIState.system===k){dismissDrawer(event);return}
  closeDrawer();
  if (!isDesktopView()) {
    UIState.action = null;
    UIState.actionTarget = null;
    UIState.quickAction = null;
    renderActionPanel();
  }
  UIState.system=k;
  renderQuickActions();
  if (k === 'status') {
    managementPanel.hidden = false;
    document.querySelector('[data-system="status"]').setAttribute('aria-expanded','true');
    renderBoard();
    renderStatus(true);
    if (isDesktopView() && managementPanel.parentElement.id==='play') managementPanel.scrollIntoView({block:'nearest'});
    focusAfterKeyboard(event,managementPanel.querySelector('#managementTitle'));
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
  if (isDesktopView()) GameView.placeSystemPanels();
  syncDocumentInteraction();
  document.querySelectorAll('[data-system]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.system===k)));
  if(k==='ledger'){renderLedger()}else if(k==='invest'){renderInvestor()}else renderTrade();
  document.querySelector('#systemFoot').textContent=k==='trade'?'거래 가격은 MVP 잠정 기준입니다.':'실제 게임 데이터 · —는 공식 산식 미확정';
  drawer.scrollTop=0;
  focusAfterKeyboard(event,drawer);
}
document.querySelectorAll('[data-system]').forEach(b=>b.onclick=event=>openSystem(b.dataset.system,event));
function dismissDrawer(event) {
  const system = UIState.system;
  if (!system) return;
  closeDrawer();
  renderQuickActions();
  focusAfterKeyboard(event,document.querySelector(`[data-system="${system}"]`));
}
const systemDrawer = document.querySelector('#drawer');
systemDrawer.addEventListener('click', e => {
  if (!e.target.closest('#drawerClose, #drawerLegacyClose')) return;
  if (UIState.review) cancelTurnReview(e);
  else dismissDrawer(e);
});
const drawerBackdrop = document.querySelector('#drawerBackdrop');
drawerBackdrop.addEventListener('wheel', event=>event.preventDefault(), {passive:false});
// LC-3 only starts on a document cover or handle. Inner scrolling stays native.
let documentSwipe=null;
systemDrawer.addEventListener('pointerdown',event=>{
  if (!event.isPrimary || event.button!==0 || !['ledger','invest'].includes(systemDrawer.dataset.systemPanel) ||
      event.target.closest('button') || !event.target.closest('[data-swipe]')) return;
  documentSwipe={id:event.pointerId,x:event.clientX,y:event.clientY};
});
document.addEventListener('pointercancel',event=>{
  if (documentSwipe?.id===event.pointerId) documentSwipe=null;
});
document.addEventListener('pointerup',event=>{
  if (documentSwipe?.id!==event.pointerId) return;
  const {x,y}=documentSwipe;
  documentSwipe=null;
  const deltaY=event.clientY-y;
  if (systemDrawer.hidden || deltaY<56 || deltaY<Math.abs(event.clientX-x)*1.25) return;
  if (UIState.review) cancelTurnReview(event);
  else dismissDrawer(event);
});
document.addEventListener('click',event=>{
  if (UIState.system!=='invest' || UIState.review || document.querySelector('dialog[open]') ||
      event.target.closest('#drawer,[data-system]')) return;
  event.preventDefault();
  event.stopPropagation();
  dismissDrawer(event);
},true);

for (const action of ['plan', 'manage']) {
  document.querySelector('#' + action).onclick = () => {
    if (action==='plan' ? !canPlayerPlan() : !canPlayerAct()) return;
    closeDrawer();
    UIState.action = UIState.action === action ? null : action;
    UIState.actionTarget = null;
    renderActionPanel();
    renderQuickActions();
  };
}
document.querySelector('#closeAction').onclick = event => {
  const action = UIState.action;
  UIState.action = null;
  UIState.actionTarget = null;
  renderActionPanel();
  focusAfterKeyboard(event,document.querySelector('#' + action));
};

const report = document.querySelector('#report');
function showReportTab(tab) {
  const record = Game.currentTurn.report;
  const paid=record.investment?.delta ?? 0;
  const prior=record.investmentDetails.previousEvaluation;
  const body=document.querySelector('#reportBody');
  if (tab==='summary') {
    const metrics=[
      ['보유 자본',record.cashAfterPayment+' G'],['이번 턴 운영 수익',fmt(record.operatingTotal)],
      ['이번 턴 투자금',fmt(paid)],['보유 부동산',`토지 ${record.landCount} · 건물 ${record.operatingBuildings.length}`]
    ];
    body.innerHTML=`<h3>경영 요약</h3><div class="metrics">${metrics.map(([label,value])=>
      `<div>${label}<strong>${value}</strong></div>`).join('')}</div>
      <h3>자본 변동</h3>${rows([
        [record.investmentDetails.kind==='초기 투자'?'초기 시드머니':'지급 전 자본',record.openingCash+' G'],
        ['운영 수익',fmt(record.operatingTotal)],[record.investmentDetails.kind,fmt(paid)],
        ['지급 후 자본',record.cashAfterPayment+' G']])}`;
  } else if (tab==='income') {
    body.innerHTML=`<h3>운영 수익 명세</h3>${record.operatingBuildings.map(building=>{
      const paidEntry=record.operatingEntries.find(entry=>entry.property===building.index);
      const detail=building.grade==='D'?'운영 중단':`등급 보정 ${fmt(building.amount-building.raw)}`;
      return rows([[`${building.index+1}번 · ${names[building.type]} · ${building.grade} · ${detail}`,fmt(paidEntry?.delta ?? 0)]]);
    }).join('') || '<p>보유 건물 없음</p>'}${rows([['전체 운영 수익',fmt(record.operatingTotal)]])}`;
  } else if (tab==='investment') {
    body.innerHTML=`<h3>투자 종합 평가</h3>${prior?`${investmentRating(prior,Game.evaluations.findLast(entry=>entry.actor===prior.actor && entry.turn<prior.turn))}${rows([
      ['보유 자산 평가',prior.factors.assetValue ?? '미산정'],['개발 잠재력 평가',prior.factors.growthPotential ?? '미산정'],
      ['관리 상태 평가',prior.factors.management ?? '미산정'],
      ['관리 지급 적용률',prior.management==null?'미산정':`${Math.round(prior.management*100)}% · ${prior.management<1?'제한 적용':'제한 없음'}`]])}`
      :'<p>이전 턴 평가 없음</p>'}
      ${investmentPaymentRows(record,(label,value)=>rows([[label,value]]))}`;
  } else body.innerHTML=`<h3>이전 턴 이후 활동</h3>${rows(record.activity.map(entry=>
    [`#${entry.id} · ${ENTRY_NAMES[entry.category]} · ${entry.property+1}번`,fmt(entry.delta)])) || '<p>기록 없음</p>'}
    <h3>현재 관리 등급</h3>${rows(record.grades.map(({index,grade})=>[`${index+1}번 건물`,grade])) || '<p>보유 건물 없음</p>'}`;
  for (const button of report.querySelectorAll('[data-report]')) {
    button.setAttribute('aria-pressed', String(button.dataset.report === tab));
  }
}
function openReport() {
  if (Game.result || Game.actor !== 1 || report.open || UIState.review || Game.currentTurn.status === '종료') return;
  UIState.quickAction=null;
  renderQuickActions();
  const record = Game.currentTurn.report;
  document.querySelector('#reportSummary').textContent =
    `제 ${record.turn}턴 · ${ACTOR_NAMES[record.actor]} · 지급 후 보유 자본 ${record.cashAfterPayment} G`;
  showReportTab('summary');
  report.showModal();
}
for (const button of report.querySelectorAll('[data-report]')) {
  button.onclick = () => showReportTab(button.dataset.report);
}
report.addEventListener('cancel', e => e.preventDefault());
document.querySelector('#confirmReport').onclick = () => {
  report.close();
  if (Game.currentTurn.status === '보고서') {
    acknowledgeTurn(Game);
    saveLesson();
    renderPlay();
  }
};
const turnReview = document.querySelector('#turnReview');
const reviewContent = document.querySelector('#reviewContent');
const confirmEnd = document.querySelector('#confirmEnd');

function restoreReviewPanels() {
  systemDrawer.hidden = true;
  document.querySelector('#drawerBackdrop').after(systemDrawer);
  managementPanel.hidden = true;
  const play=document.querySelector('#play');
  if (play.dataset.view) {
    // Both borrowed panels have just been released by the review.
    play.append(managementPanel);
    GameView.placeSystemPanels();
  } else {
    play.querySelector('.access').before(managementPanel);
  }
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
function cancelTurnReview(event) {
  if (!UIState.review || UIState.review.confirming) return;
  restoreReviewPanels();
  UIState.review = null;
  turnReview.close();
  renderPlay();
  focusAfterKeyboard(event,document.querySelector('#endTurn'));
}
document.querySelector('#endTurn').onclick = () => {
  if (!canPlayerAct() || !lessonAllows('turn')) return;
  closeDrawer();
  UIState.quickAction=null;
  UIState.review = {turn:Game.currentTurn,evaluation:calculateEvaluation(Game),index:0,sawManagement:false,confirming:false};
  const cash=cashSummary(Game);
  const trade=cash.entries.filter(entry=>['sale_proceeds','property_purchase'].includes(entry.category));
  document.querySelector('#reviewCash').textContent=`현재 현금 ${cash.closing} G · 턴 증감 ${fmt(cash.closing-cash.opening)} · 거래 ${trade.length}건`;
  document.querySelector('#endTurn').disabled = true;
  renderQuickActions();
  showReview('invest');
  turnReview.showModal();
};
for (const button of turnReview.querySelectorAll('[data-review]')) {
  button.onclick=()=>showReview(button.dataset.review);
}
turnReview.addEventListener('cancel',event=>{
  event.preventDefault();
  cancelTurnReview(event);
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
  UIState.actionTarget = null;
  UIState.selected = null;
  UIState.influence = false;
  UIState.management.targets = [];
  advanceDeveloper(Game);
  if (lesson) {
    // Execute both turn boundaries through the shared engine, with no rival purchase.
    acknowledgeTurn(Game);
    finishTurn(Game);
    advanceDeveloper(Game);
    progressLesson('turn');
    renderPlay();
    openReport();
  } else {
    renderPlay();
    scheduleRivalStep();
  }
};
const RIVAL = 2;

let rivalRun = null;
let rivalTimer = null;
const rivalActivity = document.querySelector('#rivalActivity');

function scheduleRivalStep() {
  if (Game.result || rivalTimer !== null || Game.actor !== RIVAL) return;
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
      const decision = executeBalancedTurn(Game);
      const {management,execution:result}=decision;
      run.acted = true;
      const move=decision.selected;
      rivalActivity.textContent = [
        result.ok&&!result.skipped ? `라이벌 · ${move.index+1}번 ${ACTION_NAMES[move.action]}` : '라이벌 · 구입 생략',
        ...management.filter(move=>move.result.ok).map(move=>`${move.index+1}번 ${ACTION_NAMES[move.action]}`)
      ].join(' · ');
      renderPlay();
      scheduleRivalStep();
      return;
    }
    if (!finishTurn(Game)) return;
    if (!advanceDeveloper(Game)) { renderPlay(); return; }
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

if (lesson) {
  document.querySelector('#play').dataset.tutorial='CH01';
  document.querySelector('#tutorialConcept').onclick=()=>{
    if (document.querySelector('dialog[open]')) return;
    document.querySelector('#tutorialConceptText').textContent=lessonStep()?.detail ?? 'CH01을 완료했습니다.';
    document.querySelector('#tutorialConceptDialog').showModal();
  };
  document.querySelector('#tutorialNext').onclick=()=>{
    if (progressLesson(lessonStep()?.event)) renderPlay();
  };
  document.querySelector('#tutorialLeave').onclick=()=>{
    if (saveLesson()) location.assign(lessonMenu);
  };
}
if (!Game.currentTurn) beginTurn(Game);
renderPlay();
saveLesson();
if (!lesson || Game.currentTurn.status==='보고서') openReport();
