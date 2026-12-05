'use strict';

const Tutorial = (() => {
  const key = 'estate-tictactoe.developer.tutorial.ch01';
  const historyKey = 'estate-tictactoe.developer.tutorial.completed';
  const center = 4;
  const chapters = ['CH01','CH02','CH03','CH04','CH05'];
  const schemaVersion = 3;
  const contentVersion = 'b-1';
  // C-section scenario foundation; chapter activation follows transaction/UI integration.
  const sectionC = ['CH06','CH07'];
  function isC(record) { return sectionC.includes(record.chapter); }
  function newSectionC() {
    const game=createGame();
    const {landPrices,buildCost,maintenance,trade,initialCash}=Config.economy;
    for (const [owner,indices] of [[1,[1,4]],[2,[3,8]]]) {
      for (const index of indices) game.board[index]={owner,type:0,status:'A',age:0,maintainedThisTurn:false,landBasis:landPrices[index],constructionBasis:buildCost};
    }
    const acquisition=Math.ceil((landPrices[8]+buildCost)*trade.buildingPrice.A);
    game.developers[1].cash=Math.max(initialCash,acquisition+Math.max(...landPrices)+buildCost+3*maintenance.D*5);
    beginTurn(game);
    return game;
  }

  // C-section curriculum definitions; activated only after engine and UI integration.
  const pendingCSteps = [
  {
    "id": "06-01",
    "type": "TA-1",
    "event": "read",
    "goal": "라이벌 정보 확인",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-02",
    "type": "TA-2",
    "event": "rival",
    "goal": "지정 라이벌 행동 확인",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-03",
    "type": "TA-2",
    "event": "list",
    "goal": "자기 건물 매물 등록",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-04",
    "type": "TA-1",
    "event": "read",
    "goal": "등록 후 소유권 유지 확인",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-05",
    "type": "TA-2",
    "event": "unlist",
    "goal": "매물 등록 취소",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-06",
    "type": "TA-2",
    "event": "trade",
    "goal": "라이벌 매물 확인",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-07",
    "type": "TA-3",
    "event": "purchase",
    "goal": "라이벌 건물 인수",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "06-08",
    "type": "TA-1",
    "event": "read",
    "goal": "토지와 건물 소유권 이전 확인",
    "chapter": "CH06",
    "safeSave": true
  },
  {
    "id": "07-01",
    "type": "TA-1",
    "event": "read",
    "goal": "한 줄의 건물 승리 조건",
    "chapter": "CH07",
    "safeSave": true
  },
  {
    "id": "07-02",
    "type": "TA-1",
    "event": "read",
    "goal": "미개발 토지는 승리 조건에서 제외",
    "chapter": "CH07",
    "safeSave": true
  },
  {
    "id": "07-03",
    "type": "TA-3",
    "event": "candidate",
    "goal": "승리 후보 확인",
    "chapter": "CH07",
    "safeSave": true
  },
  {
    "id": "07-04",
    "type": "TA-4",
    "event": "competition",
    "goal": "자유 경쟁 시작",
    "chapter": "CH07",
    "safeSave": true
  },
  {
    "id": "07-05",
    "type": "TA-4",
    "event": "win",
    "goal": "실제 승리 달성",
    "chapter": "CH07",
    "safeSave": true
  },
  {
    "id": "07-06",
    "type": "TA-1",
    "event": "outcome",
    "goal": "승리 결과 확인",
    "chapter": "CH07",
    "safeSave": true
  },
  {
    "id": "07-07",
    "type": "TA-1",
    "event": "read",
    "goal": "전체 학습 완료 확인",
    "chapter": "CH07",
    "safeSave": true
  }
];
  const cross = [1,3,4,5,7];
  const developmentSite = 7;
  const saleSite = 1;

  // TA-1 advances through an explanation. TA-2 requires the corresponding game event.
  const steps = [
    {id:'01-01', type:'TA-1', event:'read', target:'#tutorialNext', goal:'부동산 개발의 기초', instruction:'토지를 확보한 뒤 일반 건물을 건설합니다.', detail:'한 턴에는 토지 매입과 건물 건설 중 하나를 할 수 있습니다.'},
    {id:'01-02', type:'TA-2', event:'select', target:'[data-tile="4"]', goal:'중앙 토지 살펴보기', instruction:'게임판 중앙의 5번 토지를 선택하세요.', detail:'부동산 증서에서 현재 소유자와 토지 가격을 확인할 수 있습니다.'},
    {id:'01-03', type:'TA-2', event:'buy', target:'#plan', allowed:['buy'], goal:'토지 매입', instruction:'5번 토지의 매입을 확정하세요.', detail:'구입 메뉴나 빠른 행동을 이용할 수 있습니다. 취소하면 자본과 구입 횟수가 유지됩니다.'},
    {id:'01-04', type:'TA-1', event:'read-land', information:'#deed', goal:'내 토지 증서 읽기', instruction:'5번 증서에서 플레이어 소유와 미개발 상태를 확인하세요.', detail:'미개발 토지는 건물이 없어 운영 수익을 내지 않습니다.'},
    {id:'01-05', type:'TA-2', event:'turn', target:'#endTurn', goal:'다음 자기 턴 시작', instruction:'턴 종료 검토에서 관리 현황을 본 뒤 종료를 확정하세요.', detail:'이 시나리오에서 라이벌은 구입하지 않습니다. 다음 자기 턴에는 구입 행동이 다시 주어집니다.'},
    {id:'01-06', type:'TA-2', event:'build', target:'#plan', allowed:['build'], goal:'일반 건물 건설', instruction:'5번 토지를 선택하고 일반 건물 건설을 확정하세요.', detail:'건설 비용이 자본에서 차감되며, 일반 건물은 다음 자기 턴부터 운영 수익을 얻을 수 있습니다.'},
    {id:'01-07', type:'TA-1', event:'read-building', information:'#deed', goal:'건물 증서 확인', instruction:'5번 증서에서 플레이어 소유 일반 건물을 확인하세요.', detail:'토지 매입, 구입 횟수 회복, 건물 건설까지 배웠습니다.'},
    {id:'02-01',type:'TA-2',event:'turn',target:'#endTurn',goal:'운영 수익 받기',instruction:'턴을 종료하고 다음 자기 턴의 운영 수익을 확인하세요.'},
    {id:'02-02',type:'TA-1',event:'report',target:'#reopenReport',goal:'턴 시작 보고서 읽기',instruction:'보고서의 운영 수익과 투자금 탭을 모두 확인하세요.'},
    {id:'02-03',type:'TA-1',event:'read-management',information:'#deed',goal:'관리 상태와 비용',instruction:'5번 건물을 선택하고 등급, 이번 턴 관리 여부와 유지보수 비용을 확인하세요.'},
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
    {id:'03-07',type:'TA-1',event:'read-concept',target:'#tutorialConcept',goal:'현금의 유입과 유출',instruction:'개념 설명에서 A구간의 수입·지출과 현금 변화를 확인하세요.'},
    {id:'04-01', type:'TA-1', event:'read', target:'#board', goal:'부동산 개발의 확장', instruction:'십자형으로 공개한 토지, 일반 건물 두 개와 미개발 토지 한 개를 확인하세요.'},
    {id:'04-02', type:'TA-2', event:'prices', target:'#board', goal:'위치별 토지 가격 비교', instruction:'5번과 주변 토지 등 가격이 다른 두 곳의 증서를 확인하세요.'},
    {id:'04-03', type:'TA-3', event:'buy', target:'[data-tile="7"]', allowed:['buy'], goal:'추가 토지 매입', instruction:'8번 빈 토지를 선택하고 실제 매입을 확정하세요.'},
    {id:'04-04', type:'TA-3', event:'build', target:'[data-tile="7"]', allowed:['build'], goal:'추가 일반 건물 건설', instruction:'다음 자기 턴의 8번 토지에 일반 건물을 건설하세요.'},
    {id:'04-05', type:'TA-2', event:'sell', target:'[data-tile="1"]', allowed:['sell'], goal:'미개발 토지 매각', instruction:'2번 토지를 선택하고 관리 메뉴에서 시스템 매각을 확정하세요.'},
    {id:'04-06', type:'TA-2', event:'management', target:'[data-system="status"]', goal:'관리 현황표 읽기', instruction:'현황표에서 보유 건물별 등급, 관리 여부와 비용을 확인하세요.'},
    {id:'04-07', type:'TA-3', event:'batch', target:'[data-system="status"]', allowed:['maintain'], goal:'복수 건물 유지보수', instruction:'관리 현황표에서 복수 또는 전체를 선택하여 두 개 이상 유지보수하세요.'},
    {id:'04-08', type:'TA-1', event:'read', target:'[data-system="status"]', goal:'이번 턴 관리 결과', instruction:'현황표에서 완료와 미이행을 비교하고 설명을 확인하세요.'},
    {id:'05-01', type:'TA-1', event:'read', target:'#tutorialConcept', goal:'특수 건물 살펴보기', instruction:'전체 게임판과 개념 설명에서 일반·특수 건물의 차이를 확인하세요.'},
    {id:'05-02', type:'TA-3', event:'convert', target:'#manage', allowed:['convert','maintain'], goal:'일반 건물의 용도 전환', instruction:'업무·상업·주거용을 하나씩 확보하세요. 작업 재화를 사용했다면 다음 자기 턴을 진행하세요.'},
    {id:'05-03', type:'TA-2', event:'read', information:'#deed', goal:'주거용 건물의 입주민', instruction:'주거용 건물의 증서에서 입주민과 최대 수용 인원을 확인하세요.'},
    {id:'05-04', type:'TA-2', event:'read', information:'#deed', goal:'업무용 건물의 영향력', instruction:'업무용 건물의 증서에서 영향력 보기를 열고 주거용 건물과의 관계를 확인하세요.'},
    {id:'05-05', type:'TA-2', event:'read', information:'#deed', goal:'상업용 건물의 수요', instruction:'상업용 건물의 증서에서 주변 주거 입주민, 유효 수요와 운영 수익을 확인하세요.'},
    {id:'05-06', type:'TA-2', event:'read', target:'#tutorialConcept', goal:'거리와 영향력 비교', instruction:'개념 설명에서 인접·대각선·두 칸 이상 거리를 각각 비교하세요.'},
    {id:'05-07', type:'TA-3', event:'remodel', target:'#manage', allowed:['remodel','maintain'], goal:'특수 건물 리모델링', instruction:'특수 건물을 하나 선택해 리모델링한 뒤 실제 강화 결과를 확인하세요.'},
    {id:'05-08', type:'TA-1', event:'read', target:'#turn', goal:'턴당 작업 제한', instruction:'리모델링에 작업 재화를 사용한 상태와 다음 자기 턴 회복 시점을 확인하세요.'},
    {id:'05-09', type:'TA-2', event:'effect', target:'#endTurn', allowed:['maintain'], goal:'다음 턴에 적용된 효과', instruction:'다음 자기 턴을 진행한 뒤 시작 보고서의 운영 수익과 강화 효과를 확인하세요.'}
  ].map(step=>({chapter:'CH'+step.id.slice(0,2), safeSave:true, allowed:[], ...step}));
  const chapterSteps = chapter=>steps.filter(step=>step.chapter===chapter);

  function progressCount(record) {
    if (!record) return 0;
    return record.step===null ? steps.findLastIndex(step=>step.chapter===record.chapter)+1
      : steps.findIndex(step=>step.id===record.step);
  }

  function isB(record) { return ['CH04','CH05'].includes(record.chapter); }
  function revealed(record,index) {
    return isC(record) || record.chapter==='CH05' || (record.chapter==='CH04' ? cross.includes(index) : index===center);
  }
  function newSectionB() {
    const game=createGame();
    const {landPrices,buildCost,conversion,remodeling,maintenance}=Config.economy;
    const reserves={land:landPrices[developmentSite],build:buildCost,
      conversion:Object.values(conversion).reduce((total,cost)=>total+cost,0),
      remodel:remodeling[0],maintenance:3*maintenance.D*5};
    game.developers[1].cash=Object.values(reserves).reduce((total,cost)=>total+cost,0);
    game.board[saleSite]={owner:1,landBasis:landPrices[saleSite]};
    for (const index of [3,4]) {
      game.board[index]={owner:1,type:0,status:'A',age:0,maintainedThisTurn:false,
        landBasis:landPrices[index],constructionBasis:buildCost};
    }
    beginTurn(game);
    return game;
  }
  function allows(record,index,action,type) {
    if (!current(record)?.allowed.includes(action) || record.result || !revealed(record,index)) return false;
    if (!isB(record)) return index===center;
    if (['buy','build'].includes(action)) return index===developmentSite;
    if (action==='sell') return index===saleSite;
    if (action==='convert' && type!==undefined) return !record.converted?.includes(type);
    return action!=='maintain' || record.step!=='04-07';
  }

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
      game.board.every((tile,index)=>tile && (tile.owner===0 || revealed(record,index) && (tile.owner===1 || isC(record) && tile.owner===2))) &&
      [game.turnRecords,game.journal,game.evaluations,game.audit].every(Array.isArray) &&
      game.turnRecords.at(-1)?.actor===1 && [1,2].every(id=>Number.isSafeInteger(game.developers?.[id]?.cash));
  }
  function progress() {
    let record=read(key);
    if (record?.schemaVersion===1 && record.contentVersion==='ch01-1') {
      record={...record,schemaVersion,contentVersion,chapter:'CH01'};
    }
    if (record?.schemaVersion===2 && record.contentVersion==='a-1') record={...record,schemaVersion,contentVersion};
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
    if (record.step===null && record.chapter==='CH05' && !history.includes('B')) history.push('B');
    localStorage.setItem(key,JSON.stringify({...record,game,selected,history}));
    record.history=history;
  }
  function continueChapter(record, game, selected) {
    const chapter=chapters[chapters.indexOf(record.chapter)+1];
    if (record.step!==null || !chapter) return false;
    const entry=JSON.parse(JSON.stringify({game,selected}));
    const next={schemaVersion,contentVersion,run:record.run,history:record.history,chapter,entry,step:chapterSteps(chapter)[0].id};
    save(next,game,selected);
    Object.assign(record,next);
    return true;
  }
  function current(record) {
    return steps.find(step=>step.id===record.step) ?? null;
  }
  function nextStep(record,step) {
    for (const key of ['result','visited','reportTab','system','comparing','distance']) delete record[key];
    const sequence=chapterSteps(record.chapter);
    record.step=sequence[sequence.indexOf(step)+1]?.id ?? null;
    return true;
  }
  function advanceB(record,step,game,{result,cashBefore,index,type,before,indices,visible}={}) {
    if (record.result) {
      if (!visible) return false;
      if (step.event==='convert') {
        delete record.result;
        if (record.converted.length===3) record.convertedAt=game.turn;
        return true;
      }
      return nextStep(record,step);
    }
    if (step.event==='convert' && visible && record.convertedAt<game.turn) return nextStep(record,step);
    const entry=game.journal.at(-1);
    const property=game.board[index];
    const completed={
      buy:()=>index===developmentSite && property.owner===1 && property.type===undefined,
      build:()=>index===developmentSite && property.type===0 && !game.result &&
        game.board.filter(tile=>tile.owner===1 && tile.type===0).length===3,
      sell:()=>index===saleSite && property.owner===0 && entry.delta===Math.floor(before.landBasis*Config.economy.trade.landRefund),
      convert:()=>property.owner===1 && property.type===type && before.type===0 && !developer(game).work,
      remodel:()=>property.owner===1 && property.level===(before.level ?? 0)+1 && !developer(game).work
    };
    const category={buy:'land_purchase',build:'building_construction',sell:'sale_proceeds',convert:'conversion',remodel:'remodel'};
    if (step.event==='batch') {
      if (!result?.ok || indices.length<2 || cashBefore-developer(game).cash!==result.cost ||
          !game.journal.slice(-indices.length).every(post=>post.actor===1 && post.category==='maintenance_cost' &&
            indices.includes(post.property) && game.board[post.property].maintainedThisTurn)) return false;
      record.result={indices,cost:result.cost};
    } else if (category[step.event]) {
      if (!result?.ok || entry?.category!==category[step.event] || entry.property!==index ||
          entry.actor!==1 || developer(game).cash!==cashBefore+entry.delta ||
          (step.event!=='sell' && entry.delta!==-result.cost) || !completed[step.event]()) return false;
      record.result={indices:[index],cost:Math.abs(entry.delta),before,entry:entry.id};
      if (step.event==='convert') record.converted=[...(record.converted ?? []),type];
      if (step.event==='remodel') record.remodel={index,before,turn:game.turn};
    } else return visible ? nextStep(record,step) : false;
    return true;
  }
  function advance(record,event,game,selected,data={}) {
    const step=current(record);
    if (step?.event!==event || game.actor!==1) return false;
    if (isB(record)) return advanceB(record,step,game,data);
    const {result,cashBefore,previous,visible=false}=data;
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
    return nextStep(record,step);
  }
  return {center,steps,progressCount,isB,isC,revealed,newSectionB,newSectionC,allows,chapters,chapterSteps,continueChapter,current,advance,prepare,open,save,progress,completed};
})();
