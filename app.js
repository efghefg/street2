(() => {
  'use strict';

  const DATA = window.TOURNAMENT_DATA || [];
  const ZONES = window.ZONE_DEFS || [];
  const BY_ID = Object.fromEntries(DATA.map(item => [item.id, item]));
  const STORAGE_KEY = 'urban_beauty_tournament_minimal_v3';
  const VERSION = 3;

  const CITY_EN = {
    'Вена':'Vienna','Баку':'Baku','Мариехамн':'Mariehamn','Тирана':'Tirana','Лондон':'London',
    'Андорра-ла-Велья':'Andorra la Vella','Ереван':'Yerevan','Минск':'Minsk','Брюссель':'Brussels',
    'София':'Sofia','Сараево':'Sarajevo','Ватикан':'Vatican City','Будапешт':'Budapest','Берлин':'Berlin',
    'Гибралтар':'Gibraltar','Нуук':'Nuuk','Афины':'Athens','Тбилиси':'Tbilisi','Копенгаген':'Copenhagen',
    'Тель-Авив':'Tel Aviv','Дублин':'Dublin','Рейкьявик':'Reykjavík','Севилья':'Seville','Рим':'Rome',
    'Алматы':'Almaty','Никосия':'Nicosia','Приштина':'Pristina','Рига':'Riga','Вильнюс':'Vilnius',
    'Вадуц':'Vaduz','Люксембург':'Luxembourg City','Валлетта':'Valletta','Кишинев':'Chișinău',
    'Монте-Карло':'Monte Carlo','Амстердам':'Amsterdam','Осло':'Oslo','Дуглас':'Douglas','Краков':'Kraków',
    'Лиссабон':'Lisbon','Санкт-Петербург':'Saint Petersburg','Брашов':'Brașov','Сан-Марино':'San Marino',
    'Белфаст':'Belfast','Скопье':'Skopje','Белград':'Belgrade','Братислава':'Bratislava','Любляна':'Ljubljana',
    'Стамбул':'Istanbul','Киев':'Kyiv','Кардифф':'Cardiff','Торсхавн':'Tórshavn','Хельсинки':'Helsinki',
    'Париж':'Paris','Дубровник':'Dubrovnik','Котор':'Kotor','Прага':'Prague','Цюрих':'Zürich',
    'Стокгольм':'Stockholm','Эдинбург':'Edinburgh','Таллин':'Tallinn'
  };

  const CORE_CRITERIA = [
    criterion('architecture','Architecture','duel',25),
    criterion('identity','Distinct Identity','rank',20),
    criterion('atmosphere','Atmosphere','duel',20),
    criterion('experience','Urban Experience','rate',15),
    criterion('travel','Travel Appeal','rank',20)
  ];

  const FINAL1_CRITERIA = [
    criterion('architecture','Architecture','duel',35),
    criterion('harmony','Visual Harmony','rank',25),
    criterion('identity','Distinct Identity','rank',20),
    criterion('scenic','Scenic Impact','duel',20)
  ];

  const FINAL2_CRITERIA = [
    criterion('atmosphere','Atmosphere','duel',30),
    criterion('walkability','Walkability','rate',20),
    criterion('urbanLife','Urban Life','rank',20),
    criterion('preservation','Preservation','rate',15),
    criterion('travel','Travel Appeal','rank',15)
  ];

  const FINAL3_CRITERIA = [
    criterion('heritage','Heritage','rate',30),
    criterion('culturalIdentity','Cultural Identity','rank',25),
    criterion('iconic','Iconic Status','duel',25),
    criterion('emotion','Emotional Impact','duel',20)
  ];

  const STAGE_META = {
    qr1:{title:'Qualification Round 1',subtitle:'Five geographic zones'},
    q2:{title:'Qualification Round 2',subtitle:'Second-chance field'},
    main:{title:'Main Groups',subtitle:'Groups A–D'},
    sf:{title:'Semifinal Pools',subtitle:'Two pools'},
    f1:{title:'Final Round 1',subtitle:'Visual Form'},
    f2:{title:'Final Round 2',subtitle:'Urban Experience'},
    f3:{title:'Final Round 3',subtitle:'Legacy & Icon Status'}
  };

  const app = document.getElementById('app');
  const importFile = document.getElementById('importFile');

  let ui = {
    view:'addresses',
    addressQuery:'',
    addressZone:'ALL',
    addressStatus:'ALL',
    scoringGroup:null,
    scoringCriterion:null,
    advancementStage:null,
    advancementGroup:null,
    resultOpen:{},
    dragId:null,
    confirm:null
  };

  let state = loadState();

  function criterion(id,name,type,weight){ return {id,name,type,weight}; }
  function freshState(){
    return {
      version:VERSION,
      seed:`${Date.now()}_${Math.random().toString(36).slice(2)}`,
      started:false,
      workflow:'setup',
      currentStage:null,
      stages:{},
      draws:{main:null,sf:null,playoff:null},
      playoff:null,
      champion:null,
      completed:false,
      resultsRevealed:{},
      createdAt:new Date().toISOString(),
      updatedAt:new Date().toISOString()
    };
  }
  function loadState(){
    try{
      const raw=localStorage.getItem(STORAGE_KEY);
      if(!raw) return freshState();
      const parsed=JSON.parse(raw);
      if(parsed.version!==VERSION) return freshState();
      parsed.resultsRevealed ||= {};
      parsed.draws ||= {main:null,sf:null,playoff:null};
      return parsed;
    }catch(error){
      console.warn(error);
      return freshState();
    }
  }
  function saveState(message){
    state.updatedAt=new Date().toISOString();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
    if(message) toast(message);
  }
  function deepClone(value){ return JSON.parse(JSON.stringify(value)); }
  function hashString(str){
    let h=2166136261>>>0;
    for(let i=0;i<str.length;i++){
      h^=str.charCodeAt(i);
      h=Math.imul(h,16777619);
    }
    return h>>>0;
  }
  function mulberry32(a){
    return function(){
      a|=0;
      a=a+0x6D2B79F5|0;
      let t=Math.imul(a^a>>>15,1|a);
      t=t+Math.imul(t^t>>>7,61|t)^t;
      return ((t^t>>>14)>>>0)/4294967296;
    };
  }
  function rngFor(label){ return mulberry32(hashString(`${state.seed}|${label}`)); }
  function shuffle(items,rng=Math.random){
    const arr=[...items];
    for(let i=arr.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  }
  function round1(n){ return Math.round(n*10)/10; }
  function clamp(n,min,max){ return Math.max(min,Math.min(max,n)); }
  function stageMeta(key){ return STAGE_META[key] || {title:key,subtitle:''}; }
  function cityName(p){ return CITY_EN[p.city] || p.city || ''; }
  function streetName(p){ return p.localName || p.street || ''; }
  function escapeHtml(value){
    return String(value ?? '').replace(/[&<>'"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
  }
  function flagKey(p){
    const overrides={ENG:'gb-eng',SCO:'gb-sct',WAL:'gb-wls',NIR:'gb-nir'};
    return overrides[p.id] || String(p.iso2 || '').toLowerCase();
  }
  function flagEmoji(p){
    const regional={ENG:'🏴',SCO:'🏴',WAL:'🏴',NIR:'🇬🇧'};
    if(regional[p.id]) return regional[p.id];
    const code=String(p.iso2||'').toUpperCase();
    if(code.length!==2) return '■';
    return String.fromCodePoint(...[...code].map(ch=>127397+ch.charCodeAt(0)));
  }
  function flagMarkup(p,large=false){
    return `<span class="flag fi fi-${flagKey(p)}${large?' flag-lg':''}" data-fallback="${flagEmoji(p)}" role="img" aria-label="${escapeHtml(p.country)} flag"></span>`;
  }
  function participantLine(id,options={}){
    const p=BY_ID[id];
    if(!p) return '';
    const main=options.noStreet?escapeHtml(p.country):escapeHtml(streetName(p));
    const sub=options.country&&!options.noStreet?`<div class="country-full">${escapeHtml(p.country)}</div>`:'';
    return `<div class="country-line">${flagMarkup(p,options.large)}<span class="code">${p.id}</span><div class="participant-copy"><div class="street">${main}</div>${sub}</div></div>`;
  }

  function circleRounds(ids,label){
    const rng=rngFor(label);
    let list=shuffle(ids,rng);
    if(list.length%2) list.push(null);
    const rounds=[];
    for(let r=0;r<list.length-1;r++){
      const pairs=[];
      for(let i=0;i<list.length/2;i++){
        const a=list[i];
        const b=list[list.length-1-i];
        if(a&&b) pairs.push(rng()<.5?[a,b]:[b,a]);
      }
      rounds.push(pairs);
      list=[list[0],list[list.length-1],...list.slice(1,list.length-1)];
    }
    return rounds;
  }
  function duelRoundCount(participantCount){ return Math.min(3,Math.max(1,participantCount-1)); }
  function createSheet(stageKey,group,criterionConfig){
    const rng=rngFor(`${stageKey}|${group.id}|${criterionConfig.id}`);
    if(criterionConfig.type==='duel'){
      const pairs=circleRounds(group.participantIds,`${stageKey}|${group.id}|${criterionConfig.id}|pairs`)
        .slice(0,duelRoundCount(group.participantIds.length))
        .flat();
      return {type:'duel',saved:false,pairs:pairs.map((pair,index)=>({id:`P${index+1}`,a:pair[0],b:pair[1],value:5}))};
    }
    if(criterionConfig.type==='rank'){
      return {type:'rank',saved:false,order:shuffle(group.participantIds,rng)};
    }
    return {type:'rate',saved:false,ratings:Object.fromEntries(group.participantIds.map(id=>[id,5]))};
  }
  function createStage(key,groups,criteria){
    const normalizedGroups=deepClone(groups).map(group=>({...group,status:'scoring',lockedAt:null}));
    const stage={
      key,
      title:stageMeta(key).title,
      groups:normalizedGroups,
      participants:[...new Set(normalizedGroups.flatMap(g=>g.participantIds))],
      criteria:deepClone(criteria),
      sheets:{},
      status:'scoring',
      results:{byId:{},rankingByGroup:{},calculatedAt:null},
      advancement:{},
      announcement:{},
      createdAt:new Date().toISOString(),
      lockedAt:null
    };
    for(const group of stage.groups){
      stage.sheets[group.id]={};
      for(const item of stage.criteria){
        stage.sheets[group.id][item.id]=createSheet(key,group,item);
      }
    }
    return stage;
  }
  function fixedZoneGroups(){
    return ZONES.map(zone=>({
      id:zone.id,
      name:zone.name,
      accent:zone.id,
      participantIds:zone.countries.map(country=>DATA.find(p=>p.country===country)?.id).filter(Boolean)
    }));
  }
  function startTournament(){
    state=freshState();
    state.started=true;
    state.workflow='qr1_active';
    state.currentStage='qr1';
    state.stages.qr1=createStage('qr1',fixedZoneGroups(),CORE_CRITERIA);
    ui.view='scoring';
    resetScoringUi('qr1');
    saveState('Tournament started');
    render();
  }

  function getCurrentStage(){ return state.currentStage ? state.stages[state.currentStage] : null; }
  function stageSheet(stage,groupId,criterionId){ return stage?.sheets?.[groupId]?.[criterionId]; }
  function findGroup(stage,groupId){ return stage?.groups?.find(group=>group.id===groupId); }
  function groupComplete(stage,groupId){
    const group=findGroup(stage,groupId);
    return Boolean(group) && stage.criteria.every(item=>stageSheet(stage,groupId,item.id)?.saved);
  }
  function groupLocked(stage,groupId){ return findGroup(stage,groupId)?.status==='locked'; }
  function stageFullyLocked(stage){ return Boolean(stage) && stage.groups.every(group=>group.status==='locked'); }
  function groupCompletion(stage,groupId){
    const done=stage.criteria.filter(item=>stageSheet(stage,groupId,item.id)?.saved).length;
    return {done,total:stage.criteria.length,percent:stage.criteria.length?done/stage.criteria.length*100:0};
  }
  function stageCompletion(stage){
    const total=stage.groups.length*stage.criteria.length;
    const done=stage.groups.reduce((sum,g)=>sum+stage.criteria.filter(c=>stageSheet(stage,g.id,c.id)?.saved).length,0);
    return {done,total,percent:total?done/total*100:0};
  }
  function lockedGroupCount(stage){ return stage?.groups?.filter(group=>group.status==='locked').length || 0; }

  function criterionScoresForGroup(stage,group,criterionConfig){
    const sheet=stageSheet(stage,group.id,criterionConfig.id);
    const scores=Object.fromEntries(group.participantIds.map(id=>[id,0]));
    if(!sheet) return scores;
    if(sheet.type==='duel'){
      const totals=Object.fromEntries(group.participantIds.map(id=>[id,0]));
      const counts=Object.fromEntries(group.participantIds.map(id=>[id,0]));
      for(const pair of sheet.pairs){
        totals[pair.a]+=Number(pair.value)*10;
        totals[pair.b]+=(10-Number(pair.value))*10;
        counts[pair.a]++;
        counts[pair.b]++;
      }
      for(const id of group.participantIds){
        scores[id]=counts[id]?totals[id]/counts[id]:50;
      }
    }else if(sheet.type==='rank'){
      const n=sheet.order.length;
      sheet.order.forEach((id,index)=>{
        scores[id]=n<=1?100:100*(n-1-index)/(n-1);
      });
    }else{
      for(const id of group.participantIds){
        scores[id]=Number(sheet.ratings[id]??5)*10;
      }
    }
    return scores;
  }
  function scoreFromStage(stageKey,id,field='total'){
    return state.stages[stageKey]?.results?.byId?.[id]?.[field] ?? 0;
  }
  function sourceScoreFor(stageKey,id){
    if(stageKey==='q2') return scoreFromStage('qr1',id,'total');
    if(stageKey==='sf') return scoreFromStage('main',id,'total');
    return 0;
  }
  function calculateGroupResults(stage,group){
    const criterionMap={};
    for(const c of stage.criteria){
      criterionMap[c.id]=criterionScoresForGroup(stage,group,c);
    }
    const byId={};
    for(const id of group.participantIds){
      const criteria={};
      let roundScore=0;
      for(const c of stage.criteria){
        const value=criterionMap[c.id][id];
        criteria[c.id]=round1(value);
        roundScore+=value*c.weight/100;
      }
      roundScore=round1(roundScore);
      let total=roundScore;
      if(stage.key==='q2') total=round1(roundScore*.9+sourceScoreFor(stage.key,id)*.1);
      if(stage.key==='sf') total=round1(roundScore*.85+sourceScoreFor(stage.key,id)*.15);
      if(stage.key==='f2') total=round1(scoreFromStage('f1',id,'roundScore')*.55+roundScore*.45);
      if(stage.key==='f3') total=round1(scoreFromStage('f1',id,'roundScore')*.4+scoreFromStage('f2',id,'roundScore')*.3+roundScore*.3);
      byId[id]={id,groupId:group.id,criteria,roundScore,total};
    }
    const ranking=sortIds(group.participantIds,id=>byId[id]);
    ranking.forEach((id,index)=>{byId[id].place=index+1;});
    return {byId,ranking};
  }
  function sortIds(ids,getRecord){
    return [...ids].sort((a,b)=>{
      const A=getRecord(a);
      const B=getRecord(b);
      const diff=(B?.total??0)-(A?.total??0);
      if(Math.abs(diff)>.001) return diff;
      const roundDiff=(B?.roundScore??0)-(A?.roundScore??0);
      if(Math.abs(roundDiff)>.001) return roundDiff;
      return hashString(`${state.seed}|tie|${a}`)-hashString(`${state.seed}|tie|${b}`);
    });
  }

  function advancementConfig(stage){
    if(stage.key==='qr1') return [
      {key:'direct',label:'Main Round',count:5,tone:'direct'},
      {key:'second',label:'Qualification Round 2',count:3,tone:'second'}
    ];
    if(stage.key==='q2') return [{key:'direct',label:'Main Round',count:7,tone:'direct'}];
    if(stage.key==='main') return [
      {key:'directFinal',label:'Final Stage',count:2,tone:'direct'},
      {key:'semifinal',label:'Semifinal Pools',count:4,tone:'semifinal'}
    ];
    if(stage.key==='sf') return [{key:'final',label:'Final Stage',count:4,tone:'direct'}];
    if(stage.key==='f1') return [{key:'continue',label:'Final Round 2',count:10,tone:'direct'}];
    if(stage.key==='f2') return [{key:'continue',label:'Final Round 3',count:6,tone:'direct'}];
    if(stage.key==='f3') return [{key:'playoff',label:'Final Four',count:4,tone:'playoff'}];
    return [];
  }
  function createGroupAdvancement(stage,group){
    const config=advancementConfig(stage);
    const ranking=stage.results.rankingByGroup[group.id];
    let cursor=0;
    stage.advancement[group.id]={};
    stage.announcement[group.id]={};
    for(const category of config){
      const ids=ranking.slice(cursor,cursor+category.count);
      cursor+=category.count;
      stage.advancement[group.id][category.key]=ids;
      stage.announcement[group.id][category.key]={
        order:shuffle(ids,rngFor(`${stage.key}|${group.id}|${category.key}|announcement`)),
        revealed:[]
      };
    }
    stage.advancement[group.id].eliminated=ranking.slice(cursor);
  }
  function lockGroup(stageKey,groupId){
    const stage=state.stages[stageKey];
    const group=findGroup(stage,groupId);
    if(!stage || !group || group.status==='locked' || !groupComplete(stage,groupId)) return;
    const result=calculateGroupResults(stage,group);
    Object.assign(stage.results.byId,result.byId);
    stage.results.rankingByGroup[group.id]=result.ranking;
    stage.results.calculatedAt=new Date().toISOString();
    group.status='locked';
    group.lockedAt=new Date().toISOString();
    createGroupAdvancement(stage,group);
    if(stageFullyLocked(stage)){
      stage.status='locked';
      stage.lockedAt=new Date().toISOString();
      state.workflow=`${stage.key}_advancement`;
    }else{
      state.workflow=`${stage.key}_active`;
    }
    ui.view=['f1','f2','f3'].includes(stage.key)?'final':'advancement';
    ui.advancementStage=stage.key;
    ui.advancementGroup=group.id;
    saveState('Group completed');
    render();
  }
  function categoryConfig(stage,key){ return advancementConfig(stage).find(item=>item.key===key); }
  function revealedCategoryFor(stage,groupId,id){
    const records=stage.announcement?.[groupId] || {};
    for(const [key,value] of Object.entries(records)){
      if(value.revealed.includes(id)) return key;
    }
    return null;
  }
  function allSlotsRevealed(stage,groupId){
    if(!groupLocked(stage,groupId)) return false;
    return advancementConfig(stage).every(category=>{
      const record=stage.announcement[groupId]?.[category.key];
      return record && record.revealed.length===record.order.length;
    });
  }
  function allAnnouncementsComplete(stage){
    return stageFullyLocked(stage) && stage.groups.every(group=>allSlotsRevealed(stage,group.id));
  }
  function revealSlot(stageKey,groupId,categoryKey){
    const stage=state.stages[stageKey];
    const record=stage?.announcement?.[groupId]?.[categoryKey];
    if(!record || record.revealed.length>=record.order.length) return;
    record.revealed.push(record.order[record.revealed.length]);
    saveState();
    render();
  }
  function revealAllGroup(stageKey,groupId){
    const stage=state.stages[stageKey];
    if(!groupLocked(stage,groupId)) return;
    for(const record of Object.values(stage.announcement[groupId])){
      record.revealed=[...record.order];
    }
    saveState('Group revealed');
    render();
  }
  function idsFromAdvancement(stageKey,categoryKey){
    const stage=state.stages[stageKey];
    if(!stage?.advancement) return [];
    return stage.groups.flatMap(group=>stage.advancement[group.id]?.[categoryKey]||[]);
  }

  function continueAfterAdvancement(){
    const stage=getCurrentStage();
    if(!stage || !allAnnouncementsComplete(stage)) return;
    if(stage.key==='qr1'){
      const participants=idsFromAdvancement('qr1','second');
      state.stages.q2=createStage('q2',[{id:'Q2',name:'Qualification Round 2',accent:'Z5',participantIds:participants}],CORE_CRITERIA);
      state.currentStage='q2';
      state.workflow='q2_active';
      ui.view='scoring';
      resetScoringUi('q2');
    }else if(stage.key==='q2'){
      state.currentStage=null;
      state.workflow='main_draw';
      ui.view='draw';
    }else if(stage.key==='main'){
      state.currentStage=null;
      state.workflow='sf_draw';
      ui.view='draw';
    }else if(stage.key==='sf'){
      const participants=[...idsFromAdvancement('main','directFinal'),...idsFromAdvancement('sf','final')];
      state.stages.f1=createStage('f1',[{id:'FINAL',name:'Final Stage',accent:'Z1',participantIds:shuffle(participants,rngFor('f1|order'))}],FINAL1_CRITERIA);
      state.currentStage='f1';
      state.workflow='f1_active';
      ui.view='final';
      resetScoringUi('f1');
    }else if(stage.key==='f1'){
      const participants=idsFromAdvancement('f1','continue');
      state.stages.f2=createStage('f2',[{id:'FINAL',name:'Final Stage',accent:'Z2',participantIds:shuffle(participants,rngFor('f2|order'))}],FINAL2_CRITERIA);
      state.currentStage='f2';
      state.workflow='f2_active';
      ui.view='final';
      resetScoringUi('f2');
    }else if(stage.key==='f2'){
      const participants=idsFromAdvancement('f2','continue');
      state.stages.f3=createStage('f3',[{id:'FINAL',name:'Final Stage',accent:'Z4',participantIds:shuffle(participants,rngFor('f3|order'))}],FINAL3_CRITERIA);
      state.currentStage='f3';
      state.workflow='f3_active';
      ui.view='final';
      resetScoringUi('f3');
    }else if(stage.key==='f3'){
      state.currentStage=null;
      state.workflow='playoff_draw';
      ui.view='draw';
    }
    saveState();
    render();
  }
  function resetScoringUi(stageKey){
    const stage=state.stages[stageKey];
    ui.scoringGroup=stage?.groups.find(group=>group.status!=='locked')?.id || stage?.groups[0]?.id || null;
    ui.scoringCriterion=stage?.criteria[0]?.id || null;
  }

  function qualificationField(){
    return [...idsFromAdvancement('qr1','direct'),...idsFromAdvancement('q2','direct')];
  }
  function qualificationSeed(id){
    return scoreFromStage('q2',id,'total') || scoreFromStage('qr1',id,'total') || 0;
  }
  function zoneCount(group,candidateId){
    const zone=BY_ID[candidateId]?.zone;
    return group.participantIds.filter(id=>BY_ID[id]?.zone===zone).length;
  }
  function buildMainDrawPlan(){
    const participants=qualificationField();
    if(participants.length!==32) return null;
    const sorted=[...participants].sort((a,b)=>qualificationSeed(b)-qualificationSeed(a));
    const pots=[];
    for(let i=0;i<8;i++) pots.push(sorted.slice(i*4,i*4+4));
    const groups=['A','B','C','D'].map((id,index)=>({id,name:`Group ${id}`,accent:`Z${index+1}`,participantIds:[]}));
    const sequence=[];
    pots.forEach((pot,potIndex)=>{
      const candidates=shuffle(pot,rngFor(`main|pot|${potIndex}`));
      const groupOrder=potIndex%2===0?[...groups]:[...groups].reverse();
      const available=[...groupOrder];
      candidates.forEach(candidate=>{
        available.sort((g1,g2)=>{
          const zoneDiff=zoneCount(g1,candidate)-zoneCount(g2,candidate);
          if(zoneDiff!==0) return zoneDiff;
          return groupOrder.indexOf(g1)-groupOrder.indexOf(g2);
        });
        const target=available.shift();
        const slotIndex=target.participantIds.length;
        target.participantIds.push(candidate);
        sequence.push({groupId:target.id,slotIndex,id:candidate});
      });
    });
    return {groups,sequence,revealedCount:0,status:'active',createdAt:new Date().toISOString()};
  }
  function buildSfDrawPlan(){
    const main=state.stages.main;
    if(!main || !stageFullyLocked(main)) return null;
    const pools={SF1:[],SF2:[]};
    for(const group of main.groups){
      const ids=shuffle(main.advancement[group.id].semifinal,rngFor(`sf|${group.id}`));
      pools.SF1.push(...ids.slice(0,2));
      pools.SF2.push(...ids.slice(2,4));
    }
    pools.SF1=shuffle(pools.SF1,rngFor('sf|pool1'));
    pools.SF2=shuffle(pools.SF2,rngFor('sf|pool2'));
    const groups=[
      {id:'SF1',name:'Semifinal Pool 1',accent:'Z1',participantIds:pools.SF1},
      {id:'SF2',name:'Semifinal Pool 2',accent:'Z4',participantIds:pools.SF2}
    ];
    const sequence=[];
    for(let index=0;index<8;index++){
      const first=index%2===0?groups:[...groups].reverse();
      for(const group of first){
        sequence.push({groupId:group.id,slotIndex:index,id:group.participantIds[index]});
      }
    }
    return {groups,sequence,revealedCount:0,status:'active',createdAt:new Date().toISOString()};
  }
  function buildPlayoffDrawPlan(){
    const ids=idsFromAdvancement('f3','playoff');
    if(ids.length!==4) return null;
    const shuffled=shuffle(ids,rngFor(`playoff|${Date.now()}`));
    const groups=[
      {id:'S1',name:'Semifinal 1',accent:'Z1',participantIds:[shuffled[0],shuffled[2]]},
      {id:'S2',name:'Semifinal 2',accent:'Z4',participantIds:[shuffled[1],shuffled[3]]}
    ];
    const sequence=[
      {groupId:'S1',slotIndex:0,id:shuffled[0]},
      {groupId:'S2',slotIndex:0,id:shuffled[1]},
      {groupId:'S1',slotIndex:1,id:shuffled[2]},
      {groupId:'S2',slotIndex:1,id:shuffled[3]}
    ];
    return {groups,sequence,revealedCount:0,status:'active',createdAt:new Date().toISOString()};
  }
  function startSequentialDraw(type){
    if(type==='main') state.draws.main=buildMainDrawPlan();
    if(type==='sf') state.draws.sf=buildSfDrawPlan();
    if(type==='playoff') state.draws.playoff=buildPlayoffDrawPlan();
    saveState('Draw started');
    render();
  }
  function revealDrawSlot(type){
    const draw=state.draws[type];
    if(!draw || draw.revealedCount>=draw.sequence.length) return;
    draw.revealedCount++;
    if(draw.revealedCount===draw.sequence.length) draw.status='complete';
    saveState();
    render();
  }
  function autoCompleteDraw(type){
    const draw=state.draws[type];
    if(!draw) return;
    draw.revealedCount=draw.sequence.length;
    draw.status='complete';
    saveState('Draw completed');
    render();
  }
  function confirmSequentialDraw(type){
    const draw=state.draws[type];
    if(!draw || draw.revealedCount!==draw.sequence.length) return;
    if(type==='main'){
      state.stages.main=createStage('main',draw.groups,CORE_CRITERIA);
      state.currentStage='main';
      state.workflow='main_active';
      ui.view='scoring';
      resetScoringUi('main');
    }
    if(type==='sf'){
      state.stages.sf=createStage('sf',draw.groups,CORE_CRITERIA);
      state.currentStage='sf';
      state.workflow='sf_active';
      ui.view='scoring';
      resetScoringUi('sf');
    }
    if(type==='playoff'){
      const pair1=draw.groups.find(group=>group.id==='S1').participantIds;
      const pair2=draw.groups.find(group=>group.id==='S2').participantIds;
      state.playoff=createPlayoff([pair1,pair2]);
      state.workflow='playoff';
      state.currentStage='playoff';
      ui.view='final';
    }
    saveState('Draw confirmed');
    render();
  }

  function createPlayoff(pairs){
    return {
      pairs:deepClone(pairs),
      sequence:['S1','S2','T','F'],
      activeIndex:0,
      matches:{
        S1:{id:'S1',label:'Semifinal 1',pair:deepClone(pairs[0]),winner:null,loser:null},
        S2:{id:'S2',label:'Semifinal 2',pair:deepClone(pairs[1]),winner:null,loser:null},
        T:{id:'T',label:'Third Place',pair:[null,null],winner:null,loser:null},
        F:{id:'F',label:'Final',pair:[null,null],winner:null,loser:null}
      },
      champion:null,
      phase:'active'
    };
  }
  function finalIndexes(id){
    return {
      visual:scoreFromStage('f1',id,'roundScore'),
      experience:scoreFromStage('f2',id,'roundScore'),
      legacy:scoreFromStage('f3',id,'roundScore'),
      overall:scoreFromStage('f3',id,'total')
    };
  }
  function compareIndex(a,b,formula,label){
    const A=finalIndexes(a);
    const B=finalIndexes(b);
    const av=formula(A);
    const bv=formula(B);
    if(Math.abs(av-bv)<.001){
      return hashString(`${state.seed}|${label}|${a}`)>hashString(`${state.seed}|${label}|${b}`)?a:b;
    }
    return av>bv?a:b;
  }
  function resolvePlayoffMatch(matchId){
    const playoff=state.playoff;
    if(!playoff || playoff.phase!=='active') return;
    const activeId=playoff.sequence[playoff.activeIndex];
    if(matchId!==activeId) return;
    const match=playoff.matches[matchId];
    if(!match?.pair?.every(Boolean) || match.winner) return;
    let formula;
    if(matchId==='S1'||matchId==='S2') formula=s=>s.overall*.5+s.visual*.3+s.experience*.2;
    if(matchId==='T') formula=s=>s.overall*.5+s.experience*.3+s.legacy*.2;
    if(matchId==='F') formula=s=>s.overall*.45+s.visual*.25+s.legacy*.2+s.experience*.1;
    const winner=compareIndex(match.pair[0],match.pair[1],formula,matchId);
    match.winner=winner;
    match.loser=match.pair.find(id=>id!==winner);
    playoff.activeIndex++;
    if(matchId==='S2'){
      playoff.matches.T.pair=[playoff.matches.S1.loser,playoff.matches.S2.loser];
      playoff.matches.F.pair=[playoff.matches.S1.winner,playoff.matches.S2.winner];
    }
    if(matchId==='F'){
      playoff.champion=winner;
      playoff.phase='complete';
      state.champion=winner;
      state.completed=true;
      state.workflow='complete';
    }
    saveState(matchId==='F'?'Tournament complete':'Match resolved');
    render();
  }

  function scoringStageKeys(){ return ['qr1','q2','main','sf','f1','f2','f3']; }
  function stagesWithLockedGroups(){
    return scoringStageKeys().filter(key=>state.stages[key]?.groups?.some(group=>group.status==='locked'));
  }
  function currentStageIsFinal(){ return ['f1','f2','f3'].includes(state.currentStage); }
  function hasActiveScoring(){
    const stage=getCurrentStage();
    return Boolean(stage && stage.key!=='playoff' && stage.groups.some(group=>group.status!=='locked'));
  }
  function hasAdvancement(){
    return scoringStageKeys().some(key=>state.stages[key]?.groups?.some(group=>group.status==='locked'));
  }
  function drawNeeded(){ return ['main_draw','sf_draw','playoff_draw'].includes(state.workflow); }

  function render(){
    app.innerHTML=`<div class="app">${renderHeader()}<main class="main">${renderView()}</main>${renderConfirm()}</div>`;
    bindEvents();
    ensureFlagFallback();
  }
  function ensureFlagFallback(){
    if(typeof window==='undefined' || typeof getComputedStyle!=='function') return;
    window.setTimeout(()=>{
      const sample=document.querySelector('.flag');
      if(sample && getComputedStyle(sample).backgroundImage==='none') document.body.classList.add('flags-fallback');
      else document.body.classList.remove('flags-fallback');
    },700);
  }
  function renderHeader(){
    const views=[
      ['addresses','Addresses'],['draw','Draw'],['scoring','Scoring'],['advancement','Advancement'],['final','Final'],['results','Results']
    ];
    return `<header class="header"><div class="header-inner">
      <div class="brand-row">
        <div class="brand"><span class="brand-mark"><i></i><i></i><i></i><i></i></span><span class="brand-copy"><strong>Urban Beauty Tournament</strong><span>60 streets & squares</span></span></div>
        <div class="header-tools">
          <button class="small-btn" data-action="export">Export</button>
          <button class="small-btn" data-action="import">Import</button>
          <button class="small-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <nav class="nav">${views.map(([id,label])=>`<button class="${ui.view===id?'active':''}" data-view="${id}">${label}${viewHasAction(id)?'<span class="nav-dot"></span>':''}</button>`).join('')}</nav>
    </div></header>`;
  }
  function viewHasAction(view){
    if(view==='draw') return !state.started || drawNeeded();
    if(view==='scoring') return hasActiveScoring() && !currentStageIsFinal();
    if(view==='advancement') return hasAdvancement();
    if(view==='final') return currentStageIsFinal() || ['playoff_draw','playoff','complete'].includes(state.workflow);
    return false;
  }
  function renderView(){
    if(ui.view==='addresses') return renderAddresses();
    if(ui.view==='draw') return renderDraw();
    if(ui.view==='scoring') return renderScoring(false);
    if(ui.view==='advancement') return renderAdvancement(false);
    if(ui.view==='final') return renderFinal();
    return renderResults();
  }
  function renderPageHead(title,subtitle='',actions=''){
    return `<div class="page-head"><div><h1>${escapeHtml(title)}</h1>${subtitle?`<p>${escapeHtml(subtitle)}</p>`:''}</div><div class="page-actions">${actions}</div></div>`;
  }

  function participantIsEliminated(id){
    if(state.completed) return id!==state.champion;
    for(const key of scoringStageKeys()){
      const stage=state.stages[key];
      if(!stage) continue;
      for(const group of stage.groups){
        if(stage.advancement?.[group.id]?.eliminated?.includes(id)) return true;
      }
    }
    return false;
  }
  function renderAddresses(){
    const filtered=DATA.filter(p=>{
      const q=ui.addressQuery.trim().toLowerCase();
      const matchZone=ui.addressZone==='ALL'||p.zone===ui.addressZone;
      const eliminated=participantIsEliminated(p.id);
      const matchStatus=ui.addressStatus==='ALL'||(ui.addressStatus==='ACTIVE'&&!eliminated)||(ui.addressStatus==='ELIMINATED'&&eliminated);
      const matchQ=!q||[p.country,p.id,streetName(p),cityName(p)].join(' ').toLowerCase().includes(q);
      return matchZone&&matchStatus&&matchQ;
    });
    return `${renderPageHead('Addresses','60 streets and squares')}
      <div class="filter-row">
        <input class="search" data-input="address-search" value="${escapeHtml(ui.addressQuery)}" placeholder="Search country, code or address" />
        <div class="zone-tabs status-filter"><button class="tab-pill ${ui.addressStatus==='ALL'?'active':''}" data-status-filter="ALL">All</button><button class="tab-pill ${ui.addressStatus==='ACTIVE'?'active':''}" data-status-filter="ACTIVE">Still in</button><button class="tab-pill ${ui.addressStatus==='ELIMINATED'?'active':''}" data-status-filter="ELIMINATED">Eliminated</button></div>
        <div class="zone-tabs"><button class="tab-pill ${ui.addressZone==='ALL'?'active':''}" data-zone-filter="ALL">All zones</button>${ZONES.map(z=>`<button class="tab-pill zone-${z.id} ${ui.addressZone===z.id?'active':''}" data-zone-filter="${z.id}">${escapeHtml(z.name)}</button>`).join('')}</div>
      </div>
      <div class="address-count">${filtered.length} addresses</div>
      <div class="address-grid">${filtered.map(renderAddressCard).join('')}</div>`;
  }
  function renderAddressCard(p){
    const eliminated=participantIsEliminated(p.id);
    return `<article class="address-card ${eliminated?'address-eliminated':''}">
      <img class="address-photo" src="${p.image}" alt="${escapeHtml(streetName(p))}" loading="lazy">
      <div class="address-body">
        <div class="address-top">${participantLine(p.id,{noStreet:true})}<span class="address-index">${String(p.guideIndex).padStart(2,'0')}</span></div>
        <h3>${escapeHtml(streetName(p))}</h3>
        <div class="city">${escapeHtml(cityName(p))} · ${escapeHtml(p.coordinates)}</div>
        <div class="desc">${escapeHtml(p.description)}</div>
        <div class="address-meta"><div>DON'T MISS<b>${escapeHtml(p.notMiss)}</b></div><div>BEST TIME<b>${escapeHtml(p.bestTime)}</b></div></div>
      </div>
    </article>`;
  }

  function renderDraw(){
    if(!state.started){
      return `${renderPageHead('Qualification Zones','Fixed geographic allocation','<button class="btn btn-primary btn-lg" data-action="start">Start tournament</button>')}${renderZoneDraw(fixedZoneGroups())}`;
    }
    if(state.workflow==='main_draw') return renderSequentialDrawPage('main','Main Group Draw','32 entries · four groups of eight');
    if(state.workflow==='sf_draw') return renderSequentialDrawPage('sf','Semifinal Pool Draw','16 entries · two pools of eight');
    if(state.workflow==='playoff_draw') return renderSequentialDrawPage('playoff','Final Four Draw','Four entries · random semifinal pairings');
    if(state.draws.playoff?.status==='complete' || state.playoff){
      return `${renderPageHead('Final Four Draw','Locked','<button class="btn btn-quiet" data-view="final">Open bracket</button>')}${renderDrawGroups(state.draws.playoff.groups,state.draws.playoff.sequence.length)}`;
    }
    if(state.draws.sf?.status==='complete' && state.stages.sf){
      return `${renderPageHead('Semifinal Pool Draw','Locked')}${renderDrawGroups(state.draws.sf.groups,state.draws.sf.sequence.length)}`;
    }
    if(state.draws.main?.status==='complete' && state.stages.main){
      return `${renderPageHead('Main Group Draw','Locked')}${renderDrawGroups(state.draws.main.groups,state.draws.main.sequence.length)}`;
    }
    return `${renderPageHead('Qualification Zones','Fixed geographic allocation')}${renderZoneDraw(fixedZoneGroups())}`;
  }
  function renderSequentialDrawPage(type,title,subtitle){
    const draw=state.draws[type];
    if(!draw){
      const startLabel='Start draw';
      return `${renderPageHead(title,subtitle,`<button class="btn btn-blue btn-lg" data-action="start-draw" data-draw-type="${type}">${startLabel}</button>`)}`+
        renderEmpty('Draw not started','');
    }
    const done=draw.revealedCount===draw.sequence.length;
    const actions=`<button class="btn btn-quiet" data-action="auto-draw" data-draw-type="${type}" ${done?'disabled':''}>Auto fill</button>${done?`<button class="btn btn-green btn-lg" data-action="confirm-draw" data-draw-type="${type}">Confirm draw</button>`:''}`;
    return `${renderPageHead(title,subtitle,actions)}${renderDrawGroups(draw.groups,draw.revealedCount,draw)}`;
  }
  function renderZoneDraw(groups){
    return `<div class="draw-grid">${groups.map(group=>`<section class="draw-group"><div class="zone-accent ${group.id}"></div><div class="draw-group-head"><b>${escapeHtml(group.name)}</b><span class="draw-note">${group.participantIds.length}</span></div><div class="draw-group-list">${group.participantIds.map(id=>`<div class="draw-entry">${participantLine(id)}</div>`).join('')}</div></section>`).join('')}</div>`;
  }
  function revealedDrawMap(draw){
    const map={};
    if(!draw) return map;
    draw.sequence.slice(0,draw.revealedCount).forEach(item=>{map[`${item.groupId}:${item.slotIndex}`]=item.id;});
    return map;
  }
  function activeDrawSlot(draw){ return draw?.sequence?.[draw.revealedCount] || null; }
  function renderDrawGroups(groups,revealedCount=Infinity,draw=null){
    const revealed=draw?revealedDrawMap(draw):null;
    const active=draw?activeDrawSlot(draw):null;
    return `<div class="draw-grid ${groups.length===2?'draw-grid-two':''}">${groups.map(group=>{
      const size=group.participantIds.length;
      return `<section class="draw-group"><div class="draw-group-head"><b>${escapeHtml(group.name)}</b><span class="draw-note">${draw?Math.min(size,Object.keys(revealed).filter(key=>key.startsWith(`${group.id}:`)).length):size}/${size}</span></div><div class="draw-group-list draw-slots">${Array.from({length:size},(_,index)=>{
        const id=draw?revealed[`${group.id}:${index}`]:group.participantIds[index];
        const isActive=Boolean(draw&&active&&active.groupId===group.id&&active.slotIndex===index);
        if(id) return `<div class="draw-entry draw-slot filled"><span class="draw-number">${index+1}</span>${participantLine(id)}</div>`;
        return `<button class="draw-entry draw-slot empty ${isActive?'active':''}" ${isActive?`data-action="reveal-draw-slot" data-draw-type="${draw===state.draws.main?'main':draw===state.draws.sf?'sf':'playoff'}`:'disabled'}><span class="draw-number">${index+1}</span><span>${isActive?'DRAW':'—'}</span></button>`;
      }).join('')}</div></section>`;
    }).join('')}</div>`;
  }
  function renderEmpty(title,text){
    return `<div class="empty-state"><b>${escapeHtml(title)}</b>${text?`<p>${escapeHtml(text)}</p>`:''}</div>`;
  }

  function renderScoring(isFinal=false){
    const stage=getCurrentStage();
    const allowed=stage && stage.key!=='playoff' && (isFinal?currentStageIsFinal():!currentStageIsFinal());
    if(!stage || !allowed){
      return `${renderPageHead(isFinal?'Final':'Scoring','')}${renderEmpty('No active scoring stage','')}`;
    }
    const preferred=findGroup(stage,ui.scoringGroup);
    const group=preferred || stage.groups.find(item=>item.status!=='locked') || stage.groups[0];
    ui.scoringGroup=group.id;
    const criterionConfig=stage.criteria.find(c=>c.id===ui.scoringCriterion) || stage.criteria[0];
    ui.scoringCriterion=criterionConfig.id;
    const completion=stageCompletion(stage);
    const groupDone=groupComplete(stage,group.id);
    const groupIsLocked=group.status==='locked';
    let actions='';
    if(!groupIsLocked){
      actions+=`<button class="btn btn-quiet" data-action="random-criterion">Random criterion</button><button class="btn btn-quiet" data-action="random-group">Random group</button><button class="btn btn-quiet" data-action="random-stage">Random stage</button>`;
      if(groupDone) actions+=`<button class="btn btn-green btn-lg" data-action="lock-group" data-stage="${stage.key}" data-group="${group.id}">Complete group</button>`;
    }else{
      actions+=`<button class="btn btn-blue" data-action="open-group-advancement" data-stage="${stage.key}" data-group="${group.id}">Advancement</button><button class="btn btn-quiet" data-action="toggle-group-result" data-stage="${stage.key}" data-group="${group.id}">Scores</button>`;
    }
    const groupTabs=stage.groups.map(item=>{
      const c=groupCompletion(stage,item.id);
      return `<button class="tab-pill zone-${item.accent||''} ${item.id===group.id?'active':''} ${item.status==='locked'?'complete':''}" data-scoring-group="${item.id}">${escapeHtml(item.name)} <span>${c.done}/${c.total}</span></button>`;
    }).join('');
    const lockedResultOpen=Boolean(state.resultsRevealed[resultKey(stage.key,group.id)]);
    return `${renderPageHead(stage.title,stageMeta(stage.key).subtitle,actions)}
      ${isFinal?`<div class="final-table-wrap">${renderFinalTable()}</div>`:''}
      <div class="kpi-strip"><div class="kpi"><b>${stage.participants.length}</b><span>Entries</span></div><div class="kpi"><b>${lockedGroupCount(stage)}/${stage.groups.length}</b><span>Groups complete</span></div><div class="kpi"><b>${completion.done}/${completion.total}</b><span>Saved criteria</span></div><div class="kpi"><b>${Math.round(completion.percent)}%</b><span>Stage progress</span></div></div>
      <div class="group-tabs scoring-groups">${groupTabs}</div>
      ${groupIsLocked?`<div class="locked-group-panel"><div><span class="status-chip done"><i></i>Group complete</span></div>${lockedResultOpen?renderStageTable(stage,group):''}</div>`:renderScoringWorkspace(stage,group,criterionConfig)}`;
  }
  function renderScoringWorkspace(stage,group,criterionConfig){
    const groupProgress=groupCompletion(stage,group.id);
    return `<div class="scoring-shell">
      <aside class="scoring-side"><div class="criterion-nav">${stage.criteria.map(item=>{
        const sheet=stageSheet(stage,group.id,item.id);
        return `<button class="${item.id===criterionConfig.id?'active':''} ${sheet.saved?'saved':''}" data-scoring-criterion="${item.id}"><span>${escapeHtml(item.name)}</span><b>${item.weight}%</b></button>`;
      }).join('')}</div><div class="completion-bar"><i style="width:${groupProgress.percent}%"></i></div></aside>
      <section class="score-sheet">${renderScoreSheet(stage,group,criterionConfig)}</section>
    </div>`;
  }
  function renderScoreSheet(stage,group,c){
    const sheet=stageSheet(stage,group.id,c.id);
    const typeLabel=sheet.type==='duel'?'3 duels per entry':sheet.type==='rank'?'Drag to rank':'Rate 1–10';
    return `<div class="sheet-head"><div><span>${typeLabel}</span><h2>${escapeHtml(c.name)}</h2></div><span class="weight-badge">${c.weight}%</span></div><div class="sheet-body">${sheet.type==='duel'?renderDuelSheet(stage,group,c,sheet):sheet.type==='rank'?renderRankSheet(stage,group,c,sheet):renderRateSheet(stage,group,c,sheet)}</div>`;
  }
  function renderDuelSheet(stage,group,c,sheet){
    return `<div class="duel-list">${sheet.pairs.map((pair,index)=>`<div class="duel-row"><div class="duel-label">${String(index+1).padStart(2,'0')}</div>${participantLine(pair.a)}<div class="split-control"><b class="split-value" data-duel-left="${pair.id}">${pair.value}</b><input class="range" type="range" min="0" max="10" step="1" value="${pair.value}" data-duel="${pair.id}" data-stage="${stage.key}" data-group="${group.id}" data-criterion="${c.id}"><b class="split-value" data-duel-right="${pair.id}">${10-pair.value}</b></div>${participantLine(pair.b)}</div>`).join('')}</div>${renderSheetFooter(stage,group,c,sheet)}`;
  }
  function renderRankSheet(stage,group,c,sheet){
    return `<div class="rank-stack">${sheet.order.map((id,index)=>`<div class="rank-item" draggable="true" data-rank-id="${id}"><span class="rank-pos">${index+1}</span>${participantLine(id)}<div class="rank-moves"><button data-rank-move="up" data-rank-id="${id}" ${index===0?'disabled':''}>↑</button><button data-rank-move="down" data-rank-id="${id}" ${index===sheet.order.length-1?'disabled':''}>↓</button></div></div>`).join('')}</div>${renderSheetFooter(stage,group,c,sheet)}`;
  }
  function renderRateSheet(stage,group,c,sheet){
    return `<div class="rate-table">${group.participantIds.map(id=>`<div class="rate-row">${participantLine(id)}<input class="range" type="range" min="1" max="10" step="0.5" value="${sheet.ratings[id]}" data-rate="${id}" data-stage="${stage.key}" data-group="${group.id}" data-criterion="${c.id}"><b class="rate-number" data-rate-value="${id}">${Number(sheet.ratings[id]).toFixed(1)}</b></div>`).join('')}</div>${renderSheetFooter(stage,group,c,sheet)}`;
  }
  function renderSheetFooter(stage,group,c,sheet){
    return `<div class="sheet-footer"><span>${sheet.saved?'Saved':'Unsaved'}</span><button class="btn ${sheet.saved?'btn-quiet':'btn-primary'}" data-action="save-sheet" data-stage="${stage.key}" data-group="${group.id}" data-criterion="${c.id}">${sheet.saved?'Update':'Save criterion'}</button></div>`;
  }

  function renderAdvancement(isFinal=false){
    const availableStages=stagesWithLockedGroups().filter(key=>isFinal?['f1','f2','f3'].includes(key):!['f1','f2','f3'].includes(key));
    if(!availableStages.length){
      return `${renderPageHead(isFinal?'Final Advancement':'Advancement','')}${renderEmpty('No completed group yet','')}`;
    }
    let stageKey=ui.advancementStage;
    if(!availableStages.includes(stageKey)) stageKey=availableStages[availableStages.length-1];
    const stage=state.stages[stageKey];
    const lockedGroups=stage.groups.filter(group=>group.status==='locked');
    let group=lockedGroups.find(item=>item.id===ui.advancementGroup) || lockedGroups[0];
    ui.advancementStage=stageKey;
    ui.advancementGroup=group.id;
    const complete=allSlotsRevealed(stage,group.id);
    const canContinue=stage===getCurrentStage() && allAnnouncementsComplete(stage);
    const resultOpen=Boolean(state.resultsRevealed[resultKey(stage.key,group.id)]);
    const actions=`<button class="btn btn-quiet" data-action="reveal-all-group" data-stage="${stage.key}" data-group="${group.id}" ${complete?'disabled':''}>Reveal all</button><button class="btn btn-quiet" data-action="toggle-group-result" data-stage="${stage.key}" data-group="${group.id}">${resultOpen?'Hide scores':'Show scores'}</button>${canContinue?'<button class="btn btn-green btn-lg" data-action="continue-stage">Continue</button>':''}`;
    return `${renderPageHead(stage.title,'Advancement',actions)}
      <div class="stage-tabs">${availableStages.map(key=>`<button class="tab-pill ${key===stage.key?'active':''}" data-adv-stage="${key}">${escapeHtml(stageMeta(key).title)}</button>`).join('')}</div>
      <div class="group-tabs advancement-groups">${lockedGroups.map(item=>`<button class="tab-pill zone-${item.accent||''} ${item.id===group.id?'active':''} ${allSlotsRevealed(stage,item.id)?'complete':''}" data-adv-group="${item.id}">${escapeHtml(item.name)}</button>`).join('')}</div>
      ${renderAdvancementGroup(stage,group)}
      ${resultOpen?`<div class="group-score-panel">${renderStageTable(stage,group)}</div>`:''}`;
  }
  function renderAdvancementGroup(stage,group){
    const complete=allSlotsRevealed(stage,group.id);
    return `<div class="adv-layout"><section class="participant-board"><div class="participant-board-head"><b>${escapeHtml(group.name)}</b><span>${group.participantIds.length} entries</span></div><div class="participant-grid">${group.participantIds.map(id=>renderParticipantTile(stage,group,id,complete)).join('')}</div></section><aside class="slot-board">${advancementConfig(stage).map(category=>renderSlotSection(stage,group,category)).join('')}</aside></div>`;
  }
  function renderParticipantTile(stage,group,id,complete){
    const categoryKey=revealedCategoryFor(stage,group.id,id);
    let className='';
    if(categoryKey) className=categoryConfig(stage,categoryKey)?.tone||'';
    else if(complete && stage.advancement[group.id].eliminated.includes(id)) className='eliminated';
    return `<div class="participant-tile ${className}">${participantLine(id)}</div>`;
  }
  function renderSlotSection(stage,group,category){
    const record=stage.announcement[group.id][category.key];
    return `<section class="slot-section"><h3>${escapeHtml(category.label)}</h3><div class="slots">${record.order.map((id,index)=>{
      const revealed=record.revealed[index];
      return `<button class="slot ${revealed?'filled '+category.tone:''}" data-reveal-slot="${category.key}" data-stage="${stage.key}" data-group="${group.id}" ${revealed?'disabled':''}>${revealed?participantLine(revealed):`Reveal ${index+1}`}</button>`;
    }).join('')}</div></section>`;
  }

  function allFinalParticipants(){ return state.stages.f1?.participants || []; }
  function finalStatus(id,stageKey){
    const stage=state.stages[stageKey];
    if(!stage || !stage.participants.includes(id)) return {label:'—',class:''};
    const group=stage.groups.find(item=>item.participantIds.includes(id));
    if(!group) return {label:'—',class:''};
    if(group.status!=='locked') return {label:'Active',class:'pending'};
    if(stage.advancement[group.id]?.eliminated?.includes(id)) return {label:'Out',class:'out'};
    const revealed=revealedCategoryFor(stage,group.id,id);
    if(revealed) return {label:'Qualified',class:'complete'};
    return {label:'Pending',class:'pending'};
  }
  function finalTier(id){
    if(state.completed){
      if(id===state.champion) return 0;
      if(state.playoff?.matches?.F?.loser===id) return 1;
      if(state.playoff?.matches?.T?.winner===id) return 2;
      if(state.playoff?.matches?.T?.loser===id) return 3;
      if(state.stages.f3?.advancement?.FINAL?.eliminated?.includes(id)) return 4;
      if(state.stages.f2?.advancement?.FINAL?.eliminated?.includes(id)) return 5;
      if(state.stages.f1?.advancement?.FINAL?.eliminated?.includes(id)) return 6;
      return 9;
    }
    if(state.playoff?.pairs?.flat().includes(id)) return 0;
    const f3=state.stages.f3;
    if(f3?.participants.includes(id)){
      const group=f3.groups[0];
      if(group.status!=='locked' || !f3.advancement[group.id]?.eliminated?.includes(id)) return 0;
      return 1;
    }
    const f2=state.stages.f2;
    if(f2?.participants.includes(id)){
      const group=f2.groups[0];
      if(group.status!=='locked' || !f2.advancement[group.id]?.eliminated?.includes(id)) return 0;
      return 2;
    }
    const f1=state.stages.f1;
    if(f1?.participants.includes(id)){
      const group=f1.groups[0];
      if(group.status!=='locked' || !f1.advancement[group.id]?.eliminated?.includes(id)) return 0;
      return 3;
    }
    return 9;
  }
  function finalPublicOrder(){
    return [...allFinalParticipants()].sort((a,b)=>{
      const tierDiff=finalTier(a)-finalTier(b);
      if(tierDiff!==0) return tierDiff;
      return hashString(`${state.seed}|final-public|${a}`)-hashString(`${state.seed}|final-public|${b}`);
    });
  }
  function playoffStatusFor(id){
    if(!state.playoff?.pairs?.flat().includes(id)) return {label:'—',class:''};
    if(state.completed){
      if(id===state.champion) return {label:'Champion',class:'complete'};
      if(state.playoff.matches.F.loser===id) return {label:'Runner-up',class:'out'};
      if(state.playoff.matches.T.winner===id) return {label:'Third',class:'complete'};
      return {label:'Fourth',class:'out'};
    }
    return {label:'Final Four',class:'pending'};
  }
  function renderFinalTable(){
    const ids=finalPublicOrder();
    if(!ids.length) return renderEmpty('Final table not available','');
    return `<div class="final-table"><div class="final-table-head"><div>Entry</div><div>Round 1</div><div>Round 2</div><div>Round 3</div><div>Final Four</div></div>${ids.map(id=>{
      const f1=finalStatus(id,'f1');
      const f2=finalStatus(id,'f2');
      const f3=finalStatus(id,'f3');
      const playoff=playoffStatusFor(id);
      return `<div class="final-row tier-${finalTier(id)}"><div>${participantLine(id)}</div><div>${roundState(f1)}</div><div>${roundState(f2)}</div><div>${roundState(f3)}</div><div>${roundState(playoff)}</div></div>`;
    }).join('')}</div>`;
  }
  function roundState(status){
    return status.label==='—'?'—':`<span class="round-state ${status.class}"><i></i>${escapeHtml(status.label)}</span>`;
  }
  function renderFinal(){
    if(currentStageIsFinal()){
      const stage=getCurrentStage();
      const group=stage.groups[0];
      if(group.status==='locked'){
        ui.advancementStage=stage.key;
        ui.advancementGroup=group.id;
        return `${renderFinalHero()}${renderAdvancement(true)}`;
      }
      return renderScoring(true);
    }
    if(state.workflow==='playoff_draw'){
      return `${renderPageHead('Final Four','Random bracket draw','<button class="btn btn-blue" data-view="draw">Open draw</button>')}<div class="final-table-wrap">${renderFinalTable()}</div>`;
    }
    if(state.playoff){
      return `${renderPageHead('Final Four','Knockout uses scores already earned',state.completed?'<button class="btn btn-quiet" data-view="results">Final ranking</button>':'')}<div class="final-table-wrap">${renderFinalTable()}</div>${renderBracket()}`;
    }
    return `${renderPageHead('Final','')}${renderFinalTable()}`;
  }
  function renderFinalHero(){ return ''; }
  function activePlayoffMatchId(){ return state.playoff?.sequence?.[state.playoff.activeIndex] || null; }
  function renderBracket(){
    const p=state.playoff;
    const active=activePlayoffMatchId();
    const champion=p.matches.F.winner;
    return `<div class="bracket-v3">
      <div class="bracket-stage bracket-semis">${renderMatchCard(p.matches.S1,active)}${renderMatchCard(p.matches.S2,active)}</div>
      <div class="bracket-connectors"><i></i><i></i></div>
      <div class="bracket-stage bracket-finals">${renderMatchCard(p.matches.F,active)}${renderMatchCard(p.matches.T,active)}</div>
      <div class="bracket-connectors last"><i></i></div>
      <div class="bracket-stage champion-stage">${champion?renderChampionCard(champion):renderPendingChampion()}</div>
    </div>`;
  }
  function renderMatchCard(match,activeId){
    const active=match.id===activeId;
    const resolved=Boolean(match.winner);
    const ready=match.pair.every(Boolean);
    return `<button class="bracket-match-v3 ${active?'active':''} ${resolved?'resolved':''}" ${active&&ready&&!resolved?`data-playoff-match="${match.id}"`:'disabled'}>
      <div class="bracket-match-head"><span>${escapeHtml(match.label)}</span><b>${resolved?'DONE':active?'NEXT':ready?'READY':'WAIT'}</b></div>
      ${match.pair.map(id=>id?`<div class="bracket-team ${match.winner===id?'winner':''} ${match.loser===id?'loser':''}">${participantLine(id)}</div>`:'<div class="bracket-team empty-team">TBD</div>').join('')}
    </button>`;
  }
  function renderPendingChampion(){
    return `<div class="champion-card pending-champion"><span class="label">Champion</span><h2>Pending</h2></div>`;
  }
  function renderChampionCard(id){
    const p=BY_ID[id];
    return `<div class="champion-card"><span class="label">Tournament Champion</span><div><div class="country-line">${flagMarkup(p,true)}<span class="code">${p.id}</span></div><h2>${escapeHtml(streetName(p))}</h2><p>${escapeHtml(p.country)} · ${escapeHtml(cityName(p))}</p></div></div>`;
  }

  function resultKey(stageKey,groupId){ return `${stageKey}:${groupId}`; }
  function renderResults(){
    const keys=stagesWithLockedGroups();
    const overall=state.completed?renderOverallRanking():'';
    return `${renderPageHead('Results','')}${overall}<div class="results-list">${keys.map(renderResultStage).join('')}</div>`;
  }
  function renderResultStage(key){
    const stage=state.stages[key];
    const lockedGroups=stage.groups.filter(group=>group.status==='locked');
    return `<section class="result-stage"><div class="result-stage-head"><div><h3>${escapeHtml(stageMeta(key).title)}</h3><p>${lockedGroups.length}/${stage.groups.length} groups complete</p></div></div><div class="result-group-list">${lockedGroups.map(group=>renderResultGroup(stage,group)).join('')}</div></section>`;
  }
  function renderResultGroup(stage,group){
    const key=resultKey(stage.key,group.id);
    const open=Boolean(state.resultsRevealed[key]);
    return `<section class="result-group"><div class="result-group-head"><div><b>${escapeHtml(group.name)}</b><span>${group.participantIds.length} entries</span></div><button class="btn btn-sm ${open?'btn-quiet':'btn-primary'}" data-action="toggle-group-result" data-stage="${stage.key}" data-group="${group.id}">${open?'Hide':'Reveal scores'}</button></div>${open?`<div class="result-body">${renderStageTable(stage,group)}</div>`:''}</section>`;
  }
  function renderStageTable(stage,group){
    const ranking=stage.results.rankingByGroup[group.id] || [];
    return `<div class="table-wrap"><table><thead><tr><th>Place</th><th>Entry</th>${stage.criteria.map(c=>`<th>${escapeHtml(c.name)}</th>`).join('')}<th>Round</th><th>Total</th></tr></thead><tbody>${ranking.map((id,index)=>{
      const row=stage.results.byId[id];
      return `<tr><td><span class="place-rank">${index+1}</span></td><td>${participantLine(id)}</td>${stage.criteria.map(c=>`<td class="num">${row.criteria[c.id].toFixed(1)}</td>`).join('')}<td class="num">${row.roundScore.toFixed(1)}</td><td class="num">${row.total.toFixed(1)}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  function renderOverallRanking(){
    const ranking=buildOverallRanking();
    const champion=BY_ID[state.champion];
    const avg=round1(ranking.reduce((sum,row)=>sum+row.score,0)/ranking.length);
    const topZone=bestZone(ranking);
    return `<div class="overall-hero"><div>${renderChampionCard(champion.id)}</div><div class="overall-stats"><div class="overall-stat"><b>60</b><span>Final ranking</span></div><div class="overall-stat"><b>${avg}</b><span>Average exit score</span></div><div class="overall-stat"><b>${escapeHtml(topZone)}</b><span>Strongest zone</span></div><div class="overall-stat"><b>7</b><span>Scoring stages</span></div></div></div>
      <div class="panel overall-ranking"><div class="panel-title"><h2>Complete Ranking</h2><small>All 60 entries</small></div><div class="panel-pad"><div class="table-wrap"><table><thead><tr><th>Rank</th><th>Entry</th><th>Country</th><th>Exit stage</th><th>Last score</th><th>Duel wins</th></tr></thead><tbody>${ranking.map(row=>`<tr><td><span class="place-rank">${row.rank}</span></td><td>${participantLine(row.id)}</td><td>${escapeHtml(BY_ID[row.id].country)}</td><td>${escapeHtml(row.exit)}</td><td class="num">${row.score.toFixed(1)}</td><td class="num">${row.duelWins}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  }
  function buildOverallRanking(){
    if(!state.completed) return [];
    const rows=[];
    rows.push({id:state.playoff.matches.F.winner,rank:1,exit:'Champion',score:scoreFromStage('f3',state.playoff.matches.F.winner,'total')});
    rows.push({id:state.playoff.matches.F.loser,rank:2,exit:'Final',score:scoreFromStage('f3',state.playoff.matches.F.loser,'total')});
    rows.push({id:state.playoff.matches.T.winner,rank:3,exit:'Third Place',score:scoreFromStage('f3',state.playoff.matches.T.winner,'total')});
    rows.push({id:state.playoff.matches.T.loser,rank:4,exit:'Final Four',score:scoreFromStage('f3',state.playoff.matches.T.loser,'total')});
    appendEliminated(rows,'f3',5,'Final Round 3');
    appendEliminated(rows,'f2',7,'Final Round 2');
    appendEliminated(rows,'f1',11,'Final Round 1');
    appendEliminated(rows,'sf',17,'Semifinal Pools');
    appendEliminated(rows,'main',25,'Main Groups');
    appendEliminated(rows,'q2',33,'Qualification Round 2');
    appendEliminated(rows,'qr1',41,'Qualification Round 1');
    rows.forEach(row=>row.duelWins=countDuelWins(row.id));
    return rows.sort((a,b)=>a.rank-b.rank);
  }
  function appendEliminated(rows,stageKey,startRank,exit){
    const stage=state.stages[stageKey];
    if(!stage) return;
    const ids=stage.groups.flatMap(group=>stage.advancement[group.id]?.eliminated||[]);
    const sorted=sortIds(ids,id=>stage.results.byId[id]);
    sorted.forEach((id,index)=>rows.push({id,rank:startRank+index,exit,score:stage.results.byId[id].total}));
  }
  function countDuelWins(id){
    let wins=0;
    for(const key of scoringStageKeys()){
      const stage=state.stages[key];
      if(!stage) continue;
      for(const group of stage.groups){
        for(const c of stage.criteria.filter(item=>item.type==='duel')){
          const sheet=stageSheet(stage,group.id,c.id);
          if(!sheet) continue;
          for(const pair of sheet.pairs){
            if(pair.a===id&&pair.value>5) wins++;
            if(pair.b===id&&pair.value<5) wins++;
          }
        }
      }
    }
    return wins;
  }
  function bestZone(ranking){
    const top20=ranking.slice(0,20);
    const scores={};
    top20.forEach(row=>{
      const zone=BY_ID[row.id].zone;
      scores[zone]=(scores[zone]||0)+(21-row.rank);
    });
    const best=Object.entries(scores).sort((a,b)=>b[1]-a[1])[0]?.[0];
    return ZONES.find(zone=>zone.id===best)?.name||'—';
  }

  function randomizeSheet(stage,group,c){
    const sheet=stageSheet(stage,group.id,c.id);
    const rng=rngFor(`test|${stage.key}|${group.id}|${c.id}|${Date.now()}`);
    if(sheet.type==='duel') sheet.pairs.forEach(pair=>pair.value=2+Math.floor(rng()*7));
    if(sheet.type==='rank') sheet.order=shuffle(sheet.order,rng);
    if(sheet.type==='rate') Object.keys(sheet.ratings).forEach(id=>sheet.ratings[id]=4+Math.round(rng()*12)/2);
    sheet.saved=true;
  }
  function randomizeCriterion(){
    const stage=getCurrentStage();
    const group=findGroup(stage,ui.scoringGroup);
    const c=stage?.criteria.find(item=>item.id===ui.scoringCriterion);
    if(!stage||!group||!c||group.status==='locked') return;
    randomizeSheet(stage,group,c);
    saveState('Criterion randomized');
    render();
  }
  function randomizeGroup(){
    const stage=getCurrentStage();
    const group=findGroup(stage,ui.scoringGroup);
    if(!stage||!group||group.status==='locked') return;
    stage.criteria.forEach(c=>randomizeSheet(stage,group,c));
    saveState('Group randomized');
    render();
  }
  function randomizeStage(){
    const stage=getCurrentStage();
    if(!stage) return;
    stage.groups.filter(group=>group.status!=='locked').forEach(group=>stage.criteria.forEach(c=>randomizeSheet(stage,group,c)));
    saveState('Stage randomized');
    render();
  }

  function renderConfirm(){
    if(!ui.confirm) return '';
    return `<div class="modal-backdrop"><div class="modal"><h3>${escapeHtml(ui.confirm.title)}</h3><p>${escapeHtml(ui.confirm.text)}</p><div class="modal-actions"><button class="btn btn-quiet" data-action="cancel-confirm">Cancel</button><button class="btn btn-red" data-action="confirm-reset">Reset</button></div></div></div>`;
  }
  function bindEvents(){
    app.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{ui.view=button.dataset.view;render();}));
    app.querySelector('[data-input="address-search"]')?.addEventListener('input',event=>{ui.addressQuery=event.target.value;render();});
    app.querySelectorAll('[data-zone-filter]').forEach(button=>button.addEventListener('click',()=>{ui.addressZone=button.dataset.zoneFilter;render();}));
    app.querySelectorAll('[data-status-filter]').forEach(button=>button.addEventListener('click',()=>{ui.addressStatus=button.dataset.statusFilter;render();}));
    app.querySelectorAll('[data-scoring-group]').forEach(button=>button.addEventListener('click',()=>{
      ui.scoringGroup=button.dataset.scoringGroup;
      const stage=getCurrentStage();
      ui.scoringCriterion=stage?.criteria[0]?.id||null;
      render();
    }));
    app.querySelectorAll('[data-scoring-criterion]').forEach(button=>button.addEventListener('click',()=>{ui.scoringCriterion=button.dataset.scoringCriterion;render();}));
    app.querySelectorAll('[data-adv-stage]').forEach(button=>button.addEventListener('click',()=>{
      ui.advancementStage=button.dataset.advStage;
      ui.advancementGroup=state.stages[ui.advancementStage].groups.find(group=>group.status==='locked')?.id||null;
      render();
    }));
    app.querySelectorAll('[data-adv-group]').forEach(button=>button.addEventListener('click',()=>{ui.advancementGroup=button.dataset.advGroup;render();}));

    app.querySelectorAll('[data-duel]').forEach(input=>input.addEventListener('input',event=>{
      const sheet=stageSheet(state.stages[event.target.dataset.stage],event.target.dataset.group,event.target.dataset.criterion);
      const pair=sheet.pairs.find(item=>item.id===event.target.dataset.duel);
      pair.value=Number(event.target.value);
      app.querySelector(`[data-duel-left="${pair.id}"]`).textContent=pair.value;
      app.querySelector(`[data-duel-right="${pair.id}"]`).textContent=10-pair.value;
      const pct=pair.value*10;
      event.target.style.background=`linear-gradient(90deg,var(--blue) 0 ${pct}%,var(--gray-200) ${pct}% 100%)`;
    }));
    app.querySelectorAll('[data-rate]').forEach(input=>input.addEventListener('input',event=>{
      const sheet=stageSheet(state.stages[event.target.dataset.stage],event.target.dataset.group,event.target.dataset.criterion);
      sheet.ratings[event.target.dataset.rate]=Number(event.target.value);
      app.querySelector(`[data-rate-value="${event.target.dataset.rate}"]`).textContent=Number(event.target.value).toFixed(1);
      const pct=(Number(event.target.value)-1)/9*100;
      event.target.style.background=`linear-gradient(90deg,var(--blue) 0 ${pct}%,var(--gray-200) ${pct}% 100%)`;
    }));
    app.querySelectorAll('[data-rank-move]').forEach(button=>button.addEventListener('click',()=>moveRank(button.dataset.rankId,button.dataset.rankMove)));
    app.querySelectorAll('.rank-item[draggable="true"]').forEach(item=>{
      item.addEventListener('dragstart',()=>{ui.dragId=item.dataset.rankId;item.classList.add('dragging');});
      item.addEventListener('dragend',()=>{ui.dragId=null;item.classList.remove('dragging');});
      item.addEventListener('dragover',event=>event.preventDefault());
      item.addEventListener('drop',event=>{event.preventDefault();dropRank(item.dataset.rankId);});
    });
    app.querySelectorAll('[data-reveal-slot]').forEach(button=>button.addEventListener('click',()=>revealSlot(button.dataset.stage,button.dataset.group,button.dataset.revealSlot)));
    app.querySelectorAll('[data-playoff-match]').forEach(button=>button.addEventListener('click',()=>resolvePlayoffMatch(button.dataset.playoffMatch)));
    app.querySelectorAll('[data-action]').forEach(button=>button.addEventListener('click',()=>handleAction(button)));
  }
  function moveRank(id,direction){
    const stage=getCurrentStage();
    const sheet=stageSheet(stage,ui.scoringGroup,ui.scoringCriterion);
    if(!sheet || sheet.type!=='rank') return;
    const index=sheet.order.indexOf(id);
    const next=direction==='up'?index-1:index+1;
    if(next<0||next>=sheet.order.length) return;
    [sheet.order[index],sheet.order[next]]=[sheet.order[next],sheet.order[index]];
    render();
  }
  function dropRank(targetId){
    if(!ui.dragId||ui.dragId===targetId) return;
    const stage=getCurrentStage();
    const sheet=stageSheet(stage,ui.scoringGroup,ui.scoringCriterion);
    const from=sheet.order.indexOf(ui.dragId);
    const to=sheet.order.indexOf(targetId);
    const [moved]=sheet.order.splice(from,1);
    sheet.order.splice(to,0,moved);
    ui.dragId=null;
    render();
  }
  function handleAction(button){
    const action=button.dataset.action;
    if(action==='start') return startTournament();
    if(action==='save-sheet'){
      const sheet=stageSheet(state.stages[button.dataset.stage],button.dataset.group,button.dataset.criterion);
      sheet.saved=true;
      saveState('Criterion saved');
      return render();
    }
    if(action==='lock-group') return lockGroup(button.dataset.stage,button.dataset.group);
    if(action==='continue-stage') return continueAfterAdvancement();
    if(action==='start-draw') return startSequentialDraw(button.dataset.drawType);
    if(action==='reveal-draw-slot') return revealDrawSlot(button.dataset.drawType);
    if(action==='auto-draw') return autoCompleteDraw(button.dataset.drawType);
    if(action==='confirm-draw') return confirmSequentialDraw(button.dataset.drawType);
    if(action==='random-criterion') return randomizeCriterion();
    if(action==='random-group') return randomizeGroup();
    if(action==='random-stage') return randomizeStage();
    if(action==='reveal-all-group') return revealAllGroup(button.dataset.stage,button.dataset.group);
    if(action==='open-group-advancement'){
      ui.view='advancement';
      ui.advancementStage=button.dataset.stage;
      ui.advancementGroup=button.dataset.group;
      return render();
    }
    if(action==='toggle-group-result'){
      const key=resultKey(button.dataset.stage,button.dataset.group);
      state.resultsRevealed[key]=!state.resultsRevealed[key];
      saveState();
      return render();
    }
    if(action==='export') return exportState();
    if(action==='import') return importFile.click();
    if(action==='reset'){
      ui.confirm={title:'Reset tournament?',text:'All local progress, draws and scores will be removed.'};
      return render();
    }
    if(action==='cancel-confirm'){
      ui.confirm=null;
      return render();
    }
    if(action==='confirm-reset'){
      localStorage.removeItem(STORAGE_KEY);
      state=freshState();
      ui={...ui,view:'addresses',confirm:null,resultOpen:{},addressStatus:'ALL'};
      return render();
    }
  }
  function exportState(){
    const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download=`urban-beauty-tournament-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  importFile.addEventListener('change',async event=>{
    const file=event.target.files?.[0];
    if(!file) return;
    try{
      const parsed=JSON.parse(await file.text());
      if(parsed.version!==VERSION) throw new Error('Unsupported file version');
      state=parsed;
      saveState('State imported');
      render();
    }catch(error){
      toast(error.message||'Import failed');
    }
    event.target.value='';
  });
  function toast(message){
    document.querySelector('.toast')?.remove();
    const el=document.createElement('div');
    el.className='toast';
    el.textContent=message;
    document.body.appendChild(el);
    setTimeout(()=>el.remove(),1800);
  }

  function testAutoFillCurrentGroup(){
    randomizeGroup();
    return true;
  }
  function testAutoCompleteCurrentGroup(){
    const stage=getCurrentStage();
    const group=findGroup(stage,ui.scoringGroup);
    if(!stage||!group||group.status==='locked') return false;
    stage.criteria.forEach(c=>randomizeSheet(stage,group,c));
    lockGroup(stage.key,group.id);
    return true;
  }
  function testRevealCurrentGroup(){
    const stage=state.stages[ui.advancementStage||state.currentStage];
    const groupId=ui.advancementGroup||stage?.groups.find(group=>group.status==='locked')?.id;
    if(!stage||!groupId) return false;
    revealAllGroup(stage.key,groupId);
    return true;
  }
  window.__URBAN_TEST__={
    getState:()=>state,
    startTournament,
    testAutoFillCurrentGroup,
    testAutoCompleteCurrentGroup,
    testRevealCurrentGroup,
    continueAfterAdvancement,
    startSequentialDraw,
    revealDrawSlot,
    autoCompleteDraw,
    confirmSequentialDraw,
    resolvePlayoffMatch,
    buildOverallRanking
  };

  render();
})();
