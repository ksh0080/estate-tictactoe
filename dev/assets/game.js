
'use strict';
window.__estateGameInit?.setStage('INIT-05');
document.title += ' · v'+Config.version;
document.querySelector('#gameVersion').textContent='v'+Config.version;
document.addEventListener('dragstart',e=>e.preventDefault());
function createUIState() {
  return {
    review: null, selected: null, system: null, action: null, actionTarget: null, quickAction: null, restriction: null, ac: 0, iv: 0, influence: false,
    propertyResult: null, actionCard: null,
    management: {mode: 'single', targets: []}
  };
}
let UIState = createUIState();
const lesson = typeof Tutorial==='undefined' ? null : Tutorial.open();
const lessonMenu = '../../developer/tutorial/basic/';
const entryQuery=new URLSearchParams(location.search);
if (lesson) UIState.selected=lesson.selected;
if (TestEconomy || lesson) {
  document.querySelector('#developerGameBadge').hidden=false;
  document.querySelector('#back').href=lesson ? lessonMenu : '../../developer/';
  window.addEventListener('pageshow',()=>{
    if (!DeveloperMode.unlocked()) location.replace('../../developer/settings/');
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
if (document.body.hasAttribute('data-developer-game') && (TestEconomy || lesson)) {
  // A direct /dev/game/ entry has no picker-supplied view. Match the current
  // device in that case so desktop browsers do not silently fall back to portrait.
  const candidateURL=new URL(location.href);
  if (!GameView.isValid(candidateURL.searchParams.get('view'))) {
    candidateURL.searchParams.set('view',GameView.defaultView());
    history.replaceState(history.state,'',candidateURL);
  }
}
if (document.body.hasAttribute('data-developer-game')) {
  window.__estateGameInit?.setStage('INIT-06');
  GameView.applyLayout(syncDocumentInteraction,{developer:Boolean(TestEconomy || lesson),tutorial:Boolean(lesson)});
}
window.__estateGameInit?.setStage('INIT-07');
const saveButton=document.querySelector('#gameSaveStatus');
const saveDetails=document.querySelector('#gameSaveDetails');
const saveURL=new URL(location.href);
const saveMode=saveButton && !lesson && !entryQuery.has('tutorial') && (!entryQuery.has('developer') || TestEconomy) ?
  (TestEconomy?'developer':'normal') : null;
let saveSlot=saveMode ? GameSave.inspect(saveMode) : null;
const requestedSave=saveURL.searchParams.get('save');
const freshGame=saveURL.searchParams.get('new')==='1';
const requestedId=saveURL.searchParams.get('run');
const continueState=saveSlot?.status==='ready' || requestedSave==='recover' && saveSlot?.status==='recover'
  ? saveSlot.state : requestedId ? saveSlot?.finished : null;
const savedGame=!freshGame && continueState && (!TestEconomy ||
  JSON.stringify(continueState.economy)===JSON.stringify(Config.economy)) &&
  (!requestedId || requestedId===continueState.id) ? continueState : null;
const saveId=saveMode ? savedGame?.id ?? crypto.randomUUID() : null;
const canWriteSave=saveMode && (savedGame || freshGame || !requestedId && ['empty','ended','unavailable'].includes(saveSlot.status));
let lastSavedAt=savedGame?.savedAt ?? null;
let Game=lesson?.game ?? savedGame?.game ?? createGame();

function showSaveStatus(state,message='') {
  if (!saveMode) return;
  saveButton.hidden=false;
  saveButton.dataset.state=state;
  saveButton.textContent={saved:'✓',saving:'↻',failed:'!'}[state];
  const label={saved:'저장 완료',saving:'저장 중',failed:'저장 실패'}[state];
  saveButton.setAttribute('aria-label',label);
  saveDetails.textContent=[label,lastSavedAt?'마지막 정상 저장 '+GameSave.displayDate(lastSavedAt):'',message].filter(Boolean).join(' · ');
  if (state==='failed') setSaveDetailsOpen(true);
}
function positionSaveDetails() {
  if (saveDetails.hidden) return;
  const anchor=saveButton.getBoundingClientRect();
  const width=saveDetails.offsetWidth;
  const left=Math.max(8,Math.min(anchor.left,document.documentElement.clientWidth-width-8));
  saveDetails.style.left=left+'px';
  saveDetails.style.top=(anchor.bottom+6)+'px';
}
function setSaveDetailsOpen(open) {
  saveDetails.hidden=!open;
  saveButton.setAttribute('aria-expanded',String(open));
  positionSaveDetails();
}
function persistGame() {
  if (!saveMode) return;
  if (!canWriteSave) {
    showSaveStatus('failed','기존 저장본을 보호했습니다. 메뉴에서 이어하기 또는 새 게임을 선택하세요. 현재 진행은 저장되지 않습니다.');
    return;
  }
  showSaveStatus('saving');
  try {
    const currentURL=new URL(location.href);
    saveSlot=GameSave.write(saveMode,saveSlot,saveId,Game,TestEconomy?Config.economy:null,
      currentURL.searchParams.get('view'));
    lastSavedAt=saveSlot.state.savedAt;
    currentURL.searchParams.set('run',saveId);
    currentURL.searchParams.delete('save');
    currentURL.searchParams.delete('new');
    history.replaceState(history.state,'',currentURL);
    showSaveStatus('saved');
  } catch (error) {
    showSaveStatus('failed',GameSave.errorMessage(error)+' 현재 진행 상황이 사라질 수 있습니다.');
  }
}
if (saveMode) {
  saveButton.onclick=()=>setSaveDetailsOpen(saveDetails.hidden);
  document.addEventListener('pointerdown',event=>{
    if (!saveButton.contains(event.target) && !saveDetails.contains(event.target)) setSaveDetailsOpen(false);
  });
  saveButton.addEventListener('keydown',event=>{
    if (event.key==='Escape' && !saveDetails.hidden) setSaveDetailsOpen(false);
  });
  window.addEventListener('resize',positionSaveDetails);
  document.addEventListener('scroll',positionSaveDetails,true);
  saveButton.setAttribute('aria-controls',saveDetails.id);
  saveButton.setAttribute('aria-expanded','false');
}
function lessonStep() { return lesson && Tutorial.current(lesson); }
function lessonAllows(event) {
  if (!lesson || lessonStep()?.event===event) return true;
  if (event!=='turn' || lesson.result) return false;
  return lesson.step==='03-01' && !lessonPayment() ||
    lesson.step==='04-04' && Game.currentTurn.planUsed ||
    lesson.step==='05-02' && (!developer(Game).work || lesson.convertedAt===Game.turn) ||
    lesson.step==='05-07' && !developer(Game).work ||
    lesson.step==='05-09' && !lesson.effect;

}
function lessonSystem(system) {
  if (!lesson) return true;
  return system==='invest' && ['03-02','03-03'].includes(lesson.step) ||
    system==='ledger' && (['03-04','03-05'].includes(lesson.step) || lesson.step==='03-06' && lesson.system==='ledger') ||
    system==='status' && (Tutorial.isB(lesson)
      ? ['04-06','04-07','04-08','05-02','05-07','05-09'].includes(lesson.step)
      : Boolean(lessonStep()?.allowed.includes('maintain')) && !lesson.result);
}
function lessonPayment() {
  return Game.journal.findLast(entry=>entry.actor===1 && ['initial_investment','investor_payment'].includes(entry.category));
}
function lessonDetail(step) {
  const property=Game.board[Tutorial.center];
  const cash=Game.developers[1].cash;
  if (Tutorial.isB(lesson)) return sectionBDetail(step);
  if (lesson.result) return `5번 건물 · A등급 · 이번 턴 유지보수 완료 · 비용 ${lesson.result.cost} G · 차감 후 자본 ${lesson.result.cash} G`;
  if (step?.id==='02-03' && UIState.selected===Tutorial.center) {
    return `5번 건물 · ${property.status}등급 · 이번 턴 유지보수 ${property.maintainedThisTurn?'완료':'미이행'} · 비용 ${actionCost(Tutorial.center,'maintain',Game)} G`;
  }
  if (step?.id==='03-01') {
    const payment=lessonPayment();
    return payment ? `제${payment.turn}턴 · ${ENTRY_NAMES[payment.category]} ${payment.delta} G · 장부 #${payment.id} · 지급 직후 ${payment.balance} G · 현재 ${cash} G`
      : '지급 기록이 없습니다. 기존 턴 종료 절차로 다음 자기 턴을 진행하세요.';
  }
  if (step?.id==='03-03') {
    const summary=Game.currentTurn.report;
    const evaluation=Game.evaluations.findLast(entry=>entry.actor===1);
    return `최근 완료 평가 제${evaluation.turn}턴 · ${evaluation.grade}등급 · 당시 예상액 ${evaluation.expectedInvestment} G · 이번 턴 예약액 ${summary.investmentDetails.reservedAmount ?? '미산정'} G · 실제 지급액 ${summary.investment?.delta ?? 0} G. 턴 종료 시 평가하며 다음 자기 턴 시작에 지급합니다.`;
  }
  if (step?.id==='03-06') return `현재 현금 ${cash} G · 5번 일반 건물 · 토지 취득원가 ${property.landBasis} G · 공사원가 ${property.constructionBasis} G · 합계 원가 ${propertyBasis(property)} G. 취득·공사원가와 시장 평가액은 서로 다른 지표입니다.`;
  return step?.detail ?? '';
}
function lessonConcept(step) {
  if (Tutorial.isB(lesson) && lesson.result) return sectionBDetail(step);
  if (step?.id==='05-06') return '거리 유형을 선택해 같은 조건의 업무용·주거용 배치를 비교합니다. 실제 보유 부동산과 현금은 유지됩니다.';
  if (step?.id==='05-01') return '일반 건물은 기본 운영 수익을 냅니다. 업무용은 주변 주거용의 입주민을 늘립니다. 상업용은 주변 주거 입주민의 수요로 운영 수익을 냅니다. 주거용은 실제 입주민과 최대 수용 인원을 가집니다.';
  if (step?.id==='02-06') {
    const {gradeRevenue,gradeInvestment,gradeImpact}=Config.economy;
    return GRADES.map(grade=>`${grade} · ${gradeRevenue[grade]?'운영':'운영 중단'} · 수익 보정 ${Math.round(100*gradeRevenue[grade])}% · 투자 관리 적용률 ${Math.round(100*gradeInvestment[grade])}% · 특수 건물 영향 보정 ${Math.round(100*gradeImpact[grade])}%`).join('\n');
  }
  if (step?.id==='02-07') return 'D등급에서는 운영 수익이 발생하지 않으며 특수 건물의 외부 영향력도 중단됩니다. 중앙의 일반 건물에는 특수 건물 효과가 없습니다.';
  if (step?.id==='03-07') {
    const totals=new Map();
    for (const entry of Game.journal.filter(entry=>entry.actor===1)) totals.set(entry.category,(totals.get(entry.category) ?? 0)+entry.delta);
    return [...totals].map(([key,value])=>ENTRY_NAMES[key]+' '+fmt(value)).join('\n')+
      `\n초기 자본 ${Game.turnRecords[0].openingCash} G → 현재 현금 ${Game.developers[1].cash} G. 운영 수익과 투자금은 현금 유입, 개발 및 유지보수 비용은 현금 유출입니다.`;
  }
  return lessonDetail(step);
}
function visitLesson(part) {
  lesson.visited ??= [];
  if (!lesson.visited.includes(part)) lesson.visited.push(part);
  saveLesson();
}
function sawLesson(...parts) { return parts.every(part=>lesson.visited?.includes(part)); }

function lessonTile(index) {
  return !lesson || Tutorial.revealed(lesson,index) && Boolean(lessonStep()) && lessonStep().id!=='01-01' && !lesson.result;
}
function lessonActionError(index,action,type) {
  return lesson && !Tutorial.allows(lesson,index,action,type)
    ? '학습 제한 · 현재 단계의 안내를 따라 주세요.' : '';
}
function sectionBDetail(step) {
  const cash=developer(Game).cash;
  if (lesson.result) {
    const {indices,cost,before}=lesson.result;
    const property=Game.board[indices[0]];
    const detail=step.event==='remodel' ? ` · 강화 ${before.level ?? 0} → ${property.level}단계 · ${remodelMetric(property)}`
      : step.event==='convert' ? ' · '+names[property.type]+'용 확보' : '';
    return `${indices.map(index=>index+1+'번').join(', ')} · ${step.event==='sell'?'수입':'비용'} ${cost} G · 현재 자본 ${cash} G${detail}`;
  }
  if (step?.id==='04-02') return (lesson.prices ?? []).map(index=>`${index+1}번 ${Config.economy.landPrices[index]} G`).join(' · ');
  if (step?.id==='04-08') return `유지보수 완료 ${ownedBuildings().length-eligibleBuildings().length}개 · 미이행 ${eligibleBuildings().length}개. 등급과 이번 턴 유지 여부는 별도입니다.`;
  if (step?.id==='05-02') return [1,2,3].map(type=>`${names[type]}용 ${lesson.converted?.includes(type)?'✓':'대기'}`).join(' · ') +
    (lesson.convertedAt ? ' · 다음 자기 턴에 실제 효과를 확인합니다.' : '');
  if (['05-03','05-04','05-05'].includes(step?.id)) return sectionBPropertyInformation(step.id);
  if (step?.id==='05-08') return `이번 턴 작업 재화 ${developer(Game).work} · 용도 전환과 리모델링은 동일한 작업 재화를 사용하며 다음 자기 턴 시작 때 회복됩니다.`;
  if (step?.id==='05-09') return lesson.effect?.text ?? '건물이 운영 중단될 예정이라면 기존 유지보수로 관리하세요.';
  return '';
}
function sectionBPropertyInformation(id) {
  const index=UIState.selected;
  const property=Game.board[index];
  const type={'05-03':3,'05-04':1,'05-05':2}[id];
  if (property?.owner!==1 || property.type!==type) return '';
  const economy=operatingEconomy(Game.board);
  const residential=Game.board.findIndex(tile=>tile.type===3);
  const applied=Game.currentTurn.report.operatingEntries.find(entry=>entry.property===index)?.delta ?? 0;
  if (type===3) return `입주민 ${economy[index].residents}명 / 최대 ${Config.economy.residential.capacity}명`;
  if (type===2) return `주거 입주민 ${economy[residential].residents}명 · 유효 수요 ${economy[index].demand}명 / 수용 ${Config.economy.commercial.capacity}명 · 이번 턴 지급 ${applied} G · 현재 기준 예상 ${economy[index].amount} G`;
  if (!UIState.influence || residential<0) return '';
  const boardWithoutOffice=Game.board.map((tile,i)=>i===index?{owner:0}:tile);
  const added=economy[residential].residents-operatingEconomy(boardWithoutOffice)[residential].residents;
  return `${residential+1}번 주거용 · 거리 영향 ${distanceImpact(index,residential)*100}% · 입주민 ${added}명 증가. 유효 영향력이 기존 주거 입주민 수에 반영되며 매 턴 누적되지 않습니다.`;
}
function remodelMetric(property) {
  const level=property.level ?? 0;
  const rules=Config.economy;
  if (property.type===1) return `거리 보정 전 입주민 효과 ${rules.office.residents+level*rules.office.boost}명`;
  const rule=property.type===2 ? rules.commercial : rules.residential;
  return `인원당 수익 ${rule.rate+level*rule.boost} G`;
}
function recordRemodelEffect() {
  const {index,before,turn}=lesson.remodel;
  if (Game.turn<=turn) return;
  const property=Game.board[index];
  const economy=operatingEconomy(Game.board);
  const baseline=operatingEconomy(Game.board.map((tile,i)=>i===index?{...tile,level:before.level ?? 0}:tile));
  const target=property.type===1 ? Game.board.findIndex(tile=>tile.type===3) : index;
  const metric=property.type===1?'residents':'raw';
  const actual=economy[target][metric];
  const original=baseline[target][metric];
  const report=Game.currentTurn.report;
  const payout=report.operatingEntries.find(entry=>entry.property===target);
  if (actual<=original || payout?.delta!==economy[target].amount ||
      !Game.journal.some(entry=>entry.id===payout.id)) return;
  const label=metric==='residents'?'입주민':'관리 보정 전 수익';
  const unit=metric==='residents'?'명':' G';
  lesson.effect={text:`${index+1}번 강화 · 같은 거리·관리 조건의 강화 전 기준 ${label} ${original}${unit} → 실제 ${actual}${unit} · ${target+1}번 장부 #${payout.id} 운영 수익 ${payout.delta} G`};
}
let lessonSaveFailed=false;
function saveLesson() {
  if (!lesson) return true;
  try {
    Tutorial.save(lesson,Game,UIState.selected);
    lessonSaveFailed=false;
    document.querySelector('#tutorialSaveStatus').textContent='';
    return true;
  } catch (error) {
    lessonSaveFailed=true;
    document.querySelector('#tutorialSaveStatus').textContent='학습 저장 실패 · '+error.message;
    return false;
  }
}
function progressLesson(event,data) {
  if (!lesson || !Tutorial.advance(lesson,event,Game,UIState.selected,data)) return false;
  saveLesson();
  return true;
}
const lessonDeedTypes={'read-land':undefined,'read-building':0,'read-management':0,'05-03':3,'05-04':1,'05-05':2};

function lessonDeed(step) {
  if (!step?.information) return null;
  const type=lessonDeedTypes[step.id] ?? lessonDeedTypes[step.event];
  const index=step.chapter==='CH05'
    ? Game.board.findIndex(property=>property.owner===1 && property.type===type)
    : Tutorial.center;
  const property=Game.board[index];
  const deed=document.querySelector(step.information);
  const shown=UIState.selected===index && property?.owner===1 && property.type===type &&
    deed.dataset.property===String(index) && deed.getClientRects().length>0;
  return {index,shown,deed};
}

function lessonConfirmation(step) {
  if (!step || lessonSaveFailed) return false;
  return Boolean(lesson.result || step.type==='TA-1' || step.type==='TA-2' && step.event==='read');
}

function lessonConfirmationReady(step,deed) {
  return lessonConfirmation(step) && Game.actor===1 && canAct(Game) && !UIState.review &&
    !['invest','ledger'].includes(UIState.system) &&
    (!deed || deed.shown) &&
    (step.event!=='report' || sawLesson('income','investment')) &&
    (step.event!=='read-concept' || sawLesson('concept')) &&
    (step.event!=='read-invest' || sawLesson('iv2')) &&
    (step.event!=='read-payment' || Boolean(lessonPayment())) && sectionBReadReady(step);
}

function renderLesson() {
  if (!lesson) return;
  const step=lessonStep();
  const panel=document.querySelector('#tutorialPanel');
  const sequence=Tutorial.chapterSteps(lesson.chapter);
  const number=step ? sequence.indexOf(step)+1 : sequence.length;
  const complete=!step && !lessonSaveFailed;
  const details=panel.querySelector('details');
  if (panel.dataset.step!==step?.id || lesson.result) {
    details.open=Boolean(lesson.result || (['02-03','03-01','03-03','03-06'].includes(step?.id) || Tutorial.isB(lesson)));
    panel.dataset.step=step?.id ?? '';
  }
  const nextChapter=Tutorial.chapters[Tutorial.chapters.indexOf(lesson.chapter)+1];
  document.querySelector('#tutorialContinue').hidden=!complete || !nextChapter;
  document.querySelector('#tutorialContinue').textContent=nextChapter ? nextChapter+' 이어서 시작' : '';
  document.querySelector('#tutorialTotal').textContent=Tutorial.progressCount(lesson)+' / 54단계';
  document.querySelector('#tutorialRetrySave').hidden=!lessonSaveFailed;
  document.querySelector('#tutorialConcept').textContent=Tutorial.isB(lesson) && lesson.result?'결과 상세':'개념 설명';
  panel.hidden=false;
  document.querySelector('#tutorialProgress').textContent=`${lesson.chapter} · ${number}/${sequence.length}${step?' · '+step.id:''}`;
  document.querySelector('#tutorialSegments').replaceChildren(...sequence.map((part,index)=>{
    const segment=document.createElement('li');
    const complete=!lessonSaveFailed && (!step || index+1<number);
    segment.dataset.state=complete?'complete':part===step?'current':'pending';
    segment.setAttribute('aria-label',part.id+' '+part.goal+' · '+(complete?'완료':part===step?'진행 중':'대기'));
    if (part===step) segment.setAttribute('aria-current','step');
    segment.textContent=complete?'✓':String(index+1);
    return segment;
  }));
  document.querySelector('#tutorialHeading').textContent=step?.goal ?? (lessonSaveFailed?'저장 확인 필요':lesson.chapter+' 학습 완료');
  const deed=lessonDeed(step);
  const instruction=deed && !deed.shown && deed.index>=0
    ? `게임판에서 ${deed.index+1}번 부동산 타일을 선택하세요. 증서가 표시되면 내용을 확인하고 다음 단계로 진행하세요.`
    : step?.event==='report' && sawLesson('income','investment')
      ? '운영 수익과 투자금 탭을 확인했습니다. 확인 및 다음 단계를 눌러 진행하세요.'
      : step?.instruction;
  document.querySelector('#tutorialInstruction').textContent=instruction ?? (lessonSaveFailed?'저장을 다시 시도하세요.':({
    CH01:'토지 매입과 일반 건물 건설을 완료했습니다. 이어서 건물 운영과 관리를 배웁니다.',
    CH02:'운영 수익, 관리 등급 저하, 유지보수 복구를 확인했습니다.',
    CH03:'투자 평가서와 회계 장부를 확인했습니다. A구간 완료 · 전체 54단계 중 22단계.',
    CH04:'추가 토지 매입·건설, 토지 매각, 복수 건물 유지보수를 완료했습니다.',
    CH05:'세 가지 특수 용도와 리모델링 효과를 확인했습니다. B구간 완료 · 전체 54단계 중 39단계 · CH06 준비 중.'
  })[lesson.chapter]);
  document.querySelector('#tutorialDetail').textContent=step ? lessonDetail(step) : '';
  const next=document.querySelector('#tutorialNext');
  next.hidden=!lessonConfirmation(step);
  next.textContent=lesson.result?'결과 확인':'확인 및 다음 단계';
  next.disabled=!lessonConfirmationReady(step,deed);
  for (const element of document.querySelectorAll('[data-lesson-target]')) delete element.dataset.lessonTarget;
  const target=deed
    ? deed.shown ? (step.id==='05-04' && !UIState.influence ? deed.deed.querySelector('#showInfluence') : deed.deed)
      : document.querySelector(`[data-tile="${deed.index}"]`)
    : document.querySelector(lesson.result?'#tutorialNext':step?.target ?? '#tutorialLeave');
  target?.setAttribute('data-lesson-target','');
  const connector=document.querySelector('#tutorialTarget');
  connector.hidden=!step || !target?.matches('button:not(:disabled),[role="button"][tabindex="0"]') ||
    target.closest('#tutorialPanel')!==null || target.getClientRects().length===0 ||
    target.getAttribute('aria-disabled')==='true';
  if (!connector.hidden) {
    const name=target.getAttribute('aria-label') ?? target.querySelector('h2')?.textContent ?? target.textContent;
    document.querySelector('#tutorialTargetLabel').textContent=name.trim()+' 위치 보기';
  }
}
function sectionBReadReady(step) {
  switch (step?.id) {
    case '04-08': return sawLesson('management-result');
    case '05-01': return sawLesson('concept');
    case '05-03': case '05-04': case '05-05': return Boolean(sectionBPropertyInformation(step.id));
    case '05-06': return Object.keys(distanceExamples).every(key=>sawLesson(key));
    case '05-08': return developer(Game).work===0;
    default: return true;
  }
}
const distanceExamples={
  adjacent:[1,4,'상하좌우 인접'], diagonal:[0,4,'대각선 인접'],
  straight:[0,2,'직선 두 칸'], corner:[0,8,'대각선 두 칸'], offset:[0,5,'두 칸과 한 칸']
};

function renderLessonDistance() {
  const key=document.querySelector('#tutorialDistance select').value;
  if (!distanceExamples[key]) return;
  lesson.distance=key;
  const [from,to,label]=distanceExamples[key];
  const board=Array.from({length:9},()=>({owner:0}));
  board[from]={type:1,status:'A',owner:1};
  board[to]={type:3,status:'A',owner:1};
  const increase=operatingEconomy(board)[to].residents-Config.economy.residential.residents;
  document.querySelector('#tutorialDistance output').textContent=
    `${label} · ${from+1}번 업무 → ${to+1}번 주거 · 영향 ${distanceImpact(from,to)*100}% · 입주민 +${increase}명`;
  visitLesson(key);
  renderLesson();
}
function executePropertyAction(index, action, type) {
  const restriction=lessonActionError(index,action,type);
  if (restriction) return {ok:false,error:restriction};
  const cashBefore=developer(Game).cash;
  const before={...Game.board[index]};
  const result=action==='maintain'?maintainBatch(Game,[index]):act(Game,index,action,type);
  if (result.ok) {
    if (!progressLesson(action,{result,cashBefore,index,type,before})) saveLesson();
    persistGame();
  }
  return result;
}
const gp7Actions=['buy','build','maintain','convert','remodel'];
function clearPropertyResult(index) {
  if (UIState.propertyResult?.index===index) {
    UIState.propertyResult=null;
    if (UIState.selected===index) renderDeed();
  }
}
function recordPropertyResult(index,action,result,journalStart) {
  if (lesson) return;
  if (!result.ok) {
    clearPropertyResult(index);
    return;
  }
  const listing=action==='list' || action==='unlist';
  const sale=action==='sell';
  if (Game.result || (!sale && !listing && !gp7Actions.includes(action))) return;
  const property=Game.board[index];
  const receipts=sale && Number.isInteger(journalStart)
    ? Game.journal.slice(journalStart).filter(entry=>entry.category==='sale_proceeds' &&
      entry.property===index && entry.actor===1) : [];
  const proceeds=receipts.length===1 && Number.isSafeInteger(receipts[0].delta)
    ? ` · 매각대금 ${receipts[0].delta} G` : '';
  const outcome=action==='list'?`매물가 ${property.sale.price} G`
    : action==='unlist'?'매물 등록 해제'
    : sale?`미소유 토지${proceeds}`
    : action==='buy'?'토지 소유권 취득'
    : action==='remodel'?`리모델링 ${property.level}단계 · 관리 ${property.status}`
    : `${names[property.type]} 건물 · 관리 ${property.status}`;
  UIState.propertyResult={index,turn:Game.currentTurn,
    text:`${index+1}번 · ${ACTION_NAMES[action]} 완료 · ${outcome}${listing || sale?'':` · 지출 ${result.cost} G`}`};
}
function focusAfterKeyboard(event, target) {
  if (event.detail===0 || event.type==='cancel') target?.focus({preventScroll:true});
}
function canPlayerAct() {
  return Game.actor === 1 && canAct(Game) && !UIState.review && !reportLink && !temporaryBoard;
}
function canPlayerPlan() {
  return canPlayerAct() && !Game.currentTurn.planUsed && (!lesson || lessonStep()?.allowed.some(action=>menuActions.plan.includes(action)));
}
const dialog = document.querySelector('#notice');
document.querySelector('#close').onclick = () => dialog.close();
window.__estateGameInit?.setStage('INIT-08');
const names=['일반','업무','상업','주거'];const owners=['미소유','플레이어','라이벌'];
function renderPlay(){
  const active=Game.actor;
  renderDeveloperCards();
  const activeTurn = Game.currentTurn;
  const allowed = canPlayerAct();
  document.querySelector('#turn').innerHTML = `<div>제 ${Game.turn}턴 · ${ACTOR_NAMES[active]} · ${Game.result?'게임 종료':activeTurn.status}</div>
    <div class="turnHint">구입 행동 ${activeTurn.planUsed?0:1}/1 · 작업 재화 ${developer(Game).work}/1</div>`;
  document.querySelector('#reopenReport').onclick = openReport;
  document.querySelector('#reopenReport').disabled = active !== 1 || Boolean(Game.result);
  for (const button of document.querySelectorAll('[data-system]')) button.disabled = !lessonSystem(button.dataset.system) || active !== 1 || Boolean(Game.result);
  const plan=document.querySelector('#plan');
  const planLimited=allowed && activeTurn.planUsed;
  plan.disabled=!canPlayerPlan() && !planLimited;
  plan.setAttribute('aria-disabled',String(!canPlayerPlan()));
  plan.innerHTML='구입'+(planLimited?' <small>이번 턴 구입 완료</small>':'');
  for (const action of ['manage', 'endTurn']) {
    const button=document.querySelector('#'+action);
    const tutorialLimited=action==='endTurn'?!lessonAllows('turn'):Boolean(
      lesson && (!lessonStep()?.allowed.some(action=>menuActions.manage.includes(action)) || lesson.result));
    button.disabled=!allowed;
    button.setAttribute('aria-disabled',String(!allowed || tutorialLimited));
    const label=action==='endTurn'?'턴 종료':'관리';
    const reason=!allowed ? Game.result?'게임 종료':active!==1?'라이벌 턴':'보고서 확인'
      : tutorialLimited?'학습 제한':'';
    const content=label+(reason?` <small>${reason}</small>`:'');
    button.innerHTML=action==='manage'?content:`<span class="control-face">${content}</span>`;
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
 const managementOpen = UIState.system === 'status' || reviewMaintenanceAvailable();
 const targets = managementOpen ? managementTargets() : [];
 const selected=temporaryBoard ? temporaryBoard.selected : UIState.selected;
 const source=!temporaryBoard && UIState.influence ? Game.board[UIState.selected] : null;
 let out=boardFrame();Game.board.forEach((p,i)=>{
  let x=6+i%3*104,y=6+Math.floor(i/3)*104;
  if (lesson && !Tutorial.revealed(lesson,i)) {
    out+=`<g class="tutorial-covered" aria-hidden="true" transform="translate(${x} ${y})">${rect(0,0,100,100,4,'#8f806a')}${rect(6,6,88,88,3,'none','#b8aa90')}</g>`;
    return;
  }
  const selectable=temporaryBoard ? temporaryBoardEligible(i) : canPlayerAct() && lessonTile(i);
  out+=`<g class="tile ${lesson && Tutorial.isB(lesson) && !UIState.revealed?.includes(i)?'lesson-reveal':''}" role="button" tabindex="${selectable ? 0 : -1}" aria-disabled="${!selectable}" data-tile="${i}" aria-label="${i+1}번 ${owners[p.owner]} ${names[p.type]||'토지'}" aria-pressed="${selected===i}" transform="translate(${x} ${y})">${rect(0,0,100,100,4,'#9D805B')}${rect(1,2,98,98,4,'#BFA17A')}`;
  if(!temporaryBoard && Game.actor === 1 && !p.owner&&!check(Game,i,'buy'))out+=`<text x="50" y="58" text-anchor="middle" font-size="26" fill="#594A36">+</text>`;
  if(p.owner){
    out+=ownershipTile(p.owner);
    if(p.type!==undefined){
      out+=coin(50,50,31.25,p.type,p.level,p.status==='D');
      if(statusColors[p.status] && (p.status!=='A'||managementOpen&&p.owner===Game.actor)) out+=gradeSymbol(p.status);
      if(p.maintainedThisTurn) out+=maintenanceSymbol();
      if(p.sale) out+=listingSymbol();
    }
  }
  const effect=source && source.status!=='D' && p.status!=='D' &&
    (source.type===1&&p.type===3 || source.type===3&&p.type===2)
    ? distanceImpact(UIState.selected,i)*Config.economy.gradeImpact[source.status] : 0;
  if(effect>0) out+=rect(3,3,94,94,4,'none','#237A78',2.75)+rect(60,80,36,16,2,'#237A78')+
    `<text x="78" y="91.5" text-anchor="middle" font-size="10" font-weight="700" fill="white">${Math.round(effect*100)}%</text>`;
  if(Game.result?.lines?.some(line=>line.includes(i))) out+=rect(3,3,94,94,4,'none','#41634D',4);
  if(targets.includes(i))out+='<g class="management-target"><rect x="7" y="7" width="86" height="82" rx="2" fill="none" stroke="#41634D" stroke-width="2.5"/><rect x="75" y="72" width="17" height="17" rx="2" fill="#41634D"/><path d="M79 80L83 84L89 76" fill="none" stroke="white" stroke-width="2"/></g>';
  if (UIState.tradeHighlight===i && !Game.result) out+=rect(4,4,92,92,4,'none','#41634D',3);
  if(selected===i)out+=managementOpen?rect(1.5,1.5,97,97,4,'none','#E9C45F',3):rect(-1,-1,102,102,5,'none','#E9C45F',3);
  if (lesson) {
    out+=`<g class="lesson-tile-marker" aria-hidden="true">
      <rect x="10" y="10" width="80" height="80" rx="4"/>
      <path d="M45 16H55L50 22Z"/>
    </g>`;
  }
  out+=`<rect class="tile-focus" x="5" y="5" width="90" height="90" rx="4" fill="none"/>
    <rect class="hit" width="100" height="100" rx="4" fill="transparent" stroke="none"/></g>`
 });document.querySelector('#board').innerHTML=out;
 if (lesson) UIState.revealed=Game.board.flatMap((_,index)=>Tutorial.revealed(lesson,index)?[index]:[]);
 document.querySelectorAll('[data-tile]').forEach(tile=>{
   const index=Number(tile.dataset.tile);
   if (tile.getAttribute('aria-disabled')==='true') return;
   const select=()=>temporaryBoard ? selectTemporaryBoardProperty(index) : selectProperty(index);
   tile.onclick=select;
   tile.onkeydown=event=>{
     if (!['Enter',' '].includes(event.key)) return;
     event.preventDefault();
     select();
     if (temporaryBoard || !document.querySelector('dialog[open]')) {
       document.querySelector(`[data-tile="${index}"]`)?.focus({preventScroll:true});
     }
   };
 });
}
function deedOpenGroups(deed) {
  return new Set([...deed.querySelectorAll('.gp3-detail details')].flatMap((item,index)=>item.open?[index]:[]));
}
function renderDeed(restoredGroups){let i=UIState.selected,p=Game.board[i],el=document.querySelector('#deed');
  const scroll=el.scrollTop;
  const openGroups=restoredGroups ?? deedOpenGroups(el);
  el.classList.toggle('is-unselected',!p);
  if (!p) delete el.dataset.property;
  else {el.dataset.property=String(i);el.dataset.owner=String(p.owner);}
  if(!p){el.innerHTML='<h2>부동산 정보</h2><p>게임판에서 부동산을 선택하세요. · 관리·평가는 후속 기능이 포함됩니다.</p>';return}
  const economy=operatingEconomy(Game.board)[i];
  const {amount:currentRent,residents,demand}=economy;
  el.innerHTML=`<h2>부동산 증서 · ${i+1}번</h2><div class="line"><span>${owners[p.owner]} · ${names[p.type]||'미개발 토지'}</span><span>${p.status?'관리 '+p.status:'—'}</span></div><div class="line"><span>예상 운영수익 ${p.type===undefined?'적용 안 됨':p.status==='D'?'중단':currentRent+' G/턴'}</span><span>${!p.owner || lesson?'토지 가격 '+Config.economy.landPrices[i]+' G (임시)':p.type===undefined?'미개발':p.sale?'매물 '+p.sale.price+' G':p.maintainedThisTurn?'이번 턴 관리 완료':''}</span></div>`;
  el.innerHTML += p.type === 3 ? `<p>입주민 ${residents}명</p>` : p.type === 2 ? `<p>유효 수요 ${demand}</p>` : '';
  if (!lesson) {
    const propertyStatus=[
      p.maintainedThisTurn && p.sale ? '이번 턴 관리 완료' : '',
      p.level>0 ? '리모델링 '+p.level+'단계' : ''
    ].filter(Boolean);
    if (propertyStatus.length) el.insertAdjacentHTML('beforeend',`<p>${propertyStatus.join(' · ')}</p>`);
    el.querySelector('h2').insertAdjacentHTML('afterbegin','<small>PROPERTY DEED</small> ');
    el.querySelector('h2').insertAdjacentHTML('afterend',deedTileIllustration(p,'gp3-tile'));
    el.insertAdjacentHTML('beforeend',deedDetails(i,p,economy));
    el.querySelector('.gp3-expand').addEventListener('toggle',event=>{
      if (event.currentTarget.isConnected) UIState.deedExpanded=event.currentTarget.open;
    });
    el.querySelectorAll('.gp3-detail details').forEach((item,index)=>{if (openGroups.has(index)) item.open=true;});
    el.querySelectorAll('[data-deed-tab]').forEach(button=>button.onclick=event=>{
      UIState.deedTab=Number(button.dataset.deedTab);
      UIState.deedTarget=null;
      renderDeed();
      focusAfterKeyboard(event,el.querySelector(`[data-deed-tab="${UIState.deedTab}"]`));
    });
    el.querySelectorAll('[data-deed-preview]').forEach(button=>button.onclick=event=>{
      UIState.deedTarget=Number(button.dataset.deedPreview);
      renderDeed();
      focusAfterKeyboard(event,el.querySelector(`[data-deed-move="${UIState.deedTarget}"]`));
    });
    el.querySelectorAll('[data-deed-move]').forEach(button=>button.onclick=()=>selectProperty(Number(button.dataset.deedMove)));
    el.querySelector('[data-deed-action]')?.addEventListener('click',event=>{
      const action=event.currentTarget.dataset.deedAction;
      openPropertyAction(i,action,['unlist','purchase'].includes(action)?'GP-8':'GP-7');
    });
  }
  if (canPlayerAct() && UIState.system!=='status') {
    el.insertAdjacentHTML('beforeend','<button id="clearProperty">선택 해제</button>');
    document.querySelector('#clearProperty').onclick=event=>{
      UIState.restriction=null;UIState.selected=null;UIState.influence=false;UIState.action=null;UIState.actionTarget=null;UIState.quickAction=null;
      renderPlay();
      focusAfterKeyboard(event,document.querySelector(`[data-tile="${i}"]`));
    };
  }
  if ((p.type===1 || p.type===3) && canPlayerAct()) {
    el.insertAdjacentHTML('beforeend',`<button id="showInfluence" aria-pressed="${UIState.influence}">영향력 보기</button>`);
    document.querySelector('#showInfluence').onclick=event=>{
      UIState.influence=!UIState.influence;
      renderBoard();renderDeed();renderLesson();
      focusAfterKeyboard(event,document.querySelector('#showInfluence'));
    };
  }
  const outcome=UIState.propertyResult;
  if (!Game.result && outcome?.index===i && outcome.turn===Game.currentTurn) {
    const status=document.createElement('p');
    status.setAttribute('role','status');
    status.textContent=outcome.text;
    el.append(status);
  }
  el.scrollTop=scroll;
}
const menuActions = {
  plan:PURCHASE_ACTIONS,
  manage:['maintain','convert','remodel','sell','list','unlist']
};

let renderedRestriction=null;
function renderActionPanel() {
  const panel=document.querySelector('#actionPanel');
  const mode=UIState.action;
  panel.hidden=(!mode && !UIState.restriction) || !canPlayerAct();
  for (const id of ['plan','manage']) document.querySelector('#'+id).setAttribute('aria-expanded',String(!panel.hidden && mode===id));
  if (panel.hidden) return;
  const index=UIState.selected;
  const property=Game.board[index];
  const title=document.querySelector('#actionTitle');
  title.textContent=mode==='plan'?'구입':mode==='manage'?'관리':'행동 제한 안내';
  const options=property && (mode==='plan'?makePurchaseOptions(property):makeManagementOptions(property)).filter(({action})=>!lesson || lessonStep()?.allowed.includes(action));
  const pending=UIState.actionTarget;
  const restriction=UIState.restriction;
  const body=document.querySelector('#actionBody');
  const disclosure=body.querySelector('details.restriction-details');
  if (restriction && restriction===renderedRestriction && disclosure) restriction.expanded=disclosure.open;
  renderedRestriction=restriction;
  const type=restriction?.action==='convert'?restriction.type ?? availableConversion(restriction.index):undefined;
  const restrictionMarkup=restriction && restrictionExplanation(restriction,
    restriction.reasons ?? (restriction.batch ? batchRestrictions() : restriction.action==='구입' ? [{code:'RE-02',message:'이번 턴 구입 완료'}]
      : propertyActionRestrictions(restriction.index,restriction.action,type)),
    restriction.batch ? managementTargets().reduce((sum,index)=>sum+actionCost(index,'maintain',Game),0)
      : restriction.action==='purchase' && !Game.board[restriction.index]?.sale ? null
      : Number.isInteger(restriction.index) ? actionCost(restriction.index,restriction.action,Game,type) : null);

  const error=pending && property ? restrictionSummary(propertyActionReasons(index,pending)) : '';
  const actions=menuActions[mode] ?? [];
  const targetOptions=property ? '' : actions.filter(action=>!lesson || lessonStep()?.allowed.includes(action)).map(action=>
    `<button type="button" data-select-action="${action}" aria-pressed="${pending===action}">${ACTION_NAMES[action]}</button>`).join('');
  const visibleOptions=pending && !lesson ? options?.filter(option=>option.action===pending) : options;
  if (!lesson && UIState.actionCard!==false && !visibleOptions?.some(option=>option.action===UIState.actionCard)) {
    UIState.actionCard=visibleOptions?.find(option=>option.action===pending)?.action ?? visibleOptions?.[0]?.action;
  }
  const selectedOptions=visibleOptions?.length
    ? `<div aria-label="${index+1}번 부동산 행동">${visibleOptions.map(option=>lesson?propertyActionButton(index,option):propertyActionCard(index,option)).join('')}</div>`
    : '';
  body.innerHTML=`
    ${restrictionMarkup ?? ''}
    ${targetOptions? `<div class="action-choices" role="group" aria-label="대상 선택 전 행동">${targetOptions}</div>` : ''}
    ${pending ? `<p role="status">${ACTION_NAMES[pending]}: ${property && !lesson
      ? `${index+1}번 부동산 선택${error?' · '+error:''}`
      : `게임판에서 대상을 선택하세요.${error?' '+error:''}`}</p>`
      : !property ? '<p role="status">행동을 먼저 고르거나 게임판에서 부동산을 선택하세요.</p>' : ''}
    ${pending ? '<button type="button" data-cancel-target>대상 선택 취소</button>' : ''}
    ${!pending || !lesson ? selectedOptions : ''}
    ${mode==='manage'?'<button type="button" data-open-management>관리 현황표</button>':''}`;
}

function makePurchaseOptions(property) {
  if (!property.owner) return [{action:'buy'}];
  if (property.owner===Game.actor && property.type===undefined) return [{action:'build'}];
  if (property.owner!==Game.actor && property.type!==undefined && property.sale) return [{action:'purchase'}];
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
  return [1,2,3].find(type=>!lessonActionError(index,'convert',type) && !check(Game,index,'convert',type)) ?? 3;
}
function propertyActionRestrictions(index,action,type) {
  const restrictions=actionRestrictions(Game,index,action,type,1);
  const tutorialError=lessonActionError(index,action,type);
  if (tutorialError) restrictions.push({code:'RE-10',priority:1,message:tutorialError});
  return restrictions.sort((a,b)=>a.priority-b.priority);
}
function propertyActionError(index,action) {
  return propertyActionReasons(index,action)[0]?.message ?? '';
}
function propertyActionReasons(index,action) {
  return propertyActionRestrictions(index,action,action==='convert'?availableConversion(index):undefined);
}
function restrictionSummary(reasons) {
  const message=reasons[0]?.message ?? '';
  return !lesson && reasons.length>1 ? `${message} · 외 ${reasons.length-1}건` : message;
}
function restrictionExplanation({action,index,batch,expanded},reasons,cost) {
  if (!reasons.length) return '';
  const representative=reasons[0];
  const guidance={
    'RE-01':'필요 금액 이상을 확보하면 실행할 수 있습니다.',
    'RE-02':'구입 행동이나 작업 재화는 다음 자기 턴에 다시 사용할 수 있습니다.',
    'RE-05':'이번 턴에 관리하지 않은 건물을 선택하세요.',
    'RE-06':'강화 가능한 다른 건물을 선택하세요.',
    'RE-07':'매물 또는 이번 턴의 거래 상태를 확인하세요.',
    'RE-08':'자기 턴에 시작 보고서를 확인한 뒤 진행하세요.',
    'RE-09':'새 게임에서 다시 진행하세요.',
    'RE-10':'현재 학습 단계의 안내에 따라 진행하세요.',
    'RE-11':'게임판이나 현황표에서 대상을 선택하세요.'
  };
  const cash=developer(Game,1).cash;
  const title=`${ACTION_NAMES[action] ?? action} · 현재 실행 불가`;
  const comparison=Number.isFinite(cost)&&cost>0
    ? `<p>필요 비용 ${cost} G · 보유 현금 ${cash} G${cost>cash?' · 부족 '+(cost-cash)+' G':''}</p>` : '';
  const defaultGuidance='이 행동에 필요한 소유권과 부동산 상태를 확인하세요.';
  if (!lesson && Number.isInteger(index) && !batch && action!=='purchase') {
    return `<details class="restriction-details" ${expanded===false?'':'open'}>
      <summary>${title} · ${restrictionSummary(reasons)}</summary>
      <ul>${reasons.map(reason=>`<li data-reason-code="${reason.code}">${reason.message}
        <p>${guidance[reason.code] ?? defaultGuidance}</p></li>`).join('')}</ul>
      ${comparison}</details>`;
  }
  return `<div class="restriction-details" role="status"><strong>${title}</strong>
    <ul>${reasons.map(reason=>`<li data-reason-code="${reason.code}">${reason.message}</li>`).join('')}</ul>
    <p>${guidance[representative.code] ?? defaultGuidance}</p>
    ${comparison}</div>`;
}
function explainPropertyAction(index,action) {
  if (!lesson) clearPropertyResult(index);
  UIState.restriction={index,action};
  UIState.action=PURCHASE_ACTIONS.includes(action)?'plan':'manage';
  if (UIState.system) closeDrawer();
  renderActionPanel();
  document.querySelector('#actionPanel').scrollIntoView({block:'nearest'});
}
function propertyActionButton(index,{action,type=action==='convert'?availableConversion(index):undefined},reasonInDetails) {
  const error=restrictionSummary(propertyActionRestrictions(index,action,type));
  const cost=actionCost(index,action,Game,type);
  const label=ACTION_NAMES[action];
  const suffix=action==='convert'?'용도별 비용 확인':cost?cost+' G':'';
  const button=`<button class="propertyAction" data-property-action="${action}" data-property-index="${index}" ${type===undefined?'':`data-property-type="${type}"`} ${error?'aria-disabled="true"':''}>${label}${suffix?' · '+suffix:''}</button>`;
  return error && !reasonInDetails ? `<span class="action-with-reason"><span class="action-reason">${error}</span>${button}</span>` : button;
}
function propertyActionCard(index,option) {
  const {action}=option;
  const pending=currentQuickAction();
  const type=action==='convert'
    ? (pending?.action===action && pending.index===index ? pending.type : availableConversion(index))
    : undefined;
  const reasons=propertyActionRestrictions(index,action,type);
  const [label,price]=actionQuote(index,action,type);
  const expanded=UIState.actionCard===action;
  return `<section class="gp7-action-card" data-restricted="${Boolean(reasons.length)}">
    <button type="button" class="gp7-card-toggle" data-action-card="${action}"
      aria-expanded="${expanded}" aria-controls="gp7-detail-${action}">
      ${actionIcon(action)}<span class="gp7-action-name">${ACTION_NAMES[action]}</span>
      <span>${price===null?'':label+' '+price+' G'}</span>
      ${reasons.length
        ? (expanded?'<span>실행 제한</span>':`<span class="action-reason">${restrictionSummary(reasons)}</span>`)
        : '<span class="gp7-available">실행 가능</span>'}
    </button>
    <div id="gp7-detail-${action}" ${expanded?'':'hidden'}>
      ${expanded?`<p>${index+1}번 부동산 · ${reasons.length?'실행 조건 미충족':'실행 조건 충족'}</p>
      ${actionAnalysis(index,action,type)}`:''}
      ${propertyActionButton(index,{action,type},!expanded)}
    </div>
  </section>`;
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
  quick.toggleAttribute('data-r4',!lesson);
  quick.inert=Boolean(UIState.system && (isDesktopView() || UIState.quickAction));
  if (UIState.system && UIState.quickAction) return;
  const pending=currentQuickAction();
  if (!pending) {
    UIState.quickAction=null;
    quick.innerHTML=quickActionOptions().map(({action})=>{
      const blocked=PURCHASE_ACTIONS.includes(action) && !canPlayerPlan();
      const reason=restrictionSummary(propertyActionReasons(UIState.selected,action));
      const unavailable=blocked || (!lesson && Boolean(reason));
      const button=`<button type="button" data-quick-action="${action}" ${lesson?'':'data-gp7-quick'} ${unavailable?'aria-disabled="true"':''} ${blocked?'aria-describedby="quickActionReason"':''}><span class="control-face">${lesson?ACTION_NAMES[action]:`${actionIcon(action)}<span class="gp7-action-name">${ACTION_NAMES[action]}</span>`}${reason && !blocked?` <small>${reason}</small>`:''}</span></button>`;
      return blocked ? `<span class="action-with-reason"><span id="quickActionReason" class="action-reason" role="status">${reason}</span>${button}</span>` : button;
    }).join('');
    if (!lesson && !quick.firstElementChild) {
      quick.innerHTML='<p class="turnHint">현재 가능한 빠른 행동이 없습니다.</p>';
    }
    return;
  }
  const {index,action,type}=pending;
  const property=Game.board[index];
  const reasons=propertyActionRestrictions(index,action,type);
  const reason=restrictionSummary(reasons);
  const amount=action==='purchase' && !property.sale ? null : actionCost(index,action,Game,type);
  const price=Number.isFinite(amount)?amount:null;
  const cash=developer(Game).cash;
  const after=price===null ? '—' : cash-price;
  const comparison=!lesson && gp7Actions.includes(action) && price!==null
    ? `현재 자본 ${cash} G · ` : '';
  quick.innerHTML=`<fieldset><legend>${index+1}번 부동산 · ${ACTION_NAMES[action]}</legend>
    ${action==='convert'?`<label>전환 용도 <select data-quick-type>
      ${[3,2,1].map(option=>`<option value="${option}" ${type===option?'selected':''}>${names[option]}용</option>`).join('')}
    </select></label>`:''}
    <p>${action==='purchase'?'거래대금':'비용'} ${price===null?'—':price+' G'} · ${comparison}예상 자본 ${after==='—'?'—':after+' G'}${comparison?` · 예상 증감 ${fmt(-price)}`:''}</p>
     ${reason?`<p class="action-reason" role="status">${reason}</p>`:''}
    <div class="quick-controls">
      <button type="button" data-quick-confirm ${reason?'disabled':''}><span class="control-face">${!lesson && gp7Actions.includes(action) && price!==null ? `${ACTION_NAMES[action]} · ${price} G` : '확정'}</span></button>
      <button type="button" data-quick-cancel><span class="control-face">취소</span></button>
      ${!lesson?`<button type="button" data-quick-details><span class="control-face">행동 상세</span></button>`:''}
    </div>
  </fieldset>`;
}

const quickActions=document.querySelector('#quickActions');
quickActions.addEventListener('change',event=>{
  const pending=currentQuickAction();
  if (!pending || pending.action!=='convert' || !event.target.matches('[data-quick-type]')) return;
  const hadFocus=document.activeElement===event.target;
  pending.type=Number(event.target.value);
  if (UIState.restriction) {
    UIState.restriction.type=pending.type;
  }
  if (UIState.restriction || UIState.actionCard==='convert') renderActionPanel();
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
    // A blocked action may still reveal its existing reason and cost. Only a
    // spent purchase uses the general restriction panel instead of inline details.
    if (PURCHASE_ACTIONS.includes(action) && !canPlayerPlan()) return explainPropertyAction(index,action);
    UIState.restriction=null;
    const type=action==='convert'?availableConversion(index):undefined;
    UIState.quickAction={turn:Game.currentTurn,index,action,type};
    if (propertyActionRestrictions(index,action,type).length) {
      if (!lesson) clearPropertyResult(index);
      UIState.restriction={index,action,type};
      UIState.action=PURCHASE_ACTIONS.includes(action)?'plan':'manage';
      renderActionPanel();
    }
    renderQuickActions();
    focusAfterKeyboard(event,quickActions.querySelector('[data-quick-type], [data-quick-confirm]:enabled') ??
      quickActions.querySelector('[data-quick-cancel]'));
    return;
  }
  const pending=currentQuickAction();
  if (!pending) return;
  const {index,action,type}=pending;
  if (button.hasAttribute('data-quick-details')) {
    UIState.action=PURCHASE_ACTIONS.includes(action)?'plan':'manage';
    UIState.actionCard=action;
    if (UIState.actionTarget!==action) UIState.actionTarget=null;
    renderActionPanel();
    const card=document.querySelector(`[data-action-card="${action}"]`);
    card?.scrollIntoView({block:'nearest'});
    focusAfterKeyboard(event,card);
    return;
  }
  if (button.hasAttribute('data-quick-confirm')) {
    if (!lesson && action==='purchase') {
      UIState.quickAction=null;
      return openTradeDetail(index,action);
    }
    if (lessonActionError(index,action,type) || check(Game,index,action,type,1)) {
      if (!lesson) clearPropertyResult(index);
      UIState.restriction={index,action,type};
      UIState.action=PURCHASE_ACTIONS.includes(action)?'plan':'manage';
      renderActionPanel();
      renderQuickActions();
      focusAfterKeyboard(event,quickActions.querySelector('[data-quick-cancel]'));
      return;
    }
    // Clear the pending action before calling the shared executor.
    UIState.quickAction=null;
    UIState.actionTarget=null;
    const result=executePropertyAction(index,action,type);
    recordPropertyResult(index,action,result);
    if (!result.ok) showNotice('행동 불가',result.error);
    renderPlay();
  } else if (button.hasAttribute('data-quick-cancel')) {
    UIState.quickAction=null;
    UIState.restriction=null;
    renderActionPanel();
    renderQuickActions();
  }
  focusAfterKeyboard(event,quickActions.querySelector(`[data-quick-action="${action}"]:enabled`) ??
    document.querySelector(`[data-tile="${index}"]`));
});
const propertyConfirm=document.querySelector('#propertyConfirm');
const confirmProperty=document.querySelector('#confirmProperty');
let proposedAction=null;
function openPropertyAction(index,action,documentName,type=action==='convert'?availableConversion(index):undefined) {
  if (!canPlayerAct() || propertyConfirm.open || managementConfirm.open) return;
  if (!lesson && ['purchase','unlist'].includes(action)) return openTradeDetail(index,action);
  const error=lessonActionError(index,action,type) || check(Game,index,action,type);
  if (error) return explainPropertyAction(index,action);
  UIState.restriction=null;
  if (UIState.actionTarget && (lesson || !gp7Actions.includes(action))) {
    UIState.actionTarget=null;
    renderActionPanel();
  }
  UIState.quickAction=null;
  renderQuickActions();
  if (action==='maintain') return openMaintenanceConfirmation([index]);
  proposedAction={index,action,turn:Game.currentTurn};
  document.querySelector('#propertyConfirmTitle').textContent=
    `${documentName ?? (['purchase','list','unlist','sell'].includes(action)?'GP-8':'GP-7')} · ${ACTION_NAMES[action]}`;
  document.querySelector('#conversionType').hidden=action!=='convert';
  if (action==='convert') document.querySelector('#conversionChoice').value=type;
  updatePropertyConfirmation();
  propertyConfirm.showModal();
}
function updatePropertyConfirmation() {
  const {index,action}=proposedAction;
  const type=Number(document.querySelector('#conversionChoice').value);
  const error=lessonActionError(index,action,type) || check(Game,index,action,type);
  const property=Game.board[index];
  const gp7=!lesson && gp7Actions.includes(action);
  const amount=error && !gp7?0:actionCost(index,action,Game,type);
  const saleProceeds=action==='sell'?actionQuote(index,action)[1]:null;
  const detail=action==='sell'?`시스템 매각대금 ${saleProceeds} G`
    :action==='list'?`등록 가격 ${listingPrice(property)} G · 등록 중 운영 유지`
    :!lesson && action==='unlist'?'매물 등록 해제'
    :action==='purchase'?`거래대금 ${amount} G · 토지와 건물 함께 이전`
    :`비용 ${amount} G`;
  document.querySelector('#propertyConfirmText').textContent=`${index+1}번 부동산 · ${error && gp7 && Number.isFinite(amount) ? error+' · '+detail : error || detail}`;
  confirmProperty.textContent=gp7 && Number.isFinite(amount)?`${ACTION_NAMES[action]} · ${amount} G`
    :!lesson && action==='sell' && Number.isFinite(saleProceeds)?`${ACTION_NAMES[action]} · ${saleProceeds} G`
    :!lesson && ['sell','list','unlist'].includes(action)?ACTION_NAMES[action]:'확정';
  confirmProperty.disabled=Boolean(error);
}
document.querySelector('#conversionChoice').onchange=updatePropertyConfirmation;
document.querySelector('#cancelProperty').onclick=()=>propertyConfirm.close();
propertyConfirm.addEventListener('close',()=>{if (!propertyConfirm.open) proposedAction=null;});
confirmProperty.onclick=()=>{
  if (!propertyConfirm.open || !proposedAction || proposedAction.turn!==Game.currentTurn || !canPlayerAct()) return;
  const {index,action}=proposedAction;
  proposedAction=null;
  propertyConfirm.close();
  const journalStart=Game.journal.length;
  const result=executePropertyAction(index,action,Number(document.querySelector('#conversionChoice').value));
  if (result.ok && gp7Actions.includes(action)) UIState.actionTarget=null;
  recordPropertyResult(index,action,result,journalStart);
  if (result.ok && UIState.system==='trade') closeDrawer();
  if (!result.ok) showNotice('행동 불가',result.error);
  renderPlay();
};
document.querySelector('#actionBody').addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button || !canPlayerAct()) return;
  if (button.dataset.actionCard) {
    UIState.actionCard=UIState.actionCard===button.dataset.actionCard?false:button.dataset.actionCard;
    renderActionPanel();
    focusAfterKeyboard(event,document.querySelector(`[data-action-card="${button.dataset.actionCard}"]`));
    return;
  }
  if (button.hasAttribute('data-open-management')) return openSystem('status',event);
  if (button.hasAttribute('data-select-action')) {
    UIState.restriction=null;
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
  if (button && !button.disabled && !button.closest('#drawer')) openPropertyAction(Number(button.dataset.propertyIndex),button.dataset.propertyAction,undefined,button.dataset.propertyType===undefined?undefined:Number(button.dataset.propertyType));
});
function renderLegacyTrade() {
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
  if (saveMode && saveSlot.status!=='ended') persistGame();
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
function periodOperating(turn,entries) {
  const complete=Array.isArray(turn?.entryIds) && turn.entryIds.length===entries.length
    && entries.every(entry=>Number.isSafeInteger(entry.delta));
  const recordedIncome=amountFor(entries,'operating_income');
  const egi=complete && turn.report?.operatingTotal===recordedIncome ? recordedIncome : null;
  const opex=complete ? -amountFor(entries,'maintenance_cost') : null;
  return {egi,opex,noi:egi===null||opex===null ? null : egi-opex};
}
function ledgerContent(i) {
  const game = Game;
  const owner = game.actor;
  const cash = cashSummary(game);
  const properties = game.board.map((property,index)=>({...property,index})).filter(p=>p.owner===owner);
  const buildings = properties.filter(p=>p.type!==undefined);
  const periods=game.turnRecords.filter(turn=>turn.actor===owner);
  const turn=periods.at(-1);
  const reportBuildings=turn?.report?.operatingBuildings;
  const paidBuildings=Array.isArray(reportBuildings) ? reportBuildings : [];
  const {egi,opex,noi}=periodOperating(turn,cash.entries);
  const actual=value=>Number.isFinite(value)?value+' G':'미산정';
  const journalComplete=Array.isArray(turn?.entryIds) &&
    turn.entryIds.length===cash.entries.length && cash.entries.every(entry=>Number.isSafeInteger(entry.delta));
  const currentCash=developer(game).cash;
  const cashChange=journalComplete && Number.isSafeInteger(cash.opening) && cash.closing===currentCash
    ? fmt(currentCash-cash.opening) : '미산정';
  const hasBasis=p=>Number.isFinite(p.landBasis) && (p.type===undefined || Number.isFinite(p.constructionBasis))
    && (p.upgradeBasis===undefined || Number.isFinite(p.upgradeBasis));
  const basis=items=>items.every(hasBasis) ? items.reduce((sum,p)=>sum+propertyBasis(p),0) : null;
  const propertyTotal=basis(properties);
  const bookAssets=propertyTotal===null ? null : currentCash+propertyTotal;
  const line=(label,value,style='')=>`<div class="line ${style==='sum'?style:''}"><span>${label}</span><b class="${style==='sum'?'':style}">${value}</b></div>`;
  const note=text=>`<p class="note">${text}</p>`;
  const metric=(label,value)=>`<div class="metric"><small>${label}</small><strong>${value}</strong></div>`;
  const record=entry=>`<div class="line" data-entry-id="${entry.id}"><span>${ENTRY_NAMES[entry.category]}${entry.property===null?'':' · '+(entry.property+1)+'번'}</span><b class="${entry.delta<0?'neg':'pos'}">${fmt(entry.delta)}</b></div>`;
  const operatingNote='실제 기준 · EGI는 지급 운영수익, OPEX는 유지보수 지출, NOI는 두 값의 차이입니다.';
  if (i===0) {
    const recent=periods.slice(-6).map(turn=>({turn:turn.turn,...periodOperating(turn,entriesFor(game,turn,owner))})).filter(entry=>entry.noi!==null);
    const highest=Math.max(0,...recent.map(entry=>Math.abs(entry.noi)));
    const trend=recent.map(({turn,noi:value})=>`<div><span>${value} G</span>
      <div class="noi-axis" aria-hidden="true"><i data-noi="${value}" class="${value<0?'negative':''}" style="height:${highest?Math.abs(value)/highest*50:0}%"></i></div>
      <span>제${turn}턴</span></div>`).join('');
    return `<div class="metrics">${metric('보유 현금',actual(currentCash))}${metric('장부 기준 총자산',actual(bookAssets))}${metric('턴당 NOI · 실제',actual(noi))}${metric('현금 증감',cashChange)}</div>
      <h3>NOI 추이</h3>${trend?`<div class="noi-plot">${trend}</div>`:note('기록 없음')}
      <h3>운영 현황</h3>${line('추정 순자산','미산정')}${line('운영 건물',buildings.filter(p=>p.status!=='D').length+'개')}${line('미개발 토지',(properties.length-buildings.length)+'개')}${line('이번 턴 실제 운영 수익',actual(egi))}${note(operatingNote)}`;
  }
  if (i===1) {
    const payoutComplete=Array.isArray(reportBuildings) && egi!==null &&
      paidBuildings.every(p=>Number.isSafeInteger(p.amount)) &&
      paidBuildings.reduce((sum,p)=>sum+p.amount,0)===egi;
    const operatingRows = new Map(paidBuildings.map(p=>[p.index,{...p,expense:0}]));
    for (const entry of cash.entries.filter(entry=>entry.category==='maintenance_cost')) {
      const row=operatingRows.get(entry.property) ??
        {index:entry.property,type:entry.buildingType,amount:payoutComplete?0:null,expense:0};
      row.expense-=entry.delta;
      operatingRows.set(row.index,row);
    }
    const details=[...operatingRows.values()].map(p=>{
      const expense=opex===null ? null : p.expense;
      const net=Number.isFinite(p.amount) && expense!==null ? p.amount-expense : null;
      return `<tr><td>${p.index+1}번 ${names[p.type]??'건물'}</td><td>${actual(p.amount)}</td><td>${actual(expense)}</td><td>${actual(net)}</td></tr>`;
    }).join('');
    const forecastIncome=income(game);
    const standardMaintenance=buildings.every(p=>Number.isFinite(Config.economy.maintenance[p.status]))
      ? buildings.reduce((sum,p)=>sum+Config.economy.maintenance[p.status],0) : null;
    const endIncome=!game.result && turn?.status==='자유 행동'
      ? calculateEvaluation(game).expectedIncome
      : turn?.evaluationId!=null ? turn.expectedIncomeAtEnd : null;
    return `<div class="section">건물별 실제 지급·유지보수</div><table><thead><tr><th>건물</th><th>EGI</th><th>OPEX</th><th>NOI</th></tr></thead>
      <tbody>${details||'<tr><td colspan="4">기록 없음</td></tr>'}<tr class="total"><td>합계</td><td>${actual(egi)}</td><td>${actual(opex)}</td><td>${actual(noi)}</td></tr></tbody></table>
      <h3>운영수익 합계</h3>${line('실제 지급 운영 수익',actual(egi),'sum')}${line('유효 총수입 (EGI) · 실제',actual(egi))}
      ${line('운영비용 (OPEX) · 실제',actual(opex))}${line('순영업소득 (NOI) · 실제',actual(noi))}
      ${note(operatingNote)}
      <h3>예상 · 실제 지급 및 지출과 별도</h3>
      ${line('다음 턴 예상 운영수익 · 현재 조건',actual(forecastIncome))}
      ${line('예상 유지비 · 전체 소유 건물 표준 1회',actual(standardMaintenance))}
      ${line('현재 조건 예상 NOI',actual(standardMaintenance===null?null:forecastIncome-standardMaintenance))}
      ${line('턴 종료 기준 예상 운영수익',actual(endIncome))}
      ${note('표준 유지비 예상은 현재 선택 대상의 실행 비용과 별도입니다.')}`;
  }
  if (i===2) {
    const incomeGroups=[['운영 수익','operating_income'],['투자금','initial_investment','investor_payment'],['토지 매각대금','sale_proceeds'],['건물 매각대금','property_sale']];
    const expenseGroups=[['토지 매입비','land_purchase'],['건설비','building_construction'],['유지보수비','maintenance_cost'],
      ['용도 전환비','conversion'],['리모델링비','remodel'],['부동산 인수비','property_purchase']];
    const categoryLines=(groups,sign)=>groups.map(([label,...keys])=>line(label,journalComplete?fmt(amountFor(cash.entries,...keys)):'미산정',sign<0?'neg':'pos')).join('');
    const other=(groups,incoming)=>cash.entries.filter(e=>(e.delta>=0)===incoming&&!groups.some(([, ...keys])=>keys.includes(e.category)))
      .reduce((total,e)=>total+Math.abs(e.delta),0);
    return line('기초 현금',actual(turn?.openingCash),'sum')+
      '<div class="section">수입</div>'+categoryLines(incomeGroups,1)+line('기타 수입',actual(journalComplete?other(incomeGroups,true):null))+
      '<div class="section">지출</div>'+categoryLines(expenseGroups,-1)+line('기타 지출',actual(journalComplete?other(expenseGroups,false):null))+
      line('순현금 증감',cashChange)+line('기말/현재 현금',actual(currentCash),'sum')+
      note('자기 턴 기준입니다. 그전에 발생한 상대 턴 거래는 기초 현금에 포함되며 통합 기록에서 확인할 수 있습니다.');
  }
  if (i===3) {
    const groups=[
      ['보유 현금',currentCash,'#739BAC'],
      ['미개발 토지 취득원가',basis(properties.filter(p=>p.type===undefined)),'#BDA984'],
      ['건물 및 부속 토지 원가',basis(buildings),'#729374']
    ];
    const basisBreakdown=[
      ['전체 토지 취득원가','landBasis'],
      ['건물 건설·인수 원가','constructionBasis'],
      ['용도 전환·리모델링 누적 원가','upgradeBasis']
    ];
    const share=amount=>bookAssets>0?amount/bookAssets*100:0;
    const composition=groups.filter(([,amount])=>bookAssets>0&&amount>0).map(([label,amount,color])=>`<span title="${label}" style="width:${share(amount)}%;background:${color}"></span>`).join('');
    return `${metric('장부 기준 총자산',actual(bookAssets))}<h3>자산 구성 · 현금 및 장부 원가</h3>
      ${composition?`<div class="assetbar" aria-hidden="true">${composition}</div>`:note(bookAssets===null?'미산정':'해당 없음')}
      ${groups.map(([label,amount,color])=>line(`<i class="swatch" style="background:${color}"></i>${label}`,actual(amount)+(bookAssets>0?' · '+share(amount).toFixed(1)+'%':''))).join('')}
      <h3>부동산 원가 명세</h3>${basisBreakdown.map(([label,key])=>
        line(label,actual(properties.every(property=>key==='constructionBasis' && property.type===undefined ||
          key==='upgradeBasis' && property[key]===undefined || Number.isFinite(property[key]))
          ? properties.reduce((sum,property)=>sum+(property[key] ?? 0),0) : null))).join('')}
      ${properties.map(p=>line(`${p.index+1}번 · ${names[p.type]||'미개발 토지'}`,actual(hasBasis(p)?propertyBasis(p):null))).join('')||note('보유 부동산 없음')}
      <h3>평가 및 순자산</h3>${line('부채','미도입')}${line('부동산 시장 평가액','미산정')}${line('공식 순자산','미산정','sum')}${note('공식 가치 및 순자산 산식은 미확정입니다. 장부 합계는 현금과 실제 취득·공사·강화원가입니다.')}`;
  }
  if (i===4) {
    const rate=(amount,basis)=>Number.isFinite(amount)&&Number.isFinite(basis)&&basis>0?amount/basis*100:null;
    const rateLabel=value=>value===null?'미산정':value.toFixed(1)+'%';
    const byType=names.map((name,type)=>{
      const group=paidBuildings.filter(p=>p.type===type);
      const value=group.length&&group.every(p=>Number.isFinite(p.amount)&&Number.isFinite(p.basis))
        ? rate(group.reduce((sum,p)=>sum+p.amount,0),group.reduce((sum,p)=>sum+p.basis,0)) : null;
      return line(name+' 건물',group.length?rateLabel(value):'기록 없음')+(value===null?'':chartTrack(value,100));
    }).join('');
    const recorded=periods.flatMap(turn=>turn.report?.operatingBuildings??[]).filter(p=>Number.isFinite(p.remodelIncome));
    const remodelCost=-amountFor(game.journal.filter(e=>e.actor===owner),'remodel');
    const increment=recorded.reduce((sum,p)=>sum+p.remodelIncome,0);
    const currentIncrement=paidBuildings.filter(p=>Number.isFinite(p.remodelIncome));
    return `<div class="section">건물별 수익률 · 잠정</div>
      ${paidBuildings.map(p=>line(`${p.index+1}번 ${names[p.type]}`,actual(p.amount)+' / '+actual(p.basis)+' · '+rateLabel(rate(p.amount,p.basis)))).join('')||note('기록 없음')}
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
        record(entry)+line('거래 후 잔액',actual(entry.balance))).join('')}`;
    }).join('')||note('기록 없음'));
}
function lessonDocumentRendered(system,index) {
  if (!lesson || UIState.review || UIState.system!==system || document.querySelector('#drawer').hidden) return;
  if (system==='invest' && Game.evaluations.some(entry=>entry.actor===1) && document.querySelector('[data-iv]')) {
    progressLesson('invest',{visible:true});
    if (lesson.step==='03-03' && index===2) visitLesson('iv2');
    lesson.iv=index;
  }
  if (system==='ledger' && Game.journal.some(entry=>entry.actor===1) && document.querySelector('[data-ac]')) {
    progressLesson('ledger',{visible:true});
    const entries=Game.journal.filter(entry=>entry.actor===1 && entry.property===Tutorial.center);
    if (lesson.step==='03-05' && index===5 && ['land_purchase','building_construction','maintenance_cost'].every(category=>
        entries.some(entry=>entry.category===category && document.querySelector(`#drawer [data-entry-id="${entry.id}"]`)))) {
      progressLesson('journal',{visible:true});
    }
    lesson.ac=index;
  }
  lesson.system=system;
  saveLesson();
  renderLesson();
  const message=lesson.step==='03-03' ? '학습 안내 · IV-2에서 예상 투자금과 실제 지급 내역을 확인하세요.'
    : lesson.step==='03-05' ? '학습 안내 · AC-5에서 중앙 부동산의 매입·건설·유지보수 기록을 확인하세요.'
    : lesson.step==='03-06' ? '학습 안내 · 거래 기록을 확인했습니다. 장부를 닫으면 학습을 이어갈 수 있습니다.' : '';
  if (message) {
    const hint=document.createElement('p');
    hint.className='lesson-document-hint';
    hint.textContent=message;
    document.querySelector('#drawer .paper h2').after(hint);
  }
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
  lessonDocumentRendered('ledger',index);
}
// Resolve payments from the saved report and its actual journal record.
function recordedInvestorPayment(report) {
  const details=report?.investmentDetails;
  if (report?.investment===null && details?.entryId===null && details.paidAt===null) return {amount:0};
  const id=details?.entryId ?? report?.investment?.id;
  const entry=id==null ? null : Game.journal.find(item=>item.id===id && item.actor===report.actor
    && item.turn===report.turn && ['initial_investment','investor_payment'].includes(item.category));
  return entry && Number.isSafeInteger(entry.delta) ? {amount:entry.delta,entry} : null;
}
function investorDocumentPaymentRows(report,line) {
  if (!report) return line('이번 턴 실제 지급','기록 없음');
  const details=report.investmentDetails;
  const payment=recordedInvestorPayment(report);
  const prior=details?.previousEvaluation;
  const currency=value=>Number.isFinite(value)?value+' G':'미산정';
  const basis=details?.basis==='test-fixed'?'기존 고정액 테스트'
    :details?.basis==='mvp'?'MVP 자산·수익·관리·재무·개발 평가 · 잠정':details?.basis ?? '해당 없음';
  return line('투자 구분',details?.kind ?? '미산정')+line('투자 기준',details?basis:'미산정')+
    line('이전 턴 평가',prior?`제${prior.turn}턴 · 등급 ${prior.grade ?? '미산정'}`:details?.previousEvaluation===null?'해당 없음':'기록 없음')+
    line('당시 예상 투자금',prior?currency(prior.expectedInvestment):details?.previousEvaluation===null?'해당 없음':'기록 없음')+
    line('턴 시작 시 예약액',currency(details?.reservedAmount))+
    line('이번 턴 실제 지급',currency(payment?.amount))+
    line('지급 시점',payment?.entry?`제${payment.entry.turn}턴 시작 · 장부 #${payment.entry.id}`:payment?'지급 없음':'미산정')+
    line('지급 전 자본',currency(details?.cashBeforeInvestment))+line('지급 후 자본',currency(report.cashAfterPayment));
}
function investmentRating(current,previous) {
  return `<div class="rating"><svg viewBox="0 0 150 150" role="img" aria-label="평가 등급 ${current?.grade ?? '해당 없음'}">
      <circle cx="75" cy="75" r="66" fill="#E5E9D9" stroke="#789277" stroke-width="1.5"/>
      <circle cx="75" cy="75" r="58" fill="none" stroke="#41634D"/>
      <text x="75" y="52" text-anchor="middle" font-size="10" letter-spacing="2" fill="#41634D">RATING</text>
      <text x="75" y="95" text-anchor="middle" font-size="24" font-weight="bold" fill="#344E3D">${current?.grade ?? '—'}</text>
      </svg><div class="muted">종합 평가 점수</div><div class="score">${current ? current.score ?? '미산정' : '평가 전'}</div><div class="muted">이전 평가 대비 ${previous && current ? Number.isFinite(current.change)?current.change+'점':'미산정' : '기록 없음'}</div></div>`;
}
function investmentContent(index) {
  const owner = Game.actor;
  const history = Game.evaluations.filter(entry=>entry.actor === owner);
  const preview = UIState.review?.evaluation;
  const current = preview ?? history.at(-1);
  const previous = history.at(preview ? -1 : -2);
  const developerState = developer(Game);
  const forecast=preview ?? (!Game.result && Game.currentTurn.status==='자유 행동' ? calculateEvaluation(Game) : null);
  const latest=history.at(-1);
  const settlements=new Map(Game.turnRecords.filter(turn=>turn.actor===owner && turn.report?.investmentDetails?.previousEvaluation)
    .map(turn=>[turn.report.investmentDetails.previousEvaluation.id,turn.report]));
  const report = Game.currentTurn.report;
  const amount = entry => entry ? Number.isFinite(entry.expectedInvestment)?entry.expectedInvestment+' G':'미산정' : '평가 전';
  const line = (label,value,tone='') => `<div class="line"><span>${label}</span><b class="${tone}">${value}</b></div>`;
  const note = html => `<div class="note">${html}</div>`;
  const forecastRows=()=>line('현재 상태 기반 예상 투자금 · MVP 잠정',forecast?amount(forecast):'해당 없음')+
    line('현재 상태 기반 예상 등급 · MVP 잠정',forecast?forecast.grade ?? '미산정':'해당 없음');
  if (index === 0) {
    return `${investmentRating(current,previous)}
      <div class="divider"></div>${line(preview?'턴 종료 검토 예상 투자금':'최근 확정 평가의 예상 투자금',amount(current),'positive')}
      ${!preview?forecastRows():line('최근 확정 평가의 예상 투자금',amount(latest))}
      ${line('예상 투자자 배분액','미도입')}
      ${note(`<b class="positive">INVESTOR'S COMMENT</b><p>${preview?'턴 종료 검토용 예상 평가 · MVP 잠정 기준':current?'제'+current.turn+'턴 확정 평가 · MVP 잠정 기준':'평가 전'}</p>${line('관리 지급 적용률',current?Number.isFinite(current.management)?Math.round(current.management*100)+'%':'미산정':'평가 전')}${line('현재 현금',developerState.cash+' G')}${line('보유 부동산',Game.board.filter(property=>property.owner===owner).length+'개')}`)}`;
  }
  if (index === 1) {
    if (!current) return note('평가 전');
    const axis = factorNames.map((_,i) => (i*72-90)*Math.PI/180);
    const cap=Config.economy.investment.cap;
    if (!current.factors || !factorNames.every(([key])=>Number.isFinite(current.factors[key]))) {
      return note('평가 항목 · 미산정');
    }
    const points=ratios=>axis.map((angle,i)=>`${130+80*ratios[i]*Math.cos(angle)},${108+80*ratios[i]*Math.sin(angle)}`).join(' ');
    const grid=[1,.75,.5,.25].map((ratio,i)=>`<polygon points="${points(axis.map(()=>ratio))}" fill="${i===0?'#EDF0E2':'none'}" stroke="#B7C0AE"/>`).join('');
    const scores=factorNames.map(([key])=>current.factors[key]);
    const ratios=scores.map(value=>cap>0?Math.min(1,Math.max(0,value/cap)):0);
    const positions = [[130,14],[223,72],[194,194],[66,194],[37,72]];
    return `<div class="muted">${preview?'턴 종료 검토용 예상 평가':'최근 확정 평가'} · MVP 잠정 기준</div><svg class="radar" viewBox="0 0 260 224" role="img" aria-label="정규화한 투자 평가 항목">${grid}
      <polygon data-factor-series points="${points(ratios)}" fill="#78927755" stroke="#41634D"/>
      ${factorNames.map(([,label],i)=>`<text x="${positions[i][0]}" y="${positions[i][1]}" text-anchor="middle" font-size="10" fill="#344E3D">${label}</text>`).join('')}</svg>
      <div class="divider"></div>${factorNames.map(([,label],i)=>line(`<small>IE-${i+1}</small>　${label}`,scores[i]+'점 · '+Math.round(ratios[i]*100)+'%')+chartTrack(scores[i],cap,5)).join('')}
      ${line('관리 지급 적용률',Number.isFinite(current.management)?Math.round(current.management*100)+'%':'미산정')}
      ${line('개발 활동',current.factors.development+'점')}${chartTrack(current.factors.development,cap,5)}
      ${note('막대와 오각형은 가중치 적용 후 항목 점수를 투자 상한으로 나눈 표시용 비율입니다. 100%에서 표시를 제한합니다.')}`;
  }
  if (index === 2) {
    const reserved = developerState.pendingEvaluationId !== null;
    const comparison = current && previous
      ? [current,previous].every(e=>Number.isFinite(e.expectedInvestment))
        ? fmt(current.expectedInvestment-previous.expectedInvestment) : '미산정'
      : '기록 없음';
    const maximum=Math.max(current?.expectedInvestment??0,previous?.expectedInvestment??0);
    const compare=(label,e)=>line(label,e?amount(e):'기록 없음','positive')+(Number.isFinite(e?.expectedInvestment)?chartTrack(e.expectedInvestment,maximum,13):'');
    return `<div class="muted">${preview?'턴 종료 검토 예상 투자금':'최근 확정 평가의 예상 투자금'} · MVP 잠정</div><div class="major positive">${amount(current)}</div>
      <div class="positive">이전 평가 대비 ${comparison}</div><div class="divider"></div>
      ${compare('이전 확정 평가',previous)}${compare(preview?'턴 종료 검토 예상 평가':'최근 확정 평가',current)}
      ${!preview?forecastRows():''}
      <div class="divider"></div><b>투자금 증가 요인</b><p class="muted">자산·운영 수익·관리·현금·개발 잠재력·활동 반영</p>
      ${note(`<div class="muted">지급 상태</div>${line('다음 자기 턴 예약액',reserved?Number.isFinite(developerState.pendingInvestment)?developerState.pendingInvestment+' G':'미산정':'예약 없음')}
      ${investorDocumentPaymentRows(report,line)}`)}`;
  }
  if (index === 3) {
    const distributions=Game.journal.filter(entry=>entry.actor===owner && entry.category==='distribution');
    const actual=-amountFor(distributions,'distribution');
    const maximum=Math.max(0,...distributions.map(entry=>Math.abs(entry.delta)));
    return `<div class="muted">예상 배분 대상 수익</div><div class="major">미도입</div>
      ${line('개발자 몫','미도입')}${line('투자자 몫','미도입')}
      <div class="divider"></div><b>투자 관련 현금 흐름</b>${line('예상 투자금',amount(current),'positive')}
      ${line('현재까지 실제 투자자 배분',distributions.length?actual+' G':'기록 없음')}
      ${distributions.map(entry=>line('제'+entry.turn+'턴 배분',fmt(entry.delta))+chartTrack(entry.delta,maximum)).join('')}${line('예상 순유입','미도입')}${note('수익 배분과 투자금 상환은 미도입입니다. 배분 비율·지급 조건·상환 방식의 공식 산식이 미확정입니다.')}`;
  }
  const prior=history.at(-2);
  const payment=entry=>settlements.get(entry.id);
  const maximum=Math.max(0,...history.flatMap(entry=>[entry.expectedInvestment,recordedInvestorPayment(payment(entry))?.amount ?? 0]));
  const renderSettlement=entry=>{
    const settled=payment(entry);
    if (!settled) return line('실제 지급','기록 없음');
    const paid=recordedInvestorPayment(settled);
    if (!paid) return line('실제 지급','미산정');
    return line('실제 지급',`제${settled.turn}턴 · ${paid.amount} G`)+
      (paid.entry?line('장부 기록','#'+paid.entry.id):'')+chartTrack(paid.amount,maximum,8);
  };
  return `<div class="line"><div><div class="muted">최근 확정 등급</div><div class="major">${latest?.grade??'평가 전'}</div></div>
    <div><div class="muted">최근 확정 평가의 예상 투자금 · MVP 잠정</div><b class="positive">${amount(latest)}</b></div></div>
    <div class="divider"></div><b>턴별 확정 투자 평가 기록</b>${history.map((entry,i)=>`<div class="history" data-evaluation-id="${entry.id}">${line(`제${entry.turn}턴 · ${entry.grade??'미산정'} · ${Number.isFinite(entry.score)?entry.score+'점':'미산정'}`,amount(entry),'positive')}${line('이전 대비',i===0?'기록 없음':Number.isFinite(entry.change)?`${entry.change>=0?'+':''}${entry.change}점`:'미산정')}${Number.isFinite(entry.expectedInvestment)?chartTrack(entry.expectedInvestment,maximum,15):''}${renderSettlement(entry)}</div>`).join('')||note('기록 없음')}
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
  lessonDocumentRendered('invest',index);
}
function ownedBuildings() {
  return Game.board.flatMap((property,index)=>property.owner === Game.actor && property.type !== undefined ? [index] : []);
}
function eligibleBuildings() {
  return ownedBuildings().filter(index=>!Game.board[index].maintainedThisTurn);
}
function retainEligibleManagementTargets() {
  const eligible = eligibleBuildings();
  UIState.management.targets = UIState.management.targets.filter(index=>eligible.includes(index));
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
  UIState.restriction=null;
  UIState.deedTarget=null;
  UIState.selected = index;
  if (UIState.tradeHighlight!==index) UIState.tradeHighlight=null;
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
  if (lesson?.step==='04-02') {
    lesson.prices=[...new Set([...(lesson.prices ?? []),index])];
    if (new Set(lesson.prices.map(site=>Config.economy.landPrices[site])).size>1) progressLesson('prices',{visible:true});
    else saveLesson();
  }
  if (progressLesson('select')) {
    UIState.action='plan';
    renderPlay();
    return;
  }
  renderLesson();
  renderActionPanel();
  renderQuickActions();
  if (UIState.system === 'status') renderStatus();
  else if (lesson && UIState.actionTarget && !propertyActionError(index,UIState.actionTarget)) {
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
function batchRestrictions() {
  const targets=managementTargets();
  if (!targets.length || lesson?.step==='04-07' && targets.length<2) {
    return [{code:'RE-11',message:lesson?.step==='04-07'?'건물을 두 개 이상 선택하세요.':'관리 대상 선택'}];
  }
  const cost=targets.reduce((sum,index)=>sum+actionCost(index,'maintain',Game),0);
  const shortfall=capitalShortfall(cost,developer(Game).cash);
  return shortfall?[{code:'RE-01',message:shortfall}]:[];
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
  const batchError=batchRestrictions()[0]?.message;
  const previewButton = `<button class="primary ${batchError?'':'full'}" data-management="preview" ${batchError?'aria-disabled="true"':''}>${mode==='single'?'개별':mode==='multi'?'선택 건물':'전체'} 유지보수 확인${batchError?` <small>${batchError}</small>`:''}</button>`;
  const grades = UIState.review ? new Map(projectedGrades(Game)) : null;
  const comparison = !lesson ? maintenanceComparison(targets) : null;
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
        <span class="tag ${completed?'muted':''}">${completed?'✓ 유지 완료':'유지 미이행'}</span><span class="tag">${grades?'종료 예상 '+grades.get(index):!lesson && property.status==='D'?'운영 중단':property.type===0?'전환':'리모델링'}</span>
        ${comparison?`<span class="small">종료 예상 · ${target?`미이행 ${comparison.baseline.grades.get(index) ?? '미산정'} / 이행 ${comparison.selected?.grades.get(index) ?? '미산정'}`:`미선택 ${comparison.baseline.grades.get(index) ?? '미산정'}`}</span>`:''}</span>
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
      ${propertyActionButton(selected,{action:Game.board[selected].type===0?'convert':'remodel'})}
      ${comparison?maintenanceComparisonDetails(selected,comparison,targets.includes(selected)):''}`
    : '<p class="small">상세 확인할 자기 건물을 선택하세요.</p>'}</div>`;
  panel.querySelector('.scroll').scrollTop = scroll;
  if (UIState.review) {
    panel.querySelectorAll('button:not([data-management="close"])').forEach(button=>{
      if (!reviewMaintenanceAvailable() || button.matches('[data-property-action]')) button.disabled=true;
    });
  }
}
const managementPanel = document.querySelector('#managementPanel');
function reviewMaintenanceAvailable() {
  const review=UIState.review;
  return Boolean(!lesson && review?.section==='status' && review.turn===Game.currentTurn &&
    !review.confirming && Game.actor===1 && canAct(Game));
}
let pendingMaintenance=null;
const managementConfirm = document.querySelector('#managementConfirm');
function openMaintenanceConfirmation(indices) {
  if (!(canPlayerAct() || reviewMaintenanceAvailable()) || managementConfirm.open || propertyConfirm.open || !indices.length) return;
  const lessonBatch=lesson?.step==='04-07';
  if (lessonBatch && (indices.length<2 || UIState.system!=='status' || lesson.result)) return;
  for (const index of indices) {
    const error=lessonBatch?check(Game,index,'maintain'):propertyActionError(index,'maintain');
    if (error) return showNotice('행동 불가',error);
  }
  const cost=indices.reduce((sum,index)=>sum+actionCost(index,'maintain',Game),0);
  if (cost>developer(Game).cash) return showNotice('행동 불가','전체 유지보수 비용이 부족합니다');
  managementConfirm.querySelector('.confirmation-targets').innerHTML = indices.map(index=>
    `<div class="flex between"><span>${index+1}번 · ${buildingLabel(index)}</span>${gradeToken(Game.board[index].status)}</div>`
  ).join('');
  pendingMaintenance={turn:Game.currentTurn,review:UIState.review,indices:[...indices],cost};
  document.querySelector('#maintenanceTotal').textContent=cost+' G';
  document.querySelector('#maintenanceRemaining').textContent=(developer(Game).cash-cost)+' G';
  document.querySelector('#executeMaintenance').textContent=!lesson && indices.length===1
    ? `${ACTION_NAMES.maintain} · ${cost} G` : '실행';
  managementConfirm.showModal();
}
managementPanel.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (UIState.review && button.dataset.management==='close') return cancelTurnReview(event);
  if (UIState.review && (!reviewMaintenanceAvailable() || button.matches('[data-property-action]'))) return;
  const {management, managementMode, managementRow} = button.dataset;
  if (management === 'close') return dismissDrawer(event);
  if (management === 'preview') {
    if (batchRestrictions().length) {
      if (UIState.review) return showNotice('행동 불가',batchRestrictions()[0].message);
      UIState.restriction={action:'maintain',batch:true};
      UIState.action='manage';
      renderActionPanel();
      document.querySelector('#actionPanel').scrollIntoView({block:'nearest'});
      return;
    }
    return openMaintenanceConfirmation(managementTargets());
  }
  if (managementRow !== undefined) {
    if (UIState.review) {
      const index=Number(managementRow);
      UIState.selected=index;
      if (UIState.management.mode==='multi' && eligibleBuildings().includes(index)) {
        const {targets}=UIState.management;
        UIState.management.targets=targets.includes(index) ? targets.filter(target=>target!==index) : [...targets,index];
      }
      renderBoard();
      renderDeed();
      renderStatus();
    } else selectProperty(Number(managementRow));
    focusAfterKeyboard(event,managementPanel.querySelector(`[data-management-row="${managementRow}"]`));
    return;
  }
  if (UIState.restriction?.batch) UIState.restriction=null;
  if (managementMode) UIState.management.mode = managementMode;
  if (management === 'all') UIState.management.targets = eligibleBuildings();
  if (management === 'clear') UIState.management.targets = [];
  renderBoard();
  renderStatus(Boolean(managementMode));
  renderActionPanel();
  const selector = managementMode ? `[data-management-mode="${managementMode}"]` : `[data-management="${management}"]`;
  focusAfterKeyboard(event,managementPanel.querySelector(selector));
});
document.querySelector('#executeMaintenance').onclick=()=>{
  const pending=pendingMaintenance;
  if (!managementConfirm.open || !pending || pending.turn!==Game.currentTurn || pending.review!==UIState.review || !(canPlayerAct() || reviewMaintenanceAvailable())) return;
  pendingMaintenance=null;
  managementConfirm.close();
  if (!lesson) {
    const currentCost=pending.indices.reduce((sum,index)=>sum+actionCost(index,'maintain',Game),0);
    if (currentCost!==pending.cost) {
      const error=pending.indices.map(index=>check(Game,index,'maintain')).find(Boolean);
      showNotice('행동 불가',error || '유지보수 비용이 변경되었습니다. 대상을 다시 확인하세요.');
      renderPlay();
      return;
    }
  }
  const cashBefore=developer(Game).cash;
  const result=lesson && pending.indices.length===1 ? executePropertyAction(pending.indices[0],'maintain')
    : maintainBatch(Game,pending.indices);
  if (pending.indices.length===1) {
    if (result.ok) UIState.actionTarget=null;
    recordPropertyResult(pending.indices[0],'maintain',result);
  }
  if (!result.ok) showNotice('행동 불가',result.error);
  else if (!lesson) {
    retainEligibleManagementTargets();
    persistGame();
    if (UIState.review) {
      UIState.review.evaluation=calculateEvaluation(Game);
      updateReviewCash();
      renderStatus();
      markManagementReviewed();
    }
  }
  else if (lesson) {
    if (lesson.step==='04-07') {
      closeDrawer();
      delete lesson.system;
    }
    if (!progressLesson('batch',{result,cashBefore,indices:pending.indices})) saveLesson();
  }
  renderPlay();
};
managementConfirm.addEventListener('close',()=>{if (!managementConfirm.open) pendingMaintenance=null;});
managementConfirm.addEventListener('cancel', event=>event.preventDefault());
managementConfirm.querySelectorAll('[data-confirm-close]').forEach(button=>button.onclick=()=>managementConfirm.close());
const systems={ledger:'DEVELOPMENT LEDGER',invest:'INVESTOR REVIEW',status:'현황표 · MS-4',trade:'거래 · GP-8'};
let documentReturnScroll=null;
const systemPanelScroll=new Map();
function isDesktopView() {
  return document.querySelector('#play').dataset.view==='desktop';
}
function captureSystemPanelScroll(system) {
  if (!system) return;
  const play=document.querySelector('#play');
  if (play.dataset.view!=='portrait' || play.hasAttribute('data-tutorial')) return;
  const panel=system==='status'?managementPanel:systemDrawer;
  if (!panel) return;
  const state={panel:[panel.scrollTop,panel.scrollLeft]};
  for (const selector of ['.scroll','.content','.tabs','.index']) {
    state[selector]=[...panel.querySelectorAll(selector)].map(node=>[node.scrollTop,node.scrollLeft]);
  }
  systemPanelScroll.set(system,state);
}
function restoreSystemPanelScroll(system) {
  const panel=system==='status'?managementPanel:systemDrawer;
  const saved=systemPanelScroll.get(system);
  const play=document.querySelector('#play');
  if (!panel || !saved || play.dataset.view!=='portrait' || play.hasAttribute('data-tutorial')) return;
  [panel.scrollTop,panel.scrollLeft]=saved.panel;
  for (const selector of ['.scroll','.content','.tabs','.index']) {
    const nodes=panel.querySelectorAll(selector);
    (saved[selector] ?? []).forEach(([top,left],index)=>{
      if (nodes[index]) { nodes[index].scrollTop=top;nodes[index].scrollLeft=left; }
    });
  }
}
function syncDocumentInteraction() {
  const play=document.querySelector('#play');
  const drawer=document.querySelector('#drawer');
  const isDocument=play.classList.contains('document-open');
  const useInlinePortraitPanel=play.dataset.view==='portrait' && !play.hasAttribute('data-tutorial') &&
    ['ledger','invest','trade'].includes(UIState.system) && !UIState.review;
  if (useInlinePortraitPanel && drawer.parentElement!==play) play.append(drawer);
  else if (!useInlinePortraitPanel && drawer.parentElement===play) {
    document.querySelector('#drawerBackdrop').after(drawer);
  }
  const inlinePortraitPanel=useInlinePortraitPanel && drawer.parentElement===play;
  for (const element of play.children) {
    if (element.matches('.landscape-left,.landscape-right')) {
      for (const module of element.children) {
        module.inert=isDocument && !inlinePortraitPanel && !module.matches('.access,#drawer,#managementPanel');
      }
    } else {
      element.inert=isDocument && !inlinePortraitPanel && !element.matches('.access,#drawer,#managementPanel');
    }
  }
  document.querySelector('#drawerBackdrop').hidden=!isDocument || inlinePortraitPanel || play.dataset.dock==='true';
}
function closeDrawer() {
  captureSystemPanelScroll(UIState.system);
  const wasManagement = UIState.system === 'status';
  UIState.system = null;
  documentReturnScroll = null;
  managementPanel.hidden = true;
  if (wasManagement) renderBoard();
  document.querySelector('#drawer').hidden = true;
  document.querySelector('#drawerBackdrop').hidden = true;
  document.querySelector('#play').classList.remove('document-open','system-open');
  if (systemDrawer.parentElement===document.querySelector('#play')) {
    document.querySelector('#drawerBackdrop').after(systemDrawer);
  }
  syncDocumentInteraction();
  document.querySelectorAll('[data-system]').forEach(b => b.setAttribute('aria-expanded','false'));
}
function refreshOpenSystem(){if(UIState.system==='ledger')renderLedger();else if(UIState.system==='invest')renderInvestor();else if(UIState.system==='status')renderStatus();else if(UIState.system==='trade')renderTrade()}
function openSystem(k,event){
  const play=document.querySelector('#play');
  if (!lessonSystem(k) || UIState.review || reportLink || Game.actor !== 1 || Game.result) return;
  if(UIState.system===k){dismissDrawer(event);return}
  const previousSystem=UIState.system;
  const returnScroll=!lesson && ['ledger','invest','status','trade'].includes(k)
    ? documentReturnScroll ?? [
      document.scrollingElement,
      ...document.querySelectorAll('#play :is(.landscape-left,.landscape-right,.boardwrap,#deed)')
    ].map(element=>[element,element.scrollTop])
    : null;
  closeDrawer();
  documentReturnScroll=returnScroll;
  if (!isDesktopView()) {
    if (lesson) {
      UIState.action = null;
      UIState.actionTarget = null;
    }
    UIState.quickAction = null;
    renderActionPanel();
  }
  UIState.system=k;
  const portraitInline=play.dataset.view==='portrait' && !play.hasAttribute('data-tutorial');
  play.classList.toggle('system-open',portraitInline);
  renderQuickActions();
  if (k === 'status') {
    if (!lesson) retainEligibleManagementTargets();
    managementPanel.hidden = false;
    document.querySelector('[data-system="status"]').setAttribute('aria-expanded','true');
    renderBoard();
    renderStatus(true);
    if (lesson && Tutorial.isB(lesson)) {
      lesson.system=k;
      if (managementPanel.querySelectorAll('[data-management-row]').length===3) {
        progressLesson('management',{visible:true});
        lesson.system=k;
        if (lesson.step==='04-08' && managementPanel.querySelectorAll('.entry .tag.muted').length>=2) visitLesson('management-result');
      }
      saveLesson();
      renderPlay();
    }
    if (isDesktopView() && managementPanel.parentElement.id==='play') managementPanel.scrollIntoView({block:'nearest'});
    restoreSystemPanelScroll(k);
    focusAfterKeyboard(event,managementPanel.querySelector('#managementTitle'));
    return;
  }
  const drawer = document.querySelector('#drawer');
  drawer.dataset.systemPanel = k;
  drawer.setAttribute('aria-label',systems[k]);
  document.querySelector('#systemPanelTitle').textContent=systems[k];
  drawer.hidden=false;
  if (play.dataset.view==='portrait' && !play.hasAttribute('data-tutorial')) {
    managementPanel.hidden=true;
  }
  const isDocument = k === 'ledger' || k === 'invest' || !lesson && k === 'trade';
  drawer.setAttribute('role','region');
  document.querySelector('#play').classList.toggle('document-open',isDocument);
  if (isDesktopView()) GameView.placeSystemPanels();
  syncDocumentInteraction();
  document.querySelectorAll('[data-system]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.system===k)));
  if(k==='ledger'){renderLedger()}else if(k==='invest'){renderInvestor()}else { if(!previousSystem) resetTrade(); renderTrade(); }
  document.querySelector('#systemFoot').textContent=k==='trade'?'거래 가격은 MVP 잠정 기준입니다.':'실제 게임 데이터 · —는 공식 산식 미확정';
  restoreSystemPanelScroll(k);
  focusAfterKeyboard(event,drawer);
}
document.querySelectorAll('[data-system]').forEach(b=>b.onclick=event=>openSystem(b.dataset.system,event));
function dismissDrawer(event) {
  if (reportLink) return closeReportLink();
  const system = UIState.system;
  if (!system) return;
  const returnScroll=documentReturnScroll;
  closeDrawer();
  if (lesson) {
    delete lesson.system;
    saveLesson();
    renderPlay();
  }
  renderQuickActions();
  for (const [element,position] of returnScroll ?? []) {
    if (element.isConnected) element.scrollTop=position;
  }
  focusAfterKeyboard(event,document.querySelector(`[data-system="${system}"]`));
}
const systemDrawer = document.querySelector('#drawer');
document.querySelector('#systemPanelClose').addEventListener('click',event=>{
  if (UIState.review) cancelTurnReview(event);
  else dismissDrawer(event);
});
systemDrawer.addEventListener('click', e => {
  if (!e.target.closest('#drawerClose')) return;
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
  if (systemDrawer.hidden || deltaY<60 || Math.abs(event.clientX-x)>=50) return;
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
    if (action==='plan' && canPlayerAct() && Game.currentTurn.planUsed) {
      UIState.restriction={action:'구입'};
      UIState.action='plan';
      renderActionPanel();
      return;
    }
    if (action==='plan' ? !canPlayerPlan() : !canPlayerAct()) return;
    if (action==='manage' && lesson && document.querySelector('#manage').getAttribute('aria-disabled')==='true') {
      return explainLessonTurnControl('관리');
    }
    UIState.restriction=null;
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
  UIState.restriction=null;
  renderActionPanel();
  focusAfterKeyboard(event,document.querySelector('#' + action));
};

let temporaryBoard = null;
const temporaryBoardDialog = document.querySelector('#temporaryBoard');
function temporaryBoardEligible(index) {
  const tile=Game.board[index];
  return Boolean(tile && (!temporaryBoard.ownedBuildingsOnly || tile.owner===Game.actor && tile.type!==undefined));
}
function selectTemporaryBoardProperty(index) {
  if (!temporaryBoardDialog.open || !temporaryBoardEligible(index)) return;
  temporaryBoard.selected=index;
  const tile=Game.board[index];
  document.querySelector('#temporaryBoardSelection').textContent=
    `${index+1}번 · ${owners[tile.owner]} · ${tile.type===undefined?'미개발 토지':buildingLabel(index)}${tile.status?' · 관리 '+tile.status:''}`;
  renderBoard();
}
function openTemporaryBoard(event) {
  const entry=event.currentTarget;
  const source=entry.closest('dialog');
  if (lesson || temporaryBoard || !source.open || Game.result || Game.actor!==1 || UIState.review?.confirming) return;
  const board=document.querySelector('#board');
  const position=document.createComment('board position');
  board.before(position);
  const scroll=[source,...source.querySelectorAll('#reviewContent,.content,.scroll')]
    .map(element=>[element,element.scrollTop]);
  temporaryBoard={entry,position,board,scroll,selected:null,ownedBuildingsOnly:UIState.review?.section==='status'};
  document.querySelector('#temporaryBoardHost').append(board);
  document.querySelector('#temporaryBoardSelection').textContent=temporaryBoard.ownedBuildingsOnly
    ? '보유 건물을 선택해 확인하세요.' : '부동산을 선택해 확인하세요.';
  renderBoard();
  temporaryBoardDialog.showModal();
}
function closeTemporaryBoard() {
  if (!temporaryBoard) return;
  const {entry,position,board,scroll}=temporaryBoard;
  temporaryBoard=null;
  position.replaceWith(board);
  temporaryBoardDialog.close();
  renderBoard();
  entry.focus({preventScroll:true});
  for (const [element,top] of scroll) element.scrollTop=top;
}
document.querySelector('#returnFromTemporaryBoard').onclick=closeTemporaryBoard;
temporaryBoardDialog.addEventListener('cancel',event=>{
  event.preventDefault();
  closeTemporaryBoard();
});
for (const entry of document.querySelectorAll('[data-temporary-board]')) {
  entry.hidden=Boolean(lesson);
  entry.onclick=openTemporaryBoard;
}

const report = document.querySelector('#report');
let reportLink = null;
function openReportLink(button,event) {
  if (lesson || reportLink || !report.open) return;
  rememberReportPosition();
  const {reportSystem, reportProperty, reportEntry} = button.dataset;
  const link = {ac:UIState.ac,iv:UIState.iv,selected:UIState.selected,quickAction:UIState.quickAction};
  report.close();
  if (reportProperty !== undefined) {
    const deed = document.querySelector('#deed');
    const marker = document.createComment('report deed return');
    deed.before(marker);
    const documentView = document.createElement('dialog');
    const back = document.createElement('button');
    back.textContent='보고서로 돌아가기';
    back.onclick=closeReportLink;
    documentView.append(deed,back);
    document.body.append(documentView);
    documentView.addEventListener('cancel',event=>{
      event.preventDefault();
      closeReportLink();
    });
    Object.assign(link,{deed,marker,documentView,scroll:deed.scrollTop,target:UIState.deedTarget,
      tab:UIState.deedTab,expanded:deed.querySelector('.gp3-expand')?.open,openGroups:deedOpenGroups(deed)});
    reportLink=link;
    UIState.selected=Number(reportProperty);
    UIState.deedTarget=null;
    renderDeed();
    documentView.setAttribute('aria-label','현재 부동산 증서');
    documentView.showModal();
    return;
  }
  if (reportSystem==='ledger') UIState.ac=reportEntry ? 5 : 1;
  if (reportSystem==='invest') UIState.iv=0;
  openSystem(reportSystem,event);
  reportLink=link;
  if (reportEntry) {
    const entry=systemDrawer.querySelector(`[data-entry-id="${Number(reportEntry)}"]`);
    entry?.scrollIntoView({block:'nearest'});
  }
}
function closeReportLink() {
  const link=reportLink;
  reportLink=null;
  if (link.deed) {
    link.marker.replaceWith(link.deed);
    link.documentView.close();
    link.documentView.remove();
    UIState.selected=link.selected;
    UIState.deedTarget=link.target;
    UIState.deedTab=link.tab;
    UIState.deedExpanded=link.expanded;
    renderDeed(link.openGroups);
    link.deed.scrollTop=link.scroll;
  } else {
    closeDrawer();
  }
  UIState.ac=link.ac;
  UIState.iv=link.iv;
  UIState.quickAction=link.quickAction;
  openReport();
}
report.addEventListener('click',event=>{
  const button=event.target.closest('button[data-report-system],button[data-report-property]');
  if (button) openReportLink(button,event);
});
const reportViews = new WeakMap();
function rememberReportPosition() {
  const view = reportViews.get(Game.currentTurn.report);
  if (view && report.open) view.scroll = document.querySelector('#reportBody').scrollTop;
}
function reportAmount(value, missing='미산정') {
  return Number.isFinite(value) ? fmt(value) : missing;
}
function reportMaintenanceOutcome(record) {
  const currentIndex=Game.turnRecords.findIndex(turn=>turn.report===record);
  if (currentIndex<1) return '';
  const previous=Game.turnRecords.slice(0,currentIndex).findLast(turn=>turn.actor===record.actor);
  if (!previous) return '';
  const evaluation=Game.evaluations.find(entry=>entry.id===previous.evaluationId &&
    entry.actor===record.actor && entry.turn===previous.turn);
  const maintenance=record.activity?.filter(entry=>entry.category==='maintenance_cost' &&
    entry.turn===previous.turn && entry.turnActor===record.actor);
  return `<h3>이전 자기 턴 검토와 이번 턴 지급</h3>${rows([
    ['이전 자기 턴 실제 유지보수',maintenance?.length
      ? maintenance.map(entry=>`${entry.property+1}번 · ${reportAmount(entry.delta)} · #${entry.id}`).join(' / ')
      : '기록 없음'],
    ['이전 턴 종료 시 확정해 둔 예상 운영수익',reportAmount(evaluation?.expectedIncome)],
    ['이번 턴 시작 실제 운영수익',reportAmount(record.operatingTotal,'기록 없음')]
  ])}<p>두 시점 사이의 라이벌 행동과 소유권·운영 상태 변화가 실제 지급에 반영될 수 있습니다.</p>`;
}
function showReportTab(tab) {
  const record = Game.currentTurn.report;
  const paid=recordedInvestorPayment(record);
  const prior=record.investmentDetails?.previousEvaluation;
  const view=reportViews.get(record);
  if (view && view.tab!==tab) {
    view.tab=tab;
    view.scroll=0;
    document.querySelector('#reportBody').scrollTop=0;
  }
  const body=document.querySelector('#reportBody');
  if (tab==='summary') {
    const metrics=[
      ['보유 자본',record.cashAfterPayment+' G'],['이번 턴 운영 수익',reportAmount(record.operatingTotal)],
      ['이번 턴 투자금',reportAmount(paid?.amount,'기록 없음')],['보유 부동산',`토지 ${record.landCount} · 건물 ${record.operatingBuildings.length}`]
    ];
    body.innerHTML=`<h3>경영 요약</h3><div class="metrics">${metrics.map(([label,value])=>
      `<div>${label}<strong>${value}</strong></div>`).join('')}</div>
      <h3>자본 변동</h3>${rows([
        [record.investmentDetails?.kind==='초기 투자'?'초기 시드머니':'지급 전 자본',record.openingCash+' G'],
        ['운영 수익',reportAmount(record.operatingTotal)],[record.investmentDetails?.kind,reportAmount(paid?.amount,'기록 없음')],
        ['지급 후 자본',record.cashAfterPayment+' G']])}`;
  } else if (tab==='income') {
    body.innerHTML=`<h3>운영 수익 명세</h3>${record.operatingBuildings.map(building=>{
      const paidEntry=record.operatingEntries?.find(entry=>entry.property===building.index);
      const detail=building.grade==='D'?'운영 중단':`등급 보정 ${fmt(building.amount-building.raw)}`;
      return rows([[`${building.index+1}번 · ${names[building.type]} · ${building.grade} · ${detail}`,reportAmount(paidEntry?.delta ?? (building.amount===0 ? 0 : undefined),'기록 없음')]]);
    }).join('') || '<p>보유 건물 없음</p>'}${rows([['전체 운영 수익',reportAmount(record.operatingTotal)]])}`;
  } else if (tab==='investment') {
    body.innerHTML=`<h3>투자 종합 평가</h3>${prior?`${investmentRating(prior,Game.evaluations.findLast(entry=>entry.actor===prior.actor && entry.turn<prior.turn))}${rows([
      ['보유 자산 평가',prior.factors?.assetValue ?? '미산정'],['개발 잠재력 평가',prior.factors?.growthPotential ?? '미산정'],
      ['관리 상태 평가',prior.factors?.management ?? '미산정'],
      ['관리 지급 적용률',prior.management==null?'미산정':`${Math.round(prior.management*100)}% · ${prior.management<1?'제한 적용':'제한 없음'}`]])}`
      :prior===null?'<p>이전 턴 평가 없음 · 해당 없음</p>':'<p>이전 턴 평가 기록 없음</p>'}
      ${investorDocumentPaymentRows(record,(label,value)=>rows([[label,value]]))}`;
  } else {
    const activity = record.activity ?? [];
    const activityRows = entries => entries.map(entry=>rows([[
      `#${entry.id} · 제${entry.turn}턴 · ${ENTRY_NAMES[entry.category]}${Number.isInteger(entry.property)?` · ${entry.property+1}번`:''}`,
      reportAmount(entry.delta)
    ]]) + (!lesson && Game.journal.some(item=>item.id===entry.id && item.actor===record.actor)
      ? `<button data-report-system="ledger" data-report-entry="${entry.id}">장부 #${entry.id} 열기</button>` : '')).join('') || '<p>기록 없음</p>';
    const recordIndex=Game.turnRecords.findIndex(turn=>turn.report===record);
    const rival=recordIndex<1 ? null : Game.turnRecords.slice(0,recordIndex).findLast(turn=>turn.actor!==record.actor);
    const rivalMoves=rival?.actions?.filter(move=>Number.isInteger(move.index) && Game.board[move.index] && ACTION_NAMES[move.action]);
    const rivalSection=lesson?'':`<h3>이전 라이벌 행동</h3>${rivalMoves?.map(move=>
      rows([[`제${rival.turn}턴 · ${move.index+1}번`,ACTION_NAMES[move.action]]])+
      `<button data-report-property="${move.index}">${move.index+1}번 현재 증서 열기</button>`
    ).join('') || '<p>기록 없음</p>'}`;
    body.innerHTML=`<h3>이전 자기 턴 활동</h3>${activityRows(activity.filter(entry=>entry.turnActor===record.actor))}
      <h3>라이벌 턴 중 내 자산의 기록</h3>${activityRows(activity.filter(entry=>entry.turnActor!=null && entry.turnActor!==record.actor))}
      ${activity.some(entry=>entry.turnActor==null)?`<h3>처리 차례 기록 없음</h3>${activityRows(activity.filter(entry=>entry.turnActor==null))}`:''}
      ${rivalSection}<h3>턴 시작 시 관리 등급</h3>${rows(record.grades.map(({index,grade})=>[`${index+1}번 건물`,grade])) || '<p>보유 건물 없음</p>'}`;
  }
  if (!lesson) {
    if (tab==='summary' || tab==='income') body.insertAdjacentHTML('beforeend',
      '<button data-report-system="ledger">회계 장부 열기</button>');
    if (tab==='income') body.insertAdjacentHTML('beforeend',reportMaintenanceOutcome(record));
    if (tab==='investment') body.insertAdjacentHTML('beforeend',
      '<button data-report-system="invest">투자 평가서 열기</button>');
    if (tab==='income') {
      body.querySelectorAll('.record').forEach((row,index)=>{
        const building=record.operatingBuildings[index];
        if (building) row.insertAdjacentHTML('afterend',
          `<button data-report-property="${building.index}">${building.index+1}번 현재 증서 열기</button>`);
      });
    }
  }
  if (lesson?.step==='02-02') {
    if (report.open) {
      lesson.reportTab=tab;
      visitLesson(tab);
    }
    document.querySelector('#confirmReport').disabled=!sawLesson('income','investment');
  } else if (lesson?.step==='05-09' && lesson.effect) {
    if (report.open && tab==='income') visitLesson('income');
    document.querySelector('#confirmReport').disabled=!sawLesson('income');
    if (tab==='income') {
      const summary=document.createElement('p');
      summary.textContent=lesson.effect.text;
      body.append(summary);
    }
  } else document.querySelector('#confirmReport').disabled=false;
  for (const button of report.querySelectorAll('[data-report]')) {
    button.setAttribute('aria-pressed', String(button.dataset.report === tab));
  }
}
function openReport() {
  if (Game.result || Game.actor !== 1 || report.open || reportLink || UIState.review || Game.currentTurn.status === '종료') return;
  UIState.quickAction=null;
  renderQuickActions();
  const record = Game.currentTurn.report;
  document.querySelector('#reportSummary').textContent =
    `제 ${record.turn}턴 · ${ACTOR_NAMES[record.actor]} · 지급 후 보유 자본 ${record.cashAfterPayment} G`;
  if (lesson?.step==='05-09' && lesson.effect) document.querySelector('#reportSummary').textContent+=' · 수익 탭에서 강화 결과를 확인하세요.';
  if (lesson?.step==='02-02') {
    document.querySelector('#reportSummary').textContent+=' · 수익과 투자금 탭을 모두 확인하세요.';
  }
  report.toggleAttribute('data-reopened',!lesson && reportViews.has(record));
  const view=reportViews.get(record) ?? {tab:'summary',scroll:0};
  if (!lesson) reportViews.set(record,view);
  showReportTab(lesson?.step==='02-02' ? lesson.reportTab ?? 'summary' : view.tab);
  report.showModal();
  if (!lesson) document.querySelector('#reportBody').scrollTop=view.scroll;
}
for (const button of report.querySelectorAll('[data-report]')) {
  button.onclick = () => showReportTab(button.dataset.report);
}
report.addEventListener('cancel', e => e.preventDefault());
document.querySelector('#confirmReport').onclick = () => {
  if (temporaryBoard) return;
  if (lesson?.step==='02-02' && !sawLesson('income','investment') || lesson?.step==='05-09' && lesson.effect && !sawLesson('income')) return;
  rememberReportPosition();
  report.close();
  if (Game.currentTurn.status === '보고서') {
    acknowledgeTurn(Game);
    persistGame();
    if (lesson?.step==='05-02' && lesson.convertedAt<Game.turn) progressLesson('convert',{visible:true});
    else if (lesson?.step==='05-09' && lesson.effect && sawLesson('income')) progressLesson('effect',{visible:true});
    else saveLesson();
    renderPlay();
  }
};
const turnReview = document.querySelector('#turnReview');
const reviewContent = document.querySelector('#reviewContent');
const confirmEnd = document.querySelector('#confirmEnd');
const reviewedTurns = new WeakSet();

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
function reviewManagementState() {
  return JSON.stringify([Game.board,developer(Game).cash,developer(Game).work,
    Game.currentTurn.entryIds,Game.currentTurn.actions,Game.currentTurn.planUsed]);
}
function markManagementReviewed() {
  const panelVisible=managementPanel.parentElement===reviewContent && !managementPanel.hidden &&
    managementPanel.querySelector('#managementTitle')?.getClientRects().length;
  if (!turnReview.open || !panelVisible) return;
  UIState.review.sawManagement=true;
  UIState.review.managementState=reviewManagementState();
}
function showReview(section) {
  const review = UIState.review;
  if (!review || review.confirming || temporaryBoard) return;
  if (review.section) {
    review.scroll.set(review.section,[
      reviewContent.scrollTop,
      reviewContent.querySelector('.scroll,.content')?.scrollTop ?? 0
    ]);
  }
  restoreReviewPanels();
  for (const tab of turnReview.querySelectorAll('[data-review]')) {
    tab.setAttribute('aria-pressed',String(tab.dataset.review === section));
  }
  review.section=section;
  reviewContent.replaceChildren();
  if (section==='summary') {
    const unread=review.sawManagement?'관리 현황표 열람 완료':'턴을 종료하려면 관리 현황표를 확인하세요.';
    const remaining=eligibleBuildings().length;
    reviewContent.innerHTML=`<h3>경영 상태</h3>${rows([
      ['현재 현금',developer(Game).cash+' G'],
      ['종료 조건 반영 예상 운영수익',reportAmount(review.evaluation.expectedIncome)]
    ])}<h3>필수 확인</h3><p>${unread}</p>
    <h3>권장 점검</h3>${rows([
      ['남은 구입 행동',Game.currentTurn.planUsed?'0/1':'1/1'],
      ['남은 작업 재화',developer(Game).work+'/1'],
      ['유지보수 미이행 건물',remaining+'개']
    ])}<p>남은 구입 행동과 작업 재화는 다음 턴으로 이월되지 않습니다.</p>`;
  } else {
    const panel=section==='invest' ? systemDrawer : managementPanel;
    reviewContent.append(panel);
    panel.hidden=false;
    if (section==='invest') {
      systemDrawer.dataset.systemPanel='invest';
      systemDrawer.setAttribute('aria-label',systems.invest);
      renderInvestor();
    } else {
      renderStatus(true);
      markManagementReviewed();
    }
  }
  confirmEnd.disabled=!review.sawManagement;
  const [outer,inner]=review.scroll.get(section) ?? [0,0];
  reviewContent.scrollTop=outer;
  const body=reviewContent.querySelector('.scroll,.content');
  if (body) body.scrollTop=inner;
}
function updateReviewCash() {
  const cash=cashSummary(Game);
  const trade=cash.entries.filter(entry=>['sale_proceeds','property_purchase'].includes(entry.category));
  const forecast=lesson ? '' : ` · 종료 조건 반영 예상 운영수익 ${reportAmount(UIState.review.evaluation.expectedIncome)}`;
  document.querySelector('#reviewCash').textContent=`현재 현금 ${cash.closing} G · 턴 증감 ${fmt(cash.closing-cash.opening)} · 거래 ${trade.length}건${forecast}`;
}
function cancelTurnReview(event) {
  if (!UIState.review || UIState.review.confirming || temporaryBoard) return;
  restoreReviewPanels();
  UIState.review = null;
  turnReview.close();
  renderPlay();
  focusAfterKeyboard(event,document.querySelector('#endTurn'));
}
function explainLessonTurnControl(action) {
  UIState.restriction={action,reasons:[{code:'RE-10',message:'현재 학습 단계에서 제한된 행동입니다.'}]};
  UIState.action=null;
  renderActionPanel();
}
document.querySelector('#endTurn').onclick = () => {
  if (!canPlayerAct()) return;
  if (!lessonAllows('turn')) return explainLessonTurnControl('턴 종료');
  closeDrawer();
  UIState.quickAction=null;
  UIState.review = {turn:Game.currentTurn,evaluation:calculateEvaluation(Game),index:0,sawManagement:false,confirming:false,scroll:new Map()};
  updateReviewCash();
  document.querySelector('#endTurn').disabled = true;
  renderQuickActions();
  turnReview.toggleAttribute('data-reopened',!lesson && reviewedTurns.has(Game.currentTurn));
  reviewedTurns.add(Game.currentTurn);
  turnReview.showModal();
  showReview(lesson ? 'invest' : 'summary');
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
  if (!turnReview.open || temporaryBoard || managementConfirm.open || propertyConfirm.open || !review || review.confirming ||
      !review.sawManagement || review.turn!==Game.currentTurn || Game.actor!==1 || !canAct(Game)) return;
  if (review.managementState!==reviewManagementState()) {
    review.sawManagement=false;
    review.evaluation=calculateEvaluation(Game);
    updateReviewCash();
    showReview('summary');
    return;
  }
  review.confirming = true;
  confirmEnd.disabled = true;
  const property=lesson && Game.board[Tutorial.center];
  const previous=lesson ? {turn:Game.turn,cash:Game.developers[1].cash,grade:property.status,maintained:property.maintainedThisTurn} : null;
  if (!finishTurn(Game)) {
    review.confirming=false;
    review.sawManagement=false;
    showReview('summary');
    return;
  }
  restoreReviewPanels();
  UIState.review = null;
  turnReview.close();
  UIState.action = null;
  UIState.actionTarget = null;
  UIState.restriction=null;
  UIState.selected = null;
  UIState.influence = false;
  UIState.management.targets = [];
  const advanced=advanceDeveloper(Game);
  if (!advanced) {
    persistGame();
    renderPlay();
    return;
  }
  if (lesson) {
    // Execute both turn boundaries through the shared engine, with no rival purchase.
    acknowledgeTurn(Game);
    finishTurn(Game);
    advanceDeveloper(Game);
    if (lesson.step==='05-09') recordRemodelEffect();
    if (!progressLesson('turn',{previous})) saveLesson();
    renderPlay();
    openReport();
  } else {
    persistGame();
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
    rivalRun = {game: Game, turn: Game.currentTurn, acted: Game.currentTurn.status==='자유 행동'};
    rivalActivity.textContent = 'Terra · 라이벌 턴 진행 중';
  }
  const run = rivalRun;
  const delay = run.acted ? BalancedAI.config.delay.result : BalancedAI.config.delay.thinking;
  rivalTimer = setTimeout(() => {
    rivalTimer = null;
    if (rivalRun!==run || Game!==run.game || Game.currentTurn!==run.turn || Game.actor!==RIVAL || Game.result) return;
    if (!run.acted) {
      if (Game.currentTurn.status!=='보고서') return;
      acknowledgeTurn(Game);
      const decision = executeBalancedTurn(Game);
      const {management,execution:result}=decision;
      run.acted = true;
      const move=decision.selected;
      rivalActivity.textContent = [
        result.ok&&!result.skipped ? `라이벌 · ${move.index+1}번 ${ACTION_NAMES[move.action]}` : '라이벌 · 구입 생략',
        ...management.filter(move=>move.result.ok).map(move=>`${move.index+1}번 ${ACTION_NAMES[move.action]}`)
      ].join(' · ');
      persistGame();
      renderPlay();
      scheduleRivalStep();
      return;
    }
    if (!finishTurn(Game)) return;
    if (!advanceDeveloper(Game)) { persistGame(); renderPlay(); return; }
    rivalRun = null;
    rivalActivity.textContent += ' · 턴 종료';
    persistGame();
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
  document.querySelector('#play').dataset.tutorial=lesson.chapter;
  document.querySelector('#tutorialTarget').onclick=()=>{
    if (document.querySelector('dialog[open]') || UIState.system) return;
    const target=document.querySelector('[data-lesson-target]');
    if (!target) return;
    target.scrollIntoView({block:'nearest'});
    if (target.matches('button:not(:disabled),[tabindex="0"]')) target.focus({preventScroll:true});
  };
  document.querySelector('#tutorialConcept').onclick=()=>{
    if (document.querySelector('dialog[open]')) return;
    document.querySelector('#tutorialConceptText').textContent=lessonConcept(lessonStep());
    const distance=document.querySelector('#tutorialDistance');
    if (!distance.querySelector('select').options.length) {
      distance.querySelector('select').replaceChildren(new Option('거리 선택',''),...Object.entries(distanceExamples).map(([key,[,,label]])=>new Option(label,key)));
    }
    distance.querySelector('select').value=lesson.distance ?? '';
    distance.querySelector('output').textContent='';
    distance.hidden=lesson.step!=='05-06';
    document.querySelector('#tutorialConceptDialog').showModal();
    if (!distance.hidden) {
      lesson.comparing=true;
      saveLesson();
      renderLessonDistance();
    }
    if (lesson.step==='05-01') { visitLesson('concept'); renderLesson(); }
    if (lessonStep()?.event==='read-concept') {
      visitLesson('concept');
      renderLesson();
    }
  };
  document.querySelector('#tutorialNext').onclick=()=>{
    const step=lessonStep();
    if (document.querySelector('dialog[open]') || !lessonConfirmationReady(step,lessonDeed(step))) return;
    if (progressLesson(step.event,{visible:true})) {
      if (lesson.step==='04-08' && UIState.system==='status' &&
          managementPanel.querySelectorAll('.entry .tag.muted').length>=2) {
        lesson.system='status';
        visitLesson('management-result');
      }
      renderPlay();
    }
  };
  document.querySelector('#tutorialConceptDialog').addEventListener('close',()=>{
    if (!lesson.comparing) return;
    delete lesson.comparing;
    saveLesson();
  });
  document.querySelector('#tutorialDistance').addEventListener('change',renderLessonDistance);
  document.querySelector('#tutorialContinue').onclick=()=>{
    if (lesson.chapter==='CH03') {
      document.querySelector('#tutorialTransition').showModal();
      return;
    }
    try {
      if (Tutorial.continueChapter(lesson,Game,UIState.selected)) {
        document.querySelector('#play').dataset.tutorial=lesson.chapter;
        renderPlay();
      }
    } catch (error) {
      document.querySelector('#tutorialSaveStatus').textContent='챕터 진입 저장 실패 · '+error.message;
    }
  };
  document.querySelector('#tutorialTransitionForm').onsubmit=event=>{
    event.preventDefault();
    if (event.submitter.value!=='start') {
      document.querySelector('#tutorialTransition').close();
      return;
    }
    try {
      const nextGame=Tutorial.newSectionB();
      if (!Tutorial.continueChapter(lesson,nextGame,null)) return;
      const revealed=UIState.revealed;
      closeDrawer();
      Game=nextGame;
      UIState={...createUIState(),revealed};
      document.querySelector('#play').dataset.tutorial=lesson.chapter;
      document.querySelector('#tutorialTransition').close();
      renderPlay();
      openReport();
    } catch (error) {
      document.querySelector('#tutorialTransitionError').textContent='구간 전환 저장 실패 · '+error.message;
    }
  };
  document.querySelector('#tutorialRetrySave').onclick=()=>{
    saveLesson();
    renderPlay();
  };
  document.querySelector('#tutorialLeave').onclick=()=>{
    if (saveLesson()) location.assign(lessonMenu);
  };
}
window.__estateGameInit?.setStage('INIT-09');
if (!Game.currentTurn) beginTurn(Game);
if (saveMode) {
  if (savedGame && requestedSave!=='recover') showSaveStatus('saved');
  else persistGame();
  if (!TestEconomy) {
    const restart=document.querySelector('#outcome .start-choices a.primary');
    if (restart) restart.href='../../developer/view/?tutorial=restart';
  }
}
renderPlay();
saveLesson();
if (!lesson && Game.actor===RIVAL) scheduleRivalStep();
else if (Game.currentTurn.status==='보고서') openReport();
else if (lesson?.system && lessonSystem(lesson.system)) {
  UIState.ac=lesson.ac ?? 0;
  UIState.iv=lesson.iv ?? 0;
  openSystem(lesson.system,{detail:1});
} else if (lesson?.comparing && lesson.step==='05-06') {
  document.querySelector('#tutorialConcept').click();
}

document.querySelector('#drawerBody').addEventListener('change',event=>{
  if (lesson || UIState.system!=='trade' || !event.target.matches('[data-trade-filter]')) return;
  tradeView.filter=event.target.value;
  renderTrade();
  document.querySelector('[data-trade-filter]').focus({preventScroll:true});
});
document.querySelector('#drawerBody').addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (lesson || UIState.system!=='trade' || !button || button.disabled) return;
  const {tradeIndex,tradeAction,tradeReturn}=button.dataset;
  if (tradeIndex!==undefined) return openTradeDetail(Number(tradeIndex),tradeAction);
  if (tradeReturn==='board') {
    const index=tradeView.index;
    dismissDrawer(event);
    selectProperty(index);
    return;
  }
  if (tradeReturn==='list') {
    tradeView.stage='list';
    renderTrade(true);
    document.querySelector('#drawer').scrollTop=tradeView.listScroll ?? 0;
    return;
  }
  if (button.hasAttribute('data-trade-review') && tradeView.stage==='detail') {
    tradeView.stage='confirm';
    renderTrade();
    focusAfterKeyboard(event,document.querySelector('[data-trade-confirm]'));
  } else if (button.hasAttribute('data-trade-cancel') && tradeView.stage==='confirm') {
    tradeView.stage='detail';
    renderTrade();
    focusAfterKeyboard(event,document.querySelector('[data-trade-review]'));
  } else if (button.hasAttribute('data-trade-confirm') && tradeView.stage==='confirm') {
    const {index,action,turn}=tradeView;
    tradeView.stage='detail';
    const before=structuredClone(Game);
    const result=turn===Game.currentTurn && canPlayerAct()
      ? executePropertyAction(index,action) : {ok:false,error:'현재 턴에 실행할 수 없습니다.'};
    recordPropertyResult(index,action,result);
    if (result.ok) {
      tradeView.stage='receipt';
      tradeView.receipt={before,after:structuredClone(Game),entries:Game.journal.slice(before.journal.length)};
      UIState.tradeHighlight=index;
    } else tradeView.error=result.error;
    renderPlay();
  }
});
window.__estateGameInit?.complete();
