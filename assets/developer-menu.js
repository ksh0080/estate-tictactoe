'use strict';

if (!DeveloperMode.unlocked()) location.replace('../settings/');
else initializeDeveloperMenu();

function initializeDeveloperMenu() {
  const mode=DeveloperMode;
  const defaults=DefaultConfig.economy;
  const home=document.querySelector('#home');
  const balance=document.querySelector('#balance');
  const form=document.querySelector('#balanceForm');
  const status=document.querySelector('#balanceStatus');
  const message=document.querySelector('#balanceMessage');
  const homeMessage=document.querySelector('#developerHomeMessage');
  const exportDialog=document.querySelector('#developerExport');
  const exportText=document.querySelector('#exportText');
  const exportMessage=document.querySelector('#exportMessage');
  const loaded=mode.load(defaults);
  let saved=loaded.economy;
  let dirty=false;
  const inputs=new Map();
  for (const [group,name] of mode.groups) {
    const section=document.createElement('details');
    section.open=group==='01';
    section.innerHTML='<summary>DM-'+group+' · '+name+'</summary>';
    for (const field of mode.fields.filter(item=>item.group===group)) {
      const row=document.createElement('div');
      row.className='developer-field';
      const id='balance-'+field.path;
      const defaultValue=mode.display(field,mode.readPath(defaults,field.path));
      row.innerHTML=`<label for="${id}">${field.label}</label>
        <small id="${id}-help">기본값 ${defaultValue} ${field.unit} · ${field.description}</small>
        <div class="developer-controls">
          <input id="${id}" type="number" step="${field.decimal?'any':'1'}" min="${field.min}"
            max="${field.unit==='%'?1e2:field.max}" required aria-describedby="${id}-help">
          <span>${field.unit}</span>
          <button type="button" data-reset="${field.path}" aria-label="${field.label} 기본값 복원">복원</button>
          <span data-changed hidden>변경</span>
        </div>`;
      const input=row.querySelector('input');
      input.value=String(mode.display(field,mode.readPath(saved,field.path)));
      inputs.set(field.path,{field,input,row,section});
      section.append(row);
    }
    document.querySelector('#balanceGroups').append(section);
  }

  function update() {
    dirty=false;
    for (const [path,{field,input,row}] of inputs) {
      const value=mode.fromInput(field,input.value);
      const stored=mode.readPath(saved,path);
      const changed=value!==mode.readPath(defaults,path);
      const valid=mode.validNumber(field,value) && !input.validity.badInput;
      dirty ||= value!==stored;
      row.classList.toggle('changed',changed);
      row.querySelector('[data-changed]').hidden=!changed;
      input.setAttribute('aria-invalid',String(!valid));
    }
    status.textContent=dirty?'저장하지 않은 변경사항이 있습니다.':'저장하지 않은 변경사항이 없습니다.';
  }
  function readDraft() {
    const draft=structuredClone(defaults);
    for (const {field,input,section} of inputs.values()) {
      const value=mode.fromInput(field,input.value);
      if (!mode.validNumber(field,value) || input.validity.badInput) {
        section.open=true;
        input.focus();
        throw new Error(field.label+'의 허용 범위를 확인하세요.');
      }
      mode.writePath(draft,field.path,value);
    }
    return mode.validate(draft,defaults);
  }
  function showBalance(open,event) {
    home.hidden=open;
    balance.hidden=!open;
    if (!open) homeMessage.textContent=dirty?'저장하지 않은 설정이 있습니다. 게임에는 마지막 저장값을 사용합니다.':loaded.warning;
    if (event.detail===0) document.querySelector(open?'#backToDeveloper':'#openBalance').focus({preventScroll:true});
    window.scrollTo(0,0);
  }

  document.querySelector('#developerVersion').textContent='VERSION '+DefaultConfig.version;
  document.querySelector('#openBalance').onclick=event=>showBalance(true,event);
  document.querySelector('#backToDeveloper').onclick=event=>showBalance(false,event);
  document.querySelector('#exitDeveloper').onclick=()=>{
    if (dirty && !confirm('저장하지 않은 변경사항을 버리고 일반 모드로 복귀할까요?')) return;
    DeveloperMode.leave();
    dirty=false;
    location.assign('../');
  };
  document.querySelector('#startTest').onclick=()=>{
    try { location.assign(mode.launch('../game/',saved,defaults)); }
    catch (error) { homeMessage.textContent=error.message; }
  };
  window.addEventListener('beforeunload',event=>{
    if (dirty) event.preventDefault();
  });
  window.addEventListener('pageshow',()=>{
    if (!mode.unlocked()) location.replace('../settings/');
  });

  form.addEventListener('input',()=>{
    message.textContent='';
    update();
  });
  form.addEventListener('click',event=>{
    const path=event.target.dataset.reset;
    if (!path) return;
    const {field,input}=inputs.get(path);
    input.value=String(mode.display(field,mode.readPath(defaults,path)));
    message.textContent='';
    update();
  });
  document.querySelector('#resetBalance').onclick=()=>{
    for (const [path,{field,input}] of inputs) input.value=String(mode.display(field,mode.readPath(defaults,path)));
    message.textContent='기본값을 불러왔습니다. 적용하려면 설정을 저장하세요.';
    update();
  };
  form.addEventListener('submit',event=>{
    event.preventDefault();
    try {
      const draft=readDraft();
      mode.save(draft,defaults);
      saved=draft;
      loaded.warning='';
      message.textContent='다음 테스트 게임에 사용할 설정을 저장했습니다.';
      update();
    } catch (error) { message.textContent=error.message; }
  });

  for (const button of document.querySelectorAll('[data-export]')) button.onclick=()=>{
    try {
      const economy=balance.hidden?saved:readDraft();
      exportText.value=JSON.stringify(mode.exportData(economy,DefaultConfig),null,2);
      exportMessage.textContent='';
      exportDialog.showModal();
    } catch (error) { message.textContent=error.message; }
  };
  document.querySelector('#downloadBalance').onclick=()=>{
    const file=new Blob([exportText.value+'\n'],{type:'application/json'});
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.href=url;
    link.download='estate-developer-settings.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  document.querySelector('#copyBalance').onclick=async ()=>{
    try {
      await navigator.clipboard.writeText(exportText.value);
      exportMessage.textContent='JSON 텍스트를 복사했습니다.';
    } catch {
      exportText.select();
      exportMessage.textContent='자동 복사가 제한되어 있습니다. 선택한 JSON을 복사하세요.';
    }
  };
  update();
  homeMessage.textContent=loaded.warning;
  home.hidden=false;
}
