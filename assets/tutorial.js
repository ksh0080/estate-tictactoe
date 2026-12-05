'use strict';

const Tutorial = (() => {
  const key = 'estate-tictactoe.developer.tutorial.ch01';
  const historyKey = 'estate-tictactoe.developer.tutorial.completed';
  const center = 4;
  const chapter = 'CH01';
  const schemaVersion = 1;
  const contentVersion = 'ch01-1';

  // TA-1 advances through an explanation. TA-2 requires the corresponding game event.
  const steps = [
    {id:'01-01', type:'TA-1', event:'read', target:'#tutorialNext', goal:'부동산 개발의 기초', instruction:'토지를 확보한 뒤 일반 건물을 건설합니다.', detail:'한 턴에는 토지 매입과 건물 건설 중 하나를 할 수 있습니다.'},
    {id:'01-02', type:'TA-2', event:'select', target:'[data-tile="4"]', goal:'중앙 토지 살펴보기', instruction:'게임판 중앙의 5번 토지를 선택하세요.', detail:'부동산 증서에서 현재 소유자와 토지 가격을 확인할 수 있습니다.'},
    {id:'01-03', type:'TA-2', event:'buy', target:'#plan', allowed:['buy'], goal:'토지 매입', instruction:'5번 토지의 매입을 확정하세요.', detail:'구입 메뉴나 빠른 행동을 이용할 수 있습니다. 취소하면 자본과 구입 횟수가 유지됩니다.'},
    {id:'01-04', type:'TA-1', event:'read-land', target:'#deed', goal:'내 토지 증서 읽기', instruction:'5번 증서에서 플레이어 소유와 미개발 상태를 확인하세요.', detail:'미개발 토지는 건물이 없어 운영 수익을 내지 않습니다.'},
    {id:'01-05', type:'TA-2', event:'turn', target:'#endTurn', goal:'다음 자기 턴 시작', instruction:'턴 종료 검토에서 관리 현황을 본 뒤 종료를 확정하세요.', detail:'이 시나리오에서 라이벌은 구입하지 않습니다. 다음 자기 턴에는 구입 행동이 다시 주어집니다.'},
    {id:'01-06', type:'TA-2', event:'build', target:'#plan', allowed:['build'], goal:'일반 건물 건설', instruction:'5번 토지를 선택하고 일반 건물 건설을 확정하세요.', detail:'건설 비용이 자본에서 차감되며, 일반 건물은 다음 자기 턴부터 운영 수익을 얻을 수 있습니다.'},
    {id:'01-07', type:'TA-1', event:'read-building', target:'#deed', goal:'건물 증서 확인', instruction:'5번 증서에서 플레이어 소유 일반 건물을 확인하세요.', detail:'토지 매입, 구입 횟수 회복, 건물 건설까지 배웠습니다.'}
  ].map(step=>({chapter, safeSave:true, allowed:[], ...step}));

  function read(keyName) {
    try { return JSON.parse(localStorage.getItem(keyName)); }
    catch { return null; }
  }
  function valid(record) {
    if (!record || record.schemaVersion!==schemaVersion || record.contentVersion!==contentVersion ||
        typeof record.run!=='string') return false;
    if (!record.game) return record.step===steps[0].id && record.game===null;
    const game=record.game;
    return (record.step===null || steps.some(step=>step.id===record.step)) &&
      game.actor===1 && Array.isArray(game.board) && game.board.length===9 &&
      game.board.every((tile,index)=>tile && (tile.owner===0 || index===center && tile.owner===1)) &&
      [game.turnRecords,game.journal,game.evaluations,game.audit].every(Array.isArray) &&
      game.turnRecords.at(-1)?.actor===1 && [1,2].every(id=>Number.isSafeInteger(game.developers?.[id]?.cash));
  }
  function progress() {
    const record=read(key);
    return valid(record) ? record : null;
  }
  function completed() {
    const history=read(historyKey);
    return Array.isArray(history) && history.includes(chapter);
  }
  function noteCompletion() {
    const history=read(historyKey);
    const chapters=Array.isArray(history)?history:[];
    if (!chapters.includes(chapter)) localStorage.setItem(historyKey,JSON.stringify([...chapters,chapter]));
  }
  function prepare(intent) {
    if (!DeveloperMode.unlocked()) throw new Error('개발자 모드에 먼저 진입하세요.');
    if (intent==='resume') {
      const saved=progress();
      if (!saved) throw new Error('이어갈 저장 기록이 없습니다.');
      return saved.run;
    }
    if (!['new','restart'].includes(intent)) throw new Error('학습 실행을 선택하세요.');
    const run=crypto.randomUUID();
    localStorage.setItem(key,JSON.stringify({schemaVersion,contentVersion,run,step:steps[0].id,game:null,selected:null}));
    return run;
  }
  function open() {
    const run=new URLSearchParams(location.search).get('tutorial');
    if (!run || !DeveloperMode.unlocked()) return null;
    const record=progress();
    if (record?.run!==run) return null;
    if (record.game) record.game.currentTurn=record.game.turnRecords.at(-1);
    return record;
  }
  function save(record, game, selected) {
    if (!DeveloperMode.unlocked() || progress()?.run!==record.run) throw new Error('이 학습 실행은 더 이상 저장할 수 없습니다.');
    localStorage.setItem(key,JSON.stringify({...record,game,selected}));
    if (record.step===null) noteCompletion();
  }
  function current(record) {
    return steps.find(step=>step.id===record.step) ?? null;
  }
  function advance(record,event,game,selected,{result,cashBefore}={}) {
    const step=current(record);
    if (step?.event!==event || game.actor!==1) return false;
    const property=game.board[center];
    if (event==='select' && (selected!==center || !document.querySelector('#deed').textContent.includes(String(actionCost(center,'buy',game))+' G'))) return false;
    if (event==='read-land' && !(selected===center && property.owner===1 && property.type===undefined)) return false;
    if (event==='read-building' && !(selected===center && property.owner===1 && property.type===0)) return false;
    if (event==='turn' && !(game.turn>1 && !game.currentTurn.planUsed)) return false;
    if (event==='buy' || event==='build') {
      const entry=game.journal.at(-1);
      const category=event==='buy'?'land_purchase':'building_construction';
      if (!result?.ok || selected!==center || property.owner!==1 ||
          (event==='buy'?property.type!==undefined:property.type!==0) ||
          entry?.category!==category || entry.property!==center || entry.delta!==-result.cost ||
          game.developers[1].cash!==cashBefore-result.cost) return false;
    }
    record.step=steps[steps.indexOf(step)+1]?.id ?? null;
    return true;
  }
  return {center,steps,current,advance,prepare,open,save,progress,completed};
})();
