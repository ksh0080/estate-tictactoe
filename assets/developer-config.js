'use strict';

const DeveloperMode = (() => {
  const accessCode = 'DMTEST';
  const version = 1;
  const storageKey = 'estate-tictactoe.developer.settings';
  const sessionKey = 'estate-tictactoe.developer.session';
  const snapshotPrefix = 'estate-tictactoe.developer.game.';
  const groups = [
    ['01','초기 설정'],['02','토지'],['03','건설'],['04','운영 수익'],['05','투자'],
    ['06','유지보수'],['07','용도 전환'],['08','리모델링'],['09','특수 건물'],['10','영향력'],['11','거래']
  ];
  const fields = [];
  function field(group, path, label, unit, description, {min=0, max=1000000, decimal=false}={}) {
    fields.push({group,path,label,unit,description,min,max,decimal:decimal || unit==='%'});
  }
  const eachGrade = (group, path, label, unit, description, grades='ABCD') => {
    for (const grade of grades) field(group,path+'.'+grade,label+' '+grade+'등급',unit,description);
  };
  const types = ['업무','상업','주거'];
  field('01','initialCash','시드머니','G','두 개발자의 시작 장부 잔액');
  field('01','investment.initial.amount','초기 투자금','G','각 개발자의 첫 자기 턴 지급액');
  for (let i=0; i<9; i++) field('02','landPrices.'+i,(i+1)+'번 토지 가격','G','해당 칸의 미소유 토지 매입 비용');
  field('02','trade.landRefund','토지 매각 환급률','%','미개발 토지 원가에 적용하는 환급률');
  field('03','buildCost','일반 건설비','G','일반 건물 한 채의 건설 비용 및 AI 비용 비교 기준',{min:1});
  field('04','rent','일반 기본 수익','G/턴','관리 보정 전 기본 수익');
  ['office','commercial','residential'].forEach((key,i)=>field('04',key+'.base',types[i]+' 기본 수익','G/턴','관리 및 특수 효과 적용 전 기본 수익'));
  field('05','investment.cap','후속 투자 상한','G','후속 평가 점수와 지급액의 기준 상한',{min:1});
  const weights = {
    assetValue:'보유 자산', operatingProfitability:'운영 수익', management:'관리 상태',
    financialStability:'재무 안정', growthPotential:'개발 잠재력', development:'개발 실적'
  };
  for (const [key,label] of Object.entries(weights)) field('05','investment.weights.'+key,label+' 가중치','계수','평가 항목을 투자 점수로 환산',{decimal:true,max:1000});
  for (const grade of 'ABC') field('05','investment.scoreGrades.'+grade,grade+'등급 점수 하한','점','백분 척도 평가 등급 경계',{max:100});
  eachGrade('05','gradeInvestment','투자 적용률','%','건물 관리 등급에 따른 후속 투자 제한','ABC');
  eachGrade('06','maintenance','유지보수 비용','G','관리 등급별 유지보수 비용');
  eachGrade('06','gradeRevenue','수익 적용률','%','관리 등급별 운영 수익 배율','ABC');
  eachGrade('06','gradeImpact','업무 영향 적용률','%','업무 건물 관리 등급별 영향 배율','ABC');
  field('06','graceTurns','등급 하락 유예','자기 턴','미관리 건물이 등급 하락을 시작하는 건물 연령');
  types.forEach((label,i)=>field('07','conversion.'+(i+1),label+' 전환 비용','G','일반 건물의 특수 용도 전환 비용'));
  ['I','II','III'].forEach((level,i)=>field('08','remodeling.'+i,level+'단계 비용','G','해당 단계로 올리는 비용'));
  field('08','office.boost','업무 단계당 강화','명','단계당 추가 입주민 영향');
  field('08','commercial.boost','상업 단계당 강화','G/수요','단계당 추가 수요 단위 수익');
  field('08','residential.boost','주거 단계당 강화','G/명','단계당 추가 입주민 단위 수익');
  field('09','office.residents','업무 기본 입주민 효과','명','거리 및 관리 보정 전 입주민 증가 효과');
  field('09','commercial.capacity','상업 수용량','수요','상업 건물 한 채가 처리하는 수요 상한');
  field('09','commercial.rate','상업 단위 수익','G/수요','실제로 처리한 수요 한 단위의 수익');
  field('09','residential.residents','주거 기본 입주민','명','업무 영향 적용 전 입주민');
  field('09','residential.capacity','주거 최대 수용량','명','주거 건물 한 채의 수용 상한');
  field('09','residential.rate','주거 단위 수익','G/명','실제 입주민 한 명의 수익');
  for (const offset of ['1,0','1,1','2,0','2,2']) field('10','distance.'+offset,'거리 '+offset,'%', '업무→주거 및 주거→상업 영향 배율');
  eachGrade('11','trade.buildingPrice','건물 매물가 배율','%','토지·공사·강화 원가에 적용하는 등록가 배율');

  const readPath = (object,path) => path.split('.').reduce((value,key)=>value?.[key],object);
  function writePath(object,path,value) {
    const keys=path.split('.');
    const key=keys.pop();
    keys.reduce((target,part)=>target[part],object)[key]=value;
  }
  const display = (field,value) => field.unit==='%' ? Number((value*100).toPrecision(15)) : value;
  const fromInput = (field,value) => value.trim()==='' ? NaN : field.unit==='%' ? Number(value)/100 : Number(value);
  function validNumber(field,value) {
    const max=field.unit==='%' ? 1 : field.max;
    return Number.isFinite(value) && value>=field.min && value<=max && (field.decimal || Number.isSafeInteger(value));
  }
  function dependencyError(economy) {
    if (economy.residential.residents>economy.residential.capacity) return '주거 기본 입주민은 최대 수용량 이하여야 합니다.';
    const {A,B,C}=economy.investment.scoreGrades;
    if (!(A>B && B>C)) return '투자 등급 점수 하한은 A, B, C 순으로 작아야 합니다.';
    return '';
  }
  function sameShape(value,base) {
    if (base===null || typeof base!=='object') return typeof value===typeof base && (base!==null || value===null);
    if (!value || typeof value!=='object' || Array.isArray(value)!==Array.isArray(base)) return false;
    const keys=Object.keys(base);
    return Object.keys(value).length===keys.length && keys.every(key=>Object.hasOwn(value,key) && sameShape(value[key],base[key]));
  }
  function validate(value,defaults) {
    if (!sameShape(value,defaults)) throw new Error('설정 형식이 올바르지 않습니다.');
    const result=structuredClone(defaults);
    for (const field of fields) {
      const number=readPath(value,field.path);
      if (!validNumber(field,number)) throw new Error(field.label+' 값을 확인하세요.');
      writePath(result,field.path,number);
    }
    const error=dependencyError(result);
    if (error) throw new Error(error);
    return result;
  }
  function restore(storage,key,defaults) {
    const raw=storage.getItem(key);
    if (raw===null) return null;
    const record=JSON.parse(raw);
    if (record?.schemaVersion!==version) throw new Error('지원하지 않는 설정 버전입니다.');
    return validate(record.economy,defaults);
  }
  function load(defaults) {
    try { return {economy:restore(localStorage,storageKey,defaults) ?? structuredClone(defaults),warning:''}; }
    catch { return {economy:structuredClone(defaults),warning:'저장된 설정을 읽을 수 없어 기본값을 불러왔습니다.'}; }
  }
  const serialize = economy => JSON.stringify({schemaVersion:version,economy});
  function save(economy,defaults) {
    localStorage.setItem(storageKey,serialize(validate(economy,defaults)));
  }
  function unlock(code) {
    if (code!==accessCode) return false;
    sessionStorage.setItem(sessionKey,'1');
    return true;
  }
  function unlocked() {
    try { return sessionStorage.getItem(sessionKey)==='1'; }
    catch { return false; }
  }
  function leave() {
    sessionStorage.removeItem(sessionKey);
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(snapshotPrefix)) sessionStorage.removeItem(key);
    }
  }
  function launch(gameURL,economy,defaults) {
    if (!unlocked()) throw new Error('설정에서 개발자 모드에 다시 진입하세요.');
    const id=crypto.randomUUID();
    sessionStorage.setItem(snapshotPrefix+id,serialize(validate(economy,defaults)));
    const url=new URL(gameURL,location.href);
    url.searchParams.set('developer',id);
    return url;
  }
  function snapshot(defaults) {
    if (!unlocked()) return null;
    const id=new URLSearchParams(location.search).get('developer');
    if (!id || !/^[0-9a-f-]{36}$/.test(id)) return null;
    try { return restore(sessionStorage,snapshotPrefix+id,defaults); }
    catch { return null; }
  }
  function exportData(economy,config) {
    const defaults=config.economy;
    const current=validate(economy,defaults);
    const changes=fields.flatMap(field=>{
      const before=readPath(defaults,field.path);
      const after=readPath(current,field.path);
      return before===after ? [] : [{path:'Config.economy.'+field.path,label:field.label,before,after,unit:field.unit,
        displayBefore:display(field,before),displayAfter:display(field,after)}];
    });
    return {project:'Estate Tic-Tac-Toe',gameVersion:config.version,schemaVersion:version,
      exportedAt:new Date().toISOString(),mode:'developer',defaults,current,changes};
  }
  return {groups,fields,readPath,writePath,display,fromInput,validNumber,validate,load,save,unlock,unlocked,leave,launch,snapshot,exportData};
})();
