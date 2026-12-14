'use strict';

const GameSave = (() => {
  const version = 1;
  const key = mode=>'estate-tictactoe.play.'+mode;
  const date = value=>new Date(value).toLocaleString('ko-KR');
  const statuses = ['보고서','자유 행동','종료'];
  function checksum(value) {
    let hash=2166136261;
    for (let i=0;i<value.length;i++) hash=Math.imul(hash^value.charCodeAt(i),16777619);
    return (hash>>>0).toString(16);
  }
  function decode(record,slot) {
    if (record?.version!==version || record.id!==slot.id || record.mode!==slot.mode ||
        typeof record.payload!=='string' || checksum(record.payload)!==record.checksum ||
        !Number.isFinite(record.savedAt)) return null;
    try {
      const state=JSON.parse(record.payload);
      const game=state.game;
      const turn=game?.turnRecords?.at(-1);
      if (!game || ![1,2].includes(game.actor) || !Number.isSafeInteger(game.turn) ||
          !Array.isArray(game.board) || game.board.length!==9 ||
          !game.board.every(tile=>tile && [0,1,2].includes(tile.owner)) || !turn ||
          game.actor!==turn.actor || game.turn!==turn.turn || !statuses.includes(turn.status) ||
          !Array.isArray(turn.actions) || !Array.isArray(turn.entryIds) || !turn.report ||
          ![game.journal,game.evaluations,game.audit].every(Array.isArray) ||
          ![1,2].every(actor=>Number.isSafeInteger(game.developers?.[actor]?.cash))) return null;
      game.currentTurn=turn;
      return {...state,id:record.id,savedAt:record.savedAt};
    } catch { return null; }
  }
  function inspect(mode) {
    let raw;
    try { raw=localStorage.getItem(key(mode)); }
    catch { return {status:'unavailable'}; }
    if (raw===null) return {raw,status:'empty'};
    let slot;
    try { slot=JSON.parse(raw); }
    catch { return {raw,status:'invalid'}; }
    if (slot?.version!==version || slot.mode!==mode || typeof slot.id!=='string') return {raw,status:'invalid'};
    const current=decode(slot.current,slot);
    if (slot.ended || current?.game.result) return {raw,status:'ended',finished:current};
    if (current) return {raw,slot,status:'ready',state:current};
    const previous=decode(slot.previous,slot);
    if (previous && !previous.game.result) return {raw,slot,status:'recover',state:previous};
    return {raw,status:'invalid'};
  }
  function write(mode,expected,id,game,economy,view) {
    if (localStorage.getItem(key(mode))!==expected.raw) throw new Error('다른 화면에서 저장 상태가 변경되었습니다.');
    const payload=JSON.stringify({game:{...game,currentTurn:null},economy,view});
    const current={id,mode,version,savedAt:Date.now(),payload,checksum:checksum(payload)};
    const candidate={id,mode,version,ended:Boolean(game.result),current,previous:null};
    if (!decode(current,candidate)) throw new Error('기록할 게임 상태가 유효하지 않습니다.');
    if (!candidate.ended && expected.slot?.id===id) {
      candidate.previous=expected.status==='recover'?expected.slot.previous:expected.slot.current;
    }
    const raw=JSON.stringify(candidate);
    localStorage.setItem(key(mode),raw);
    return {raw,slot:candidate,status:game.result?'ended':'ready',state:{id,savedAt:current.savedAt}};
  }
  function errorMessage(error) {
    if (error.name==='QuotaExceededError') return '브라우저 저장 공간이 부족합니다.';
    if (error.name==='SecurityError') return '브라우저 저장소에 접근할 수 없습니다.';
    return error.message;
  }
  function displayDate(value) {
    const saved = new Date(value);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate()-1);
    const day = saved.toDateString();
    const time = saved.toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'});
    if (day===today.toDateString()) return '오늘 '+time;
    if (day===yesterday.toDateString()) return '어제 '+time;
    return saved.toLocaleDateString('ko-KR')+' '+time;
  }
  function message(slot) {
    if (slot.state) return `제${slot.state.game.turn}턴 · ${displayDate(slot.state.savedAt)}`+
      (slot.status==='recover'?' · 이전 저장본 복구 가능':'');
    return {ended:'종료된 게임',invalid:'저장본이 손상되었거나 호환되지 않습니다.',unavailable:'브라우저 저장소에 접근할 수 없습니다.',empty:'진행 중인 게임 없음'}[slot.status];
  }
  function replacementMessage(slot,gameName) {
    if (['empty','ended'].includes(slot.status)) return '';
    return message(slot)+' · '+gameName+'의 첫 저장이 성공하면 기존 진행을 교체합니다.';
  }
  function resumeButton(button,mode,launch) {
    const refresh=()=>{
      const slot=inspect(mode);
      button.disabled=!slot.state;
      button.querySelector('small').textContent=message(slot);
    };
    button.onclick=()=>{
      const slot=inspect(mode);
      if (!slot.state) return refresh();
      if (slot.status==='recover' && !confirm('최신 저장본을 읽을 수 없습니다. 최근 진행 일부가 사라질 수 있습니다. 이전 저장본을 복구할까요?')) return;
      try { launch(slot); }
      catch (error) { button.querySelector('small').textContent=errorMessage(error); }
    };
    window.addEventListener('pageshow',refresh);
    window.addEventListener('storage',refresh);
    refresh();
  }
  return {inspect,write,launchParameter:slot=>slot.status==='recover'?'recover':'resume',date,displayDate,errorMessage,replacementMessage,resumeButton};
})();
