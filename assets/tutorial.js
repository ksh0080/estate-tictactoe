'use strict';

const Tutorial = (() => {
  const key = 'estate-tictactoe.developer.tutorial.ch01';
  const historyKey = 'estate-tictactoe.developer.tutorial.completed';
  const center = 4;
  const chapters = ['CH01','CH02','CH03'];
  const schemaVersion = 2;
  const contentVersion = 'a-1';

  // TA-1 advances through an explanation. TA-2 requires the corresponding game event.
  const steps = [
    {id:'01-01', type:'TA-1', event:'read', target:'#tutorialNext', goal:'부동산 개발의 기초', instruction:'토지를 확보한 뒤 일반 건물을 건설합니다.', detail:'한 턴에는 토지 매입과 건물 건설 중 하나를 할 수 있습니다.'},
    {id:'01-02', type:'TA-2', event:'select', target:'[data-tile="4"]', goal:'중앙 토지 살펴보기', instruction:'게임판 중앙의 5번 토지를 선택하세요.', detail:'부동산 증서에서 현재 소유자와 토지 가격을 확인할 수 있습니다.'},
    {id:'01-03', type:'TA-2', event:'buy', target:'#plan', allowed:['buy'], goal:'토지 매입', instruction:'5번 토지의 매입을 확정하세요.', detail:'구입 메뉴나 빠른 행동을 이용할 수 있습니다. 취소하면 자본과 구입 횟수가 유지됩니다.'},
    {id:'01-04', type:'TA-1', event:'read-land', target:'#deed', goal:'내 토지 증서 읽기', instruction:'5번 증서에서 플레이어 소유와 미개발 상태를 확인하세요.', detail:'미개발 토지는 건물이 없어 운영 수익을 내지 않습니다.'},
    {id:'01-05', type:'TA-2', event:'turn', target:'#endTurn', goal:'다음 자기 턴 시작', instruction:'턴 종료 검토에서 관리 현황을 본 뒤 종료를 확정하세요.', detail:'이 시나리오에서 라이벌은 구입하지 않습니다. 다음 자기 턴에는 구입 행동이 다시 주어집니다.'},
    {id:'01-06', type:'TA-2', event:'build', target:'#plan', allowed:['build'], goal:'일반 건물 건설', instruction:'5번 토지를 선택하고 일반 건물 건설을 확정하세요.', detail:'건설 비용이 자본에서 차감되며, 일반 건물은 다음 자기 턴부터 운영 수익을 얻을 수 있습니다.'},
    {id:'01-07', type:'TA-1', event:'read-building', target:'#deed', goal:'건물 증서 확인', instruction:'5번 증서에서 플레이어 소유 일반 건물을 확인하세요.', detail:'토지 매입, 구입 횟수 회복, 건물 건설까지 배웠습니다.'},
    {id:'02-01',type:'TA-2',event:'turn',target:'#endTurn',goal:'운영 수익 받기',instruction:'턴을 종료하고 다음 자기 턴의 운영 수익을 확인하세요.'},
    {id:'02-02',type:'TA-1',event:'report',target:'#reopenReport',goal:'턴 시작 보고서 읽기',instruction:'보고서의 운영 수익과 투자금 탭을 모두 확인하세요.'},
    {id:'02-03',type:'TA-1',event:'read-management',target:'[data-tile="4"]',goal:'관리 상태와 비용',instruction:'5번 건물을 선택하고 등급, 이번 턴 관리 여부와 유지보수 비용을 확인하세요.'},
    {id:'02-04',type:'TA-2',event:'maintain',target:'#manage',allowed:['maintain'],goal:'건물 유지보수',instruction:'5번 건물의 유지보수를 확정한 뒤 실제 결과를 확인하세요.'},
    {id:'02-05',type:'TA-2',event:'turn',target:'#endTurn',goal:'관리 생략의 결과',instruction:'유지보수 없이 턴을 진행하여 등급이 내려가는 것을 확인하세요.',detail:'유지보수를 이미 완료한 턴은 관리 생략으로 계산되지 않습니다. 등급이 그대로라면 다음 턴도 진행하세요.'},
    {id:'02-06',type:'TA-1',event:'read-concept',target:'#tutorialConcept',goal:'A~D 관리 등급 비교',instruction:'개념 설명에서 등급별 운영과 투자 차이를 확인하세요.'},
    {id:'02-07',type:'TA-1',event:'read-concept',target:'#tutorialConcept',goal:'D등급의 운영 중단',instruction:'개념 설명에서 운영 수익과 특수 건물 영향력 중단을 확인하세요.'},
    {id:'02-08',type:'TA-2',event:'maintain',target:'#manage',allowed:['maintain'],goal:'유지보수로 복구',instruction:'관리 상태가 저하된 5번 건물을 유지보수하고 결과를 확인하세요.'},
    {id:'03-01',type:'TA-1',event:'read-payment',target:'#tutorialNext',goal:'실제 투자금 확인',instruction:'지급 기록과 지급 후 자본을 확인하세요.'},
    {id:'03-02',type:'TA-2',event:'invest',target:'[data-system="invest"]',goal:'투자 평가서 열기',instruction:'투자 버튼을 눌러 실제 평가 정보를 확인하세요.'},
    {id:'03-03',type:'TA-1',event:'read-invest',target:'[data-iv="2"]',goal:'평가와 지급 시점',instruction:'투자 평가서의 IV-2에서 투자 정보를 확인하고 문서를 닫으세요.'},
    {id:'03-04',type:'TA-2',event:'ledger',target:'[data-system="ledger"]',goal:'회계 장부 열기',instruction:'회계 장부에서 현재 게임의 기록을 확인하세요.'},
    {id:'03-05',type:'TA-2',event:'journal',target:'[data-ac="5"]',goal:'실제 거래 기록 확인',instruction:'회계 장부 AC-5에서 토지 매입, 건설, 유지보수 기록을 확인하세요.'},
    {id:'03-06',type:'TA-1',event:'read-assets',target:'#tutorialNext',goal:'현금과 부동산 자산',instruction:'현재 현금과 5번 부동산의 취득·공사 원가를 비교하세요.'},
    {id:'03-07',type:'TA-1',event:'read-concept',target:'#tutorialConcept',goal:'현금의 유입과 유출',instruction:'개념 설명에서 A구간의 수입·지출과 현금 변화를 확인하세요.'}
  ].map(step=>({chapter:'CH'+step.id.slice(0,2), safeSave:true, allowed:[], ...step}));
  const chapterSteps = chapter=>steps.filter(step=>step.chapter===chapter);

  function read(keyName) {
    try { return JSON.parse(localStorage.getItem(keyName)); }
    catch { return null; }
  }
  function valid(record) {
    if (!record || record.schemaVersion!==schemaVersion || record.contentVersion!==contentVersion ||
        typeof record.run!=='string' || !chapters.includes(record.chapter)) return false;
    if (!record.game) return record.step===steps[0].id && record.game===null;
    const game=record.game;
    return (record.step===null || chapterSteps(record.chapter).some(step=>step.id===record.step)) &&
      game.actor===1 && Array.isArray(game.board) && game.board.length===9 &&
      game.board.every((tile,index)=>tile && (tile.owner===0 || index===center && tile.owner===1)) &&
      [game.turnRecords,game.journal,game.evaluations,game.audit].every(Array.isArray) &&
      game.turnRecords.at(-1)?.actor===1 && [1,2].every(id=>Number.isSafeInteger(game.developers?.[id]?.cash));
  }
  function progress() {
    let record=read(key);
    if (record?.schemaVersion===1 && record.contentVersion==='ch01-1') {
      record={...record,schemaVersion,contentVersion,chapter:'CH01'};
    }
    return valid(record) ? record : null;
  }
  function completionHistory(record) {
    const legacy=read(historyKey);
    return [...new Set([
      ...(Array.isArray(legacy)?legacy:[]),
      ...(Array.isArray(record?.history)?record.history:[])
    ])];
  }
  function completed(chapter='CH01') {
    return completionHistory(progress()).includes(chapter);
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
    const saved=progress();
    const chapter=intent==='restart' ? saved?.chapter ?? 'CH01' : 'CH01';
    const entry=intent==='restart' ? saved?.entry ?? null : null;
    const history=completionHistory(saved);
    localStorage.setItem(key,JSON.stringify({schemaVersion,contentVersion,run,chapter,
      step:chapterSteps(chapter)[0].id,entry,history,game:entry?.game ?? null,selected:entry?.selected ?? null}));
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
    const history=completionHistory(record);
    if (record.step===null && !history.includes(record.chapter)) history.push(record.chapter);
    if (record.step===null && record.chapter==='CH03' && !history.includes('A')) history.push('A');
    localStorage.setItem(key,JSON.stringify({...record,game,selected,history}));
    record.history=history;
  }
  function continueChapter(record, game, selected) {
    const chapter=chapters[chapters.indexOf(record.chapter)+1];
    if (record.step!==null || !chapter) return false;
    const entry=JSON.parse(JSON.stringify({game,selected}));
    const next={...record,chapter,entry,step:chapterSteps(chapter)[0].id};
    save(next,game,selected);
    Object.assign(record,next);
    return true;
  }
  function current(record) {
    return steps.find(step=>step.id===record.step) ?? null;
  }
  function advance(record,event,game,selected,{result,cashBefore,previous,visible=false}={}) {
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
    if (step.id==='02-01') {
      const report=game.currentTurn.report;
      if (!(game.turn>previous?.turn && report.operatingEntries.some(entry=>
        entry.property===center && entry.delta>0 && game.journal.some(post=>post.id===entry.id)) &&
        report.cashAfterPayment===previous.cash+report.operatingTotal+(report.investment?.delta ?? 0) &&
        game.developers[1].cash===report.cashAfterPayment)) return false;
    }
    if (step.id==='02-05' && !(game.turn>previous?.turn && !previous.maintained &&
        GRADES.indexOf(property.status)>GRADES.indexOf(previous.grade))) return false;
    if (event==='maintain') {
      if (!record.result) {
        const entry=game.journal.at(-1);
        if (!result?.ok || property.owner!==1 || property.status!=='A' || !property.maintainedThisTurn ||
            entry?.category!=='maintenance_cost' || entry.property!==center || entry.delta!==-result.cost ||
            game.developers[1].cash!==cashBefore-result.cost) return false;
        record.result={cost:result.cost,cash:game.developers[1].cash};
        return true;
      }
      if (!visible) return false;
    }
    if (step.chapter!=='CH01' && !['turn','maintain'].includes(event) && !visible) return false;
    delete record.result;
    delete record.visited;
    delete record.reportTab;
    delete record.system;
    const sequence=chapterSteps(record.chapter);
    record.step=sequence[sequence.indexOf(step)+1]?.id ?? null;
    return true;
  }
  return {center,steps,chapters,chapterSteps,continueChapter,current,advance,prepare,open,save,progress,completed};
})();
