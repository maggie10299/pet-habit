const {useState,useEffect,useRef,useCallback,useMemo}=React;
const APP_VERSION="v1.3.4";
const APP_SCHEMA_VERSION=2;
const SAVE_PROTECTION_VERSION=1;
const SAVE_SNAPSHOT_PREFIX="petHabitSafeSnapshot_";
const SAVE_RESTORE_POINTER_KEY="petHabitLatestSafeSnapshot";
const GOOGLE_CLIENT_ID="1062294435800-gq20r09217187ja98c1liqctsqvq5gal.apps.googleusercontent.com";
const TODO_GOOGLE_CLIENT_ID=GOOGLE_CLIENT_ID;
const TODO_ADVENTURE_CAMP_ASSET="TODO_ADVENTURE_CAMP_ASSET";
const TODO_PET_ACCESSORY_MAPPING="TODO_PET_ACCESSORY_MAPPING";
const DEVELOPER_MODE=window.APP_ENV!=="production"&&new URLSearchParams(location.search).get("dev")==="1";
if(!DEVELOPER_MODE){
  try{localStorage.removeItem("petHabitDeveloperMode");}catch(e){}
}
const FEATURE_FLAGS={
  adventure:true,
  cloudSave:true,
  googleLogin:true
};
const PRODUCTION_APP_URL="https://pet.maggielab.tw/";
const LEGACY_APP_HOST="maggie10299.github.io";
const isLegacyMigrationPortal=()=>location.hostname===LEGACY_APP_HOST&&location.pathname.startsWith("/pet-habit/")||window.__PET_HABIT_LEGACY_PORTAL_QA===true;
if(window.PetHabitPlatform){
  window.PetHabitPlatform.FeatureFlags={...window.PetHabitPlatform.FeatureFlags,...FEATURE_FLAGS};
}
const isFeatureEnabled=(name)=>name==="adventure"?(!!(FEATURE_FLAGS&&FEATURE_FLAGS[name])||DEVELOPER_MODE):!!(FEATURE_FLAGS&&FEATURE_FLAGS[name]);
const makeLocalSaveId=()=>"local_"+Date.now()+"_"+Math.random().toString(36).slice(2,10);
const safeParseJSON=(raw,fallback=null)=>{try{return raw?JSON.parse(raw):fallback;}catch(e){return fallback;}};
const isPetHabitBackupMetadataKey=(key)=>key===SAVE_RESTORE_POINTER_KEY||
  key==="petHabitLastMigrationSnapshot"||key==="petHabitLastRestoreAt"||
  key==="petHabitMigrationError"||key==="petHabitRestoreError"||
  key.startsWith(SAVE_SNAPSHOT_PREFIX);
const isPetHabitOfficialSaveKey=(key)=>key==="habitKingdom"||key==="lastLogin_hk"||key==="lastStreak_hk"||
  key==="musicOn_hk"||key==="sfxOn_hk"||key==="weather_hk"||key==="parkPetPan_hk"||key==="parkKidPan_hk"||key==="parkOwnerPos_hk"||
  key==="outingScene_hk"||key==="petHabitFamily_v1"||
  key.startsWith("habitKingdom_player_")||key.startsWith("lastLogin_hk_")||key.startsWith("lastStreak_hk_")||
  key.startsWith("musicOn_hk_")||key.startsWith("sfxOn_hk_")||key.startsWith("weather_hk_")||key.startsWith("parkPetPan_hk_")||key.startsWith("parkOwnerPos_hk_")||
  key.startsWith("parkKidPan_hk_")||key.startsWith("outingScene_hk_")||
  key.startsWith("founderGift_v1_claimed")||key.startsWith("petHabitRedeemedCodes_")||
  key.startsWith("petHabitRewardLedger_")||key.startsWith("roomDecorPos_hk")||
  key.startsWith("petHabitAdventureKeys_")||key.startsWith("petHabitAdventureKeyGrant_")||
  key.startsWith("petHabitForestMiniGames_")||
  key.startsWith("petHabitGoogleLocalBinding_")||
  key==="petHabitGift_schoolScene_20260701_claimed"||key==="petHabitGift_schoolScene_20260701_ceremonySeen";
const cleanupSaveSnapshots=()=>{
  const snaps=Object.keys(localStorage).filter(k=>k.startsWith(SAVE_SNAPSHOT_PREFIX)).map(k=>{
    const snap=safeParseJSON(localStorage.getItem(k),null);
    return {key:k,createdAt:snap&&snap.createdAt?snap.createdAt:k.replace(SAVE_SNAPSHOT_PREFIX,"")};
  }).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  snaps.slice(5).forEach(s=>localStorage.removeItem(s.key));
  if(snaps[0]&&localStorage.getItem(snaps[0].key)!==null)localStorage.setItem(SAVE_RESTORE_POINTER_KEY,snaps[0].key);
  else localStorage.removeItem(SAVE_RESTORE_POINTER_KEY);
};
const backupLocalStorageSnapshot=(reason)=>{
  try{
    const key=SAVE_SNAPSHOT_PREFIX+new Date().toISOString();
    const snapshot={version:SAVE_PROTECTION_VERSION,reason,createdAt:new Date().toISOString(),localStorage:{}};
    Object.keys(localStorage).forEach(k=>{
      if(isPetHabitOfficialSaveKey(k)&&!isPetHabitBackupMetadataKey(k))snapshot.localStorage[k]=localStorage.getItem(k);
    });
    localStorage.setItem(key,JSON.stringify(snapshot));
    localStorage.setItem(SAVE_RESTORE_POINTER_KEY,key);
    cleanupSaveSnapshots();
    return key;
  }catch(e){return null;}
};
const restoreLatestSafeSnapshot=()=>{
  try{
    const targetKey=localStorage.getItem(SAVE_RESTORE_POINTER_KEY);
    backupLocalStorageSnapshot("restore-before");
    const snap=safeParseJSON(targetKey&&localStorage.getItem(targetKey),null);
    if(!snap||!snap.localStorage)return false;
    Object.keys(snap.localStorage).forEach(k=>{
      if(!isPetHabitOfficialSaveKey(k)||isPetHabitBackupMetadataKey(k))return;
      if(snap.localStorage[k]===null||snap.localStorage[k]===undefined)localStorage.removeItem(k);
      else localStorage.setItem(k,snap.localStorage[k]);
    });
    Object.keys(localStorage).forEach(k=>{
      if(isPetHabitOfficialSaveKey(k)&&!isPetHabitBackupMetadataKey(k)&&!Object.prototype.hasOwnProperty.call(snap.localStorage,k)){
        localStorage.removeItem(k);
      }
    });
    localStorage.setItem("petHabitLastRestoreAt",new Date().toISOString());
    setTimeout(()=>location.reload(),120);
    return true;
  }catch(e){
    localStorage.setItem("petHabitRestoreError",String(e&&e.message||e));
    return false;
  }
};
window.petHabitRestoreLatestSafeSnapshot=restoreLatestSafeSnapshot;
const migrateSaveDataSafely=()=>{
  try{
    const flag="petHabitSchemaVersion";
    const current=Number(localStorage.getItem(flag)||"0");
    if(current>=APP_SCHEMA_VERSION)return true;
    const snapshotKey=backupLocalStorageSnapshot("schema-"+current+"-to-"+APP_SCHEMA_VERSION);
    const familyRaw=localStorage.getItem("petHabitFamily_v1");
    const writes=[];
    if(familyRaw){
      const family=safeParseJSON(familyRaw,null);
      if(family&&Array.isArray(family.players)){
        const migratedFamily={...family,players:family.players.map(p=>({
          ...p,
          localSaveId:p.localSaveId||makeLocalSaveId(),
          futureGoogleUserId:p.futureGoogleUserId||"",
          loginStatus:p.loginStatus||"local",
          cloudSaveStatus:p.cloudSaveStatus||"not_connected"
        }))};
        const validPlayers=Array.isArray(migratedFamily.players)&&migratedFamily.players.length>0&&migratedFamily.players.every((p,idx)=>{
          const old=family.players[idx]||{};
          return p&&p.id===old.id&&p.storageKey===old.storageKey&&p.storageKey&&safeParseJSON(localStorage.getItem(p.storageKey)||"{}",{})!==null;
        });
        if(!validPlayers)throw new Error("Migration validation failed: invalid family players");
        writes.push(["petHabitFamily_v1",JSON.stringify(migratedFamily)]);
      }
    }
    const mainRaw=localStorage.getItem("habitKingdom");
    if(mainRaw&&safeParseJSON(mainRaw,null)===null)throw new Error("Migration validation failed: habitKingdom is not valid JSON");
    writes.forEach(([k,v])=>localStorage.setItem(k,v));
    localStorage.setItem(flag,String(APP_SCHEMA_VERSION));
    localStorage.setItem("petHabitLastMigrationSnapshot",snapshotKey||"");
    return true;
  }catch(e){
    localStorage.setItem("petHabitMigrationError",String(e&&e.message||e));
    return false;
  }
};
window.__PET_HABIT_BOOT_STATUS={migrationOk:migrateSaveDataSafely(),schemaVersion:APP_SCHEMA_VERSION};

const trackSafe=(event,params={})=>{
  try{
    if(window.trackGameEvent) window.trackGameEvent(event,params);
  }catch(e){
    console.warn("[MaggieLab Analytics] trackSafe error",e);
  }
};
const loadGoogleIdentityScript=()=>{
  if(window.google&&window.google.accounts&&window.google.accounts.id)return Promise.resolve();
  if(window.__petHabitGoogleScriptPromise)return window.__petHabitGoogleScriptPromise;
  window.__petHabitGoogleScriptPromise=new Promise((resolve,reject)=>{
    const existing=document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if(existing){
      existing.addEventListener("load",()=>resolve(),{once:true});
      existing.addEventListener("error",()=>reject(new Error("Google Identity script failed")),{once:true});
      return;
    }
    const s=document.createElement("script");
    s.src="https://accounts.google.com/gsi/client";
    s.async=true;
    s.defer=true;
    s.onload=()=>resolve();
    s.onerror=()=>reject(new Error("Google Identity script failed"));
    document.head.appendChild(s);
  });
  return window.__petHabitGoogleScriptPromise;
};
const decodeGoogleCredential=(credential)=>{
  try{
    const payload=credential.split(".")[1]||"";
    let normalized=payload.replace(/-/g,"+").replace(/_/g,"/");
    normalized+=Array((4-normalized.length%4)%4+1).join("=");
    const json=decodeURIComponent(Array.prototype.map.call(atob(normalized),c=>"%"+("00"+c.charCodeAt(0).toString(16)).slice(-2)).join(""));
    return JSON.parse(json);
  }catch(e){return null;}
};
const googleBindingKey=(localSaveId)=>"petHabitGoogleLocalBinding_"+(localSaveId||"unknown");
const rewardLedgerKeyFor=(playerId)=>"petHabitRewardLedger_"+(playerId||"solo");
const readRewardLedger=(playerId)=>{
  const data=safeParseJSON(localStorage.getItem(rewardLedgerKeyFor(playerId)),[]);
  return Array.isArray(data)?data:[];
};
const writeRewardLedger=(playerId,ledger)=>{
  localStorage.setItem(rewardLedgerKeyFor(playerId),JSON.stringify(Array.isArray(ledger)?ledger:[]));
};
const makeTransactionId=(prefix,referenceId)=>prefix+"_"+String(referenceId||"ref").replace(/[^a-zA-Z0-9_-]/g,"").slice(0,28)+"_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);
const normalizeStarLedger=(rows)=>Array.isArray(rows)?rows.map(row=>typeof row==="string"
  ?{transactionId:"legacy_reward_"+row,legacyRewardId:row,amount:0,direction:"credit",reason:"task_reward",referenceId:row,timestamp:""}
  :row).filter(Boolean):[];
const hasStarTransaction=(rows,transactionId)=>{
  if(!transactionId)return false;
  return normalizeStarLedger(rows).some(row=>row&&row.transactionId===transactionId);
};
const appendStarTransaction=(rows,tx)=>{
  const ledger=normalizeStarLedger(rows);
  if(hasStarTransaction(ledger,tx&&tx.transactionId))return ledger;
  return [...ledger,{transactionId:tx.transactionId,amount:Number(tx.amount||0),direction:tx.direction,reason:tx.reason,referenceId:String(tx.referenceId||""),timestamp:tx.timestamp||new Date().toISOString()}];
};
const markRewardGranted=(playerId,rewardId)=>{
  const ledger=readRewardLedger(playerId);
  if(ledger.indexOf(rewardId)>=0||normalizeStarLedger(ledger).some(row=>row.legacyRewardId===rewardId||row.referenceId===rewardId))return false;
  const next=appendStarTransaction(ledger,{transactionId:"reward_"+rewardId,amount:0,direction:"credit",reason:"task_reward",referenceId:rewardId});
  next.push(rewardId);
  writeRewardLedger(playerId,next);
  return true;
};
const WISH_STATUS={
  WAITING_PARENT_APPROVAL:"waiting_parent_approval",
  ACTIVE:"active",
  READY_FOR_PARENT:"ready_for_parent",
  WAITING_FULFILLMENT:"waiting_fulfillment",
  COMPLETED:"completed",
  CHANGE_REQUESTED:"change_requested"
};
const FAMILY_PROMISE_STATUS={REQUESTED:"requested",WAITING_FULFILLMENT:"waiting_fulfillment",COMPLETED:"completed"};
const WISH_ICONS=["🌟","🎨","📚","🧸","🚲","🎂","🎮","🍦","🎒","🎁"];
const FAMILY_PROMISE_ICONS=["🍦","🏖️","🎬","📚","🚲","🍕","🧁","🎨","🌳","🎁"];
const WISH_TARGET_OPTIONS=[10,20,30,50,100,200];
const WISH_DEPOSIT_OPTIONS=[1,5,10];
// Ideas are things to do together, so a child who cannot type yet can still make a wish.
const WISH_IDEAS=[["🌳","一起去公園玩"],["🍕","選一次晚餐"],["🎬","全家一起看電影"],["🧁","一起做點心"],["📖","多聽一個睡前故事"],["🎲","一起玩桌遊"]];
// Amounts offered for the current wish; the last one fills it exactly when there are enough stars.
const wishDepositChoices=(remaining,points)=>{
  if(!(remaining>0))return WISH_DEPOSIT_OPTIONS;
  const steps=[...WISH_DEPOSIT_OPTIONS,50].filter(v=>v<remaining);
  return points>=remaining?[...steps.slice(-3),remaining]:steps;
};
const STARTER_ROOM_BED_ID="cream_wood_bed";
const normalizeWishV13=(wish)=>{
  if(!wish||typeof wish!=="object")return null;
  const id=String(wish.id||makeTransactionId("wish","legacy"));
  const legacyStatus=String(wish.status||"").toLowerCase();
  const target=Number(wish.targetStars!=null?wish.targetStars:(wish.pts!=null?wish.pts:wish.kidPts));
  const savings=Math.max(0,Number(wish.savingsStars||0)||0);
  let status=wish.statusV13||wish.v13Status||legacyStatus||WISH_STATUS.WAITING_PARENT_APPROVAL;
  if(["pending","requesting"].includes(legacyStatus))status=WISH_STATUS.READY_FOR_PARENT;
  if(legacyStatus==="done"||legacyStatus==="completed")status=WISH_STATUS.COMPLETED;
  if(legacyStatus==="active"&&!(wish.v13MigratedAt||wish.targetStars!=null))status=WISH_STATUS.WAITING_PARENT_APPROVAL;
  if(!Object.values(WISH_STATUS).includes(status))status=WISH_STATUS.WAITING_PARENT_APPROVAL;
  return {
    ...wish,
    id,
    type:"personal_wish",
    name:wish.name||wish.label||"我的願望",
    label:wish.label||wish.name||"我的願望",
    icon:wish.icon||wish.emoji||"🌟",
    emoji:wish.emoji||wish.icon||"🌟",
    status,
    targetStars:Number.isFinite(target)&&target>0?target:null,
    savingsStars:savings,
    legacyTargetStars:Number.isFinite(target)&&target>0?target:null,
    v13MigratedAt:wish.v13MigratedAt||new Date().toISOString()
  };
};
const normalizeWishesV13=(wishes)=>{
  const normalized=(Array.isArray(wishes)?wishes:[]).map(normalizeWishV13).filter(Boolean);
  const activeLike=normalized.filter(w=>w.status!==WISH_STATUS.COMPLETED);
  const completed=normalized.filter(w=>w.status===WISH_STATUS.COMPLETED);
  return [...activeLike.slice(0,1),...completed];
};
const getCurrentPersonalWish=(wishes)=>normalizeWishesV13(wishes).find(w=>w.status!==WISH_STATUS.COMPLETED)||null;
const wishMemoriesFromWishes=(wishes,existing=[])=>{
  const seen=new Set((Array.isArray(existing)?existing:[]).map(m=>m&&m.id));
  const out=Array.isArray(existing)?[...existing]:[];
  normalizeWishesV13(wishes).forEach(w=>{
    if(w.status===WISH_STATUS.COMPLETED&&!seen.has("personal_"+w.id)){
      out.push({id:"personal_"+w.id,type:"personal_wish",name:w.name||w.label,icon:w.icon||w.emoji||"🌟",targetStars:w.targetStars||w.legacyTargetStars||0,completedAt:w.completedAt||w.fulfilledAt||w.redeemedAt||""});
      seen.add("personal_"+w.id);
    }
  });
  return out;
};

trackSafe("view_product");


/* ═══════════════ DESIGN TOKENS ═══════════════ */
const C={
  bg:"#FFFBF0", card:"#FFFFFF", yellow:"var(--theme-soft,#FFE566)",
  butter:"var(--theme-mid,#FFD97D)", orange:"var(--theme-main,#F5A623)", peach:"#FFE0B0",
  brown:"var(--theme-dark,#4A3000)", soft:"#9A7040", light:"#FFF8E0",
  green:"#DFFFCC", pink:"#FFE0EC", blue:"#E0F4FF",
  red:"#FFD0D0", explore:"#DDF4C8", backpack:"#FFF2B8", care:"#FFDCE5", info:"#E0F4FF",
};

const bub=(bg,r)=>({background:bg||C.card,borderRadius:r||999,
  boxShadow:"0 5px 0 rgba(150,80,0,.11),inset 0 -2px 0 rgba(0,0,0,.05)",
  border:"2px solid rgba(255,255,255,.88)"});

const cardS=(bg)=>({background:bg||C.card,borderRadius:24,
  boxShadow:"0 6px 0 rgba(190,120,40,.09),0 2px 18px rgba(0,0,0,.04)",
  border:"2px solid var(--theme-border,rgba(255,215,140,.22))"});

const DEFAULT_TASKS=[
  {id:1,icon:"🏫",label:"7:40前到校",pts:20},
  {id:2,icon:"✏️",label:"作業完整寫完",pts:40},
  {id:3,icon:"🌙",label:"21:30前上床",pts:40},
];

// 孩子昨天已經打勾、但家長還沒確認的約定。家長按過「取消」的不會再列出來。
// 只開放隔天補確認：星星和成長照給，但不算進連續天數（Maggie 的規則）。
const getLateApprovals=(checked,tasks,weekendTasks)=>{
  const y=new Date();y.setDate(y.getDate()-1);
  const date=y.toLocaleDateString("zh-TW");
  const rows=(list,kid,ok,weekend)=>list.map(task=>({kidKey:kid+date+"-"+task.id,okKey:ok+date+"-"+task.id,task,date,weekend}));
  return [...rows(tasks,"kid-","ok-",false),...rows(weekendTasks,"wkid-","wkok-",true)]
    .filter(row=>checked[row.kidKey]&&!(row.okKey in checked));
};

const WEEKEND_TASKS=[
  {id:"w1",icon:"🏃",label:"運動 30 分鐘",pts:20},
  {id:"w2",icon:"🧹",label:"幫忙打掃家裡",pts:30},
];

const OFFICIAL_EVENTS=[
  {
    id:"summer_2026",
    title:"🌞 暑假特別任務",
    provider:"Maggie Lab",
    startDate:"2026-07-01",
    endDate:"2026-08-31",
    reward:{foodId:"f1",emoji:"🍎",label:"蘋果",qty:20},
    missions:[
      {id:"reading",icon:"📚",title:"閱讀挑戰",target:20,unit:"本"},
      {id:"exercise",icon:"⚽",title:"運動挑戰",target:20,unit:"次"},
    ]
  }
];
const WISH_STAR_OPTIONS=[10,20,50,100,200,500];

const LEVELS=[
  {lv:1,name:"小豆豆",stage:"幼年期",emoji:"🌱",min:0,sz:.8},
  {lv:2,name:"奶油捲",stage:"幼年期",emoji:"🌱",min:150,sz:.88},
  {lv:3,name:"星星跑",stage:"成長中",emoji:"🌿",min:400,sz:.96},
  {lv:4,name:"彩虹夢",stage:"成長中",emoji:"🌿",min:800,sz:1.03},
  {lv:5,name:"魔法姬",stage:"完全進化",emoji:"✨",min:1500,sz:1.1},
];
const PET_GROWTH_CONFIG={
  maxPerStage:100,
  stages:[
    {stage:"juvenile",label:"幼年期",emoji:"🌱",displayScale:1,anchorScale:1,bodyY:3},
    {stage:"growing",label:"成長期",emoji:"🌿",displayScale:1.03,anchorScale:1.06,bodyY:0},
    {stage:"teen",label:"少年期",emoji:"🌳",displayScale:1.06,anchorScale:1.12,bodyY:-2},
  ],
  rewards:{
    daily_task:2,
    feed_pet:1,
    park_play:1,
    forest_complete:3,
    special_mission:3,
  },
  // 互動（丟球、摸摸、採花、餵食）合計每天最多帶來的成長；心情照常增加，約定不受限制。
  interactionSources:["feed_pet","park_play"],
  interactionDailyMax:2,
};
function takeInteractionGrowth(record,day,amount){
  const used=record&&record.day===day?Math.max(0,Number(record.points)||0):0;
  const add=Math.max(0,Math.min(amount,PET_GROWTH_CONFIG.interactionDailyMax-used));
  return {add,record:{day,points:used+add}};
}
function getPetGrowthStage(stage){
  return PET_GROWTH_CONFIG.stages.find(g=>g.stage===(stage||"juvenile"))||PET_GROWTH_CONFIG.stages[0];
}
function normalizePetGrowth(stage,points){
  let current=getPetGrowthStage(stage);
  let progress=Math.max(0,Math.min(PET_GROWTH_CONFIG.maxPerStage,Number(points)||0));
  if(!stage&&progress>0){
    const total=progress;
    const idx=Math.min(PET_GROWTH_CONFIG.stages.length-1,Math.floor(total/PET_GROWTH_CONFIG.maxPerStage));
    current=PET_GROWTH_CONFIG.stages[idx]||current;
    progress=idx>=PET_GROWTH_CONFIG.stages.length-1?Math.min(total,PET_GROWTH_CONFIG.maxPerStage):total%PET_GROWTH_CONFIG.maxPerStage;
  }
  return {stage:current.stage,points:progress};
}
function advancePetGrowth(stage,points,add){
  const max=PET_GROWTH_CONFIG.maxPerStage;
  let idx=Math.max(0,PET_GROWTH_CONFIG.stages.findIndex(g=>g.stage===(stage||"juvenile")));
  let progress=Math.max(0,Math.min(max,Number(points)||0))+(Number(add)||0);
  let changed=false;
  while(progress>=max&&idx<PET_GROWTH_CONFIG.stages.length-1){
    progress-=max;idx++;changed=true;
  }
  if(idx>=PET_GROWTH_CONFIG.stages.length-1)progress=Math.min(max,progress);
  const next=PET_GROWTH_CONFIG.stages[idx]||PET_GROWTH_CONFIG.stages[0];
  return {stage:next.stage,points:progress,changed};
}

/* Updated by Claude on 2026/06/23
   Reason: New PNG art assets cover 4 pets only (小黃馬/貓咪/小狗/狐狸) — per requirement
   #1 and the "force simple pet reselection" requirement, the roster is reduced from 6
   to 4. 小黃雞(chick)/青蛙(frog)/卡皮巴拉(capy) are removed from selectable options.
   Per the confirmed plan: no player currently has frog/capy selected, so no data
   migration edge-case exists for those two. Players who DO have petType="chick" (if
   any exist) will be swept into the forced reselection flow (see petUpdate20260623
   logic near the App() component) same as everyone else — they keep all points/tasks/
   room/purchases, they just pick a new pet from the 4. SVG PetView fallback for "dog"
   is added further below (function Dog) so the game doesn't break before PNG assets
   are wired in by Codex. */
const PETS=[
  {id:"horse",label:"小黃馬",emoji:"🐴",desc:"活潑可愛，最愛奔跑！",c:"#FFE566",b:"#FFD97D"},
  {id:"cat",label:"貓咪",emoji:"🐱",desc:"慵懶優雅，愛撒嬌～",c:"#FFD97D",b:"#E8A020"},
  {id:"dog",label:"小狗",emoji:"🐶",desc:"忠心耿耿，最愛陪伴！",c:"#FFE8B8",b:"#D8A858"},
  {id:"fox",label:"小狐狸",emoji:"🦊",desc:"聰明機靈，最愛探險！",c:"#FF9F3F",b:"#D06000"},
];
const HERO_PET_LAYOUT=[
  {petType:"cat",size:.62,delay:"0s"},
  {petType:"horse",size:.74,delay:".18s"},
  {petType:"dog",size:.66,delay:".36s"},
  {petType:"fox",size:.60,delay:".54s"},
];
/* Original 6-pet roster (chick/frog/capy removed 2026/06/23) — kept for reference:
{id:"chick",label:"小黃雞",emoji:"🐣",desc:"嗶嗶嗶！活力滿滿！",c:"#FFE033",b:"#D4A000"},
{id:"frog",label:"青蛙",emoji:"🐸",desc:"呱呱！跳最高的我！",c:"#A8DDA8",b:"#4CAF50"},
{id:"capy",label:"卡皮巴拉",emoji:"🦫",desc:"佛系淡定，最會放鬆！",c:"#DEC4A8",b:"#8D6240"},
*/

const FOODS=[
  {id:"f1",emoji:"🍎",label:"蘋果",price:5,hunger:15},
  {id:"f2",emoji:"🥕",label:"紅蘿蔔",price:8,hunger:20},
  {id:"f3",emoji:"🌽",label:"玉米",price:12,hunger:25},
  {id:"f4",emoji:"🍓",label:"草莓",price:20,hunger:30},
  {id:"f5",emoji:"🥛",label:"牛奶",price:25,hunger:35},
  {id:"f6",emoji:"🍕",label:"披薩",price:40,hunger:45},
  {id:"f7",emoji:"🍔",label:"漢堡",price:45,hunger:48},
  {id:"f8",emoji:"🧁",label:"小蛋糕",price:50,hunger:50},
  {id:"f9",emoji:"🍰",label:"生日蛋糕",price:100,hunger:80},
  {id:"f10",emoji:"🍙",label:"飯糰",price:60,hunger:55},
  {id:"f11",emoji:"🍌",label:"香蕉",price:35,hunger:38},
  {id:"f12",emoji:"🥞",label:"鬆餅",price:85,hunger:70},
];

/* Updated by Claude on 2026/06/23
   Reason: Per this update's requirement #3 (商店整理), all clothing-type shop items
   are removed/de-listed this round — both pet outfits (OUTFITS) and kid clothing
   (KID_ITEMS). Kept as empty arrays (not deleted) so existing equip/shop-render code
   that maps over OUTFITS/KID_ITEMS doesn't break; the shop UI will simply show no
   items in those tabs. Previously-owned items (if any player already bought one)
   stay in their save data and will just render with no matching shop listing —
   does not crash, does not erase player data. Original 20+ item definitions are kept
   below as a comment block for Codex/future reference if clothing is reintroduced. */
const BLUE_BOW_COLLAR="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" fill="none"/><path d="M72 60 C44 34 18 28 14 51 C10 76 38 86 72 60Z" fill="#7EC8FF" stroke="#4C8FC0" stroke-width="6" stroke-linejoin="round"/><path d="M108 60 C136 34 162 28 166 51 C170 76 142 86 108 60Z" fill="#7EC8FF" stroke="#4C8FC0" stroke-width="6" stroke-linejoin="round"/><circle cx="90" cy="60" r="19" fill="#5AAFE8" stroke="#4C8FC0" stroke-width="6"/><path d="M29 49 C42 44 56 48 68 58" stroke="#EAF8FF" stroke-width="5" stroke-linecap="round" opacity=".8"/><path d="M151 49 C138 44 124 48 112 58" stroke="#EAF8FF" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`);
const RED_BOW_COLLAR="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" fill="none"/><path d="M72 60 C44 34 18 28 14 51 C10 76 38 86 72 60Z" fill="#FF8B9D" stroke="#C85B6D" stroke-width="6" stroke-linejoin="round"/><path d="M108 60 C136 34 162 28 166 51 C170 76 142 86 108 60Z" fill="#FF8B9D" stroke="#C85B6D" stroke-width="6" stroke-linejoin="round"/><circle cx="90" cy="60" r="19" fill="#F36F84" stroke="#C85B6D" stroke-width="6"/><path d="M29 49 C42 44 56 48 68 58" stroke="#FFE7EC" stroke-width="5" stroke-linecap="round" opacity=".85"/><path d="M151 49 C138 44 124 48 112 58" stroke="#FFE7EC" stroke-width="5" stroke-linecap="round" opacity=".85"/></svg>`);

const OUTFITS=[
  {id:"summer_straw_hat",slot:"hat",anchorSlot:"hat",emoji:"👒",label:"夏日草帽",price:260,
    asset:"assets/pet-accessories/summer_straw_hat.webp",
    thumb:"assets/pet-accessories/thumbs/summer_straw_hat.webp"},
  {id:"flower_crown",slot:"hat",anchorSlot:"hat",emoji:"🌸",label:"小花冠",price:240,
    asset:"assets/pet-accessories/flower_crown.webp",
    thumb:"assets/pet-accessories/thumbs/flower_crown.webp"},
  {id:"blue_bow_collar",slot:"hat",anchorSlot:"hat",emoji:"🎀",label:"藍色蝴蝶結（頭飾）",price:260,
    asset:BLUE_BOW_COLLAR,thumb:BLUE_BOW_COLLAR},
  {id:"red_bow_collar",slot:"hat",anchorSlot:"hat",emoji:"🎀",label:"紅色蝴蝶結（頭飾）",price:260,
    asset:RED_BOW_COLLAR,thumb:RED_BOW_COLLAR},
  {id:"founder_crown",slot:"hat",anchorSlot:"hat",emoji:"👑",label:"寵物王國皇冠（開國限定款）",price:0,
    asset:"assets/pet-accessories/founder/founder_crown.png",thumb:"assets/pet-accessories/founder/founder_crown.png",giftOnly:true,hidden:true,locked:true},
  {id:"forest_launch_balloon",slot:"floating",anchorSlot:"floating",emoji:"🎈",label:"探險氣球",price:0,
    asset:"assets/accessories/pet/forest_launch_balloon.png",thumb:"assets/accessories/pet/forest_launch_balloon.png",giftOnly:true,hidden:true,locked:true},
  /* A tall cone sits differently from the brimmed hats, so it carries its own
     offsets from the hat anchor: [x, y, y for the juvenile art], in percent. */
  {id:"new_year_2027_hat",slot:"hat",anchorSlot:"hat",emoji:"🎉",label:"2027 星星派對帽",price:0,
    asset:"assets/pet-accessories/new_year_2027_hat.webp",thumb:"assets/pet-accessories/new_year_2027_hat.webp",giftOnly:true,
    fit:{dog:[-6,-9,-7],cat:[-7,-10,-7],fox:[-8,-5,-1],horse:[-8,-7,-4]}},
  {id:"star_scarf",slot:"neck",anchorSlot:"neck",emoji:"⭐",label:"星星領巾",price:220,
    asset:"assets/pet-accessories/star_scarf.webp",
    thumb:"assets/pet-accessories/thumbs/star_scarf.webp",hidden:true,locked:true},
  {id:"blue_bowtie_pending",slot:"neck",anchorSlot:"neck",emoji:"🩵",label:"藍色領結（即將上架）",price:320,
    asset:"assets/pet-accessories/pending/pet_accessory_blue_bowtie.png",
    thumb:"assets/pet-accessories/pending/thumbs/pet_accessory_blue_bowtie.png",pending:true,hidden:true,locked:true},
  {id:"adventure_backpack_pending",slot:"back",anchorSlot:"back",emoji:"🎒",label:"探險背包（即將上架）",price:380,
    asset:"assets/pet-accessories/pending/pet_accessory_adventure_backpack.png",
    thumb:"assets/pet-accessories/pending/thumbs/pet_accessory_adventure_backpack.png",pending:true,hidden:true,locked:true},
  {id:"orange_checker_skirt_pending",slot:"body",anchorSlot:"body",emoji:"🟧",label:"橘色棋盤裙（即將上架）",price:360,
    asset:"assets/pet-accessories/pending/pet_accessory_orange_checker_skirt.png",
    thumb:"assets/pet-accessories/pending/thumbs/pet_accessory_orange_checker_skirt.png",pending:true,hidden:true,locked:true},
];
const isSellableCatalogItem=(item)=>!!item&&!item.giftOnly&&!item.hidden&&!item.pending&&!item.eventOnly&&
  !(item.sellFrom&&getForestGiftNow().getTime()<new Date(item.sellFrom).getTime());
const getSellableCatalog=(items)=>(items||[]).filter(isSellableCatalogItem);
const getOwnedCollection=(items,ownedIds)=>(items||[]).filter(item=>(ownedIds||[]).indexOf(item.id)>=0);
/* Original OUTFITS (pet hats/accessories) — disabled 2026/06/23, kept for reference:
{id:"h1",slot:"hat",emoji:"👑",label:"皇冠",price:200},
{id:"h2",slot:"hat",emoji:"🌸",label:"花冠",price:100},
{id:"h3",slot:"hat",emoji:"🎀",label:"蝴蝶結",price:80},
{id:"h4",slot:"hat",emoji:"🎩",label:"紳士帽",price:120},
{id:"a1",slot:"acc",emoji:"💎",label:"寶石鍊",price:150},
{id:"a2",slot:"acc",emoji:"🌈",label:"彩虹翅",price:180},
{id:"a3",slot:"acc",emoji:"⭐",label:"星星貼",price:60},
*/

/* 小主人服飾：共用同一套身體骨架，不限制男生女生穿著 */
const KID_ITEMS=[
];

/* Updated by Claude on 2026/06/23
   OUTFIT_CLOTHES_GIRL & OUTFIT_CLOTHES_BOY: Kid whole-outfit PNG system
   Each outfit is a complete PNG image that replaces the base kid SVG.
   Girls and boys have separate outfit IDs for tracking owned/equipped.
   Default outfit: casual (included in new game initialisation).
*/
const OUTFIT_CLOTHES_GIRL=[
  {id:"casual_g",label:"🌿 休閒",price:100,gender:"girl",slot:"outfit"},
  {id:"school_g",label:"👓 校服",price:250,gender:"girl",slot:"outfit"},
  {id:"denim_g",label:"👖 牛仔",price:300,gender:"girl",slot:"outfit"},
  {id:"resort_g",label:"☀️ 渡假",price:300,gender:"girl",slot:"outfit"},
  {id:"founder_g_01",label:"👕 活力運動套裝",price:380,gender:"girl",slot:"outfit"},
  {id:"founder_g_02",label:"🌙 星星晚安睡衣",price:380,gender:"girl",slot:"outfit"},
  {id:"forest_explorer_g",label:"🌲 森林探險套裝",price:420,gender:"girl",slot:"outfit"},
  {id:"christmas_g",label:"🎄 聖誕派對套裝",price:420,gender:"girl",slot:"outfit",sellFrom:"2027-01-01T00:00:00+08:00"},
];
const OUTFIT_CLOTHES_BOY=[
  {id:"casual_b",label:"🌿 休閒",price:100,gender:"boy",slot:"outfit"},
  {id:"school_b",label:"👓 校服",price:250,gender:"boy",slot:"outfit"},
  {id:"denim_b",label:"👖 牛仔",price:300,gender:"boy",slot:"outfit"},
  {id:"resort_b",label:"☀️ 渡假",price:300,gender:"boy",slot:"outfit"},
  {id:"founder_b_01",label:"👕 運動套裝",price:380,gender:"boy",slot:"outfit"},
  {id:"founder_b_02",label:"🌙 星星晚安睡衣",price:380,gender:"boy",slot:"outfit"},
  {id:"forest_explorer_b",label:"🌲 森林探險套裝",price:420,gender:"boy",slot:"outfit"},
  {id:"christmas_b",label:"🎄 聖誕派對套裝",price:420,gender:"boy",slot:"outfit",sellFrom:"2027-01-01T00:00:00+08:00"},
];
/* Original KID_ITEMS (kid clothing, 20+ pieces across top/bottom/shoes/hat/acc) —
   disabled 2026/06/23 per requirement to drop the SVG paper-doll clothing system in
   favor of whole-outfit PNG switching. Kept for reference / possible Codex follow-up:
{id:"kt1",slot:"kidTop",emoji:"👕",label:"天空條紋衣",price:60,color:"#72C7F2",accent:"#FFFFFF",theme:"日常"},
{id:"kt2",slot:"kidTop",emoji:"🌸",label:"櫻花上衣",price:80,color:"#FF9FC5",accent:"#FFF0F6",theme:"日常"},
{id:"kt3",slot:"kidTop",emoji:"🦖",label:"恐龍上衣",price:100,color:"#78C98A",accent:"#FFF3A0",theme:"日常"},
{id:"kt4",slot:"kidTop",emoji:"🌟",label:"星星斗篷",price:150,color:"#8C78D8",accent:"#FFE566",theme:"日常"},
{id:"kt5",slot:"kidTop",emoji:"🎓",label:"深藍學院背心",price:140,color:"#303B59",accent:"#F7F2E8",theme:"學院風"},
{id:"kt10",slot:"kidTop",emoji:"🤍",label:"白色學院襯衫",price:110,color:"#FFFDF7",accent:"#D8B88A",theme:"學院風"},
{id:"kt11",slot:"kidTop",emoji:"🧶",label:"奶茶針織背心",price:150,color:"#D8B98B",accent:"#FFF8EA",theme:"學院風"},
{id:"kt6",slot:"kidTop",emoji:"🩵",label:"公園藍襯衫",price:100,color:"#76B9DF",accent:"#F5FCFF",theme:"公園風"},
{id:"kt12",slot:"kidTop",emoji:"🤍",label:"白色娃娃領上衣",price:120,color:"#FFFDF7",accent:"#F1D9A9",theme:"公園風"},
{id:"kt7",slot:"kidTop",emoji:"🌼",label:"雛菊公園洋裝",price:150,color:"#F7C9D5",accent:"#FFF5D6",theme:"公園風",dress:true},
{id:"kt13",slot:"kidTop",emoji:"🍓",label:"小草莓公園洋裝",price:160,color:"#F2A9B8",accent:"#FFF7E8",theme:"公園風",dress:true},
{id:"kt14",slot:"kidTop",emoji:"🌼",label:"奶油黃吊帶褲",price:150,color:"#F2CD74",accent:"#FFF8D7",theme:"公園風",overall:true},
{id:"kt8",slot:"kidTop",emoji:"🌙",label:"藍月亮睡衣",price:100,color:"#89AEE5",accent:"#FFF2A6",theme:"睡衣風",pajama:true},
{id:"kt9",slot:"kidTop",emoji:"💗",label:"粉紅星星睡衣",price:100,color:"#F1AFC4",accent:"#FFF4C8",theme:"睡衣風",pajama:true},
{id:"kb1",slot:"kidBottom",emoji:"👖",label:"學院格紋長褲",price:120,color:"#D8C8AE",accent:"#8F806C",theme:"學院風",pants:true,plaid:true},
{id:"kb2",slot:"kidBottom",emoji:"👗",label:"學院格紋短裙",price:120,color:"#D8C8AE",accent:"#8F806C",theme:"學院風",skirt:true,plaid:true},
{id:"kb3",slot:"kidBottom",emoji:"🌙",label:"藍月亮睡褲",price:90,color:"#89AEE5",accent:"#FFF2A6",theme:"睡衣風",pants:true,pajama:true},
{id:"kb4",slot:"kidBottom",emoji:"💗",label:"粉紅星星睡褲",price:90,color:"#F1AFC4",accent:"#FFF4C8",theme:"睡衣風",pants:true,pajama:true},
{id:"ks1",slot:"kidShoes",emoji:"👞",label:"學院小皮鞋",price:90,color:"#5C4437",accent:"#F4E8D7",theme:"學院風"},
{id:"ks2",slot:"kidShoes",emoji:"👟",label:"公園白球鞋",price:80,color:"#FFFDF7",accent:"#91B8D4",theme:"公園風"},
{id:"ks3",slot:"kidShoes",emoji:"🥿",label:"軟綿睡衣拖鞋",price:70,color:"#F5C5D2",accent:"#FFF2F5",theme:"睡衣風"},
{id:"kh1",slot:"kidHat",emoji:"🧢",label:"小探險帽",price:90,color:"#79A6C8",accent:"#F6E7B8",theme:"公園風"},
{id:"kh2",slot:"kidHat",emoji:"🌙",label:"星星睡帽",price:120,color:"#94AEE8",accent:"#FFF2A6",theme:"睡衣風"},
{id:"kh4",slot:"kidHat",emoji:"👒",label:"小小草帽",price:100,color:"#F1D58B",accent:"#E98A72",theme:"公園風"},
{id:"kh3",slot:"kidHat",emoji:"🎨",label:"奶茶貝雷帽",price:120,color:"#D8B98B",accent:"#FFF8EA",theme:"學院風"},
{id:"ka1",slot:"kidAcc",emoji:"🎒",label:"紅色背包",price:90},
{id:"ka2",slot:"kidAcc",emoji:"👓",label:"圓圓眼鏡",price:70},
{id:"ka3",slot:"kidAcc",emoji:"🍀",label:"幸運徽章",price:60},
*/

// 房間位置定義
const ROOM_SLOTS=[
  {id:"tl",label:"左上牆",pos:"top-left"},
  {id:"tr",label:"右上牆",pos:"top-right"},
  {id:"ml",label:"左地板",pos:"mid-left"},
  {id:"mr",label:"右地板",pos:"mid-right"},
  {id:"bl",label:"左角落",pos:"bot-left"},
  {id:"br",label:"右角落",pos:"bot-right"},
  {id:"rug",label:"地毯",pos:"floor"},
];
const RUG_ITEM_ID="cream_paw_round_rug";
// 舊存檔的地毯和床共用左角落（bl）。把已擺好的地毯移到自己的位置，畫面上的座標不變。
function migrateRugSlot(equipped,positions){
  const eq=equipped||{},pos=positions||{};
  if(eq.bl!==RUG_ITEM_ID)return {equipped:eq,positions:pos};
  const {bl,...restEquipped}=eq;
  const {bl:slotPos,...restPos}=pos;
  return {
    equipped:{...restEquipped,rug:RUG_ITEM_ID},
    positions:pos[RUG_ITEM_ID]?pos:{...restPos,[RUG_ITEM_ID]:slotPos||{bottom:"8%",left:"20%"}}
  };
}

const ROOMITEMS=[
  // 奶油寵物房間 PNG/WebP 裝飾（2026-06-24）
  {id:"cream_paw_round_rug",roomVisual:{"kind":"floor","wide":[175,82],"compact":[125,58],"bounds":[0.05078125,0.078125,0.8984375,0.84375],"defaultPosition":{"left":"38%","bottom":"8%"}},type:"dc",slot:"rug",emoji:"🐾",label:"奶油爪印地毯",price:220,
    asset:"assets/furniture/cream_pet_room/cream_paw_round_rug.webp",
    thumb:"assets/furniture/cream_pet_room/thumbs/cream_paw_round_rug.webp",scale:1.9,roomSize:120,petBehaviorAnchor:{x:46,y:72,action:"lie_down"}},
  {id:"cream_star_cushion",roomVisual:{"kind":"small","wide":[82,75],"compact":[58,53],"bounds":[0.05078125,0.08984375,0.8984375,0.8190104166666666],"defaultPosition":{"right":"5%","bottom":"12%"}},type:"dc",slot:"br",emoji:"⭐",label:"星星軟墊",price:180,
    asset:"assets/furniture/cream_pet_room/cream_star_cushion.webp",
    thumb:"assets/furniture/cream_pet_room/thumbs/cream_star_cushion.webp",scale:1.45,roomSize:92,petBehaviorAnchor:{x:58,y:72,action:"sit"}},
  {id:"cream_hanging_plant",roomVisual:{"kind":"wall","wide":[60,96],"compact":[46,74],"bounds":[0.21875,0.05078125,0.5611979166666666,0.8984375],"defaultPosition":{"right":"12%","top":"18%"}},type:"dc",slot:"tr",emoji:"🌿",label:"奶油吊掛植物",price:260,
    asset:"assets/furniture/cream_pet_room/cream_hanging_plant.webp",
    thumb:"assets/furniture/cream_pet_room/thumbs/cream_hanging_plant.webp",scale:1.28,roomSize:88,petBehaviorAnchor:{x:62,y:50,action:"look_outside"}},
  {id:"cream_wood_bed",roomVisual:{"legacyFoot":0.35306704707560627,"kind":"large","wide":[220,193],"compact":[135,118],"bounds":[0.09486447931526391,0.07040998217468805,0.7960057061340942,0.8707664884135472],"defaultPosition":{"left":"12%","top":"31%"}},type:"dc",slot:"bl",emoji:"🛏️",label:"奶油原木床",price:620,
    asset:"assets/furniture/pending/room_furniture_cream_wood_bed.png",
    thumb:"assets/furniture/pending/thumbs/room_furniture_cream_wood_bed.png",scale:2.35,roomSize:150,petBehaviorAnchor:{x:52,y:66,action:"sleep"}},
  {id:"cream_wood_wardrobe",roomVisual:{"legacyFoot":0.420550038197097,"kind":"large","wide":[152,198],"compact":[114,148],"bounds":[0.13821815154038303,0.06340718105423988,0.7194004995836802,0.8571428571428571],"defaultPosition":{"right":"4%","bottom":"42%"}},type:"dc",slot:"ml",emoji:"🚪",label:"奶油原木衣櫃",price:560,
    asset:"assets/furniture/pending/room_furniture_cream_wood_wardrobe.png",
    thumb:"assets/furniture/pending/thumbs/room_furniture_cream_wood_wardrobe.png",scale:1.85,roomSize:132,petBehaviorAnchor:{x:42,y:70,action:"look_outside"}},
  {id:"cream_star_floor_lamp",roomVisual:{"legacyFoot":0.4212239583333333,"kind":"large","wide":[59,176],"compact":[43,128],"bounds":[0.2822265625,0.06575520833333333,0.4306640625,0.85546875],"defaultPosition":{"right":"6%","bottom":"42%"}},type:"dc",slot:"br",emoji:"💡",label:"奶油星星直立燈",price:420,
    asset:"assets/furniture/pending/room_furniture_cream_star_floor_lamp.png",
    thumb:"assets/furniture/pending/thumbs/room_furniture_cream_star_floor_lamp.png",scale:1.75,roomSize:124,petBehaviorAnchor:{x:48,y:70,action:"look_outside"}},
  // emoji 裝飾版本（不需 PNG/SVG）
  {id:"d_plant",type:"dc",slot:"tr",emoji:"🌿",label:"掛式植物",price:190},
  {id:"d_bed",type:"dc",slot:"bl",emoji:"🛏️",label:"小床",price:250},
  {id:"d_shelf",type:"dc",slot:"ml",emoji:"📚",label:"書架",price:240},
  {id:"d_frame",type:"dc",slot:"br",emoji:"🖼️",label:"照片相框",price:160},
  {id:"d_pot",type:"dc",slot:"mr",emoji:"🪴",label:"盆栽",price:100},
  {id:"d_candle",type:"dc",slot:"tl",emoji:"🕯️",label:"蠟燭",price:130},
  {id:"d_tapestry",type:"dc",slot:"tr",emoji:"🖼️",label:"掛毯",price:160},
  {id:"d_sofa",type:"dc",slot:"ml",emoji:"🛋️",label:"沙發",price:240},
  {id:"founder_first_resident_frame",type:"dc",slot:"tr",emoji:"🖼️",label:"寵物王國限定相框（開國限定款）",price:0,
    asset:"assets/furniture/founder/first_resident_frame.png",
    thumb:"assets/furniture/founder/first_resident_frame.png",scale:1.08,roomSize:92,giftOnly:true},
];

const TOYS=[
  {id:"t1",emoji:"🎸",label:"小吉他",price:200,joy:25},
  {id:"t2",emoji:"🎨",label:"畫板",price:150,joy:20},
  {id:"t3",emoji:"🪀",label:"溜溜球",price:100,joy:15},
  {id:"t4",emoji:"🏀",label:"籃球",price:120,joy:22},
  {id:"t5",emoji:"🪁",label:"風箏",price:180,joy:28},
  {id:"t6",emoji:"🎮",label:"遊戲機",price:280,joy:35},
  {id:"t7",emoji:"🫧",label:"泡泡棒",price:140,joy:24},
  {id:"t8",emoji:"🧸",label:"抱抱小熊",price:220,joy:30},
  {id:"t9",emoji:"🎈",label:"彩色氣球",price:160,joy:26},
];

const ACHIEVEMENTS=[
  {id:"a1",icon:"🌟",label:"第一個小約定",desc:"第一次完成並存入星星"},
  {id:"a2",icon:"🏡",label:"歡迎回家",desc:"第一次回到王國"},
  {id:"a3",icon:"✅",label:"小小行動派",desc:"累積完成5個小約定"},
  {id:"a4",icon:"🤝",label:"被看見的努力",desc:"第一次由家長完成陪伴確認"},
  {id:"a5",icon:"📔",label:"心情記錄員",desc:"第一次寫日記或記錄心情"},
  {id:"a6",icon:"💛",label:"寵物好朋友",desc:"第一次照顧或摸摸寵物"},
  {id:"a7",icon:"🛍️",label:"第一次收藏",desc:"第一次在商店購買物品"},
  {id:"a8",icon:"🏠",label:"小小佈置家",desc:"第一次佈置房間"},
  {id:"a9",icon:"🌳",label:"公園散步日",desc:"第一次去公園"},
  {id:"a10",icon:"🌠",label:"願望種子",desc:"第一次送出願望"},
  {id:"a11",icon:"🎯",label:"挑戰小勇士",desc:"第一次完成挑戰流程"},
  {id:"a12",icon:"🔥",label:"三天的腳印",desc:"連續3天回來看看寵物"},
  {id:"a_founder_beta",icon:"💌",label:"第一批小小夥伴",desc:"收到 Maggie 阿姨的開國紀念禮物"},
];

const EMOTION_REPLIES={
  happy:["今天的開心，我也感覺到了！","把這份好心情收進小天地吧。","你笑起來，王國也亮了一點。","今天有值得記住的小事情呢。","我想跟你一起慶祝一下！","快樂也可以慢慢長大。"],
  sad:["難過的時候，我會陪你坐一下。","今天不需要很厲害，回來就很好。","把傷心說出來，也是一種勇敢。","我在這裡，慢慢呼吸就好。","明天可以再試一次，我陪你。","小天地會幫你保存這份心情。"],
  angry:["生氣也沒關係，我們先停一下。","你的感覺很重要，慢慢說給我聽。","先深呼吸，等心裡比較鬆一點。","我會在旁邊陪你，不催你。","把怒氣畫成一朵雲，讓它飄走。","今天辛苦了，真的。"],
  tired:["累了就先休息一下吧。","你已經努力很多了。","今天可以慢慢來，不用急。","我陪你充電，像小星星一樣。","做一點點也很棒。","休息也是照顧自己。"],
  excited:["哇！今天的你亮晶晶的！","這份期待好像小煙火。","快把開心的事記下來！","我也想跟你一起跳一下。","今天的小天地好熱鬧。","這是值得收藏的一天！"]
};

const JIT_TUTORIALS={
  tasks:{icon:"✅",title:"今天的小約定",steps:["完成後先打勾，寵物會先替你慶祝。","陪伴模式需要爸媽確認後才會發星星。","信任模式則會在你打勾後立刻得到星星。"]},
  shop:{icon:"🛍️",title:"商店收藏",steps:["用星星買食物、玩具、房間物品。","買到的東西會進背包或房間。","價格保留一點挑戰感，讓孩子有目標。"]},
  room:{icon:"🏡",title:"寵物房間",steps:["可以摸摸寵物、餵食、清理房間。","買到的家具會出現在房間裡。","之後也會加入更多互動裝飾。"]},
  diary:{icon:"📔",title:"心情日記",steps:["每天選一個心情，也可以寫一句小日記。","月曆會留下每天的心情圖案。","寵物會回一句陪伴你的話。"]},
  parent:{icon:"💛",title:"家長模式",steps:["爸媽可以開家庭會議、調整小約定。","也可以匯出 JSON 備份，避免資料遺失。","開發檢查資訊只會在 Developer Mode 顯示。"]},
  park:{icon:"🌈",title:"出去玩",steps:["可以帶寵物與小主人到不同地方玩。","人物和寵物可以分開拖移。","今天一起創造快樂回憶。"]},
  desk:{icon:"📚",title:"書桌",steps:["有些孩子不知道先做哪一件事。","抽一張小紙條，先完成今天的一個小約定。"]},
  focus:{icon:"⏳",title:"專注",steps:["孩子對時間還沒有概念。","透過沙漏，一步一步完成眼前的小任務。"]},
  wish:{icon:"🌟",title:"願望",steps:["許一個願望，請家人一起決定要存幾顆星星。","完成小約定得到星星，再放進星星罐。","存夠了，就和家人一起實現！"]},
  events:{icon:"🎉",title:"活動挑戰",steps:["除了每天的小約定，偶爾也來挑戰新的目標。","一起累積更多成長回憶。"]}
  ,forest_memory:{icon:"🃏",title:"森林翻翻樂",steps:["翻開兩張一樣的動物，就配對成功囉！","先點一張牌，再找找牠的好朋友。"]}
  ,forest_sudoku:{icon:"🔮",title:"森林圖案盤",steps:["每一排、每一列、每個四格小方塊裡，圖案都不能重複喔！","先點空格，再選下面的小圖案。"]}
};
const TUTORIAL_VERSION=1;

const SLEEPING_PET_HINT="摸摸我，叫我起床 💤";
const PET_SAYS=["你來了！好開心！😊","今天也要一起加油！💪","我好喜歡你！❤️",
  "你是最棒的主人！🌟","我想你了！🥺","任務完成了嗎？✅",
  "摸摸我我就開心了！😄","我們是最強搭檔！🏆"];

const POOP_TIMES=["07:00","17:00","20:00"];
const HMSG=["我好餓喔🥺","肚子咕咕叫！","快餓暈了😭","給我吃東西～"];
const FURNITURE_ACTIONS={
  d7:{action:"sofa",text:"坐在沙發上休息～ 🛋️",x:42},
  d8:{action:"read",text:"一起看故事書 📖",x:40},
  d14:{action:"guitar",text:"來聽我彈一首歌！🎸",x:38},
  d15:{action:"paint",text:"今天要畫什麼呢？🎨",x:40},
  d4:{action:"water",text:"幫植物喝水囉 💧",x:62},
  d10:{action:"water",text:"仙人掌也要一點水 🌵",x:62},
  d12:{action:"water",text:"盆栽長高高！🪴",x:62},
};
const PET_ACTION_EMOJI={sleep:"💤",yawn:"🥱",window:"🪟",sofa:"🛋️",read:"📖",paint:"🎨",guitar:"🎸",water:"💧",hug:"💞"};

function getWorldTimePhase(date){
  const d=date||new Date();
  const h=d.getHours();
  if(h>=5&&h<=10)return "morning";
  if(h>=11&&h<=16)return "day";
  if(h>=17&&h<=18)return "evening";
  return "night";
}

const WORLD_TIME_VISUALS={
  morning:{emoji:"🌤️",homeOverlay:"linear-gradient(180deg,rgba(255,246,206,.14),rgba(255,255,255,.06) 58%,rgba(255,236,180,.08))",
    roomOverlay:"linear-gradient(180deg,rgba(255,246,210,.10),rgba(255,255,255,.04) 52%,rgba(255,236,190,.08))",
    parkOverlay:"linear-gradient(180deg,rgba(255,247,210,.12),rgba(255,255,255,.04) 58%,rgba(255,235,185,.08))"},
  day:{emoji:"☀️",homeOverlay:"linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,246,215,.14) 62%,rgba(255,251,240,.10))",
    roomOverlay:"linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,246,215,.08))",
    parkOverlay:"linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,250,225,.08) 62%,rgba(50,90,45,.04))"},
  evening:{emoji:"🌇",homeOverlay:"linear-gradient(180deg,rgba(255,180,92,.18),rgba(255,210,130,.14) 58%,rgba(255,240,200,.08))",
    roomOverlay:"linear-gradient(180deg,rgba(255,181,92,.12),rgba(255,213,132,.14) 52%,rgba(255,246,218,.08))",
    parkOverlay:"linear-gradient(180deg,rgba(255,174,92,.18),rgba(255,205,126,.12) 58%,rgba(70,80,120,.06))"},
  night:{emoji:"🌙",homeOverlay:"linear-gradient(180deg,rgba(20,42,95,.32),rgba(38,52,112,.24) 58%,rgba(30,42,82,.18))",
    roomOverlay:"linear-gradient(180deg,rgba(20,38,82,.24),rgba(34,44,92,.18) 48%,rgba(255,205,118,.10))",
    parkOverlay:"linear-gradient(180deg,rgba(18,34,78,.30),rgba(31,47,102,.22) 58%,rgba(20,35,82,.16))"}
};

const MOVEMENT=window.PetHabitMovement;
const OWNER_GROUND_ZONES=MOVEMENT.OWNER_GROUND_ZONES;
const OWNER_DRAG_ZONES=OWNER_GROUND_ZONES;
const DEFAULT_OWNER_POS={home:MOVEMENT.defaultOwnerPos("home"),room:MOVEMENT.defaultOwnerPos("room"),park:MOVEMENT.defaultOwnerPos("park")};

function clampOwnerToZone(scene,pos){
  return MOVEMENT.clampOwner(scene,pos);
}

const ROOM_FURNITURE_LAYER_CONTRACT={
  wallLayer:{zIndex:4,slotTypes:["wall"]},
  largeFurnitureLayer:{zIndex:7,slotTypes:["large"]},
  floorFurnitureLayer:{zIndex:5,slotTypes:["floor"]},
  smallDecorLayer:{zIndex:8,slotTypes:["small"]},
  characterLayer:{zIndex:9,slotTypes:["owner"]},
  petLayer:{zIndex:10,slotTypes:["pet"]}
};
const ROOM_FURNITURE_PLACEMENT_SCHEMA_EXAMPLE={
  itemId:"",slotType:"floor",x:50,y:70,zIndex:5,
  collisionBox:{x:0,y:0,width:0,height:0},petBehaviorAnchor:{x:50,y:70,action:"look"},source:"shop"
};

/* ═══════════════ V1.2 THEME COLOR SYSTEM ═══════════════ */
const THEME_COLORS=[
  {id:"sage",name:"鼠尾草綠",main:"#87A878",mid:"#BFD3B6",soft:"#E4F0DE",border:"#A9C39E",dark:"#46613F"},
  {id:"sky",name:"天空藍",main:"#72AEDD",mid:"#A9D2EE",soft:"#E1F2FC",border:"#9AC7E7",dark:"#365F7D"},
  {id:"sakura",name:"櫻花粉",main:"#E79BB3",mid:"#F2BDD0",soft:"#FCE7EF",border:"#EAB2C5",dark:"#7D4960"},
  {id:"butter",name:"奶油黃",main:"#E8B844",mid:"#F4D77C",soft:"#FFF1BA",border:"#E8CF79",dark:"#70571F"},
  {id:"lavender",name:"薰衣草紫",main:"#A38AC8",mid:"#C7B7E2",soft:"#EEE8FA",border:"#BBA8D8",dark:"#594873"},
  {id:"peach",name:"蜜桃杏",main:"#E9A17D",mid:"#F4C3A8",soft:"#FDE9DC",border:"#EAB69B",dark:"#79513D"},
];
const getTheme=(id)=>THEME_COLORS.find(t=>t.id===id)||THEME_COLORS[3];
const wishHouseTokens=(id)=>({main:getTheme(id).main,soft:getTheme(id).soft,ink:"#302719",ivory:"#FFFCF3",goldBorder:"#ECD9AC",family:"#EFF8FB",familyBorder:"#D2E7EB",memories:"#F4EFFA"});
const themeVars=(id)=>{const t=getTheme(id);return {
  "--theme-main":t.main,"--theme-mid":t.mid,"--theme-soft":t.soft,"--theme-border":t.border,"--theme-dark":t.dark
};};

/* ═══════════════ V1.2 FAMILY DATA HELPERS ═══════════════ */
const FAMILY_KEY="petHabitFamily_v1";
const SCHOOL_SCENE_GIFT_KEY="petHabitGift_schoolScene_20260701_claimed";
const SCHOOL_SCENE_CEREMONY_KEY="petHabitGift_schoolScene_20260701_ceremonySeen";
const FOREST_BALLOON_ID="forest_launch_balloon";
const FOREST_BALLOON_SAVE_FIELD="forest_balloon_claimed";
const FOREST_BALLOON_LOCAL_KEY="petHabitGift_forestBalloon_20260901_claimed";
const FOREST_BALLOON_LAUNCH_START="2026-09-01T00:00:00+08:00";
const FOREST_BALLOON_LAUNCH_END="2026-09-14T23:59:59+08:00";
const getForestGiftNow=()=>DEVELOPER_MODE&&window.__PET_HABIT_NOW_OVERRIDE?new Date(window.__PET_HABIT_NOW_OVERRIDE):new Date();
const isForestBalloonLaunchWindow=(date=getForestGiftNow())=>{
  const t=date.getTime();
  return t>=new Date(FOREST_BALLOON_LAUNCH_START).getTime()&&t<=new Date(FOREST_BALLOON_LAUNCH_END).getTime();
};
/* Christmas 2026: a gift for every child who opens the game until the end of
   2026/12/31 (Taiwan time); from 2027/1/1 the outfit is sold in the shop. */
const CHRISTMAS_GIFT_END="2027-01-01T00:00:00+08:00";
const isChristmasGiftWindow=()=>getForestGiftNow().getTime()<new Date(CHRISTMAS_GIFT_END).getTime();
const christmasOutfitFor=(gender)=>(gender==="boy"?OUTFIT_CLOTHES_BOY:OUTFIT_CLOTHES_GIRL).find(o=>o.id===(gender==="boy"?"christmas_b":"christmas_g"));
/* New Year 2027: a hat for the pet, plus an optional small promise the child
   picks. The promise is only a picture on the wall: no stars, no deadline. */
const NEW_YEAR_HAT_ID="new_year_2027_hat";
const NEW_YEAR_GIFT_START="2027-01-01T00:00:00+08:00";
const NEW_YEAR_GIFT_END="2027-01-11T00:00:00+08:00";
const isNewYearGiftWindow=()=>{
  const t=getForestGiftNow().getTime();
  return t>=new Date(NEW_YEAR_GIFT_START).getTime()&&t<new Date(NEW_YEAR_GIFT_END).getTime();
};
const NEW_YEAR_PROMISES=[
  {id:"sleep",icon:"🌙",label:"早點睡覺"},
  {id:"bag",icon:"🎒",label:"整理書包"},
  {id:"teeth",icon:"🪥",label:"好好刷牙"},
  {id:"read",icon:"📖",label:"讀一本書"}
];
const isForestBalloonAfterLaunch=(date=getForestGiftNow())=>date.getTime()>new Date(FOREST_BALLOON_LAUNCH_END).getTime();
const isPetHabitSaveKey=(key)=>isPetHabitOfficialSaveKey(key);
const getPetHabitSaveKeys=()=>Object.keys(localStorage).filter(isPetHabitSaveKey);
const readFamily=()=>{try{const f=JSON.parse(localStorage.getItem(FAMILY_KEY)||"null");return f&&Array.isArray(f.players)&&f.players.length>0&&f.players.length<=3?f:null;}catch(e){return null;}};
const saveFamily=(family)=>localStorage.setItem(FAMILY_KEY,JSON.stringify(family));
const readPlayerSave=(storageKey)=>{try{return JSON.parse(localStorage.getItem(storageKey)||"{}");}catch(e){return {};}};
const dateOnly=(d)=>new Date(d+"T00:00:00");
const getActiveOfficialEvents=()=>OFFICIAL_EVENTS.filter(ev=>{
  const now=new Date(),start=dateOnly(ev.startDate),end=dateOnly(ev.endDate);
  end.setHours(23,59,59,999);
  return now>=start&&now<=end;
});
const getCurrentOrPreviewOfficialEvents=()=>DEVELOPER_MODE?OFFICIAL_EVENTS:getActiveOfficialEvents();
const ensureEventProgress=(progress,ev)=>{
  const base={};
  ev.missions.forEach(m=>base[m.id]={count:0,pending:false,approvedToday:false});
  return {...base,...(progress&&progress[ev.id]||{})};
};
const makePlayerId=()=>"p"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const familyDay=(createdAt)=>Math.max(1,Math.floor((Date.now()-new Date(createdAt||Date.now()).getTime())/86400000)+1);

/* ═══════════════ V1.1 SCENE REGISTRY / ADVENTURE FOUNDATION ═══════════════ */
const isAdventureOpenNow=(date=new Date())=>{
  if(!isFeatureEnabled("adventure"))return false;
  if(window.PetHabitAdventure&&window.PetHabitAdventure.isOpenAt)return window.PetHabitAdventure.isOpenAt(date);
  const mins=date.getHours()*60+date.getMinutes();
  return mins>=5*60&&mins<20*60+30;
};
const adventureRestMessage=()=>"今天探險結束囉！\n大家都回帳篷休息了，明天再一起出發吧！";
const ADVENTURE_KEY_MAX=(window.PetHabitAdventure&&window.PetHabitAdventure.KEY_MAX)||5;
const ADVENTURE_KEY_TTL_DAYS=(window.PetHabitAdventure&&window.PetHabitAdventure.KEY_TTL_DAYS)||3;
const ymd=(date=new Date())=>{
  if(window.PetHabitAdventure&&window.PetHabitAdventure.makeYmd)return window.PetHabitAdventure.makeYmd(date);
  const d=new Date(new Date(date).getTime()+8*60*60000);
  return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0");
};
const addDaysISO=(date,days)=>{
  const d=new Date(date);
  d.setDate(d.getDate()+days);
  return d.toISOString();
};
const AdventureKeyManager={
  key:(playerId)=>"petHabitAdventureKeys_"+(playerId||"solo"),
  grantKey:(grantId)=>"petHabitAdventureKeyGrant_"+grantId,
  normalize:(keys,now=new Date())=>{
    if(window.PetHabitAdventure&&window.PetHabitAdventure.normalizeKeys)return window.PetHabitAdventure.normalizeKeys(keys,now).keys;
    const t=now.getTime();
    return (Array.isArray(keys)?keys:[])
      .filter(k=>k&&k.id&&k.expiresAt&&new Date(k.expiresAt).getTime()>t)
      .sort((a,b)=>new Date(a.expiresAt)-new Date(b.expiresAt))
      .slice(0,ADVENTURE_KEY_MAX);
  },
  read:(playerId)=>{
    const keys=safeParseJSON(localStorage.getItem(AdventureKeyManager.key(playerId)),[]);
    const before=Array.isArray(keys)?keys:[];
    const normalized=AdventureKeyManager.normalize(keys);
    const expiredCount=before.length-normalized.length;
    localStorage.setItem(AdventureKeyManager.key(playerId),JSON.stringify(normalized));
    if(isFeatureEnabled("adventure")&&expiredCount>0)trackSafe("adventure_key_expired",{expired_count:expiredCount,remaining_count:normalized.length});
    return normalized;
  },
  grant:(playerId,source,grantId,date=new Date())=>{
    if(!isFeatureEnabled("adventure")){
      const keys=AdventureKeyManager.read(playerId);
      return {granted:false,reason:"feature_disabled",keys};
    }
    const finalGrantId=grantId||source+":"+(playerId||"solo")+":"+ymd(date);
    if(localStorage.getItem(AdventureKeyManager.grantKey(finalGrantId))==="true"){
      const keys=AdventureKeyManager.read(playerId);
      trackSafe("adventure_key_earned",{source,grant_id:finalGrantId,key_count:keys.length,expires_at:"",result:"skipped_duplicate"});
      return {granted:false,reason:"duplicate",keys};
    }
    const keys=AdventureKeyManager.read(playerId);
    if(keys.length>=ADVENTURE_KEY_MAX){
      localStorage.setItem(AdventureKeyManager.grantKey(finalGrantId),"true");
      trackSafe("adventure_key_earned",{source,grant_id:finalGrantId,key_count:keys.length,expires_at:"",result:"skipped_full"});
      return {granted:false,reason:"full",keys};
    }
    const key={id:"key_"+Date.now()+"_"+Math.random().toString(36).slice(2,7),earnedAt:new Date(date).toISOString(),expiresAt:addDaysISO(date,ADVENTURE_KEY_TTL_DAYS),source,grantId:finalGrantId};
    const next=AdventureKeyManager.normalize([...keys,key],date);
    localStorage.setItem(AdventureKeyManager.key(playerId),JSON.stringify(next));
    localStorage.setItem(AdventureKeyManager.grantKey(finalGrantId),"true");
    trackSafe("adventure_key_earned",{source,grant_id:finalGrantId,key_count:next.length,expires_at:key.expiresAt,result:"granted"});
    return {granted:true,key,keys:next};
  },
  consume:(playerId)=>{
    const keys=AdventureKeyManager.read(playerId);
    if(!keys.length)return {consumed:false,keys};
    const [used,...rest]=keys;
    localStorage.setItem(AdventureKeyManager.key(playerId),JSON.stringify(rest));
    return {consumed:true,key:used,keys:rest};
  }
};
const ADVENTURE_GAMES=(window.PetHabitAdventure&&window.PetHabitAdventure.DEFAULT_GAMES)||[
  {id:"memory_v1",label:"動物記憶翻翻樂",emoji:"🧠",available:true,status:"ready"},
  {id:"sudoku_v1",label:"森林符文數獨",emoji:"🍄",available:true,status:"ready"},
  {id:"maze_v1",label:"森林迷宮",emoji:"🌲",available:false,status:"future_walking_maze"},
  {id:"whack_v1",label:"敲敲樂",emoji:"✨",available:false,status:"coming_soon"}
];
const SCENE_REGISTRY={
  park:{id:"park",label:"公園",emoji:"🌳",place:"公園",type:"outing",assetKey:"park_day",defaultUnlocked:true},
  school:{id:"school",label:"校園",emoji:"🏫",place:"校園",type:"outing",assetKey:"school_day",unlockKey:SCHOOL_SCENE_GIFT_KEY},
  adventure_camp:{
    id:"adventure_camp",
    label:"探險營地",
    emoji:"⛺",
    place:"探險營地",
    type:"adventure",
    assetKey:TODO_ADVENTURE_CAMP_ASSET,
    defaultUnlocked:true,
    closesAt:"20:30"
  }
};
const isSceneUnlocked=(scene)=>{
  if(!scene)return false;
  if(scene.type==="adventure"&&!isFeatureEnabled("adventure"))return false;
  if(scene.defaultUnlocked)return true;
  return scene.unlockKey?localStorage.getItem(scene.unlockKey)==="true":false;
};
const getPlayableScenes=()=>Object.values(SCENE_REGISTRY).filter(s=>isSceneUnlocked(s));

/* ═══════════════ V1.1 PET STANDARD / ACCESSORY CONTRACT ═══════════════ */
const PET_STANDARD={
  supportedPets:["horse","cat","dog","fox"],
  states:["normal","happy","lonely","sleep"],
  accessorySlots:["hat","neck","back","body","floating"],
  mappingTodo:TODO_PET_ACCESSORY_MAPPING,
  hideAccessoriesWhen:["sleep","sleeping"]
};
const PET_ANCHOR_PILOT={
  petType:"dog",
  scenes:["room","park","school","adventure_camp"],
  items:{
    head:"summer_straw_hat",
    neck:"star_scarf",
    body:"orange_checker_skirt_pending",
    back:"adventure_backpack_pending"
  },
  status:"pilot-data-only",
  note:"V1.1 first pass validates whether dog anchors can represent all four accessory slots before expanding to horse/cat/fox."
};

/* ═══════════════ SVG ANIMALS ═══════════════ */
function HorseLegacy({mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const B="#FFE566",W="#FFFDE0",H="#C8921A",M="#FF9F1C",E="#3D1A00",K="#FFB3C6";
  return(
    <div style={{display:"inline-block",position:"relative",
      animation:running?"none":"float 3s ease-in-out infinite",
      filter:sick?"grayscale(50%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=>(
        <div key={i} style={{position:"absolute",left:(14+i*18)+"%",top:(-8+i*11)+"%",
          fontSize:10+i%2*4,animation:"spkl "+(1.2+i*.3)+"s infinite",
          animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>))}
      <svg width={160*s} height={150*s} viewBox="0 0 160 150">
        <ellipse cx="80" cy="145" rx="44" ry="5" fill="rgba(0,0,0,.07)"/>
        <ellipse cx="20" cy="100" rx="9" ry="22" fill={M} transform="rotate(-18,20,100)" opacity=".85"/>
        <ellipse cx="15" cy="112" rx="6" ry="14" fill={W} transform="rotate(-28,15,112)" opacity=".7"/>
        <ellipse cx="80" cy="103" rx="50" ry="36" fill={B}/>
        <ellipse cx="68" cy="103" rx="10" ry="33" fill={W} opacity=".6"/>
        <ellipse cx="80" cy="115" rx="30" ry="18" fill="#FFF9C4" opacity=".55"/>
        {[{x:42,a:"legR .28s infinite alternate"},{x:56,a:"legR .28s .14s infinite alternate-reverse"},
          {x:95,a:"legR .28s .07s infinite alternate-reverse"},{x:109,a:"legR .28s .21s infinite alternate"}
        ].map((l,i)=>(
          <rect key={i} x={l.x-6} y="122" width="12" height="22" rx="6" fill={B}
            style={{transformOrigin:l.x+"px 122px",animation:running?l.a:"none"}}/>))}
        {[42,56,95,109].map((x,i)=><ellipse key={i} cx={x} cy="143" rx="7" ry="4" fill={H}/>)}
        <ellipse cx="118" cy="85" rx="17" ry="25" fill={B} transform="rotate(-14,118,85)"/>
        <ellipse cx="121" cy="78" rx="6" ry="18" fill={W} transform="rotate(-14,118,85)" opacity=".55"/>
        <ellipse cx="132" cy="60" rx="24" ry="22" fill={B}/>
        <ellipse cx="128" cy="44" rx="7" ry="12" fill={W} opacity=".7"/>
        <ellipse cx="150" cy="68" rx="11" ry="9" fill="#FFDD88"/>
        <circle cx="153" cy="70" r="2.5" fill={H} opacity=".6"/>
        <circle cx="138" cy="54" r="8" fill="#fff"/>
        <circle cx="139" cy="55" r="5.5" fill={E}/>
        <circle cx="141" cy="53" r="2" fill="#fff"/>
        {sick&&<g><line x1="133" y1="50" x2="143" y2="60" stroke="#e55" strokeWidth="2.2" strokeLinecap="round"/>
          <line x1="143" y1="50" x2="133" y2="60" stroke="#e55" strokeWidth="2.2" strokeLinecap="round"/></g>}
        {[[-3,-7],[0,-8],[3,-7]].map(([dx,dy],i)=>(
          <line key={i} x1={139+dx} y1="47" x2={139+dx*1.4} y2={47+dy} stroke={E} strokeWidth="1.3" strokeLinecap="round"/>))}
        <ellipse cx="148" cy="62" rx="6" ry="4" fill={K} opacity=".45"/>
        <polygon points="118,44 123,30 130,44" fill={B}/>
        <polygon points="120,44 123,36 128,44" fill={K} opacity=".6"/>
        {[0,1,2,3].map(i=>(
          <ellipse key={i} cx={116+i*1.5} cy={58+i*10} rx="10" ry="15"
            fill={M} transform={"rotate(-16,"+(116+i*1.5)+","+(58+i*10)+")"} opacity={.9-i*.08}/>))}
        {[0,1,2].map(i=>(
          <ellipse key={i} cx={118+i*1.5} cy={60+i*10} rx="4" ry="9"
            fill={W} transform={"rotate(-16,"+(118+i*1.5)+","+(60+i*10)+")"} opacity=".5"/>))}
        {eating?<path d="M144 73 Q149 80 154 73" stroke={H} strokeWidth="2.2" fill="none" strokeLinecap="round"
            style={{animation:"mnch .3s infinite alternate"}}/>
          :happy?<path d="M144 73 Q149 78 154 73" stroke={H} strokeWidth="2" fill="none" strokeLinecap="round"/>
          :sick?<path d="M144 75 Q149 72 154 75" stroke={H} strokeWidth="2" fill="none" strokeLinecap="round"/>
          :<line x1="145" y1="74" x2="153" y2="74" stroke={H} strokeWidth="2" strokeLinecap="round"/>}
        {hunger<30&&!eating&&<text x="108" y="48" fontSize="14" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {lv5&&<polygon points="125,36 128,18 131,36" fill="#FFD700" opacity=".9"/>}
        {eating&&<text x="155" y="40" fontSize="20" style={{animation:"hUp .6s forwards"}}>💛</text>}
        {hI&&<text x="124" y="36" fontSize="22" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="112" y="96" fontSize="18" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

/* 新版小黃馬：大頭短身、圓潤描邊、雙層奶油配色 */
function Horse({mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const B="#FFD95A",L="#FFF2A6",W="#FFFDF1",O="#F3A532",D="#B86C16",E="#3F2917",K="#F6A5B8";
  return(
    <div style={{display:"inline-block",position:"relative",animation:running?"none":"float 3s ease-in-out infinite",filter:sick?"grayscale(45%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=><div key={i} style={{position:"absolute",left:(12+i*19)+"%",top:(-8+i*10)+"%",fontSize:10+i%2*4,animation:"spkl "+(1.2+i*.3)+"s infinite",animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>)}
      <svg width={160*s} height={150*s} viewBox="0 0 160 150" style={{overflow:"visible"}}>
        <ellipse cx="82" cy="143" rx="48" ry="6" fill="rgba(92,55,15,.10)"/>

        <g className="pony-tail">
          <path d="M40 94 Q18 82 12 101 Q7 116 23 125 Q16 111 31 110 Q44 108 48 99Z" fill={O} stroke={D} strokeWidth="2.5" strokeLinejoin="round"/>
          <path d="M35 98 Q19 94 18 109 Q20 116 28 119 Q23 108 38 107Z" fill={W} opacity=".65"/>
        </g>

        <ellipse cx="79" cy="105" rx="45" ry="31" fill={B} stroke={D} strokeWidth="2.6"/>
        <ellipse cx="72" cy="112" rx="29" ry="18" fill={L} opacity=".82"/>
        <ellipse cx="61" cy="88" rx="16" ry="7" fill={W} opacity=".38" transform="rotate(-12 61 88)"/>

        {[{x:51,a:"legR .28s infinite alternate"},{x:70,a:"legR .28s .14s infinite alternate-reverse"},{x:94,a:"legR .28s .07s infinite alternate-reverse"},{x:112,a:"legR .28s .21s infinite alternate"}].map((l,i)=><g key={i} style={{transformOrigin:l.x+"px 119px",animation:running?l.a:"none"}}>
          <rect x={l.x-7} y="118" width="14" height="21" rx="7" fill={B} stroke={D} strokeWidth="2"/>
          <path d={"M"+(l.x-7)+" 133 Q"+l.x+" 139 "+(l.x+7)+" 133 L"+(l.x+7)+" 139 L"+(l.x-7)+" 139Z"} fill={O}/>
        </g>)}

        <path d="M100 96 Q102 72 112 58 L132 71 Q124 91 117 104Z" fill={B} stroke={D} strokeWidth="2.6"/>
        <ellipse cx="116" cy="55" rx="35" ry="32" fill={B} stroke={D} strokeWidth="2.8"/>
        <ellipse cx="129" cy="68" rx="24" ry="17" fill={L} stroke={D} strokeWidth="2.2"/>
        <ellipse cx="131" cy="65" rx="14" ry="8" fill={W} opacity=".34"/>

        <g className="pony-ear">
          <path d="M91 34 Q80 10 101 21 L108 38Z" fill={B} stroke={D} strokeWidth="2.5" strokeLinejoin="round"/>
          <path d="M94 31 Q89 18 100 24 L103 34Z" fill={K}/>
        </g>
        <g className="pony-ear" style={{animationDelay:".35s"}}>
          <path d="M127 29 Q136 7 143 28 L134 40Z" fill={B} stroke={D} strokeWidth="2.5" strokeLinejoin="round"/>
          <path d="M132 29 Q137 17 139 29 L134 35Z" fill={K}/>
        </g>

        <path d="M91 32 Q98 15 110 24 Q117 10 126 26 Q137 21 137 36 Q145 39 136 49 Q127 42 119 38 Q108 42 98 48Z" fill={O} stroke={D} strokeWidth="2.4" strokeLinejoin="round"/>
        <circle cx="101" cy="32" r="6" fill={W} opacity=".42"/>
        <path d="M94 73 Q84 78 91 88 Q80 94 91 103 Q103 96 107 82Z" fill={O} stroke={D} strokeWidth="2.2"/>

        {sick?<g stroke="#C84E52" strokeWidth="2.8" strokeLinecap="round"><path d="M94 50 L104 58 M104 50 L94 58"/><path d="M116 49 L126 57 M126 49 L116 57"/></g>
          :happy?<g fill="none" stroke={E} strokeWidth="3.2" strokeLinecap="round"><path d="M92 55 Q99 47 106 55"/><path d="M114 54 Q121 46 128 54"/></g>
          :<g className="pony-eye"><ellipse cx="100" cy="53" rx="6" ry="8" fill={E}/><ellipse cx="122" cy="52" rx="6" ry="8" fill={E}/><circle cx="102" cy="50" r="2.2" fill="#fff"/><circle cx="124" cy="49" r="2.2" fill="#fff"/></g>}
        <ellipse cx="93" cy="65" rx="7" ry="4" fill={K} opacity=".58"/>
        <ellipse cx="126" cy="64" rx="7" ry="4" fill={K} opacity=".58"/>
        <ellipse cx="139" cy="68" rx="2.2" ry="2.8" fill={D}/>
        {eating?<path d="M129 76 Q136 84 143 76" stroke={E} strokeWidth="2.6" fill="none" strokeLinecap="round" style={{animation:"mnch .3s infinite alternate"}}/>
          :happy?<path d="M128 74 Q136 82 144 74" stroke={E} strokeWidth="2.7" fill="none" strokeLinecap="round"/>
          :sick?<path d="M129 79 Q136 72 143 79" stroke={E} strokeWidth="2.5" fill="none" strokeLinecap="round"/>
          :<path d="M131 76 Q136 78 141 76" stroke={E} strokeWidth="2.4" fill="none" strokeLinecap="round"/>}

        <path d="M64 101 C58 94 49 101 64 113 C79 101 70 94 64 101Z" fill="#FFF8D7" opacity=".9"/>
        {hunger<30&&!eating&&<text x="78" y="50" fontSize="15" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {lv5&&<path d="M111 25 L116 8 L121 25" fill="#FFE45C" stroke="#C8921A" strokeWidth="1.5"/>}
        {eating&&<text x="145" y="43" fontSize="20" style={{animation:"hUp .6s forwards"}}>💛</text>}
        {hI&&<text x="113" y="28" fontSize="24" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="88" y="105" fontSize="20" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

function Cat({mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const B="#FFD97D",W="#FFF0A0",K="#FFB3C6",E="#3D1A00",ST="#C8781A",LB="#FFEAB0";
  return(
    <div style={{display:"inline-block",position:"relative",
      animation:running?"none":"float 3s ease-in-out infinite",filter:sick?"grayscale(50%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=>(<div key={i} style={{position:"absolute",left:(14+i*18)+"%",top:(-8+i*11)+"%",
        fontSize:10,animation:"spkl "+(1.2+i*.3)+"s infinite",animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>))}
      <svg width={150*s} height={145*s} viewBox="0 0 150 145">
        <ellipse cx="75" cy="141" rx="40" ry="5" fill="rgba(0,0,0,.07)"/>
        <path d="M22 95 Q5 85 8 105 Q10 120 22 118 Q30 116 28 105 Q26 95 22 95Z" fill={B} opacity=".9"/>
        <ellipse cx="74" cy="103" rx="46" ry="34" fill={B}/>
        <ellipse cx="62" cy="103" rx="10" ry="30" fill={W} opacity=".55"/>
        <ellipse cx="80" cy="112" rx="28" ry="17" fill="#FFF8D0" opacity=".5"/>
        {/* tabby stripes on back */}
        <ellipse cx="55" cy="90" rx="4" ry="16" fill={ST} opacity=".28" transform="rotate(-8,55,90)"/>
        <ellipse cx="72" cy="86" rx="3" ry="14" fill={ST} opacity=".22" transform="rotate(-5,72,86)"/>
        <ellipse cx="88" cy="88" rx="3" ry="14" fill={ST} opacity=".22" transform="rotate(5,88,88)"/>
        {/* stripe on tail */}
        <ellipse cx="16" cy="104" rx="4" ry="10" fill={ST} opacity=".3" transform="rotate(-20,16,104)"/>
        {[40,53,90,103].map((x,i)=>(
          <rect key={i} x={x-6} y="122" width="12" height="20" rx="6" fill={B}
            style={{transformOrigin:x+"px 122px",animation:running?"legR .28s "+(i*.08)+"s infinite alternate":"none"}}/>))}
        {[40,53,90,103].map((x,i)=><ellipse key={i} cx={x} cy="141" rx="7" ry="4" fill="#C88820"/>)}
        <ellipse cx="110" cy="86" rx="16" ry="22" fill={B} transform="rotate(-10,110,86)"/>
        <circle cx="124" cy="62" r="26" fill={B}/>
        <polygon points="106,44 110,24 120,44" fill={B}/>
        <polygon points="108,44 110,30 118,44" fill={K} opacity=".6"/>
        <polygon points="132,44 138,24 144,44" fill={B}/>
        <polygon points="133,44 138,30 142,44" fill={K} opacity=".6"/>
        <ellipse cx="132" cy="68" rx="12" ry="9" fill="#FFE8A0"/>
        <ellipse cx="132" cy="65" rx="4" ry="3" fill="#FF9FAF"/>
        {[[-18,-1],[-14,1],[-18,3]].map(([dx,dy],i)=>(
          <line key={i} x1={120+dx} y1={67+dy} x2={108+dx*1.4} y2={67+dy*1.5} stroke="#c8a050" strokeWidth="1" opacity=".5"/>))}
        {[[18,-1],[14,1],[18,3]].map(([dx,dy],i)=>(
          <line key={i} x1={126+dx} y1={67+dy} x2={136+dx} y2={67+dy*1.5} stroke="#c8a050" strokeWidth="1" opacity=".5"/>))}
        <circle cx="116" cy="57" r="9" fill="#fff"/>
        <circle cx="117" cy="58" r="6" fill={E}/>
        <circle cx="119" cy="56" r="2" fill="#fff"/>
        {sick&&<g><line x1="112" y1="53" x2="120" y2="63" stroke="#e55" strokeWidth="2" strokeLinecap="round"/>
          <line x1="120" y1="53" x2="112" y2="63" stroke="#e55" strokeWidth="2" strokeLinecap="round"/></g>}
        <ellipse cx="127" cy="60" rx="6" ry="4" fill={K} opacity=".45"/>
        {[-4,0,4].map((dx,i)=><ellipse key={i} cx={124+dx} cy="42" rx="2" ry="6" fill={ST} opacity=".45"/>)}
        {/* cheek fur patches */}
        <ellipse cx="110" cy="70" rx="8" ry="5" fill={LB} opacity=".6"/>
        <ellipse cx="138" cy="70" rx="7" ry="5" fill={LB} opacity=".55"/>
        {happy?<path d="M127 72 Q132 77 137 72" stroke="#C8901A" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
          :sick?<path d="M127 75 Q132 71 137 75" stroke="#C8901A" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
          :<line x1="128" y1="73" x2="136" y2="73" stroke="#C8901A" strokeWidth="1.5" strokeLinecap="round"/>}
        {hunger<30&&<text x="105" y="46" fontSize="13" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {eating&&<text x="148" y="42" fontSize="18" style={{animation:"hUp .6s forwards"}}>💛</text>}
        {hI&&<text x="118" y="34" fontSize="20" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="104" y="94" fontSize="16" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

function Chick({mood,level,hat,acc,hunger,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz*.88;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const sick=mood<=1,lv5=level>=5;
  const B="#FFE033",D="#E0B000",K="#FFB3C6";
  return(
    <div style={{display:"inline-block",position:"relative",
      animation:"float 2.5s ease-in-out infinite",filter:sick?"grayscale(50%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=>(<div key={i} style={{position:"absolute",left:(14+i*18)+"%",top:(-8+i*11)+"%",
        fontSize:10,animation:"spkl "+(1.2+i*.3)+"s infinite",animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>))}
      <svg width={130*s} height={145*s} viewBox="0 0 130 145">
        <ellipse cx="65" cy="141" rx="34" ry="5" fill="rgba(0,0,0,.07)"/>
        <ellipse cx="22" cy="92" rx="14" ry="10" fill={B} transform="rotate(-30,22,92)" opacity=".85"/>
        <ellipse cx="108" cy="92" rx="14" ry="10" fill={B} transform="rotate(30,108,92)" opacity=".85"/>
        <ellipse cx="65" cy="100" rx="40" ry="38" fill={B}/>
        <ellipse cx="65" cy="112" rx="28" ry="22" fill="#FFF380" opacity=".5"/>
        <circle cx="65" cy="108" r="20" fill="#FFF8A0" opacity=".45"/>
        <line x1="50" y1="134" x2="40" y2="142" stroke={D} strokeWidth="4" strokeLinecap="round"/>
        <line x1="40" y1="142" x2="34" y2="140" stroke={D} strokeWidth="3" strokeLinecap="round"/>
        <line x1="40" y1="142" x2="46" y2="145" stroke={D} strokeWidth="3" strokeLinecap="round"/>
        <line x1="80" y1="134" x2="90" y2="142" stroke={D} strokeWidth="4" strokeLinecap="round"/>
        <line x1="90" y1="142" x2="96" y2="140" stroke={D} strokeWidth="3" strokeLinecap="round"/>
        <line x1="90" y1="142" x2="84" y2="145" stroke={D} strokeWidth="3" strokeLinecap="round"/>
        <circle cx="65" cy="60" r="30" fill={B}/>
        <ellipse cx="58" cy="33" rx="6" ry="10" fill={B} transform="rotate(-15,58,33)"/>
        <ellipse cx="65" cy="30" rx="6" ry="11" fill={B}/>
        <ellipse cx="72" cy="33" rx="6" ry="10" fill={B} transform="rotate(15,72,33)"/>
        <polygon points="65,68 58,74 72,74" fill={D}/>
        <circle cx="52" cy="55" r="10" fill="#fff"/>
        <circle cx="53" cy="56" r="7" fill="#3D1A00"/>
        <circle cx="56" cy="53" r="2.5" fill="#fff"/>
        {sick&&<g><line x1="48" y1="51" x2="56" y2="61" stroke="#e55" strokeWidth="2" strokeLinecap="round"/>
          <line x1="56" y1="51" x2="48" y2="61" stroke="#e55" strokeWidth="2" strokeLinecap="round"/></g>}
        <circle cx="78" cy="55" r="10" fill="#fff"/>
        <circle cx="79" cy="56" r="7" fill="#3D1A00"/>
        <circle cx="82" cy="53" r="2.5" fill="#fff"/>
        <ellipse cx="44" cy="63" rx="7" ry="5" fill={K} opacity=".5"/>
        <ellipse cx="86" cy="63" rx="7" ry="5" fill={K} opacity=".5"/>
        {level<=2&&<g>
          <path d="M50 42 Q65 32 80 42" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" opacity=".7"/>
          <path d="M50 42 Q65 32 80 42" stroke={D} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".5"/>
        </g>}
        {hunger<30&&<text x="88" y="44" fontSize="13" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {eating&&<text x="95" y="55" fontSize="18" style={{animation:"hUp .6s forwards"}}>💛</text>}
        {hI&&<text x="65" y="22" fontSize="20" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="65" y="108" fontSize="16" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

function Fox({mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const B="#FF9F3F",L="#FFE5B0",W="#FFFFFF",E="#2D1000",K="#FF8FAA",D="#CC6600";
  return(
    <div style={{display:"inline-block",position:"relative",
      animation:running?"none":"float 3s ease-in-out infinite",filter:sick?"grayscale(50%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=>(<div key={i} style={{position:"absolute",left:(14+i*18)+"%",top:(-8+i*11)+"%",
        fontSize:10+i%2*4,animation:"spkl "+(1.2+i*.3)+"s infinite",animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>))}
      <svg width={155*s} height={150*s} viewBox="0 0 160 155">
        <ellipse cx="80" cy="150" rx="44" ry="5" fill="rgba(0,0,0,.07)"/>
        <ellipse cx="16" cy="108" rx="13" ry="26" fill={B} transform="rotate(-22,16,108)"/>
        <ellipse cx="8" cy="124" rx="9" ry="16" fill={W} transform="rotate(-30,8,124)" opacity=".92"/>
        <ellipse cx="80" cy="106" rx="50" ry="35" fill={B}/>
        <ellipse cx="80" cy="118" rx="30" ry="20" fill={L} opacity=".8"/>
        {[{x:42,a:"legR .28s infinite alternate"},{x:56,a:"legR .28s .14s infinite alternate-reverse"},
          {x:96,a:"legR .28s .07s infinite alternate-reverse"},{x:110,a:"legR .28s .21s infinite alternate"}
        ].map((l,i)=>(
          <rect key={i} x={l.x-6} y="124" width="12" height="24" rx="6" fill={B}
            style={{transformOrigin:l.x+"px 124px",animation:running?l.a:"none"}}/>))}
        {[42,56,96,110].map((x,i)=><ellipse key={i} cx={x} cy="147" rx="7" ry="4" fill={D}/>)}
        <ellipse cx="116" cy="86" rx="16" ry="25" fill={B} transform="rotate(-12,116,86)"/>
        <ellipse cx="128" cy="60" rx="26" ry="24" fill={B}/>
        <polygon points="106,42 110,16 124,44" fill={B}/>
        <polygon points="109,43 111,24 121,43" fill={K} opacity=".55"/>
        <polygon points="138,40 144,14 152,42" fill={B}/>
        <polygon points="140,41 144,22 150,41" fill={K} opacity=".55"/>
        <ellipse cx="130" cy="66" rx="19" ry="14" fill={L} opacity=".72"/>
        <ellipse cx="148" cy="70" rx="12" ry="9" fill={L}/>
        <ellipse cx="148" cy="65" rx="6" ry="5" fill="#FF9FAF"/>
        <circle cx="151" cy="68" r="2" fill={D} opacity=".55"/>
        <ellipse cx="118" cy="55" rx="9" ry="8" fill="#fff"/>
        <ellipse cx="119" cy="56" rx="6" ry="6" fill={E}/>
        <circle cx="121" cy="54" r="2.2" fill="#fff"/>
        {sick&&<g><line x1="112" y1="51" x2="126" y2="61" stroke="#e55" strokeWidth="2.2" strokeLinecap="round"/>
          <line x1="126" y1="51" x2="112" y2="61" stroke="#e55" strokeWidth="2.2" strokeLinecap="round"/></g>}
        <path d="M109 51 Q118 47 127 51" stroke={E} strokeWidth="1.5" fill="none" opacity=".4"/>
        <ellipse cx="140" cy="62" rx="7" ry="5" fill={K} opacity=".4"/>
        <ellipse cx="111" cy="63" rx="6" ry="4" fill={K} opacity=".35"/>
        {[0,1,2].map(i=>(
          <ellipse key={i} cx={106+i*2} cy={60+i*10} rx="9" ry="14"
            fill={D} transform={"rotate(-14,"+(106+i*2)+","+(60+i*10)+")"} opacity=".72"/>))}
        {happy?<path d="M142 75 Q148 81 154 75" stroke={D} strokeWidth="2" fill="none" strokeLinecap="round"/>
          :sick?<path d="M142 77 Q148 73 154 77" stroke={D} strokeWidth="2" fill="none" strokeLinecap="round"/>
          :<line x1="143" y1="76" x2="153" y2="76" stroke={D} strokeWidth="2" strokeLinecap="round"/>}
        {hunger<30&&!eating&&<text x="108" y="46" fontSize="14" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {eating&&<text x="155" y="40" fontSize="20" style={{animation:"hUp .6s forwards"}}>🧡</text>}
        {hI&&<text x="124" y="32" fontSize="22" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="112" y="98" fontSize="18" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

function Frog({mood,level,hat,acc,hunger,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz*.9;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const B="#7BC67E",D="#4CAF50",L="#C8F0C0",E="#1A3A00",K="#FFB3C6",W="#FFFFFF";
  return(
    <div style={{display:"inline-block",position:"relative",
      animation:"float 2.8s ease-in-out infinite",filter:sick?"grayscale(50%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=>(<div key={i} style={{position:"absolute",left:(14+i*18)+"%",top:(-8+i*11)+"%",
        fontSize:10,animation:"spkl "+(1.2+i*.3)+"s infinite",animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>))}
      <svg width={130*s} height={130*s} viewBox="0 0 130 130">
        <ellipse cx="65" cy="126" rx="35" ry="5" fill="rgba(0,0,0,.08)"/>
        {/* legs back */}
        <ellipse cx="22" cy="100" rx="18" ry="10" fill={B} transform="rotate(-30,22,100)"/>
        <ellipse cx="108" cy="100" rx="18" ry="10" fill={B} transform="rotate(30,108,100)"/>
        {/* feet */}
        <ellipse cx="10" cy="112" rx="14" ry="7" fill={D} transform="rotate(-15,10,112)"/>
        <ellipse cx="120" cy="112" rx="14" ry="7" fill={D} transform="rotate(15,120,112)"/>
        {/* body */}
        <ellipse cx="65" cy="95" rx="42" ry="32" fill={B}/>
        <ellipse cx="65" cy="105" rx="28" ry="18" fill={L} opacity=".7"/>
        {/* front legs */}
        <ellipse cx="30" cy="108" rx="12" ry="8" fill={B} transform="rotate(20,30,108)"/>
        <ellipse cx="100" cy="108" rx="12" ry="8" fill={B} transform="rotate(-20,100,108)"/>
        {/* head - big and round */}
        <ellipse cx="65" cy="60" rx="38" ry="34" fill={B}/>
        {/* eyes - big bulgy frog eyes */}
        <ellipse cx="38" cy="38" rx="16" ry="15" fill={D}/>
        <ellipse cx="38" cy="38" rx="13" ry="12" fill={W}/>
        <ellipse cx="39" cy="39" rx="8" ry="8" fill={E}/>
        <ellipse cx="41" cy="37" rx="3" ry="3" fill={W}/>
        <ellipse cx="92" cy="38" rx="16" ry="15" fill={D}/>
        <ellipse cx="92" cy="38" rx="13" ry="12" fill={W}/>
        <ellipse cx="93" cy="39" rx="8" ry="8" fill={E}/>
        <ellipse cx="95" cy="37" rx="3" ry="3" fill={W}/>
        {sick&&<g>
          <line x1="34" y1="35" x2="42" y2="43" stroke="#e55" strokeWidth="2" strokeLinecap="round"/>
          <line x1="42" y1="35" x2="34" y2="43" stroke="#e55" strokeWidth="2" strokeLinecap="round"/>
        </g>}
        {/* nostril */}
        <ellipse cx="58" cy="58" rx="3" ry="2" fill={D} opacity=".6"/>
        <ellipse cx="72" cy="58" rx="3" ry="2" fill={D} opacity=".6"/>
        {/* mouth - wide frog smile */}
        {happy
          ?<path d="M42 72 Q65 85 88 72" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round"/>
          :sick?<path d="M42 76 Q65 68 88 76" stroke={D} strokeWidth="2.5" fill="none" strokeLinecap="round"/>
          :<line x1="45" y1="73" x2="85" y2="73" stroke={D} strokeWidth="2.5" strokeLinecap="round"/>}
        {/* cheeks */}
        <ellipse cx="28" cy="68" rx="8" ry="5" fill={K} opacity=".4"/>
        <ellipse cx="102" cy="68" rx="8" ry="5" fill={K} opacity=".4"/>
        {hunger<30&&<text x="90" y="30" fontSize="13" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {eating&&<text x="100" y="50" fontSize="18" style={{animation:"hUp .6s forwards"}}>💚</text>}
        {hI&&<text x="65" y="18" fontSize="20" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="65" y="108" fontSize="16" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

function Capy({mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const B="#C4956A",L="#DEB896",D="#8D6240",E="#2D1A00",K="#FFB3C6",W="#F5E6D8";
  return(
    <div style={{display:"inline-block",position:"relative",
      animation:running?"none":"float 3.5s ease-in-out infinite",filter:sick?"grayscale(50%)":"none"}}>
      {lv5&&[0,1,2,3,4].map(i=>(<div key={i} style={{position:"absolute",left:(14+i*18)+"%",top:(-8+i*11)+"%",
        fontSize:10+i%2*4,animation:"spkl "+(1.2+i*.3)+"s infinite",animationDelay:i*.2+"s",pointerEvents:"none"}}>✨</div>))}
      <svg width={165*s} height={145*s} viewBox="0 0 170 150">
        <ellipse cx="85" cy="146" rx="50" ry="5" fill="rgba(0,0,0,.08)"/>
        {/* tail - tiny */}
        <ellipse cx="12" cy="110" rx="8" ry="6" fill={B}/>
        {/* body - big rectangular capybara body */}
        <rect x="20" y="75" width="120" height="60" rx="28" fill={B}/>
        <ellipse cx="80" cy="118" rx="45" ry="18" fill={W} opacity=".5"/>
        {/* legs */}
        {[{x:38},{x:58},{x:100},{x:120}].map((l,i)=>(
          <rect key={i} x={l.x-8} y="122" width="16" height="24" rx="8" fill={B}
            style={{transformOrigin:l.x+"px 122px",animation:running?("legR .28s "+(i*.08)+"s infinite alternate"):"none"}}/>))}
        {[38,58,100,120].map((x,i)=><ellipse key={i} cx={x} cy="145" rx="9" ry="5" fill={D}/>)}
        {/* neck */}
        <rect x="95" y="55" width="40" height="40" rx="16" fill={B}/>
        {/* head - rectangular capybara head */}
        <rect x="88" y="20" width="68" height="52" rx="18" fill={B}/>
        {/* snout - flat and wide */}
        <rect x="130" y="42" width="35" height="24" rx="10" fill={L}/>
        <ellipse cx="140" cy="48" rx="5" ry="4" fill={D} opacity=".5"/>
        <ellipse cx="155" cy="48" rx="5" ry="4" fill={D} opacity=".5"/>
        {/* eye */}
        <circle cx="102" cy="34" r="9" fill={W}/>
        <circle cx="103" cy="35" r="6" fill={E}/>
        <circle cx="105" cy="33" r="2.5" fill={W}/>
        {sick&&<g>
          <line x1="97" y1="30" x2="107" y2="40" stroke="#e55" strokeWidth="2" strokeLinecap="round"/>
          <line x1="107" y1="30" x2="97" y2="40" stroke="#e55" strokeWidth="2" strokeLinecap="round"/>
        </g>}
        {/* ear - small round */}
        <ellipse cx="96" cy="22" rx="10" ry="9" fill={B}/>
        <ellipse cx="96" cy="23" rx="6" ry="5" fill={K} opacity=".4"/>
        {/* cheek */}
        <ellipse cx="120" cy="50" rx="8" ry="6" fill={K} opacity=".4"/>
        {/* mouth */}
        {happy
          ?<path d="M132 60 Q143 66 154 60" stroke={D} strokeWidth="2" fill="none" strokeLinecap="round"/>
          :sick?<path d="M132 63 Q143 58 154 63" stroke={D} strokeWidth="2" fill="none" strokeLinecap="round"/>
          :<line x1="133" y1="61" x2="153" y2="61" stroke={D} strokeWidth="2" strokeLinecap="round"/>}
        {/* fur texture lines */}
        {[0,1,2].map(i=>(
          <line key={i} x1={35+i*30} y1="80" x2={35+i*30} y2="95" stroke={D} strokeWidth="1.5" strokeLinecap="round" opacity=".3"/>))}
        {hunger<30&&!eating&&<text x="148" y="18" fontSize="14" style={{animation:"float 1.5s infinite"}}>💧</text>}
        {eating&&<text x="158" y="35" fontSize="20" style={{animation:"hUp .6s forwards"}}>🤎</text>}
        {hI&&<text x="118" y="14" fontSize="22" textAnchor="middle">{hI.emoji}</text>}
        {aI&&<text x="100" y="105" fontSize="18" textAnchor="middle">{aI.emoji}</text>}
      </svg>
    </div>);
}

/* 精緻趴姿小黃馬：首頁角色樣板 */
function HorsePremium({mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz;
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  const D="#8B551C",E="#392416",K="#F39BAE",M="#E89A2E";
  return <div style={{display:"inline-block",position:"relative",filter:sick?"grayscale(38%) saturate(.8)":"none"}}>
    {lv5&&[0,1,2,3,4].map(i=><span key={i} style={{position:"absolute",left:(9+i*19)+"%",top:(-5+i%2*13)+"%",fontSize:11+i%2*3,animation:"spkl "+(1.2+i*.25)+"s infinite",zIndex:5}}>✨</span>)}
    <svg width={180*s} height={150*s} viewBox="0 0 180 150" style={{overflow:"visible"}}>
      <defs>
        <linearGradient id="ponyGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF09A"/><stop offset=".58" stopColor="#FFD85A"/><stop offset="1" stopColor="#F2B936"/></linearGradient>
        <linearGradient id="ponyCream" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFDF1"/><stop offset="1" stopColor="#FFEAA5"/></linearGradient>
        <linearGradient id="ponyMane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F6B84A"/><stop offset="1" stopColor="#D98223"/></linearGradient>
        <radialGradient id="ponyEye"><stop offset="0" stopColor="#76502B"/><stop offset=".55" stopColor="#442A18"/><stop offset="1" stopColor="#24150D"/></radialGradient>
      </defs>
      <ellipse cx="91" cy="138" rx="66" ry="8" fill="rgba(85,52,20,.13)"/>

      {/* tail behind the body */}
      <g className="pony-tail">
        <path d="M36 91 Q12 80 12 104 Q12 124 32 129 Q22 116 34 112 Q46 108 50 96Z" fill="url(#ponyMane)" stroke={D} strokeWidth="2.8" strokeLinejoin="round"/>
        <path d="M29 94 Q17 93 18 107 Q20 115 29 119 Q25 109 39 106" fill="none" stroke="#FFF4C4" strokeWidth="5" strokeLinecap="round" opacity=".7"/>
      </g>

      <g className={running?"pony-dash":"pony-breathe"}>
        {/* low, cuddly body */}
        <path d="M39 91 Q48 72 75 70 Q107 66 130 82 Q143 93 138 112 Q134 130 108 133 L60 132 Q37 127 33 111 Q30 100 39 91Z" fill="url(#ponyGold)" stroke={D} strokeWidth="3" strokeLinejoin="round"/>
        <ellipse cx="78" cy="112" rx="34" ry="18" fill="url(#ponyCream)" opacity=".78"/>
        <ellipse cx="65" cy="83" rx="20" ry="7" fill="#FFFBE4" opacity=".48" transform="rotate(-10 65 83)"/>
        <path d="M57 104 C50 96 40 105 57 119 C74 105 64 96 57 104Z" fill="#FFF7CE" opacity=".9"/>

        {/* folded back hooves */}
        <path d="M45 116 Q35 123 39 135 Q48 141 60 135 L62 121Z" fill="#FFD55A" stroke={D} strokeWidth="2.6"/>
        <path d="M117 118 Q132 120 135 132 Q126 141 111 135 L108 121Z" fill="#FFD55A" stroke={D} strokeWidth="2.6"/>
        <path d="M39 132 Q49 137 59 132" fill="none" stroke={M} strokeWidth="5" strokeLinecap="round"/>
        <path d="M114 133 Q124 138 134 130" fill="none" stroke={M} strokeWidth="5" strokeLinecap="round"/>

        {/* oversized head */}
        <ellipse cx="121" cy="67" rx="45" ry="40" fill="url(#ponyGold)" stroke={D} strokeWidth="3.2"/>
        <ellipse cx="136" cy="82" rx="31" ry="22" fill="url(#ponyCream)" stroke={D} strokeWidth="2.4"/>
        <ellipse cx="139" cy="75" rx="17" ry="8" fill="#fff" opacity=".28"/>

        {/* soft ears */}
        <g className="pony-ear"><path d="M89 40 Q73 12 99 23 L108 43Z" fill="url(#ponyGold)" stroke={D} strokeWidth="2.8"/><path d="M93 36 Q84 21 99 28 L103 39Z" fill={K}/></g>
        <g className="pony-ear" style={{animationDelay:".45s"}}><path d="M140 31 Q151 8 158 35 L145 48Z" fill="url(#ponyGold)" stroke={D} strokeWidth="2.8"/><path d="M146 33 Q151 19 153 35 L147 41Z" fill={K}/></g>

        {/* layered mane */}
        <path d="M85 42 Q87 20 103 27 Q108 11 121 27 Q132 16 138 34 Q153 32 148 48 Q157 54 143 62 Q135 51 124 47 Q111 55 99 47Z" fill="url(#ponyMane)" stroke={D} strokeWidth="2.8" strokeLinejoin="round"/>
        <path d="M94 38 Q103 23 111 34 Q119 22 127 36 Q136 30 141 42" fill="none" stroke="#FFD97A" strokeWidth="4" strokeLinecap="round" opacity=".65"/>
        <path d="M88 76 Q72 80 81 92 Q68 98 82 108 Q98 101 103 83Z" fill="url(#ponyMane)" stroke={D} strokeWidth="2.5"/>

        {/* glossy eyes */}
        {sick?<g fill="none" stroke={E} strokeWidth="3" strokeLinecap="round"><path d="M91 64 Q99 58 107 64"/><path d="M119 61 Q127 56 135 62"/></g>
          :<g className="pony-eye">
            <ellipse cx="100" cy="62" rx="9" ry="12" fill="url(#ponyEye)"/><ellipse cx="129" cy="60" rx="9" ry="12" fill="url(#ponyEye)"/>
            <circle cx="97" cy="57" r="3.8" fill="#fff"/><circle cx="126" cy="55" r="3.8" fill="#fff"/>
            <circle cx="104" cy="66" r="1.8" fill="#FFD982"/><circle cx="133" cy="64" r="1.8" fill="#FFD982"/>
            {happy&&<><circle cx="94" cy="52" r="1.3" fill="#fff"/><circle cx="123" cy="50" r="1.3" fill="#fff"/></>}
          </g>}
        <path d="M91 47 Q100 42 108 48" fill="none" stroke={E} strokeWidth="2.2" strokeLinecap="round" opacity=".75"/>
        <path d="M120 45 Q129 40 137 47" fill="none" stroke={E} strokeWidth="2.2" strokeLinecap="round" opacity=".75"/>

        {/* blush and muzzle details */}
        <ellipse cx="88" cy="76" rx="10" ry="6" fill={K} opacity=".48"/><ellipse cx="132" cy="77" rx="10" ry="6" fill={K} opacity=".45"/>
        <path d="M83 76 l3 -4 M89 78 l3 -4" stroke="#E77F96" strokeWidth="1.6" strokeLinecap="round" opacity=".75"/>
        <ellipse cx="148" cy="82" rx="2.6" ry="3" fill={D}/>
        {eating?<path d="M132 89 Q140 99 148 89" fill="#A95B43" stroke={E} strokeWidth="2.4" style={{animation:"mnch .3s infinite alternate"}}/>
          :happy?<path d="M130 88 Q140 98 150 88" fill="none" stroke={E} strokeWidth="2.8" strokeLinecap="round"/>
          :sick?<path d="M132 94 Q140 86 148 94" fill="none" stroke={E} strokeWidth="2.6" strokeLinecap="round"/>
          :<path d="M134 90 Q140 93 146 89" fill="none" stroke={E} strokeWidth="2.5" strokeLinecap="round"/>}
      </g>

      {hunger<30&&!eating&&<text x="70" y="55" fontSize="16" style={{animation:"float 1.5s infinite"}}>💧</text>}
      {eating&&<text x="160" y="51" fontSize="21" style={{animation:"hUp .7s forwards"}}>💛</text>}
      {hI&&<text x="119" y="27" fontSize="27" textAnchor="middle">{hI.emoji}</text>}
      {aI&&<text x="91" y="108" fontSize="21" textAnchor="middle">{aI.emoji}</text>}
    </svg>
  </div>;
}

/* 其餘夥伴共用的新版角色語言：幼態比例、柔和高光、粗描邊與動態表情 */
function CutePet({kind,mood,level,hat,acc,hunger,running,eating,size}){
  mood=mood==null?4:mood;level=level||1;size=size||1;
  const lv=LEVELS[Math.min(level-1,4)],s=size*lv.sz*(kind==="chick"?0.9:kind==="frog"?0.94:1);
  const hI=OUTFITS.find(i=>i.id===hat),aI=OUTFITS.find(i=>i.id===acc);
  const happy=mood>=4,sick=mood<=1,lv5=level>=5;
  /* Updated by Claude on 2026/06/23
     Reason: Added "dog" config as an SVG fallback for the new 4th pet (小狗) so the
     game still renders correctly before the real PNG dog assets are wired in by
     Codex. Uses warm cream/tan tones distinct from fox (orange) and cat (yellow). */
  const cfg={
    cat:{b:"#FFD878",l:"#FFF1B3",d:"#B66C26",e:"#3D291B",k:"#F5A6B8"},
    chick:{b:"#FFE052",l:"#FFF5A8",d:"#C58B12",e:"#3B2A16",k:"#F5A6B8"},
    fox:{b:"#F79A48",l:"#FFE4B2",d:"#A94E1D",e:"#352217",k:"#F5A6B8"},
    frog:{b:"#82C985",l:"#CFF1C5",d:"#397B45",e:"#203A22",k:"#F5A6B8"},
    capy:{b:"#C9986E",l:"#E6BE98",d:"#70472E",e:"#302219",k:"#E99391"},
    dog:{b:"#F2D9A8",l:"#FCEFD4",d:"#B8895A",e:"#3A2A1C",k:"#F5A6B8"}
  }[kind];
  const B=cfg.b,L=cfg.l,D=cfg.d,E=cfg.e,K=cfg.k,W="#FFFDF4";
  const faceY=kind==="frog"?49:kind==="capy"?57:54;
  return <div style={{display:"inline-block",position:"relative",animation:running?"none":"float 3s ease-in-out infinite",filter:sick?"grayscale(45%)":"none"}}>
    {lv5&&[0,1,2,3].map(i=><span key={i} style={{position:"absolute",left:(15+i*22)+"%",top:(-4+i*9)+"%",fontSize:11,animation:"spkl "+(1.3+i*.25)+"s infinite",zIndex:2}}>✨</span>)}
    <svg width={160*s} height={150*s} viewBox="0 0 160 150" style={{overflow:"visible"}}>
      <defs>
        <linearGradient id={"petBody-"+kind} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={L}/><stop offset=".46" stopColor={B}/><stop offset="1" stopColor={D}/></linearGradient>
        <radialGradient id={"petEye-"+kind} cx="34%" cy="25%" r="72%"><stop offset="0" stopColor="#6D4B32"/><stop offset=".48" stopColor={E}/><stop offset="1" stopColor="#160F0B"/></radialGradient>
      </defs>
      <ellipse cx="80" cy="143" rx="45" ry="6" fill="rgba(65,42,20,.10)"/>

      {/* tails and wings */}
      {kind==="cat"&&<path className="cute-wiggle" d="M42 106 Q12 103 22 75 Q27 61 37 72 Q25 85 35 93" fill="none" stroke={D} strokeWidth="12" strokeLinecap="round"/>}
      {kind==="fox"&&<g className="cute-wiggle"><path d="M44 106 Q15 97 19 73 Q22 53 38 70 Q50 84 49 101Z" fill={B} stroke={D} strokeWidth="2.6"/><path d="M24 72 Q20 59 37 70 Q44 77 47 88 Q32 83 24 72Z" fill={W}/></g>}
      {kind==="capy"&&<ellipse className="cute-wiggle" cx="39" cy="102" rx="10" ry="7" fill={D}/>} 
      {kind==="chick"&&<><path d="M48 100 Q24 91 38 76 Q51 79 59 93Z" fill={L} stroke={D} strokeWidth="2.4"/><path d="M111 98 Q134 87 124 75 Q111 78 101 92Z" fill={L} stroke={D} strokeWidth="2.4"/></>}
      {kind==="dog"&&<path className="cute-wiggle" d="M44 104 Q20 98 26 78 Q31 66 40 76 Q33 86 41 96" fill={B} stroke={D} strokeWidth="2.6" strokeLinecap="round"/>}

      {/* body and feet */}
      <ellipse cx="80" cy="106" rx={kind==="frog"?39:kind==="chick"?38:44} ry={kind==="frog"?28:31} fill={"url(#petBody-"+kind+")"} stroke={D} strokeWidth="2.7"/>
      <ellipse cx="78" cy="113" rx="27" ry="17" fill={L} opacity=".72"/>
      <ellipse cx="66" cy="91" rx="17" ry="7" fill="#fff" opacity=".18" transform="rotate(-18 66 91)"/>
      {kind==="frog"?<><ellipse cx="47" cy="134" rx="18" ry="8" fill={B} stroke={D} strokeWidth="2.2"/><ellipse cx="113" cy="134" rx="18" ry="8" fill={B} stroke={D} strokeWidth="2.2"/></>
        :kind==="chick"?<><path d="M65 131 V139 M57 139 H71" stroke={D} strokeWidth="4" strokeLinecap="round"/><path d="M96 131 V139 M88 139 H102" stroke={D} strokeWidth="4" strokeLinecap="round"/></>
        :[62,99].map((x,i)=><g key={i} style={{transformOrigin:x+"px 123px",animation:running?(i?"legR .28s infinite alternate":"legR .28s .14s infinite alternate-reverse"):"none"}}><rect x={x-8} y="121" width="16" height="19" rx="8" fill={B} stroke={D} strokeWidth="2"/><ellipse cx={x} cy="139" rx="9" ry="4" fill={D}/></g>)}

      {/* head silhouettes */}
      {kind==="cat"&&<><path d="M68 42 L75 15 L91 38Z" fill={B} stroke={D} strokeWidth="2.7" strokeLinejoin="round"/><path d="M112 39 L132 17 L134 49Z" fill={B} stroke={D} strokeWidth="2.7" strokeLinejoin="round"/><path d="M75 35 L78 24 L85 37Z" fill={K}/><path d="M120 37 L129 27 L130 42Z" fill={K}/></>}
      {kind==="fox"&&<><path d="M66 44 L73 10 L94 37Z" fill={B} stroke={D} strokeWidth="2.7"/><path d="M113 37 L137 12 L134 50Z" fill={B} stroke={D} strokeWidth="2.7"/><path d="M75 31 L77 20 L86 36Z" fill={D}/><path d="M121 35 L132 23 L131 42Z" fill={D}/></>}
      {kind==="capy"&&<><circle cx="73" cy="35" r="10" fill={D}/><circle cx="128" cy="37" r="10" fill={D}/><circle cx="73" cy="35" r="5" fill={K}/><circle cx="128" cy="37" r="5" fill={K}/></>}
      {kind==="frog"&&<><circle cx="78" cy="34" r="17" fill={B} stroke={D} strokeWidth="2.5"/><circle cx="124" cy="34" r="17" fill={B} stroke={D} strokeWidth="2.5"/></>}
      {kind==="chick"&&<path d="M83 28 Q91 10 99 29 Q108 12 112 34" fill={B} stroke={D} strokeWidth="2.5" strokeLinecap="round"/>}
      {kind==="dog"&&<><ellipse cx="72" cy="40" rx="13" ry="22" fill={B} stroke={D} strokeWidth="2.6" transform="rotate(-18 72 40)"/><ellipse cx="130" cy="40" rx="13" ry="22" fill={B} stroke={D} strokeWidth="2.6" transform="rotate(18 130 40)"/></>}

      <ellipse cx="102" cy="59" rx={kind==="frog"?38:kind==="chick"?35:38} ry={kind==="capy"?31:34} fill={"url(#petBody-"+kind+")"} stroke={D} strokeWidth="2.8"/>
      <ellipse cx="91" cy="45" rx="16" ry="8" fill={W} opacity=".34" transform="rotate(-15 91 45)"/>
      {kind==="fox"&&<path d="M72 66 Q84 42 102 49 Q119 40 135 65 Q124 88 102 92 Q81 87 72 66Z" fill={L} opacity=".95"/>}
      {kind==="cat"&&<><path d="M75 54 Q85 43 94 53" fill="none" stroke={D} strokeWidth="3"/><path d="M91 35 Q98 48 105 35" fill="none" stroke={D} strokeWidth="3"/></>}
      {kind==="capy"&&<ellipse cx="119" cy="70" rx="24" ry="16" fill={L} stroke={D} strokeWidth="2"/>}
      {kind==="frog"&&<ellipse cx="102" cy="69" rx="31" ry="20" fill={L} opacity=".65"/>}
      {kind==="dog"&&<ellipse cx="102" cy="71" rx="27" ry="19" fill={L} opacity=".85"/>}

      {/* eyes */}
      {sick?<g stroke="#C84E52" strokeWidth="2.8" strokeLinecap="round"><path d={"M82 "+(faceY-4)+" l10 8 M92 "+(faceY-4)+" l-10 8"}/><path d={"M111 "+(faceY-4)+" l10 8 M121 "+(faceY-4)+" l-10 8"}/></g>
        :<g className="cute-eye"><ellipse cx="88" cy={faceY} rx="7" ry="9.4" fill={"url(#petEye-"+kind+")"}/><ellipse cx="115" cy={faceY} rx="7" ry="9.4" fill={"url(#petEye-"+kind+")"}/>
          <circle cx="85.5" cy={faceY-3.5} r="2.8" fill="#fff"/><circle cx="112.5" cy={faceY-3.5} r="2.8" fill="#fff"/>
          <circle cx="90.5" cy={faceY+3} r="1.5" fill="#FFD982"/><circle cx="117.5" cy={faceY+3} r="1.5" fill="#FFD982"/>
          {happy&&<><circle cx="82" cy={faceY-7} r="1.1" fill="#fff"/><circle cx="109" cy={faceY-7} r="1.1" fill="#fff"/></>}
        </g>}
      <ellipse cx="78" cy={faceY+12} rx="7" ry="4" fill={K} opacity=".58"/><ellipse cx="123" cy={faceY+12} rx="7" ry="4" fill={K} opacity=".58"/>
      <path d={"M73 "+(faceY+12)+" l3 -3 M79 "+(faceY+14)+" l3 -3 M118 "+(faceY+12)+" l3 -3 M124 "+(faceY+14)+" l3 -3"} stroke="#DF7891" strokeWidth="1.2" strokeLinecap="round" opacity=".7"/>

      {/* noses, beak and mouths */}
      {kind==="chick"?<path d="M96 66 L111 71 L96 77Z" fill="#F29A38" stroke={D} strokeWidth="1.8"/>
        :kind==="frog"?null
        :<path d={kind==="capy"?"M116 67 Q121 62 126 67 Q121 73 116 67Z":"M98 65 Q103 61 108 65 Q103 71 98 65Z"} fill={E}/>} 
      {kind==="frog"?<path d="M86 72 Q102 82 118 72" fill="none" stroke={E} strokeWidth="2.7" strokeLinecap="round"/>
        :eating?<path d="M96 76 Q103 84 110 76" fill="none" stroke={E} strokeWidth="2.5" strokeLinecap="round" style={{animation:"mnch .3s infinite alternate"}}/>
        :happy?<path d="M96 73 Q103 81 110 73" fill="none" stroke={E} strokeWidth="2.6" strokeLinecap="round"/>
        :sick?<path d="M97 79 Q103 73 109 79" fill="none" stroke={E} strokeWidth="2.4" strokeLinecap="round"/>
        :<path d="M99 75 Q103 77 107 75" fill="none" stroke={E} strokeWidth="2.3" strokeLinecap="round"/>}

      {kind==="fox"&&<path d="M76 84 Q62 91 66 107" fill="none" stroke={W} strokeWidth="8" strokeLinecap="round" opacity=".8"/>}
      {kind==="capy"&&<path d="M59 104 C54 97 45 104 59 116 C73 104 64 97 59 104Z" fill={L}/>} 
      {kind==="cat"&&<g stroke={D} strokeWidth="1.4" strokeLinecap="round" opacity=".75"><path d="M76 70L61 66 M77 74L59 75 M126 69L141 65 M126 74L143 76"/></g>}
      {kind==="frog"&&<><circle cx="95" cy="66" r="1.4" fill={D}/><circle cx="109" cy="66" r="1.4" fill={D}/></>}
      {kind==="chick"&&<><circle cx="75" cy="74" r="1.3" fill="#F5A36A"/><circle cx="80" cy="76" r="1" fill="#F5A36A"/></>}
      {kind==="capy"&&<path d="M91 29 Q96 21 101 29 Q106 21 111 30" fill="none" stroke={D} strokeWidth="2.2" strokeLinecap="round"/>}
      {kind==="dog"&&<g stroke={D} strokeWidth="1.4" strokeLinecap="round" opacity=".7"><path d="M77 69L63 67 M77 73L62 76 M127 68L142 65 M127 73L143 77"/></g>}
      {hunger<30&&!eating&&<text x="62" y="52" fontSize="15" style={{animation:"float 1.5s infinite"}}>💧</text>}
      {eating&&<text x="141" y="44" fontSize="20" style={{animation:"hUp .6s forwards"}}>💛</text>}
      {hI&&<text x="102" y="29" fontSize="24" textAnchor="middle">{hI.emoji}</text>}
      {aI&&<text x="79" y="108" fontSize="20" textAnchor="middle">{aI.emoji}</text>}
    </svg>
  </div>;
}

/* Updated by Claude on 2026/06/23 (iteration 2)
   Reason: Regenerated WebP assets after owner PNG tweaks:
   - Female hair despill (reduced white fringing via alpha blur)
   - Owner size increased (bottom_margin 0.03→0.01, pushed up)
   All character/park assets re-encoded to WebP with same quality. */
const IMG={
  owner_boy_normal:"assets/owner/boy/normal.webp",
  owner_girl_school_g:"assets/owner/girl/school_g.webp",
  owner_boy_school_b:"assets/owner/boy/school_b.webp",
  owner_boy_denim_b:"assets/owner/boy/denim_b.webp",
  owner_girl_denim_g:"assets/owner/girl/denim_g.webp",
  owner_girl_resort_g:"assets/owner/girl/resort_g.webp",
  owner_boy_resort_b:"assets/owner/boy/resort_b.webp",
  owner_girl_founder_g_01:"assets/owner/girl/founder_g_01.png",
  owner_girl_founder_g_02:"assets/owner/girl/founder_g_02.png",
  owner_boy_founder_b_01:"assets/owner/boy/founder_b_01.png",
  owner_boy_founder_b_02:"assets/owner/boy/founder_b_02.png",
  owner_girl_forest_explorer_g:"assets/owner/girl/forest_explorer_g.png",
  owner_boy_forest_explorer_b:"assets/owner/boy/forest_explorer_b.png",
  owner_girl_christmas_g:"assets/owner/girl/christmas_g.webp",
  owner_boy_christmas_b:"assets/owner/boy/christmas_b.webp",
  owner_girl_normal:"assets/owner/girl/normal.webp",
  horse_normal:"assets/pets/horse/normal.webp",
  horse_happy:"assets/pets/horse/happy.webp",
  horse_sleep:"assets/pets/horse/sleep.webp",
  horse_lonely:"assets/pets/horse/lonely.webp",
  cat_normal:"assets/pets/cat/normal.webp",
  cat_happy:"assets/pets/cat/happy.webp",
  cat_sleep:"assets/pets/cat/sleep.webp",
  cat_lonely:"assets/pets/cat/lonely.webp",
  dog_normal:"assets/pets/dog/normal.webp",
  dog_happy:"assets/pets/dog/happy.webp",
  dog_sleep:"assets/pets/dog/sleep.webp",
  dog_lonely:"assets/pets/dog/lonely.webp",
  fox_normal:"assets/pets/fox/normal.webp",
  fox_happy:"assets/pets/fox/happy.webp",
  fox_sleep:"assets/pets/fox/sleep.webp",
  fox_lonely:"assets/pets/fox/lonely.webp",
  park_night:"assets/rooms/park/night.webp",
  park_day:"assets/rooms/map/destinations/destination_school_park_v1.png",
  school_day:"assets/rooms/school/day.png",
  home_garden:"assets/rooms/home/home_garden_v1.jpg",
  map_world:"assets/world/world_map_kingdom_20260906.png",
  destination_school_park:"assets/rooms/map/destinations/destination_school_park_v1.png",
  destination_mystery_forest:"assets/rooms/map/destinations/destination_mystery_forest_v1.png",
  destination_supply_shop:"assets/rooms/map/destinations/destination_supply_shop_v1.png",
  destination_style_house:"assets/rooms/map/destinations/destination_style_house_v1.png",
  destination_wish_house:"assets/rooms/map/destinations/destination_wish_house_v1.png",
  mystery_forest_bg:"assets/rooms/forest/mystery_forest_v1.png",
  forest_launch_balloon:"assets/accessories/pet/forest_launch_balloon.png",
  room_bedroom_sunny:"assets/rooms/bedroom/empty_furniture_room_v1.png",
};
/* Updated by Claude on 2026/06/24
   Reason: "休閒/casual" has no dedicated outfit PNG because it IS the base
   look (white tee + denim shorts) that owner_girl_normal/owner_boy_normal
   already show — confirmed by Maggie. These aliases just point the casual_g/
   casual_b lookup keys at the existing normal sprites (same data, zero extra
   bytes) so the closet/shop thumbnails render the real look instead of the
   "尚未上架" placeholder, which would otherwise incorrectly imply casual has
   no art yet when it's actually always available from the start. */
IMG.owner_girl_casual_g=IMG.owner_girl_normal;
IMG.owner_boy_casual_b=IMG.owner_boy_normal;
["horse","cat","dog","fox"].forEach(p=>{
  ["juvenile","growing","teen"].forEach(g=>{
    ["normal","happy","lonely","sleep"].forEach(s=>{
      IMG[p+"_"+g+"_"+s]="assets/pets/"+p+"/"+g+"_"+s+".webp";
    });
  });
});
;
const IMG_FALLBACK="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 140"><rect width="160" height="140" rx="28" fill="#FFF7EA"/><circle cx="80" cy="64" r="34" fill="#FFE0B8" stroke="#8B6B4F" stroke-width="5"/><circle cx="67" cy="59" r="5" fill="#5B4636"/><circle cx="93" cy="59" r="5" fill="#5B4636"/><path d="M66 78 Q80 90 94 78" fill="none" stroke="#5B4636" stroke-width="5" stroke-linecap="round"/><text x="80" y="120" text-anchor="middle" font-size="16" fill="#8B6B4F" font-family="sans-serif">圖片載入中</text></svg>`);
function handleImgError(e){
  const img=e.currentTarget;
  if(img.dataset.fallbackApplied)return;
  img.dataset.fallbackApplied="1";
  img.src=IMG_FALLBACK;
}
const ASSET_VERSION="20260624-dog-regenerated-accessories";
function assetSrc(src){
  if(!src||src.indexOf("data:")===0)return src;
  return src+(src.indexOf("?")>=0?"&":"?")+"v="+ASSET_VERSION;
}

function RoomItemArt({item,size=64,thumb=false,style}){
  const src=thumb?(item.thumb||item.asset):item.asset;
  if(src)return <img src={assetSrc(src)} onError={handleImgError} alt={item.label||""} draggable={false}
    style={{width:size,height:size,objectFit:"contain",display:"block",userSelect:"none",pointerEvents:"none",...style}}/>;
  return <span style={{fontSize:size*.55,filter:"drop-shadow(0 4px 2px rgba(70,40,10,.14))"}}>{item.emoji}</span>;
}

// Measured opaque foot contacts in the original PNGs (alpha >= 128).
// This is a paint offset only: saved positions and drag geometry remain unchanged.
const ROOM_FURNITURE_CONTACT={
  cream_wood_bed:{source:[1402,1122],offset:[28,16],feet:[[177.89,899,85],[657.86,1054,85],[1210.51,692,85]]},
  cream_wood_wardrobe:{source:[1201,1309],offset:[4,3],feet:[[234.5,1203,105],[961.49,1203,105]]},
  cream_star_floor_lamp:{source:[1024,1536],offset:[3,2],feet:[[506.52,1413,270]]}
};
function RoomFurnitureArt({item,isCompact,isNight}){
  const visual=window.PetHabitRoomComposition.visualFor(item,isCompact);
  if(!visual)return <RoomItemArt item={item} size={item.asset?(isCompact?Math.round((item.roomSize||112)*.86):(item.roomSize||112)):(isCompact?36:42)} style={{transform:item.asset?"scale("+(item.scale||1)+")":undefined,filter:isNight?"brightness(.84) saturate(.92)":"none"}}/>;
  const [x,y,w,h]=visual.bounds,contact=ROOM_FURNITURE_CONTACT[item.id];
  const contactOffset=contact?contact.offset[isCompact?1:0]:0;
  return <span data-room-furniture-art={item.id} data-room-contact-offset={contactOffset} style={{position:"relative",display:"block",flexShrink:0,width:visual.width,height:visual.height,transform:"translateY("+(visual.offsetY+contactOffset)+"px)",pointerEvents:"auto"}}>
    {contact&&contact.feet.map(([px,py,span],i)=><span key={i} data-room-contact aria-hidden="true" style={{position:"absolute",left:((px/contact.source[0]-x)/w*100)+"%",top:((py/contact.source[1]-y)/h*100)+"%",width:span/contact.source[0]/w*visual.width,height:isCompact?4:6,transform:"translate(-50%,-40%)",background:"radial-gradient(ellipse,rgba(91,60,28,.20),rgba(91,60,28,.07) 45%,transparent 72%)",pointerEvents:"none"}}/>)}
    <img src={assetSrc(item.asset)} alt={item.label} draggable={false} onError={handleImgError}
      style={{position:"absolute",zIndex:1,width:visual.width/w,height:visual.height/h,left:-x*visual.width/w,top:-y*visual.height/h,maxWidth:"none",userSelect:"none",pointerEvents:"none",filter:isNight?"brightness(.84) saturate(.92)":"none"}}/>
  </span>;
}

function PetAccessoryArt({item,size=44,style}){
  const src=item&&(item.thumb||item.asset);
  if(src)return <img src={assetSrc(src)} onError={handleImgError} alt={item.label||""} draggable={false}
    style={{width:size,height:size,objectFit:"contain",display:"block",userSelect:"none",pointerEvents:"none",...style}}/>;
  return <span style={{fontSize:size*.62}}>{item&&item.emoji}</span>;
}

function FoodEffectInfo({item,center=false}){
  if(!item)return null;
  return <div style={{fontSize:9,color:C.soft,fontWeight:900,lineHeight:1.35,marginTop:3,textAlign:center?"center":"inherit"}}>
    {item.hunger!=null&&<div>🍎 飽食 +{item.hunger}</div>}
    {item.joy!=null&&<div>❤️ 心情 +{item.joy}</div>}
  </div>;
}

// 成長列先不顯示（三個階段的外觀差異太小），成長資料照常累積和保存。
function PetStatusPanel({petMood,hunger,isTablet=false}){
  const bars=[
    {l:"❤️ 心情",v:petMood,c:petMood>60?"linear-gradient(90deg,#FF8FA8,#FFC2D2)":petMood>30?"linear-gradient(90deg,#FFB15C,#FFD27A)":"linear-gradient(90deg,#FF6F80,#FF9AA8)"},
    {l:"🍎 飽足",v:hunger,c:hunger>50?"linear-gradient(90deg,#78D87C,#B9ED8F)":hunger>25?"linear-gradient(90deg,#F2C85B,#DDE982)":"linear-gradient(90deg,#FF8C6A,#FFB07A)"},
  ];
  return <div data-pet-status-panel style={{padding:isTablet?"12px 14px":"10px 11px",
    display:"grid",gridTemplateColumns:"1fr 1fr",gap:isTablet?13:10,alignItems:"center",
    borderRadius:24,background:"linear-gradient(180deg,rgba(255,253,245,.82),rgba(255,244,218,.72))",
    border:"2px solid rgba(255,255,255,.72)",boxShadow:"0 6px 0 rgba(116,75,35,.09)"}}>
    {bars.map(b=><div key={b.l}>
      <div style={{display:"flex",justifyContent:"space-between",fontSize:isTablet?12:11,color:C.brown,fontWeight:950,marginBottom:5}}>
        <span>{b.l}</span><span>{b.v}%</span>
      </div>
      <div style={{background:"linear-gradient(90deg,#DCE3F5,#E7DFF3)",borderRadius:999,height:isTablet?22:20,overflow:"hidden",
        border:"2px solid rgba(255,255,255,.80)",boxShadow:"inset 0 2px 0 rgba(80,45,15,.08),0 2px 0 rgba(116,75,35,.08)"}}>
        <div style={{width:b.v+"%",height:"100%",borderRadius:999,background:b.c,transition:"width .5s",
          boxShadow:"inset 0 4px 0 rgba(255,255,255,.42), inset 0 -3px 0 rgba(80,45,15,.08)"}}/>
      </div>
    </div>)}
  </div>;
}

function WorldSceneFrame({children,sceneRef,isTablet,isMedium,isWide,backgroundImage,backgroundColor,backgroundPosition="center bottom",backgroundSize="cover",style,onSceneClick}){
  const height=isWide?520:isMedium?470:"clamp(330px,50vh,430px)";
  const safeStyle={...(style||{})};
  if(safeStyle.backgroundImage==null)delete safeStyle.backgroundImage;
  return <div ref={sceneRef} data-world-scene-frame onClick={onSceneClick} style={{
    position:"relative",height,borderRadius:isWide?32:30,overflow:"hidden",
    backgroundColor:backgroundColor||"#FFF4C8",
    backgroundImage:backgroundImage?"url("+backgroundImage+")":undefined,
    backgroundSize,backgroundPosition,backgroundRepeat:"no-repeat",
    border:"3px solid rgba(180,120,50,.14)",boxShadow:"0 8px 0 rgba(116,75,35,.10)",
    userSelect:"none",WebkitUserSelect:"none",WebkitTouchCallout:"none",WebkitUserDrag:"none",...safeStyle
  }}>
    {children}
  </div>;
}

function DestinationTile({item,isWide,isTablet,onClick}){
  const emoji=item.emoji;
  return <button className="btn" data-destination-tile={item.id} onClick={onClick}
    style={{position:"relative",minHeight:isWide?190:isTablet?170:134,border:"none",borderRadius:28,
      padding:isTablet?"16px 14px":"13px 10px",overflow:"hidden",cursor:"pointer",
      background:item.bg,boxShadow:"0 8px 0 rgba(116,75,35,.12), inset 0 0 0 2px rgba(255,255,255,.50)",
      color:C.brown,textAlign:"center"}}>
    <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 45%,rgba(90,60,25,.05))",pointerEvents:"none"}}/>
    {item.underConstruction&&<div style={{position:"absolute",right:10,top:9,...bub("rgba(255,249,218,.92)",999),
      padding:"4px 8px",fontSize:isTablet?11:10,fontWeight:950,color:C.brown,border:"none"}}>🚧 準備中</div>}
    <div style={{position:"absolute",left:"50%",top:isTablet?"43%":"42%",transform:"translate(-50%,-50%)",
      width:isWide?118:isTablet?106:86,height:isWide?88:isTablet?78:62,borderRadius:"48% 48% 32% 32%",
      background:item.scene,boxShadow:"0 9px 0 rgba(116,75,35,.10), inset 0 5px 0 rgba(255,255,255,.36)",
      display:"flex",alignItems:"center",justifyContent:"center",fontSize:isWide?48:isTablet?42:34}}>
      {emoji}
    </div>
    <div style={{position:"absolute",left:12,right:12,bottom:isTablet?17:13}}>
      <div style={{display:"inline-block",...bub("rgba(255,253,245,.84)",999),border:"none",
        padding:isTablet?"7px 14px":"6px 12px",fontSize:isWide?17:isTablet?15:13,fontWeight:950,
        boxShadow:"0 3px 0 rgba(116,75,35,.10)"}}>
        {item.name}
      </div>
      {item.sub&&<div style={{fontSize:isTablet?11:10,fontWeight:900,color:item.subColor||C.soft,marginTop:5,
        textShadow:"0 1px 0 rgba(255,255,255,.65)"}}>{item.sub}</div>}
    </div>
  </button>;
}

function DestinationCarousel({items,index,setIndex,isWide,isTablet,onLaunch,onDragStart,onDragMove,onDragEnd}){
  const item=items[index]||items[0];
  const go=(dir)=>{
    setIndex(i=>Math.max(0,Math.min(items.length-1,i+dir)));
  };
  if(!item)return null;
  return <div data-map-carousel style={{maxWidth:isWide?900:isTablet?760:520,margin:"0 auto",padding:isWide?"12px 24px 0":isTablet?"12px 20px 0":"8px 10px 0"}}>
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:isTablet?12:7}}>
      <button className="btn" aria-label="上一個地點" disabled={index<=0} onClick={()=>go(-1)}
        style={{...bub("rgba(255,253,245,.88)",999),width:isTablet?44:36,height:isTablet?44:36,border:"none",
          fontSize:isTablet?20:17,fontWeight:950,color:C.brown,opacity:index<=0?.42:1,flexShrink:0}}>◀︎</button>
      <div data-map-carousel-viewport style={{position:"relative",flex:1,overflow:"hidden",borderRadius:isTablet?34:26,
        height:isWide?540:isTablet?470:"calc(min(72vw, 390px) * 1.18)",maxHeight:isWide?560:isTablet?500:430,
        touchAction:"pan-y",userSelect:"none",
        boxShadow:"0 12px 0 rgba(116,75,35,.12), 0 22px 44px rgba(116,75,35,.16)"}}
        onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}
        >
        <div data-map-carousel-track style={{display:"flex",height:"100%",transform:"translateX(calc(50% - "+(index*82+41)+"%))",
          transition:"transform .34s ease",alignItems:"stretch"}}>
          {items.map((dest,i)=><button key={dest.id} className="btn" data-map-carousel-card data-destination={dest.id}
            onClick={()=>onLaunch(dest.id)}
            style={{position:"relative",flex:"0 0 82%",height:"100%",margin:"0 1.8%",border:"none",borderRadius:isTablet?34:26,padding:0,
              overflow:"hidden",cursor:"pointer",background:"#EAF6C8",
              transform:i===index?"scale(1)":"scale(.94)",opacity:i===index?1:.66,transition:"transform .28s ease, opacity .28s ease"}}>
            <img src={assetSrc(dest.art)} onError={handleImgError} alt="" draggable={false}
              style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",objectPosition:dest.objectPosition||"center center",
                userSelect:"none",pointerEvents:"none"}}/>
            <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0) 55%,rgba(58,40,18,.18))",pointerEvents:"none"}}/>
            <div style={{position:"absolute",left:"50%",bottom:isTablet?22:16,transform:"translateX(-50%)",
              textAlign:"center",color:C.brown,textShadow:"0 2px 0 rgba(255,255,255,.85)"}}>
              <div style={{display:"inline-flex",alignItems:"center",gap:6,...bub("rgba(255,253,245,.88)",999),
                padding:isTablet?"9px 18px":"8px 14px",border:"none",boxShadow:"0 5px 0 rgba(116,75,35,.10)"}}>
                <span style={{fontSize:isTablet?20:17}}>{dest.emoji}</span>
                <span style={{fontSize:isTablet?17:14,fontWeight:950,whiteSpace:"nowrap"}}>{dest.name}</span>
              </div>
              <div style={{fontSize:isTablet?12:10,fontWeight:950,marginTop:6,color:dest.underConstruction?C.orange:C.brown}}>
                {dest.sub}
              </div>
            </div>
            {dest.underConstruction&&<div style={{position:"absolute",right:12,top:12,...bub("rgba(255,249,218,.92)",999),
              border:"none",padding:"6px 10px",fontSize:11,fontWeight:950,color:C.brown}}>🚧 準備中</div>}
          </button>)}
        </div>
      </div>
      <button className="btn" aria-label="下一個地點" disabled={index>=items.length-1} onClick={()=>go(1)}
        style={{...bub("rgba(255,253,245,.88)",999),width:isTablet?44:36,height:isTablet?44:36,border:"none",
          fontSize:isTablet?20:17,fontWeight:950,color:C.brown,opacity:index>=items.length-1?.42:1,flexShrink:0}}>▶︎</button>
    </div>
    <div data-map-carousel-dots style={{display:"flex",justifyContent:"center",gap:7,marginTop:12}}>
      {items.map((d,i)=><button key={d.id} className="btn" aria-label={d.name} onClick={()=>setIndex(i)}
        style={{width:i===index?22:8,height:8,borderRadius:999,border:"none",padding:0,
          background:i===index?C.orange:"rgba(116,75,35,.22)"}}/>)}
    </div>
  </div>;
}

const WORLD_DESTINATIONS=[
  {id:"forest",label:"神秘森林",icon:"🌲",x:72,y:11,width:25,height:13,status:"active",action:"forest",shortAction:"出發探險"},
  {id:"park",label:"學校公園",icon:"🏫",x:21,y:32,width:31,height:14,status:"active",action:"park",shortAction:"一起出去玩"},
  {id:"home",label:"我的家",icon:"🏠",x:50,y:50,width:29,height:13,status:"active",action:"home",shortAction:"回家看看"},
  {id:"supply",label:"補給屋",icon:"🍎",x:16,y:70,width:20,height:11,status:"active",action:"supply",shortAction:"進去看看"},
  {id:"style",label:"造型屋",icon:"👕",x:42,y:67,width:21,height:13,status:"active",action:"style",shortAction:"進去看看"},
  {id:"wishHouse",label:"願望屋",icon:"⭐",x:62,y:67,width:21,height:13,status:"active",action:"wishHouse",shortAction:"前往願望屋"},
  {id:"gacha",label:"扭蛋商店",icon:"🎁",x:84,y:70,width:17,height:12,status:"locked",action:"gacha",shortAction:"準備中"},
];

const MAP_AVATAR_POSITIONS={
  home:{x:50,y:47},
  park:{x:29,y:39},
  forest:{x:67,y:18},
  supply:{x:22,y:77},
  style:{x:44,y:77},
  wishHouse:{x:62,y:77},
  shop:{x:22,y:77},
};

function WorldMapExplorer({destinations,onLaunch,currentMapLocation,selectedDestinationId,profile,equipped,petType,lv,currentGrowth,hunger,mood,isNight,neglect,isWide,isTablet,worldTimePhase}){
  const scrollerRef=useRef(null);
  const avatarPos=MAP_AVATAR_POSITIONS[currentMapLocation]||MAP_AVATAR_POSITIONS.home;
  const selectedDest=destinations.find(d=>d.id===selectedDestinationId)||destinations[0];
  const mapTone={
    morning:"linear-gradient(180deg,rgba(255,246,202,.18),rgba(255,255,255,.06) 55%,rgba(255,236,180,.10))",
    day:"linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,251,225,.08))",
    evening:"linear-gradient(180deg,rgba(255,174,92,.20),rgba(255,210,128,.12) 58%,rgba(80,70,140,.08))",
    night:"linear-gradient(180deg,rgba(12,28,74,.36),rgba(28,42,94,.26) 58%,rgba(16,30,72,.22))"
  }[worldTimePhase||"day"];
  const previewCopy={
    forest:"帶著鑰匙去探險吧！",
    park:"和寵物一起出去玩！",
    supply:"看看今天有什麼好東西。",
    style:"幫主人和寵物換個造型。",
    wishHouse:"把努力慢慢存成自己的願望。",
    home:"回家"
  };
  useEffect(()=>{
    const el=scrollerRef.current;
    if(!el)return;
    const timer=setTimeout(()=>{
      const target=Math.max(0,el.scrollHeight*(avatarPos.y/100)-el.clientHeight*.48);
      el.scrollTo({top:target,behavior:"auto"});
    },80);
    return()=>clearTimeout(timer);
  },[avatarPos.y]);
  const mapWidth=isWide?720:isTablet?660:"min(100%, 430px)";
  return <div data-world-map-page style={{maxWidth:isWide?880:isTablet?760:480,margin:"0 auto",padding:isWide?"10px 22px 0":isTablet?"10px 18px 0":"6px 8px 0"}}>
    <div ref={scrollerRef} data-world-map-scroll style={{height:isWide?"calc(100vh - 158px)":isTablet?"calc(100vh - 154px)":"calc(100vh - 142px)",
      minHeight:isTablet?620:520,maxHeight:isWide?920:"none",overflowY:"auto",overscrollBehavior:"contain",
      WebkitOverflowScrolling:"touch",borderRadius:isTablet?30:24,boxShadow:"0 10px 0 rgba(116,75,35,.10), 0 20px 44px rgba(116,75,35,.16)",
      border:"3px solid rgba(255,255,255,.78)",background:"#CDEFA8",scrollbarWidth:"thin"}}>
      <div data-world-map-art-stage style={{position:"relative",width:mapWidth,margin:"0 auto"}}>
        <img data-world-map-art src={assetSrc(IMG.map_world)} onError={handleImgError} alt="寵物習慣王國地圖" draggable={false}
          style={{display:"block",width:"100%",height:"auto",userSelect:"none",pointerEvents:"none"}}/>
        <div data-world-map-time-overlay={worldTimePhase||"day"} style={{position:"absolute",inset:0,pointerEvents:"none",zIndex:2,
          background:mapTone,mixBlendMode:(worldTimePhase||"day")==="night"?"multiply":"normal"}}/>
        {destinations.map(dest=>{
          const locked=dest.status!=="active";
          const selected=selectedDestinationId===dest.id;
          return <div key={dest.id} className="btn" data-world-map-hotspot={dest.id} aria-label={dest.label} role="button" tabIndex={0}
            onClick={()=>selected&&!locked?onLaunch(dest):onLaunch({...dest,previewOnly:true})}
            onKeyDown={(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();selected&&!locked?onLaunch(dest):onLaunch({...dest,previewOnly:true});}}}
            style={{position:"absolute",left:(dest.x-dest.width/2)+"%",top:(dest.y-dest.height/2)+"%",width:dest.width+"%",height:dest.height+"%",
              minWidth:44,minHeight:44,border:"none",background:"transparent",padding:0,cursor:"pointer",zIndex:9,touchAction:"manipulation"}}>
            <span style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",
              width:isTablet?28:22,height:isTablet?28:22,borderRadius:999,display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:isTablet?15:12,background:locked?"rgba(255,248,218,.46)":"rgba(255,253,245,.52)",
              color:C.brown,boxShadow:"0 0 0 2px rgba(255,255,255,.45),0 0 14px rgba(255,213,90,.42)",
              opacity:selected?1:.72,animation:locked?"none":"mapPulse 3.2s ease-in-out infinite"}}>
              {dest.icon}
            </span>
            {selected&&<span data-world-map-destination-callout style={{position:"absolute",left:"50%",top:dest.id==="style"||dest.id==="wishHouse"?"auto":"calc(50% + 22px)",bottom:dest.id==="style"||dest.id==="wishHouse"?"calc(50% + 30px)":"auto",transform:"translateX(-50%)",
              ...bub("rgba(255,253,245,.92)",18),border:"none",
              padding:isTablet?"7px 12px":"6px 10px",fontSize:isTablet?12:10,fontWeight:950,color:C.brown,
              whiteSpace:"nowrap",boxShadow:"0 5px 14px rgba(116,75,35,.16)",lineHeight:1.35}}>
              {dest.icon} {dest.label}<br/><span style={{fontSize:isTablet?10:9,color:locked?C.soft:C.orange}}>{locked?"這裡正在準備中 🌱":previewCopy[dest.id]||dest.shortAction}</span>
            </span>}
          </div>;
        })}
        <div data-world-map-avatar-overlay style={{position:"absolute",left:avatarPos.x+"%",top:avatarPos.y+"%",transform:"translate(-50%,-50%)",
          zIndex:8,pointerEvents:"none",display:"flex",alignItems:"flex-end",gap:isTablet?8:4,filter:"drop-shadow(0 5px 3px rgba(70,45,20,.18))"}}>
          <OwnerImg gender={(profile&&profile.gender)||"girl"} outfitId={equipped&&equipped.outfit} size={isTablet?.68:.50}/>
          <PetView petType={petType} level={lv&&lv.lv} hat={equipped&&equipped.hat} neck={equipped&&equipped.neck}
            back={equipped&&equipped.back} body={equipped&&equipped.body} floating={equipped&&equipped.floating} acc={equipped&&equipped.acc}
            growthStage={currentGrowth&&currentGrowth.stage} hunger={hunger} mood={mood} isNight={isNight} sleeping={neglect&&neglect.sleeping}
            size={isTablet?.48:.36}/>
        </div>
        {false&&selectedDest&&selectedDest.status==="active"&&<div data-world-map-destination-preview />}
      </div>
    </div>
  </div>;
}

const PET_ACCESSORY_ANCHORS={
  dog:{
    hat:{x:43,y:18,width:41,rotation:-7,zIndex:6},
    neck:{x:45,y:58,width:29,rotation:-2,zIndex:7},
    back:{x:61,y:54,width:42,rotation:5,zIndex:3},
    floating:{x:50,y:-6,width:44,rotation:0,zIndex:8}
  },
  cat:{
    hat:{x:48,y:17,width:42,rotation:-2,zIndex:6},
    neck:{x:48,y:57,width:30,rotation:0,zIndex:7},
    back:{x:62,y:57,width:40,rotation:4,zIndex:3},
    floating:{x:50,y:-6,width:44,rotation:0,zIndex:8}
  },
  fox:{
    hat:{x:47,y:16,width:40,rotation:-4,zIndex:6},
    neck:{x:47,y:57,width:28,rotation:0,zIndex:7},
    back:{x:63,y:57,width:42,rotation:5,zIndex:3},
    floating:{x:50,y:-5,width:44,rotation:0,zIndex:8}
  },
  horse:{
    hat:{x:48,y:16,width:39,rotation:4,zIndex:6},
    neck:{x:49,y:55,width:27,rotation:0,zIndex:7},
    back:{x:64,y:56,width:42,rotation:5,zIndex:3},
    floating:{x:50,y:-5,width:43,rotation:0,zIndex:8}
  },
  chick:{hat:{x:50,y:12,width:50,rotation:0,zIndex:4},neck:{x:50,y:60,width:40,rotation:0,zIndex:6},back:{x:39,y:56,width:40,rotation:0,zIndex:3},body:{x:50,y:77,width:48,rotation:0,zIndex:5}},
  frog:{hat:{x:50,y:10,width:52,rotation:0,zIndex:4},neck:{x:50,y:60,width:40,rotation:0,zIndex:6},back:{x:38,y:55,width:40,rotation:0,zIndex:3},body:{x:50,y:76,width:48,rotation:0,zIndex:5}},
  capy:{hat:{x:50,y:13,width:52,rotation:0,zIndex:4},neck:{x:50,y:60,width:42,rotation:0,zIndex:6},back:{x:38,y:55,width:42,rotation:0,zIndex:3},body:{x:50,y:76,width:50,rotation:0,zIndex:5}},
};

function OwnerImg({gender,outfitId,size,style}){
  const s=size||1;
  /* Updated by Claude on 2026/06/24
     Reason: hook up the whole-outfit PNG system. When outfitId is equipped,
     look for an asset named owner_<gender>_<outfitId> (e.g. owner_girl_school_g).
     Falls back to the base "normal" sprite whenever that key doesn't exist yet —
     this is the expected state today since no outfit PNGs have been produced.
     Once real art lands under those key names, it appears automatically with
     zero further code changes. */
  const base=gender==="boy"?"owner_boy":"owner_girl";
  const outfitKey=outfitId?base+"_"+outfitId:null;
  const src=(outfitKey&&IMG[outfitKey])||IMG[base+"_normal"];
  const visualScale=outfitId&&String(outfitId).indexOf("forest_explorer")>=0?1.34:1;
  return <img src={assetSrc(src)} onError={handleImgError} draggable={false} alt="" style={{width:100*s*visualScale,height:150*s*visualScale,
    objectFit:"contain",objectPosition:"bottom center",display:"block",
    userSelect:"none",pointerEvents:"none",...style}}/>;
}

/* How much lower the head is than in the normal pose, in percent, for each
   growth stage [juvenile, growing, teen]. Measured from the pet art. */
const PET_HEAD_DROP={
  cat:{happy:[12,13,14],lonely:[29,31,32]},
  fox:{lonely:[22,23,23]},
  horse:{lonely:[20,23,26]}
};
function PetImg({petType,mood,hunger,running,eating,isNight,sleeping,size,style,hat,neck,back,body,floating,acc,growthStage}){
  const t=petType||"horse";
  const m=mood==null?4:mood;
  /* Updated by Claude on 2026/06/23
     Reason: state priority, matching the asset set's 4 emotional states:
     1) sleeping (neglect.sleeping — player was away 3+ days, pet dozed off waiting)
        is the strongest, most deliberate signal in the existing game logic, so it
        wins over everything else -> Sleep art.
     2) mood<=1 (today's habits/interaction are low) -> Lonely art (sad/sulky face,
        distinct from "sleeping" -- this is "needs attention today", not "away for
        days").
     3) isNight && not actively playing -> ambient Sleep art, so the pet looks
        sleepy in the evening even without the multi-day neglect trigger.
     4) mood>=4 -> Happy art. Otherwise -> Normal art (the default/idle look). */
  let state="normal";
  if(sleeping)state="sleep";
  else if(m<=1)state="lonely";
  else if(isNight&&!running&&!eating)state="sleep";
  else if(m>=4)state="happy";
  const growth=getPetGrowthStage(growthStage);
  const key=t+"_"+state;
  const stageKey=t+"_"+growth.stage+"_"+state;
  const src=IMG[stageKey]||IMG[key]||IMG[t+"_normal"]||IMG.horse_normal;
  const s=(size||1)*(growth.displayScale||1);
  const hatItem=OUTFITS.find(i=>i.id===hat),
    neckItem=OUTFITS.find(i=>i.id===neck||i.id===acc),
    backItem=OUTFITS.find(i=>i.id===back),
    bodyItem=OUTFITS.find(i=>i.id===body),
    floatingItem=OUTFITS.find(i=>i.id===floating);
  const anchors=PET_ACCESSORY_ANCHORS[t]||PET_ACCESSORY_ANCHORS.dog;
  const showAccessories=!sleeping&&state!=="sleep";
  const drawAccessory=(item,kind)=>{
    if(!item)return null;
    const raw=anchors[kind]||anchors.hat;
    const a={...raw,
      y:(raw.y||0)+(kind==="back"?(growth.bodyY||0):(growth.stage==="teen"?-1:growth.stage==="growing" ? -.5:0)),
      width:(raw.width||raw.w||42)*(growth.anchorScale||1)
    };
    const fit=item.fit&&item.fit[t];
    if(fit){
      const drop=((PET_HEAD_DROP[t]||{})[state]||[0,0,0])[["juvenile","growing","teen"].indexOf(growth.stage)]||0;
      a.x=(a.x||0)+fit[0];a.y+=(growth.stage==="juvenile"?fit[2]:fit[1])+drop;
    }
    const baseW=160*s;
    return <div style={{position:"absolute",left:a.x+"%",top:a.y+"%",transform:"translate(-50%,-50%) rotate("+((a.rotation!=null?a.rotation:a.rot)||0)+"deg)",zIndex:a.zIndex||5,
      pointerEvents:"none",filter:"drop-shadow(0 3px 1px rgba(80,50,20,.10))",animation:kind==="floating"?"balloonFloat 3.4s ease-in-out infinite":undefined}}>
      <PetAccessoryArt item={item} size={baseW*((a.width||a.w||42)/100)}/>
    </div>;
  };
  return <div style={{display:"inline-block",position:"relative",animation:running?"none":"float 3s ease-in-out infinite"}}>
    <img src={assetSrc(src)} onError={handleImgError} draggable={false} alt="" style={{width:160*s,height:150*s,
      objectFit:"contain",objectPosition:"bottom center",display:"block",
      userSelect:"none",pointerEvents:"none",...style}}/>
    {showAccessories&&drawAccessory(hatItem,"hat")}
    {showAccessories&&drawAccessory(backItem,"back")}
    {showAccessories&&drawAccessory(neckItem,"neck")}
    {showAccessories&&drawAccessory(floatingItem,"floating")}
    {false&&showAccessories&&drawAccessory(bodyItem,"body")}
    {DEVELOPER_MODE&&showAccessories&&["hat","neck","back","floating"].map(kind=>{
      const a=anchors[kind];if(!a)return null;
      return <span key={kind} data-accessory-anchor-debug={kind} title={kind}
        style={{position:"absolute",left:a.x+"%",top:a.y+"%",transform:"translate(-50%,-50%)",
          width:8,height:8,borderRadius:999,background:kind==="hat"?"#FF6F9F":kind==="neck"?"#65C86E":kind==="back"?"#6EA8FF":"#FFD35A",
          zIndex:30,boxShadow:"0 0 0 2px #fff",pointerEvents:"none"}}/>;
    })}
  </div>;
}

function PetView(props){
  const t=props.petType||"horse";
  /* Updated by Claude on 2026/06/23
     Reason: The 4 real pets (horse/cat/dog/fox) now render the real hand-drawn PNG
     art via PetImg instead of the SVG-drawn CutePet placeholder. chick/frog/capy
     dispatch is KEPT here (SVG fallback) so any existing save with one of those
     legacy petTypes still renders correctly instead of crashing/showing nothing —
     these legacy players get swept into the forced reselection flow
     (petUpdate20260623) on next load and will pick one of the 4 new pets, after
     which this fallback path won't be hit again for them. Do not remove until
     confident no legacy saves remain. */
  if(t==="horse"||t==="cat"||t==="dog"||t==="fox") return <PetImg {...props}/>;
  if(t==="chick") return <CutePet kind="chick" {...props}/>;
  if(t==="frog") return <CutePet kind="frog" {...props}/>;
  if(t==="capy") return <CutePet kind="capy" {...props}/>;
  return <PetImg {...props}/>;
}

/* ═══════════════ LITTLE OWNER ═══════════════ */
function KidView({gender,skin,top,bottom,shoes,hat,acc,size}){
  const s=size||1;
  const skinColor=skin||"#F2C7A5";
  const shirt=KID_ITEMS.find(i=>i.id===top);
  const bottomItem=KID_ITEMS.find(i=>i.id===bottom);
  const shoeItem=KID_ITEMS.find(i=>i.id===shoes);
  const shirtColor=shirt?shirt.color:"#FFFDF8";
  const shirtAccent=shirt?shirt.accent:"#DDD5C9";
  const bottomColor=bottomItem?bottomItem.color:"#F7F4EC";
  const bottomAccent=bottomItem?bottomItem.accent:"#DDD5C8";
  const shoeColor=shoeItem?shoeItem.color:"#FFFDF7";
  const shoeAccent=shoeItem?shoeItem.accent:"#D9CEC1";
  const wearPants=!bottomItem||bottomItem.pants;
  const O="#73503F",H="#5B3825",HI="#8A5B43";
  return(
    <div style={{width:100*s,height:150*s,display:"inline-block"}}>
      <svg width={100*s} height={150*s} viewBox="0 0 100 150" style={{overflow:"visible"}}>
        <ellipse cx="50" cy="145" rx="31" ry="4.5" fill="#54351F" opacity=".1"/>

        {/* 女生長髮後層與背包 */}
        {gender!=="boy"&&<path d="M20 44 Q16 15 49 11 Q84 14 81 48 L79 108 Q72 120 64 111 L61 67 H39 L36 111 Q27 121 20 108Z" fill={H} opacity=".96"/>}
        {acc==="ka1"&&<path d="M28 82 Q12 84 14 116 L31 118 L36 87Z" fill="#E75C55" stroke="#9E3936" strokeWidth="2.2"/>}

        {/* 圓潤下身模板 */}
        <rect x="31" y="106" width="18" height="31" rx="7" fill={wearPants?bottomColor:skinColor} stroke={wearPants?bottomAccent:O} strokeWidth="1.5"/>
        <rect x="51" y="106" width="18" height="31" rx="7" fill={wearPants?bottomColor:skinColor} stroke={wearPants?bottomAccent:O} strokeWidth="1.5"/>
        {wearPants&&<path d="M50 108V132" stroke={bottomAccent} strokeWidth="1.2" opacity=".48"/>}
        {bottomItem&&bottomItem.plaid&&<><path d="M31 117H69 M31 127H69" stroke="#FFF8E8" strokeWidth="1.25" opacity=".62"/><path d="M40 107V136 M60 107V136" stroke={bottomAccent} strokeWidth="1" opacity=".48"/></>}
        {bottomItem&&bottomItem.skirt&&<><path d="M30 104 Q50 99 70 104 L75 126 Q50 133 25 126Z" fill={bottomColor} stroke={bottomAccent} strokeWidth="1.8"/>
          <path d="M36 104L34 127 M44 102L44 130 M56 102L56 130 M64 104L67 127" stroke={bottomAccent} strokeWidth="1.05" opacity=".45"/>
          {bottomItem.plaid&&<path d="M28 113H72 M26 121H74" stroke="#FFF8E8" strokeWidth="1.35" opacity=".7"/>}</>}

        {/* 襪子與大鞋 */}
        <rect x="31" y="127" width="18" height="10" rx="4" fill="#FFF9F1"/><rect x="51" y="127" width="18" height="10" rx="4" fill="#FFF9F1"/>
        <ellipse cx="38.5" cy="138" rx="16" ry="8.5" fill={shoeColor} stroke={O} strokeWidth="1.8"/>
        <ellipse cx="61.5" cy="138" rx="16" ry="8.5" fill={shoeColor} stroke={O} strokeWidth="1.8"/>
        <path d="M23 138H52 M48 138H77" stroke={shoeAccent} strokeWidth="1.5" opacity=".72"/>
        {shoes==="ks1"?<path d="M29 134H47 M53 134H71" stroke="#A88469" strokeWidth="2.4"/>:
          shoes==="ks3"?<><ellipse cx="38" cy="135" rx="7" ry="3" fill="#FFF2F5"/><ellipse cx="62" cy="135" rx="7" ry="3" fill="#FFF2F5"/></>:
          <><path d="M31 132L45 138 M55 132L69 138" stroke={shoeAccent} strokeWidth="1.2" opacity=".62"/><path d="M34 136H45 M55 136H66" stroke={shoeAccent} strokeWidth="1"/></>}

        {/* 有厚度的共用手臂與肩膀 */}
        <path d="M35 81 Q26 85 27 101" fill="none" stroke={O} strokeWidth="14" strokeLinecap="round"/>
        <path d="M65 81 Q74 85 73 101" fill="none" stroke={O} strokeWidth="14" strokeLinecap="round"/>
        <path d="M35 81 Q27 86 28 100" fill="none" stroke={skinColor} strokeWidth="10.5" strokeLinecap="round"/>
        <path d="M65 81 Q73 86 72 100" fill="none" stroke={skinColor} strokeWidth="10.5" strokeLinecap="round"/>
        <circle cx="28" cy="103" r="6.3" fill={skinColor} stroke={O} strokeWidth="1.4"/><circle cx="72" cy="103" r="6.3" fill={skinColor} stroke={O} strokeWidth="1.4"/>

        {/* 上衣與短袖 */}
        <path d="M33 78 Q50 69 67 78 Q70 87 66 108 Q50 114 34 108 Q30 87 33 78Z" fill={shirtColor} stroke={O} strokeWidth="1.8"/>
        <path d="M34 80 Q29 81 27 89" fill="none" stroke={O} strokeWidth="11" strokeLinecap="round"/>
        <path d="M66 80 Q71 81 73 89" fill="none" stroke={O} strokeWidth="11" strokeLinecap="round"/>
        <path d="M34 80 Q29 82 28 89" fill="none" stroke={shirtColor} strokeWidth="7.5" strokeLinecap="round"/>
        <path d="M66 80 Q71 82 72 89" fill="none" stroke={shirtColor} strokeWidth="7.5" strokeLinecap="round"/>
        <path d="M38 77 Q50 85 62 77" fill="none" stroke={shirtAccent} strokeWidth="2"/>
        <path d="M36 105 Q50 110 64 105" fill="none" stroke={shirtAccent} strokeWidth="1.1" opacity=".58"/>
        {top==="kt1"&&<><path d="M34 87H66" stroke="#fff" strokeWidth="3.8"/><path d="M34 98H66" stroke="#fff" strokeWidth="3.8"/></>}
        {top==="kt2"&&<text x="50" y="102" fontSize="21" textAnchor="middle">🌸</text>}
        {top==="kt3"&&<text x="50" y="102" fontSize="22" textAnchor="middle">🦖</text>}
        {top==="kt4"&&<><path d="M27 78 Q50 68 73 78 L78 118 Q50 127 22 118Z" fill="#8C78D8" stroke="#604BA6" strokeWidth="1.8"/><text x="50" y="104" fontSize="21" textAnchor="middle">⭐</text></>}
        {top==="kt5"&&<><path d="M36 78 L42 74 H58 L64 78 L63 107 Q50 112 37 107Z" fill="#303B59"/>
          <path d="M40 76 L50 87 L60 76" fill="#F7F2E8"/><path d="M47 84 H53 L54 100 L50 104 L46 100Z" fill="#B33C45"/>
          <path d="M38 91H62 M38 103H62" stroke="#F0D39A" strokeWidth="1.2" opacity=".72"/></>}
        {top==="kt10"&&<><path d="M38 76 Q50 86 62 76" fill="#FFF9EC" stroke="#D8B88A" strokeWidth="1"/>
          <path d="M50 83V108" stroke="#E8D6B7" strokeWidth="1.5"/>
          {[90,97,104].map(y=><circle key={y} cx="53" cy={y} r="1.2" fill="#D8B88A"/>)}
          <path d="M43 84 Q50 89 57 84" fill="none" stroke="#D8B88A" strokeWidth="1" opacity=".65"/></>}
        {top==="kt11"&&<><path d="M37 78 L44 74 H56 L63 78 L62 106 Q50 111 38 106Z" fill="#D8B98B" stroke="#A17855" strokeWidth="1"/>
          <path d="M40 76 L50 88 L60 76" fill="#FFF8EA"/><path d="M43 92H57 M42 101H58" stroke="#FFF8EA" strokeWidth="1.6" opacity=".75"/>
          <path d="M47 84 H53 L54 99 L50 103 L46 99Z" fill="#9E4B4D" opacity=".95"/></>}
        {top==="kt12"&&<><path d="M37 77 Q50 89 63 77" fill="#FFF6E5" stroke="#E4C88D" strokeWidth="1"/>
          <circle cx="43" cy="80" r="5" fill="#FFF6E5"/><circle cx="57" cy="80" r="5" fill="#FFF6E5"/>
          <text x="50" y="103" fontSize="13" textAnchor="middle">🌼</text></>}
        {top==="kt14"&&<><path d="M37 80 Q50 75 63 80 L62 107 Q50 112 38 107Z" fill="#FFF8D7"/>
          <path d="M42 82 V108 M58 82 V108" stroke="#D19C36" strokeWidth="2.5" opacity=".8"/>
          <path d="M37 91 H63 V108 Q50 114 37 108Z" fill="#F2CD74" stroke="#D19C36" strokeWidth="1"/>
          <circle cx="44" cy="91" r="1.8" fill="#FFF8D7"/><circle cx="56" cy="91" r="1.8" fill="#FFF8D7"/></>}
        {top==="kt6"&&<><path d="M40 77 L50 86 L60 77" fill="#F5FCFF"/><path d="M50 85V107" stroke="#EAF7FF" strokeWidth="1.6"/>
          {[91,98,105].map(y=><circle key={y} cx="53" cy={y} r="1.25" fill="#4D7F9E"/>)}</>}
        {top==="kt7"&&<><path d="M33 78 Q50 70 67 78 L74 127 Q50 134 26 127Z" fill="#F7C9D5" stroke="#B8738D" strokeWidth="1.8"/>
          <path d="M40 76 Q50 87 60 76" fill="#FFF5D6"/><path d="M29 110H71" stroke="#FFF5D6" strokeWidth="1.8"/>
          <text x="50" y="110" fontSize="14" textAnchor="middle">🌼</text></>}
        {top==="kt13"&&<><path d="M33 78 Q50 70 67 78 L74 127 Q50 134 26 127Z" fill="#F2A9B8" stroke="#B66E81" strokeWidth="1.8"/>
          <path d="M40 76 Q50 87 60 76" fill="#FFF7E8"/><path d="M29 109H71" stroke="#FFF7E8" strokeWidth="1.8"/>
          <text x="43" y="108" fontSize="12" textAnchor="middle">🍓</text><text x="58" y="119" fontSize="10" textAnchor="middle">🍓</text></>}
        {(top==="kt8"||top==="kt9")&&<><path d="M39 77 L50 87 L61 77" fill={shirtAccent}/><path d="M50 86V107" stroke={shirtAccent} strokeWidth="1.6"/>
          {[91,98,105].map(y=><circle key={y} cx="53" cy={y} r="1.25" fill="#fff"/>)}<text x="40" y="101" fontSize="11">{top==="kt8"?"🌙":"⭐"}</text></>}

        {/* 圓潤臉與耳朵 */}
        <circle cx="20" cy="50" r="7" fill={skinColor} stroke={O} strokeWidth="1.4"/><circle cx="80" cy="50" r="7" fill={skinColor} stroke={O} strokeWidth="1.4"/>
        <path d="M50 14 C70 14 81 27 81 48 C81 69 69 80 50 81 C31 80 19 69 19 48 C19 27 30 14 50 14Z" fill={skinColor} stroke={O} strokeWidth="1.8"/>
        <ellipse cx="39" cy="31" rx="13" ry="7" fill="#fff" opacity=".16" transform="rotate(-18 39 31)"/>

        {/* 男女共用臉，只有髮型不同 */}
        {gender==="boy"
          ?<><path d="M19 45 Q17 17 47 12 Q75 12 82 40 Q73 33 67 29 Q61 37 52 28 Q44 38 35 29 Q29 39 19 45Z" fill={H} stroke={O} strokeWidth="1.8"/>
            <path d="M28 27 Q45 16 65 24" fill="none" stroke={HI} strokeWidth="3" strokeLinecap="round" opacity=".65"/></>
          :<><path d="M19 46 Q18 17 49 11 Q82 14 81 49 Q72 39 66 29 Q59 38 50 28 Q42 39 33 29 Q28 40 19 46Z" fill={H}/>
            <path d="M29 27 Q46 16 66 25" fill="none" stroke={HI} strokeWidth="3" strokeLinecap="round" opacity=".62"/>
            {/* 側邊線已移除：避免女生臉部左右出現多餘線條 */}</>}
        <path d="M34 39 Q39 36 44 39 M56 39 Q61 36 66 39" fill="none" stroke="#855E4B" strokeWidth="1.25" strokeLinecap="round" opacity=".62"/>
        <g className="kid-eye"><circle cx="39" cy="51" r="7.2" fill="#493026"/><circle cx="61" cy="51" r="7.2" fill="#493026"/>
          <circle cx="36.8" cy="48.2" r="2.25" fill="#fff"/><circle cx="58.8" cy="48.2" r="2.25" fill="#fff"/>
          <circle cx="41.5" cy="54" r="1.15" fill="#DDA46C"/><circle cx="63.5" cy="54" r="1.15" fill="#DDA46C"/></g>
        <circle cx="50" cy="60" r="1.15" fill="#B97968" opacity=".6"/>
        <ellipse cx="29" cy="64" rx="7" ry="4" fill="#F28DA8" opacity=".25"/><ellipse cx="71" cy="64" rx="7" ry="4" fill="#F28DA8" opacity=".25"/>
        <path d="M44 65 Q50 71 56 65" fill="none" stroke="#765046" strokeWidth="2.1" strokeLinecap="round"/>

        {/* 配件與帽子 */}
        {acc==="ka2"&&<><circle cx="39" cy="51" r="10" fill="none" stroke="#6A4A35" strokeWidth="2.1"/><circle cx="61" cy="51" r="10" fill="none" stroke="#6A4A35" strokeWidth="2.1"/><path d="M49 51H51" stroke="#6A4A35" strokeWidth="2.1"/></>}
        {acc==="ka3"&&<text x="65" y="91" fontSize="14">🍀</text>}
        {hat==="kh1"&&<><path d="M25 31 Q32 13 55 15 Q74 17 78 33 Q62 29 46 30 Q34 31 25 31Z" fill="#79A6C8" stroke="#376E99" strokeWidth="1.55"/>
          <path d="M54 31 Q77 30 84 37 Q65 40 50 35Z" fill="#5E93BD" stroke="#376E99" strokeWidth="1.25"/><path d="M36 22 Q50 17 65 23" fill="none" stroke="#DDECF5" strokeWidth="1.5" opacity=".65"/></>}
        {hat==="kh2"&&<><path d="M23 31 Q38 12 63 17 Q76 20 78 34 Q58 31 40 32 Z" fill="#94AEE8" stroke="#5F75B5" strokeWidth="1.55"/>
          <path d="M58 17 Q69 8 74 18 Q68 22 60 21Z" fill="#94AEE8" stroke="#5F75B5" strokeWidth="1.35"/><circle cx="75" cy="18" r="4" fill="#FFF2A6"/>
          <text x="47" y="28" fontSize="10" textAnchor="middle">⭐</text></>}
        {hat==="kh4"&&<><ellipse cx="50" cy="31" rx="32" ry="7" fill="#E8C778" stroke="#A67C3C" strokeWidth="1.55"/>
          <path d="M29 30 Q32 11 50 10 Q68 11 71 30Z" fill="#F1D58B" stroke="#A67C3C" strokeWidth="1.55"/><path d="M31 23H69" stroke="#E98A72" strokeWidth="3.2"/></>}
        {hat==="kh3"&&<><path d="M26 30 Q37 12 61 16 Q74 18 78 31 Q58 29 44 31 Q34 33 26 30Z" fill="#D8B98B" stroke="#8D6B4D" strokeWidth="1.55"/>
          <circle cx="61" cy="19" r="3" fill="#FFF8EA"/><path d="M33 26 Q48 19 68 25" fill="none" stroke="#FFF8EA" strokeWidth="1.5" opacity=".6"/></>}
      </svg>
    </div>);
}

/* Updated by Claude on 2026/06/24
   Reason: outfitId is now wired end-to-end. equipped.outfit (set by ClosetPage's
   equip()) flows down through ActiveKid/OwnerPreview into OwnerImg, which looks
   for owner_<gender>_<outfitId> in IMG. Today that lookup always misses (no
   outfit-pack PNGs exist yet) so every call site still renders the base PNG —
   correct/expected behavior, not a bug. The old top/bottom/shoes/hat/acc props
   (paper-doll slots) are no longer read here; they belonged to the disabled
   KID_ITEMS system. KidView itself is left intact further down so
   KidItemIcon/BaseKidItemIcon (small SVG shop icons) keep working unaffected. */
function OwnerPreview({gender,outfitId,size,style}){
  return <OwnerImg gender={gender||"girl"} outfitId={outfitId} size={size} style={style}/>;
}
function ActiveKid({gender,outfitId,size}){
  return <OwnerImg gender={gender||"girl"} outfitId={outfitId} size={size}/>;
}

/* V1.2 Responsive World UI Foundation
   Shared owner + pet stage for world scenes.  Individual scenes still decide
   where the stage sits, but owner/pet scale, baseline, distance, and z-index
   now come from one place so Home and Room read as the same little family. */
function PlayerPetStage({
  profile,equipped,petType,level,hunger,mood,isNight,sleeping,dirty,
  petAction,feedItem,actionText,speech,ballVisible,ballX,
  onKidClick,onPetClick,onOwnerPointerDown,onOwnerPointerMove,onOwnerPointerUp,
  layoutMode,variant,stageStyle,ownerPosition,ownerMoveMs,petLeftOverride,growthStage
}){
  const mode=layoutMode||"compact";
  const wide=mode==="wide", medium=mode==="medium";
  const scene=variant||"home";
  const baseKid=scene==="home"?(wide?1.78:medium?1.62:1.42):(wide?1.42:medium?1.28:1.12);
  const basePet=scene==="home"?(wide?1.34:medium?1.22:1.06):(wide?1.02:medium?.94:.78);
  const kidLeft=scene==="home"?(wide?"43%":medium?"41%":"39%"):(petAction==="hug"?"39%":"29%");
  const petLeft=petLeftOverride||(scene==="home"?(wide?"59%":medium?"60%":"62%"):"55%");
  const baseBottom=scene==="home"?(wide?"7%":medium?"7%":"6%"):"9%";
  const ownerPos=ownerPosition&&Number.isFinite(ownerPosition.x)&&Number.isFinite(ownerPosition.y)?ownerPosition:null;
  return <div data-player-pet-stage={scene} style={{position:"absolute",inset:0,pointerEvents:"none",...stageStyle}}>
    <button aria-label="小主人" data-owner-ground-anchor={scene} data-owner-draggable={onOwnerPointerDown?"true":"false"} data-owner-click-neutral="true" onClick={onKidClick}
      onPointerDown={onOwnerPointerDown} onPointerMove={onOwnerPointerMove} onPointerUp={onOwnerPointerUp} onPointerCancel={onOwnerPointerUp}
      onDragStart={e=>e.preventDefault()}
      style={{position:"absolute",left:ownerPos?ownerPos.x+"%":kidLeft,bottom:ownerPos?(100-ownerPos.y)+"%":baseBottom,top:"auto",transform:"translateX(-50%)",
        zIndex:scene==="home"?6:9,background:"transparent",border:"none",boxShadow:"none",padding:0,
        pointerEvents:"auto",transition:"left "+(ownerMoveMs||580)+"ms ease, bottom "+(ownerMoveMs||580)+"ms ease",touchAction:onOwnerPointerDown?"none":"auto",
        cursor:onOwnerPointerDown?"grab":"pointer",userSelect:"none",WebkitUserSelect:"none",WebkitUserDrag:"none"}}>
      <ActiveKid gender={(profile&&profile.gender)||"girl"} outfitId={equipped&&equipped.outfit} size={baseKid}/>
      {petAction==="hug"&&scene==="room"&&<span style={{position:"absolute",top:22,right:-13,fontSize:18,animation:"spkl .8s infinite"}}>💛</span>}
    </button>
    <button aria-label={(profile&&profile.petName)||"寵物"} data-pet-interactive="true" onClick={onPetClick} onDragStart={e=>e.preventDefault()}
      style={{position:"absolute",left:petLeft,bottom:baseBottom,transform:"translateX(-50%)",
        zIndex:scene==="home"?8:10,background:"transparent",border:"none",boxShadow:"none",padding:0,
        pointerEvents:"auto",animation:scene==="home"?"float 3.1s ease-in-out infinite":undefined,
        transition:"left 2.3s ease-in-out",userSelect:"none",WebkitUserSelect:"none",WebkitUserDrag:"none"}}>
      {feedItem&&<div style={{position:"absolute",top:-28,left:"50%",transform:"translateX(-50%)",
        fontSize:22,animation:"bIn .3s",zIndex:12}}>{feedItem.emoji}</div>}
      {speech&&<div style={{...bub("rgba(255,255,255,.88)",999),position:"absolute",top:scene==="home"?-34:-37,left:"50%",transform:"translateX(-50%)",
        padding:"5px 10px",fontSize:10,fontWeight:900,color:C.brown,whiteSpace:"nowrap",zIndex:12,border:"none",
        boxShadow:"0 5px 16px rgba(80,50,20,.10)"}}>{speech}</div>}
      {actionText&&<div style={{...bub("rgba(255,255,255,.92)",14),position:"absolute",top:-42,left:"50%",transform:"translateX(-50%)",
        padding:"5px 9px",fontSize:9,fontWeight:900,color:C.brown,whiteSpace:"nowrap",zIndex:11,border:"none"}}>{actionText}</div>}
      {PET_ACTION_EMOJI[petAction]&&<span style={{position:"absolute",right:-8,top:5,fontSize:22,zIndex:12,animation:"bIn .4s"}}>{PET_ACTION_EMOJI[petAction]}</span>}
      {dirty&&<><span style={{position:"absolute",left:25,top:58,fontSize:13,zIndex:15,opacity:.72}}>🟤</span><span style={{position:"absolute",right:24,top:83,fontSize:10,zIndex:15,opacity:.65}}>🟤</span></>}
      <div className={sleeping?"pet-action-sleep":petAction&&petAction!=="idle"&&petAction!=="walk"?"pet-action-"+petAction:""}>
        <PetView petType={petType} level={level} hunger={hunger} mood={mood}
          running={petAction==="walk"} eating={!!feedItem} isNight={isNight} sleeping={sleeping}
          hat={equipped&&equipped.hat} neck={equipped&&equipped.neck} back={equipped&&equipped.back} body={equipped&&equipped.body} floating={equipped&&equipped.floating} acc={equipped&&equipped.acc}
          growthStage={growthStage} size={basePet}/>
      </div>
      {sleeping&&<span style={{position:"absolute",right:-5,top:0,fontSize:24,zIndex:15,animation:"float 1.8s infinite"}}>💤</span>}
    </button>
    {ballVisible&&<div style={{position:"absolute",left:(ballX||70)+"%",bottom:scene==="home"?"16%":"24%",
      fontSize:24,zIndex:5,transition:"left 1.5s ease-in-out",pointerEvents:"none"}}>🎾</div>}
  </div>;
}

/* 服飾商品小圖：用 SVG 呈現，讓商店/衣櫃不只顯示 emoji */
function KidItemIcon({item,size}){
  const w=size||46;
  if(!item)return <span/>;
  const c=item.color||"#FFFDF8", a=item.accent||"#D9CEC1", dark="#73503F";
  const common={stroke:dark,strokeWidth:2,strokeLinejoin:"round",strokeLinecap:"round"};
  return <svg width={w} height={w} viewBox="0 0 64 64" style={{display:"block",margin:"0 auto 4px",filter:"drop-shadow(0 3px 1px rgba(90,60,30,.10))"}}>
    {item.slot==="kidTop"&&item.dress&&<g>
      <path d="M21 18 Q32 12 43 18 L51 54 Q32 60 13 54Z" fill={c} {...common}/>
      <path d="M25 17 Q32 25 39 17" fill={a} stroke={dark} strokeWidth="1.5"/>
      <path d="M18 42 H46" stroke={a} strokeWidth="2"/>
    </g>}
    {item.slot==="kidTop"&&!item.dress&&<g>
      <path d="M19 19 Q32 12 45 19 Q50 24 51 32 L44 35 L42 55 Q32 59 22 55 L20 35 L13 32 Q14 24 19 19Z" fill={c} {...common}/>
      <path d="M25 18 Q32 27 39 18" fill={a} stroke={dark} strokeWidth="1.5"/>
      {item.id==="kt5"&&<><path d="M22 22 L32 34 L42 22 L43 53 Q32 58 21 53Z" fill="#303B59" stroke={dark} strokeWidth="1.7"/><path d="M29 31 H35 L36 44 L32 49 L28 44Z" fill="#B33C45"/></>}
      {item.id==="kt10"&&<><path d="M24 18 Q32 27 40 18" fill="#FFF7E8" stroke="#D8B88A" strokeWidth="1.2"/><path d="M32 27V54" stroke="#E8D6B7" strokeWidth="1.4"/><circle cx="35" cy="35" r="1.2" fill="#D8B88A"/><circle cx="35" cy="43" r="1.2" fill="#D8B88A"/></>}
      {item.id==="kt11"&&<><path d="M22 22 L32 34 L42 22 L43 53 Q32 58 21 53Z" fill="#D8B98B" stroke="#A17855" strokeWidth="1.5"/><path d="M25 20 L32 31 L39 20" fill="#FFF8EA"/><path d="M28 38H36 M27 47H37" stroke="#FFF8EA" strokeWidth="1.6"/></>}
      {item.id==="kt12"&&<><circle cx="26" cy="22" r="5" fill="#FFF6E5"/><circle cx="38" cy="22" r="5" fill="#FFF6E5"/><text x="32" y="45" fontSize="12" textAnchor="middle">🌼</text></>}
      {item.id==="kt14"&&<><path d="M24 25V55 M40 25V55" stroke="#D19C36" strokeWidth="2.5"/><path d="M21 35H43V55 Q32 60 21 55Z" fill="#F2CD74" stroke="#D19C36" strokeWidth="1.4"/></>}
      {item.id==="kt1"&&<><path d="M20 32 H44" stroke="#fff" strokeWidth="3"/><path d="M21 43 H43" stroke="#fff" strokeWidth="3"/></>}
      {item.id==="kt2"&&<text x="32" y="44" fontSize="16" textAnchor="middle">🌸</text>}
      {item.id==="kt3"&&<text x="32" y="44" fontSize="16" textAnchor="middle">🦖</text>}
      {item.id==="kt4"&&<text x="32" y="45" fontSize="17" textAnchor="middle">⭐</text>}
      {item.id==="kt13"&&<><text x="25" y="45" fontSize="10">🍓</text><text x="38" y="52" fontSize="9">🍓</text></>}
      {item.pajama&&<text x="25" y="45" fontSize="12">{item.id==="kt8"?"🌙":"⭐"}</text>}
    </g>}
    {item.slot==="kidBottom"&&item.skirt&&<g>
      <path d="M17 17 H47 L53 53 Q32 60 11 53Z" fill={c} {...common}/>
      <path d="M23 18 V54 M32 18 V57 M41 18 V54" stroke={a} strokeWidth="1.5" opacity=".65"/>
      {item.plaid&&<><path d="M16 31 H49 M14 43 H51" stroke="#FFF8E8" strokeWidth="2" opacity=".72"/><path d="M27 17 V56 M38 17 V56" stroke={a} strokeWidth="1.2" opacity=".55"/></>}
    </g>}
    {item.slot==="kidBottom"&&!item.skirt&&<g>
      <path d="M18 13 H46 L43 55 H33 L32 27 L31 55 H21Z" fill={c} {...common}/>
      <path d="M32 14 V28" stroke={a} strokeWidth="1.5"/>
      {item.plaid&&<><path d="M18 26 H45 M17 39 H44" stroke="#FFF8E8" strokeWidth="2" opacity=".72"/><path d="M26 14 V55 M38 14 V55" stroke={a} strokeWidth="1.2" opacity=".55"/></>}
    </g>}
    {item.slot==="kidShoes"&&<g>
      <ellipse cx="23" cy="39" rx="16" ry="9" fill={c} {...common}/><ellipse cx="43" cy="39" rx="16" ry="9" fill={c} {...common}/>
      <path d="M11 40 H35 M31 40 H55" stroke={a} strokeWidth="2" opacity=".75"/>
      <path d="M18 34 L28 39 M38 34 L48 39" stroke={a} strokeWidth="1.4"/>
    </g>}
    {item.slot==="kidHat"&&<g>
      {item.id==="kh2"?<><path d="M15 34 Q28 15 48 20 Q55 22 56 35 Q42 32 27 34Z" fill={c} {...common}/><path d="M45 20 Q54 10 58 21" fill={c} {...common}/><circle cx="59" cy="21" r="4" fill={a}/><text x="31" y="33" fontSize="10" textAnchor="middle">⭐</text></>:
      item.id==="kh3"?<><path d="M14 35 Q25 17 44 19 Q54 20 58 34 Q43 32 30 34 Q20 36 14 35Z" fill={c} {...common}/><circle cx="44" cy="22" r="2.8" fill={a}/></>:
      <><ellipse cx="32" cy="36" rx="22" ry="7" fill={c||"#F1D58B"} {...common}/><path d="M18 35 Q21 15 32 14 Q43 15 46 35Z" fill={c||"#F1D58B"} {...common}/>{item.id==="kh4"&&<path d="M20 29H44" stroke={a} strokeWidth="3"/>}</>}
    </g>}
    {item.slot==="kidAcc"&&<g>
      <circle cx="32" cy="32" r="22" fill="#FFF8E8" stroke={dark} strokeWidth="2" opacity=".95"/>
      <text x="32" y="40" fontSize="24" textAnchor="middle">{item.emoji}</text>
    </g>}
  </svg>;
}

function BaseKidItemIcon({slot,size}){
  if(slot==="kidTop")return <KidItemIcon item={{slot:"kidTop",id:"base-white-top",color:"#FFFDF8",accent:"#DDD5C9"}} size={size}/>;
  if(slot==="kidBottom")return <KidItemIcon item={{slot:"kidBottom",id:"base-white-bottom",color:"#F7F4EC",accent:"#DDD5C8",pants:true}} size={size}/>;
  if(slot==="kidShoes")return <KidItemIcon item={{slot:"kidShoes",id:"base-sneakers",color:"#FFFDF7",accent:"#D9CEC1"}} size={size}/>;
  if(slot==="kidHat")return <svg width={size||44} height={size||44} viewBox="0 0 64 64" style={{display:"block",margin:"0 auto 4px"}}><circle cx="32" cy="32" r="22" fill="#FFF8E8" stroke="#73503F" strokeWidth="2" opacity=".95"/><text x="32" y="40" fontSize="24" textAnchor="middle">💇</text></svg>;
  return <svg width={size||44} height={size||44} viewBox="0 0 64 64" style={{display:"block",margin:"0 auto 4px"}}><circle cx="32" cy="32" r="22" fill="#FFF8E8" stroke="#73503F" strokeWidth="2" opacity=".95"/><text x="32" y="40" fontSize="24" textAnchor="middle">✨</text></svg>;
}

/* ═══════════════ AUDIO SYSTEM ═══════════════ */
function createAudio(){
  let ctx=null,musicNodes=[],musicTimers=[],musicOn=true,musicStarted=false,sfxOn=true;
  const getCtx=()=>{
    if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
    return ctx;
  };
  const clearMusic=()=>{
    musicTimers.forEach(t=>clearTimeout(t));musicTimers=[];
    musicNodes.forEach(n=>{try{n.stop();}catch(e){}});musicNodes=[];
    musicStarted=false;
  };
  const beep=(freq,dur,vol,type)=>{
    if(!sfxOn)return;
    try{
      const c=getCtx(),o=c.createOscillator(),g=c.createGain();
      o.connect(g);g.connect(c.destination);
      o.type=type||"sine";o.frequency.setValueAtTime(freq,c.currentTime);
      g.gain.setValueAtTime(vol||0.3,c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+dur);
      o.start(c.currentTime);o.stop(c.currentTime+dur);
    }catch(e){}
  };
  const playChord=(freqs,dur,vol)=>{freqs.forEach(f=>beep(f,dur,vol||0.15));};
  return{
    tap:()=>{beep(640,.045,.07,"triangle");setTimeout(()=>beep(860,.055,.055,"sine"),45);},
    click:()=>{beep(640,.045,.07,"triangle");},
    check:()=>{beep(523,.1,.3);setTimeout(()=>beep(659,.1,.3),80);setTimeout(()=>beep(784,.15,.35),160);},
    approve:()=>{playChord([523,659,784],.4,.2);setTimeout(()=>playChord([659,784,1047],.5,.18),200);},
    feed:()=>{beep(392,.08,.2,"triangle");setTimeout(()=>beep(440,.08,.2,"triangle"),120);setTimeout(()=>beep(392,.08,.2,"triangle"),240);},
    pat:()=>{beep(880,.08,.15,"sine");setTimeout(()=>beep(1047,.08,.15),60);setTimeout(()=>beep(1319,.12,.15),120);},
    achieve:()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>beep(f,.2,.25),i*100));setTimeout(()=>playChord([659,784,1047],.6,.2),450);},
    login:()=>{beep(528,.15,.2,"sine");setTimeout(()=>beep(660,.15,.2),150);setTimeout(()=>beep(792,.2,.2),300);},
    weekend:()=>{playChord([523,659],.15,.2);setTimeout(()=>playChord([659,784],.15,.2),200);setTimeout(()=>playChord([784,1047],.3,.2),400);},
    clean:()=>{beep(300,.05,.15,"sawtooth");setTimeout(()=>beep(600,.1,.15,"sine"),80);setTimeout(()=>beep(900,.15,.15,"sine"),160);},
    buy:()=>{beep(440,.08,.2);setTimeout(()=>beep(550,.08,.2),100);setTimeout(()=>beep(660,.12,.2),200);},
    bath:()=>{beep(400,.06,.15,"triangle");setTimeout(()=>beep(500,.06,.15,"triangle"),80);setTimeout(()=>beep(450,.06,.15,"triangle"),160);setTimeout(()=>beep(520,.1,.15,"triangle"),240);},
    flower:()=>{beep(659,.1,.2,"sine");setTimeout(()=>beep(784,.1,.2),100);setTimeout(()=>beep(1047,.15,.2),200);},
    ball:()=>{beep(300,.05,.2,"triangle");setTimeout(()=>beep(200,.1,.15,"triangle"),100);},
    startMusic:(onOff)=>{
      musicOn=onOff;
      if(!onOff){clearMusic();return;}
      if(musicStarted)return;
      clearMusic();musicStarted=true;
      try{
        const c=getCtx();
        const pNote=(freq,st,dur,vol,type)=>{
          const o=c.createOscillator(),g=c.createGain();
          o.connect(g);g.connect(c.destination);
          o.type=type||"triangle";o.frequency.setValueAtTime(freq,st);
          g.gain.setValueAtTime(0,st);
          g.gain.linearRampToValueAtTime(vol,st+0.03);
          g.gain.exponentialRampToValueAtTime(Math.max(vol*0.25,0.001),st+dur*0.62);
          g.gain.exponentialRampToValueAtTime(0.001,st+dur*1.25);
          o.start(st);o.stop(st+dur*1.35);musicNodes.push(o);
        };
        const bassSeq=[261,196,220,164,174,261,174,196];
        const melody=[523,587,659,784,659,587,523,392,440,523,587,523];
        const beatLen=1.8;
        let loopT=c.currentTime+0.35;
        const playLoop=()=>{
          if(!musicOn){clearMusic();return;}
          bassSeq.forEach((freq,i)=>{pNote(freq,loopT+i*beatLen,beatLen*.75,0.014,"sine");});
          melody.forEach((freq,i)=>{pNote(freq,loopT+i*.55,.46,0.020,"triangle");});
          const totalDur=bassSeq.length*beatLen;
          loopT+=totalDur+1.0;
          musicTimers.push(setTimeout(playLoop,(totalDur+0.7)*1000));
        };
        playLoop();
      }catch(e){clearMusic();}
    },
    setMusicOn:(v)=>{musicOn=v;if(!v)clearMusic();},
    setSfxOn:(v)=>{sfxOn=!!v;},
    stopMusic:()=>clearMusic()
  };
}
const Audio=createAudio();
// Decorative tiers are absolute saved amounts, never a personal-wish ratio.
const starJarLevel=(stars)=>stars<=0?0:stars<10?1:stars<30?2:stars<100?3:4;
function StarJar({stars,size}){
  size=size||1;
  const level=starJarLevel(stars),count=[0,2,4,7,10][level];
  const decorations=[[30,82,15],[57,82,17],[44,65,16],[67,61,13],[22,63,12],[30,46,13],[56,45,14],[72,79,10],[16,80,10],[46,34,11]];
  return <svg data-star-jar-level={level} role="img" aria-label={"我的星星罐，"+stars+" 顆星星"} width={90*size} height={100*size} viewBox="0 0 90 100">
    <rect x="6" y="22" width="78" height="72" rx="14" fill="#FFF8D0" stroke="#E8C840" strokeWidth="2.5"/>
    <ellipse cx="22" cy="43" rx="6" ry="12" fill="#fff" opacity=".4"/>
    {decorations.slice(0,count).map(([x,y,fontSize],i)=><text key={i} x={x} y={y} fontSize={fontSize} textAnchor="middle">⭐</text>)}
    <rect x="16" y="14" width="58" height="12" rx="6" fill="#E8C840"/>
    <rect x="28" y="8" width="34" height="10" rx="5" fill="#E8C840"/>
  </svg>;
}

/* ═══════════════ NUMPAD ═══════════════ */
function NumPad({title,subtitle,onSuccess,onClose,correctPin}){
  const [inp,setInp]=useState("");
  const [shake,setShake]=useState(false);
  const keys=["1","2","3","4","5","6","7","8","9","","0","⌫"];
  const press=(k)=>{
    if(k==="⌫"){setInp(p=>p.slice(0,-1));return;}
    if(!k) return;
    const next=inp+k;
    setInp(next);
    if(next.length===correctPin.length){
      if(next===correctPin){onSuccess();}
      else{setShake(true);setTimeout(()=>{setShake(false);setInp("");},600);}
    }
  };
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(60,20,0,.45)",backdropFilter:"blur(8px)",
      zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
      onClick={onClose}>
      <div style={{...cardS(C.card),padding:"28px 24px",width:"100%",maxWidth:340,
        animation:"bIn .35s"}} onClick={e=>e.stopPropagation()}>
        <div style={{fontSize:36,textAlign:"center",marginBottom:8}}>🔐</div>
        <div style={{fontSize:18,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:4}}>{title||"家長登入"}</div>
        {subtitle&&<div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:16}}>{subtitle}</div>}
        {/* dots */}
        <div style={{display:"flex",justifyContent:"center",gap:10,marginBottom:20,
          animation:shake?"shake .4s":""}}>
          {Array.from({length:correctPin.length}).map((_,i)=>(
            <div key={i} style={{width:16,height:16,borderRadius:999,
              background:i<inp.length?C.brown:"rgba(0,0,0,.12)",
              transition:"background .15s"}}/>))}
        </div>
        {/* numpad */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>
          {keys.map((k,i)=>(
            <button key={i} className="btn" onClick={()=>press(k)}
              style={{...bub(k&&k!=="⌫"?C.yellow:k==="⌫"?C.peach:"transparent"),
                borderRadius:16,padding:"14px 0",fontSize:20,fontWeight:900,
                color:C.brown,visibility:k?"visible":"hidden",
                border:"none"}}>
              {k}
            </button>))}
        </div>
        <button className="btn" onClick={onClose}
          style={{...bub(C.light),width:"100%",padding:"11px 0",borderRadius:999,
            fontSize:13,fontWeight:900,color:C.soft,marginTop:14,border:"none"}}>取消</button>
      </div>
    </div>);
}

/* ═══════════════ OVERLAY / MODAL ═══════════════ */
function Overlay({onClose,children,wide,contentStyle,closeButtonSize=34}){
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(60,20,0,.4)",backdropFilter:"blur(6px)",
      zIndex:5000,display:"flex",alignItems:"flex-end",justifyContent:"center",padding:"0 0 0 0"}}
      onClick={onClose}>
      <div style={{...cardS(C.card),borderRadius:"28px 28px 0 0",
        padding:"22px 18px 32px",width:"100%",maxWidth:wide?768:480,position:"relative",
        maxHeight:"min(90vh,760px)",overflowY:"auto",animation:"slideUp .3s",...(contentStyle||{})}}
        onClick={e=>e.stopPropagation()}>
        <button className="btn" onClick={onClose} aria-label="關閉"
          style={{position:"absolute",top:12,right:12,zIndex:5,...bub("rgba(255,255,255,.88)",999),
            width:closeButtonSize,height:closeButtonSize,padding:0,fontSize:16,fontWeight:900,color:C.brown,border:"none",
            display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
        {children}
      </div>
    </div>);
}

const Sh=(text)=>(<div style={{fontSize:18,fontWeight:900,color:C.brown,marginBottom:12,textAlign:"center"}}>{text}</div>);

/* ═══════════════ IMPORT LOCAL DATA MODAL (Added by Claude 2026/06/29) ═══════════════
   Reason: front-end-only piece of the "登入後偵測舊資料" flow from the Phase 1
   login plan. This component and the helper below do NOT call Supabase or any
   network API — they only read localStorage (which is safe, no connection
   needed) and render the UI. Codex hooks this in by:
     1. After a successful Google login + family/user creation, call
        hasLocalGameData(storageKey) to decide whether to show this modal.
     2. Render <ImportLocalDataModal onImport={...} onSkip={...}/> and put the
        real "read localStorage -> write to Supabase" logic inside onImport,
        and whatever "mark as skipped, don't ask again" logic inside onSkip.
   This file does not call either callback itself anywhere — it's wired to
   nothing yet, by design, until the real login flow exists to trigger it. */
function hasLocalGameData(storageKey){
  try{
    const raw=localStorage.getItem(storageKey||"habitKingdom");
    return !!raw;
  }catch(e){return false;}
}
async function importPetHabitBackupFile(file,setMessage){
  try{
    const payload=JSON.parse(await file.text());
    const saved=payload&&payload.localStorage;
    if(!saved||typeof saved!=="object"||!Object.keys(saved).some(isPetHabitSaveKey))throw new Error("invalid backup");
    if(!window.confirm("匯入會覆蓋目前資料，是否確認？"))return false;
    getPetHabitSaveKeys().forEach(key=>localStorage.removeItem(key));
    Object.keys(saved).filter(isPetHabitSaveKey).forEach(key=>{
      if(typeof saved[key]==="string")localStorage.setItem(key,saved[key]);
    });
    window.location.reload();
    return true;
  }catch(err){
    if(setMessage)setMessage("❌ 無法匯入：這不是有效的 Pet Habit 備份檔");
    return false;
  }
}
function ImportLocalDataModal({onImport,onSkip}){
  return <Overlay onClose={onSkip}>
    <div style={{fontSize:40,textAlign:"center",marginBottom:8}}>📦</div>
    {Sh("發現此裝置已有遊戲紀錄")}
    <div style={{fontSize:13,color:C.soft,fontWeight:800,textAlign:"center",lineHeight:1.6,marginBottom:20,padding:"0 8px"}}>
      是否要把這個裝置上的進度，匯入到目前的帳號？
    </div>
    <button className="btn" onClick={onImport} style={{...bub(C.orange),width:"100%",padding:"13px 0",
      borderRadius:999,fontSize:15,fontWeight:900,color:"#fff",border:"none",marginBottom:10,
      boxShadow:"0 5px 0 rgba(180,80,0,.25)"}}>📥 匯入這份紀錄</button>
    <button className="btn" onClick={onSkip} style={{...bub(C.light),width:"100%",padding:"11px 0",
      borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>略過，從新帳號開始</button>
  </Overlay>;
}

/* ═══════════════ TOAST ═══════════════ */
function Toast({msg,color}){
  if(!msg)return null;
  return(
    <div style={{position:"fixed",top:20,left:"50%",transform:"translateX(-50%)",
      ...bub(color||C.butter),borderRadius:999,
      padding:"10px 22px",fontWeight:900,fontSize:14,zIndex:9999,
      color:C.brown,animation:"bIn .38s",whiteSpace:"nowrap",maxWidth:"88vw",textAlign:"center"}}>
      {msg}
    </div>);
}

/* ═══════════════ ONBOARDING ═══════════════ */
/* Updated by Claude on 2026/06/23
   Reason: New component for the forced one-time pet reselection flow. Per requirement:
   "本次更新後，所有玩家進入遊戲時，都直接進入「選擇寵物」畫面一次" — triggered when
   profile exists but profile.petUpdate20260623Completed is not true. This is
   intentionally NOT the full Onboarding flow (no name/PIN/task setup) — it's a single
   lightweight screen so existing players aren't forced to redo setup. On confirm:
   only profile.petType and profile.petUpdate20260623Completed are updated; points,
   tasks, checked, owned, equipped, backpack, hunger, diary, wishes, bonusTasks,
   achievements, streak, petMood, poops, neglect are all left completely untouched
   (the caller spreads {...profile} so nothing else in profile is touched either).
   No data is cleared, no migration logic beyond this single field swap. */
function PetReselect({currentPetType,onConfirm}){
  const [petType,setPet]=useState(
    PETS.some(p=>p.id===currentPetType)?currentPetType:"horse"
  );
  return(
    <div style={{minHeight:"100vh",background:"linear-gradient(160deg,#FFFBF0,#FFF5E8,#FFF0F8)",
      display:"flex",alignItems:"center",justifyContent:"center",padding:20,overflowY:"auto"}}>
      <div style={{...cardS(C.card),padding:"28px 20px",width:"100%",maxWidth:440}}>
        <div style={{textAlign:"center",marginBottom:16}}>
          <div style={{fontSize:40,marginBottom:8}}>🎉</div>
          <div style={{fontSize:19,fontWeight:900,color:C.brown,marginBottom:8}}>寵物王國更新囉！</div>
          <div style={{fontSize:12,color:C.soft,fontWeight:800,lineHeight:1.7}}>
            請選一位新的小夥伴陪你繼續冒險。<br/>
            <span style={{fontSize:10,color:"#9A7040"}}>你的星星、任務紀錄和房間佈置都會保留喔 💛</span>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16}}>
          {PETS.map(p=>(
            <button key={p.id} className="btn" onClick={()=>setPet(p.id)} style={{
              ...bub(petType===p.id?C.yellow:p.c+"28"),borderRadius:20,padding:"14px 10px",textAlign:"center",
              outline:petType===p.id?"3px solid "+C.butter:"none",
              boxShadow:petType===p.id?"0 6px 0 rgba(180,120,0,.18)":"0 4px 0 rgba(150,80,0,.07)"}}>
              <div style={{animation:"float 3s infinite",marginBottom:6}}>
                <PetView petType={p.id} level={1} mood={4} hunger={80} size={.42}/>
              </div>
              <div style={{fontSize:12,fontWeight:900,color:C.brown}}>{p.label}</div>
              <div style={{fontSize:9,color:C.soft,fontWeight:700,marginTop:2}}>{p.desc}</div>
            </button>))}
        </div>
        <button className="btn" onClick={()=>onConfirm(petType)} style={{
          ...bub(C.orange),width:"100%",padding:"15px 0",borderRadius:999,
          fontSize:16,fontWeight:900,color:"#fff",boxShadow:"0 6px 0 rgba(180,80,0,.2)"}}>
          🌟 就選這隻！繼續冒險
        </button>
      </div>
    </div>);
}

function Onboarding({onDone,initialKidName}){
  const [step,setStep]=useState(0);
  const [petType,setPet]=useState("horse");
  const [kidName,setKid]=useState(initialKidName||"");
  const [gender,setGender]=useState("girl");
  const [petName,setPName]=useState("");
  const [pin,setPin]=useState("");
  const [pin2,setPin2]=useState("");
  const [err,setErr]=useState("");
  const [tasks,setTasks]=useState(DEFAULT_TASKS);
  const [editIdx,setEditIdx]=useState(null);
  const [editLabel,setEditLabel]=useState("");
  const [editPts,setEditPts]=useState(10);
  const [editIcon,setEditIcon]=useState("⭐");
  const [newLabel,setNewLabel]=useState("");
  const [newPts,setNewPts]=useState(10);
  const [newIcon,setNewIcon]=useState("⭐");
  const [guideOpen,setGuideOpen]=useState(false);
  const [approvalMode,setApprovalMode]=useState("approval");
  const cur=PETS.find(p=>p.id===petType);
  const totalPts=tasks.reduce((a,t)=>a+t.pts,0);

  // 6 steps: 0=welcome, 1=pet, 2=kidName, 3=petName, 4=tasks, 5=pin
  const next=()=>{
    setErr("");
    if(step===2&&!kidName.trim())return setErr("請輸入你的名字！");
    if(step===4){
      if(totalPts>100)return setErr("今日星星超過100顆了，請調整一下 😊");
      if(tasks.length===0)return setErr("至少需要一個小約定！");
    }
    if(step===5){
      if(pin.length<4)return setErr("請設定至少4位數字密碼！");
      if(pin!==pin2)return setErr("兩次密碼不一樣喔！");
      trackSafe("create_character",{pet:petType,gender:gender,taskCount:tasks.length});
      onDone({kidName:kidName.trim(),petName:petName.trim()||"剛出生的小寶寶",pin,petType,tasks,gender,approvalMode,
        /* Updated by Claude on 2026/06/23 — new players pick from the new 4-pet roster
           during normal onboarding, so they should never see the PetReselect screen.
           Also include default outfit (casual) based on gender. */
        petUpdate20260623Completed:true});
      // 回傳後在父組件設置預設衣服
      return;
    }
    setStep(s=>s+1);
  };

  const removeTask=(id)=>setTasks(ts=>ts.filter(t=>t.id!==id));
  const addTask=()=>{
    if(!newLabel.trim())return;
    if(totalPts+newPts>100)return setErr("加了這個小約定會超過100顆星星喔 😊");
    setTasks(ts=>[...ts,{id:Date.now(),icon:newIcon,label:newLabel.trim(),pts:newPts}]);
    setNewLabel("");setNewPts(10);setNewIcon("⭐");setErr("");
  };
  const saveEdit=()=>{
    if(!editLabel.trim())return;
    const next=tasks.filter(t=>t.id!==editIdx).reduce((a,t)=>a+t.pts,0)+editPts;
    if(next>100)return setErr("修改後會超過100顆星星喔 😊");
    setTasks(ts=>ts.map(t=>t.id===editIdx?{...t,label:editLabel,pts:editPts,icon:editIcon}:t));
    setEditIdx(null);setErr("");
  };

  const GUIDE=[
    {icon:"🌱",title:"第一次使用",text:"跟孩子一起選寵物、開一場家庭會議，約5分鐘完成！"},
    {icon:"✅",title:"每天怎麼用",text:"孩子完成小約定後打勾，爸媽陪伴確認，星星就入帳囉！"},
    {icon:"⭐",title:"星星",text:"每日登入 +5，完成小約定最多 +100，可以買食物、玩具餵寵物並實現許的願望！"},
    {icon:"🌠",title:"願望清單",text:"孩子許願 → 爸媽設定星星數 → 孩子努力存夠 → 爸媽決定實現"},
    {icon:"🎵",title:"音樂",text:"孩子可以在首頁直接開關！"},
  ];

  return(
    <div style={{minHeight:"100vh",background:"linear-gradient(160deg,#FFFBF0,#FFF5E8,#FFF0F8)",
      display:"flex",alignItems:"center",justifyContent:"center",padding:20,overflowY:"auto"}}>
      <div style={{...cardS(C.card),padding:"28px 20px",width:"100%",maxWidth:440}}>

        {step>0&&<div style={{display:"flex",gap:6,justifyContent:"center",marginBottom:22}}>
          {[1,2,3,4,5].map(i=>(
            <div key={i} style={{height:9,width:i===step?26:9,borderRadius:999,
              background:i===step?C.orange:i<step?C.butter:"#f0e0c0",transition:"all .3s"}}/>))}
        </div>}

        {step===0&&<>
          <div style={{textAlign:"center",marginBottom:12}}>
            <div style={{display:"inline-flex",alignItems:"center",gap:6,...bub(C.yellow,999),
              border:"none",padding:"6px 12px",fontSize:11,fontWeight:900,color:C.brown,marginBottom:7}}>
              <span>🌱</span><span>每天一點點，一起變厲害</span>
            </div>
            <div style={{fontSize:25,fontWeight:900,color:C.brown,marginBottom:4,letterSpacing:".02em"}}>寵物習慣王國</div>
            <div style={{fontSize:12,color:C.soft,fontWeight:800,lineHeight:1.7}}>
              選一位小主人，和你的寵物展開新生活。
            </div>
          </div>

          <div style={{position:"relative",height:224,margin:"0 -8px 12px",overflow:"hidden",
            borderRadius:28,background:"linear-gradient(180deg,#DDF5FF 0%,#FFF7D6 56%,#CDEFA8 57%,#A8DA83 100%)",
            border:"3px solid #fff",boxShadow:"0 7px 0 rgba(106,74,53,.10),0 0 0 2px rgba(232,190,122,.18)"}}>
            <div style={{position:"absolute",width:54,height:54,borderRadius:"50%",background:"#FFF1A8",top:15,right:23,
              boxShadow:"0 0 24px rgba(255,216,91,.65)"}}/>
            <div style={{position:"absolute",top:23,left:18,fontSize:28,opacity:.82}}>☁️</div>
            <div style={{position:"absolute",right:10,bottom:35,fontSize:31}}>🌳</div>
            <div style={{position:"absolute",left:8,bottom:26,fontSize:24}}>🌼</div>
            <OwnerPreview gender="girl" size={.86} style={{position:"absolute",left:-8,bottom:-3,zIndex:2,animation:"float 3.5s ease-in-out infinite"}}/>
            <OwnerPreview gender="boy" size={.86} style={{position:"absolute",right:-9,bottom:-3,zIndex:2,animation:"float 3.5s .5s ease-in-out infinite"}}/>
            <div style={{position:"absolute",left:"50%",bottom:1,transform:"translateX(-50%)",zIndex:3,
              width:152,height:112,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
              <PetView petType="horse" level={2} mood={5} hunger={90} size={.54}/>
            </div>
            <div style={{position:"absolute",left:"50%",bottom:3,transform:"translateX(-50%)",width:150,height:16,
              borderRadius:"50%",background:"rgba(73,115,51,.15)",filter:"blur(2px)"}}/>
          </div>
          <div style={{...cardS(C.light),marginBottom:14,overflow:"hidden"}}>
            <button className="btn" onClick={()=>setGuideOpen(g=>!g)}
              style={{width:"100%",padding:"13px 16px",background:"transparent",
                display:"flex",alignItems:"center",justifyContent:"space-between",border:"none",boxShadow:"none"}}>
              <span style={{fontSize:13,fontWeight:900,color:C.brown}}>📖 給爸媽的小說明</span>
              <span style={{fontSize:16,color:C.soft,transition:"transform .3s",display:"inline-block",
                transform:guideOpen?"rotate(180deg)":"rotate(0deg)"}}>▾</span>
            </button>
            {guideOpen&&<div style={{padding:"0 16px 16px",display:"flex",flexDirection:"column",gap:12}}>
              <div style={{...bub(C.yellow,16),padding:"8px 12px",border:"none",textAlign:"center"}}>
                <span style={{fontSize:12,fontWeight:900,color:C.brown}}>適合 6-12 歲 🌟</span>
              </div>
              {GUIDE.map(g=>(
                <div key={g.title} style={{display:"flex",gap:10,alignItems:"flex-start"}}>
                  <span style={{fontSize:18,flexShrink:0}}>{g.icon}</span>
                  <div>
                    <div style={{fontSize:12,fontWeight:900,color:C.brown,marginBottom:2}}>{g.title}</div>
                    <div style={{fontSize:11,color:C.soft,fontWeight:800,lineHeight:1.6}}>{g.text}</div>
                  </div>
                </div>
              ))}
            </div>}
          </div>
          <button className="btn" onClick={next} style={{
            ...bub(C.orange),width:"100%",padding:"15px 0",borderRadius:999,
            fontSize:16,fontWeight:900,color:"#fff",boxShadow:"0 6px 0 rgba(180,80,0,.2)"}}>
            🌟 開始我的冒險
          </button>
        </>}

        {step===1&&<>
          <div style={{fontSize:21,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>選你的寵物夥伴！🌟</div>
          <div style={{fontSize:12,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:16}}>牠會一直陪著你！</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            {PETS.map(p=>(
              <button key={p.id} className="btn" onClick={()=>setPet(p.id)} style={{
                ...bub(petType===p.id?C.yellow:p.c+"28"),borderRadius:20,padding:"14px 10px",textAlign:"center",
                outline:petType===p.id?"3px solid "+C.butter:"none",
                boxShadow:petType===p.id?"0 6px 0 rgba(180,120,0,.18)":"0 4px 0 rgba(150,80,0,.07)"}}>
                <div style={{animation:"float 3s infinite",marginBottom:6}}>
                  <PetView petType={p.id} level={1} mood={4} hunger={80} size={.42}/>
                </div>
                <div style={{fontSize:12,fontWeight:900,color:C.brown}}>{p.label}</div>
                <div style={{fontSize:9,color:C.soft,fontWeight:700,marginTop:2}}>{p.desc}</div>
              </button>))}
          </div>
        </>}

        {step===2&&<>
          <div style={{fontSize:21,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>創造你的小主人 🌟</div>
          <div style={{fontSize:12,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:12}}>讓{cur.label}認識你吧！</div>
          {/* 並排預覽男生女生，方便對比 */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:12,alignItems:"flex-end",justifyContent:"center"}}>
            <div style={{textAlign:"center",padding:"8px",borderRadius:16,background:gender==="boy"?C.yellow:C.light,transition:"all .25s"}}>
              <div style={{height:100,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
                <OwnerImg gender="boy" size={.65}/>
              </div>
              <div style={{fontSize:11,fontWeight:900,color:C.brown,marginTop:4}}>👦 男生</div>
            </div>
            <div style={{textAlign:"center",padding:"8px",borderRadius:16,background:gender==="girl"?C.yellow:C.light,transition:"all .25s"}}>
              <div style={{height:100,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
                <OwnerImg gender="girl" size={.65}/>
              </div>
              <div style={{fontSize:11,fontWeight:900,color:C.brown,marginTop:4}}>👧 女生</div>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
            {[["boy","選擇 👦 男生"],["girl","選擇 👧 女生"]].map(([k,l])=>(
              <button key={k} className="btn" onClick={()=>setGender(k)}
                style={{...bub(gender===k?C.yellow:C.light,16),padding:"10px 0",fontSize:12,
                  fontWeight:900,color:C.brown,border:"none",outline:gender===k?"3px solid "+C.butter:"none"}}>{l}</button>))}
          </div>
          <div style={{...bub(C.light),borderRadius:20,padding:"12px 16px",display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:24}}>{gender==="boy"?"👦":"👧"}</span>
            <input style={{flex:1,fontSize:15,fontWeight:800,color:C.brown}} placeholder="輸入你的名字…"
              value={kidName} onChange={e=>setKid(e.target.value)} onKeyDown={e=>e.key==="Enter"&&next()} maxLength={8} autoFocus/>
          </div>
        </>}

        {step===3&&<>
          <div style={{fontSize:21,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>幫牠取個名字！{cur.emoji}</div>
          <div style={{fontSize:12,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:10}}>不取名字也沒關係喔！</div>
          <div style={{textAlign:"center",marginBottom:10,animation:"float 3s infinite"}}>
            <PetView petType={petType} level={1} mood={4} hunger={80} size={.78}/>
          </div>
          <div style={{...bub(C.light),borderRadius:20,padding:"12px 16px",display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:24}}>{cur.emoji}</span>
            <input style={{flex:1,fontSize:15,fontWeight:800,color:C.brown}} placeholder="剛出生的小寶寶"
              value={petName} onChange={e=>setPName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&next()} maxLength={8}/>
          </div>
        </>}

        {step===4&&<>
          <div style={{fontSize:21,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:4}}>家庭會議 📋</div>
          <div style={{fontSize:12,color:C.brown,fontWeight:900,textAlign:"center",lineHeight:1.7,marginBottom:8}}>
            每個家庭，都有自己的小約定。<br/>今天一起討論一下吧。
          </div>
          <div style={{fontSize:10,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:10}}>每日星星上限 100 顆，可依孩子狀況慢慢調整。</div>
          <div style={{...bub(totalPts>100?"#FFD0D0":totalPts===100?C.green:C.yellow,16),
            padding:"7px 14px",textAlign:"center",marginBottom:10,border:"none",opacity:.82}}>
            <span style={{fontSize:12,fontWeight:900,color:C.brown}}>
              目前設定：{totalPts}/100 顆星星 {totalPts>100?"⚠️ 超過了！":""}
            </span>
          </div>
          <div style={{...bub(C.cream,18),padding:"10px 12px",border:"none",marginBottom:10}}>
            <div style={{fontSize:10,color:C.soft,fontWeight:900,marginBottom:7}}>小約定完成模式</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {[["approval","💛 陪伴模式","家長陪伴確認後發星星"],["trust","🌱 信任模式","孩子打勾後立刻發星星"]].map(([k,l,sub])=>(
                <button key={k} className="btn" onClick={()=>setApprovalMode(k)}
                  style={{...bub(approvalMode===k?C.yellow:C.card,16),padding:"9px 8px",border:"none",
                    outline:approvalMode===k?"3px solid "+C.butter:"none",textAlign:"left"}}>
                  <div style={{fontSize:11,fontWeight:900,color:C.brown,marginBottom:2}}>{l}</div>
                  <div style={{fontSize:9,fontWeight:800,color:C.soft,lineHeight:1.35}}>{sub}</div>
                </button>
              ))}
            </div>
          </div>
          <div style={{maxHeight:240,overflowY:"auto",marginBottom:10}}>
            {tasks.map(t=>(
              <div key={t.id} style={{marginBottom:7}}>
                {editIdx===t.id
                  ?<div style={{...bub(C.yellow,18),padding:"10px 12px",border:"none"}}>
                    <div style={{display:"flex",gap:6,marginBottom:8,alignItems:"center"}}>
                      <input style={{...bub(C.card,12),padding:"6px 8px",width:42,fontSize:18,
                        textAlign:"center",border:"none",fontWeight:900,color:C.brown}}
                        value={editIcon} onChange={e=>setEditIcon(e.target.value)} maxLength={2}/>
                      <input style={{...bub(C.card,12),flex:1,padding:"6px 10px",fontSize:12,
                        fontWeight:800,color:C.brown,border:"none"}}
                        value={editLabel} onChange={e=>setEditLabel(e.target.value)} maxLength={16}/>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:8}}>
                      <span style={{fontSize:11,color:C.soft,fontWeight:800}}>星星：</span>
                      <input type="number" inputMode="numeric" min="5" max="50" value={editPts}
                        onChange={e=>setEditPts(Number(e.target.value))}
                        style={{width:50,...bub(C.card,10),padding:"4px 6px",fontSize:13,
                          fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
                      <button className="btn" onClick={saveEdit}
                        style={{...bub(C.orange),borderRadius:999,padding:"5px 14px",
                          fontSize:11,fontWeight:900,color:"#fff",border:"none",marginLeft:"auto"}}>儲存</button>
                      <button className="btn" onClick={()=>setEditIdx(null)}
                        style={{...bub(C.light),borderRadius:999,padding:"5px 10px",
                          fontSize:11,fontWeight:900,color:C.soft,border:"none"}}>取消</button>
                    </div>
                  </div>
                  :<div style={{...bub(C.light,18),padding:"9px 12px",
                    display:"flex",alignItems:"center",gap:8,border:"none"}}>
                    <span style={{fontSize:18}}>{t.icon}</span>
                    <span style={{flex:1,fontSize:12,fontWeight:800,color:C.brown}}>{t.label}</span>
                    <span style={{...bub(C.peach,999),padding:"2px 8px",fontSize:10,fontWeight:900,color:C.brown,border:"none"}}>{t.pts}⭐</span>
                    <button className="btn" onClick={()=>{setEditIdx(t.id);setEditLabel(t.label);setEditPts(t.pts);setEditIcon(t.icon);}}
                      style={{...bub(C.butter,10),padding:"4px 9px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>✏️</button>
                    <button className="btn" onClick={()=>removeTask(t.id)}
                      style={{...bub("#FFD0D0",10),padding:"4px 9px",fontSize:11,fontWeight:900,color:"#c03030",border:"none"}}>✕</button>
                  </div>}
              </div>
            ))}
          </div>
          <div style={{...bub(C.cream,18),padding:"10px 12px",border:"none",marginBottom:8}}>
            <div style={{fontSize:10,color:C.soft,fontWeight:900,marginBottom:7}}>➕ 新增今日約定</div>
            <div style={{display:"flex",gap:6,marginBottom:7,alignItems:"center"}}>
              <input style={{...bub(C.card,12),padding:"6px 8px",width:42,fontSize:18,
                textAlign:"center",border:"none",fontWeight:900,color:C.brown}}
                value={newIcon} onChange={e=>setNewIcon(e.target.value)} maxLength={2}/>
              <input style={{...bub(C.card,12),flex:1,padding:"6px 10px",fontSize:12,
                fontWeight:800,color:C.brown,border:"none"}} placeholder="任務名稱…"
                value={newLabel} onChange={e=>setNewLabel(e.target.value)} maxLength={16}/>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,color:C.soft,fontWeight:800}}>星星：</span>
              <input type="number" inputMode="numeric" min="5" max="50" value={newPts}
                onChange={e=>setNewPts(Number(e.target.value))}
                style={{width:50,...bub(C.card,10),padding:"4px 6px",fontSize:13,
                  fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
              <button className="btn" onClick={addTask}
                style={{...bub(totalPts+newPts>100?"#FFD0D0":C.orange),borderRadius:999,padding:"5px 16px",
                  fontSize:11,fontWeight:900,color:totalPts+newPts>100?"#c03030":"#fff",
                  border:"none",marginLeft:"auto"}}>新增</button>
            </div>
          </div>
          <div style={{fontSize:10,color:C.soft,fontWeight:800,textAlign:"center"}}>之後也可以在家長後台修改 🔐</div>
        </>}

        {step===5&&<>
          <div style={{fontSize:21,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>設定家長密碼🔐</div>
          <div style={{fontSize:12,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:14}}>陪伴確認和管理願望時需要</div>
          {[{v:pin,set:setPin},{v:pin2,set:setPin2}].map((f,i)=>(
            <div key={i} style={{...bub(C.light),borderRadius:20,padding:"12px 16px",
              display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
              <span style={{fontSize:22}}>🔒</span>
              <input style={{flex:1,fontSize:18,fontWeight:900,color:C.brown,letterSpacing:6}} type="password"
                inputMode="numeric" pattern="[0-9]*" placeholder="••••" value={f.v}
                onChange={e=>f.set(e.target.value.replace(/\D/g,"").slice(0,6))}
                onKeyDown={e=>e.key==="Enter"&&next()} maxLength={6} autoFocus={i===0}/>
            </div>))}
        </>}

        {err&&<div style={{color:"#d04040",fontSize:12,fontWeight:800,textAlign:"center",margin:"6px 0"}}>{err}</div>}

        {/* Updated by Claude on 2026/06/23
            Reason: Fix back navigation in onboarding - previous "← 返回" was a plain
            <span> with no button styling/hit area, hard to tap on mobile. Now a proper
            full-width button row alongside "下一步", so users who pick the wrong pet
            or character can reliably go back and reselect without getting stuck. */}
        {step>0&&<div style={{display:"flex",gap:8,marginTop:14}}>
          <button className="btn" onClick={()=>{setErr("");setStep(s=>s-1);}} style={{
            ...bub(C.light),flex:"0 0 92px",padding:"14px 0",borderRadius:999,
            fontSize:14,fontWeight:900,color:C.soft,border:"none"}}>← 返回</button>
          <button className="btn" onClick={next} style={{
            ...bub(C.orange),flex:1,padding:"14px 0",borderRadius:999,
            fontSize:15,fontWeight:900,color:"#fff",
            boxShadow:"0 6px 0 rgba(180,80,0,.2)"}}>
            {step<5?"下一步 →":"🎉 開始冒險！"}
          </button>
        </div>}
      </div>
    </div>);
}
/* ═══════════════ PARENT PANEL ═══════════════ */
function EventApproveControl({eventId,mission,setOfficialEventProgress}){
  const [qty,setQty]=useState(1);
  return <div style={{marginTop:10,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
    <div style={{display:"flex",alignItems:"center",gap:6}}>
      <button className="btn" onClick={()=>setQty(q=>Math.max(1,q-1))}
        style={{...bub(C.light,999),width:30,height:30,fontSize:16,fontWeight:900,color:C.brown,border:"none"}}>−</button>
      <div style={{...bub(C.card,12),minWidth:42,textAlign:"center",padding:"6px 8px",fontSize:14,fontWeight:900,color:C.brown,border:"none"}}>{qty}</div>
      <button className="btn" onClick={()=>setQty(q=>Math.min(20,q+1))}
        style={{...bub(C.light,999),width:30,height:30,fontSize:16,fontWeight:900,color:C.brown,border:"none"}}>＋</button>
    </div>
    <button className="btn" onClick={()=>{
      setOfficialEventProgress(all=>{
        const current={...(all[eventId]||{})};
        const old=current[mission.id]||{count:0,pending:false};
        current[mission.id]={...old,count:Math.min(mission.target,(old.count||0)+qty),pending:false,approvedToday:true};
        return {...all,[eventId]:current};
      });
      trackSafe("official_event_approve",{eventId,missionId:mission.id,qty});
    }} style={{...bub(C.orange,999),padding:"7px 13px",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>
      確認 +{qty}
    </button>
  </div>;
}
/* A backup is waiting for a parent: it was never confirmed, or the cloud holds
   a different copy. Nothing is uploaded until they answer. */
const cloudNeedsParent=(s)=>!!(s&&s.signedIn&&!s.busy&&(s.confirmationRequired||["cloud_available","conflict","waiting_choice"].includes(s.status)));
const CLOUD_PROMPT_LATER_KEY="petHabitCloudPromptLaterAt";
const CLOUD_PROMPT_PAUSE_MS=7*86400000;

/* Shows both copies with the facts that tell them apart, and asks once more
   before one replaces the other. */
function CloudCompare({onChoose,disabled}){
  const [state,setState]=useState({loading:true});
  const [picked,setPicked]=useState("");
  const load=()=>{
    setState({loading:true});
    const platform=window.PetHabitPlatform;
    Promise.resolve(platform&&platform.compareCloudSaves?platform.compareCloudSaves():null)
      .then(res=>setState(res&&res.ok?{data:res.data}:{failed:true})).catch(()=>setState({failed:true}));
  };
  useEffect(load,[]);
  const box={...bub("#FFF9E8",18),padding:"14px 12px",marginBottom:10,border:"1px solid rgba(245,166,35,.22)",color:C.brown};
  if(state.loading)return <div style={{...box,fontSize:14,fontWeight:900,textAlign:"center"}}>正在讀取兩份進度…</div>;
  if(state.failed)return <div style={{...box,textAlign:"center"}}>
    <div style={{fontSize:14,fontWeight:900,lineHeight:1.7,marginBottom:10}}>現在讀不到雲端的進度。<br/>孩子可以繼續玩，請等一下再試。</div>
    <button className="btn" onClick={load} style={{...bub(C.yellow,999),minHeight:44,padding:"10px 20px",fontSize:14,fontWeight:900,color:C.brown,border:"none"}}>再試一次</button>
  </div>;
  const {local,cloud}=state.data;
  const day=(t)=>t?new Date(t).toLocaleDateString("zh-TW"):"沒有紀錄";
  const newer=!local||local.lastPlayed===cloud.lastPlayed?"":local.lastPlayed>cloud.lastPlayed?"local":"cloud";
  const copies=[{id:"local",title:"📱 這台裝置",data:local,pick:"用這台裝置的進度"},{id:"cloud",title:"☁️ 雲端",data:cloud,pick:"用雲端的進度"}].filter(c=>c.data);
  const chosen=copies.find(c=>c.id===picked),other=copies.find(c=>c.id!==picked);
  if(chosen)return <div data-cloud-compare-confirm={picked} style={{...box,textAlign:"center"}}>
    <div style={{fontSize:17,fontWeight:950,marginBottom:8}}>確定{chosen.pick}嗎？</div>
    <div style={{fontSize:14,fontWeight:850,lineHeight:1.75,marginBottom:12}}>
      {other?<>{other.id==="local"?"這台裝置":"雲端"}玩到 {day(other.data.lastPlayed)} 的進度會被換掉。</>:<>會把雲端的進度放到這台裝置。</>}
      {other&&newer===other.id&&<div style={{color:"#C23B3B",fontWeight:950}}>⚠️ 被換掉的是比較新的那一份！</div>}
    </div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
      <button className="btn" onClick={()=>setPicked("")} style={{...bub("#fff",999),minHeight:48,padding:"10px 6px",fontSize:14,fontWeight:900,color:C.brown,border:"1px solid rgba(116,75,35,.18)"}}>回去再看看</button>
      <button className="btn" disabled={disabled} onClick={()=>onChoose(picked)} style={{...bub(C.orange,999),minHeight:48,padding:"10px 6px",fontSize:14,fontWeight:900,color:"#fff",border:"none",opacity:disabled?.6:1}}>確定</button>
    </div>
  </div>;
  return <div data-cloud-compare style={box}>
    <div style={{fontSize:16,fontWeight:950,textAlign:"center",marginBottom:4}}>{local?"有兩份不同的進度":"雲端有一份進度"}</div>
    <div style={{fontSize:13,fontWeight:850,color:C.soft,textAlign:"center",marginBottom:12}}>{local?"請選要留下哪一份":"可以放到這台裝置繼續玩"}</div>
    <div style={{display:"grid",gridTemplateColumns:local?"1fr 1fr":"1fr",gap:8}}>
      {copies.map(c=><div key={c.id} data-cloud-copy={c.id} style={{display:"flex",flexDirection:"column",minWidth:0,background:"#fff",borderRadius:16,padding:"12px 9px",border:"2px solid "+(newer===c.id?C.orange:"rgba(116,75,35,.12)")}}>
        <div style={{fontSize:14,fontWeight:950,textAlign:"center"}}>{c.title}</div>
        <div style={{minHeight:22,fontSize:12,fontWeight:950,color:"#B8640A",textAlign:"center"}}>{newer===c.id?"比較新":""}</div>
        <div style={{fontSize:12,fontWeight:850,color:C.soft,textAlign:"center"}}>最後玩的日子</div>
        <div style={{fontSize:15,fontWeight:950,textAlign:"center",marginBottom:8}}>{day(c.data.lastPlayed)}</div>
        <div style={{flex:1}}>
          {c.data.players.map(p=><div key={p.id} style={{borderTop:"1px dashed rgba(116,75,35,.18)",padding:"7px 0",fontSize:13,fontWeight:850,lineHeight:1.65,overflowWrap:"anywhere"}}>
            <b>{p.name}</b>和{p.petName}<br/>⭐ {p.stars} 顆<br/>🔥 連續 {p.streak} 天<br/>🎁 {p.items} 樣收藏
          </div>)}
        </div>
        <button className="btn" data-cloud-pick={c.id} disabled={disabled} onClick={()=>setPicked(c.id)}
          style={{...bub(newer===c.id?C.orange:C.light,999),width:"100%",minHeight:48,padding:"8px 4px",marginTop:8,fontSize:13,fontWeight:950,color:newer===c.id?"#fff":C.brown,border:"none"}}>留下這一份</button>
      </div>)}
    </div>
  </div>;
}

function ParentPanel({profile,checked,setChecked,points,setPoints,setStarLedger,wishes,setWishes,wishHouseStars,approvePersonalWishTarget,approveWishChange,acknowledgePersonalWish,fulfillPersonalWish,familyPromises,setFamilyPromises,createFamilyPromise,familyPromiseRequests,updateFamilyPromiseRequest,bonusTasks,setBonusTasks,tasks,setTasks,owned,setOwned,backpack,setBackpack,officialEventProgress,setOfficialEventProgress,officialEventsEnabled,setOfficialEventsEnabled,musicOn,setMusicOn,storageKey,playerId,approvalMode,setApprovalMode,onTaskRewarded,isTablet,toast2,onClose,initialTab,googleBinding,authUiState,googleLoadState,googleError,startSupabaseGoogleLogin,googleLogout,cloudSaveState,runCloudInitialCheck,runManualCloudBackup,runCloudRestore,resolveCloudConflict,prepareCloudBackup,selectCloudBackupCandidate,confirmCloudBackupCandidate}){
  const [authed,setAuthed]=useState(false);
  const [ptab,setPtab]=useState(initialTab||"tasks");
  const [nTask,setNTask]=useState(""),nPts=useRef(20);
  const [rst,setRst]=useState(false);
  const [hEditIdx,setHEditIdx]=useState(null);
  const [hEditLabel,setHEditLabel]=useState("");
  const [hEditPts,setHEditPts]=useState(10);
  const [hEditIcon,setHEditIcon]=useState("⭐");
  const [hNewLabel,setHNewLabel]=useState("");
  const [hNewPts,setHNewPts]=useState(10);
  const [hNewIcon,setHNewIcon]=useState("⭐");
  const [habitErr,setHabitErr]=useState("");
  const [backupMsg,setBackupMsg]=useState("");
  const [giftCode,setGiftCode]=useState("");
  const [giftCodeMsg,setGiftCodeMsg]=useState("");
  const [wishTargetDraft,setWishTargetDraft]=useState(50);
  const wishDailyStars=Math.min(100,(tasks||[]).reduce((sum,t)=>sum+(Number(t&&t.pts)||0),0));
  const [promiseName,setPromiseName]=useState("");
  const [promiseIcon,setPromiseIcon]=useState("🍦");
  const [promiseCost,setPromiseCost]=useState(20);
  const [promiseNote,setPromiseNote]=useState("");
  const [cloudExpandedCandidateId,setCloudExpandedCandidateId]=useState("");
  const [cloudSelectedCandidateId,setCloudSelectedCandidateId]=useState("");
  const cloudCandidateListRef=useRef(null);
  const backupInputRef=useRef(null);
  const wishRedeemLocks=useRef({});
  const day=new Date().getDay();
  const today=new Date().toLocaleDateString("zh-TW");
  const isWeekend=day===0||day===6;
  const SAVE_KEYS=getPetHabitSaveKeys();
  const googleConnected=!!googleBinding||!!(authUiState&&(authUiState.status==="signed_in"||authUiState.sessionPresent));
  const cloudState=cloudSaveState||{status:"not_ready"};
  const cloudStatusLabel={
    local_only:"僅本機保存",
    checking:"正在確認雲端資料…",
    not_signed_in:"尚未登入 Google",
    needs_initial_backup:"尚未建立雲端備份",
    cloud_available:"找到雲端遊戲進度",
    synced:"已同步",
    dirty:"有新變更等待備份",
    saving:"正在同步",
    restoring:"正在還原",
    waiting_network:"等待連線",
    failed:"同步失敗",
    conflict:"偵測到不同的遊戲進度",
    waiting_choice:"偵測到不同的遊戲進度"
  }[cloudState.status]||"雲端備份準備中";
  const cloudMainStatus=cloudState.confirmationRequired
    ?{kind:"needs",icon:"☁️",title:"雲端同步尚未啟用",body:cloudState.confirmationMode==="choose_candidate"?"請先選擇要保存的遊戲進度":"請先確認要保存的遊戲進度"}
    :cloudState.status==="synced"
    ?{kind:"ok",icon:"✅",title:"已同步",body:cloudState.lastSyncedAt?"最後同步："+new Date(cloudState.lastSyncedAt).toLocaleString("zh-TW"):"遊戲進度已安全保存"}
    :["checking","saving","restoring","dirty","needs_initial_backup"].includes(cloudState.status)
      ?{kind:"busy",icon:"🟡",title:cloudState.status==="dirty"?"尚未同步":"正在同步",body:cloudState.status==="dirty"?"遊戲進度稍後會自動保存":"遊戲進度正在安全保存"}
      :{kind:"needs",icon:"⚠️",title:"需要處理",body:cloudStatusLabel};
  const cloudStatusColor=cloudMainStatus.kind==="ok"?"#2A7A3B":cloudMainStatus.kind==="busy"?C.orange:"#C23B3B";
  const cloudButtonDisabled=cloudState.status==="saving"||cloudState.status==="restoring"||cloudState.status==="checking";
  const cloudLocalCandidates=cloudState.localCandidates||[];
  const cloudCandidateIdSignature=cloudLocalCandidates.map(c=>c.candidateId).join("|");
  const effectiveCloudSelectedCandidateId=cloudSelectedCandidateId||cloudState.selectedCandidateId||"";
  const selectedCloudCandidate=cloudLocalCandidates.find(c=>c.candidateId===effectiveCloudSelectedCandidateId)||((cloudLocalCandidates.length===1&&!effectiveCloudSelectedCandidateId)?cloudLocalCandidates[0]:null);
  const canConfirmCloudCandidate=!!selectedCloudCandidate&&!cloudButtonDisabled;
  const logCandidateSelection=(event,details={})=>{
    try{
      console.log("[CloudSave][CandidateSelection] "+event,details);
    }catch(e){}
  };
  const getCloudCandidateClickDebug=(event,source="unknown")=>{
    const target=event&&event.target;
    const x=event&&typeof event.clientX==="number"?event.clientX:null;
    const y=event&&typeof event.clientY==="number"?event.clientY:null;
    const pointEl=(x!=null&&y!=null&&document.elementFromPoint)?document.elementFromPoint(x,y):null;
    const targetCard=target&&target.closest?target.closest("[data-candidate-id]"):null;
    const pointCard=pointEl&&pointEl.closest?pointEl.closest("[data-candidate-id]"):null;
    const actionEl=target&&target.closest?target.closest("[data-action]"):null;
    const listEl=cloudCandidateListRef.current;
    const pickedCard=targetCard||pointCard;
    const safeEl=(el)=>el?{
      tagName:el.tagName||"",
      className:typeof el.className==="string"?el.className:String(el.className||""),
      dataset:{...el.dataset},
      candidateId:el.getAttribute&&el.getAttribute("data-candidate-id")||"",
      action:el.getAttribute&&el.getAttribute("data-action")||"",
      pointerEvents:window.getComputedStyle?window.getComputedStyle(el).pointerEvents:"",
      zIndex:window.getComputedStyle?window.getComputedStyle(el).zIndex:""
    }:null;
    return {
      source,
      x,
      y,
      clickedElement:safeEl(target),
      elementFromPoint:safeEl(pointEl),
      targetCard:safeEl(targetCard),
      pointCard:safeEl(pointCard),
      action:safeEl(actionEl),
      listContainsTarget:!!(listEl&&target&&listEl.contains(target)),
      listContainsElementFromPoint:!!(listEl&&pointEl&&listEl.contains(pointEl)),
      candidateId:pickedCard&&pickedCard.getAttribute?pickedCard.getAttribute("data-candidate-id"):"",
      eventCloudCandidateHandled:!!(event&&event.cloudCandidateHandled)
    };
  };
  useEffect(()=>{
    const ids=new Set(cloudLocalCandidates.map(c=>c.candidateId));
    if(cloudState.selectedCandidateId&&ids.has(cloudState.selectedCandidateId)&&cloudState.selectedCandidateId!==cloudSelectedCandidateId){
      setCloudSelectedCandidateId(cloudState.selectedCandidateId);
      return;
    }
    if(cloudSelectedCandidateId&&cloudLocalCandidates.length&&!ids.has(cloudSelectedCandidateId)){
      setCloudSelectedCandidateId("");
    }
  },[cloudState.selectedCandidateId,cloudCandidateIdSignature]);
  useEffect(()=>{
    const selectedId=selectedCloudCandidate&&selectedCloudCandidate.candidateId||"";
    logCandidateSelection("render_complete",{
      selectedCandidateId:selectedId,
      selectedCardCount:selectedId?1:0,
      confirmDisabled:!canConfirmCloudCandidate
    });
    logCandidateSelection("confirm_state_updated",{
      selectedCandidateId:selectedId,
      disabled:!canConfirmCloudCandidate
    });
  },[selectedCloudCandidate&&selectedCloudCandidate.candidateId,canConfirmCloudCandidate,cloudCandidateIdSignature]);
  const applyCloudCandidateSelection=(candidateId,evtInfo={})=>{
    const candidateIndex=cloudLocalCandidates.findIndex(c=>c.candidateId===candidateId);
    logCandidateSelection("card_clicked",{
      candidateIdPresent:!!candidateId,
      candidateIndex,
      eventTarget:evtInfo.eventTarget||"",
      currentTarget:evtInfo.currentTarget||""
    });
    const candidate=cloudLocalCandidates[candidateIndex];
    logCandidateSelection("candidate_found",{
      candidateIdPresent:!!candidateId,
      isValid:!!candidate
    });
    if(!candidate){
      logCandidateSelection("confirm_failed",{candidateIdPresent:!!candidateId,code:"candidate_not_found"});
      toast2&&toast2("找不到這份遊戲進度，請重新掃描一次",C.peach);
      return;
    }
    const lastPlayedAt=candidate.summary&&candidate.summary.lastPlayedAt||"";
    let candidateAgeMinutes=null;
    if(lastPlayedAt){
      const ts=new Date(lastPlayedAt).getTime();
      if(Number.isFinite(ts))candidateAgeMinutes=Math.max(0,Math.floor((Date.now()-ts)/60000));
    }
    trackSafe("cloud_save_candidate_selected",{
      candidate_index:candidateIndex,
      candidate_count:cloudLocalCandidates.length,
      candidate_source:candidate.suspectedTest?"legacy_or_test":"local",
      candidate_age_minutes:candidateAgeMinutes,
      candidate_is_latest:!!candidate.isLatestCandidate,
      confirmation_mode:cloudState.confirmationMode||"",
      interaction:evtInfo.currentTarget==="KEYBOARD"?"keyboard":"click"
    });
    logCandidateSelection("selection_before",{selectedCandidateId:cloudSelectedCandidateId||cloudState.selectedCandidateId||""});
    setCloudSelectedCandidateId(candidateId);
    logCandidateSelection("selection_after",{selectedCandidateId:candidateId});
    if(selectCloudBackupCandidate)selectCloudBackupCandidate(candidateId);
  };
  const confirmSelectedCloudCandidate=()=>{
    const candidateId=selectedCloudCandidate&&selectedCloudCandidate.candidateId||cloudSelectedCandidateId||cloudState.selectedCandidateId||"";
    const candidate=cloudLocalCandidates.find(c=>c.candidateId===candidateId);
    if(!candidate||!confirmCloudBackupCandidate){
      logCandidateSelection("confirm_failed",{
        candidateId,
        code:!candidate?"candidate_not_found":"confirm_handler_missing"
      });
      toast2&&toast2("還沒有選到可備份的遊戲進度，請重新點選一次",C.peach);
      return;
    }
    logCandidateSelection("confirm_clicked",{candidateId,familyName:candidate.summary&&candidate.summary.familyName||""});
    confirmCloudBackupCandidate(candidateId);
  };
  useEffect(()=>{
    const el=cloudCandidateListRef.current;
    if(!el)return;
    const handler=(event)=>{
      const actionEl=event.target&&event.target.closest&&event.target.closest("[data-action]");
      if(actionEl&&actionEl.getAttribute("data-action")==="toggle-details")return;
      if(event.cloudCandidateHandled)return;
      const card=event.target&&event.target.closest&&event.target.closest("[data-candidate-id]");
      if(!card||!el.contains(card))return;
      applyCloudCandidateSelection(card.getAttribute("data-candidate-id"),{
        eventTarget:event.target&&event.target.tagName||"",
        currentTarget:card.tagName||""
      });
    };
    el.addEventListener("click",handler);
    return()=>el.removeEventListener("click",handler);
  },[cloudCandidateIdSignature,cloudSelectedCandidateId,cloudState.selectedCandidateId,selectCloudBackupCandidate]);
  useEffect(()=>{
    if(!cloudLocalCandidates.length)return;
    const docHandler=(event)=>{
      const debug=getCloudCandidateClickDebug(event,"document_capture");
      const hasCandidate=!!debug.candidateId;
      if(hasCandidate||debug.listContainsTarget||debug.listContainsElementFromPoint){
        logCandidateSelection("document_click_debug",debug);
      }
      if(!hasCandidate||event.cloudCandidateHandled)return;
      if(debug.action&&debug.action.action==="toggle-details")return;
      event.cloudCandidateHandled=true;
      applyCloudCandidateSelection(debug.candidateId,{
        eventTarget:debug.clickedElement&&debug.clickedElement.tagName||"",
        currentTarget:"DOCUMENT_CAPTURE",
        elementFromPoint:debug.elementFromPoint&&debug.elementFromPoint.tagName||"",
        listContainsTarget:debug.listContainsTarget,
        listContainsElementFromPoint:debug.listContainsElementFromPoint
      });
    };
    document.addEventListener("click",docHandler,true);
    return()=>document.removeEventListener("click",docHandler,true);
  },[cloudCandidateIdSignature,cloudSelectedCandidateId,cloudState.selectedCandidateId,selectCloudBackupCandidate]);
  const cloudCandidateSummary=(summary)=>summary?[
    "家庭："+(summary.familyName||summary.playerName||"我的家庭"),
    "小主人："+(summary.playerCount||1)+" 位",
    "寵物："+(summary.petCount||1)+" 隻",
    "習慣："+(summary.taskCount||0)+" 個",
    "衣服："+(summary.clothingCount||0)+" 件",
    "最後遊玩："+(summary.lastPlayedAt?new Date(summary.lastPlayedAt).toLocaleString("zh-TW"):"尚未記錄")
  ]:[];
  const cloudCandidateDetail=(c)=>c&&Array.isArray(c.playerSummaries)?c.playerSummaries.map(p=>[
    "小主人："+(p.playerName||"小主人"),
    "寵物："+(p.petName||"小寵物")+"／"+(p.petType||"pet"),
    "蘋果："+(p.apples||0),
    "習慣："+(p.taskCount||0),
    "衣服："+(p.clothingCount||0)
  ]):[];

  const exportBackup=()=>{
    try{
      const saved={};
      SAVE_KEYS.forEach(key=>{const value=localStorage.getItem(key);if(value!==null)saved[key]=value;});
      const payload={app:"Pet Habit Kingdom",version:1,appVersion:APP_VERSION,buildId:window.APP_BUILD_ID||"",exportedAt:new Date().toISOString(),localStorage:saved};
      const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download="pet-habit-backup-"+new Date().toISOString().slice(0,10)+".json";
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setBackupMsg("✅ 備份檔已匯出，請妥善保存");
    }catch(e){setBackupMsg("❌ 匯出失敗，請再試一次");}
  };
  const importBackup=async(e)=>{
    const file=e.target.files&&e.target.files[0];
    e.target.value="";
    if(!file)return;
    importPetHabitBackupFile(file,setBackupMsg);
  };
  const redeemGiftCode=()=>{
    const code=giftCode.trim().toUpperCase();
    const key="petHabitRedeemedCodes_"+(playerId||"solo");
    let redeemed=[];
    try{redeemed=JSON.parse(localStorage.getItem(key)||"[]");if(!Array.isArray(redeemed))redeemed=[];}catch(e){redeemed=[];}
    if(code==="FOUNDING-GIFT"&&window.APP_ENV==="production"){
      setGiftCodeMsg("這組禮物密碼已停止使用。");
      return;
    }
    if(code!=="FOUNDING-GIFT"){
      setGiftCodeMsg("這組密碼好像不對喔，請再確認一次。");
      return;
    }
    if(redeemed.indexOf(code)>=0){
      setGiftCodeMsg("這組禮物密碼已經使用過囉。");
      return;
    }
    const giftIds=["founder_crown","founder_first_resident_frame"];
    setOwned(o=>Array.from(new Set([...(o||[]),...giftIds])));
    setBackpack(b=>({...b,f1:(b.f1||0)+20}));
    redeemed.push(code);
    localStorage.setItem(key,JSON.stringify(redeemed));
    setGiftCode("");
    setGiftCodeMsg("🎁 密碼箱打開了！禮物已放進收藏。");
    if(toast2)toast2("🎁 密碼箱打開了！禮物已放進收藏。","#88cc88");
  };
  const moveHabit=(idx,dir)=>{
    const next=idx+dir;
    if(next<0||next>=tasks.length)return;
    setTasks(ts=>{
      const copy=[...ts];
      const tmp=copy[idx];
      copy[idx]=copy[next];
      copy[next]=tmp;
      return copy;
    });
    setHabitErr("");
  };
  const grantStarsOnce=(rewardId,pts,eventName,params)=>{
    if(markRewardGranted(playerId,rewardId)){
      setPoints(p=>p+pts);
      if(setStarLedger)setStarLedger(rows=>appendStarTransaction(rows,{transactionId:"credit_"+rewardId,amount:pts,direction:"credit",reason:"task_reward",referenceId:rewardId}));
      if(eventName)trackSafe(eventName,params||{});
      if(onTaskRewarded)onTaskRewarded();
      return true;
    }
    if(toast2)toast2("這個獎勵已經發過囉，不會重複發星星 🌟",C.yellow);
    return false;
  };
  const redeemWishOnce=(wish)=>{
    if(!wish||!wish.id)return;
    if(wish.status===WISH_STATUS.READY_FOR_PARENT)return acknowledgePersonalWish(wish.id);
    if(wish.status===WISH_STATUS.WAITING_FULFILLMENT)return fulfillPersonalWish(wish.id);
    if(toast2)toast2("孩子可以把星星放進願望屋，再由家人陪伴完成。",C.yellow);
  };
  const approveHabitOnce=(kidKey,okKey,pts,trackParams)=>{
    setChecked(c=>({...c,[kidKey]:true,[okKey]:true}));
    grantStarsOnce(okKey,pts,"complete_task",trackParams);
    Audio.approve();
  };
  const cancelHabitApproval=(okKey)=>{
    setChecked(c=>({...c,[okKey]:false}));
    if(toast2)toast2("已取消確認；重新確認時不會重複發星星。",C.yellow);
  };

  if(!authed&&!profile.pin)return(
    <Overlay onClose={onClose}>
      <div style={{fontSize:38,textAlign:"center",marginBottom:8}}>🔐</div>
      {Sh("尚未設定家長密碼")}
      <div style={{fontSize:12,color:C.soft,fontWeight:800,textAlign:"center",lineHeight:1.7,marginBottom:16}}>
        這份舊存檔沒有家長密碼，所以目前無法顯示輸入密碼畫面。<br/>
        請先進入家長控制台確認資料，之後可在後續版本補設定密碼流程。
      </div>
      <button className="btn" onClick={()=>setAuthed(true)}
        style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:14,fontWeight:900,color:"#fff",border:"none",marginBottom:8}}>
        先進入家長控制台
      </button>
      <button className="btn" onClick={onClose}
        style={{...bub(C.light,999),width:"100%",padding:"11px 0",fontSize:12,fontWeight:900,color:C.soft,border:"none"}}>
        稍後再說
      </button>
    </Overlay>);

  if(!authed)return(
    <NumPad title="家長登入" subtitle="輸入你設定的數字密碼"
      correctPin={profile.pin} onSuccess={()=>setAuthed(true)} onClose={onClose}/>);

  const lateApprovals=getLateApprovals(checked,tasks,[...WEEKEND_TASKS,...bonusTasks.filter(t=>t.isWeekend&&!t.ok)]);
  const TABS=[
    {k:"tasks",label:"☑ 今日確認"},
    {k:"habits",label:"✏ 寶貝習慣"},
    {k:"bonus",label:"⭐ 寶貝挑戰"},
    {k:"wish",label:"🌟 願望管理"},
    {k:"event",label:"🌞 官方活動"},
    {k:"reset",label:"💾 資料備份"}
  ];

  return(
    <Overlay onClose={onClose} wide>
      <div style={{fontSize:20,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:14}}>家長控制台 👨‍👩‍👧</div>
      {/* final parent tabs */}
      <div style={{display:"flex",gap:6,overflowX:"auto",padding:"2px 2px 10px",marginBottom:8,
        WebkitOverflowScrolling:"touch"}}>
        {TABS.map(t=>(
          <button key={t.k} className="btn" onClick={()=>setPtab(t.k)}
            style={{...bub(ptab===t.k?C.yellow:C.card,999),padding:"9px 12px",minWidth:"max-content",
              fontSize:11,fontWeight:900,color:C.brown,border:"2px solid "+(ptab===t.k?C.orange:"rgba(116,75,35,.12)"),
              boxShadow:ptab===t.k?"0 3px 0 rgba(180,120,0,.18)":"none"}}>
            {t.label}
          </button>))}
      </div>

      {ptab==="tasks"&&<>
        <div style={{fontSize:11,color:C.soft,fontWeight:800,marginBottom:10}}>小孩完成後，家長可以陪伴確認 ⭐</div>
        <div style={{...bub(C.light,20),padding:5,display:"flex",gap:5,marginBottom:12,border:"none"}}>
          {[["approval","💛 陪伴模式","孩子打勾後，家長陪伴確認才發星星"],["trust","🌱 信任模式","孩子打勾後，立即發星星"]].map(([k,l,sub])=>(
            <button key={k} className="btn" onClick={()=>setApprovalMode(k)}
              style={{flex:1,...bub(approvalMode===k?C.yellow:"transparent",16),padding:"9px 8px",border:"none",boxShadow:approvalMode===k?"0 3px 0 rgba(0,0,0,.08)":"none"}}>
              <div style={{fontSize:11,fontWeight:900,color:C.brown}}>{l}</div>
              <div style={{fontSize:8,fontWeight:800,color:C.soft,marginTop:2}}>{sub}</div>
            </button>))}
        </div>
        {tasks.map(h=>{
          const kidKey="kid-"+today+"-"+h.id;
          const okKey="ok-"+today+"-"+h.id;
          const kidDone=!!checked[kidKey];
          const approved=!!checked[okKey];
          return(
            <div key={h.id} style={{display:"flex",alignItems:"center",gap:10,
              ...bub(approved?C.yellow:kidDone?C.green:C.light,18),
              padding:"12px 14px",marginBottom:8,border:"none"}}>
              <span style={{fontSize:22}}>{h.icon}</span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:800,fontSize:13,color:C.brown}}>{h.label}</div>
                <div style={{fontSize:10,fontWeight:800,marginTop:2,
                  color:approved?"#2a8a2a":kidDone?"#1a6a1a":"#c0a080"}}>
                  {approved?"✅ 已確認":kidDone?"✓ 小孩已完成，等待陪伴確認":"⏳ 還沒完成"}
                </div>
              </div>
              <span style={{...bub(C.peach),borderRadius:999,padding:"2px 9px",fontSize:11,fontWeight:900,color:C.brown}}>+{h.pts}⭐</span>
              {approved
                ?<button className="btn" onClick={()=>cancelHabitApproval(okKey)}
                  style={{...bub(C.card),borderRadius:999,padding:"6px 10px",fontSize:11,fontWeight:900,color:C.soft,border:"none"}}>取消</button>
                :kidDone
                ?<button className="btn" onClick={()=>approveHabitOnce(kidKey,okKey,h.pts,{pet:profile.petType,task:h.id,taskLabel:h.label,mode:"parent_approval"})}
                  style={{...bub(C.orange),borderRadius:999,padding:"6px 14px",fontSize:12,fontWeight:900,color:"#fff",border:"none"}}>確認</button>
                :<button className="btn" onClick={()=>approveHabitOnce(kidKey,okKey,h.pts,{pet:profile.petType,task:h.id,taskLabel:h.label,mode:"parent_assist"})}
                  style={{...bub(C.green),borderRadius:999,padding:"6px 12px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>代為確認</button>}
            </div>);})}
        {lateApprovals.length>0&&<div data-late-approvals>
          <div style={{display:"flex",alignItems:"center",gap:8,margin:"16px 0 9px",padding:"9px 12px",
            ...bub(C.cream,16),border:"none"}}>
            <span style={{fontSize:22}}>🕰️</span>
            <div><div style={{fontSize:12,fontWeight:900,color:C.brown}}>昨天還沒確認的約定</div>
              <div style={{fontSize:9,fontWeight:800,color:C.soft}}>現在確認，星星一樣會存入，但不算進連續天數</div></div>
          </div>
          {lateApprovals.map(({kidKey,okKey,task,date,weekend})=>(
            <div key={kidKey} style={{display:"flex",alignItems:"center",gap:10,
              ...bub(C.green,18),padding:"12px 14px",marginBottom:8,border:"none"}}>
              <span style={{fontSize:22}}>{task.icon||"⭐"}</span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:800,fontSize:13,color:C.brown}}>{task.label}</div>
                <div style={{fontSize:10,fontWeight:800,marginTop:2,color:"#1a6a1a"}}>
                  {new Date(date).toLocaleDateString("zh-TW",{month:"long",day:"numeric",weekday:"short"})}完成
                </div>
              </div>
              <span style={{...bub(C.peach),borderRadius:999,padding:"2px 9px",fontSize:11,fontWeight:900,color:C.brown}}>+{task.pts}⭐</span>
              <button className="btn" onClick={()=>{
                approveHabitOnce(kidKey,okKey,task.pts,{pet:profile.petType,task:task.id,taskLabel:task.label,mode:weekend?"parent_late_weekend":"parent_late"});
                if(task.isWeekend)setBonusTasks(ts=>ts.map(t=>t.id===task.id?{...t,ok:true}:t));
              }} style={{...bub(C.orange),borderRadius:999,padding:"6px 14px",fontSize:12,fontWeight:900,color:"#fff",border:"none"}}>確認</button>
            </div>))}
        </div>}
        {isWeekend&&<>
          <div style={{display:"flex",alignItems:"center",gap:8,margin:"16px 0 9px",padding:"9px 12px",
            ...bub("linear-gradient(135deg,#FFF3C0,#FFE566)",16),border:"none"}}>
            <span style={{fontSize:22}}>🎉</span>
            <div><div style={{fontSize:12,fontWeight:900,color:C.brown}}>假日小約定確認</div>
              <div style={{fontSize:9,fontWeight:800,color:C.soft}}>與孩子頁的週末小約定同步</div></div>
          </div>
          {[...WEEKEND_TASKS,...bonusTasks.filter(t=>t.isWeekend&&!t.ok)].map(h=>{
            const kidKey="wkid-"+today+"-"+h.id;
            const okKey="wkok-"+today+"-"+h.id;
            const kidDone=!!checked[kidKey];
            const approved=!!checked[okKey];
            return <div key={h.id} style={{display:"flex",alignItems:"center",gap:10,
              ...bub(approved?C.yellow:kidDone?C.green:"#FFF9E8",18),padding:"12px 14px",marginBottom:8,border:"none"}}>
              <span style={{fontSize:22}}>{h.icon}</span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:800,fontSize:13,color:C.brown}}>{h.label}</div>
                <div style={{fontSize:10,fontWeight:800,marginTop:2,color:approved?"#2a8a2a":kidDone?"#1a6a1a":"#c0a080"}}>
                  {approved?"✅ 已確認":kidDone?"✓ 小孩已完成，等待陪伴確認":"⏳ 還沒完成"}
                </div>
              </div>
              <span style={{...bub(C.peach),borderRadius:999,padding:"2px 9px",fontSize:11,fontWeight:900,color:C.brown}}>+{h.pts}⭐</span>
              {approved?<button className="btn" onClick={()=>cancelHabitApproval(okKey)}
                style={{...bub(C.card),borderRadius:999,padding:"6px 10px",fontSize:11,fontWeight:900,color:C.soft,border:"none"}}>取消</button>:kidDone
                ?<button className="btn" onClick={()=>{
                    approveHabitOnce(kidKey,okKey,h.pts,{pet:profile.petType,task:h.id,taskLabel:h.label,mode:"parent_approval_weekend"});
                    if(h.isWeekend)setBonusTasks(ts=>ts.map(t=>t.id===h.id?{...t,ok:true}:t));
                    Audio.weekend();
                  }} style={{...bub(C.orange),borderRadius:999,padding:"6px 14px",fontSize:12,fontWeight:900,color:"#fff",border:"none"}}>確認</button>
                :<button className="btn" onClick={()=>{
                    approveHabitOnce(kidKey,okKey,h.pts,{pet:profile.petType,task:h.id,taskLabel:h.label,mode:"parent_assist_weekend"});
                    if(h.isWeekend)setBonusTasks(ts=>ts.map(t=>t.id===h.id?{...t,ok:true}:t));
                    Audio.weekend();
                  }} style={{...bub(C.green),borderRadius:999,padding:"6px 12px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>代為確認</button>}
            </div>;
          })}
        </>}
        {getCurrentOrPreviewOfficialEvents().length>0&&<>
          <div style={{display:"flex",alignItems:"center",gap:8,margin:"16px 0 9px",padding:"11px 12px",
            ...bub("linear-gradient(135deg,#FFE9A8,#FFD36A)",18),border:"2px solid rgba(214,139,35,.22)",boxShadow:"0 4px 0 rgba(190,120,20,.10)"}}>
            <span style={{fontSize:22}}>🎉</span>
            <div><div style={{fontSize:12,fontWeight:900,color:C.brown}}>官方活動確認</div>
              <div style={{fontSize:9,fontWeight:800,color:C.soft}}>孩子送出後，家長可調整 +1 / +5 等數量</div></div>
          </div>
          {getCurrentOrPreviewOfficialEvents().map(ev=>{
            const ep=ensureEventProgress(officialEventProgress,ev);
            return ev.missions.map(m=>{
              const p=ep[m.id]||{count:0,pending:false};
              const done=(p.count||0)>=m.target;
              if(!p.pending&&done)return null;
              return <div key={ev.id+"-"+m.id} style={{...bub(done?"#D9F8D7":p.pending?"#FFF1B8":"#FFFFFF",18),padding:"12px 13px",marginBottom:9,
                border:"2px solid "+(done?"#86D887":p.pending?C.orange:"rgba(116,75,35,.12)")}}>
                <div style={{display:"flex",alignItems:"center",gap:9}}>
                  <span style={{fontSize:22}}>{m.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:900,color:C.brown}}>{m.title}</div>
                    <div style={{fontSize:10,fontWeight:900,color:C.soft,marginTop:2}}>進度：{Math.min(p.count||0,m.target)} / {m.target} {m.unit}</div>
                    <div style={{height:8,borderRadius:999,background:"rgba(80,45,15,.08)",overflow:"hidden",marginTop:5}}>
                      <div style={{width:Math.min(100,((p.count||0)/m.target)*100)+"%",height:"100%",borderRadius:999,background:done?"#67C96B":"linear-gradient(90deg,#FFD36A,#F5A623)"}}/>
                    </div>
                  </div>
                  <span style={{...bub(done?C.green:p.pending?C.orange:C.light,999),padding:"4px 8px",fontSize:10,fontWeight:900,color:p.pending?"#fff":C.brown,border:"none"}}>
                    {p.pending?"可核准":done?"已完成":"等待孩子"}
                  </span>
                </div>
                {p.pending&&!done&&<EventApproveControl eventId={ev.id} mission={m} setOfficialEventProgress={setOfficialEventProgress}/>}
              </div>;
            });
          })}
        </>}
      </>}

      {ptab==="habits"&&<>
          <div style={{fontSize:11,color:C.soft,fontWeight:800,marginBottom:10}}>
            可以新增、修改、刪除小約定 ✏️　目前 {tasks.reduce((a,t)=>a+t.pts,0)}/100 顆星星
          </div>
          {habitErr&&<div style={{...bub("#FFE5E5",14),padding:"9px 12px",fontSize:11,fontWeight:900,color:"#C23B3B",marginBottom:9,border:"none"}}>⚠️ {habitErr}</div>}
          {tasks.map((t,idx)=>(
            <div key={t.id} style={{marginBottom:8}}>
              {hEditIdx===t.id
                ?<div style={{...bub(C.yellow,18),padding:"10px 12px",border:"none"}}>
                  <div style={{display:"flex",gap:6,marginBottom:8,alignItems:"center"}}>
                    <input style={{...bub(C.card,12),padding:"6px 8px",width:42,fontSize:18,
                      textAlign:"center",border:"none",fontWeight:900,color:C.brown}}
                      value={hEditIcon} onChange={e=>setHEditIcon(e.target.value)} maxLength={2}/>
                    <input style={{...bub(C.card,12),flex:1,padding:"6px 10px",fontSize:12,
                      fontWeight:800,color:C.brown,border:"none"}}
                      value={hEditLabel} onChange={e=>setHEditLabel(e.target.value)} maxLength={16}/>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:11,color:C.soft,fontWeight:800}}>星星：</span>
                    <input type="number" inputMode="numeric" min="5" max="50" value={hEditPts}
                      onChange={e=>setHEditPts(Number(e.target.value))}
                      style={{width:50,...bub(C.card,10),padding:"4px 6px",fontSize:13,
                        fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
                    <button className="btn" onClick={()=>{
                      if(!hEditLabel.trim())return;
                      const total=tasks.filter(x=>x.id!==t.id).reduce((a,x)=>a+x.pts,0)+hEditPts;
                      if(total>100){setHabitErr("修改後每日星星會超過 100 顆，請降低星星數");return;}
                      setTasks(ts=>ts.map(x=>x.id===t.id?{...x,label:hEditLabel,pts:hEditPts,icon:hEditIcon}:x));
                      setHEditIdx(null);setHabitErr("");
                    }} style={{...bub(C.orange),borderRadius:999,padding:"5px 14px",
                      fontSize:11,fontWeight:900,color:"#fff",border:"none",marginLeft:"auto"}}>儲存</button>
                    <button className="btn" onClick={()=>{setHEditIdx(null);setHabitErr("");}}
                      style={{...bub(C.light),borderRadius:999,padding:"5px 10px",
                        fontSize:11,fontWeight:900,color:C.soft,border:"none"}}>取消</button>
                  </div>
                </div>
                :<div style={{...bub(C.light,18),padding:"10px 12px",
                  display:"flex",alignItems:"center",gap:8,border:"none"}}>
                  <span style={{fontSize:18}}>{t.icon}</span>
                  <span style={{flex:1,fontSize:12,fontWeight:800,color:C.brown}}>{t.label}</span>
                  <span style={{...bub(C.peach,999),padding:"2px 8px",fontSize:10,fontWeight:900,color:C.brown,border:"none"}}>
                    {t.pts}⭐
                  </span>
                  <button className="btn" onClick={()=>moveHabit(idx,-1)} disabled={idx===0}
                    style={{...bub(idx===0?C.card:C.light,10),padding:"4px 7px",fontSize:11,fontWeight:900,color:idx===0?C.soft:C.brown,border:"none",opacity:idx===0?.45:1}}>↑</button>
                  <button className="btn" onClick={()=>moveHabit(idx,1)} disabled={idx===tasks.length-1}
                    style={{...bub(idx===tasks.length-1?C.card:C.light,10),padding:"4px 7px",fontSize:11,fontWeight:900,color:idx===tasks.length-1?C.soft:C.brown,border:"none",opacity:idx===tasks.length-1?.45:1}}>↓</button>
                  <button className="btn" onClick={()=>{setHEditIdx(t.id);setHEditLabel(t.label);setHEditPts(t.pts);setHEditIcon(t.icon);setHabitErr("");}}
                    style={{...bub(C.butter,10),padding:"4px 9px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>✏️</button>
                  <button className="btn" onClick={()=>{setTasks(ts=>ts.filter(x=>x.id!==t.id));setHabitErr("");}}
                    style={{...bub("#FFD0D0",10),padding:"4px 9px",fontSize:11,fontWeight:900,color:"#c03030",border:"none"}}>✕</button>
                </div>}
            </div>
          ))}
          <div style={{...bub(C.cream,18),padding:"10px 12px",border:"none",marginTop:8}}>
            <div style={{fontSize:10,color:C.soft,fontWeight:900,marginBottom:7}}>➕ 新增習慣</div>
            <div style={{display:"flex",gap:6,marginBottom:7,alignItems:"center"}}>
              <input style={{...bub(C.card,12),padding:"6px 8px",width:42,fontSize:18,
                textAlign:"center",border:"none",fontWeight:900,color:C.brown}}
                value={hNewIcon} onChange={e=>setHNewIcon(e.target.value)} maxLength={2}/>
              <input style={{...bub(C.card,12),flex:1,padding:"6px 10px",fontSize:12,
                fontWeight:800,color:C.brown,border:"none"}} placeholder="習慣名稱…"
                value={hNewLabel} onChange={e=>setHNewLabel(e.target.value)} maxLength={16}/>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,color:C.soft,fontWeight:800}}>星星：</span>
              <input type="number" inputMode="numeric" min="5" max="50" value={hNewPts}
                onChange={e=>setHNewPts(Number(e.target.value))}
                style={{width:50,...bub(C.card,10),padding:"4px 6px",fontSize:13,
                  fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
              <button className="btn" onClick={()=>{
                if(!hNewLabel.trim())return;
                if(tasks.reduce((a,t)=>a+t.pts,0)+hNewPts>100){setHabitErr("新增後每日星星會超過 100 顆，請降低星星數或先刪除其他小約定");return;}
                setTasks(ts=>[...ts,{id:Date.now(),icon:hNewIcon,label:hNewLabel.trim(),pts:hNewPts}]);
                setHNewLabel("");setHNewPts(10);setHNewIcon("⭐");setHabitErr("");
              }} style={{...bub(C.orange),borderRadius:999,padding:"5px 16px",
                fontSize:11,fontWeight:900,color:"#fff",border:"none",marginLeft:"auto"}}>新增</button>
            </div>
          </div>
      </>}

      {ptab==="event"&&<>
        <div data-official-events-setting style={{...bub(C.light,18),padding:"12px 14px",marginBottom:12,border:"none",display:"flex",alignItems:"center",gap:12}}>
          <div style={{flex:1}}><div style={{fontSize:14,fontWeight:950,color:C.brown}}>官方特別任務</div><div style={{fontSize:10,fontWeight:850,color:C.soft,marginTop:3}}>關閉後，孩子畫面不顯示官方活動；原有進度與獎勵仍會保留。</div></div>
          <button data-official-events-toggle className="btn" onClick={()=>setOfficialEventsEnabled(v=>!v)} aria-pressed={officialEventsEnabled}
            style={{...bub(officialEventsEnabled?C.green:C.card,999),padding:"8px 13px",fontSize:11,fontWeight:950,color:C.brown,border:"none"}}>{officialEventsEnabled?"開啟":"關閉"}</button>
        </div>
        <div style={{fontSize:11,color:C.soft,fontWeight:800,marginBottom:10}}>
          官方活動由 Maggie Lab 提供，家長只負責陪伴確認，不可新增、修改或刪除。
        </div>
        {getCurrentOrPreviewOfficialEvents().map(ev=>{
          const ep=ensureEventProgress(officialEventProgress,ev);
          return <div key={ev.id} style={{...bub(C.light,20),padding:14,marginBottom:12,border:"none"}}>
            <div style={{fontSize:17,fontWeight:900,color:C.brown,marginBottom:3}}>{ev.title}</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,marginBottom:10}}>期間：{ev.startDate.slice(5).replace("-","/")}～{ev.endDate.slice(5).replace("-","/")}　提供：{ev.provider}</div>
            <div style={{...bub(C.yellow,16),padding:"9px 11px",fontSize:11,fontWeight:900,color:C.brown,marginBottom:12,border:"none"}}>
              🏅 完成全部挑戰獎勵：{ev.reward.emoji} ×{ev.reward.qty}
            </div>
            {ev.missions.map(m=>{
              const p=ep[m.id]||{count:0,pending:false};
              const done=p.count>=m.target;
              return <div key={m.id} style={{...bub(done?C.green:p.pending?C.yellow:C.card,16),padding:"11px 12px",marginBottom:8,border:"none"}}>
                <div style={{display:"flex",alignItems:"center",gap:9}}>
                  <span style={{fontSize:24}}>{m.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:900,color:C.brown}}>{m.title}</div>
                    <div style={{fontSize:10,fontWeight:800,color:C.soft}}>進度：{Math.min(p.count,m.target)} / {m.target} {m.unit}</div>
                  </div>
                  <div style={{fontSize:10,fontWeight:900,color:done?"#2a8a2a":p.pending?C.brown:C.soft}}>
                    {done?"已達成":p.pending?"等待確認":"可完成"}
                  </div>
                </div>
                {p.pending&&!done&&<EventApproveControl eventId={ev.id} mission={m} setOfficialEventProgress={setOfficialEventProgress}/>}
              </div>;
            })}
          </div>;
        })}
      </>}

      {ptab==="bonus"&&<>
        <div data-parent-challenge-description style={{...bub("#F7FAFF",18),padding:"11px 13px",fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.6,marginBottom:12,border:"none"}}>
          新增一個給孩子的額外任務。新增後會出現在孩子的「今日任務」中，完成後可獲得設定的星星。
        </div>
        <div style={{...bub(C.light,20),padding:14,marginBottom:14,border:"none"}}>
          <div style={{...bub(C.card,16),padding:"10px 14px",display:"flex",alignItems:"center",gap:10,marginBottom:10,border:"none"}}>
            <span style={{fontSize:18}}>✏️</span>
            <input style={{flex:1,fontSize:13,fontWeight:800,color:C.brown}} placeholder="挑戰任務名稱…"
              value={nTask} onChange={e=>setNTask(e.target.value)} maxLength={20}/>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <span style={{fontSize:12,color:C.soft,fontWeight:800}}>獎勵星星：</span>
            <input type="number" inputMode="numeric" min="5" max="200" defaultValue={20}
              onChange={e=>nPts.current=Number(e.target.value)}
              style={{width:60,...bub(C.card,12),padding:"5px 8px",fontSize:14,fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
            <span style={{fontSize:12,color:C.soft,fontWeight:800}}>點</span>
            <button className="btn" onClick={()=>{
              if(!nTask.trim())return;
              setBonusTasks(ts=>[...ts,{id:Date.now(),label:nTask.trim(),pts:nPts.current||20,done:false,ok:false}]);
              setNTask("");
            }} style={{...bub(C.orange),marginLeft:"auto",borderRadius:999,
              padding:"7px 16px",fontSize:12,fontWeight:900,color:"#fff",border:"none"}}>新增</button>
          </div>
        </div>
        {bonusTasks.length===0&&<div style={{textAlign:"center",color:"#c0a080",fontWeight:800,fontSize:13,padding:12}}>還沒有挑戰任務</div>}
        {bonusTasks.map(t=>(
          <div key={t.id} style={{display:"flex",alignItems:"center",gap:10,
            ...bub(t.ok?C.yellow:t.done?C.green:C.light,18),padding:"12px 14px",marginBottom:8,border:"none"}}>
            <span style={{flex:1,fontWeight:800,fontSize:13,color:C.brown}}>{t.label}</span>
            <span style={{...bub(C.peach),borderRadius:999,padding:"2px 9px",fontSize:11,fontWeight:900,color:C.brown}}>+{t.pts}⭐</span>
            {t.ok?<button className="btn" onClick={()=>setBonusTasks(ts=>ts.map(b=>b.id===t.id?{...b,ok:false}:b))}
                style={{...bub(C.card),borderRadius:999,padding:"5px 10px",fontSize:11,fontWeight:900,color:C.soft,border:"none"}}>取消</button>
              :t.done?<button className="btn" onClick={()=>{setBonusTasks(ts=>ts.map(b=>b.id===t.id?{...b,ok:true}:b));grantStarsOnce("bonus-"+t.id,t.pts,"complete_task",{pet:profile.petType,task:t.id,taskLabel:t.label,mode:"parent_bonus"});}}
                style={{...bub(C.orange),borderRadius:999,padding:"5px 12px",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>確認</button>
              :<span style={{fontSize:11,color:"#c0a080",fontWeight:800}}>等待中</span>}
            <button className="btn" onClick={()=>setBonusTasks(ts=>ts.filter(b=>b.id!==t.id))}
              style={{...bub(C.red),borderRadius:10,padding:"4px 8px",fontSize:11,fontWeight:900,color:"#c03030",border:"none"}}>✕</button>
          </div>))}
      </>}

      {ptab==="wish"&&<>
        <div data-parent-wish-management style={{...bub("#FFF8E8",18),padding:"12px 14px",fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.65,marginBottom:12,border:"none"}}>
          願望管理集中在這裡：寶貝的願望用來設定目標，家庭長期願望用來放家裡願意一起完成的約定。
        </div>
        <div data-parent-child-wish-section style={{...bub(C.card,18),padding:"12px 14px",marginBottom:12,border:"1px solid rgba(116,75,35,.10)"}}>
          <div style={{fontSize:14,fontWeight:950,color:C.brown,marginBottom:4}}>寶貝現在的願望</div>
          <div style={{fontSize:10,fontWeight:850,color:C.soft,lineHeight:1.6,marginBottom:10}}>查看孩子提出的願望，並設定需要累積的星星。</div>
          {normalizeWishesV13(wishes).filter(w=>w.status!==WISH_STATUS.COMPLETED).length===0&&
            <div style={{textAlign:"center",color:"#c0a080",fontWeight:800,fontSize:13,padding:16}}>還沒有正在進行的願望。</div>}
          {normalizeWishesV13(wishes).filter(w=>w.status!==WISH_STATUS.COMPLETED).map(w=>(
            <div key={w.id} style={{...bub(w.status===WISH_STATUS.READY_FOR_PARENT?C.green:w.status===WISH_STATUS.CHANGE_REQUESTED?C.pink:C.light,18),padding:"12px 14px",marginBottom:9,border:"none"}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <span style={{fontSize:24}}>{w.icon||w.emoji||"🌟"}</span>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:900,fontSize:13,color:C.brown}}>{w.name||w.label}</div>
                  <div style={{fontSize:10,color:C.soft,fontWeight:800,marginTop:2}}>
                    {w.status===WISH_STATUS.WAITING_PARENT_APPROVAL?"等待設定努力目標"
                      :w.status===WISH_STATUS.CHANGE_REQUESTED?"想換成：「"+(w.pendingName||w.name)+"」"
                      :w.status===WISH_STATUS.READY_FOR_PARENT?"願望達成，等爸爸媽媽知道"
                      :w.status===WISH_STATUS.WAITING_FULFILLMENT?"等待願望實現"
                      :"願望屋星星 "+wishHouseStars+" / 目標 "+(w.targetStars||0)+" ⭐"}
                  </div>
                </div>
              </div>
              {(w.status===WISH_STATUS.WAITING_PARENT_APPROVAL||w.status===WISH_STATUS.CHANGE_REQUESTED)&&<div style={{marginTop:10}}>
                {w.legacyTargetStars&&<div style={{fontSize:10,fontWeight:850,color:C.soft,marginBottom:7}}>舊願望參考：{w.legacyTargetStars}⭐</div>}
                {wishDailyStars>0&&wishTargetDraft>0&&<div data-parent-wish-days style={{fontSize:11,fontWeight:900,color:C.brown,lineHeight:1.6,marginBottom:8}}>
                  小約定每天最多 {wishDailyStars}⭐，{wishTargetDraft}⭐ 最快大約 {Math.ceil(wishTargetDraft/wishDailyStars)} 天
                </div>}
                <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
                  {WISH_TARGET_OPTIONS.map(v=><button key={v} className="btn" onClick={()=>setWishTargetDraft(v)}
                    style={{...bub(wishTargetDraft===v?C.yellow:C.card,999),padding:"6px 9px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>{v}⭐</button>)}
                  <input type="number" min="1" inputMode="numeric" value={wishTargetDraft} onChange={e=>setWishTargetDraft(Number(e.target.value))}
                    style={{...bub(C.card,999),width:70,padding:"6px 9px",fontSize:11,fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
                  <button className="btn" onClick={()=>w.status===WISH_STATUS.CHANGE_REQUESTED?approveWishChange(w.id,wishTargetDraft):approvePersonalWishTarget(w.id,wishTargetDraft)}
                    style={{...bub(C.orange,999),padding:"7px 13px",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>{w.status===WISH_STATUS.CHANGE_REQUESTED?"同意更新":"設定目標"}</button>
                </div>
              </div>}
              <input maxLength={50} value={w.familyNote||""} onChange={e=>setWishes(ws=>normalizeWishesV13(ws).map(x=>x.id===w.id?{...x,familyNote:e.target.value.slice(0,50)}:x))} placeholder="給寶貝的一句話（選填）"
                style={{...bub(C.card,14),width:"100%",padding:"8px 10px",fontSize:11,fontWeight:850,color:C.brown,border:"none",marginTop:9}}/>
              {w.status===WISH_STATUS.READY_FOR_PARENT&&<button className="btn" onClick={()=>acknowledgePersonalWish(w.id)}
                style={{...bub(C.orange,999),width:"100%",padding:"9px 0",fontSize:12,fontWeight:900,color:"#fff",border:"none",marginTop:10}}>我知道了</button>}
              {w.status===WISH_STATUS.WAITING_FULFILLMENT&&<button className="btn" onClick={()=>fulfillPersonalWish(w.id)}
                style={{...bub(C.green,999),width:"100%",padding:"9px 0",fontSize:12,fontWeight:900,color:C.brown,border:"none",marginTop:10}}>我們完成願望了！</button>}
            </div>))}
        </div>
        <div data-parent-long-term-reward-section style={{...bub(C.light,18),padding:"12px 14px",marginBottom:12,border:"none"}}>
          <div style={{fontSize:14,fontWeight:900,color:C.brown,marginBottom:4}}>我們一起期待的事</div>
          <div style={{fontSize:10,fontWeight:850,color:C.soft,lineHeight:1.6,marginBottom:10}}>放入家裡願意一起完成的長期目標。最多放 3 個正在進行的願望。</div>
          <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
            <input value={promiseIcon} onChange={e=>setPromiseIcon(e.target.value)} maxLength={2}
              style={{...bub(C.card,14),width:45,padding:"8px 6px",fontSize:20,textAlign:"center",border:"none"}}/>
            <input value={promiseName} onChange={e=>setPromiseName(e.target.value)} placeholder="一起去吃冰淇淋" maxLength={20}
              style={{...bub(C.card,14),flex:"1 1 160px",padding:"9px 10px",fontSize:12,fontWeight:900,color:C.brown,border:"none"}}/>
            <input type="number" min="1" inputMode="numeric" value={promiseCost} onChange={e=>setPromiseCost(Number(e.target.value))}
              style={{...bub(C.card,14),width:68,padding:"9px 8px",fontSize:12,fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
            <input value={promiseNote} onChange={e=>setPromiseNote(e.target.value.slice(0,50))} placeholder="家庭小約定（選填）" maxLength={50}
              style={{...bub(C.card,14),flex:"1 1 100%",padding:"9px 10px",fontSize:11,fontWeight:850,color:C.brown,border:"none"}}/>
            <button className="btn" onClick={()=>{if(createFamilyPromise(promiseName,promiseIcon,promiseCost,promiseNote)){setPromiseName("");setPromiseIcon("🍦");setPromiseCost(20);setPromiseNote("");}}}
              style={{...bub(C.orange,999),padding:"9px 13px",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>新增</button>
          </div>
        </div>
        {(familyPromises||[]).filter(p=>p.active!==false).map(p=><div key={p.id} style={{...bub(C.card,16),padding:"10px 12px",marginBottom:8,border:"none",display:"flex",alignItems:"center",gap:9}}>
          <span style={{fontSize:22}}>{p.icon||"🌟"}</span>
          <div style={{flex:1}}><div style={{fontSize:12,fontWeight:900,color:C.brown}}>{p.name}</div><div style={{fontSize:10,fontWeight:850,color:C.soft}}>需要 {p.costStars} ⭐</div></div>
          <button className="btn" onClick={()=>setFamilyPromises(ps=>ps.map(x=>x.id===p.id?{...x,active:false}:x))}
            style={{...bub(C.red,999),padding:"6px 10px",fontSize:10,fontWeight:900,color:"#c03030",border:"none"}}>停用</button>
        </div>)}
        {(familyPromiseRequests||[]).filter(r=>r.status!==FAMILY_PROMISE_STATUS.COMPLETED).length>0&&<div style={{fontSize:11,fontWeight:900,color:C.brown,margin:"13px 0 8px"}}>孩子選擇的長期獎勵</div>}
        {(familyPromiseRequests||[]).filter(r=>r.status!==FAMILY_PROMISE_STATUS.COMPLETED).map(r=><div key={r.id} style={{...bub(r.status===FAMILY_PROMISE_STATUS.REQUESTED?C.yellow:C.green,16),padding:"10px 12px",marginBottom:8,border:"none"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:21}}>{r.icon||"🌟"}</span><div style={{flex:1,fontSize:12,fontWeight:900,color:C.brown}}>{r.name}</div></div>
          <div style={{display:"flex",gap:7,marginTop:8}}>
            {r.status===FAMILY_PROMISE_STATUS.REQUESTED&&<button className="btn" onClick={()=>updateFamilyPromiseRequest(r.id,FAMILY_PROMISE_STATUS.WAITING_FULFILLMENT)}
              style={{...bub(C.orange,999),flex:1,padding:"8px 0",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>同意這個願望</button>}
            <button className="btn" onClick={()=>updateFamilyPromiseRequest(r.id,FAMILY_PROMISE_STATUS.COMPLETED)}
              style={{...bub(C.green,999),flex:1,padding:"8px 0",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>完成獎勵</button>
          </div>
        </div>)}
      </>}

      {ptab==="promise"&&<>
        <div style={{...bub(C.light,18),padding:"12px 14px",marginBottom:12,border:"none"}}>
          <div style={{fontSize:14,fontWeight:900,color:C.brown,marginBottom:4}}>🏡 我們家的約定</div>
          <div style={{fontSize:10,fontWeight:850,color:C.soft,lineHeight:1.6,marginBottom:10}}>最多放 3 個正在進行的約定。這不是商店，是全家一起完成的小承諾。</div>
          <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
            <input value={promiseIcon} onChange={e=>setPromiseIcon(e.target.value)} maxLength={2}
              style={{...bub(C.card,14),width:45,padding:"8px 6px",fontSize:20,textAlign:"center",border:"none"}}/>
            <input value={promiseName} onChange={e=>setPromiseName(e.target.value)} placeholder="一起去吃冰淇淋" maxLength={20}
              style={{...bub(C.card,14),flex:"1 1 160px",padding:"9px 10px",fontSize:12,fontWeight:900,color:C.brown,border:"none"}}/>
            <input type="number" min="1" inputMode="numeric" value={promiseCost} onChange={e=>setPromiseCost(Number(e.target.value))}
              style={{...bub(C.card,14),width:68,padding:"9px 8px",fontSize:12,fontWeight:900,color:C.brown,border:"none",textAlign:"center"}}/>
            <input value={promiseNote} onChange={e=>setPromiseNote(e.target.value.slice(0,50))} placeholder="家庭小約定（選填）" maxLength={50}
              style={{...bub(C.card,14),flex:"1 1 100%",padding:"9px 10px",fontSize:11,fontWeight:850,color:C.brown,border:"none"}}/>
            <button className="btn" onClick={()=>{if(createFamilyPromise(promiseName,promiseIcon,promiseCost,promiseNote)){setPromiseName("");setPromiseIcon("🍦");setPromiseCost(20);setPromiseNote("");}}}
              style={{...bub(C.orange,999),padding:"9px 13px",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>新增</button>
          </div>
        </div>
        {(familyPromises||[]).filter(p=>p.active!==false).map(p=><div key={p.id} style={{...bub(C.card,16),padding:"10px 12px",marginBottom:8,border:"none",display:"flex",alignItems:"center",gap:9}}>
          <span style={{fontSize:22}}>{p.icon||"🏡"}</span>
          <div style={{flex:1}}><div style={{fontSize:12,fontWeight:900,color:C.brown}}>{p.name}</div><div style={{fontSize:10,fontWeight:850,color:C.soft}}>需要 {p.costStars} ⭐</div></div>
          <button className="btn" onClick={()=>setFamilyPromises(ps=>ps.map(x=>x.id===p.id?{...x,active:false}:x))}
            style={{...bub(C.red,999),padding:"6px 10px",fontSize:10,fontWeight:900,color:"#c03030",border:"none"}}>收起</button>
        </div>)}
        {(familyPromiseRequests||[]).filter(r=>r.status!==FAMILY_PROMISE_STATUS.COMPLETED).length>0&&<div style={{fontSize:11,fontWeight:900,color:C.brown,margin:"13px 0 8px"}}>孩子選擇的約定</div>}
        {(familyPromiseRequests||[]).filter(r=>r.status!==FAMILY_PROMISE_STATUS.COMPLETED).map(r=><div key={r.id} style={{...bub(r.status===FAMILY_PROMISE_STATUS.REQUESTED?C.yellow:C.green,16),padding:"10px 12px",marginBottom:8,border:"none"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:21}}>{r.icon||"🏡"}</span><div style={{flex:1,fontSize:12,fontWeight:900,color:C.brown}}>{r.name}</div></div>
          <div style={{display:"flex",gap:7,marginTop:8}}>
            {r.status===FAMILY_PROMISE_STATUS.REQUESTED&&<button className="btn" onClick={()=>updateFamilyPromiseRequest(r.id,FAMILY_PROMISE_STATUS.WAITING_FULFILLMENT)}
              style={{...bub(C.orange,999),flex:1,padding:"8px 0",fontSize:11,fontWeight:900,color:"#fff",border:"none"}}>❤️ 好，我們約好了</button>}
            <button className="btn" onClick={()=>updateFamilyPromiseRequest(r.id,FAMILY_PROMISE_STATUS.COMPLETED)}
              style={{...bub(C.green,999),flex:1,padding:"8px 0",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>我們完成了！</button>
          </div>
        </div>)}
      </>}

      {ptab==="music"&&<>
        <div style={{...bub(C.light,20),padding:"20px 16px",textAlign:"center",border:"none"}}>
          <div style={{fontSize:40,marginBottom:10}}>🎵</div>
          <div style={{fontSize:15,fontWeight:900,color:C.brown,marginBottom:6}}>背景音樂</div>
          <div style={{fontSize:11,color:C.soft,fontWeight:800,marginBottom:20}}>動森風輕音樂</div>
          <button className="btn" onClick={()=>{
            const next=!musicOn;setMusicOn(next);
            if(next){Audio.startMusic(true);toast2("🎵 音樂開啟！");}
            else{Audio.stopMusic();toast2("🔇 音樂關閉");}
          }} style={{...bub(musicOn?C.yellow:C.light),borderRadius:999,
            padding:"14px 32px",fontSize:16,fontWeight:900,color:C.brown,
            border:"none",boxShadow:musicOn?"0 5px 0 rgba(180,120,0,.2)":"0 3px 0 rgba(0,0,0,.1)"}}>
            {musicOn?"🎵 音樂開啟":"🔇 音樂關閉"}
          </button>
          <div style={{fontSize:10,color:C.soft,fontWeight:800,marginTop:12}}>
            第一次需要點一下畫面才能播放
          </div>
        </div>
      </>}

      {ptab==="reset"&&<>
        <div style={{...bub("#F7FAFF",20),padding:"18px 16px",marginBottom:18,border:"2px solid rgba(139,197,232,.24)"}}>
          <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:8}}>
            <span style={{fontSize:26}}>☁️</span>
            <div>
              <div style={{fontSize:15,fontWeight:900,color:C.brown}}>資料備份與雲端同步</div>
              <div style={{fontSize:10,color:C.soft,fontWeight:800}}>Google 登入與家長 PIN 是分開的。</div>
            </div>
          </div>
          <div style={{fontSize:11,fontWeight:900,color:C.brown,lineHeight:1.8,marginBottom:10}}>
            {googleConnected
              ?<>✅ Google 已連結<br/>☁️ 雲端同步：{cloudStatusLabel}<br/>💾 本機資料仍會優先保存</>
              :<>🔐 尚未連結 Google<br/>💾 遊戲紀錄目前只保存在這台裝置</>}
          </div>
          {googleConnected&&<div style={{...bub(C.card,16),padding:"10px 11px",marginBottom:10,border:"1px solid rgba(116,75,35,.10)"}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",marginBottom:6}}>
              <span style={{fontSize:11,fontWeight:900,color:C.soft}}>雲端同步</span>
              <span style={{fontSize:10,fontWeight:900,color:cloudStatusColor}}>
                {cloudMainStatus.icon} {cloudMainStatus.title}
              </span>
            </div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.55,marginBottom:9}}>
              {cloudMainStatus.body}<br/>
              {cloudState.lastError&&DEVELOPER_MODE?"錯誤："+(cloudState.lastError.code||cloudState.lastError.message||"unknown"):"不會因同步失敗清除本機資料。"}
            </div>
            {cloudState.confirmationRequired
              ?<div>
                <div style={{...bub("#FFF9E8",14),padding:"10px 11px",fontSize:10,fontWeight:900,color:C.brown,lineHeight:1.65,marginBottom:8,border:"1px solid rgba(245,166,35,.22)",position:"relative"}}>
                  <button className="btn" onClick={prepareCloudBackup}
                    disabled={cloudButtonDisabled}
                    style={{...bub("#fff",999),position:"absolute",right:8,top:8,padding:"5px 8px",fontSize:9,fontWeight:900,color:C.soft,border:"1px solid rgba(139,197,232,.28)"}}>重新掃描</button>
                  <div style={{paddingRight:70}}>
                    {cloudState.confirmationMode==="choose_candidate"
                      ?<>找到多份遊戲進度。<br/>請選擇要保存哪一份。</>
                      :cloudState.confirmationMode==="binding_changed"
                        ?<>偵測到這台裝置的遊戲進度已變更。<br/>為保護雲端資料，請重新確認。</>
                        :<>準備備份這個家庭的遊戲進度。<br/>確認後，會安全保存到目前登入的 Google 帳號。</>}
                  </div>
                </div>
                {cloudLocalCandidates.length>0
                  ?<div ref={cloudCandidateListRef} data-candidate-list="cloud-save-first-backup">
                  {cloudLocalCandidates.map(c=>{
                    const selected=selectedCloudCandidate&&selectedCloudCandidate.candidateId===c.candidateId;
                    const expanded=cloudExpandedCandidateId===c.candidateId;
                    return <div key={c.candidateId} data-candidate-id={c.candidateId} role="button" tabIndex={0} aria-pressed={selected?"true":"false"} onClick={(e)=>{if(e.nativeEvent&&e.nativeEvent.cloudCandidateHandled)return;if(e.target&&e.target.closest&&e.target.closest("[data-action='toggle-details']"))return;if(e.nativeEvent)e.nativeEvent.cloudCandidateHandled=true;applyCloudCandidateSelection(c.candidateId,{eventTarget:e.target&&e.target.tagName||"REACT",currentTarget:"CARD_REACT"});}} onKeyDown={(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();applyCloudCandidateSelection(c.candidateId,{eventTarget:"KEYBOARD",currentTarget:"CARD"});}}}
                    style={{...bub(selected?"#FFF8E6":C.card,14),padding:"10px 11px",marginBottom:8,border:selected?"2px solid "+C.orange:"1px solid rgba(116,75,35,.10)",boxShadow:selected?"0 8px 20px rgba(245,166,35,.14)":"none",cursor:"pointer"}}>
                    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",marginBottom:5}}>
                      <div style={{fontSize:12,fontWeight:900,color:C.brown}}>{cloudLocalCandidates.length===1?"家庭遊戲進度":"遊戲進度"}</div>
                      {selected&&<div style={{fontSize:10,fontWeight:900,color:C.orange}}>✓ 已選取</div>}
                    </div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap",margin:"0 0 5px"}}>
                      {c.isLatestCandidate&&<span style={{...bub("#EAF8EE",999),padding:"3px 7px",fontSize:9,fontWeight:900,color:"#2A7A3B"}}>目前最新進度</span>}
                      {c.suspectedTest&&<span style={{...bub("#FFF1D8",999),padding:"3px 7px",fontSize:9,fontWeight:900,color:C.orange}}>可能是舊版測試資料</span>}
                    </div>
                    {cloudCandidateSummary(c.summary).map(line=><div key={line} style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.55}}>{line}</div>)}
                    <div style={{fontSize:10,fontWeight:900,color:c.isLatestCandidate?"#2A7A3B":C.soft,marginTop:5}}>{c.isLatestCandidate?"狀態：目前裝置最新資料":"狀態：不是目前裝置最新資料"}</div>
                    {c.suspectedTest&&<div style={{fontSize:10,fontWeight:900,color:C.orange,marginTop:4}}>請家長確認是否為要備份的進度，不會自動刪除或合併。</div>}
                    <button className="btn" data-action="toggle-details" onClick={(e)=>{e.stopPropagation();setCloudExpandedCandidateId(expanded?"":c.candidateId);}}
                      style={{...bub("#F7FAFF",999),width:"100%",padding:"7px 6px",fontSize:10,fontWeight:900,color:C.soft,border:"1px solid rgba(139,197,232,.28)",marginTop:8}}>{expanded?"收合內容":"查看內容"}</button>
                    {expanded&&<div style={{...bub("#FFFCF5",12),padding:"8px 9px",marginTop:8,border:"1px solid rgba(116,75,35,.08)"}}>
                      {cloudCandidateDetail(c).map((lines,idx)=><div key={idx} style={{padding:idx? "8px 0 0":"0",borderTop:idx?"1px dashed rgba(116,75,35,.12)":"none"}}>
                        {lines.map(line=><div key={line} style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.55}}>{line}</div>)}
                      </div>)}
                    </div>}
                  </div>})}
                  </div>
                  :<div style={{fontSize:10,fontWeight:900,color:C.soft,marginBottom:8}}>這台裝置的遊戲資料需要確認，暫時不會上傳。</div>}
                {cloudState.selectedCandidateSummary&&<div style={{...bub("#F7FAFF",14),padding:"10px 11px",fontSize:10,fontWeight:900,color:C.brown,lineHeight:1.6,marginBottom:8,border:"1px solid rgba(139,197,232,.28)"}}>
                  <div style={{marginBottom:4}}>準備備份這份遊戲進度：</div>
                  {cloudCandidateSummary(cloudState.selectedCandidateSummary).map(line=><div key={line}>{line}</div>)}
                </div>}
                <div style={{display:"grid",gridTemplateColumns:"1fr",gap:8,marginBottom:8}}>
                  <button className="btn" onClick={confirmSelectedCloudCandidate}
                    disabled={!canConfirmCloudCandidate}
                    style={{...bub(C.orange,999),minHeight:48,padding:"11px 6px",fontSize:14,fontWeight:900,color:"#fff",border:"none",opacity:canConfirmCloudCandidate?1:0.55}}>確認並開始備份</button>
                </div>
              </div>
              :cloudState.status==="cloud_available"||cloudState.status==="waiting_choice"||cloudState.status==="conflict"
              ?<div>
                <CloudCompare disabled={cloudButtonDisabled} onChoose={choice=>resolveCloudConflict&&resolveCloudConflict(choice)}/>
                <button className="btn" onClick={()=>resolveCloudConflict&&resolveCloudConflict("later")}
                  disabled={cloudButtonDisabled}
                  style={{...bub("#F7FAFF",999),width:"100%",padding:"8px 6px",fontSize:10,fontWeight:900,color:C.soft,border:"1px solid rgba(139,197,232,.28)",marginBottom:8}}>稍後再決定</button>
              </div>
              :<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
                <button className="btn" onClick={runManualCloudBackup}
                  disabled={cloudButtonDisabled}
                  style={{...bub(C.orange,999),padding:"9px 6px",fontSize:10,fontWeight:900,color:"#fff",border:"none"}}>{cloudState.status==="failed"?"重新嘗試同步":"立即備份"}</button>
                <button className="btn" onClick={runCloudRestore}
                  disabled={cloudButtonDisabled||!cloudState.hasRemote}
                  style={{...bub(C.light,999),padding:"9px 6px",fontSize:10,fontWeight:900,color:C.brown,border:"none",opacity:cloudState.hasRemote?1:.55}}>從雲端還原</button>
              </div>}
            <button className="btn" onClick={runCloudInitialCheck}
              disabled={cloudButtonDisabled}
              style={{...bub("#F7FAFF",999),width:"100%",padding:"8px 6px",fontSize:10,fontWeight:900,color:C.soft,border:"1px solid rgba(139,197,232,.28)"}}>
              重新檢查雲端狀態
            </button>
          </div>}
          {googleError&&DEVELOPER_MODE&&<div style={{fontSize:10,fontWeight:800,color:"#b45454",marginBottom:8,wordBreak:"break-word"}}>{googleError}</div>}
          {googleConnected
            ?<button className="btn" onClick={googleLogout}
              style={{...bub(C.light,999),width:"100%",padding:"11px 12px",fontSize:12,fontWeight:900,color:C.brown,border:"none"}}>登出 Google</button>
            :<button className="btn" onClick={startSupabaseGoogleLogin}
              disabled={googleLoadState==="loading"}
              style={{...bub(googleLoadState==="loading"?C.light:C.orange,999),width:"100%",padding:"11px 12px",fontSize:12,fontWeight:900,color:googleLoadState==="loading"?C.soft:"#fff",border:"none"}}>
              {googleLoadState==="loading"?"Google 登入準備中…":"使用 Google 登入"}
            </button>}
        </div>
        <div style={{...bub("#EEF8FF",20),padding:"18px 16px",marginBottom:18,border:"none"}}>
          <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:7}}>
            <span style={{fontSize:28}}>💾</span>
            <div><div style={{fontSize:15,fontWeight:900,color:C.brown}}>存檔備份</div>
              <div style={{fontSize:10,color:C.soft,fontWeight:800}}>匯出 JSON / 匯入 JSON，保護目前裝置裡的資料。</div></div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
            <button className="btn" onClick={exportBackup}
              style={{...bub(C.yellow),padding:"11px 4px",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>⬇️ 匯出備份 JSON</button>
            <button className="btn" onClick={()=>backupInputRef.current&&backupInputRef.current.click()}
              style={{...bub(C.light),padding:"11px 4px",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>⬆️ 匯入備份 JSON</button>
          </div>
          <input ref={backupInputRef} type="file" accept=".json,application/json" onChange={importBackup} style={{display:"none"}}/>
          {backupMsg&&<div style={{fontSize:10,fontWeight:900,color:backupMsg.startsWith("✅")?"#2A7A3B":"#C23B3B",textAlign:"center",marginTop:9}}>{backupMsg}</div>}
        </div>
        <div style={{...bub("#FFF8E8",20),padding:"18px 16px",marginBottom:18,border:"2px solid rgba(245,166,35,.18)"}}>
          <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:8}}>
            <span style={{fontSize:26}}>🎁</span>
            <div>
              <div style={{fontSize:15,fontWeight:900,color:C.brown}}>禮物密碼箱</div>
              <div style={{fontSize:10,color:C.soft,fontWeight:800}}>輸入禮物密碼，可以領取特別禮物。</div>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:8,alignItems:"center"}}>
            <input value={giftCode} onChange={e=>setGiftCode(e.target.value)} placeholder="請輸入禮物密碼"
              style={{...bub(C.card,14),padding:"11px 12px",fontSize:12,fontWeight:900,color:C.brown,border:"none",textTransform:"uppercase"}}/>
            <button className="btn" onClick={redeemGiftCode}
              style={{...bub(C.orange,999),padding:"11px 13px",fontSize:11,fontWeight:900,color:"#fff",border:"none",whiteSpace:"nowrap"}}>
              打開密碼箱
            </button>
          </div>
          {giftCodeMsg&&<div style={{fontSize:10,fontWeight:900,color:giftCodeMsg.startsWith("🎁")?"#2A7A3B":"#C23B3B",textAlign:"center",marginTop:9}}>{giftCodeMsg}</div>}
        </div>
        <div style={{...bub("#F8F0FF",20),padding:"18px 16px",marginBottom:20,border:"2px solid rgba(150,96,208,.16)"}}>
          <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:8}}>
            <span style={{fontSize:24}}>💌</span>
            <div>
              <div style={{fontSize:15,fontWeight:900,color:C.brown}}>告訴 Maggie Lab</div>
              <div style={{fontSize:10,color:C.soft,fontWeight:800,lineHeight:1.6}}>有任何想法，<br/>都歡迎和 Maggie Lab 分享 ❤️</div>
            </div>
          </div>
          <a href="https://forms.gle/p1CtL45E7AC34ztG6" target="_blank" rel="noopener noreferrer"
            style={{...bub(C.orange,999),display:"block",textAlign:"center",padding:"11px 12px",fontSize:12,fontWeight:900,color:"#fff",textDecoration:"none",border:"none"}}>
            💌 開啟回饋表單
          </a>
        </div>
        <div style={{height:1,background:"rgba(120,90,55,.12)",margin:"2px 0 18px"}}/>
        <div style={{...bub("#FFF8E8",20),padding:"18px 16px",marginBottom:20,border:"2px solid rgba(245,166,35,.22)"}}>
          <div style={{display:"flex",alignItems:"flex-start",gap:10}}>
            <span style={{fontSize:24}}>🔒</span>
            <div>
              <div style={{fontSize:14,fontWeight:900,color:C.brown,marginBottom:4}}>資料與隱私</div>
              <div style={{fontSize:11,color:C.soft,fontWeight:800,lineHeight:1.7}}>
                遊戲進度會先保存在目前裝置。<br/><br/>
                家長若選擇 Google 登入並建立雲端備份，<br/>
                家庭遊戲進度會安全保存至雲端。<br/><br/>
                為了改善遊戲體驗，我們可能記錄不含姓名、<br/>
                願望內容或日記文字的基本使用事件，<br/>
                例如功能是否被使用與錯誤狀況。<br/><br/>
                Maggie Lab 不會將孩子的姓名、<br/>
                願望文字或日記內容用於使用分析。
              </div>
            </div>
          </div>
        </div>
        {DEVELOPER_MODE&&<div style={{...bub("#F7FAFF",20),padding:"15px 14px",marginBottom:14,border:"none"}}>
          <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:9}}>
            <span style={{fontSize:24}}>🩺</span>
            <div>
              <div style={{fontSize:14,fontWeight:900,color:C.brown}}>Health Check</div>
              <div style={{fontSize:10,color:C.soft,fontWeight:800}}>給家長 / Debug 使用，孩子頁不顯示</div>
            </div>
          </div>
          {[
            ["Version",APP_VERSION],
            ["Login","本機模式（尚未登入）"],
            ["Cloud Save","Cloud Save V1（Staging / Gate Review）"],
            ["Analytics","Apps Script endpoint 保留"]
          ].map(([k,v])=>(
            <div key={k} style={{display:"flex",justifyContent:"space-between",gap:10,
              fontSize:10,fontWeight:900,color:C.soft,padding:"4px 0",borderTop:"1px solid rgba(100,70,30,.06)"}}>
              <span>{k}</span><span style={{color:C.brown,textAlign:"right"}}>{v}</span>
            </div>
          ))}
        </div>}
        <div style={{height:1,background:"rgba(120,90,55,.12)",margin:"2px 0 18px"}}/>
        <div style={{fontSize:11,fontWeight:900,color:"#b66",margin:"10px 0 8px"}}>Danger Zone</div>
        <div style={{...bub("#fffafa",18),padding:"12px 12px",marginBottom:10,textAlign:"left",border:"1px solid rgba(204,51,51,.14)",background:"#fffafa"}}>
          <div style={{fontSize:12,fontWeight:900,color:"#b66",marginBottom:4}}>重新開始這個王國</div>
          <div style={{fontSize:10,color:"#999",fontWeight:800,lineHeight:1.6}}>
            會刪除本機星星、小約定、寵物、願望等資料。操作前系統會建立 Safe Snapshot，並需要二次確認。
          </div>
        </div>
        {!rst
          ?<button className="btn" onClick={()=>setRst(true)}
            style={{background:"transparent",width:"100%",padding:"8px 0",borderRadius:999,
              fontSize:11,fontWeight:900,color:"#b66",border:"1px solid rgba(204,51,51,.22)"}}>重新開始這個王國</button>
          :<>
            <div style={{background:"#fff0f0",borderRadius:16,padding:"12px",marginBottom:10,
              textAlign:"center",fontSize:12,fontWeight:900,color:"#cc3333"}}>確定嗎？所有資料都會消失！😢</div>
            <button className="btn" onClick={()=>{
              backupLocalStorageSnapshot("manual-reset-before-clear");
              localStorage.removeItem(storageKey||"habitKingdom");
              if(playerId)["lastLogin_hk","lastStreak_hk","musicOn_hk","sfxOn_hk","weather_hk","parkPetPan_hk","parkKidPan_hk","parkOwnerPos_hk"].forEach(k=>localStorage.removeItem(k+"_"+playerId));
              const fam=readFamily();
              if(fam){
                const nextPlayers=fam.players.filter(p=>p.id!==playerId);
                if(nextPlayers.length===0){
                  getPetHabitSaveKeys().forEach(k=>localStorage.removeItem(k));
                }else saveFamily({...fam,activePlayerId:nextPlayers[0].id,players:nextPlayers});
              }else{
                getPetHabitSaveKeys().forEach(k=>localStorage.removeItem(k));
              }
              window.location.reload();
            }}
              style={{...bub("#FF6060"),width:"100%",padding:"13px 0",borderRadius:999,
                fontSize:14,fontWeight:900,color:"#fff",marginBottom:8,border:"none"}}>確定！清除所有資料</button>
            <button className="btn" onClick={()=>setRst(false)}
              style={{...bub(C.light),width:"100%",padding:"13px 0",borderRadius:999,
                fontSize:14,fontWeight:900,color:C.soft,border:"none"}}>取消</button>
          </>}
      </>}

      <div style={{textAlign:"center",marginTop:16,paddingTop:12,borderTop:"1px solid rgba(100,70,30,.08)"}}>
        <a href="https://www.facebook.com/share/18BJ3A8227/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer"
          style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:10,fontWeight:900,color:C.soft,textDecoration:"none"}}>
          Made with <span style={{color:"#D85B75"}}>♡</span> by <span style={{color:C.brown}}>Maggie Lab</span>
        </a>
      </div>

      <button className="btn" onClick={onClose}
        style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,
          fontSize:13,fontWeight:900,color:C.soft,marginTop:14,border:"none"}}>關閉</button>
    </Overlay>);
}

/* ═══════════════ LITTLE OWNER CLOSET PAGE ═══════════════ */
/* Updated by Claude on 2026/06/23
   Reason: Rebuilt the closet body per requirement #2 (紙娃娃式整套預覽). The old
   per-slot (上衣/褲子/鞋襪/髮型/配件) tab+grid picker is removed here because
   KID_ITEMS is now empty (clothing was fully de-listed from the shop this round,
   see SHOP MODAL comment) -- with no items, every tab rendered nothing but an
   empty "已擁有" base option and a dead-end "去商店收藏" card, which read as
   broken rather than intentional. This is replaced with a clean "整套造型包準備
   中" placeholder card. The large preview pane on the left is UNCHANGED (still
   ActiveKid → now showing the real PNG owner automatically) and is exactly the
   hook point for whole-outfit PNG packs later: each future pack becomes one
   selectable card in a row, tapping one re-points ActiveKid/OwnerImg at that
   pack's image instead of the base PNG. closetTab/setClosetTab/equipped/
   setEquipped/owned/equip/openShop props are all still accepted (zero call-site
   changes needed) but unused below until that content exists -- intentionally
   inert, not deleted, so wiring in real packs later is a small diff. */
function ClosetPage({profile,points,isTablet,closetTab,setClosetTab,equipped,setEquipped,owned,equip,openShop,setTab}){
  // Updated by Claude on 2026/06/23 / Reason: Rewrite for gender-based outfits and outfit detail page
  const playerGender=profile.gender||"girl";
  const OUTFITS=(playerGender==="boy"?OUTFIT_CLOTHES_BOY:OUTFIT_CLOTHES_GIRL)
    .filter(o=>owned.indexOf(o.id)>=0);
  const isPurchased=o=>owned.indexOf(o.id)>=0;

  /* Updated by Claude on 2026/06/24
     Reason: shared thumbnail renderer for both the closet grid and the detail
     page. Looks for a real asset at owner_<gender>_<outfitId> first — once art
     ships under that name it appears automatically, no further code changes.
     Until then, shows an on-brand "尚未上架" placeholder (soft Morandi tone +
     hanger icon) instead of a bare "?", so the empty state still looks designed
     rather than broken. */
  const OutfitThumb=({outfit,height,iconSize})=>{
    const key="owner_"+playerGender+"_"+outfit.id;
    const realArt=IMG[key];
    if(realArt)return <img src={realArt} onError={handleImgError} alt={outfit.label} draggable={false} style={{
      width:"100%",height,objectFit:"contain",userSelect:"none",pointerEvents:"none"}}/>;
    return <div style={{width:"100%",height,borderRadius:10,background:"linear-gradient(135deg,#F3ECE2,#E9DECF)",
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:4}}>
      <span style={{fontSize:iconSize,opacity:.55}}>👚</span>
      <span style={{fontSize:9,fontWeight:800,color:"#A8957C"}}>尚未上架</span>
    </div>;
  };

  // 若closetTab是某個outfit id，則顯示「穿衣褢」頁面（大圖預覽）
  if(closetTab&&closetTab.startsWith("detail_")){
    const outfitId=closetTab.substring(7);
    const outfit=OUTFITS.find(o=>o.id===outfitId);
    if(!outfit)return null;
    const p=isPurchased(outfit);
    
    return <div style={{padding:isTablet?"18px 22px 24px":"14px 14px 20px",maxWidth:480,margin:"0 auto"}}>
      <button className="btn" onClick={()=>setClosetTab(null)} style={{background:"none",border:"none",fontSize:14,fontWeight:900,color:C.soft,marginBottom:16,cursor:"pointer"}}>← 回衣櫃</button>
      <div style={{...cardS(C.light),padding:isTablet?"18px 14px":"14px 12px",marginBottom:14,textAlign:"center"}}>
        <div style={{opacity:p?1:.7,marginBottom:12}}>
          <OutfitThumb outfit={outfit} height={isTablet?300:240} iconSize={isTablet?56:44}/>
        </div>
        <div style={{fontSize:isTablet?18:16,fontWeight:900,color:C.brown,marginBottom:4}}>{outfit.label}</div>
        <button className="btn" onClick={()=>equip(outfit)} style={{...bub(equipped.outfit===outfit.id?C.light:C.orange),borderRadius:999,padding:equipped.outfit===outfit.id?"8px 20px":"12px 20px",fontSize:equipped.outfit===outfit.id?12:15,fontWeight:900,color:equipped.outfit===outfit.id?C.soft:"#fff",border:"none",width:"100%",boxShadow:equipped.outfit===outfit.id?"none":"0 5px 0 rgba(180,80,0,.25)"}}>
          {equipped.outfit===outfit.id?"脫下":"✨ 穿上"}
        </button>
      </div>
    </div>;
  }
  
  // 衣櫃列表頁面
  return <div style={{padding:isTablet?"18px 22px 24px":"14px 14px 20px",maxWidth:480,margin:"0 auto"}}>
    <div style={{fontSize:isTablet?20:18,fontWeight:900,color:C.brown,marginBottom:16}}>🪞 衣櫃</div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>
      {OUTFITS.length===0&&<div style={{gridColumn:"1 / -1",textAlign:"center",fontSize:13,fontWeight:900,color:C.soft,padding:"18px 8px"}}>還沒有衣櫃收藏。</div>}
      {OUTFITS.map(o=>{const p=isPurchased(o);return <button key={o.id} className="btn" onClick={()=>setClosetTab("detail_"+o.id)} style={{
        ...cardS(C.light),borderRadius:12,padding:12,display:"flex",flexDirection:"column",alignItems:"center",
        gap:4,minHeight:140,border:"2px solid "+C.butter,opacity:1,cursor:"pointer"}}>
        <OutfitThumb outfit={o} height={100} iconSize={28}/>
        <div style={{fontSize:10,fontWeight:900,color:C.brown}}>{o.label}</div>
        <div style={{fontSize:8,color:equipped.outfit===o.id?"#2a8a2a":C.soft,fontWeight:900}}>{equipped.outfit===o.id?"✓ 穿著中":"可穿上"}</div>
      </button>;})}
    </div>
  </div>;
}

function downloadFamilyBackup(setMessage){
  try{
    const saved={};
    getPetHabitSaveKeys().forEach(key=>{const value=localStorage.getItem(key);if(value!==null)saved[key]=value;});
    const payload={app:"Pet Habit Kingdom",version:1,appVersion:APP_VERSION,buildId:window.APP_BUILD_ID||"",exportedAt:new Date().toISOString(),localStorage:saved};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="pet-habit-backup-"+new Date().toISOString().slice(0,10)+".json";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    if(setMessage)setMessage("✅ 家庭備份已下載，可以前往新版匯入。");
    return true;
  }catch(e){if(setMessage)setMessage("❌ 匯出失敗，請再試一次。");return false;}
}

function useReturnPlatform({onSignedIn}={}){
  const [ready,setReady]=useState(false);
  const [authStatus,setAuthStatus]=useState({status:"unknown",sessionPresent:false});
  const callbackRef=useRef(onSignedIn);
  callbackRef.current=onSignedIn;
  useEffect(()=>{
    let cancelled=false,unsubscribe=null;
    const boot=window.PetHabitPlatform&&window.PetHabitPlatform.bootstrapPlatformFoundation;
    if(!boot){setReady(true);return;}
    boot({featureFlags:FEATURE_FLAGS}).then(()=>{
      if(cancelled)return;
      setReady(true);
      const debug=window.PetHabitPlatform.getSyncDebugState&&window.PetHabitPlatform.getSyncDebugState();
      const current=debug&&debug.authStatus||{status:"unknown",sessionPresent:false};
      setAuthStatus(current);
      if(current.status==="signed_in"&&callbackRef.current)callbackRef.current(current);
      if(window.PetHabitPlatform.subscribeAuthState){
        unsubscribe=window.PetHabitPlatform.subscribeAuthState(({status})=>{
          if(cancelled)return;
          const next=status||{status:"unknown",sessionPresent:false};
          setAuthStatus(next);
          if(next.status==="signed_in"&&callbackRef.current)callbackRef.current(next);
        });
      }
    }).catch(()=>{if(!cancelled)setReady(true);});
    return()=>{cancelled=true;if(typeof unsubscribe==="function")unsubscribe();};
  },[]);
  return {ready,authStatus};
}

function FirstEntryGateway({onCreate}){
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [familyName,setFamilyName]=useState("我的家庭");
  const [playerName,setPlayerName]=useState("");
  const [themeId,setThemeId]=useState("butter");
  const [officialEventsEnabled,setOfficialEventsEnabled]=useState(false);
  const recoveryStarted=useRef(false);
  const importInputRef=useRef(null);
  const recoverCloudFamily=async()=>{
    if(recoveryStarted.current)return;
    recoveryStarted.current=true;setBusy(true);setMessage("正在尋找原本的家庭…");
    try{
      const platform=window.PetHabitPlatform;
      const checked=platform&&platform.initialCloudSaveCheck?await platform.initialCloudSaveCheck():null;
      const cloudAvailable=checked&&checked.ok&&checked.data&&checked.data.mode==="cloud_available";
      if(cloudAvailable){
        setMessage("找到家庭資料，正在安全恢復…");
        const restored=await platform.restoreCloudSave();
        if(restored&&restored.ok&&readFamily()){setMessage("家庭已恢復，正在回到王國…");setTimeout(()=>location.reload(),350);return;}
        setMessage("雲端家庭恢復失敗，本機資料沒有被修改。請再試一次。");
      }else{
        const code=checked&&checked.error&&checked.error.code;
        if(code==="no_local_data")setMessage("目前沒有找到雲端家庭資料。你可以建立新的家庭。");
        else if(code==="not_signed_in")setMessage("Google 登入尚未完成，可以重新嘗試。");
        else setMessage("目前沒有找到可恢復的雲端家庭資料。你可以建立新的家庭。");
      }
    }catch(e){setMessage("暫時無法讀取雲端家庭。本機資料沒有被修改，可以重新嘗試。");}
    finally{setBusy(false);recoveryStarted.current=false;sessionStorage.removeItem("petHabitPlayerReturnPending");}
  };
  const {ready,authStatus}=useReturnPlatform({onSignedIn:recoverCloudFamily});
  const startLogin=()=>{
    setMessage("");setBusy(true);sessionStorage.setItem("petHabitPlayerReturnPending","true");
    const platform=window.PetHabitPlatform;
    if(!(platform&&platform.signInWithSupabaseGoogle)){setBusy(false);setMessage("Google 登入尚未準備完成，請重新整理後再試一次。");return;}
    platform.signInWithSupabaseGoogle().then(res=>{
      if(!(res&&res.ok)){setBusy(false);sessionStorage.removeItem("petHabitPlayerReturnPending");setMessage("Google 登入已取消或暫時失敗，可以重新嘗試。");}
    }).catch(()=>{setBusy(false);sessionStorage.removeItem("petHabitPlayerReturnPending");setMessage("Google 登入暫時失敗，可以重新嘗試。");});
  };
  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    if(ready&&params.get("return")==="google"&&authStatus.status!=="signed_in"){
      params.delete("return");history.replaceState(null,"",location.pathname+(params.toString()?"?"+params.toString():"")+location.hash);
      startLogin();
    }
  },[ready]);
  const importBackup=async(e)=>{const file=e.target.files&&e.target.files[0];e.target.value="";if(file)await importPetHabitBackupFile(file,setMessage);};
  return <div data-player-return-entry style={{minHeight:"100vh",padding:"28px 16px 40px",background:"linear-gradient(160deg,#FFF9EA,#FFFDF5,#F8F1FF)",...themeVars(themeId)}}>
    <div style={{...cardS("#FFFFFF"),width:"100%",maxWidth:470,margin:"0 auto",padding:"28px 20px 26px",border:"3px solid #E7CF78",boxShadow:"0 8px 0 rgba(151,112,46,.10),0 16px 34px rgba(116,75,35,.08)"}}>
      <div style={{textAlign:"center",marginBottom:20}}>
        <div style={{fontSize:46,marginBottom:5}}>🏠</div>
        <div style={{fontSize:25,fontWeight:950,color:C.brown}}>一起建立我們的家庭</div>
        <div style={{fontSize:12,fontWeight:850,color:C.soft,marginTop:7}}>先為孩子建立一位小主人，之後還可以加入其他家人</div>
      </div>
      <div style={{...bub("#FFF9E9",22),padding:"12px",border:"2px solid #F3DFB4",marginBottom:14}}>
        <div style={{...bub("#FFF8E0",18),padding:"13px 14px",border:"none",marginBottom:9}}>
          <div style={{fontSize:14,fontWeight:950,color:C.brown}}>① 第一次來到王國</div>
          <div style={{fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.55,marginTop:5}}>為孩子建立家庭、小主人和專屬房間。</div>
        </div>
        <div style={{...bub("#FFFFFF",18),padding:"14px",border:"none"}}>
          <div style={{fontSize:14,fontWeight:950,color:C.brown}}>② 回到原本的家庭</div>
          <div style={{fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.6,margin:"5px 0 10px"}}>以前有使用 Google 保存進度嗎？<br/>登入後，就能找回孩子、寵物和房間。</div>
          <button data-entry-google-login className="btn" disabled={busy||!ready} onClick={authStatus.status==="signed_in"?recoverCloudFamily:startLogin} style={{...bub("#FFF0B5",999),width:"100%",padding:"11px",fontSize:13,fontWeight:950,color:C.brown,border:"none",marginBottom:8,opacity:busy||!ready?0.62:1}}>{busy?"正在連接…":"使用 Google 找回家庭"}</button>
          <button data-entry-import-backup className="btn" onClick={()=>importInputRef.current&&importInputRef.current.click()} style={{width:"100%",padding:"7px",fontSize:11,fontWeight:900,color:C.soft,background:"transparent",border:"none",boxShadow:"none",textDecoration:"underline"}}>有以前的備份檔？從這裡恢復</button>
          <input ref={importInputRef} type="file" accept=".json,application/json" onChange={importBackup} style={{display:"none"}}/>
        </div>
      </div>
      <div role="status" aria-live="polite" style={{minHeight:message?32:0,fontSize:11,fontWeight:850,color:message.includes("失敗")?"#B64040":C.soft,textAlign:"center",lineHeight:1.5,marginBottom:message?8:0}}>{message}</div>
      <div style={{...bub("#FFF8E0",18),padding:"12px 14px",border:"none",marginBottom:10}}>
        <div style={{fontSize:11,fontWeight:900,color:C.soft,marginBottom:4}}>我們家的名稱</div>
        <input data-entry-family-name value={familyName} onChange={e=>setFamilyName(e.target.value)} maxLength={18} placeholder="我的家庭" style={{width:"100%",fontSize:16,fontWeight:950,color:C.brown,background:"transparent"}}/>
      </div>
      <div style={{...bub("#FFF8E0",18),padding:"12px 14px",border:"none",marginBottom:14}}>
        <div style={{fontSize:11,fontWeight:900,color:C.soft,marginBottom:4}}>孩子的小主人名字</div>
        <input data-entry-player-name value={playerName} onChange={e=>setPlayerName(e.target.value)} maxLength={12} placeholder="輸入名字" style={{width:"100%",fontSize:16,fontWeight:950,color:C.brown,background:"transparent"}}/>
      </div>
      <div style={{fontSize:12,fontWeight:950,color:C.soft,marginBottom:9}}>選一個喜歡的顏色</div>
      <div data-entry-theme-grid style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8,marginBottom:15}}>
        {THEME_COLORS.map(t=><button key={t.id} className="btn" onClick={()=>setThemeId(t.id)} style={{...bub(t.soft,15),padding:"10px 4px",color:t.dark,fontSize:10,fontWeight:950,border:"none",outline:themeId===t.id?"3px solid "+t.main:"none"}}><span style={{display:"inline-block",width:17,height:17,borderRadius:999,background:t.main,verticalAlign:"middle",marginRight:4}}/>{t.name}</button>)}
      </div>
      <label data-family-setup-official-events style={{...bub("#FFF8E8",17),padding:"11px 12px",marginBottom:14,border:"2px solid rgba(245,166,35,.18)",display:"flex",alignItems:"flex-start",gap:9,cursor:"pointer"}}>
        <input type="checkbox" checked={officialEventsEnabled} onChange={e=>setOfficialEventsEnabled(e.target.checked)} style={{width:20,height:20,marginTop:1,accentColor:C.orange,flex:"0 0 auto"}}/>
        <span><span style={{display:"block",fontSize:12,fontWeight:950,color:C.brown}}>🌞 偶爾收到王國小挑戰</span><span style={{display:"block",fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.5,marginTop:3}}>家長可以之後再開啟，也能隨時關閉。</span></span>
      </label>
      <button data-entry-create-family className="btn" onClick={()=>{if(!playerName.trim()){setMessage("請輸入小主人名字");return;}onCreate({familyName:familyName.trim()||"我的家庭",playerName:playerName.trim(),themeId,officialEventsEnabled});}} style={{...bub(C.orange,999),width:"100%",padding:"13px",fontSize:14,fontWeight:950,color:"#fff",border:"none"}}>建立家庭，一起出發</button>
    </div>
  </div>;
}

function LegacyMigrationPortal(){
  const exporterRef=useRef(null);
  if(!exporterRef.current&&window.PetHabitPlatform&&window.PetHabitPlatform.PlayerSaveExporter)exporterRef.current=new window.PetHabitPlatform.PlayerSaveExporter();
  const scan=()=>exporterRef.current&&exporterRef.current.discoverLocalSaveCandidates?exporterRef.current.discoverLocalSaveCandidates():{ok:false,data:[]};
  const [candidates,setCandidates]=useState(()=>{const r=scan();return r&&r.ok?r.data||[]:[];});
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [selectedId,setSelectedId]=useState(()=>candidates.length===1?candidates[0].candidateId:"");
  const migrationStarted=useRef(false);
  const saveLegacyToCloud=async()=>{
    if(migrationStarted.current)return;
    migrationStarted.current=true;setBusy(true);setMessage("正在安全保存家庭資料…");
    try{
      const platform=window.PetHabitPlatform;
      const checked=await platform.initialCloudSaveCheck();
      let status=platform.getCloudSaveStatus?platform.getCloudSaveStatus():{};
      const code=checked&&checked.error&&checked.error.code;
      if(code==="multiple_local_candidates"&&!selectedId){setMessage("找到多份家庭資料，請先選擇要保存的家庭。");return;}
      if(code==="cloud_save_conflict"||status.status==="cloud_available"||status.status==="conflict"){
        setMessage("這個 Google 帳號已有其他家庭資料，為避免覆蓋，請改用匯出備份檔搬家。");return;
      }
      const candidateId=selectedId||status.selectedCandidateId||(candidates[0]&&candidates[0].candidateId)||"";
      if(candidateId&&platform.selectCloudBackupCandidate)platform.selectCloudBackupCandidate(candidateId);
      const saved=await platform.confirmCloudBackupCandidate(candidateId);
      if(saved&&saved.ok){sessionStorage.removeItem("petHabitLegacyMigrationPending");setMessage("家庭資料已保存完成，可以前往新版繼續使用。");}
      else setMessage("雲端保存沒有完成，舊資料仍保留。請再試一次或匯出備份檔。");
    }catch(e){setMessage("雲端保存暫時失敗，舊資料仍保留。請再試一次或匯出備份檔。");}
    finally{setBusy(false);migrationStarted.current=false;}
  };
  const {ready,authStatus}=useReturnPlatform({onSignedIn:()=>{if(sessionStorage.getItem("petHabitLegacyMigrationPending")==="true")saveLegacyToCloud();}});
  const startGoogleMigration=()=>{
    if(!candidates.length)return;
    if(authStatus.status==="signed_in"){saveLegacyToCloud();return;}
    setBusy(true);setMessage("");sessionStorage.setItem("petHabitLegacyMigrationPending","true");
    window.PetHabitPlatform.signInWithSupabaseGoogle().then(res=>{if(!(res&&res.ok)){setBusy(false);sessionStorage.removeItem("petHabitLegacyMigrationPending");setMessage("Google 登入已取消或暫時失敗，舊資料仍安全保留。");}}).catch(()=>{setBusy(false);setMessage("Google 登入暫時失敗，舊資料仍安全保留。");});
  };
  const hasData=candidates.length>0;
  return <div data-legacy-migration-portal style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",padding:18,background:"linear-gradient(160deg,#FFF9EA,#EEF7FF,#F4F0FF)"}}>
    <div style={{...cardS(C.card),width:"100%",maxWidth:500,padding:"24px 20px"}}>
      <div style={{textAlign:"center",fontSize:44,marginBottom:7}}>{hasData?"🏡":"🧭"}</div>
      <div style={{textAlign:"center",fontSize:22,fontWeight:950,color:C.brown}}>{hasData?"找到你之前的家庭":"這個裝置沒有找到舊的家庭資料。"}</div>
      {hasData?<>
        <div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.65,textAlign:"center",margin:"8px 0 16px"}}>寵物習慣王國已搬到新的正式網址。<br/>先把目前的家庭資料安全保存，再到新網站繼續使用。</div>
        {candidates.length>1&&<div data-legacy-candidates style={{display:"grid",gap:7,marginBottom:12}}>{candidates.map(c=><button key={c.candidateId} className="btn" onClick={()=>setSelectedId(c.candidateId)} style={{...bub(selectedId===c.candidateId?C.yellow:C.light,14),padding:"9px",fontSize:11,fontWeight:900,color:C.brown,border:selectedId===c.candidateId?"2px solid "+C.butter:"2px solid transparent"}}>{c.summary&&c.summary.familyName||"舊家庭"}</button>)}</div>}
        <div style={{...bub("#EEF6FF",18),padding:14,marginBottom:10,border:"none"}}><div style={{fontSize:14,fontWeight:950,color:C.brown}}>使用 Google 保存到雲端</div><div style={{fontSize:11,fontWeight:800,color:C.soft,lineHeight:1.55,margin:"4px 0 10px"}}>登入 Google 後，把目前這個家庭備份到雲端，再到新網址登入即可繼續。</div><button data-legacy-google-save className="btn" disabled={busy||!ready||candidates.length>1&&!selectedId} onClick={startGoogleMigration} style={{...bub(C.orange,999),width:"100%",padding:12,fontSize:13,fontWeight:950,color:"#fff",border:"none",opacity:busy||!ready?0.62:1}}>{busy?"正在保存…":"使用 Google 保存到雲端"}</button></div>
        <div style={{...bub(C.light,18),padding:14,border:"none"}}><div style={{fontSize:14,fontWeight:950,color:C.brown}}>匯出備份檔</div><div style={{fontSize:11,fontWeight:800,color:C.soft,lineHeight:1.55,margin:"4px 0 10px"}}>下載一份家庭備份，到新網址使用「匯入備份」即可恢復。</div><button data-legacy-export className="btn" onClick={()=>downloadFamilyBackup(setMessage)} style={{...bub(C.yellow,999),width:"100%",padding:11,fontSize:13,fontWeight:950,color:C.brown,border:"none"}}>匯出備份檔</button></div>
      </>:<div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.6,textAlign:"center",margin:"10px 0 18px"}}>可能已經完成搬家，或舊資料保存在其他裝置。</div>}
      <div role="status" aria-live="polite" style={{minHeight:38,fontSize:11,fontWeight:850,color:C.soft,textAlign:"center",lineHeight:1.55,marginTop:10}}>{message}</div>
      <a data-legacy-production-link href={PRODUCTION_APP_URL} style={{...bub("#FFFFFF",999),display:"block",padding:12,textAlign:"center",fontSize:13,fontWeight:950,color:C.brown,textDecoration:"none",border:"2px solid #E9DCC8"}}>前往新版寵物習慣王國</a>
      {!hasData&&<a data-legacy-production-google href={PRODUCTION_APP_URL+"?return=google"} style={{display:"block",textAlign:"center",fontSize:12,fontWeight:900,color:C.soft,textDecoration:"underline",padding:"12px 4px 0"}}>使用 Google 登入新版</a>}
      <div style={{fontSize:10,fontWeight:800,color:C.soft,textAlign:"center",lineHeight:1.5,marginTop:11}}>搬家不會刪除這台裝置上的舊家庭資料。</div>
    </div>
  </div>;
}

function FamilySetup({legacy,defaultName,addMode,onDone,onCancel}){
  const legacyProfile=legacy&&legacy.profile||{};
  const [familyName,setFamilyName]=useState("我的家庭");
  const [playerName,setPlayerName]=useState(defaultName||legacyProfile.kidName||"");
  const [themeId,setThemeId]=useState("butter");
  const [officialEventsEnabled,setOfficialEventsEnabled]=useState(false);
  const [err,setErr]=useState("");
  const [importMsg,setImportMsg]=useState("");
  const importInputRef=useRef(null);
  const importBackupFromStart=async(e)=>{
    const file=e.target.files&&e.target.files[0];
    e.target.value="";
    if(!file)return;
    importPetHabitBackupFile(file,setImportMsg);
  };
  return <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",padding:18,
    background:"linear-gradient(160deg,#FFF9EA,#F8F1FF,#EAF7EF)",...themeVars(themeId)}}>
    <div style={{...cardS(C.card),width:"100%",maxWidth:470,padding:"25px 20px"}}>
      <div style={{textAlign:"center",marginBottom:18}}><div style={{fontSize:42}}>🏠</div>
        <div style={{fontSize:22,fontWeight:900,color:"var(--theme-dark)"}}>{legacy?"歡迎全家一起成長":addMode?"新增小主人":"建立你的家庭"}</div>
        <div style={{fontSize:11,fontWeight:800,color:C.soft,marginTop:5}}>{legacy?"原本的任務、星星、寵物與衣櫃都會保留":addMode?"每位小主人都有自己的任務、寵物與房間":"先建立第一位小主人，之後最多可新增至 3 位"}</div>
      </div>
      {!legacy&&!addMode&&<div style={{...bub("#FFF8E8",20),padding:"13px 13px",marginBottom:13,border:"2px solid rgba(245,166,35,.18)"}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr",gap:8}}>
          <div style={{...bub(C.light,16),padding:"10px 11px",border:"none"}}>
            <div style={{fontSize:12,fontWeight:900,color:C.brown,marginBottom:3}}>① 第一次來玩</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.5}}>建立新的家庭與小主人。</div>
          </div>
          <div style={{...bub(C.card,16),padding:"11px 11px",border:"none"}}>
            <div style={{fontSize:12,fontWeight:900,color:C.brown,marginBottom:5}}>② 已經玩過</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.7,marginBottom:9}}>
              如果你之前已經在瀏覽器玩過，加入主畫面後看起來像重新開始，<br/>
              可以從這裡匯入備份資料。這樣才不會造成寶貝的資料遺失喔～
            </div>
            <button className="btn" onClick={()=>importInputRef.current&&importInputRef.current.click()}
              style={{...bub(C.yellow),width:"100%",padding:"10px 0",borderRadius:999,fontSize:12,fontWeight:900,color:C.brown,border:"none"}}>
              ⬆️ 匯入備份
            </button>
            <input ref={importInputRef} type="file" accept=".json,application/json" onChange={importBackupFromStart} style={{display:"none"}}/>
            {importMsg&&<div style={{fontSize:10,fontWeight:900,color:"#C23B3B",textAlign:"center",marginTop:8}}>{importMsg}</div>}
          </div>
        </div>
      </div>}
      {!addMode&&<div style={{...bub(C.light,17),padding:"10px 13px",marginBottom:9,border:"none"}}>
        <div style={{fontSize:10,fontWeight:900,color:C.soft,marginBottom:3}}>家庭名稱</div>
        <input value={familyName} onChange={e=>setFamilyName(e.target.value)} maxLength={18} placeholder="我的家庭"
          style={{width:"100%",fontSize:15,fontWeight:900,color:C.brown}}/>
      </div>}
      <div style={{...bub(C.light,17),padding:"10px 13px",marginBottom:13,border:"none"}}>
        <div style={{fontSize:10,fontWeight:900,color:C.soft,marginBottom:3}}>小主人名字</div>
        <input value={playerName} onChange={e=>setPlayerName(e.target.value)} maxLength={12} placeholder="輸入名字"
          style={{width:"100%",fontSize:15,fontWeight:900,color:C.brown}}/>
      </div>
      <div style={{fontSize:11,fontWeight:900,color:C.soft,marginBottom:8}}>選擇主題色</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
        {THEME_COLORS.map(t=><button key={t.id} className="btn" onClick={()=>setThemeId(t.id)} style={{...bub(t.soft,15),padding:"10px 5px",
          color:t.dark,fontSize:10,fontWeight:900,border:"none",outline:themeId===t.id?"3px solid "+t.main:"none"}}>
          <span style={{display:"inline-block",width:17,height:17,borderRadius:999,background:t.main,verticalAlign:"middle",marginRight:4}}/>{t.name}
        </button>)}
      </div>
      {!addMode&&<label data-family-setup-official-events style={{...bub("#FFF8E8",17),padding:"12px 13px",marginBottom:14,border:"2px solid rgba(245,166,35,.18)",display:"flex",alignItems:"flex-start",gap:10,cursor:"pointer"}}>
        <input type="checkbox" checked={officialEventsEnabled} onChange={e=>setOfficialEventsEnabled(e.target.checked)} style={{width:20,height:20,marginTop:1,accentColor:C.orange,flex:"0 0 auto"}}/>
        <span>
          <span style={{display:"block",fontSize:13,fontWeight:900,color:C.brown}}>🌞 官方特別任務</span>
          <span style={{display:"block",fontSize:11,fontWeight:850,color:C.brown,marginTop:3}}>讓孩子偶爾收到 Maggie Lab 提供的小挑戰</span>
          <span style={{display:"block",fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.55,marginTop:4}}>之後可以隨時在家長控制台關閉，不影響其他任務與遊戲進度。</span>
        </span>
      </label>}
      {err&&<div style={{fontSize:11,fontWeight:900,color:"#C24444",textAlign:"center",marginBottom:9}}>⚠️ {err}</div>}
      <button className="btn" onClick={()=>{
        if(!playerName.trim()){setErr("請輸入小主人名字");return;}
        onDone({familyName:familyName.trim()||"我的家庭",playerName:playerName.trim(),themeId,officialEventsEnabled});
      }} style={{...bub(C.orange),width:"100%",padding:"13px 0",borderRadius:999,color:"#fff",fontSize:14,fontWeight:900,border:"none"}}>
        {legacy?"保留資料並繼續":addMode?"新增小主人":"建立新家庭"}
      </button>
      {onCancel&&<button className="btn" onClick={onCancel} style={{width:"100%",padding:"10px 0",marginTop:7,background:"transparent",color:C.soft,fontSize:11}}>取消</button>}
    </div>
  </div>;
}

function FamilyHome({family,onEnter,onAdd,onEditName}){
  const themeId=family.players[0]&&family.players[0].themeId||"butter";
  return <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",padding:20,
    background:"linear-gradient(180deg,#F7FBF6,#FFF9EC)",...themeVars(themeId)}}>
    <div style={{...cardS(C.card),width:"100%",maxWidth:520,padding:"25px 20px 18px",textAlign:"center",overflow:"hidden",
      background:"linear-gradient(180deg,#FFFDF8,#FFF6E8)"}}>
      <div style={{...bub("var(--theme-soft)",999),display:"inline-flex",alignItems:"center",gap:5,padding:"6px 13px",
        fontSize:11,fontWeight:900,color:"var(--theme-dark)",border:"none",marginBottom:10}}>
        🌱 一起成長第 {familyDay(family.familyCreatedAt)} 天
      </div>
      <div style={{fontSize:26,fontWeight:900,color:"var(--theme-dark)",marginBottom:4}}>歡迎回來！</div>
      <div style={{fontSize:13,lineHeight:1.7,fontWeight:900,color:C.soft,marginBottom:12}}>
        小夥伴都在這裡！
      </div>
      <div data-family-welcome-pets style={{position:"relative",height:178,margin:"2px auto 16px",maxWidth:390,borderRadius:28,
        background:"linear-gradient(180deg,#EAF7FF,#FFF2D6)",border:"3px solid rgba(128,190,220,.35)",
        boxShadow:"inset 0 -18px 0 rgba(255,255,255,.42)",overflow:"hidden"}}>
        <span style={{position:"absolute",top:18,left:26,fontSize:18,animation:"spkl 2s infinite"}}>✨</span>
        <span style={{position:"absolute",top:42,right:34,fontSize:16,animation:"spkl 2.6s infinite"}}>💛</span>
        <div style={{position:"absolute",left:"50%",bottom:18,transform:"translateX(-50%)",width:"92%",
          display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4,alignItems:"end",zIndex:3}}>
        {HERO_PET_LAYOUT.map((pet,i)=>(
          <div key={pet.petType} data-family-welcome-pet-cell={pet.petType}
            style={{height:124,display:"flex",alignItems:"flex-end",justifyContent:"center",overflow:"visible",
              transform:"translateZ(0)"}}>
            <PetView petType={pet.petType} level={2} mood={5} hunger={90} size={pet.size}/>
          </div>
        ))}
        </div>
        <div style={{position:"absolute",left:0,right:0,bottom:0,height:46,
          background:"linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.55))"}}/>
      </div>
      <div style={{fontSize:14,lineHeight:1.8,fontWeight:900,color:C.soft,marginBottom:18}}>
        今天要一起玩什麼？
      </div>
      <button className="btn" onClick={onEnter} style={{...bub(C.orange),width:"100%",padding:"15px 0",borderRadius:999,
        color:"#fff",fontSize:15,fontWeight:900,border:"none"}}>進入我的王國</button>
      <div style={{display:"flex",justifyContent:"center",gap:6,marginTop:13,flexWrap:"wrap"}}>
        {family.players.map(p=>{const t=getTheme(p.themeId);return <div key={p.id} title={p.name} style={{...bub(t.soft,999),
          padding:"5px 9px",fontSize:10,fontWeight:900,color:t.dark,border:"none",boxShadow:"none"}}>{p.name||"小主人"}</div>;})}
      </div>
      <div style={{display:"flex",justifyContent:"center",gap:12,marginTop:11}}>
        <button className="btn" onClick={onEditName} style={{background:"transparent",fontSize:10,color:C.soft,boxShadow:"none",padding:"4px 6px"}}>修改家庭名稱</button>
        {family.players.length<3&&<button className="btn" onClick={onAdd} style={{background:"transparent",
          color:C.soft,fontSize:10,fontWeight:900,border:"none",boxShadow:"none",padding:"4px 6px"}}>新增小主人</button>}
      </div>
    </div>
  </div>;
}

function PlayerSelect({family,onSelect,onBack,onAdd}){
  const today=new Date().toLocaleDateString("zh-TW");
  return <div style={{minHeight:"100vh",padding:"28px 16px",background:"linear-gradient(180deg,#FFF9EA,#F4F8FF)"}}>
    <div style={{maxWidth:720,margin:"0 auto"}}>
      <div style={{textAlign:"center",fontSize:23,fontWeight:900,color:C.brown,marginBottom:5}}>選擇今天的小主人</div>
      <div style={{textAlign:"center",fontSize:11,fontWeight:800,color:C.soft,marginBottom:18}}>{family.familyName}</div>
      <div style={{display:"grid",gridTemplateColumns:family.players.length>1?"repeat(auto-fit,minmax(210px,1fr))":"1fr",gap:12}}>
        {family.players.map(p=>{
          const save=readPlayerSave(p.storageKey),profile=save.profile||{},eq=save.equipped||{},tasks=save.tasks||DEFAULT_TASKS,checked=save.checked||{};
          const done=tasks.filter(h=>!!checked["ok-"+today+"-"+h.id]).length,t=getTheme(p.themeId);
          return <button key={p.id} className="btn" onClick={()=>onSelect(p)} style={{...cardS(t.soft),padding:"15px 12px",textAlign:"center",
            color:t.dark,border:"3px solid "+t.border,...themeVars(p.themeId)}}>
            <div style={{height:150,display:"flex",alignItems:"flex-end",justifyContent:"center",overflow:"hidden"}}>
              <OwnerImg gender={profile.gender||"girl"} size={.95}/>
            </div>
            <div style={{fontSize:17,fontWeight:900,marginTop:3}}>{p.name||profile.kidName||"小主人"}</div>
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:7,margin:"8px 0"}}>
              <PetView petType={profile.petType||"horse"} level={1} mood={4} hunger={80} size={.28}/>
              <div style={{textAlign:"left",fontSize:10,fontWeight:900,color:C.soft}}>{profile.petName||"等待選擇寵物"}<br/><span style={{color:t.dark}}>{t.name}</span></div>
            </div>
            <div style={{...bub("rgba(255,255,255,.7)",999),padding:"5px 9px",fontSize:10,fontWeight:900,border:"none"}}>
              今日任務 {done}/{tasks.length}
            </div>
          </button>;
        })}
      </div>
      <div style={{display:"grid",gridTemplateColumns:family.players.length<3?"1fr 1fr":"1fr",gap:8,marginTop:15}}>
        <button className="btn" onClick={onBack} style={{...bub(C.light),padding:"12px 0",borderRadius:999,color:C.soft,fontSize:12,border:"none"}}>← 家庭首頁</button>
        {family.players.length<3&&<button className="btn" onClick={onAdd} style={{...bub(C.yellow),padding:"12px 0",borderRadius:999,color:C.brown,fontSize:12,border:"none"}}>＋ 新增小主人</button>}
      </div>
    </div>
  </div>;
}

function FamilyRoot(){
  if(isLegacyMigrationPortal())return <LegacyMigrationPortal/>;
  const initialFamily=readFamily();
  const legacySave=readPlayerSave("habitKingdom"),hasLegacy=!initialFamily&&!!legacySave.profile;
  const [family,setFamily]=useState(initialFamily);
  const [view,setView]=useState(initialFamily?"home":hasLegacy?"migrate":"entry");
  const [activeId,setActiveId]=useState(null);
  const [switchNoticeName,setSwitchNoticeName]=useState("");

  const commitFamily=(next)=>{setFamily(next);saveFamily(next);};
  const createFirst=({familyName,playerName,themeId,officialEventsEnabled=false})=>{
    const id=makePlayerId(),storageKey="habitKingdom_player_"+id,now=new Date().toISOString();
    if(hasLegacy){
      const copied={...legacySave,profile:{...legacySave.profile,kidName:playerName}};
      localStorage.setItem(storageKey,JSON.stringify(copied));
      ["lastLogin_hk","lastStreak_hk","musicOn_hk","sfxOn_hk","weather_hk","parkPetPan_hk","parkKidPan_hk","parkOwnerPos_hk"].forEach(k=>{
        const value=localStorage.getItem(k);if(value!==null)localStorage.setItem(k+"_"+id,value);
      });
    }
    const next={version:1,familyName,familyCreatedAt:now,activePlayerId:id,officialEventsEnabled:officialEventsEnabled===true,players:[{id,name:playerName,themeId,storageKey,createdAt:now,
      localSaveId:makeLocalSaveId(),futureGoogleUserId:"",loginStatus:"local",cloudSaveStatus:"not_connected"}]};
    commitFamily(next);setActiveId(id);setView("game");
  };
  const addPlayer=({playerName,themeId})=>{
    if(!family||family.players.length>=3)return;
    const id=makePlayerId(),now=new Date().toISOString(),player={id,name:playerName,themeId,storageKey:"habitKingdom_player_"+id,createdAt:now,
      localSaveId:makeLocalSaveId(),futureGoogleUserId:"",loginStatus:"local",cloudSaveStatus:"not_connected"};
    const next={...family,activePlayerId:id,players:[...family.players,player]};commitFamily(next);setActiveId(id);setView("game");
  };
  const selectPlayer=(p)=>{const next={...family,activePlayerId:p.id};commitFamily(next);setSwitchNoticeName(view==="select"?p.name:"");setActiveId(p.id);setView("game");};
  const updatePlayerName=(id,name)=>{if(!name||!family)return;const next={...family,players:family.players.map(p=>p.id===id?{...p,name}:p)};commitFamily(next);};
  const editFamilyName=()=>{const name=window.prompt("家庭名稱",family.familyName||"我的家庭");if(name&&name.trim())commitFamily({...family,familyName:name.trim()});};

  if(view==="migrate")return <FamilySetup legacy={legacySave} onDone={createFirst}/>;
  if(view==="entry")return <FirstEntryGateway onCreate={createFirst}/>;
  if(view==="setup")return <FamilySetup onDone={createFirst}/>;
  if(view==="add")return <FamilySetup addMode defaultName="" onDone={({playerName,themeId})=>addPlayer({playerName,themeId})} onCancel={()=>setView(family.players.length>1?"select":"home")}/>;
  if(view==="home")return <FamilyHome family={family} onEnter={()=>family.players.length===1?selectPlayer(family.players[0]):setView("select")}
    onAdd={()=>setView("add")} onEditName={editFamilyName}/>;
  if(view==="select")return <PlayerSelect family={family} onSelect={selectPlayer} onBack={()=>setView("home")} onAdd={()=>setView("add")}/>;
  const active=family.players.find(p=>p.id===activeId)||family.players.find(p=>p.id===family.activePlayerId)||family.players[0];
  return <App key={active.id} storageKey={active.storageKey} playerId={active.id} playerName={active.name} themeId={active.themeId}
    switchNoticeName={switchNoticeName} onSwitchNoticeShown={()=>setSwitchNoticeName("")}
    onProfileChange={name=>updatePlayerName(active.id,name)} onSwitch={()=>setView(family.players.length>1?"select":"home")}/>;
}

/* ═══════════════ MAIN APP ═══════════════ */
function App({storageKey,playerId,playerName,themeId,switchNoticeName,onSwitchNoticeShown,onProfileChange,onSwitch}){
  const saveKey=storageKey||"habitKingdom";
  const playerStorageKey=(base)=>playerId?base+"_"+playerId:base;
  const [founderGiftEligible]=useState(()=>window.APP_ENV!=="production"&&!!localStorage.getItem(saveKey));
  // SVG 小主人外觀沿用既有欄位：profile.gender / profile.skin 與 owned / equipped；不另建人物資料格式。
  const [profile,setProfile]=useState(null);
  const [points,setPoints]=useState(0);
  const [tasks,setTasks]=useState(DEFAULT_TASKS);
  const [checked,setChecked]=useState({});
  const [approvalMode,setApprovalMode]=useState("approval");
  const [owned,setOwned]=useState([]);
  const [equipped,setEquipped]=useState({});
  const [backpack,setBackpack]=useState({});
  const [hunger,setHunger]=useState(80);
  const [diary,setDiary]=useState([]);
  const [wishes,setWishes]=useState([]);
  const [wishMemories,setWishMemories]=useState([]);
  const [wishHouseStars,setWishHouseStars]=useState(0);
  const [starLedger,setStarLedger]=useState(()=>normalizeStarLedger(readRewardLedger(playerId)));
  const [familyPromises,setFamilyPromises]=useState(()=>{const f=readFamily();return f&&Array.isArray(f.familyPromises)?f.familyPromises:[];});
  const [officialEventsEnabled,setOfficialEventsEnabled]=useState(()=>{const f=readFamily();return !f||f.officialEventsEnabled!==false;});
  const [familyPromiseRequests,setFamilyPromiseRequests]=useState([]);
  const [bonusTasks,setBonusTasks]=useState([]);
  const [officialEventProgress,setOfficialEventProgress]=useState({});
  const [achievements,setAchievements]=useState([]);
  const [streak,setStreak]=useState(0);
  const [petMood,setPetMood]=useState(80);
  const [growthPoints,setGrowthPoints]=useState(0);
  const interactionGrowthRef=useRef(null);
  const [growthStage,setGrowthStage]=useState("juvenile");
  const [poops,setPoops]=useState([]);
  const [neglect,setNeglect]=useState({level:0,sleeping:false,roomMess:false,dirty:false,cost:0,needsBath:false,welcomePending:false});
  const [musicOn,setMusicOn]=useState(()=>localStorage.getItem(playerStorageKey("musicOn_hk"))!=="false");
  const [sfxOn,setSfxOn]=useState(()=>localStorage.getItem(playerStorageKey("sfxOn_hk"))!=="false");
  /* Updated by Claude on 2026/06/23
     Reason: Replace manual weather click-cycle (sunny/cloudy/rainbow) with automatic
     day/night detection based on real device time. 19:00+ = night, before 19:00 = day.
     No weather system (no rain/clouds) per updated requirements - park background is
     purely an ambiance toggle and must not affect character/button readability. */
  const [isNight,setIsNight]=useState(()=>new Date().getHours()>=19);
  const [worldTimePhase,setWorldTimePhase]=useState(()=>getWorldTimePhase());
  const [bathing,setBathing]=useState(false);
  const [schoolGiftClaimed,setSchoolGiftClaimed]=useState(()=>localStorage.getItem(SCHOOL_SCENE_GIFT_KEY)==="true");
  const [schoolGiftCeremonyStep,setSchoolGiftCeremonyStep]=useState("letter");
  const [forestBalloonClaimed,setForestBalloonClaimed]=useState(()=>localStorage.getItem(playerStorageKey(FOREST_BALLOON_LOCAL_KEY))==="true");
  const [forestBalloonGiftStep,setForestBalloonGiftStep]=useState("letter");
  const [forestBalloonGiftContext,setForestBalloonGiftContext]=useState("launch");
  const [christmasGiftStep,setChristmasGiftStep]=useState("letter");
  const [newYearGiftStep,setNewYearGiftStep]=useState("letter");
  const [outingScene,setOutingScene]=useState(()=>localStorage.getItem(playerStorageKey("outingScene_hk"))||"park");
  const [adventureKeys,setAdventureKeys]=useState(()=>AdventureKeyManager.read(playerId));
  const [adventureStarting,setAdventureStarting]=useState(false);
  const [forestMaze,setForestMaze]=useState(null);
  const [forestMiss,setForestMiss]=useState([]);
  const [mysteryForest,setMysteryForest]=useState(null);
  const [mysteryForestMiss,setMysteryForestMiss]=useState([]);
  const forestPoolApi=window.PetHabitAdventure&&window.PetHabitAdventure.ForestMiniGamePoolV1;
  const sudokuApi=window.PetHabitAdventure&&window.PetHabitAdventure.ForestSudokuV1;
  const [forestProgress,setForestProgress]=useState(()=>forestPoolApi?forestPoolApi.readProgress(playerId):{});
  const [forestSudoku,setForestSudoku]=useState(null);
  const [selectedSudokuCell,setSelectedSudokuCell]=useState(null);
  const [sudokuHint,setSudokuHint]=useState("");
  const parkPetPan=0;
  const [roomEdit,setRoomEdit]=useState(false);
  const [roomDecorPos,setRoomDecorPos]=useState(()=>safeParseJSON(localStorage.getItem(playerStorageKey("roomDecorPos_hk")),{} )||{});
  const [roomDecorDrawerOpen,setRoomDecorDrawerOpen]=useState(false);
  const [selectedRoomDecor,setSelectedRoomDecor]=useState(null);
  const [roomDecorCategory,setRoomDecorCategory]=useState("all");
  const roomDecorDirtyRef=useRef(false);
  const [flowers,setFlowers]=useState([
    {id:1,x:18,y:78,emoji:"🌸",visible:true},
    {id:2,x:42,y:82,emoji:"🌼",visible:true},
    {id:3,x:68,y:76,emoji:"🌺",visible:true},
  ]);
  const [ballVisible,setBallVisible]=useState(false);
  const [ballX,setBallX]=useState(70);

  const [tab,setTab]=useState("home");
  const [modal,setModal]=useState(null);
  const [phoneScreen,setPhoneScreen]=useState("home");
  const [parentInitialTab,setParentInitialTab]=useState("tasks");
  const parentReturnModalRef=useRef(null);
  const openParentWishFromHouse=()=>{
    parentReturnModalRef.current="wishHouse";
    setParentInitialTab("wish");
    setModal("parent");
  };
  const [helpTopic,setHelpTopic]=useState(null);
  const [helpTopicForce,setHelpTopicForce]=useState(false);
  const [coachHint,setCoachHint]=useState(null);
  const [allDoneCelebrate,setAllDoneCelebrate]=useState(false);
  const [deskTip,setDeskTip]=useState(null);
  const [focusMinutes,setFocusMinutes]=useState(20);
  const [focusEndsAt,setFocusEndsAt]=useState(null);
  const [focusNow,setFocusNow]=useState(Date.now());
  const [shopTab,setShopTab]=useState("food");
  const [moreOpen,setMoreOpen]=useState(false);
  const [soundOpen,setSoundOpen]=useState(false);
  const [mapPan,setMapPan]=useState({x:0,y:0});
  const [mapCarouselIndex,setMapCarouselIndex]=useState(1);
  const [selectedMapDestination,setSelectedMapDestination]=useState("forest");
  const [currentMapLocation,setCurrentMapLocation]=useState("home");
  const [homeOwnerPos,setHomeOwnerPos]=useState(()=>clampOwnerToZone("home",safeParseJSON(localStorage.getItem(playerStorageKey("homeOwnerPos_hk")),DEFAULT_OWNER_POS.home)));
  const [roomOwnerPos,setRoomOwnerPos]=useState(()=>clampOwnerToZone("room",safeParseJSON(localStorage.getItem(playerStorageKey("roomOwnerPos_hk")),DEFAULT_OWNER_POS.room)));
  const [parkOwnerPos,setParkOwnerPos]=useState(()=>clampOwnerToZone("park",safeParseJSON(localStorage.getItem(playerStorageKey("parkOwnerPos_hk")),DEFAULT_OWNER_POS.park)));
  const [ownerMoveMs,setOwnerMoveMs]=useState(580);
  const [forestKidPan,setForestKidPan]=useState(0);
  const shopGridRef=useRef(null);
  const mapDragRef=useRef(null);
  const mapCarouselDragRef=useRef(null);
  const forestKidDragRef=useRef(null);
  const ownerDragRef=useRef(null);
  const ownerDragClickGuardRef=useRef(false);
  const forestBalloonAutoShownRef=useRef(false);
  const [previewAccessory,setPreviewAccessory]=useState(null);
  const [previewOutfit,setPreviewOutfit]=useState(null);
  const [phoneItemDetail,setPhoneItemDetail]=useState(null);
  const [phoneAchievementDetail,setPhoneAchievementDetail]=useState(null);
  const [pendingFeedItem,setPendingFeedItem]=useState(null);
  const [petChangeCandidate,setPetChangeCandidate]=useState(null);
  const [syncDebug,setSyncDebug]=useState(()=>window.PetHabitPlatform&&window.PetHabitPlatform.getSyncDebugState?window.PetHabitPlatform.getSyncDebugState():null);
  const [cloudSaveState,setCloudSaveState]=useState(()=>window.PetHabitPlatform&&window.PetHabitPlatform.getCloudSaveStatus?window.PetHabitPlatform.getCloudSaveStatus():{status:"not_ready"});
  const [kidShopTheme,setKidShopTheme]=useState("全部");
  const [closetTab,setClosetTab]=useState("kidTop");
  const [toast,setToast]=useState({msg:"",color:C.butter});
  const [speech,setSpeech]=useState("");
  const [toyPlaying,setToyPlaying]=useState(null);
  const [running,setRunning]=useState(false);
  const [eating,setEating]=useState(false);
  const [petAction,setPetAction]=useState("idle");
  const [petRoomX,setPetRoomX]=useState(54); // Updated by Claude 2026/06/29 (UI Sprint): was 50 (dead-center); owner now rests at 28%, so pet resting at 54% stands just beside them instead of independently centered
  const [actionText,setActionText]=useState("");
  const [horseX,setHorseX]=useState(48);
  const [feedItem,setFeedItem]=useState(null);
  const [showFood,setShowFood]=useState(false);
  const [avatarGender,setAvatarGender]=useState("girl");
  const [avatarSkin,setAvatarSkin]=useState("#F6D2B8");
  const [dMood,setDMood]=useState(3);
  const [dText,setDText]=useState("");
  const [dSaved,setDSaved]=useState(false);
  const [diaryDate,setDiaryDate]=useState(new Date().toLocaleDateString("zh-TW"));
  const [calMonth,setCalMonth]=useState(new Date());

  // wish form
  const [nWLabel,setNWLabel]=useState("");
  const [nWEmoji,setNWEmoji]=useState("🌟");
  const [nWPts,setNWPts]=useState(100);
  const [wishDepositOpen,setWishDepositOpen]=useState(false);
  const [wishDepositFeedback,setWishDepositFeedback]=useState(null);
  const wishDepositBusyRef=useRef(false);
  const wishDepositTimerRef=useRef(null);
  const familyWishDetailRef=useRef(null);
  useEffect(()=>()=>clearTimeout(wishDepositTimerRef.current),[]);
  useEffect(()=>{
    if(modal!=="wishHouse"){
      setWishDepositOpen(false);setWishDepositFeedback(null);setSelectedFamilyPromiseId("");
      clearTimeout(wishDepositTimerRef.current);wishDepositBusyRef.current=false;
    }
  },[modal]);
  const [selectedFamilyPromiseId,setSelectedFamilyPromiseId]=useState("");
  useEffect(()=>{
    if(selectedFamilyPromiseId&&familyWishDetailRef.current){
      familyWishDetailRef.current.scrollIntoView({block:"nearest",behavior:"auto"});
      familyWishDetailRef.current.focus({preventScroll:true});
    }
  },[selectedFamilyPromiseId]);

  const tRef=useRef();
  const actionRef=useRef();
  const homeSceneRef=useRef(null);
  const roomSceneRef=useRef(null);
  const roomDecorDragRef=useRef(null);
  const roomDecorClickGuardRef=useRef(false);
  const starTransactionLocksRef=useRef({});
  const googleButtonRef=useRef(null);
  const cloudDirtyReadyRef=useRef(false);
  const adventureCampActiveRef=useRef(false);
  const adventureStartLockRef=useRef(false);
  const getPlayerMeta=()=>{const fam=readFamily();return fam&&Array.isArray(fam.players)?fam.players.find(p=>p.id===playerId):null;};
  const initialPlayerMeta=getPlayerMeta()||{};
  const localSaveId=initialPlayerMeta.localSaveId||("local_"+(playerId||"solo"));
  const [googleBinding,setGoogleBinding]=useState(()=>safeParseJSON(localStorage.getItem(googleBindingKey(localSaveId)),null));
  const [googleLoadState,setGoogleLoadState]=useState("idle");
  const [googleError,setGoogleError]=useState("");
  const [authUiState,setAuthUiState]=useState(()=>({status:"unknown",sessionPresent:false,authStoreReady:false,parentPanelSubscribed:false,lastAuthEvent:""}));
  const googleConnected=!!googleBinding||authUiState.status==="signed_in"||authUiState.sessionPresent;
  const updateGoogleFamilyMeta=(patch)=>{
    const fam=readFamily();
    if(!fam||!Array.isArray(fam.players))return;
    const next={...fam,players:fam.players.map(p=>p.id===playerId?{...p,...patch}:p)};
    saveFamily(next);
  };
  const bindGoogleLocalSave=(payload)=>{
    if(!payload||!payload.sub)throw new Error("Google credential missing sub");
    const binding={
      sub:payload.sub,
      name:payload.name||"",
      localSaveId,
      boundAt:new Date().toISOString(),
      cloudSaveStatus:"local_only"
    };
    localStorage.setItem(googleBindingKey(localSaveId),JSON.stringify(binding));
    localStorage.removeItem(CLOUD_PROMPT_LATER_KEY);
    setGoogleBinding(binding);
    updateGoogleFamilyMeta({futureGoogleUserId:payload.sub,loginStatus:"google_connected",cloudSaveStatus:"local_only",localSaveId});
    trackSafe("google_login_success",{result:"success"});
    trackSafe("google_local_save_bound",{result:"bound"});
    toast2("已登入 Google，並綁定本機資料（尚未雲端同步）",C.yellow);
    return binding;
  };
  const syncGoogleAuthUi=(authStatus)=>{
    if(!authStatus)return;
    setAuthUiState({
      status:authStatus.status||"unknown",
      sessionPresent:!!authStatus.sessionPresent,
      authStoreReady:true,
      parentPanelSubscribed:true,
      lastAuthEvent:authStatus.lastAuthEvent||""
    });
    if(authStatus.status==="signed_in"){
      const payload=window.PetHabitPlatform&&window.PetHabitPlatform.getSupabaseAuthBindingPayload?window.PetHabitPlatform.getSupabaseAuthBindingPayload():null;
      const existing=safeParseJSON(localStorage.getItem(googleBindingKey(localSaveId)),null);
      if(payload&&payload.sub&&!existing)bindGoogleLocalSave(payload);
      else if(existing)setGoogleBinding(existing);
      setGoogleLoadState("ready");
      setGoogleError("");
      setTimeout(()=>triggerCloudInitialCheck(),0);
    }else if(authStatus.status==="signed_out"||authStatus.status==="session_expired"||authStatus.status==="local_only"){
      setGoogleBinding(null);
      if(authStatus.status==="signed_out")localStorage.removeItem(googleBindingKey(localSaveId));
      setCloudSaveState(s=>({...s,status:"not_signed_in"}));
    }
  };
  // Deprecated legacy GIS binding is kept only as a local migration reference.
  // Formal V1.1 login must go through SupabaseAuthManager.signInWithGoogle().
  const handleGoogleCredential=(response)=>{
    try{
      const payload=decodeGoogleCredential(response&&response.credential||"");
      bindGoogleLocalSave(payload);
      setGoogleError("");
    }catch(e){
      const msg=String(e&&e.message||e);
      setGoogleError(msg);
      trackSafe("google_login_fail",{reason:msg});
      toast2("Google 登入暫時失敗，遊戲仍可正常使用",C.peach);
    }
  };
  const openGoogleLogin=()=>{
    trackSafe("google_login_click",{entry:"parent_backup"});
    setModal("googleLogin");
  };
  const startSupabaseGoogleLogin=()=>{
    setGoogleLoadState("loading");
    setGoogleError("");
    trackSafe("google_login_click",{entry:"parent_backup"});
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.signInWithSupabaseGoogle)){
      const msg="Google 登入尚未準備完成，請重新整理後再試一次。遊戲資料仍安全保存在這台裝置。";
      setGoogleLoadState("error");setGoogleError(msg);toast2(msg,C.peach);return;
    }
    window.PetHabitPlatform.signInWithSupabaseGoogle().then(res=>{
      refreshSyncDebug();
      if(res&&res.ok){setGoogleLoadState("ready");toast2("正在前往 Google 登入，本機資料不會被刪除",C.yellow);}
      else{
        const raw=res&&res.error&&res.error.message||"auth_unavailable";
        const msg=DEVELOPER_MODE?raw:"Google 登入尚未準備完成，請重新整理後再試一次。遊戲資料仍安全保存在這台裝置。";
        setGoogleLoadState("error");setGoogleError(raw);toast2(msg,C.peach);
        trackSafe("google_login_fail",{reason:res&&res.error&&res.error.code||"auth_unavailable"});
      }
    });
  };
  const googleLogout=()=>{
    localStorage.removeItem(googleBindingKey(localSaveId));
    setGoogleBinding(null);
    setAuthUiState(s=>({...s,status:"signed_out",sessionPresent:false,lastAuthEvent:"SIGNED_OUT",authStoreReady:true}));
    updateGoogleFamilyMeta({loginStatus:"local",cloudSaveStatus:"not_connected"});
    if(window.PetHabitPlatform&&window.PetHabitPlatform.signOutSupabase){
      window.PetHabitPlatform.signOutSupabase().then(()=>{refreshSyncDebug();}).catch(()=>{});
    }else{
      trackSafe("google_logout",{result:"local_data_kept"});
    }
    toast2("已登出 Google，本機遊戲資料仍保留",C.yellow);
  };
  const hintKey=(hintId,suffix)=>"petHabitHint_"+(playerId||"solo")+"_"+hintId+"_"+suffix;
  const showCoachHint=(hintId,message)=>{
    if(coachHint)return;
    if(localStorage.getItem(hintKey(hintId,"seen"))==="true")return;
    const attempts=Number(localStorage.getItem(hintKey(hintId,"attempts"))||"0");
    if(attempts>=2)return;
    localStorage.setItem(hintKey(hintId,"attempts"),String(attempts+1));
    setCoachHint({hintId,message});
    setTimeout(()=>setCoachHint(h=>h&&h.hintId===hintId?null:h),4200);
  };
  const acknowledgeCoachHint=()=>{
    if(coachHint)localStorage.setItem(hintKey(coachHint.hintId,"seen"),"true");
    setCoachHint(null);
  };
  const showJit=(topic,force=false)=>{
    if(!JIT_TUTORIALS[topic])return;
    const key=playerStorageKey("jit_v"+TUTORIAL_VERSION+"_"+topic+"_seen");
    const attemptKey=playerStorageKey("jit_v"+TUTORIAL_VERSION+"_"+topic+"_attempts");
    const attempts=Number(localStorage.getItem(attemptKey)||"0");
    if(force||localStorage.getItem(key)!=="true"&&attempts<2){
      if(!force)localStorage.setItem(attemptKey,String(attempts+1));
      setHelpTopicForce(force);
      setHelpTopic(topic);
    }
  };
  const acknowledgeJit=()=>{
    if(helpTopic&&helpTopic!=="index")localStorage.setItem(playerStorageKey("jit_v"+TUTORIAL_VERSION+"_"+helpTopic+"_seen"),"true");
    setHelpTopic(null);
    setHelpTopicForce(false);
  };
  const refreshSyncDebug=()=>{if(window.PetHabitPlatform&&window.PetHabitPlatform.getSyncDebugState)setSyncDebug(window.PetHabitPlatform.getSyncDebugState());};
  const refreshCloudSaveState=()=>{
    if(window.PetHabitPlatform&&window.PetHabitPlatform.getCloudSaveStatus)setCloudSaveState(window.PetHabitPlatform.getCloudSaveStatus());
  };
  const triggerCloudInitialCheck=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.initialCloudSaveCheck))return;
    window.PetHabitPlatform.initialCloudSaveCheck().then(res=>{
      refreshCloudSaveState();
      refreshSyncDebug();
      if(res&&res.ok&&res.data&&res.data.status==="needs_initial_backup")toast2("已登入 Google，可以先建立第一份雲端備份 ☁️",C.yellow);
      if(res&&res.ok&&res.data&&res.data.status==="cloud_available")toast2("偵測到雲端已有存檔，請到資料備份選擇使用哪一份。",C.yellow);
    }).catch(()=>refreshCloudSaveState());
  };
  const runCloudInitialCheck=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.initialCloudSaveCheck)){toast2("雲端備份尚未準備好",C.peach);return;}
    window.PetHabitPlatform.initialCloudSaveCheck().then(res=>{
      refreshCloudSaveState();refreshSyncDebug();
      toast2(res&&res.ok?"雲端狀態檢查完成":"雲端狀態檢查失敗，本機資料仍保留",res&&res.ok?C.green:C.peach);
    });
  };
  const runManualCloudBackup=()=>{
    console.log("[CloudSave] retry_clicked");
    console.log("[CloudSave] ui_manual_backup_handler",{
      platform_ready:!!(window.PetHabitPlatform&&window.PetHabitPlatform.manualCloudBackup),
      cloud_status:cloudSaveState&&cloudSaveState.status,
      signed_in:cloudSaveState&&cloudSaveState.signedIn,
      busy:cloudSaveState&&cloudSaveState.busy
    });
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.manualCloudBackup)){toast2("雲端備份尚未準備好",C.peach);return;}
    window.PetHabitPlatform.manualCloudBackup().then(res=>{
      refreshCloudSaveState();refreshSyncDebug();
      if(res&&res.ok){toast2("已完成雲端備份 ☁️",C.green);return;}
      const code=res&&res.error&&res.error.code;
      const messageMap={
        empty_save_blocked:"目前沒有可備份的遊戲進度",
        initial_check_required:"正在確認雲端資料，請稍後再試一次",
        local_snapshot_failed:"本機安全備份建立失敗",
        cloud_save_conflict:"偵測到不同的遊戲進度，請選擇要保留哪一份",
        conflict:"偵測到不同的遊戲進度，請選擇要保留哪一份",
        single_flight_busy:"正在完成上一個同步流程，請稍後再試一次",
        operation_in_progress:"正在完成上一個同步流程，請稍後再試一次"
      };
      toast2(messageMap[code]||"同步失敗，本機資料仍安全保留",C.peach);
    }).catch(err=>{
      refreshCloudSaveState();refreshSyncDebug();
      console.log("[CloudSave] manual_backup_failed",{stage:"ui_promise",code:"manual_backup_promise_rejected",message:String(err&&err.message||err)});
      toast2("同步失敗，本機資料仍安全保留",C.peach);
    });
  };
  const prepareCloudBackup=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.prepareCloudBackup)){toast2("雲端備份尚未準備好",C.peach);return;}
    window.PetHabitPlatform.prepareCloudBackup().then(res=>{
      refreshCloudSaveState();refreshSyncDebug();
      const code=res&&res.error&&res.error.code;
      toast2(res&&res.ok?"已完成遊戲進度檢查":"請先確認要保存的遊戲進度",res&&res.ok?C.green:C.yellow);
      if(code==="no_local_data")toast2("目前沒有可備份的遊戲進度",C.peach);
    }).catch(err=>{
      refreshCloudSaveState();refreshSyncDebug();
      console.log("[CloudSave] manual_backup_failed",{stage:"prepare_ui_promise",code:"prepare_cloud_backup_rejected",message:String(err&&err.message||err)});
      toast2("雲端備份檢查失敗，本機資料仍保留",C.peach);
    });
  };
  const selectCloudBackupCandidate=(candidateId)=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.selectCloudBackupCandidate)){toast2("雲端備份尚未準備好",C.peach);return;}
    const res=window.PetHabitPlatform.selectCloudBackupCandidate(candidateId);
    const next=window.PetHabitPlatform.getCloudSaveStatus?window.PetHabitPlatform.getCloudSaveStatus():null;
    if(res&&res.ok){
      setCloudSaveState(s=>({...s,...(next||{}),confirmationRequired:true,confirmationMode:"confirm_first_backup",selectedCandidateId:res.data&&res.data.candidateId||candidateId,selectedCandidateSummary:res.data&&res.data.summary||s.selectedCandidateSummary}));
    }else{
      refreshCloudSaveState();
    }
    refreshSyncDebug();
    toast2(res&&res.ok?"已選擇這份遊戲進度":"選擇失敗，請再試一次",res&&res.ok?C.green:C.peach);
  };
  const confirmCloudBackupCandidate=(candidateId)=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.confirmCloudBackupCandidate)){toast2("雲端備份尚未準備好",C.peach);return;}
    window.PetHabitPlatform.confirmCloudBackupCandidate(candidateId).then(res=>{
      refreshCloudSaveState();refreshSyncDebug();
      toast2(res&&res.ok?"已完成雲端備份 ☁️":"備份失敗，本機資料仍安全保留",res&&res.ok?C.green:C.peach);
    }).catch(err=>{
      refreshCloudSaveState();refreshSyncDebug();
      console.log("[CloudSave] manual_backup_failed",{stage:"confirm_ui_promise",code:"confirm_cloud_backup_rejected",message:String(err&&err.message||err)});
      toast2("備份失敗，本機資料仍安全保留",C.peach);
    });
  };
  const runCloudRestore=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.restoreCloudSave)){toast2("雲端還原尚未準備好",C.peach);return;}
    if(!confirm("從雲端還原會覆蓋目前這台裝置的遊戲資料。系統會先建立本機快照，確定要繼續嗎？"))return;
    window.PetHabitPlatform.restoreCloudSave().then(res=>{
      refreshCloudSaveState();refreshSyncDebug();
      if(res&&res.ok){toast2("已從雲端還原，畫面將重新整理",C.green);setTimeout(()=>location.reload(),700);}
      else toast2("雲端還原失敗，本機資料未被清除",C.peach);
    });
  };
  const resolveCloudConflict=(choice)=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.resolveCloudSaveConflict)){toast2("雲端備份尚未準備好",C.peach);return;}
    window.PetHabitPlatform.resolveCloudSaveConflict(choice).then(res=>{
      refreshCloudSaveState();refreshSyncDebug();
      if(res&&res.ok&&choice==="cloud"){toast2("已選擇雲端資料，畫面將重新整理",C.green);setTimeout(()=>location.reload(),700);}
      else toast2(res&&res.ok?"已選擇本機資料並建立雲端備份":"處理失敗，本機資料仍保留",res&&res.ok?C.green:C.peach);
    });
  };
  const setMockModeAndRefresh=(mode)=>{
    if(window.PetHabitPlatform&&window.PetHabitPlatform.setMockCloudMode)window.PetHabitPlatform.setMockCloudMode(mode);
    refreshSyncDebug();
    toast2("Mock Cloud: "+mode,C.yellow);
  };
  const runManualSync=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.syncNow)){toast2("Sync Manager 尚未準備好",C.peach);return;}
    window.PetHabitPlatform.syncNow().then(()=>{refreshSyncDebug();toast2("手動同步測試完成",C.yellow);});
  };
  const runAuthSessionTest=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.restoreAuthSession)){toast2("Auth Manager 尚未準備好",C.peach);return;}
    window.PetHabitPlatform.restoreAuthSession().then((res)=>{refreshSyncDebug();toast2(res&&res.ok?"Auth session 檢查完成":"Auth session 檢查失敗",res&&res.ok?C.green:C.peach);});
  };
  const runMigrationPlanTest=()=>{
    if(!(window.PetHabitPlatform&&window.PetHabitPlatform.prepareCloudMigrationPlan)){toast2("Migration Manager 尚未準備好",C.peach);return;}
    window.PetHabitPlatform.prepareCloudMigrationPlan().then((res)=>{refreshSyncDebug();toast2(res&&res.ok?"Migration Plan 已建立（未上傳）":"Migration Plan 檢查失敗",res&&res.ok?C.green:C.peach);});
  };
  const sendTrafficSourceV2Test=()=>{
    const ctx=window.MaggieTrafficSource&&window.MaggieTrafficSource.getTrafficContext?window.MaggieTrafficSource.getTrafficContext():{};
    trackSafe("test_analytics_traffic_source_v2",{test_mode:true,expectedSource:ctx.FirstSource||"",trafficModule:"v2"});
    refreshSyncDebug();
    toast2("已送出 Traffic Source V2 測試事件",C.yellow);
  };
  const resetTrafficSourceForDev=()=>{
    if(!DEVELOPER_MODE)return;
    if(!confirm("只重設 analytics.firstSource？不會清除遊戲資料。"))return;
    const res=window.MaggieTrafficSource&&window.MaggieTrafficSource.resetForDeveloperTest?window.MaggieTrafficSource.resetForDeveloperTest():null;
    refreshSyncDebug();
    toast2(res&&res.ok?"Traffic Source 已重設":"Traffic Source 重設失敗",res&&res.ok?C.green:C.peach);
  };
  const grantStarsOnce=(rewardId,pts,eventName,params)=>{
    if(markRewardGranted(playerId,rewardId)){
      setPoints(p=>p+pts);
      setStarLedger(rows=>appendStarTransaction(rows,{transactionId:"credit_"+rewardId,amount:pts,direction:"credit",reason:"task_reward",referenceId:rewardId}));
      if(eventName)trackPetHabitEvent(eventName,params||{});
      grantGrowthPoints("daily_task",PET_GROWTH_CONFIG.rewards.daily_task);
      return true;
    }
    toast2("這個獎勵已經發過囉，不會重複發星星 🌟",C.yellow);
    return false;
  };
  const debitStarsOnce=(transactionId,amount,reason,referenceId,onApply)=>{
    const value=Math.floor(Number(amount||0));
    if(!transactionId||value<=0)return {ok:false,code:"invalid_amount"};
    if(hasStarTransaction(starLedger,transactionId))return {ok:true,duplicate:true};
    if(starTransactionLocksRef.current[transactionId])return {ok:true,duplicate:true};
    if(points<value)return {ok:false,code:"insufficient_stars"};
    starTransactionLocksRef.current[transactionId]=true;
    let applied=false;
    if(onApply){
      const res=onApply(value);
      if(res&&res.ok===false){delete starTransactionLocksRef.current[transactionId];return res;}
      applied=true;
    }
    if(!applied&&onApply){delete starTransactionLocksRef.current[transactionId];return {ok:false,code:"apply_failed"};}
    setPoints(p=>Math.max(0,p-value));
    setStarLedger(rows=>appendStarTransaction(rows,{transactionId,amount:value,direction:"debit",reason,referenceId}));
    setTimeout(()=>{delete starTransactionLocksRef.current[transactionId];},1200);
    if(window.PetHabitPlatform&&window.PetHabitPlatform.markCloudSaveDirty)window.PetHabitPlatform.markCloudSaveDirty(reason||"star_debit");
    return {ok:true,amount:value};
  };
  const depositWishStars=(wish,amount)=>{
    if(wishDepositBusyRef.current)return;
    wishDepositBusyRef.current=true;
    const result=wish?depositToPersonalWish(wish.id,amount):debitStarsOnce(makeTransactionId("wish_house_deposit","jar"),amount,"wish_house_deposit","jar",value=>{setWishHouseStars(s=>s+value);return {ok:true};});
    if(result.ok&&!result.duplicate){
      setWishDepositOpen(false);setWishDepositFeedback({amount:result.amount||amount});
      wishDepositTimerRef.current=setTimeout(()=>{setWishDepositFeedback(null);wishDepositBusyRef.current=false;},1000);
    }else{
      wishDepositBusyRef.current=false;
      toast2(result.code==="wish_not_active"?"等家人確認願望後再放星星 ⭐":"星星還不夠喔 ⭐",C.yellow);
    }
  };
  const createPersonalWish=(name,icon)=>{
    if(getCurrentPersonalWish(wishes)){toast2("一次先專心存一個願望 🌟",C.yellow);return false;}
    const wish={id:makeTransactionId("wish","personal"),type:"personal_wish",name:name.trim(),label:name.trim(),icon:icon||"🌟",emoji:icon||"🌟",status:WISH_STATUS.WAITING_PARENT_APPROVAL,targetStars:null,savingsStars:0,createdAt:new Date().toISOString(),v13MigratedAt:new Date().toISOString()};
    setWishes(ws=>normalizeWishesV13([wish,...ws]));
    unlockAch("a10");
    toast2("已送出！等家長設定目標 ⭐",C.yellow);
    return true;
  };
  const approvePersonalWishTarget=(wishId,target)=>{
    const safe=Math.max(1,Math.floor(Number(target||0)));
    if(!safe)return false;
    setWishes(ws=>normalizeWishesV13(ws).map(w=>w.id===wishId?{...w,status:WISH_STATUS.ACTIVE,targetStars:safe,pts:safe,approvedAt:new Date().toISOString()}:w));
    toast2("願望目標設定好了，一起慢慢存星星 ⭐",C.green);
    return true;
  };
  const depositToPersonalWish=(wishId,amount,transactionId)=>{
    const wish=getCurrentPersonalWish(wishes);
    if(!wish||wish.id!==wishId||wish.status!==WISH_STATUS.ACTIVE)return {ok:false,code:"wish_not_active"};
    const safe=Math.min(Math.floor(Number(amount||0)),points);
    if(safe<=0)return {ok:false,code:"invalid_amount"};
    const tx=transactionId||makeTransactionId("wish_deposit",wishId);
    const res=debitStarsOnce(tx,safe,"wish_deposit",wishId,()=>{
      setWishHouseStars(v=>v+safe);
      return {ok:true};
    });
    if(res.ok&&!res.duplicate){
      setSpeech("努力被存起來了 ⭐");setTimeout(()=>setSpeech(""),2200);
      toast2("星星放進願望屋了 ⭐",C.green);
    }
    return res;
  };
  const requestChangePersonalWish=(wishId,nextName,nextIcon)=>{
    const wish=getCurrentPersonalWish(wishes);
    if(!wish||wish.id!==wishId)return false;
    // The stars are already used at this point; changing the wish would lose them.
    if(wish.status===WISH_STATUS.WAITING_FULFILLMENT||wish.status===WISH_STATUS.READY_FOR_PARENT)return false;
    setWishes(ws=>normalizeWishesV13(ws).map(w=>w.id===wishId?{...w,pendingName:nextName.trim(),pendingIcon:nextIcon||w.icon,status:WISH_STATUS.CHANGE_REQUESTED,changeRequestedAt:new Date().toISOString()}:w));
    toast2("換願望的想法送給爸爸媽媽了 💛",C.yellow);
    return true;
  };
  const approveWishChange=(wishId,target)=>{
    const safe=Math.max(1,Math.floor(Number(target||0)));
    setWishes(ws=>normalizeWishesV13(ws).map(w=>w.id===wishId?{...w,name:w.pendingName||w.name,label:w.pendingName||w.label,icon:w.pendingIcon||w.icon,emoji:w.pendingIcon||w.emoji,pendingName:"",pendingIcon:"",status:WISH_STATUS.ACTIVE,targetStars:safe,pts:safe,approvedAt:new Date().toISOString()}:w));
    toast2("願望已更新，之前留下的努力還在 ⭐",C.green);
  };
  const acknowledgePersonalWish=(wishId)=>{
    setWishes(ws=>normalizeWishesV13(ws).map(w=>w.id===wishId&&w.status===WISH_STATUS.READY_FOR_PARENT?{...w,status:WISH_STATUS.WAITING_FULFILLMENT,acknowledgedAt:new Date().toISOString()}:w));
    toast2("已經告訴爸爸媽媽囉 💌",C.green);
  };
  const completePersonalWishFromJar=(wishId)=>{
    const wish=getCurrentPersonalWish(wishes);
    const cost=Math.max(1,Number(wish&&wish.targetStars||0));
    if(!wish||wish.id!==wishId||wish.status!==WISH_STATUS.ACTIVE||wishHouseStars<cost)return false;
    setWishHouseStars(v=>Math.max(0,v-cost));
    setWishes(ws=>normalizeWishesV13(ws).map(w=>w.id===wishId?{...w,status:WISH_STATUS.WAITING_FULFILLMENT,childCompletedAt:new Date().toISOString()}:w));
    toast2("願望達成！等家人一起完成約定 💌",C.green);
    return true;
  };
  const fulfillPersonalWish=(wishId)=>{
    const completedAt=new Date().toISOString();
    setWishes(ws=>normalizeWishesV13(ws).map(w=>w.id===wishId?{...w,status:WISH_STATUS.COMPLETED,completedAt}:w));
    setWishMemories(ms=>wishMemoriesFromWishes(normalizeWishesV13(wishes).map(w=>w.id===wishId?{...w,status:WISH_STATUS.COMPLETED,completedAt}:w),ms));
    toast2("願望回憶收好了 📖",C.green);
  };
  const createFamilyPromise=(name,icon,costStars,familyNote="")=>{
    const active=(familyPromises||[]).filter(p=>p.active!==false);
    if(active.length>=3){toast2("我們家的約定最多先放 3 個",C.yellow);return false;}
    const safe=Math.max(1,Math.floor(Number(costStars||0)));
    if(!name.trim()||!safe)return false;
    const fam=readFamily();
    const promise={id:makeTransactionId("promise","family"),familyId:fam&&fam.id||"local",name:name.trim(),icon:icon||"🏡",costStars:safe,familyNote:String(familyNote||"").trim().slice(0,50),active:true,sortOrder:active.length,createdAt:new Date().toISOString()};
    setFamilyPromises(ps=>[...(ps||[]),promise]);
    toast2("我們家的約定建立好了 🏡",C.green);
    return true;
  };
  const selectFamilyPromise=(promiseId,transactionId)=>{
    const promise=(familyPromises||[]).find(p=>p.id===promiseId&&p.active!==false);
    if(!promise)return {ok:false,code:"promise_inactive"};
    const existing=(familyPromiseRequests||[]).find(r=>r.promiseId===promiseId&&r.status!==FAMILY_PROMISE_STATUS.COMPLETED);
    if(existing){toast2("這個約定已經送給爸爸媽媽囉 💌",C.yellow);return {ok:true,duplicate:true};}
    const actionLock="family_promise_action_"+promiseId;
    if(starTransactionLocksRef.current[actionLock])return {ok:true,duplicate:true};
    starTransactionLocksRef.current[actionLock]=true;
    const tx=transactionId||makeTransactionId("family_promise",promiseId);
    if(wishHouseStars<Number(promise.costStars||0)){delete starTransactionLocksRef.current[actionLock];return {ok:false,code:"not_enough_wish_house_stars"};}
    setWishHouseStars(v=>Math.max(0,v-Number(promise.costStars||0)));
    setFamilyPromiseRequests(rs=>[...(Array.isArray(rs)?rs:[]),{id:tx,promiseId,name:promise.name,icon:promise.icon,costStars:promise.costStars,familyNote:promise.familyNote||"",status:FAMILY_PROMISE_STATUS.WAITING_FULFILLMENT,requestedAt:new Date().toISOString(),acknowledgedAt:new Date().toISOString()}]);
    const res={ok:true};
    setTimeout(()=>{delete starTransactionLocksRef.current[actionLock];},1200);
    if(res.ok&&!res.duplicate)toast2("已經告訴爸爸媽媽囉！💌",C.green);
    return res;
  };
  const updateFamilyPromiseRequest=(requestId,status)=>{
    const completedAt=status===FAMILY_PROMISE_STATUS.COMPLETED?new Date().toISOString():"";
    setFamilyPromiseRequests(rs=>(Array.isArray(rs)?rs:[]).map(r=>r.id===requestId?{...r,status,acknowledgedAt:status===FAMILY_PROMISE_STATUS.WAITING_FULFILLMENT?new Date().toISOString():r.acknowledgedAt,completedAt:completedAt||r.completedAt}:r));
    if(status===FAMILY_PROMISE_STATUS.COMPLETED){
      setWishMemories(ms=>{
        const rows=Array.isArray(ms)?ms:[];
        if(rows.some(m=>m.id==="family_"+requestId))return rows;
        const req=(familyPromiseRequests.find(r=>r.id===requestId)||{});
        return [...rows,{id:"family_"+requestId,type:"family_promise",name:req.name||"我們家的約定",icon:req.icon||"🏡",targetStars:req.costStars||0,completedAt}];
      });
    }
  };
  const grantGrowthPoints=(source,amount)=>{
    let add=Number(amount)||0;
    if(PET_GROWTH_CONFIG.interactionSources.includes(source)){
      const taken=takeInteractionGrowth(interactionGrowthRef.current,new Date().toLocaleDateString("zh-TW"),add);
      interactionGrowthRef.current=taken.record;
      add=taken.add;
    }
    if(add<=0)return;
    setGrowthPoints(prev=>{
      const result=advancePetGrowth(growthStage,prev,add);
      if(result.changed){
        setGrowthStage(result.stage);
        setTimeout(()=>toast2("🎉 "+((profile&&profile.petName)||"小寵物")+"長大了一點！",C.yellow),80);
      }else{
        setGrowthStage(result.stage);
      }
      return result.points;
    });
  };
  const refreshAdventureKeys=()=>setAdventureKeys(AdventureKeyManager.read(playerId));
  const grantAdventureKey=(source,grantId,showToast=false)=>{
    const result=AdventureKeyManager.grant(playerId,source,grantId);
    setAdventureKeys(result.keys);
    if(showToast){
      if(result.granted)toast2(source==="daily_login"?"今天回到王國，獲得 1 把神秘鑰匙 🗝️":"獲得 1 把神秘鑰匙 🗝️",C.yellow);
      else if(result.reason==="full")toast2("鑰匙已經裝滿囉 🗝️",C.yellow);
    }
    return result;
  };
  const trackAdventureStartBlocked=(game,code)=>{
    trackSafe("adventure_start_blocked",{game_id:game&&game.id||"",reason:code||"unknown"});
  };
  const handleAdventureGameSelect=(game)=>{
    if(!game)return;
    trackSafe("adventure_game_selected",{game_id:game.id,available:game.available===true});
    if(adventureStartLockRef.current){
      trackAdventureStartBlocked(game,"already_starting");
      toast2("正在準備探險，請等一下",C.yellow);
      return;
    }
    if(game.id==="maze_v1"&&!(window.PetHabitAdventure&&window.PetHabitAdventure.ForestMazeV1)){
      trackAdventureStartBlocked(game,"forest_maze_missing");
      toast2("森林迷宮還沒載入完成，請稍後再試",C.yellow);
      return;
    }
    const check=window.PetHabitAdventure&&window.PetHabitAdventure.validateStart
      ? window.PetHabitAdventure.validateStart({
          featureEnabled:isFeatureEnabled("adventure"),
          date:new Date(),
          game,
          keys:adventureKeys,
          alreadyStarting:adventureStarting
        })
      : {ok:false,code:"foundation_missing",message:"探險基礎尚未準備好"};
    if(!check.ok){
      trackAdventureStartBlocked(game,check.code);
      toast2(check.message||"這個小冒險還在準備中",C.yellow);
      if(check.code==="night_closed")showCoachHint("adventure_night",adventureRestMessage());
      return;
    }
    adventureStartLockRef.current=true;
    setAdventureStarting(true);
    trackSafe("adventure_start_attempt",{game_id:game.id});
    const result=window.PetHabitAdventure.startAdventure({
      featureEnabled:isFeatureEnabled("adventure"),
      date:new Date(),
      game,
      keys:adventureKeys,
      alreadyStarting:false
    });
    if(result.ok&&result.consumed){
      localStorage.setItem(AdventureKeyManager.key(playerId),JSON.stringify(result.keys));
      setAdventureKeys(result.keys);
      trackSafe("adventure_key_consumed",{game_id:game.id,key_count:result.keys.length});
      trackSafe("adventure_started",{game_id:game.id});
      toast2("探險開始！🗝️",C.yellow);
      if(game.id==="maze_v1"&&window.PetHabitAdventure&&window.PetHabitAdventure.ForestMazeV1){
        const session=window.PetHabitAdventure.ForestMazeV1.createSession({seed:(playerId||"solo")+":"+Date.now()});
        setForestMaze(session);
        setForestMiss([]);
        setModal("forestMaze");
        trackSafe("forest_maze_started",{node_id:session.nodeId,key_count:result.keys.length});
      }
    }else{
      trackAdventureStartBlocked(game,result.code);
      toast2(result.message||"暫時不能開始探險",C.yellow);
    }
    setTimeout(()=>{adventureStartLockRef.current=false;setAdventureStarting(false);},550);
  };
  const MYSTERY_FOREST_GAME={id:"forest_random_pool_v1",label:"神秘森林",emoji:"🌲",available:true,status:"ready"};
  const syncForestProgress=(next)=>{
    if(next)setForestProgress(next);
    else if(forestPoolApi)setForestProgress(forestPoolApi.readProgress(playerId));
    return next;
  };
  const chooseForestReward=(seed)=>{
    const api=window.PetHabitAdventure&&window.PetHabitAdventure.MysteryForestV1;
    return api&&api.chooseReward?api.chooseReward(FOODS,seed||Date.now()):FOODS[Math.floor(Math.random()*FOODS.length)];
  };
  const forestGameTier=(gameType)=>{
    const progress=forestPoolApi?forestPoolApi.readProgress(playerId):forestProgress;
    return forestPoolApi&&forestPoolApi.getTier?forestPoolApi.getTier(progress,gameType):1;
  };
  const openForestAdventureSession=(gameType,session)=>{
    if(gameType==="sudoku"){
      setForestSudoku(session);
      setSelectedSudokuCell(null);
      setSudokuHint("");
      showJit("forest_sudoku");
      setModal("forestSudoku");
    }else{
      setMysteryForest(session);
      setMysteryForestMiss([]);
      showJit("forest_memory");
      setModal("mysteryForest");
    }
  };
  const resumeForestAdventureIfAny=()=>{
    if(!forestPoolApi)return false;
    const progress=forestPoolApi.readProgress(playerId);
    syncForestProgress(progress);
    const active=progress.currentAdventure;
    if(!active||!active.session||active.rewardClaimed)return false;
    openForestAdventureSession(active.gameType,active.session);
    toast2(active.completed?"寶箱還在等你收下 🎁":"回到剛剛的森林探險 🌲",C.yellow);
    trackSafe("forest_game_resumed",{game_type:active.gameType||"",completed:active.completed===true});
    return true;
  };
  const playableForestGames=()=>forestPoolApi?forestPoolApi.getPlayableGames({
    maze:false,
    memory:!!(window.PetHabitAdventure&&window.PetHabitAdventure.MysteryForestV1),
    sudoku:!!(window.PetHabitAdventure&&window.PetHabitAdventure.ForestSudokuV1)
  }):[];
  const createForestGameSession=(gameType,tier,seed)=>{
    const adventure=window.PetHabitAdventure||{};
    if(gameType==="sudoku"&&adventure.ForestSudokuV1)return adventure.ForestSudokuV1.createPuzzle({seed,tier});
    if(adventure.MysteryForestV1)return adventure.MysteryForestV1.createSession({
      seed,
      tier,
      pairCount:adventure.MysteryForestV1.pairCountForTier?adventure.MysteryForestV1.pairCountForTier(tier):3
    });
    return null;
  };
  const startMysteryForest=()=>{
    trackSafe("forest_selected",{entry:"map"});
    if(resumeForestAdventureIfAny())return;
    if(adventureStartLockRef.current){
      trackSafe("adventure_blocked",{game_id:MYSTERY_FOREST_GAME.id,reason:"already_starting"});
      toast2("正在準備神秘森林，請等一下",C.yellow);
      return;
    }
    if(!forestPoolApi){
      trackSafe("adventure_blocked",{game_id:MYSTERY_FOREST_GAME.id,reason:"forest_module_missing"});
      toast2("神秘森林還沒載入完成，請稍後再試",C.yellow);
      return;
    }
    const playable=playableForestGames();
    if(!playable.length){
      trackSafe("adventure_blocked",{game_id:MYSTERY_FOREST_GAME.id,reason:"no_playable_game"});
      toast2("森林小遊戲還沒準備好，請稍後再試",C.yellow);
      return;
    }
    const check=window.PetHabitAdventure&&window.PetHabitAdventure.validateStart
      ? window.PetHabitAdventure.validateStart({
          featureEnabled:isFeatureEnabled("adventure"),
          date:new Date(),
          game:MYSTERY_FOREST_GAME,
          keys:adventureKeys,
          alreadyStarting:adventureStarting
        })
      : {ok:false,code:"foundation_missing",message:"探險基礎尚未準備好"};
    if(!check.ok){
      trackSafe("adventure_blocked",{game_id:MYSTERY_FOREST_GAME.id,reason:check.code||"unknown"});
      toast2(check.message||"暫時不能進入神秘森林",C.yellow);
      if(check.code==="night_closed")showCoachHint("adventure_night",adventureRestMessage());
      return;
    }
    adventureStartLockRef.current=true;
    setAdventureStarting(true);
    const progress=forestPoolApi.readProgress(playerId);
    const selectedGame=forestPoolApi.selectGame(progress,playable,(playerId||"solo")+":forest:"+Date.now());
    const tier=forestPoolApi.getTier(progress,selectedGame.type);
    const seed=(playerId||"solo")+":"+selectedGame.type+":"+Date.now();
    const session=createForestGameSession(selectedGame.type,tier,seed);
    if(!session){
      adventureStartLockRef.current=false;
      setAdventureStarting(false);
      trackSafe("adventure_blocked",{game_id:selectedGame.id,reason:"session_create_failed"});
      toast2("森林小遊戲載入失敗，鑰匙還沒有使用",C.yellow);
      return;
    }
    const result=window.PetHabitAdventure.startAdventure({
      featureEnabled:isFeatureEnabled("adventure"),
      date:new Date(),
      game:selectedGame,
      keys:adventureKeys,
      alreadyStarting:false
    });
    if(result.ok&&result.consumed){
      localStorage.setItem(AdventureKeyManager.key(playerId),JSON.stringify(result.keys));
      setAdventureKeys(result.keys);
      syncForestProgress(forestPoolApi.startAdventure(playerId,selectedGame.type,session,{keyId:result.key&&result.key.id}));
      openForestAdventureSession(selectedGame.type,session);
      trackSafe("adventure_key_consumed",{game_id:MYSTERY_FOREST_GAME.id,game_type:selectedGame.type,key_count:result.keys.length});
      trackSafe("adventure_started",{game_id:MYSTERY_FOREST_GAME.id,game_type:selectedGame.type,key_count:result.keys.length});
      trackSafe("forest_game_started",{game_type:selectedGame.type,difficulty_tier:tier});
      if(selectedGame.type==="sudoku")showCoachHint("forest_sudoku_intro","每一排、每一列、每個四格小方塊裡，圖案都不能重複喔！");
      toast2("今天森林遇到「"+selectedGame.label+"」！🌲",C.yellow);
    }else{
      trackSafe("adventure_blocked",{game_id:selectedGame&&selectedGame.id||MYSTERY_FOREST_GAME.id,reason:result.code||"consume_failed"});
      toast2(result.message||"暫時不能進入神秘森林",C.yellow);
    }
    setTimeout(()=>{adventureStartLockRef.current=false;setAdventureStarting(false);},550);
  };
  const mapDestinations=[
    {id:"park",emoji:"🏫",name:"學校公園",sub:"一起出去玩",art:IMG.park_day,objectPosition:"center bottom"},
    {id:"forest",emoji:"🌲",name:"神秘森林",sub:"用鑰匙開始探險",art:IMG.mystery_forest_bg,objectPosition:"center center"},
    {id:"supply",emoji:"🍎",name:"補給屋",sub:"食物與玩具",art:IMG.destination_supply_shop,objectPosition:"center center"},
    {id:"style",emoji:"✨",name:"造型屋",sub:"小主人與寵物造型",art:IMG.destination_style_house,objectPosition:"center center"},
    {id:"wishHouse",emoji:"🌟",name:"願望屋",sub:"把努力慢慢存起來",art:IMG.destination_wish_house,objectPosition:"center center"},
  ];
  const startMapCarouselDrag=(e)=>{
    mapCarouselDragRef.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,moved:false};
    if(e.currentTarget&&e.currentTarget.setPointerCapture)e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveMapCarouselDrag=(e)=>{
    const d=mapCarouselDragRef.current;if(!d||d.id!==e.pointerId)return;
    if(Math.abs(e.clientX-d.startX)+Math.abs(e.clientY-d.startY)>8)d.moved=true;
  };
  const endMapCarouselDrag=(e)=>{
    const d=mapCarouselDragRef.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.startX;
    if(d.moved&&Math.abs(dx)>42){
      setMapCarouselIndex(i=>Math.max(0,Math.min(mapDestinations.length-1,i+(dx<0?1:-1))));
    }
    mapCarouselDragRef.current=null;
  };
  const startForestKidDrag=(e)=>{
    forestKidDragRef.current={id:e.pointerId,startX:e.clientX,base:forestKidPan};
    if(e.currentTarget&&e.currentTarget.setPointerCapture)e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveForestKidDrag=(e)=>{
    const d=forestKidDragRef.current;if(!d||d.id!==e.pointerId)return;
    setForestKidPan(Math.max(-94,Math.min(94,d.base+(e.clientX-d.startX))));
  };
  const endForestKidDrag=(e)=>{
    const d=forestKidDragRef.current;if(d&&d.id===e.pointerId)forestKidDragRef.current=null;
  };
  const openMapLocation=(loc)=>{
    trackSafe("map_location_selected",{location:loc});
    setSelectedMapDestination(loc);
    const worldDest=WORLD_DESTINATIONS.find(d=>d.id===loc);
    if(worldDest&&worldDest.status!=="active"){
      toast2("這裡正在準備中 🌱",C.yellow);
      return;
    }
    const destinationIndex=mapDestinations.findIndex(d=>d.id===loc);
    if(destinationIndex>=0)setMapCarouselIndex(destinationIndex);
    if(loc==="home"){
      setCurrentMapLocation("home");
      setTab("home");
      return;
    }
    if(loc==="park"){
      setCurrentMapLocation("park");
      setOutingScene("park");
      setTab("park");
      return;
    }
    if(loc==="forest"){
      setCurrentMapLocation("forest");
      setTab("forest");
      if(!forestBalloonClaimed&&isForestBalloonAfterLaunch()){
        setTimeout(()=>showForestBalloonGift("forest"),260);
      }
      return;
    }
    if(loc==="supply"){setCurrentMapLocation("supply");showJit("shop");setShopTab("food");setModal("shop");return;}
    if(loc==="style"){setCurrentMapLocation("style");showJit("shop");setShopTab("outfit");setModal("shop");return;}
    if(loc==="wishHouse"){setCurrentMapLocation("wishHouse");showJit("wish");setModal("wishHouse");return;}
    if(loc==="gacha"){toast2("這裡正在準備中 🌱",C.yellow);return;}
    if(loc==="shop"){setCurrentMapLocation("shop");showJit("shop");setShopTab("food");setModal("shop");return;}
  };
  const flipMysteryForestCard=(cardId)=>{
    const api=window.PetHabitAdventure&&window.PetHabitAdventure.MysteryForestV1;
    if(!mysteryForest||!api||mysteryForestMiss.length)return;
    const result=api.flipCard(mysteryForest,cardId);
    if(!result.ok)return;
    setMysteryForest(result.session);
    if(forestPoolApi)syncForestProgress(forestPoolApi.updateSession(playerId,result.session));
    if(result.code==="miss"){
      setMysteryForestMiss(result.missed||[]);
      setTimeout(()=>{
        setMysteryForest(current=>current&&api?api.clearMiss(current):current);
        setMysteryForestMiss([]);
      },700);
    }else if(result.code==="match"){
      trackSafe("memory_pair_matched",{game_id:"mystery_forest_v1",animal:result.animal&&result.animal.animalId||""});
      Audio.click();
    }else if(result.code==="game_complete"){
      const reward=api.chooseReward(FOODS,result.session.seed);
      const rewarded=api.attachReward(result.session,reward);
      setMysteryForest(rewarded);
      if(forestPoolApi)syncForestProgress(forestPoolApi.completeAdventure(playerId,"memory",rewarded,reward));
      trackSafe("memory_game_completed",{game_id:"mystery_forest_v1",pair_count:rewarded.pairCount||3});
      trackSafe("forest_game_completed",{game_type:"memory",difficulty_tier:rewarded.tier||forestGameTier("memory")});
      Audio.achieve();
    }
  };
  const claimMysteryForestReward=()=>{
    if(!mysteryForest||!mysteryForest.reward)return;
    const reward=mysteryForest.reward;
    const progress=forestPoolApi?forestPoolApi.readProgress(playerId):null;
    const active=progress&&progress.currentAdventure;
    if(active&&active.rewardClaimed){
      setMysteryForest(m=>m?{...m,phase:"done"}:m);
      return;
    }
    setBackpack(b=>({...b,[reward.id]:(b[reward.id]||0)+(reward.qty||1)}));
    if(forestPoolApi)syncForestProgress(forestPoolApi.markRewardClaimed(playerId));
    trackSafe("forest_reward_granted",{game_id:"mystery_forest_v1",food:reward.id,qty:reward.qty||1});
    trackSafe("adventure_completed",{game_id:"mystery_forest_v1"});
    grantGrowthPoints("forest_complete",PET_GROWTH_CONFIG.rewards.forest_complete);
    toast2("獲得「"+reward.label+"」×"+(reward.qty||1)+"！🎁",C.yellow);
    setMysteryForest(m=>m?{...m,phase:"done"}:m);
  };
  const closeMysteryForest=()=>{
    setMysteryForest(null);
    setMysteryForestMiss([]);
    setModal(null);
    setTab("map");
  };
  const closeMysteryForestFromPlay=()=>{
    if(mysteryForest&&mysteryForest.phase==="play"){
      if(!confirm("要先離開神秘森林嗎？\n這次已使用的鑰匙不會退回喔。"))return;
      trackSafe("adventure_abandoned",{game_id:"mystery_forest_v1"});
      if(forestPoolApi)syncForestProgress(forestPoolApi.clearCurrentAdventure(playerId));
    }
    closeMysteryForest();
  };
  const acknowledgeInstallHint=()=>{
    try{localStorage.setItem("petHabitInstallHintShown","true");}catch(e){}
    setModal(null);
  };
  const openParentBackupFromInstallHint=()=>{
    setParentInitialTab("reset");
    setModal("parent");
  };
  const maybeShowInstallHint=()=>{
    try{
      if(localStorage.getItem("petHabitInstallHintShown")==="true")return;
      const standalone=window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches;
      const iosStandalone=window.navigator&&window.navigator.standalone===true;
      if(standalone||iosStandalone)return;
      setTimeout(()=>setModal(m=>m||"installHint"),450);
    }catch(e){}
  };
  const schoolUnlocked=schoolGiftClaimed||localStorage.getItem(SCHOOL_SCENE_GIFT_KEY)==="true";
  const selectedScene=SCENE_REGISTRY[outingScene]||SCENE_REGISTRY.park;
  const activeOutingScene=(selectedScene.type==="outing"&&isSceneUnlocked(selectedScene))?selectedScene.id:"park";
  const goTab=(next)=>{
    if(focusEndsAt){
      setModal("focusExitConfirm");
      return;
    }
    setTab(next);
    if(["tasks","room","diary"].includes(next))showJit(next);
  };

  useEffect(()=>{
    if(tab==="map")trackSafe("map_opened",{key_count:adventureKeys.length});
  },[tab,adventureKeys.length]);

  // persist
  useEffect(()=>{
    let unsubscribeAuth=null;
    let unsubscribeCloud=null;
    let cancelled=false;
    if(window.PetHabitPlatform&&window.PetHabitPlatform.bootstrapPlatformFoundation){
      window.PetHabitPlatform.bootstrapPlatformFoundation({featureFlags:FEATURE_FLAGS}).then(()=>{
        window.__petHabitMark&&window.__petHabitMark("auth_restore_done");
        if(cancelled)return;
        refreshSyncDebug();
        const d=window.PetHabitPlatform&&window.PetHabitPlatform.getSyncDebugState?window.PetHabitPlatform.getSyncDebugState():null;
        const auth=d&&d.authStatus;
        syncGoogleAuthUi(auth);
        if(window.PetHabitPlatform&&window.PetHabitPlatform.subscribeAuthState){
          unsubscribeAuth=window.PetHabitPlatform.subscribeAuthState(({event,status})=>{
            syncGoogleAuthUi(status);
            refreshSyncDebug();
          });
        }
        if(window.PetHabitPlatform&&window.PetHabitPlatform.subscribeCloudSaveState){
          unsubscribeCloud=window.PetHabitPlatform.subscribeCloudSaveState((state)=>{
            setCloudSaveState(state||{status:"unknown"});
            refreshSyncDebug();
          });
          refreshCloudSaveState();
        }
      }).catch(()=>{window.__petHabitMark&&window.__petHabitMark("auth_restore_done");});
    }
    return ()=>{cancelled=true;if(typeof unsubscribeAuth==="function")unsubscribeAuth();if(typeof unsubscribeCloud==="function")unsubscribeCloud();};
  },[]);

  useEffect(()=>{
    try{const s=JSON.parse(localStorage.getItem(saveKey)||"{}");
      if(s.profile)setProfile(s.profile);if(s.points!=null)setPoints(s.points);
      if(s.tasks)setTasks(s.tasks);else setTasks(DEFAULT_TASKS);
      if(s.checked)setChecked(s.checked);if(s.owned)setOwned(s.owned);
      if(s.equipped){
        const room=migrateRugSlot(s.equipped,roomDecorPos);
        setEquipped(room.equipped);
        if(room.positions!==roomDecorPos)setRoomDecorPos(room.positions);
      }
      if(s.backpack)setBackpack(s.backpack);
      if(s.hunger!=null)setHunger(s.hunger);if(s.diary)setDiary(s.diary);
      if(s.wishes)setWishes(normalizeWishesV13(s.wishes));
      if(s.wishHouseStars!=null)setWishHouseStars(Math.max(0,Number(s.wishHouseStars)||0));
      else if(s.wishes){const legacy=getCurrentPersonalWish(normalizeWishesV13(s.wishes));setWishHouseStars(Math.max(0,Number(legacy&&legacy.savingsStars||0)));}
      if(s.wishMemories)setWishMemories(wishMemoriesFromWishes(s.wishes,s.wishMemories));
      else if(s.wishes)setWishMemories(wishMemoriesFromWishes(s.wishes,[]));
      const loadedLedger=normalizeStarLedger(s.starLedger&&s.starLedger.length?s.starLedger:readRewardLedger(playerId));
      setStarLedger(loadedLedger);writeRewardLedger(playerId,loadedLedger);
      if(s.familyPromiseRequests)setFamilyPromiseRequests(Array.isArray(s.familyPromiseRequests)?s.familyPromiseRequests:[]);
      const fam=readFamily();
      if(fam&&Array.isArray(fam.familyPromises))setFamilyPromises(fam.familyPromises);
      if(s.bonusTasks)setBonusTasks(s.bonusTasks);
      if(s[FOREST_BALLOON_SAVE_FIELD]===true||Array.isArray(s.owned)&&s.owned.includes(FOREST_BALLOON_ID)){
        setForestBalloonClaimed(true);
        localStorage.setItem(playerStorageKey(FOREST_BALLOON_LOCAL_KEY),"true");
      }
      if(s.officialEventProgress)setOfficialEventProgress(s.officialEventProgress);
      if(s.achievements)setAchievements(s.achievements);if(s.streak!=null)setStreak(s.streak);
      if(s.petMood!=null)setPetMood(s.petMood);if(s.poops)setPoops(s.poops);
      const normalizedGrowth=normalizePetGrowth(s.growth_stage,Number(s.growth_points!=null?s.growth_points:s.growthPoints||0)||0);
      setGrowthPoints(normalizedGrowth.points);
      setGrowthStage(normalizedGrowth.stage);
      interactionGrowthRef.current=s.interactionGrowth||null;
      if(s.sfxOn!=null)setSfxOn(s.sfxOn!==false);
      if(s.neglect)setNeglect({...s.neglect,cost:0});
      if(s.approvalMode)setApprovalMode(s.approvalMode);
    }catch(e){}
    window.__petHabitMark&&window.__petHabitMark("local_save_ready");
  },[saveKey]);

  useEffect(()=>{
    if(!profile)return;
    const normalizedWishes=normalizeWishesV13(wishes);
    const normalizedMemories=wishMemoriesFromWishes(normalizedWishes,wishMemories);
    const normalizedLedger=normalizeStarLedger(starLedger);
    const nextSave={profile,points,tasks,checked,owned,equipped,backpack,hunger,diary,wishes:normalizedWishes,wishHouseStars,wishMemories:normalizedMemories,familyPromiseRequests,starLedger:normalizedLedger,bonusTasks,officialEventProgress,achievements,streak,petMood,growth_points:growthPoints,growth_stage:growthStage,interactionGrowth:interactionGrowthRef.current,sfxOn,poops,neglect,approvalMode,[FOREST_BALLOON_SAVE_FIELD]:forestBalloonClaimed===true};
    localStorage.setItem(saveKey,JSON.stringify(nextSave));
    writeRewardLedger(playerId,normalizedLedger);
    if(window.PetHabitPlatform&&window.PetHabitPlatform.markCloudSaveDirty&&cloudDirtyReadyRef.current){
      window.PetHabitPlatform.markCloudSaveDirty("player_save_changed");
    }
    cloudDirtyReadyRef.current=true;
    if(DEVELOPER_MODE&&window.PetHabitPlatform&&window.PetHabitPlatform.PlatformFoundationState&&window.PetHabitPlatform.PlatformFoundationState.result&&window.PetHabitPlatform.PlatformFoundationState.result.data){
      const sm=window.PetHabitPlatform.PlatformFoundationState.result.data.saveManager;
      if(sm&&sm.savePlayer)sm.savePlayer(playerId,nextSave,{enqueue:false});
      refreshSyncDebug();
    }
  },[saveKey,profile,points,tasks,checked,owned,equipped,backpack,hunger,diary,wishes,wishHouseStars,wishMemories,familyPromiseRequests,starLedger,bonusTasks,officialEventProgress,achievements,streak,petMood,growthPoints,growthStage,sfxOn,poops,neglect,approvalMode,forestBalloonClaimed]);

  useEffect(()=>{
    const fam=readFamily();
    if(!fam)return;
    const next={...fam,familyPromises:Array.isArray(familyPromises)?familyPromises:[],officialEventsEnabled:officialEventsEnabled!==false};
    saveFamily(next);
    if(window.PetHabitPlatform&&window.PetHabitPlatform.markCloudSaveDirty&&cloudDirtyReadyRef.current){
      window.PetHabitPlatform.markCloudSaveDirty("family_promises_changed");
    }
  },[familyPromises,officialEventsEnabled]);

  useEffect(()=>{
    if(!profile)return;
    const todayKey=ymd();
    grantAdventureKey("daily_login","daily_login:"+(playerId||"solo")+":"+todayKey,true);
  },[profile&&profile.petType,playerId]);

  useEffect(()=>{
    if(!profile||forestBalloonClaimed||forestBalloonAutoShownRef.current)return;
    if(!isForestBalloonLaunchWindow())return;
    forestBalloonAutoShownRef.current=true;
    const timer=setTimeout(()=>showForestBalloonGift("launch"),650);
    return ()=>clearTimeout(timer);
  },[profile,forestBalloonClaimed,playerId]);

  useEffect(()=>{
    if(!forestBalloonClaimed&&owned&&owned.includes(FOREST_BALLOON_ID)){
      setForestBalloonClaimed(true);
      localStorage.setItem(playerStorageKey(FOREST_BALLOON_LOCAL_KEY),"true");
    }
  },[owned,forestBalloonClaimed,playerId]);

  useEffect(()=>{
    if(!roomEdit)return;
    setRoomDecorDrawerOpen(true);
    showCoachHint("room_decorate","拖動房間裡的裝飾，可以放到喜歡的位置。\n從下方選擇新的裝飾放進房間。");
  },[roomEdit]);

  useEffect(()=>{
    if(tab!=="park"||modal||helpTopic)return;
    if(activeOutingScene==="adventure_camp"){
      showCoachHint(isAdventureOpenNow()?"adventure_camp_intro":"adventure_night",
        isAdventureOpenNow()
          ?"這裡是探險營地。\n有鑰匙時，可以從寶箱開始一趟小冒險。"
          :adventureRestMessage());
    }else{
      showCoachHint("outing_drag","可以拖動小主人和寵物，放到喜歡的位置。");
    }
  },[tab,activeOutingScene,modal,helpTopic]);

  useEffect(()=>{
    const active=tab==="park"&&activeOutingScene==="adventure_camp";
    if(active&&!adventureCampActiveRef.current){
      trackSafe("adventure_camp_entered",{state:isAdventureOpenNow()?"open":"view_only",key_count:adventureKeys.length});
    }
    adventureCampActiveRef.current=active;
  },[tab,activeOutingScene]);

  useEffect(()=>{
    if(modal!=="googleLogin")return;
    setGoogleLoadState("idle");
    setGoogleError("");
  },[modal,localSaveId]);

  // UI 偏好獨立保存，避免改動既有 habitKingdom 存檔格式。
  // Updated by Claude on 2026/06/23 — removed weather_hk persistence (no longer manual/clicked)
  useEffect(()=>{
    const id=setTimeout(()=>{
      localStorage.setItem(playerStorageKey("musicOn_hk"),String(musicOn));
      localStorage.setItem(playerStorageKey("sfxOn_hk"),String(sfxOn));
      localStorage.setItem(playerStorageKey("outingScene_hk"),activeOutingScene);
      const roomKey=playerStorageKey("roomDecorPos_hk"),roomValue=JSON.stringify(roomDecorPos);
      // Keep existing serialization byte-for-byte when the position values did not change.
      const roomChanged=JSON.stringify(safeParseJSON(localStorage.getItem(roomKey),null))!==roomValue;
      if(roomChanged)localStorage.setItem(roomKey,roomValue);
      if(roomChanged&&roomDecorDirtyRef.current&&window.PetHabitPlatform&&window.PetHabitPlatform.markCloudSaveDirty)window.PetHabitPlatform.markCloudSaveDirty("room_decor_changed");
      roomDecorDirtyRef.current=false;
    },200);
    return()=>clearTimeout(id);
  },[musicOn,sfxOn,activeOutingScene,roomDecorPos]);

  /* Updated by Claude on 2026/06/23
     Reason: Auto day/night park background. Checks real device time every minute so the
     scene flips to night automatically at 19:00 without needing a page reload, and flips
     back to day at any time before 19:00 (e.g. if app stays open overnight into morning). */
  useEffect(()=>{
    const checkTime=()=>{
      const phase=getWorldTimePhase();
      setWorldTimePhase(phase);
      setIsNight(phase==="night");
    };
    checkTime();
    const id=setInterval(checkTime,60000);
    return()=>clearInterval(id);
  },[]);

  useEffect(()=>{
    Audio.setSfxOn(sfxOn);
  },[sfxOn]);

  useEffect(()=>{
    if(modal==="shop"&&shopTab==="entrance")setShopTab("food");
  },[modal,shopTab]);

  // 音樂啟動 - 第一次點擊頁面時啟動
  useEffect(()=>{
    if(!profile)return;
    const startOnClick=()=>{
      if(musicOn){Audio.startMusic(true);}
      document.removeEventListener("click",startOnClick);
      document.removeEventListener("touchstart",startOnClick);
    };
    document.addEventListener("click",startOnClick);
    document.addEventListener("touchstart",startOnClick);
    return()=>{
      document.removeEventListener("click",startOnClick);
      document.removeEventListener("touchstart",startOnClick);
    };
  },[profile,musicOn]);
  useEffect(()=>{
    if(!profile)return;
    const today=new Date().toLocaleDateString("zh-TW");
    const lastLoginKey=playerStorageKey("lastLogin_hk");
    const last=localStorage.getItem(lastLoginKey);
    if(last!==today){
      if(last){
        const prev=new Date(last),now=new Date();prev.setHours(0,0,0,0);now.setHours(0,0,0,0);
        const gap=Math.round((now-prev)/(1000*60*60*24));
        if(gap>=7)setNeglect({level:7,sleeping:true,roomMess:true,dirty:true,cost:0,needsBath:true,welcomePending:true});
        else if(gap>=5)setNeglect({level:5,sleeping:true,roomMess:true,dirty:true,cost:0,needsBath:true,welcomePending:false});
        else if(gap>=3)setNeglect({level:3,sleeping:true,roomMess:true,dirty:false,cost:0,needsBath:false,welcomePending:false});
      }
      localStorage.setItem(lastLoginKey,today);
      setPoints(p=>p+5);
      setTimeout(()=>{toast2("每日登入！+5⭐ 可以買蘋果囉🍎","#88cc88");Audio.login();},900);
    }
    // 清理3天前的任務記錄
    setChecked(prev=>{
      const cleaned={};
      const now=new Date();
      Object.keys(prev).forEach(key=>{
        // key格式: kid-日期-id 或 ok-日期-id 或 wkid-日期-id 或 wkok-日期-id
        const parts=key.split("-");
        if(parts.length>=3){
          // 取出日期部分（第2個-之後，最後一個-之前）
          const dateStr=parts.slice(1,parts.length-1).join("-");
          try{
            const d=new Date(dateStr);
            const diffDays=(now-d)/(1000*60*60*24);
            if(diffDays<=3)cleaned[key]=prev[key];
          }catch(e){cleaned[key]=prev[key];}
        }else{cleaned[key]=prev[key];}
      });
      return cleaned;
    });
  },[profile]);

  // 舊存檔第一次升級時，讓孩子自己建立小主人；不動原本任務與星星
  useEffect(()=>{
    if(profile&&!profile.gender&&modal==null)setModal("avatarSetup");
  },[profile]);

  useEffect(()=>{
    if(profile&&profile.gender&&neglect.welcomePending&&modal==null)setModal("welcomeBack");
  },[profile,neglect.welcomePending,modal]);

  useEffect(()=>{
    if(!profile||!profile.gender||modal!=null||!founderGiftEligible)return;
    const key=playerStorageKey("founderGift_v1_claimed");
    if(localStorage.getItem(key)!=="true")setModal("founderGift");
  },[profile,modal,founderGiftEligible]);

  useEffect(()=>{
    if(!profile||modal!=null)return;
    if(localStorage.getItem(SCHOOL_SCENE_CEREMONY_KEY)==="true")return;
    if(founderGiftEligible&&localStorage.getItem(playerStorageKey("founderGift_v1_claimed"))!=="true")return;
    if(localStorage.getItem(SCHOOL_SCENE_GIFT_KEY)==="true")setSchoolGiftClaimed(true);
    setSchoolGiftCeremonyStep("letter");
    setModal("schoolSceneGift");
  },[profile,modal,founderGiftEligible]);

  // Christmas gift: waits for the first-visit letter, and shows until the
  // outfit is owned (ownership is saved and backed up with the child).
  useEffect(()=>{
    if(!profile||!profile.gender||modal!=null||focusEndsAt||neglect.welcomePending)return;
    if(!isChristmasGiftWindow()||owned.indexOf(christmasOutfitFor(profile.gender).id)>=0)return;
    if(localStorage.getItem(SCHOOL_SCENE_CEREMONY_KEY)!=="true")return;
    setChristmasGiftStep("letter");
    setModal("christmasGift");
  },[profile,modal,owned,focusEndsAt,neglect.welcomePending]);

  useEffect(()=>{
    if(!profile||!profile.gender||modal!=null||focusEndsAt||neglect.welcomePending)return;
    if(!isNewYearGiftWindow()||owned.indexOf(NEW_YEAR_HAT_ID)>=0)return;
    if(localStorage.getItem(SCHOOL_SCENE_CEREMONY_KEY)!=="true")return;
    setNewYearGiftStep("letter");
    setModal("newYearGift");
  },[profile,modal,owned,focusEndsAt,neglect.welcomePending]);

  // Backup needs a parent: right after signing in, then at most once a week.
  // Gifts and letters above come first, so this only fills an empty screen.
  const cloudWaiting=cloudNeedsParent(cloudSaveState);
  useEffect(()=>{
    if(!cloudWaiting||!profile||!profile.gender||modal!=null||focusEndsAt||neglect.welcomePending)return;
    if(localStorage.getItem(SCHOOL_SCENE_CEREMONY_KEY)!=="true")return;
    if(Date.now()-Number(localStorage.getItem(CLOUD_PROMPT_LATER_KEY)||0)<CLOUD_PROMPT_PAUSE_MS)return;
    setModal(m=>m==null?"cloudBackupPrompt":m);
  },[cloudWaiting,profile,modal,focusEndsAt,neglect.welcomePending]);
  useEffect(()=>{
    if(cloudSaveState.status==="synced")setModal(m=>m==="cloudBackupPrompt"?null:m);
  },[cloudSaveState.status]);
  const postponeCloudPrompt=()=>{
    localStorage.setItem(CLOUD_PROMPT_LATER_KEY,String(Date.now()));
    setModal(null);
  };
  const openParentBackup=()=>{
    localStorage.setItem(CLOUD_PROMPT_LATER_KEY,String(Date.now()));
    setParentInitialTab("reset");
    setModal("parent");
  };

  // streak check
  useEffect(()=>{
    if(!profile)return;
    const day=new Date().getDay();
    const today=new Date().toLocaleDateString("zh-TW");
    const allDone=tasks.every(h=>!!checked["ok-"+today+"-"+h.id]);
    if(!allDone)return;
    const lastStreakKey=playerStorageKey("lastStreak_hk");
    const lastS=localStorage.getItem(lastStreakKey);
    if(lastS===today)return;
    const yest=new Date();yest.setDate(yest.getDate()-1);
    const yStr=yest.toLocaleDateString("zh-TW");
    const ns=lastS===yStr?streak+1:1;
    setStreak(ns);
    localStorage.setItem(lastStreakKey,today);
    if(ns===3){toast2("連續3天全部完成！🔥 成就解鎖！","#FF9F3F");unlockAch("a12");}
    if(ns===7){setPoints(p=>p+100);toast2("連續7天！🎉 獎勵+100⭐","#FFD700");unlockAch("a12");}
    if(ns===5){toast2("連續5天！⭐ 超厲害！","#FF9F3F");}
    unlockAch("a3");
  },[checked,profile]);

  useEffect(()=>{
    if(!profile||!tasks.length)return;
    const today=new Date().toLocaleDateString("zh-TW");
    const done=tasks.every(h=>checked["kid-"+today+"-"+h.id]||checked["ok-"+today+"-"+h.id]);
    const key=playerStorageKey("allDoneCelebrate_hk");
    if(done&&localStorage.getItem(key)!==today){
      localStorage.setItem(key,today);
      trackSafe("finish_daily",{pet:profile.petType,task:"daily"});
      trackSafe("complete_product",{pet:profile.petType,task:"daily"});
      grantAdventureKey("daily_habits","daily_habits:"+(playerId||"solo")+":"+ymd(),true);
      setAllDoneCelebrate(true);
      startPetAction("hug","✨ 今天完成所有小約定！",50,1800);
      setPetMood(m=>Math.min(100,m+8));
      Audio.approve();
      setTimeout(()=>setAllDoneCelebrate(false),1800);
    }
  },[checked,profile,tasks]);

  useEffect(()=>{
    if(!profile||modal||!officialEventsEnabled)return;
    const ev=getActiveOfficialEvents()[0];
    if(!ev)return;
    const key=playerStorageKey("officialEventSeen_"+ev.id);
    if(localStorage.getItem(key)!=="true")setModal("eventIntro-"+ev.id);
  },[profile,modal,officialEventsEnabled]);

  useEffect(()=>{
    if(!focusEndsAt)return;
    const t=setInterval(()=>{
      const now=Date.now();
      setFocusNow(now);
      if(now>=focusEndsAt){
        clearInterval(t);
        setFocusEndsAt(null);
        setModal("focusDone");
        Audio.achieve();
      }
    },1000);
    return()=>clearInterval(t);
  },[focusEndsAt]);

  useEffect(()=>{
    if(!profile)return;
    OFFICIAL_EVENTS.forEach(ev=>{
      const ep=ensureEventProgress(officialEventProgress,ev);
      const allDone=ev.missions.every(m=>(ep[m.id]&&ep[m.id].count||0)>=m.target);
      if(allDone&&!ep.rewardClaimed){
        setBackpack(b=>({...b,[ev.reward.foodId]:(b[ev.reward.foodId]||0)+ev.reward.qty}));
        setOfficialEventProgress(all=>({...all,[ev.id]:{...ep,rewardClaimed:true,completedAt:new Date().toISOString()}}));
        grantGrowthPoints("special_mission",PET_GROWTH_CONFIG.rewards.special_mission);
        setModal("eventComplete-"+ev.id);
      }
    });
  },[officialEventProgress,profile]);

  // poop - 更可靠的觸發機制
  useEffect(()=>{
    const POOP_HOURS=[7,17,20];
    const check=()=>{
      const now=new Date();
      const h=now.getHours();
      const dateStr=now.toLocaleDateString("zh-TW");
      if(POOP_HOURS.indexOf(h)>=0){
        const key=dateStr+"-h"+h;
        setPoops(ps=>{
          if(ps.find(p=>p.key===key))return ps;
          return [...ps,{key,time:h+":00"}];
        });
      }
    };
    check();
    const t=setInterval(check,30000); // 每30秒檢查一次
    return()=>clearInterval(t);
  },[]);

  useEffect(()=>{if(poops.length>0)setPetMood(m=>Math.max(0,m-4));},[poops.length]);
  useEffect(()=>{const t=setInterval(()=>setHunger(h=>Math.max(0,h-2)),45000);return()=>clearInterval(t);},[]);

  const toast2=useCallback((msg,color)=>{
    setToast({msg,color:color||C.butter});
    if(tRef.current)clearTimeout(tRef.current);
    tRef.current=setTimeout(()=>setToast({msg:"",color:C.butter}),2800);
  },[]);

  useEffect(()=>{
    if(!switchNoticeName)return;
    toast2("🌸 已經換成 "+switchNoticeName+" 囉！",C.peach);
    if(onSwitchNoticeShown)onSwitchNoticeShown();
  },[switchNoticeName]);

  const trackPetHabitEvent=useCallback((event,params={})=>{
    trackSafe(event,{
      pet:(profile&&profile.petType)||"horse",
      familyId:"local",
      childId:playerId||"",
      ...params
    });
  },[profile,playerId]);

  useEffect(()=>{
    if(!profile)return;
    trackPetHabitEvent("start_product");
    if(window.MaggieAnalytics&&window.MaggieAnalytics.trackReturnOnce)window.MaggieAnalytics.trackReturnOnce();
  },[profile]);

  const unlockAch=useCallback((id)=>{
    setAchievements(prev=>{
      if(prev.indexOf(id)>=0)return prev;
      const a=ACHIEVEMENTS.find(x=>x.id===id);
      if(a){setTimeout(()=>toast2("🏅 成就解鎖："+a.label+"！"),400);Audio.achieve();}
      return [...prev,id];
    });
  },[]);

  const startPetAction=useCallback((action,text,x,duration)=>{
    if(actionRef.current)clearTimeout(actionRef.current);
    setPetAction(action);setActionText(text||"");
    if(x!=null)setPetRoomX(x);
    actionRef.current=setTimeout(()=>{setPetAction("idle");setActionText("");setPetRoomX(54);},duration||3800);
  },[]);

  // 房間裡的自主生活：散步、打哈欠、睡覺、看窗與使用已放置家具
  useEffect(()=>{
    if(!profile||tab!=="room"||roomEdit||neglect.sleeping)return;
    const live=()=>{
      const actions=[
        {action:"walk",text:"在房間散散步～",x:Math.random()>.5?36:64,duration:4200},
        {action:"window",text:"窗外今天看起來真漂亮",x:54,duration:4000},
      ];
      if(worldTimePhase==="night"){
        actions.push(
          {action:"yawn",text:"有點想睡了～",x:50,duration:3200},
          {action:"sleep",text:"呼嚕……做個好夢 💤",x:50,duration:5200},
          {action:"yawn",text:"慢慢眨眼，準備休息～",x:48,duration:3200}
        );
      }else{
        actions.push({action:"yawn",text:"哈啊～伸個懶腰",x:50,duration:2600});
      }
      Object.keys(FURNITURE_ACTIONS).forEach(id=>{
        if(Object.values(equipped).indexOf(id)>=0)actions.push({...FURNITURE_ACTIONS[id],duration:4200});
      });
      const a=actions[Math.floor(Math.random()*actions.length)];startPetAction(a.action,a.text,a.x,a.duration);
    };
    const first=setTimeout(live,2200),timer=setInterval(live,9000);
    return()=>{clearTimeout(first);clearInterval(timer);};
  },[profile,tab,roomEdit,equipped,neglect.sleeping,startPetAction,worldTimePhase]);

  const persistOwnerPosition=(scene,pos)=>{
    const key=playerStorageKey(scene==="room"?"roomOwnerPos_hk":scene==="park"?"parkOwnerPos_hk":"homeOwnerPos_hk");
    localStorage.setItem(key,JSON.stringify(pos));
    if(window.PetHabitPlatform&&window.PetHabitPlatform.markCloudSaveDirty){
      window.PetHabitPlatform.markCloudSaveDirty(scene+"_owner_position_changed");
    }
  };
  const tapOwnerToWalk=(scene,e)=>{
    if(!e||!e.currentTarget||roomEdit&&scene==="room")return;
    const interactive=e.target&&e.target.closest&&e.target.closest("button,input,textarea,select,[data-no-walk]");
    if(interactive&&interactive!==e.currentTarget)return;
    const target=MOVEMENT.targetFromPointer(scene,e);
    if(!target)return;
    if(target.blocked){
      setSpeech("那邊走不過去喔");
      setTimeout(()=>setSpeech(""),1400);
      return;
    }
    const current=scene==="room"?roomOwnerPos:scene==="park"?parkOwnerPos:homeOwnerPos;
    const pos=target.pos;
    const duration=MOVEMENT.durationMs(scene,current,pos);
    setOwnerMoveMs(duration);
    setOwnerPositionForScene(scene,pos);
    setSpeech(scene==="home"?"回家啦～":scene==="room"?"今天想在房間做什麼呢？":"外面好舒服 🌿");
    setTimeout(()=>{persistOwnerPosition(scene,pos);setSpeech("");},duration);
  };
  const getOwnerSceneRef=(scene)=>scene==="room"?roomSceneRef:homeSceneRef;
  const setOwnerPositionForScene=(scene,pos)=>{
    if(scene==="room")setRoomOwnerPos(pos);
    else if(scene==="park")setParkOwnerPos(pos);
    else setHomeOwnerPos(pos);
  };
  const startOwnerDrag=(scene,e)=>{
    if(!e||!e.currentTarget)return;
    e.stopPropagation();
    const sceneRef=getOwnerSceneRef(scene);
    const rect=sceneRef.current&&sceneRef.current.getBoundingClientRect&&sceneRef.current.getBoundingClientRect();
    if(!rect||!rect.width||!rect.height)return;
    const current=scene==="room"?roomOwnerPos:homeOwnerPos;
    ownerDragRef.current={scene,id:e.pointerId,rect,startX:e.clientX,startY:e.clientY,base:current,moved:false};
    if(e.currentTarget.setPointerCapture)e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveOwnerDrag=(e)=>{
    const d=ownerDragRef.current;
    if(!d||d.id!==e.pointerId)return;
    const x=d.base.x+(e.clientX-d.startX)/d.rect.width*100;
    const y=d.base.y+(e.clientY-d.startY)/d.rect.height*100;
    if(Math.abs(e.clientX-d.startX)+Math.abs(e.clientY-d.startY)>4)d.moved=true;
    setOwnerPositionForScene(d.scene,clampOwnerToZone(d.scene,{x,y}));
  };
  const endOwnerDrag=(e)=>{
    const d=ownerDragRef.current;
    if(!d||d.id!==e.pointerId)return;
    const finalPos=clampOwnerToZone(d.scene,{
      x:d.base.x+(e.clientX-d.startX)/d.rect.width*100,
      y:d.base.y+(e.clientY-d.startY)/d.rect.height*100
    });
    setOwnerPositionForScene(d.scene,finalPos);
    if(d.moved){
      ownerDragClickGuardRef.current=true;
      setTimeout(()=>{ownerDragClickGuardRef.current=false;},120);
      persistOwnerPosition(d.scene,finalPos);
    }
    ownerDragRef.current=null;
  };

  const saveSnapshot=()=>localStorage.setItem(saveKey,JSON.stringify({
    profile,points,tasks,checked,owned,equipped,backpack,hunger,diary,wishes,bonusTasks,officialEventProgress,achievements,streak,petMood,poops,neglect,approvalMode
  }));

  const [viewportWidth,setViewportWidth]=useState(()=>window.innerWidth||480);
  useEffect(()=>{
    const onResize=()=>setViewportWidth(window.innerWidth||480);
    window.addEventListener("resize",onResize);
    return()=>window.removeEventListener("resize",onResize);
  },[]);
  const layoutMode=viewportWidth<600?"compact":viewportWidth<=1024?"medium":"wide";
  const isCompact=layoutMode==="compact",isMedium=layoutMode==="medium",isWide=layoutMode==="wide";
  const isTablet=!isCompact;
  const shellMax=isWide?1120:isMedium?760:480;
  const px=isWide?28:isMedium?22:14;
  const fs=b=>b*(isWide?1.22:isMedium?1.14:1);

  if(!profile)return <div style={themeVars(themeId)}><Onboarding initialKidName={playerName} onDone={p=>{
    const {approvalMode:initialApprovalMode,...profileData}=p;
    setApprovalMode(initialApprovalMode||"approval");
    setProfile(profileData);
    // 新玩家預設擁有對應性別的休閒衣服
    const defaultOutfitId=p.gender==="boy"?"casual_b":"casual_g";
    setOwned(o=>Array.from(new Set([...o,defaultOutfitId,STARTER_ROOM_BED_ID])));
    setEquipped(e=>({...e,bl:e.bl||STARTER_ROOM_BED_ID}));
    setRoomDecorPos(pos=>({...pos,[STARTER_ROOM_BED_ID]:{left:"12%",top:"31%"}}));
    if(p.tasks)setTasks(p.tasks);if(onProfileChange)onProfileChange(p.kidName);
  }}/></div>;

  /* Updated by Claude on 2026/06/23
     Reason: Force simple pet reselection after PNG asset update (6→4 pet roster).
     Every existing player sees this exactly once. Only profile.petType and the
     completion flag are changed — everything else in profile (kidName, pin, gender,
     skin, tasks, etc.) is preserved via the {...profile} spread, and all other game
     state (points/owned/equipped/diary/wishes/streak/room layout/purchases) is
     untouched because this only calls setProfile, not any of the other setters. */
  if(!profile.petUpdate20260623Completed){
    return <div style={themeVars(themeId)}>
      <PetReselect currentPetType={profile.petType} onConfirm={(newPetType)=>{
        setProfile({...profile,petType:newPetType,ownedPets:Array.from(new Set([...(profile.ownedPets||[]),newPetType])),petUpdate20260623Completed:true});
      }}/>
    </div>;
  }

  // computed
  const day=new Date().getDay();
  const today=new Date().toLocaleDateString("zh-TW");
  const petType=(profile&&profile.petType)||"horse";
  const ownedPets=Array.from(new Set([...(Array.isArray(profile&&profile.ownedPets)?profile.ownedPets:[]),petType]));
  const approved=tasks.filter(h=>!!checked["ok-"+today+"-"+h.id]).length;
  const doneToday=tasks.filter(h=>!!checked["ok-"+today+"-"+h.id]||!!checked["kid-"+today+"-"+h.id]).length;
  const waitingToday=doneToday-approved;
  const todayTaskHint=waitingToday>0
    ?(doneToday===tasks.length?"都做完了！等爸媽確認，星星就會存入 💛":"有 "+waitingToday+" 個等爸媽確認 💛")
    :tasks.length>0&&approved===tasks.length?"今天的約定都完成了！🎉":"點這裡完成今日任務 →";
  const isWeekend=day===0||day===6;
  const moodFromHabits=approved===0?0:approved<2?1:approved<4?3:approved<6?4:5;
  const mood=Math.min(5,Math.round((moodFromHabits/5*50+petMood/100*50)/20));
  const lv=LEVELS.reduce((a,l)=>points>=l.min?l:a,LEVELS[0]);
  const currentGrowth={...getPetGrowthStage(growthStage),points:growthPoints};
  const petStatusText=hunger<30?"有點餓":petMood<35?"想要陪伴":"狀態很好";
  const nxtLv=LEVELS[Math.min(lv.lv,4)];
  const lvProg=lv.lv<5?Math.min(100,((points-lv.min)/(nxtLv.min-lv.min))*100):100;
  const wp=ROOMITEMS.find(i=>i.id===equipped.wp);
  /* Updated by Claude on 2026/06/29 (UI Sprint)
     Reason: these were fixed px offsets tuned for the old flat-gradient room
     background is now a simplified empty room made for furniture placement.
     Wall slots stay on open wall areas; floor slots use bottom/left anchors so
     large furniture can sit on the floor instead of reading like tiny stickers. */
  const roomPos={
    tl:{top:"18%",left:"47%"},
    tr:{top:"18%",right:"12%"},
    ml:{bottom:"21%",left:"18%"},
    mr:{bottom:"21%",right:"18%"},
    bl:{bottom:"8%",left:"20%"},
    br:{bottom:"8%",right:"18%"},
    rug:{bottom:"8%",left:"38%"}
  };
  const getRoomSlotPos=(slotId,item)=>item&&roomDecorPos[item.id]?roomDecorPos[item.id]:(roomDecorPos[slotId]||roomPos[slotId]||{});
  const startRoomDecorDrag=(e,slotId,item)=>{
    if(!roomEdit)return;
    e.stopPropagation();
    const elRect=e.currentTarget.getBoundingClientRect();
    roomDecorDragRef.current={slotId,itemId:item&&item.id,moved:false,offsetX:e.clientX-elRect.left,offsetY:e.clientY-elRect.top,width:elRect.width,height:elRect.height,visual:window.PetHabitRoomComposition.visualFor(item,isCompact)};
    if(e.currentTarget.setPointerCapture)e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveRoomDecorDrag=(e)=>{
    if(!roomEdit||!roomDecorDragRef.current||!roomSceneRef.current)return;
    e.stopPropagation();
    const rect=roomSceneRef.current.getBoundingClientRect();
    const drag=roomDecorDragRef.current;
    const xPx=e.clientX-rect.left-(drag.offsetX||0);
    const yPx=e.clientY-rect.top-(drag.offsetY||0);
    const maxX=Math.max(0,rect.width-(drag.width||0));
    const maxY=Math.max(0,rect.height-(drag.height||0));
    const x=Math.max(0,Math.min(maxX,xPx))/rect.width*100;
    const y=Math.max(0,Math.min(maxY,yPx))/rect.height*100;
    const slotId=roomDecorDragRef.current.slotId;
    const itemId=drag.itemId;
    drag.moved=true;
    roomDecorDirtyRef.current=true;
    const next=drag.visual?window.PetHabitRoomComposition.clampDrag({width:rect.width,height:rect.height,box:{width:drag.width,height:drag.height},art:drag.visual,x:xPx,y:yPx}):{left:x.toFixed(1)+"%",top:y.toFixed(1)+"%"};
    setRoomDecorPos(pos=>({...pos,[itemId||slotId]:next}));
  };
  const endRoomDecorDrag=()=>{
    if(roomDecorDragRef.current&&roomDecorDragRef.current.moved){
      roomDecorClickGuardRef.current=true;
      setTimeout(()=>{roomDecorClickGuardRef.current=false;},80);
    }
    roomDecorDragRef.current=null;
  };

  const NAVS=[
    {k:"home",icon:"🏠",l:"首頁"},
    {k:"room",icon:"🏡",l:"房間"},
    {k:"tasks",icon:"✅",l:"任務"},
    {k:"map",icon:"🗺️",l:"地圖"},
    {k:"phone",icon:"📱",l:"手機"},
  ];

  const buy=(item)=>{
    trackSafe("buy_item");
    if(item.locked){toast2("即將上架，等待 Founder 提供素材 💛");return;}
    if(points<item.price){toast2("星星不夠喔！😢","#e05060");return;}
    if(FOODS.some(f=>f.id===item.id)){setBackpack(b=>({...b,[item.id]:(b[item.id]||0)+1}));}
    else{if(owned.indexOf(item.id)>=0){toast2("已經擁有了！");return;}setOwned(o=>[...o,item.id]);}
    setPoints(p=>p-item.price);toast2("買到了！"+(item.emoji?item.emoji+" ":"")+item.label+" 💛");
    Audio.buy();unlockAch("a7");
  };
  const equip=(item)=>{
    if(owned.indexOf(item.id)<0)return;
    const slot=item.slot||item.type;
    setEquipped(e=>{
      const next={...e,[slot]:e[slot]===item.id?undefined:item.id};
      if(item.dress&&next[slot])next.kidBottom=undefined;
      if(slot==="kidBottom"&&next[slot]){
        const currentTop=KID_ITEMS.find(i=>i.id===e.kidTop);
        if(currentTop&&currentTop.dress)next.kidTop=undefined;
      }
      return next;
    });
  };
  const reactToPetClick=()=>{
    if(neglect.sleeping){
      setNeglect(n=>({...n,sleeping:false}));startPetAction("yawn","嗯……你回來了！🥱",50,3000);
      setSpeech("醒來第一眼就看到你了 💛");setTimeout(()=>setSpeech(""),3000);Audio.pat();return;
    }
    clearTimeout(actionRef.current);
    const msg="嘿嘿，我在這裡！";
    setPetAction("hug");
    actionRef.current=setTimeout(()=>setPetAction("idle"),900);
    setSpeech(msg);
    setTimeout(()=>setSpeech(""),1700);
    Audio.pat();
  };
  const patPet=()=>{
    showCoachHint("outing_pet_interaction","點一下寵物，可以摸摸牠、抱抱牠，增加心情。");
    if(neglect.sleeping){
      setNeglect(n=>({...n,sleeping:false}));startPetAction("yawn","嗯……你回來了！🥱",50,3000);
      setSpeech("醒來第一眼就看到你了 💛");setTimeout(()=>setSpeech(""),3000);Audio.pat();return;
    }
    if(tab!=="room"){
      clearTimeout(actionRef.current);
      setPetAction("hug");
      actionRef.current=setTimeout(()=>setPetAction("idle"),1100);
    }
    setPetMood(m=>Math.min(100,m+10));
    grantGrowthPoints("park_play",PET_GROWTH_CONFIG.rewards.park_play);
    const msg=hunger<=10?"肚子有點空空的～":PET_SAYS[Math.floor(Math.random()*PET_SAYS.length)];
    setSpeech(msg);setTimeout(()=>setSpeech(""),3000);
    Audio.pat();
    toast2(profile.petName+"被摸摸了！💛");
  };
  const playToy=(toy)=>{
    if(owned.indexOf(toy.id)<0){toast2("需要先購買！","#e05060");return;}
    setToyPlaying(toy.id);setPetMood(m=>Math.min(100,m+toy.joy));
    toast2(profile.petName+"正在玩"+toy.emoji+toy.label+"！","#b35cf8");
    Audio.pat();
    setTimeout(()=>setToyPlaying(null),2500);
  };
  const runPet=()=>{
    if(running)return;setRunning(true);setHorseX(x=>x>50?15:80);
    Audio.ball();
    setTimeout(()=>setRunning(false),2000);
  };
  const feedPet=(item)=>{
    const bp={...backpack};if(!bp[item.id]||bp[item.id]<=0)return;
    bp[item.id]--;setBackpack(bp);setFeedItem(item);setEating(true);
    setHunger(h=>Math.min(100,h+item.hunger));
    grantGrowthPoints("feed_pet",PET_GROWTH_CONFIG.rewards.feed_pet);
    trackPetHabitEvent("feed_pet",{food:item.id,foodLabel:item.label});
    Audio.feed();
    setPendingFeedItem(null);
    toast2(item.emoji+" 好吃！寵物吃得很開心。","#88cc88");
    maybeShowInstallHint();
    setTimeout(()=>{setEating(false);setFeedItem(null);},1500);
  };
  const throwBall=()=>{
    setBallVisible(true);
    setBallX(x=>x>50?20:80);
    Audio.ball();
    setTimeout(()=>{
      setRunning(true);setHorseX(x=>x>50?20:80);
      setTimeout(()=>{setRunning(false);setBallVisible(false);setPetMood(m=>Math.min(100,m+8));
        grantGrowthPoints("park_play",PET_GROWTH_CONFIG.rewards.park_play);
        toast2(profile.petName+"接到球了！🎾","#88cc88");},1800);
    },300);
  };
  const pickFlower=(id)=>{
    setFlowers(fs=>fs.map(f=>f.id===id?{...f,visible:false}:f));
    setPetMood(m=>Math.min(100,m+6));
    grantGrowthPoints("park_play",PET_GROWTH_CONFIG.rewards.park_play);
    Audio.flower();
    toast2("把花送給"+profile.petName+"！🌸","#FFB3C6");
    setTimeout(()=>setFlowers(fs=>fs.map(f=>f.id===id?{...f,visible:true}:f)),8000);
  };
  const bathPet=()=>{
    if(bathing)return;setBathing(true);
    setPetMood(m=>Math.min(100,m+15));
    Audio.bath();
    toast2(profile.petName+"洗澡好香香！🛁","#88ccff");
    setTimeout(()=>{setBathing(false);setNeglect(n=>({...n,dirty:false,needsBath:false,level:n.roomMess?n.level:0}));
      if(neglect.needsBath&&!neglect.roomMess){toast2("全部恢復乾淨了！✨","#88cc88");Audio.achieve();}},3000);
  };
  /* Updated by Claude on 2026/06/23
     Reason: Removed changeWeather() - day/night is now fully automatic based on real
     time (see isNight state + the 60s interval effect above). No more manual weather
     click-cycling, no rain/cloud/rainbow states. */

  // wish cost find
  const activeWish=getCurrentPersonalWish(wishes);
  const previewEvent=officialEventsEnabled?getCurrentOrPreviewOfficialEvents()[0]:null;
  const OUTING_SCENES=Object.values(SCENE_REGISTRY).filter(s=>s.type==="outing").map(s=>({...s,locked:!isSceneUnlocked(s)}));
  const currentOuting=OUTING_SCENES.find(s=>s.id===activeOutingScene)||OUTING_SCENES[0];
  const switchOutingScene=(dir)=>{
    const unlocked=OUTING_SCENES.filter(s=>!s.locked);
    const idx=Math.max(0,unlocked.findIndex(s=>s.id===activeOutingScene));
    const next=unlocked[(idx+dir+unlocked.length)%unlocked.length]||unlocked[0];
    setOutingScene(next.id);
  };
  const playTap=()=>{if(sfxOn&&Audio.tap)Audio.tap();};
  const toggleMusic=()=>{
    const next=!musicOn;setMusicOn(next);
    if(next){Audio.startMusic(true);toast2("🎵 音樂開啟！");}
    else{Audio.stopMusic();toast2("🔇 音樂關閉");}
  };
  const toggleSfx=()=>{
    const next=!sfxOn;setSfxOn(next);Audio.setSfxOn(next);
    if(next){setTimeout(()=>Audio.tap&&Audio.tap(),0);toast2("🔔 音效開啟！");}
    else toast2("🔕 音效關閉");
  };
  const clampMapPan=(x,y)=>{
    const maxX=isWide?0:isTablet?42:78;
    const maxY=isWide?0:isTablet?28:52;
    return {x:Math.max(-maxX,Math.min(maxX,x)),y:Math.max(-maxY,Math.min(maxY,y))};
  };
  const startMapDrag=(e)=>{
    mapDragRef.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,baseX:mapPan.x,baseY:mapPan.y,moved:false};
    if(e.currentTarget&&e.currentTarget.setPointerCapture)e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveMapDrag=(e)=>{
    const d=mapDragRef.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.startX,dy=e.clientY-d.startY;
    if(Math.abs(dx)+Math.abs(dy)>4)d.moved=true;
    setMapPan(clampMapPan(d.baseX+dx,d.baseY+dy));
  };
  const endMapDrag=(e)=>{
    const d=mapDragRef.current;if(d&&d.id===e.pointerId)mapDragRef.current=null;
  };
  const showRoomToolHint=(key,msg)=>{
    const tipKey=playerStorageKey("roomToolTip_"+key);
    if(localStorage.getItem(tipKey)!=="true"){
      localStorage.setItem(tipKey,"true");
      toast2(msg,C.yellow);
    }
  };
  const openDeskSuggestion=()=>{
    showRoomToolHint("desk","不知道先做什麼嗎？\n打開抽屜，\n抽一張今天的小紙條吧！");
    const today=new Date().toLocaleDateString("zh-TW");
    const undone=tasks.filter(h=>!checked["kid-"+today+"-"+h.id]&&!checked["ok-"+today+"-"+h.id]);
    if(undone.length===0){
      setDeskTip({done:true,label:"今天的習慣都完成了！",icon:"🏆"});
    }else{
      const h=undone[Math.floor(Math.random()*undone.length)];
      setDeskTip({done:false,label:h.label,icon:h.icon||"⭐"});
    }
    setModal("deskSuggestion");
  };
  const claimFounderGift=()=>{
    if(window.APP_ENV==="production"){setModal(null);return;}
    const key=playerStorageKey("founderGift_v1_claimed");
    if(localStorage.getItem(key)==="true"){setModal(null);return;}
    const giftIds=[
      "founder_crown","founder_first_resident_frame",
      "founder_g_01","founder_g_02","founder_b_01","founder_b_02"
    ];
    setOwned(o=>Array.from(new Set([...(o||[]),...giftIds])));
    setBackpack(b=>({...b,f1:(b.f1||0)+20}));
    setAchievements(a=>a.indexOf("a_founder_beta")>=0?a:[...a,"a_founder_beta"]);
    localStorage.setItem(key,"true");
    Audio.achieve();
    toast2("第一批小小夥伴禮物已加入收藏！🎁",C.yellow);
    setModal(null);
  };
  const claimSchoolSceneGift=()=>{
    if(localStorage.getItem(SCHOOL_SCENE_GIFT_KEY)!=="true")localStorage.setItem(SCHOOL_SCENE_GIFT_KEY,"true");
    localStorage.setItem(SCHOOL_SCENE_CEREMONY_KEY,"true");
    setSchoolGiftClaimed(true);
    setOutingScene("school");
    Audio.achieve();
    setSchoolGiftCeremonyStep("done");
    toast2("🎉 已加入：🌈 出去玩",C.yellow);
  };
  const goSeeSchoolScene=()=>{
    setModal(null);
    setOutingScene("school");
    setTab("park");
  };
  const showForestBalloonGift=(context)=>{
    if(forestBalloonClaimed)return false;
    setForestBalloonGiftContext(context||"launch");
    setForestBalloonGiftStep("letter");
    setModal("forestBalloonGift");
    return true;
  };
  const claimForestBalloonGift=()=>{
    setOwned(o=>Array.from(new Set([...(o||[]),FOREST_BALLOON_ID])));
    setForestBalloonClaimed(true);
    localStorage.setItem(playerStorageKey(FOREST_BALLOON_LOCAL_KEY),"true");
    if(window.PetHabitPlatform&&window.PetHabitPlatform.markCloudSaveDirty){
      window.PetHabitPlatform.markCloudSaveDirty("forest_balloon_claimed");
    }
    Audio.achieve();
    setForestBalloonGiftStep("done");
    toast2("探險氣球已加入寵物配件！🎈",C.yellow);
  };
  const claimChristmasGift=()=>{
    const outfit=christmasOutfitFor(profile&&profile.gender);
    if(owned.indexOf(outfit.id)>=0)return;
    setOwned(o=>Array.from(new Set([...(o||[]),outfit.id])));
    Audio.achieve();
    toast2("聖誕派對套裝已放進衣櫃！🎄",C.yellow);
  };
  // Closing early still keeps the gift, so nobody misses it by tapping ✕.
  const closeChristmasGift=()=>{claimChristmasGift();setModal(null);};
  const claimNewYearGift=()=>{
    if(owned.indexOf(NEW_YEAR_HAT_ID)>=0)return;
    setOwned(o=>Array.from(new Set([...(o||[]),NEW_YEAR_HAT_ID])));
    setEquipped(e=>({...e,hat:NEW_YEAR_HAT_ID}));
    Audio.achieve();
  };
  const closeNewYearGift=()=>{claimNewYearGift();setModal(null);};
  const chooseNewYearPromise=(id)=>{
    setProfile(p=>({...p,newYearPromise2027:id}));
    Audio.check();
    setNewYearGiftStep("done");
  };
  const closeForestBalloonGift=()=>{
    setModal(null);
    setForestBalloonGiftStep("letter");
  };
  const forestApi=window.PetHabitAdventure&&window.PetHabitAdventure.ForestMazeV1;
  const forestNode=forestMaze&&forestApi?forestApi.getNode(forestMaze):null;
  const forestChoices=forestMaze&&forestApi?forestApi.getChoices(forestMaze):[];
  const updateForestMaze=(next)=>setForestMaze(next);
  const moveForestMaze=(choice)=>{
    if(!forestMaze||!forestApi)return;
    const result=forestApi.move(forestMaze,choice.id||choice);
    if(!result.ok){toast2("這條路暫時走不過去",C.yellow);return;}
    updateForestMaze(result.session);
    if(forestPoolApi)syncForestProgress(forestPoolApi.updateSession(playerId,result.session));
    if(result.code==="puzzle"){
      trackSafe("forest_maze_puzzle_encountered",{puzzle:"memory_rune_gate"});
      showCoachHint("adventure_forest_memory","找出一樣的森林符號，石門就會打開。\n翻錯也沒關係，再試一次就好。");
      return;
    }
    if(result.code==="complete"){
      const reward=chooseForestReward(result.session.seed||Date.now());
      const sessionWithReward={...result.session,reward:reward?{id:reward.id,emoji:reward.emoji,label:reward.label,qty:1}:null};
      updateForestMaze(sessionWithReward);
      if(forestPoolApi)syncForestProgress(forestPoolApi.completeAdventure(playerId,"maze",sessionWithReward,reward));
      trackSafe("forest_maze_completed",{path_length:(result.session.path||[]).length});
      trackSafe("forest_game_completed",{game_type:"maze",difficulty_tier:forestGameTier("maze")});
      Audio.achieve();
      toast2("森林迷宮完成了！🎉",C.yellow);
    }
  };
  const claimForestMazeReward=()=>{
    if(!forestMaze||!forestMaze.reward)return;
    const progress=forestPoolApi?forestPoolApi.readProgress(playerId):null;
    const active=progress&&progress.currentAdventure;
    if(active&&active.rewardClaimed){
      updateForestMaze({...forestMaze,rewardClaimed:true});
      return;
    }
    const reward=forestMaze.reward;
    setBackpack(b=>({...b,[reward.id]:(b[reward.id]||0)+(reward.qty||1)}));
    if(forestPoolApi)syncForestProgress(forestPoolApi.markRewardClaimed(playerId));
    updateForestMaze({...forestMaze,rewardClaimed:true});
    trackSafe("forest_reward_granted",{game_id:"maze_v1",food:reward.id,qty:reward.qty||1});
    trackSafe("adventure_completed",{game_id:"maze_v1"});
    toast2("獲得「"+reward.label+"」×"+(reward.qty||1)+"！🎁",C.yellow);
  };
  const selectSudokuCell=(index)=>{
    if(!forestSudoku||!sudokuApi)return;
    if(forestSudoku.givens&&forestSudoku.givens[index]!=null)return;
    setSelectedSudokuCell(index);
    setForestSudoku(s=>s?{...s,selectedCell:index}:s);
  };
  const placeSudokuRune=(value)=>{
    if(!forestSudoku||!sudokuApi||selectedSudokuCell==null)return;
    const result=sudokuApi.placeSymbol(forestSudoku,selectedSudokuCell,value);
    if(!result.ok)return;
    let session=result.session;
    if(result.code==="duplicate"){
      setSudokuHint("這裡好像有一樣的符文 👀");
      setTimeout(()=>setSudokuHint(""),1300);
    }else{
      setSudokuHint("");
    }
    if(result.code==="complete"){
      const reward=chooseForestReward(session.seed||Date.now());
      session=sudokuApi.attachReward(session,reward);
      if(forestPoolApi)syncForestProgress(forestPoolApi.completeAdventure(playerId,"sudoku",session,reward));
      trackSafe("forest_game_completed",{game_type:"sudoku",difficulty_tier:session.tier||forestGameTier("sudoku")});
      Audio.achieve();
      toast2("森林符文完成了！🎉",C.yellow);
    }else if(forestPoolApi){
      syncForestProgress(forestPoolApi.updateSession(playerId,session));
    }
    setForestSudoku(session);
  };
  const claimForestSudokuReward=()=>{
    if(!forestSudoku||!forestSudoku.reward)return;
    const progress=forestPoolApi?forestPoolApi.readProgress(playerId):null;
    const active=progress&&progress.currentAdventure;
    if(active&&active.rewardClaimed){
      setForestSudoku(s=>s?{...s,rewardClaimed:true}:s);
      return;
    }
    const reward=forestSudoku.reward;
    setBackpack(b=>({...b,[reward.id]:(b[reward.id]||0)+(reward.qty||1)}));
    if(forestPoolApi)syncForestProgress(forestPoolApi.markRewardClaimed(playerId));
    setForestSudoku(s=>s?{...s,rewardClaimed:true}:s);
    trackSafe("forest_reward_granted",{game_id:"sudoku_v1",food:reward.id,qty:reward.qty||1});
    trackSafe("adventure_completed",{game_id:"sudoku_v1"});
    toast2("獲得「"+reward.label+"」×"+(reward.qty||1)+"！🎁",C.yellow);
  };
  const closeForestSudoku=()=>{
    setForestSudoku(null);
    setSelectedSudokuCell(null);
    setSudokuHint("");
    setModal(null);
    setTab("map");
  };
  const closeForestSudokuFromPlay=()=>{
    if(forestSudoku&&!forestSudoku.completed){
      if(!confirm("要先離開森林符文數獨嗎？\n這次已使用的鑰匙不會退回喔。"))return;
      trackSafe("adventure_abandoned",{game_id:"sudoku_v1"});
      if(forestPoolApi)syncForestProgress(forestPoolApi.clearCurrentAdventure(playerId));
    }
    closeForestSudoku();
  };
  const flipForestRune=(cardId)=>{
    if(!forestMaze||!forestApi||forestMiss.length)return;
    const result=forestApi.flipCard(forestMaze,cardId);
    if(!result.ok)return;
    updateForestMaze(result.session);
    if(forestPoolApi)syncForestProgress(forestPoolApi.updateSession(playerId,result.session));
    if(result.code==="miss"){
      setForestMiss(result.missed||[]);
      setTimeout(()=>{
        setForestMaze(current=>current&&forestApi?forestApi.clearMiss(current):current);
        setForestMiss([]);
      },720);
    }else if(result.code==="match"){
      Audio.click();
      toast2("找到一組符文！✨",C.yellow);
    }else if(result.code==="puzzle_complete"){
      trackSafe("forest_maze_puzzle_completed",{puzzle:"memory_rune_gate"});
      Audio.achieve();
      toast2("記憶符文門打開了！✨",C.yellow);
    }
  };
  const abandonForestMaze=()=>{
    if(!forestMaze||!forestApi){setModal(null);return;}
    if(!confirm("要先回營地嗎？\n這次探險會結束，已使用的鑰匙不會退回喔。"))return;
    const next=forestApi.abandon(forestMaze);
    setForestMaze(next);
    setForestMiss([]);
    trackSafe("forest_maze_abandoned",{node_id:next.nodeId,path_length:(next.path||[]).length});
    if(forestPoolApi)syncForestProgress(forestPoolApi.clearCurrentAdventure(playerId));
    setModal(null);
    setOutingScene("adventure_camp");
    setTab("park");
    toast2("已回到探險營地 ⛺",C.yellow);
  };
  const closeCompletedForestMaze=()=>{
    setForestMaze(null);
    setForestMiss([]);
    setModal(null);
    setOutingScene("adventure_camp");
    setTab("park");
  };

  return(
    <div data-responsive-game-shell data-layout-mode={layoutMode} style={{minHeight:"100vh",background:C.bg,fontFamily:"'Nunito',sans-serif",
      paddingBottom:isTablet?108:94,...themeVars(themeId)}}>
      <Toast msg={toast.msg} color={toast.color}/>
      {coachHint&&<div style={{position:"fixed",left:"50%",top:86,transform:"translateX(-50%)",zIndex:3100,
        ...bub("rgba(255,255,255,.96)",18),padding:"10px 12px",width:"min(340px,calc(100vw - 28px))",
        border:"2px solid rgba(245,166,35,.22)",boxShadow:"0 8px 24px rgba(80,50,20,.14)"}}>
        <button className="btn" onClick={()=>setCoachHint(null)} aria-label="關閉提示"
          style={{position:"absolute",right:6,top:5,background:"transparent",border:"none",fontSize:14,fontWeight:900,color:C.soft}}>×</button>
        <div style={{fontSize:12,fontWeight:900,color:C.brown,lineHeight:1.55,whiteSpace:"pre-line",paddingRight:20}}>{coachHint.message}</div>
        <button className="btn" onClick={acknowledgeCoachHint}
          style={{...bub(C.yellow,999),marginTop:8,padding:"7px 12px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>
          我知道了
        </button>
      </div>}

      {modal==="forestEntrance"&&<Overlay onClose={()=>setModal(null)} wide>
        <div data-forest-entrance-scene style={{position:"relative",height:isWide?560:isTablet?470:"min(68vh,430px)",borderRadius:30,overflow:"hidden",marginBottom:0,
          backgroundColor:"#9FCA72",
          backgroundImage:"url("+IMG.mystery_forest_bg+")",
          backgroundSize:"cover",backgroundPosition:"center center",backgroundRepeat:"no-repeat",
          border:"3px solid rgba(69,115,55,.18)",boxShadow:"0 8px 0 rgba(69,115,55,.12)"}}>
          <div style={{position:"absolute",inset:0,
            background:"linear-gradient(180deg,rgba(255,255,255,.10),rgba(31,82,48,.12) 70%,rgba(31,82,48,.24))",
            pointerEvents:"none"}}/>
          <div style={{position:"absolute",left:"50%",top:"16%",transform:"translateX(-50%)",
            ...bub("rgba(255,255,255,.84)",999),padding:isTablet?"9px 18px":"8px 14px",border:"none",
            fontSize:isTablet?15:13,fontWeight:950,color:C.brown,boxShadow:"0 5px 0 rgba(80,50,20,.08)"}}>
            🌲 神秘森林
          </div>
          <div style={{position:"absolute",left:"50%",bottom:18,transform:"translateX(-50%)",width:"min(460px,90%)",
            ...bub("rgba(255,252,238,.92)",24),padding:"15px 14px",border:"none",textAlign:"center"}}>
            <div style={{fontSize:14,fontWeight:950,color:C.brown,lineHeight:1.65,marginBottom:5}}>
              今天森林裡好像有什麼在等你……
            </div>
            <div style={{fontSize:11,fontWeight:850,color:C.soft,marginBottom:11}}>現在有 {adventureKeys.length} 把神秘鑰匙</div>
            <button className="btn" onClick={startMysteryForest}
              disabled={adventureStarting}
              data-forest-entrance-cta
              style={{...bub("linear-gradient(180deg,#FFE7A6,#C98943 58%,#9B5E2D)",18),width:"100%",padding:"12px 0",fontSize:14,fontWeight:950,color:"#fff",border:"3px solid rgba(112,72,34,.28)",marginBottom:8,
                boxShadow:"0 6px 0 rgba(77,45,24,.20), inset 0 3px 0 rgba(255,255,255,.26)",opacity:adventureStarting?.68:1}}>
              <span style={{display:"block"}}>進入森林探險</span>
              <span style={{display:"block",fontSize:11,marginTop:3,opacity:.92}}>🔑 需要 1 把鑰匙</span>
            </button>
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.light,999),width:"100%",padding:"10px 0",fontSize:12,fontWeight:900,color:C.soft,border:"none"}}>
              先回地圖
            </button>
          </div>
        </div>
      </Overlay>}

      {modal==="forestSudoku"&&forestSudoku&&sudokuApi&&<Overlay onClose={forestSudoku.completed?closeForestSudoku:closeForestSudokuFromPlay} wide>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:10,paddingRight:34}}>
          <div>
            <div style={{fontSize:11,fontWeight:900,color:C.soft}}>🌲 神秘森林</div>
            <div style={{fontSize:20,fontWeight:900,color:C.brown}}>森林符文數獨</div>
          </div>
          <div style={{...bub(C.light,999),padding:"7px 10px",border:"none",fontSize:11,fontWeight:900,color:C.soft}}>
            {forestSudoku.completed?"完成":"探險中"}
          </div>
        </div>
        {!forestSudoku.completed&&<>
          <div style={{...bub("linear-gradient(180deg,#F8F0D8,#DDEBC3)",24),padding:"14px 12px",border:"2px solid rgba(120,90,45,.12)",marginBottom:12}}>
            <div style={{fontSize:14,fontWeight:900,color:C.brown,lineHeight:1.55,textAlign:"center",marginBottom:10}}>
              把森林符文放到正確的位置吧！
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:0,maxWidth:isTablet?360:300,margin:"0 auto 12px",
              border:"3px solid rgba(94,120,61,.34)",borderRadius:20,overflow:"hidden",background:"rgba(255,255,255,.72)"}}>
              {Array.from({length:16},(_,i)=>{
                const value=sudokuApi.getCellValue(forestSudoku,i);
                const given=forestSudoku.givens&&forestSudoku.givens[i]!=null;
                const selected=selectedSudokuCell===i||forestSudoku.selectedCell===i;
                const sym=value!=null?(forestSudoku.symbols[value]||"🌿"):"";
                return <button key={i} className="btn" onClick={()=>selectSudokuCell(i)}
                  style={{height:isTablet?76:62,border:"none",
                    borderRight:(i%4===1||i%4===3)?"2px solid rgba(94,120,61,.22)":"1px solid rgba(94,120,61,.12)",
                    borderBottom:(Math.floor(i/4)===1||Math.floor(i/4)===3)?"2px solid rgba(94,120,61,.22)":"1px solid rgba(94,120,61,.12)",
                    background:given?"rgba(255,244,198,.92)":selected?"#FFE566":"rgba(255,255,255,.68)",
                    fontSize:isTablet?32:28,fontWeight:900,color:C.brown,
                    boxShadow:selected?"inset 0 0 0 3px rgba(245,166,35,.42)":"none",
                    transition:"background .15s, transform .15s"}}>
                  {sym}
                </button>;
              })}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,maxWidth:isTablet?360:300,margin:"0 auto"}}>
              {(forestSudoku.symbols||[]).map((symbol,index)=><button key={symbol} className="btn" onClick={()=>placeSudokuRune(index)}
                disabled={selectedSudokuCell==null}
                style={{...bub(selectedSudokuCell==null?C.light:C.card,18),height:isTablet?66:56,border:"2px solid rgba(118,82,39,.10)",
                  fontSize:isTablet?30:26,fontWeight:900,color:C.brown,opacity:selectedSudokuCell==null?.55:1}}>
                {symbol}
              </button>)}
            </div>
            {sudokuHint&&<div style={{textAlign:"center",marginTop:10,fontSize:12,fontWeight:900,color:C.orange}}>{sudokuHint}</div>}
          </div>
          <button className="btn" onClick={closeForestSudokuFromPlay}
            style={{...bub(C.light,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
            先回地圖
          </button>
        </>}
        {forestSudoku.completed&&forestSudoku.reward&&!forestSudoku.rewardClaimed&&<>
          <div style={{position:"relative",height:190,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10}}>
            <span style={{position:"absolute",left:"20%",top:"22%",fontSize:22,animation:"sparkleFloat 1.8s infinite"}}>✨</span>
            <span style={{position:"absolute",right:"20%",top:"30%",fontSize:22,animation:"sparkleFloat 2.1s .2s infinite"}}>✨</span>
            <div style={{fontSize:84,filter:"drop-shadow(0 10px 0 rgba(80,50,20,.10))",animation:"bIn .35s ease-out"}}>🎁</div>
          </div>
          {Sh("符文寶箱打開了！")}
          <div style={{...bub(C.light,22),padding:"16px 14px",textAlign:"center",border:"none",marginBottom:14}}>
            <div style={{fontSize:44,marginBottom:6}}>{forestSudoku.reward.emoji}</div>
            <div style={{fontSize:17,fontWeight:900,color:C.brown,marginBottom:5}}>{forestSudoku.reward.label} ×{forestSudoku.reward.qty||1}</div>
            <div style={{fontSize:12,fontWeight:800,color:C.soft}}>已準備放進背包，可以之後餵給寵物。</div>
          </div>
          <button className="btn" onClick={claimForestSudokuReward}
            style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
            開心收下
          </button>
        </>}
        {forestSudoku.completed&&forestSudoku.rewardClaimed&&<>
          <div style={{fontSize:50,textAlign:"center",margin:"10px 0 8px"}}>🎉</div>
          {Sh("森林符文完成！")}
          <div style={{...bub(C.light,22),padding:"15px 14px",textAlign:"center",border:"none",marginBottom:14}}>
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8}}>
              食物已放進背包。<br/>可以回房間餵給寵物囉！
            </div>
          </div>
          <button className="btn" onClick={closeForestSudoku}
            style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
            回地圖
          </button>
        </>}
      </Overlay>}

      {false&&modal==="forestMaze"&&forestMaze&&forestNode&&<Overlay onClose={forestMaze.completed?closeCompletedForestMaze:abandonForestMaze} wide>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:10,paddingRight:34}}>
          <div>
            <div style={{fontSize:11,fontWeight:900,color:C.soft}}>🌲 Future Feature</div>
            <div style={{fontSize:20,fontWeight:900,color:C.brown}}>未來移動迷宮（未開放）</div>
          </div>
          <div style={{...bub(C.light,999),padding:"7px 10px",border:"none",fontSize:11,fontWeight:900,color:C.soft}}>
            {forestMaze.completed?"完成":"探險中"}
          </div>
        </div>
        {forestMaze.mode==="puzzle"?<>
          {Sh("記憶符文門")}
          <div style={{...bub("linear-gradient(180deg,#F6F0D8,#D9E8C5)",24),padding:"16px 14px",border:"2px solid rgba(120,90,45,.12)",marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:900,color:C.brown,lineHeight:1.7,textAlign:"center",marginBottom:14}}>
              找出 3 組一樣的森林符號。翻錯也沒關係，符文會再蓋起來。
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:9}}>
              {(forestMaze.deck||[]).map(card=>{
                const faceUp=card.matched||(forestMaze.flipped||[]).includes(card.id)||(forestMiss||[]).includes(card.id);
                return <button key={card.id} className="btn" onClick={()=>flipForestRune(card.id)}
                  disabled={card.matched||forestMiss.length>0}
                  style={{...bub(faceUp?C.yellow:"#FFFDF5",18),height:isTablet?96:74,border:"2px solid rgba(118,82,39,.13)",
                    fontSize:faceUp?32:24,fontWeight:900,color:C.brown,boxShadow:faceUp?"0 6px 0 rgba(150,110,35,.13)":"0 5px 0 rgba(80,50,20,.06)",
                    transition:"transform .18s, background .18s",transform:faceUp?"translateY(-2px)":"none"}}>
                  {faceUp?card.symbol:"?"}
                </button>;
              })}
            </div>
          </div>
          <button className="btn" onClick={()=>setForestMaze(m=>m?{...m,mode:"scene"}:m)}
            style={{...bub(C.light,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
            先回到石門前
          </button>
        </>:<>
          <div style={{position:"relative",height:isTablet?330:260,overflow:"hidden",borderRadius:28,marginBottom:14,
            background:"linear-gradient(180deg,#BDE9D2 0%,#DEF3C6 38%,#8BCB7C 100%)",
            border:"3px solid rgba(90,130,70,.18)",boxShadow:"0 8px 0 rgba(80,120,55,.12)"}}>
            <div style={{position:"absolute",inset:0,background:"radial-gradient(circle at 50% 18%,rgba(255,255,255,.72),transparent 34%),linear-gradient(90deg,rgba(48,92,55,.22),transparent 30%,transparent 70%,rgba(48,92,55,.18))"}}/>
            <div style={{position:"absolute",left:"8%",top:"5%",fontSize:isTablet?56:42,opacity:.9}}>🌳</div>
            <div style={{position:"absolute",right:"8%",top:"10%",fontSize:isTablet?54:40,opacity:.9}}>🌲</div>
            <div style={{position:"absolute",left:"50%",bottom:-34,transform:"translateX(-50%)",width:"52%",height:"56%",
              borderRadius:"55% 55% 0 0",background:"linear-gradient(180deg,rgba(255,232,157,.72),rgba(206,151,80,.74))",
              clipPath:"polygon(42% 0,58% 0,84% 100%,16% 100%)"}}/>
            {forestNode.id==="rune_gate"&&<div style={{position:"absolute",left:"50%",top:"25%",transform:"translateX(-50%)",
              fontSize:isTablet?76:62,filter:"drop-shadow(0 6px 0 rgba(0,0,0,.1))"}}>{forestMaze.gateUnlocked?"✨":"🪨"}</div>}
            {forestNode.id==="treasure"&&<div style={{position:"absolute",left:"50%",top:"34%",transform:"translateX(-50%)",fontSize:isTablet?74:60}}>🎁</div>}
            {forestNode.id==="exit"&&<div style={{position:"absolute",left:"50%",top:"25%",transform:"translateX(-50%)",fontSize:isTablet?82:66}}>🌤️</div>}
            {forestNode.deadEnd&&<div style={{position:"absolute",left:"50%",top:"35%",transform:"translateX(-50%)",fontSize:isTablet?66:54}}>🫐</div>}
            <div style={{position:"absolute",left:"50%",bottom:18,transform:"translateX(-50%)",width:"min(420px,88%)",
              ...bub("rgba(255,255,255,.9)",22),padding:"14px 12px",border:"none",textAlign:"center"}}>
              <div style={{fontSize:30,marginBottom:4}}>{forestNode.emoji}</div>
              <div style={{fontSize:17,fontWeight:900,color:C.brown,marginBottom:6}}>{forestNode.title}</div>
              <div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.55}}>{forestNode.text}</div>
            </div>
          </div>
          {forestMaze.completed?<div style={{...bub(C.light,22),padding:"16px 14px",textAlign:"center",border:"none",marginBottom:12}}>
            <div style={{fontSize:36,marginBottom:6}}>🎉</div>
            <div style={{fontSize:17,fontWeight:900,color:C.brown,marginBottom:6}}>找到出口了！</div>
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.6,marginBottom:forestMaze.reward?12:0}}>你和小夥伴完成了森林迷宮。</div>
            {forestMaze.reward&&!forestMaze.rewardClaimed&&<div style={{...bub("#FFF8E3",18),padding:"13px 12px",border:"2px solid rgba(245,166,35,.18)"}}>
              <div style={{fontSize:38,marginBottom:5}}>{forestMaze.reward.emoji}</div>
              <div style={{fontSize:16,fontWeight:900,color:C.brown}}>{forestMaze.reward.label} ×{forestMaze.reward.qty||1}</div>
              <div style={{fontSize:12,fontWeight:800,color:C.soft,marginTop:4}}>寶箱裡有食物，收下後會放進背包。</div>
            </div>}
            {forestMaze.reward&&forestMaze.rewardClaimed&&<div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.6}}>食物已放進背包，可以回房間餵給寵物囉！</div>}
          </div>:<div style={{display:"grid",gridTemplateColumns:isTablet&&forestChoices.length>1?"repeat(2,1fr)":"1fr",gap:9,marginBottom:12}}>
            {forestChoices.map(choice=><button key={choice.id} className="btn" onClick={()=>moveForestMaze(choice)}
              style={{...bub(choice.action==="puzzle"?C.yellow:C.card,18),padding:"13px 12px",fontSize:13,fontWeight:900,color:C.brown,
                border:"2px solid rgba(120,80,35,.10)",lineHeight:1.4}}>
              {choice.label}
            </button>)}
          </div>}
          <button className="btn" onClick={forestMaze.completed?(forestMaze.reward&&!forestMaze.rewardClaimed?claimForestMazeReward:closeCompletedForestMaze):abandonForestMaze}
            style={{...bub(forestMaze.completed?C.orange:C.light,999),width:"100%",padding:"12px 0",fontSize:14,fontWeight:900,
              color:forestMaze.completed?"#fff":C.soft,border:"none"}}>
            {forestMaze.completed?(forestMaze.reward&&!forestMaze.rewardClaimed?"開心收下":"回到探險營地"):"先回營地"}
          </button>
        </>}
      </Overlay>}

      {modal==="mysteryForest"&&mysteryForest&&<Overlay onClose={closeMysteryForestFromPlay} wide>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:10,paddingRight:34}}>
          <div>
            <div style={{fontSize:11,fontWeight:900,color:C.soft}}>🌲 神秘森林</div>
            <div style={{fontSize:20,fontWeight:900,color:C.brown}}>動物記憶翻翻樂</div>
          </div>
          <div style={{...bub(C.light,999),padding:"7px 10px",border:"none",fontSize:11,fontWeight:900,color:C.soft}}>
            🗝️ {adventureKeys.length} / {ADVENTURE_KEY_MAX}
          </div>
        </div>

        {mysteryForest.phase==="play"&&<>
          <div data-forest-memory-stage style={{position:"relative",height:isTablet?184:148,borderRadius:26,overflow:"hidden",marginBottom:10,
            backgroundImage:"linear-gradient(180deg,rgba(255,255,255,.18),rgba(35,83,46,.18)),url("+IMG.forest_scene+")",backgroundSize:"cover",backgroundPosition:"center 48%",
            border:"3px solid rgba(90,130,70,.16)",boxShadow:"0 7px 0 rgba(80,120,55,.12)"}}>
            <div style={{position:"absolute",left:"6%",top:"6%",fontSize:isTablet?50:38}}>🌳</div>
            <div style={{position:"absolute",right:"7%",top:"8%",fontSize:isTablet?48:36}}>🌲</div>
            <div style={{position:"absolute",left:"50%",bottom:14,transform:"translateX(-50%)",fontSize:13,fontWeight:900,color:C.brown,
              ...bub("rgba(255,255,255,.82)",999),padding:"6px 12px",border:"none"}}>
              找出 {mysteryForest.pairCount||3} 組一樣的小動物
            </div>
            <div style={{position:"absolute",left:"12%",bottom:"8%"}}>
              <PetView petType={petType} level={lv.lv} hunger={hunger} mood={mood} isNight={false} sleeping={false} growthStage={currentGrowth.stage} size={isTablet?.58:.46}/>
            </div>
            <div style={{position:"absolute",right:"14%",bottom:"9%",fontSize:isTablet?48:38,filter:"drop-shadow(0 6px 0 rgba(80,50,20,.10))"}}>🎁</div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:9,marginBottom:12}}>
            {(mysteryForest.deck||[]).map(card=>{
              const faceUp=card.matched||(mysteryForest.flipped||[]).includes(card.id)||(mysteryForestMiss||[]).includes(card.id);
              return <button key={card.id} className="btn" onClick={()=>flipMysteryForestCard(card.id)}
                disabled={card.matched||mysteryForestMiss.length>0}
                style={{...bub(faceUp?C.yellow:"#FFFDF5",18),height:isTablet?96:74,border:"2px solid rgba(118,82,39,.13)",
                  fontSize:faceUp?32:24,fontWeight:900,color:C.brown,boxShadow:faceUp?"0 6px 0 rgba(150,110,35,.13)":"0 5px 0 rgba(80,50,20,.06)",
                  transition:"transform .18s, background .18s",transform:faceUp?"translateY(-2px)":"none"}}>
                {faceUp?(card.emoji||"🐾"):"?"}
              </button>;
            })}
          </div>
          <button className="btn" onClick={closeMysteryForestFromPlay}
            style={{...bub(C.light,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
            先回地圖
          </button>
        </>}

        {mysteryForest.phase==="reward"&&mysteryForest.reward&&<>
          <div style={{position:"relative",height:210,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10}}>
            <span style={{position:"absolute",left:"18%",top:"22%",fontSize:24,animation:"sparkleFloat 1.8s infinite"}}>✨</span>
            <span style={{position:"absolute",right:"18%",top:"28%",fontSize:22,animation:"sparkleFloat 2.2s .2s infinite"}}>✨</span>
            <span style={{position:"absolute",left:"26%",bottom:"18%",fontSize:20,animation:"sparkleFloat 2s .35s infinite"}}>✨</span>
            <div style={{fontSize:90,filter:"drop-shadow(0 10px 0 rgba(80,50,20,.10))",animation:"bIn .35s ease-out"}}>🎁</div>
          </div>
          {Sh("寶箱打開了！")}
          <div style={{...bub(C.light,22),padding:"16px 14px",textAlign:"center",border:"none",marginBottom:14}}>
            <div style={{fontSize:44,marginBottom:6}}>{mysteryForest.reward.emoji}</div>
            <div style={{fontSize:17,fontWeight:900,color:C.brown,marginBottom:5}}>{mysteryForest.reward.label} ×{mysteryForest.reward.qty||1}</div>
            <div style={{fontSize:12,fontWeight:800,color:C.soft}}>已準備放進背包，可以之後餵給寵物。</div>
          </div>
          <button className="btn" onClick={claimMysteryForestReward}
            style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
            開心收下
          </button>
        </>}

        {mysteryForest.phase==="done"&&<>
          <div style={{fontSize:50,textAlign:"center",margin:"10px 0 8px"}}>🎉</div>
          {Sh("神秘森林完成！")}
          <div style={{...bub(C.light,22),padding:"15px 14px",textAlign:"center",border:"none",marginBottom:14}}>
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8}}>
              食物已放進背包。<br/>可以回房間餵給寵物囉！
            </div>
          </div>
          <button className="btn" onClick={()=>{setMysteryForest(null);setMysteryForestMiss([]);setModal(null);setTab("room");setShowFood(true);}}
            style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none",marginBottom:9}}>
            回房間餵食
          </button>
          <button className="btn" onClick={closeMysteryForest}
            style={{...bub(C.light,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
            回地圖
          </button>
        </>}
      </Overlay>}

      {modal==="deskSuggestion"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:42,textAlign:"center",marginBottom:8}}>{deskTip&&deskTip.done?"🏆":"📚"}</div>
        {Sh(deskTip&&deskTip.done?"習慣小達人！":"書桌小抽屜")}
        <div style={{position:"relative",height:150,marginBottom:14}}>
          <div style={{position:"absolute",left:"50%",bottom:8,transform:"translateX(-50%)",width:230,height:78,
            borderRadius:"24px 24px 18px 18px",background:"linear-gradient(180deg,#E8C08D,#C98D55)",
            border:"4px solid rgba(116,75,35,.28)",boxShadow:"0 10px 0 rgba(116,75,35,.12)"}}>
            <div style={{position:"absolute",left:18,right:18,top:15,height:36,borderRadius:16,
              background:"linear-gradient(180deg,#F5D5A7,#D99E66)",border:"3px solid rgba(116,75,35,.22)",
              transform:"translateY(12px)",animation:"drawerOpen .45s ease-out forwards"}}/>
            <div style={{position:"absolute",left:"50%",top:30,transform:"translateX(-50%)",width:24,height:9,borderRadius:999,
              background:"#9C6A3E",boxShadow:"inset 0 2px 0 rgba(255,255,255,.25)"}}/>
          </div>
          <div style={{position:"absolute",left:"50%",bottom:42,transform:"translateX(-50%) translateY(42px)",
            width:190,minHeight:84,borderRadius:18,background:"#FFFDF5",border:"3px solid #F0D59A",
            boxShadow:"0 8px 0 rgba(116,75,35,.10)",padding:"14px 12px",textAlign:"center",
            animation:"paperOut .55s .12s ease-out forwards"}}>
            <div style={{fontSize:10,fontWeight:900,color:C.soft,marginBottom:5}}>小紙條</div>
            <div style={{fontSize:13,fontWeight:900,color:C.brown,lineHeight:1.55}}>
              {deskTip&&deskTip.done?"今天的習慣都完成了！":<>今天先完成：<br/>{deskTip&&deskTip.icon} {deskTip&&deskTip.label}</>}
            </div>
          </div>
        </div>
        <div style={{...bub(C.light,20),padding:"14px",textAlign:"center",marginBottom:14,border:"none"}}>
          {deskTip&&deskTip.done?<>
            <div style={{fontSize:16,fontWeight:900,color:C.brown,marginBottom:6}}>今天的習慣都完成了！</div>
            <div style={{fontSize:13,fontWeight:800,color:C.soft}}>你是習慣小達人！</div>
          </>:<>
            <div style={{fontSize:13,fontWeight:800,color:C.soft,marginBottom:8}}>今天先完成：</div>
            <div style={{fontSize:24,fontWeight:900,color:C.brown}}>{deskTip&&deskTip.icon} {deskTip&&deskTip.label}</div>
          </>}
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.orange,999),width:"100%",padding:"12px 0",fontSize:14,fontWeight:900,color:"#fff",border:"none"}}>
          好，我知道了
        </button>
      </Overlay>}

      {modal==="roomDecorTip"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:42,textAlign:"center",marginBottom:8}}>🏠</div>
        {Sh("布置房間小提示")}
        <div style={{fontSize:13,fontWeight:900,color:C.brown,lineHeight:1.8,textAlign:"center",whiteSpace:"pre-line",marginBottom:16}}>
          拖動房間裡的裝飾，可以放到喜歡的位置。{"\n"}
          從下方選擇新的裝飾放進房間。
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:14,fontWeight:900,color:"#fff",border:"none"}}>
          我知道了
        </button>
      </Overlay>}

      {modal==="focus"&&<Overlay onClose={()=>focusEndsAt?setModal("focusExitConfirm"):setModal(null)}>
        <div style={{fontSize:42,textAlign:"center",marginBottom:8}}>⏳</div>
        {Sh("專注小沙漏")}
        <div style={{...bub(C.light,22),padding:"16px 14px",textAlign:"center",border:"none",marginBottom:14}}>
          <div style={{position:"relative",width:96,height:128,margin:"0 auto 14px"}}>
            <svg viewBox="0 0 100 136" width="96" height="128">
              <path d="M25 10 H75 Q70 42 54 63 Q70 84 75 126 H25 Q30 84 46 63 Q30 42 25 10Z" fill="#FFF8DF" stroke="#B98545" strokeWidth="5" strokeLinejoin="round"/>
              <path d="M34 22 H66 Q62 40 52 54 Q49 58 48 61 Q44 51 38 41 Q35 32 34 22Z" fill="#F6C85F" opacity={focusEndsAt?.9:.45}/>
              <path d="M50 68 Q58 83 63 116 H37 Q42 83 50 68Z" fill="#F6C85F" opacity={focusEndsAt?.75:.25}/>
              {focusEndsAt&&<line x1="50" y1="62" x2="50" y2="92" stroke="#D99A34" strokeWidth="3" strokeLinecap="round" style={{animation:"sandFall 1s linear infinite"}}/>}
              <rect x="20" y="3" width="60" height="10" rx="5" fill="#C28A4B"/>
              <rect x="20" y="123" width="60" height="10" rx="5" fill="#C28A4B"/>
            </svg>
          </div>
          {focusEndsAt?(()=>{
            const remain=Math.max(0,focusEndsAt-focusNow);
            const mm=Math.floor(remain/60000),ss=Math.floor((remain%60000)/1000);
            return <div style={{fontSize:24,fontWeight:900,color:C.brown,marginBottom:8}}>
              {mm}:{String(ss).padStart(2,"0")}
            </div>;
          })():<>
            <div style={{fontSize:12,fontWeight:900,color:C.soft,marginBottom:10}}>選一個短短的專注時間</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:7}}>
              {[5,10,15,20].map(m=><button key={m} className="btn" onClick={()=>setFocusMinutes(m)}
                style={{...bub(focusMinutes===m?C.yellow:C.card,999),padding:"8px 0",fontSize:12,fontWeight:900,color:C.brown,border:"none"}}>
                {m}分
              </button>)}
            </div>
          </>}
        </div>
        <button className="btn" onClick={()=>{
          if(focusEndsAt){setFocusEndsAt(null);setModal(null);return;}
          setFocusNow(Date.now());
          setFocusEndsAt(Date.now()+focusMinutes*60000);
          toast2("專注小沙漏開始了 ⏳",C.yellow);
        }} style={{...bub(focusEndsAt?C.light:C.orange,999),width:"100%",padding:"12px 0",fontSize:14,fontWeight:900,color:focusEndsAt?C.soft:"#fff",border:"none"}}>
          {focusEndsAt?"先收起沙漏":"開始專注"}
        </button>
      </Overlay>}

      {modal==="focusExitConfirm"&&<Overlay onClose={()=>setModal("focus")}>
        <div style={{fontSize:42,textAlign:"center",marginBottom:8}}>⏳</div>
        {Sh("是否結束本次專注？")}
        <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
          如果結束，這次小沙漏會停止倒數。<br/>也可以繼續專注，把這件事做完。
        </div>
        <button className="btn" onClick={()=>setModal("focus")}
          style={{...bub(C.orange,999),width:"100%",padding:"12px 0",fontSize:14,fontWeight:900,color:"#fff",border:"none",marginBottom:9}}>
          繼續專注
        </button>
        <button className="btn" onClick={()=>{setFocusEndsAt(null);setModal(null);toast2("已結束這次專注 ⏳",C.light);}}
          style={{...bub(C.light,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
          結束專注
        </button>
      </Overlay>}

      {modal==="focusDone"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:48,textAlign:"center",marginBottom:8}}>✨⏳✨</div>
        {Sh("專注完成！")}
        <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:14}}>
          你完成了一段安靜專注時間。<br/>小小一步也很棒！
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.orange,999),width:"100%",padding:"12px 0",fontSize:14,fontWeight:900,color:"#fff",border:"none"}}>
          太棒了
        </button>
      </Overlay>}

      {modal==="founderGift"&&<Overlay onClose={()=>{}}>
        <div style={{fontSize:38,textAlign:"center",marginBottom:8}}>📮</div>
        {Sh("Maggie 阿姨來信")}
        <div style={{...bub("#FFF8E8",22),padding:"18px 16px",border:"2px solid rgba(245,166,35,.22)",marginBottom:14}}>
          <div style={{fontSize:18,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:12}}>🎉 歡迎回家！</div>
          <div style={{fontSize:13,fontWeight:800,color:C.brown,lineHeight:1.9,whiteSpace:"pre-line",textAlign:"center"}}>
{`謝謝你陪伴《Pet Habit Kingdom》一起慢慢長大。

因為有你們的陪伴，
Maggie 阿姨才有勇氣，
把這個小小的作品，
一步一步變成現在的樣子。

這份禮物，
送給第一批的小小夥伴們 ❤️`}
          </div>
        </div>
        <div style={{...bub(C.light,20),padding:"14px 14px",marginBottom:14,border:"none"}}>
          <div style={{fontSize:13,fontWeight:900,color:C.brown,marginBottom:8}}>🎁 獲得：</div>
          <div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.8}}>
            👑 寵物王國皇冠（開國限定款）<br/>
            👕 限定服裝（男女各兩套）<br/>
            🖼️ 寵物王國限定相框（開國限定款）<br/>
            🍎 Apple ×20<br/>
            💌 Beta 成就徽章
          </div>
        </div>
        <div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:14}}>
          希望你會喜歡這份禮物喔！❤️<br/>── Maggie 阿姨
        </div>
        <button className="btn" onClick={claimFounderGift}
          style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
          開心收下
        </button>
      </Overlay>}

      {modal==="schoolSceneGift"&&<Overlay onClose={()=>{}}>
        {(()=>{
          const alreadyClaimed=localStorage.getItem(SCHOOL_SCENE_GIFT_KEY)==="true";
          const sparkles=<>
            <span style={{position:"absolute",left:"12%",top:"22%",fontSize:24,animation:"sparkleFloat 1.8s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"15%",top:"30%",fontSize:20,animation:"sparkleFloat 2.2s .25s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",left:"23%",bottom:"18%",fontSize:18,animation:"sparkleFloat 2s .4s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"24%",bottom:"16%",fontSize:22,animation:"sparkleFloat 2.4s .15s ease-in-out infinite"}}>✨</span>
          </>;
          if(schoolGiftCeremonyStep==="letter")return <>
            <div style={{fontSize:40,textAlign:"center",marginBottom:8}}>📮</div>
            {Sh("Maggie 阿姨來信")}
            <div style={{...bub("#FFF8E8",22),padding:"20px 16px",border:"2px solid rgba(245,166,35,.22)",marginBottom:16,textAlign:"center"}}>
              <div style={{fontSize:18,fontWeight:900,color:C.brown,marginBottom:12}}>我偷偷學會了新的送禮方式！</div>
              <div style={{fontSize:13,fontWeight:800,color:C.brown,lineHeight:1.8}}>
                {alreadyClaimed?"想再讓你看看這份禮物❤️":"想再送你一份小禮物❤️"}
              </div>
            </div>
            <button className="btn" onClick={()=>setSchoolGiftCeremonyStep("box")}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              好呀！
            </button>
          </>;
          if(schoolGiftCeremonyStep==="box")return <>
            <div style={{position:"relative",height:230,marginBottom:10,display:"flex",alignItems:"center",justifyContent:"center"}}>
              {sparkles}
              <div style={{position:"relative",width:150,height:135,animation:"giftBounce 1.6s ease-in-out infinite"}}>
                <div style={{position:"absolute",left:13,right:13,top:22,height:34,borderRadius:"18px 18px 10px 10px",
                  background:"linear-gradient(180deg,#FF8DA0,#EF6F87)",border:"4px solid rgba(116,75,35,.22)",animation:"giftLid 1.6s ease-in-out infinite"}}/>
                <div style={{position:"absolute",left:22,right:22,bottom:0,height:90,borderRadius:"16px 16px 22px 22px",
                  background:"linear-gradient(180deg,#FFC54D,#F5A623)",border:"4px solid rgba(116,75,35,.25)",boxShadow:"0 12px 0 rgba(116,75,35,.12)"}}/>
                <div style={{position:"absolute",left:"50%",top:18,bottom:2,width:22,transform:"translateX(-50%)",borderRadius:999,
                  background:"linear-gradient(180deg,#FFF6BC,#FFE066)",boxShadow:"inset 0 2px 0 rgba(255,255,255,.45)"}}/>
                <div style={{position:"absolute",left:12,right:12,top:57,height:20,borderRadius:999,
                  background:"linear-gradient(90deg,#FFF6BC,#FFE066,#FFF6BC)"}}/>
                <div style={{position:"absolute",left:"50%",top:0,transform:"translateX(-50%)",fontSize:42}}>🎀</div>
              </div>
            </div>
            {Sh("準備好了嗎？")}
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
              我要打開禮物囉！
            </div>
            <button className="btn" onClick={()=>{Audio.achieve();setSchoolGiftCeremonyStep("reveal");}}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              打開禮物
            </button>
          </>;
          if(schoolGiftCeremonyStep==="reveal")return <>
            <div style={{position:"relative",marginBottom:14}}>
              {sparkles}
              <div style={{...bub(C.light,24),padding:"12px",border:"none",overflow:"hidden",boxShadow:"0 10px 24px rgba(116,75,35,.10)"}}>
                <div style={{height:150,borderRadius:20,backgroundImage:"url("+IMG.school_day+")",
                  backgroundSize:"cover",backgroundPosition:"center",border:"3px solid rgba(245,166,35,.18)",marginBottom:10}}/>
                <div style={{fontSize:32,textAlign:"center",marginBottom:4}}>🏫</div>
                <div style={{fontSize:16,fontWeight:900,color:C.brown,textAlign:"center"}}>校園場景</div>
              </div>
            </div>
            {Sh("新的地方準備好了！")}
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
              以後可以到「出去玩」看看校園囉～
            </div>
            <button className="btn" onClick={claimSchoolSceneGift}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              開心收下
            </button>
          </>;
          return <>
            <div style={{fontSize:46,textAlign:"center",marginBottom:8}}>🎉</div>
            {Sh("已加入：🌈 出去玩")}
            <div style={{...bub(C.light,22),padding:"15px 14px",border:"none",textAlign:"center",marginBottom:16}}>
              <div style={{fontSize:34,marginBottom:8}}>🏫</div>
              <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8}}>
                校園已經準備好了。<br/>現在就帶寵物去看看吧！
              </div>
            </div>
            <button className="btn" onClick={goSeeSchoolScene}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              去看看
            </button>
          </>;
        })()}
      </Overlay>}

      {modal==="cloudBackupPrompt"&&<Overlay onClose={postponeCloudPrompt}>
        {(()=>{
          const first=cloudSaveState.confirmationMode==="confirm_first_backup"&&(cloudSaveState.localCandidates||[]).length===1;
          return <div data-cloud-backup-prompt={first?"first":"parent"} style={{textAlign:"center"}}>
            <div style={{fontSize:44,marginBottom:6}}>☁️</div>
            {Sh("請爸爸媽媽看一下")}
            <div style={{...bub("#FFF8E8",22),padding:"18px 16px",border:"2px solid rgba(245,166,35,.22)",marginBottom:16,fontSize:15,fontWeight:850,color:C.brown,lineHeight:1.8}}>
              {first
                ?<>已經登入 Google 囉！<br/>要把現在的進度存到雲端嗎？<br/>換手機或平板也找得回來。</>
                :<>雲端備份還沒有完成，<br/>需要家長選一下要留哪份進度。<br/>現在的進度還好好的。</>}
            </div>
            <button className="btn" data-cloud-prompt-main onClick={()=>{if(first){setModal(null);confirmCloudBackupCandidate(cloudSaveState.localCandidates[0].candidateId);}else openParentBackup();}}
              style={{...bub(C.orange,999),width:"100%",minHeight:52,padding:"13px 0",fontSize:16,fontWeight:900,color:"#fff",border:"none",marginBottom:10}}>
              {first?"開始備份":"請家長處理"}
            </button>
            <button className="btn" onClick={postponeCloudPrompt}
              style={{...bub(C.card,999),width:"100%",minHeight:44,padding:"11px 0",fontSize:14,fontWeight:900,color:C.soft,border:"none"}}>之後再說</button>
          </div>;
        })()}
      </Overlay>}

      {modal==="christmasGift"&&<Overlay onClose={closeChristmasGift}>
        {(()=>{
          const outfit=christmasOutfitFor(profile&&profile.gender);
          const art=IMG[(profile&&profile.gender==="boy"?"owner_boy_":"owner_girl_")+outfit.id];
          const sparkles=<>
            <span style={{position:"absolute",left:"12%",top:"22%",fontSize:24,animation:"sparkleFloat 1.8s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"15%",top:"30%",fontSize:20,animation:"sparkleFloat 2.2s .25s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",left:"23%",bottom:"18%",fontSize:18,animation:"sparkleFloat 2s .4s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"24%",bottom:"16%",fontSize:22,animation:"sparkleFloat 2.4s .15s ease-in-out infinite"}}>✨</span>
          </>;
          if(christmasGiftStep==="letter")return <>
            <div style={{fontSize:40,textAlign:"center",marginBottom:8}}>🎄</div>
            {Sh("Maggie 阿姨送禮物來了！")}
            <div style={{...bub("#FFF8E8",22),padding:"20px 16px",border:"2px solid rgba(200,70,60,.22)",marginBottom:16,textAlign:"center"}}>
              <div style={{fontSize:13,fontWeight:800,color:C.brown,lineHeight:1.9}}>
                聖誕快樂！<br/>因為阿姨家裡有些事情耽擱了，<br/>但我沒有忘記你！<br/>阿姨來送禮物給你了 ❤️
              </div>
            </div>
            <button className="btn" onClick={()=>setChristmasGiftStep("box")}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              查看禮物
            </button>
          </>;
          if(christmasGiftStep==="box")return <>
            <div style={{position:"relative",height:230,marginBottom:10,display:"flex",alignItems:"center",justifyContent:"center"}}>
              {sparkles}
              <div style={{position:"relative",width:150,height:135,animation:"giftBounce 1.6s ease-in-out infinite"}}>
                <div style={{position:"absolute",left:13,right:13,top:22,height:34,borderRadius:"18px 18px 10px 10px",
                  background:"linear-gradient(180deg,#D9534A,#B93A35)",border:"4px solid rgba(116,75,35,.22)",animation:"giftLid 1.6s ease-in-out infinite"}}/>
                <div style={{position:"absolute",left:22,right:22,bottom:0,height:90,borderRadius:"16px 16px 22px 22px",
                  background:"linear-gradient(180deg,#E2675C,#C0392B)",border:"4px solid rgba(116,75,35,.25)",boxShadow:"0 12px 0 rgba(116,75,35,.12)"}}/>
                <div style={{position:"absolute",left:"50%",top:18,bottom:2,width:22,transform:"translateX(-50%)",borderRadius:999,
                  background:"linear-gradient(180deg,#8CC084,#4F8A4C)",boxShadow:"inset 0 2px 0 rgba(255,255,255,.45)"}}/>
                <div style={{position:"absolute",left:12,right:12,top:57,height:20,borderRadius:999,
                  background:"linear-gradient(90deg,#8CC084,#4F8A4C,#8CC084)"}}/>
                <div style={{position:"absolute",left:"50%",top:0,transform:"translateX(-50%)",fontSize:42}}>🎀</div>
              </div>
            </div>
            {Sh("準備好了嗎？")}
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
              裡面會是什麼呢？
            </div>
            <button className="btn" onClick={()=>{claimChristmasGift();setChristmasGiftStep("reveal");}}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              打開禮物
            </button>
          </>;
          return <>
            <div style={{position:"relative",marginBottom:14}}>
              {sparkles}
              <div style={{...bub("linear-gradient(180deg,#FFF9E8,#E6F2DF)",24),padding:"14px",border:"none",textAlign:"center",boxShadow:"0 10px 24px rgba(116,75,35,.10)"}}>
                <img src={assetSrc(art)} onError={handleImgError} alt={outfit.label} draggable={false}
                  style={{height:230,maxWidth:"86%",objectFit:"contain"}}/>
                <div style={{fontSize:16,fontWeight:900,color:C.brown,marginTop:8}}>{outfit.label}</div>
              </div>
            </div>
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:14}}>
              已經放進你的衣櫃囉！
            </div>
            <button className="btn" onClick={()=>{if(equipped.outfit!==outfit.id)equip(outfit);setModal(null);}}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none",marginBottom:8}}>
              ✨ 現在穿上
            </button>
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.light,999),width:"100%",padding:"11px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
              之後再穿
            </button>
          </>;
        })()}
      </Overlay>}

      {modal==="newYearGift"&&<Overlay onClose={closeNewYearGift}>
        {(()=>{
          const petName=(profile&&profile.petName)||"小寵物";
          const picked=NEW_YEAR_PROMISES.find(n=>n.id===(profile&&profile.newYearPromise2027));
          const sparkles=<>
            <span style={{position:"absolute",left:"12%",top:"22%",fontSize:24,animation:"sparkleFloat 1.8s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"15%",top:"30%",fontSize:20,animation:"sparkleFloat 2.2s .25s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",left:"23%",bottom:"18%",fontSize:18,animation:"sparkleFloat 2s .4s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"24%",bottom:"16%",fontSize:22,animation:"sparkleFloat 2.4s .15s ease-in-out infinite"}}>✨</span>
          </>;
          if(newYearGiftStep==="letter")return <>
            <div style={{fontSize:40,textAlign:"center",marginBottom:8}}>🎆</div>
            {Sh("Maggie 阿姨來信")}
            <div style={{...bub("#FFF8E8",22),padding:"20px 16px",border:"2px solid rgba(245,166,35,.22)",marginBottom:16,textAlign:"center"}}>
              <div style={{fontSize:13,fontWeight:800,color:C.brown,lineHeight:1.9}}>
                新年快樂！<br/>2027 年，也請和{petName}<br/>一起長大喔 ❤️
              </div>
            </div>
            <button className="btn" onClick={()=>{claimNewYearGift();setNewYearGiftStep("reveal");}}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              打開禮物
            </button>
          </>;
          if(newYearGiftStep==="reveal")return <>
            <div style={{position:"relative",marginBottom:14}}>
              {sparkles}
              <div style={{...bub("linear-gradient(180deg,#FFF9E8,#FFF0C4)",24),padding:"62px 14px 12px",border:"none",textAlign:"center",boxShadow:"0 10px 24px rgba(116,75,35,.10)"}}>
                <PetImg petType={petType} mood={4} size={1} hat={NEW_YEAR_HAT_ID} growthStage={currentGrowth.stage}/>
                <div style={{fontSize:16,fontWeight:900,color:C.brown,marginTop:8}}>🎉 2027 星星派對帽</div>
              </div>
            </div>
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:14}}>
              {petName}戴上新帽子囉！
            </div>
            <button className="btn" onClick={()=>setNewYearGiftStep("choose")}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              好可愛！
            </button>
          </>;
          if(newYearGiftStep==="choose")return <>
            {Sh("今年想和"+petName+"練習什麼？")}
            <div style={{fontSize:12,fontWeight:800,color:C.soft,textAlign:"center",marginBottom:12}}>選一個，掛在房間牆上</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
              {NEW_YEAR_PROMISES.map(n=><button key={n.id} data-new-year-promise={n.id} className="btn" onClick={()=>chooseNewYearPromise(n.id)}
                style={{...bub(picked&&picked.id===n.id?C.yellow:C.light,20),padding:"16px 6px",textAlign:"center",border:"2px solid rgba(116,75,35,.10)"}}>
                <div style={{fontSize:36,marginBottom:4}}>{n.icon}</div>
                <div style={{fontSize:14,fontWeight:900,color:C.brown}}>{n.label}</div>
              </button>)}
            </div>
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.card,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
              {picked?"不用換":"先不選"}
            </button>
          </>;
          return <>
            <div style={{fontSize:56,textAlign:"center",marginBottom:6}}>{picked&&picked.icon}</div>
            {Sh("2027 一起"+(picked?picked.label:""))}
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
              卡片掛在房間牆上囉！<br/>想換的時候，點一下卡片就可以。
            </div>
            <button className="btn" onClick={()=>{setModal(null);setTab("room");}}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              去房間看看
            </button>
          </>;
        })()}
      </Overlay>}

      {modal==="forestBalloonGift"&&<Overlay onClose={closeForestBalloonGift}>
        {(()=>{
          const sparkles=<>
            <span style={{position:"absolute",left:"12%",top:"19%",fontSize:24,animation:"sparkleFloat 1.8s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"14%",top:"29%",fontSize:20,animation:"sparkleFloat 2.2s .25s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",left:"21%",bottom:"18%",fontSize:18,animation:"sparkleFloat 2s .4s ease-in-out infinite"}}>✨</span>
            <span style={{position:"absolute",right:"23%",bottom:"15%",fontSize:22,animation:"sparkleFloat 2.4s .15s ease-in-out infinite"}}>✨</span>
          </>;
          const fromForest=forestBalloonGiftContext==="forest";
          if(forestBalloonGiftStep==="letter")return <>
            <div style={{position:"relative",marginBottom:12,textAlign:"center"}}>
              {sparkles}
              <img src={assetSrc(IMG.forest_launch_balloon)} onError={handleImgError} alt="" draggable={false}
                style={{height:145,maxWidth:"82%",objectFit:"contain",filter:"drop-shadow(0 8px 10px rgba(80,50,20,.16))"}}/>
            </div>
            {Sh(fromForest?"🎁 第一次探險的小禮物":"🌲 神秘森林開放啦！")}
            <div style={{...bub("#FFF8E8",22),padding:"18px 16px",border:"2px solid rgba(245,166,35,.22)",marginBottom:16,textAlign:"center"}}>
              <div style={{fontSize:13,fontWeight:850,color:C.brown,lineHeight:1.85,whiteSpace:"pre-line"}}>
                {fromForest?"第一次來到神秘森林，\n送你一顆探險氣球 🎈\n帶著寵物一起出發吧！":"新冒險開始囉！\n送你一顆探險氣球 🎈"}
              </div>
            </div>
            <button className="btn" onClick={claimForestBalloonGift}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              收下禮物
            </button>
          </>;
          if(forestBalloonGiftStep==="box")return <>
            <div style={{position:"relative",height:230,marginBottom:10,display:"flex",alignItems:"center",justifyContent:"center"}}>
              {sparkles}
              <div style={{position:"relative",width:150,height:135,animation:"giftBounce 1.6s ease-in-out infinite"}}>
                <div style={{position:"absolute",left:13,right:13,top:22,height:34,borderRadius:"18px 18px 10px 10px",
                  background:"linear-gradient(180deg,#9EDC83,#69B865)",border:"4px solid rgba(116,75,35,.22)",animation:"giftLid 1.6s ease-in-out infinite"}}/>
                <div style={{position:"absolute",left:22,right:22,bottom:0,height:90,borderRadius:"16px 16px 22px 22px",
                  background:"linear-gradient(180deg,#FFF0AA,#E8B844)",border:"4px solid rgba(116,75,35,.25)",boxShadow:"0 12px 0 rgba(116,75,35,.12)"}}/>
                <div style={{position:"absolute",left:"50%",top:18,bottom:2,width:22,transform:"translateX(-50%)",borderRadius:999,
                  background:"linear-gradient(180deg,#DDF2C0,#7EC56C)",boxShadow:"inset 0 2px 0 rgba(255,255,255,.45)"}}/>
                <div style={{position:"absolute",left:12,right:12,top:57,height:20,borderRadius:999,
                  background:"linear-gradient(90deg,#DDF2C0,#7EC56C,#DDF2C0)"}}/>
                <div style={{position:"absolute",left:"50%",top:-7,transform:"translateX(-50%)",fontSize:42}}>🎈</div>
              </div>
            </div>
            {Sh("準備好了嗎？")}
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
              我要打開森林禮物囉！
            </div>
            <button className="btn" onClick={()=>{Audio.achieve();setForestBalloonGiftStep("reveal");}}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              打開禮物
            </button>
          </>;
          if(forestBalloonGiftStep==="reveal")return <>
            <div style={{position:"relative",marginBottom:14}}>
              {sparkles}
              <div style={{...bub("linear-gradient(180deg,#FFF9E8,#ECF8D7)",24),padding:"14px",border:"none",textAlign:"center",
                boxShadow:"0 10px 24px rgba(116,75,35,.10)"}}>
                <img src={assetSrc(IMG.forest_launch_balloon)} onError={handleImgError} alt="" draggable={false}
                  style={{height:170,maxWidth:"86%",objectFit:"contain",filter:"drop-shadow(0 8px 10px rgba(80,50,20,.18))"}}/>
                <div style={{fontSize:16,fontWeight:900,color:C.brown,marginTop:8}}>🎈 探險氣球</div>
              </div>
            </div>
            {Sh("森林出發禮！")}
            <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8,textAlign:"center",marginBottom:16}}>
              小寵物戴著它，<br/>去森林會更有探險感～
            </div>
            <button className="btn" onClick={claimForestBalloonGift}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              開心收下
            </button>
          </>;
          return <>
            <div style={{fontSize:46,textAlign:"center",marginBottom:8}}>🎉</div>
            {Sh("已放到：🐾 寵物配件")}
            <div style={{...bub(C.light,22),padding:"15px 14px",border:"none",textAlign:"center",marginBottom:16}}>
              <div style={{fontSize:34,marginBottom:8}}>🎈</div>
              <div style={{fontSize:13,fontWeight:800,color:C.soft,lineHeight:1.8}}>
                探險氣球已經收好了。<br/>可以在寵物配件裡選擇穿戴。
              </div>
            </div>
            <button className="btn" onClick={closeForestBalloonGift}
              style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:15,fontWeight:900,color:"#fff",border:"none"}}>
              知道了
            </button>
          </>;
        })()}
      </Overlay>}

      {modal==="installHint"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{padding:22,textAlign:"center"}}>
          <div style={{fontSize:42,marginBottom:8}}>📱</div>
          <h2 style={{margin:"0 0 8px",color:C.brown}}>想把遊戲加到主畫面嗎？</h2>
          <p style={{fontSize:14,lineHeight:1.8,color:C.soft,fontWeight:800,whiteSpace:"pre-line"}}>
            如果你已經開始玩了，{"\n"}
            請先到「家長控制台 → 資料備份」匯出備份。{"\n\n"}
            加入主畫面後，{"\n"}
            如果看到重新開始，{"\n"}
            可以在開頭畫面選擇「匯入備份」。
          </p>
          <div style={{display:"grid",gridTemplateColumns:"1fr",gap:9,marginTop:16}}>
            <button className="btn" onClick={openParentBackupFromInstallHint}
              style={{...bub(C.orange),padding:"13px 0",borderRadius:999,color:"#fff",border:"none"}}>先去備份</button>
            <button className="btn" onClick={()=>setModal("installGuide")}
              style={{...bub(C.yellow),padding:"13px 0",borderRadius:999,color:C.brown,border:"none"}}>查看加入教學</button>
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.light),padding:"12px 0",borderRadius:999,color:C.soft,border:"none"}}>稍後再說</button>
          </div>
        </div>
      </Overlay>}
      {modal==="installGuide"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{padding:22,textAlign:"center"}}>
          <div style={{fontSize:42,marginBottom:8}}>🏠</div>
          <h2 style={{margin:"0 0 10px",color:C.brown}}>加入主畫面教學</h2>
          <div style={{...cardS(C.light),padding:14,textAlign:"left",fontSize:13,lineHeight:1.8,color:C.soft,fontWeight:900}}>
            <div style={{color:C.brown,marginBottom:4}}>iPhone / iPad</div>
            <div>Safari → 分享 → 加入主畫面</div>
            <div style={{height:10}}/>
            <div style={{color:C.brown,marginBottom:4}}>Android</div>
            <div>Chrome → 安裝 App / 加入主畫面</div>
          </div>
          <button className="btn" onClick={acknowledgeInstallHint}
            style={{...bub(C.yellow),padding:"13px 0",borderRadius:999,color:C.brown,border:"none",width:"100%",marginTop:16}}>知道了</button>
        </div>
      </Overlay>}

      {/* ACHIEVEMENT POPUP */}
      {modal&&modal.startsWith("ach-")&&(()=>{
        const id=modal.slice(4);
        const a=ACHIEVEMENTS.find(x=>x.id===id);
        const unlocked=achievements.indexOf(id)>=0;
        if(!a)return null;
        return(
          <Overlay onClose={()=>setModal(null)}>
            <div style={{textAlign:"center",padding:"8px 0"}}>
              <div style={{fontSize:60,marginBottom:8,
                filter:unlocked?"none":"grayscale(100%)"}}>{a.icon}</div>
              <div style={{fontSize:18,fontWeight:900,color:C.brown,marginBottom:6}}>{a.label}</div>
              <div style={{...bub(unlocked?C.yellow:C.light),borderRadius:16,
                padding:"8px 16px",marginBottom:12,border:"none",display:"inline-block"}}>
                <span style={{fontSize:12,fontWeight:800,color:unlocked?C.brown:C.soft}}>
                  {unlocked?"✅ 已解鎖！":"🔒 "+a.desc}
                </span>
              </div>
              <div style={{fontSize:12,color:C.soft,fontWeight:800,marginBottom:16}}>{a.desc}</div>
              <button className="btn" onClick={()=>setModal(null)}
                style={{...bub(C.yellow),borderRadius:999,padding:"10px 28px",
                  fontSize:13,fontWeight:900,color:C.brown,border:"none"}}>知道了！</button>
            </div>
          </Overlay>);
      })()}

      {/* PARENT PANEL */}
      {modal==="welcomeBack"&&<Overlay onClose={()=>{}}>
        <div style={{textAlign:"center",padding:"6px 0"}}>
          <div style={{fontSize:52,marginBottom:6,animation:"bIn .5s"}}>💞</div>
          <div style={{fontSize:20,fontWeight:900,color:C.brown,marginBottom:8}}>歡迎回來！</div>
          <div style={{...bub(C.yellow,18),padding:"12px 14px",fontSize:13,fontWeight:900,color:C.brown,border:"none",marginBottom:12}}>
            「好久不見，我真的好想你！」
          </div>
          <div style={{fontSize:11,fontWeight:800,color:C.soft,lineHeight:1.7,marginBottom:16}}>
            一起整理房間，再幫{profile.petName}洗個舒服的澡。<br/>先抱一下，一起開始吧！
          </div>
          <button className="btn" onClick={()=>{setNeglect(n=>({...n,welcomePending:false,sleeping:false}));setModal(null);goTab("room");setTimeout(()=>startPetAction("hug","最喜歡你回來了！🤗",46,4200),250);}}
            style={{...bub(C.orange),width:"100%",padding:"13px 0",borderRadius:999,fontSize:14,fontWeight:900,color:"#fff",border:"none"}}>🤗 先抱抱牠</button>
        </div>
      </Overlay>}

      {modal==="avatarSetup"&&<Overlay onClose={()=>{}}>
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:21,fontWeight:900,color:C.brown,marginBottom:4}}>建立你的小主人 🌟</div>
          <div style={{fontSize:11,fontWeight:800,color:C.soft,marginBottom:8}}>原本的任務、星星和寵物都會保留</div>
          <div style={{...cardS("linear-gradient(180deg,#DFF4FF,#FFF7DE)"),height:190,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:12}}>
            <OwnerImg gender={avatarGender} size={1.08}/>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
            {[["boy","👦 男生"],["girl","👧 女生"]].map(([k,l])=><button key={k} className="btn" onClick={()=>setAvatarGender(k)}
              style={{...bub(avatarGender===k?C.yellow:C.light,16),padding:"10px 0",fontSize:12,fontWeight:900,color:C.brown,border:"none",outline:avatarGender===k?"3px solid "+C.butter:"none"}}>{l}</button>)}
          </div>
          <button className="btn" onClick={()=>{setProfile(p=>({...p,gender:avatarGender}));setModal(null);toast2("小主人登場了！一起去房間看看吧 💛");}}
            style={{...bub(C.orange),width:"100%",padding:"13px 0",borderRadius:999,fontSize:14,fontWeight:900,color:"#fff",border:"none"}}>就是這個造型！</button>
        </div>
      </Overlay>}

      {modal==="parent"&&<ParentPanel profile={profile} checked={checked} setChecked={setChecked}
        points={points} setPoints={setPoints} setStarLedger={setStarLedger} wishes={wishes} setWishes={setWishes} wishHouseStars={wishHouseStars}
        approvePersonalWishTarget={approvePersonalWishTarget} approveWishChange={approveWishChange}
        acknowledgePersonalWish={acknowledgePersonalWish} fulfillPersonalWish={fulfillPersonalWish}
        familyPromises={familyPromises} setFamilyPromises={setFamilyPromises} createFamilyPromise={createFamilyPromise}
        familyPromiseRequests={familyPromiseRequests} updateFamilyPromiseRequest={updateFamilyPromiseRequest}
        bonusTasks={bonusTasks} setBonusTasks={setBonusTasks}
        owned={owned} setOwned={setOwned} backpack={backpack} setBackpack={setBackpack}
        officialEventProgress={officialEventProgress} setOfficialEventProgress={setOfficialEventProgress}
        officialEventsEnabled={officialEventsEnabled} setOfficialEventsEnabled={setOfficialEventsEnabled}
        tasks={tasks} setTasks={setTasks}
        musicOn={musicOn} setMusicOn={setMusicOn}
        storageKey={saveKey} playerId={playerId}
        approvalMode={approvalMode} setApprovalMode={setApprovalMode}
        onTaskRewarded={()=>grantGrowthPoints("daily_task",PET_GROWTH_CONFIG.rewards.daily_task)}
        isTablet={isTablet} toast2={toast2}
        initialTab={parentInitialTab}
        googleBinding={googleBinding} authUiState={authUiState} googleLoadState={googleLoadState} googleError={googleError}
        startSupabaseGoogleLogin={startSupabaseGoogleLogin} googleLogout={googleLogout}
        cloudSaveState={cloudSaveState} runCloudInitialCheck={runCloudInitialCheck} runManualCloudBackup={runManualCloudBackup}
        runCloudRestore={runCloudRestore} resolveCloudConflict={resolveCloudConflict}
        prepareCloudBackup={prepareCloudBackup} selectCloudBackupCandidate={selectCloudBackupCandidate} confirmCloudBackupCandidate={confirmCloudBackupCandidate}
        onClose={()=>{setParentInitialTab("tasks");setModal(parentReturnModalRef.current);parentReturnModalRef.current=null;}}/>}

      {modal==="wishHouse"&&<Overlay onClose={()=>setModal(null)} wide closeButtonSize={44} contentStyle={{height:isCompact?"86vh":"min(86vh,780px)",maxHeight:isCompact?"86vh":"min(86vh,780px)",overflow:"hidden",padding:"18px 16px 22px",background:"#FFFCF3"}}>
        {(()=>{
          const wishColors=wishHouseTokens(themeId);
          const wish=getCurrentPersonalWish(wishes),memories=wishMemoriesFromWishes(wishes,wishMemories);
          const target=Number(wish&&(wish.targetStars||wish.pts)||0);
          const remaining=Math.max(0,target-wishHouseStars);
          const active=wish&&wish.status===WISH_STATUS.ACTIVE;
          const achieved=!!wish&&(wish.status===WISH_STATUS.WAITING_FULFILLMENT||wish.status===WISH_STATUS.READY_FOR_PARENT);
          const waitingFamily=!!wish&&!active&&!achieved;
          const full=active&&remaining===0;
          // After a wish is reached, stars can already be saved for the next one.
          const canDeposit=(!wish||active&&!full||achieved)&&points>0&&!wishDepositFeedback;
          const familyList=(familyPromises||[]).filter(p=>p.active!==false).slice(0,3),familyCount=familyList.length;
          const familySlots=Array.from({length:3},(_,i)=>familyList[i]||null);
          const wishName=wish?(wish.name||wish.label):"";
          const latest=memories[memories.length-1];
          const justFulfilled=!wish&&latest&&latest.completedAt&&Date.now()-new Date(latest.completedAt).getTime()<3*86400000;
          const petLine=wishDepositFeedback?"放進 "+wishDepositFeedback.amount+"⭐！我看到了！"
            :!wish?(justFulfilled?"實現了！下一個想許什麼？":"你有什麼願望？告訴我！")
            :wish.status===WISH_STATUS.CHANGE_REQUESTED?"新的想法，問問家人吧！"
            :waitingFamily?"問問家人，要存幾顆星星？"
            :achieved?"你做到了！我好開心！"
            :full?"星星存夠了！":wishHouseStars===0?"我們從第一顆星星開始！":remaining<=target/2?"已經超過一半了！":"又靠近一點點了！";
          const mainButton={...bub(wishColors.main,999),width:"100%",minHeight:52,padding:"12px",fontSize:17,fontWeight:950,color:wishColors.ink,border:"none"};
          const quietButton={...bub(C.light,999),width:"100%",padding:"10px",fontSize:13,fontWeight:900,color:C.brown,border:"1px solid #EAD3A5",marginTop:12};
          const depositPicker=<div data-wish-deposit-selector style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:8,padding:"12px 0 2px"}}>
            {wishDepositChoices(active?remaining:0,points).map(v=>{const fills=active&&v===remaining,ok=canDeposit&&points>=v;return <button key={v} className="btn wish-scene-button" disabled={!ok} onClick={()=>depositWishStars(active?wish:null,v)} style={{...bub(fills?wishColors.main:C.yellow,18),padding:"8px 4px",fontSize:16,fontWeight:950,color:fills?wishColors.ink:C.brown,border:"none",opacity:ok?1:.45}}>{fills&&<span style={{display:"block",fontSize:11}}>剛好存滿</span>}{v}⭐</button>;})}
          </div>;
          return <div data-wish-house-modal data-wish-house-shop-scale style={{height:"100%",overflowY:"auto",padding:"0 2px 12px",scrollPaddingTop:70,WebkitOverflowScrolling:"touch"}}>
            <div data-wish-house-sticky-header style={{position:"sticky",top:0,zIndex:4,background:"#FFFCF3",padding:"2px 46px 12px",textAlign:"center"}}>
              <div style={{fontSize:23,fontWeight:950,color:C.brown}}>🌟 願望屋</div>
            </div>
            <div data-wish-house-section="personal" data-wish-status={wish?wish.status:"empty"} style={{position:"relative",zIndex:0,isolation:"isolate",borderRadius:26,overflow:"hidden",background:"#fff",border:"1px solid "+wishColors.goldBorder,boxShadow:"0 6px 0 #EAD3A5",marginBottom:22}}>
              <div data-wish-scene style={{position:"relative",height:isCompact?296:350,overflow:"hidden",background:"#F8E3C0 url("+assetSrc(IMG.room_bedroom_sunny)+") center 30% / cover no-repeat"}}>
                {isNight&&<div aria-hidden="true" style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(38,48,120,.34),rgba(70,60,130,.10) 70%)",mixBlendMode:"multiply"}}/>}
                <svg aria-hidden="true" viewBox="0 0 360 70" preserveAspectRatio="none" style={{position:"absolute",left:0,top:0,width:"100%",height:56}}><path d="M0 6 Q90 40 180 10 T360 6" fill="none" stroke="#C99257" strokeWidth="2"/></svg>
                {[[7,14],[19,20],[31,18]].map(([x,y],i)=><span key={i} aria-hidden="true" style={{position:"absolute",left:x+"%",top:y,fontSize:17,transform:"translateX(-50%)",filter:"drop-shadow(0 0 6px rgba(255,214,90,.9))"}}>⭐</span>)}
                <img aria-hidden="true" alt="" src={assetSrc("assets/furniture/cream_pet_room/cream_paw_round_rug.webp")} onError={handleImgError} draggable={false} style={{position:"absolute",left:isCompact?2:20,bottom:isCompact?-34:-44,width:isCompact?176:230,zIndex:1,pointerEvents:"none"}}/>
                {achieved&&[[8,16,22],[88,12,24],[30,46,16],[72,52,18],[50,6,16],[94,44,16]].map(([x,y,size],i)=><span key={i} aria-hidden="true" className="wish-twinkle" style={{left:x+"%",top:y+"%",fontSize:size,animationDelay:i*.28+"s",zIndex:4}}>✨</span>)}
                <div data-wish-frame style={{position:"absolute",top:16,left:isCompact?"33%":"30%",right:isCompact?14:"24%",minHeight:104,boxSizing:"border-box",background:"#FFFDF6",border:"7px solid "+(achieved||full?"#E9B93C":"#C99257"),borderRadius:14,boxShadow:"0 6px 12px rgba(90,55,20,.25), inset 0 0 0 2px rgba(120,75,30,.16)",padding:"8px 10px 10px",textAlign:"center",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
                  <div aria-hidden="true" style={{fontSize:isCompact?(wishName.length>10?30:40):52,lineHeight:1.15,opacity:wish?1:.4}}>{wish?(wish.icon||wish.emoji||"🌟"):"🌟"}</div>
                  <div style={{fontSize:isCompact?(wishName.length>10?14:17):21,fontWeight:950,color:C.brown,lineHeight:1.3,marginTop:3,overflowWrap:"anywhere"}}>{wish?wishName:"我的願望"}</div>
                </div>
                <div data-wish-pet-line style={{position:"absolute",left:14,bottom:isCompact?118:136,maxWidth:"56%",background:"#fff",borderRadius:16,padding:"8px 12px",fontSize:13,fontWeight:900,color:C.brown,lineHeight:1.4,boxShadow:"0 3px 8px rgba(90,55,20,.18)",zIndex:5}}>{petLine}
                  <span aria-hidden="true" style={{position:"absolute",left:38,bottom:-6,width:13,height:13,background:"#fff",transform:"rotate(45deg)"}}/>
                </div>
                <div data-wish-pet className={wishDepositFeedback?"wish-pet-hop":achieved||full?"wish-pet-cheer":""} style={{position:"absolute",left:isCompact?22:52,bottom:12,zIndex:3}}>
                  <PetView petType={petType} level={lv.lv} hat={equipped.hat} neck={equipped.neck} back={equipped.back} body={equipped.body} floating={null} acc={equipped.acc} growthStage={currentGrowth.stage}
                    hunger={80} mood={4} isNight={false} sleeping={false} size={isCompact?.8:.98}/>
                </div>
                <div data-wish-star-jar style={{position:"absolute",right:isCompact?22:60,bottom:14,textAlign:"center",zIndex:3}}>
                  <div style={{position:"relative",display:"inline-block"}}>
                    <div className={wishDepositFeedback?"wish-jar-celebrate":""}><StarJar stars={wishHouseStars} size={isCompact?1.12:1.4}/></div>
                    {wishDepositFeedback&&[0,1,2].map(i=><span key={i} aria-hidden="true" className="wish-star-flight" style={{marginLeft:(i-1)*19,animationDelay:i*.08+"s"}}>⭐</span>)}
                    <div data-wish-jar-balance style={{position:"absolute",left:"50%",bottom:8,transform:"translateX(-50%)",whiteSpace:"nowrap",background:"#fff",border:"2px solid #E8C840",borderRadius:99,padding:"1px 11px",fontSize:16,fontWeight:950,color:C.brown}}>{wishHouseStars}⭐</div>
                  </div>
                </div>
              </div>
              <div style={{padding:isCompact?"14px 14px 18px":"18px 24px 22px"}}>
                {active&&<div data-wish-progress style={{marginBottom:14}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:8,marginBottom:7}}>
                    <span data-wish-status-copy style={{fontSize:17,fontWeight:950,color:full?"#43783C":C.brown}}>{full?"星星存夠了！":"還差 "+remaining+"⭐"}</span>
                    <span data-wish-target-summary style={{fontSize:13,fontWeight:850,color:C.soft}}>目標 {target}⭐</span>
                  </div>
                  <div role="progressbar" aria-label="願望進度" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(target,wishHouseStars)} style={{height:16,borderRadius:99,background:"#F3EBDA",overflow:"hidden"}}>
                    <div style={{height:"100%",borderRadius:99,background:full?"#7DBB6E":wishColors.main,width:Math.min(100,100*wishHouseStars/Math.max(1,target))+"%",transition:"width .6s ease-out"}}/>
                  </div>
                </div>}
                {!active&&<div data-wish-status-copy style={{fontSize:achieved?19:16,fontWeight:950,color:achieved?"#43783C":C.brown,textAlign:"center",lineHeight:1.5,marginBottom:12}}>
                  {achieved?"願望達成！":!wish?"許一個想和家人一起做的事":"願望送出了！"}
                  <div style={{fontSize:13,fontWeight:850,color:C.soft}}>{achieved?(target>0?"你存到了 "+target+"⭐，":"")+"和家人約個時間吧":!wish?"家人會幫你決定要存幾顆星星":wish.status===WISH_STATUS.CHANGE_REQUESTED?"等家人看看你想換的「"+(wish.pendingName||wishName)+"」":"等家人決定要存幾顆星星"}</div>
                </div>}
                {wish&&wish.familyNote&&<div data-wish-family-note style={{background:"#FFF6E3",borderRadius:14,padding:"9px 12px",fontSize:13,fontWeight:850,color:C.brown,lineHeight:1.5,marginBottom:12,textAlign:"center",overflowWrap:"anywhere"}}>💛 {wish.familyNote}</div>}

                {!wish&&<button data-wish-main-action="wish" className="btn wish-scene-button" onClick={()=>{playTap();setModal("roomWish");}} style={mainButton}>許一個願望</button>}
                {(waitingFamily||achieved)&&<button data-wish-main-action="family" className="btn wish-scene-button" onClick={()=>{playTap();openParentWishFromHouse();}} style={mainButton}>請家人來看看</button>}
                {active&&!full&&points>0&&<button data-wish-main-action="deposit" className="btn wish-scene-button" aria-expanded={wishDepositOpen} disabled={!canDeposit} onClick={()=>setWishDepositOpen(v=>!v)} style={{...mainButton,opacity:canDeposit?1:.6}}>放星星</button>}
                {active&&!full&&points<=0&&<button data-wish-main-action="tasks" className="btn wish-scene-button" onClick={()=>{playTap();setModal(null);setTab("tasks");}} style={mainButton}>去看今天的小約定</button>}
                {full&&<button data-wish-main-action="complete" className="btn wish-scene-button" onClick={()=>{if(completePersonalWishFromJar(wish.id))Audio.achieve();}} style={mainButton}>實現這個願望！</button>}

                {active&&!full&&wishDepositOpen&&depositPicker}
                <div role="status" aria-live="polite" data-wish-deposit-feedback style={{textAlign:"center",fontSize:13,fontWeight:850,color:wishDepositFeedback?"#43783C":C.soft,lineHeight:1.5,marginTop:active?10:0}}>
                  {wishDepositFeedback?"放進 "+wishDepositFeedback.amount+"⭐！":full?"會用掉 "+target+"⭐，再和家人一起實現":active?(points>0?"你身上有 "+points+"⭐":"完成小約定，就能得到星星"):""}
                </div>
                {(!wish||achieved)&&points>0&&<>
                  <button data-wish-save-ahead className="btn wish-scene-button" aria-expanded={wishDepositOpen} disabled={!canDeposit} onClick={()=>setWishDepositOpen(v=>!v)} style={quietButton}>{achieved?"先為下一個願望存星星":"先放星星進罐子"}（你有 {points}⭐）</button>
                  {wishDepositOpen&&depositPicker}
                </>}
              </div>
            </div>
            <div data-wish-house-section="family" style={{padding:"14px 12px 16px",marginBottom:12,background:wishColors.family,border:"1px solid "+wishColors.familyBorder,borderRadius:20}}>
              <div style={{fontSize:15,fontWeight:950,color:C.brown,marginBottom:12}}>🏡 我們一起期待的事</div>
              <div data-family-wish-grid style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>
                {familySlots.map((p,i)=>{
                  const pending=p&&(familyPromiseRequests||[]).find(r=>r.promiseId===p.id&&r.status!==FAMILY_PROMISE_STATUS.COMPLETED);
                  return p?<button key={p.id} className="btn" aria-pressed={selectedFamilyPromiseId===p.id} onClick={()=>setSelectedFamilyPromiseId(selectedFamilyPromiseId===p.id?"":p.id)} style={{...bub(selectedFamilyPromiseId===p.id?"#DCEFEB":"#fff",18),minHeight:106,padding:"10px 6px",border:"1px solid #EADFCB",color:C.brown}}>
                    <div aria-hidden="true" style={{fontSize:30}}>{p.icon||"🏡"}</div><div style={{fontSize:12,fontWeight:950,marginTop:5,overflowWrap:"anywhere"}}>{p.name}</div>
                    <div style={{fontSize:11,fontWeight:850,color:C.soft,marginTop:5}}>{pending?"等家人實現 💌":wishHouseStars>=Number(p.costStars||0)?"星星夠了 "+p.costStars+"⭐":p.costStars+"⭐"}</div>
                    {!pending&&<div aria-hidden="true" style={{height:7,borderRadius:99,background:"#EEE6D6",overflow:"hidden",marginTop:6}}><div style={{height:"100%",borderRadius:99,width:Math.min(100,100*wishHouseStars/Math.max(1,Number(p.costStars||0)))+"%",background:wishColors.main}}/></div>}
                  </button>:i===familyCount?<div key={"open"+i} data-family-wish-empty style={{gridColumn:familyCount===0?"1 / -1":"auto",borderRadius:18,minHeight:familyCount===0?54:106,padding:"10px 8px",display:"flex",alignItems:"center",justifyContent:"center",textAlign:"center",fontSize:12,fontWeight:850,lineHeight:1.5,color:C.soft,border:"1px dashed #DDCFB8"}}>{familyCount===0?"想和家人一起做什麼？請家人放一個進來":"還可以再放"}</div>:null;
                })}
              </div>
              {selectedFamilyPromiseId&&(()=>{
                const p=(familyPromises||[]).find(x=>x.id===selectedFamilyPromiseId&&x.active!==false);if(!p)return null;
                const pending=(familyPromiseRequests||[]).find(r=>r.promiseId===p.id&&r.status!==FAMILY_PROMISE_STATUS.COMPLETED);
                const enough=wishHouseStars>=Number(p.costStars||0);
                return <div ref={familyWishDetailRef} tabIndex={-1} data-family-wish-detail style={{...bub("#EAF6F4",18),padding:"16px 12px",marginTop:12,border:"1px solid #EAD3A5",textAlign:"center",scrollMarginTop:70}}>
                  <div style={{fontSize:17,fontWeight:950,color:C.brown,overflowWrap:"anywhere"}}>{p.icon||"🏡"} {p.name}</div>
                  {p.familyNote&&<div style={{fontSize:12,fontWeight:850,color:C.soft,marginTop:7,lineHeight:1.5,overflowWrap:"anywhere"}}>💛 {p.familyNote}</div>}
                  <div style={{fontSize:13,fontWeight:900,color:C.brown,marginTop:9}}>{pending?(pending.status===FAMILY_PROMISE_STATUS.REQUESTED?"已告訴家人，等家人確認 💌":"等家人一起實現 💛"):enough?"會用掉罐裡的 "+p.costStars+"⭐":"還差 "+Math.max(0,p.costStars-wishHouseStars)+"⭐"}</div>
                  {!pending&&enough&&active&&<div data-family-wish-tradeoff style={{fontSize:12,fontWeight:850,color:C.soft,marginTop:5,lineHeight:1.5}}>用了之後，「{wish.name||wish.label}」還差 {Math.max(0,target-(wishHouseStars-Number(p.costStars||0)))}⭐</div>}
                  <div style={{display:"flex",gap:8,marginTop:12}}>
                    <button className="btn wish-scene-button" onClick={()=>setSelectedFamilyPromiseId("")} style={{...bub(C.card,999),flex:1,padding:"10px 6px",fontSize:12,fontWeight:950,color:C.soft,border:"none"}}>{pending?"知道了":"再想一下"}</button>
                    {!pending&&<button className="btn wish-scene-button" disabled={!enough} onClick={()=>{const result=selectFamilyPromise(p.id);if(result.ok)setSelectedFamilyPromiseId("");}} style={{...bub(enough?wishColors.main:"#EEE8DA",999),flex:2,padding:"10px 6px",fontSize:12,fontWeight:950,color:enough?wishColors.ink:C.soft,border:"none"}}>用願望屋星星完成</button>}
                  </div>
                </div>;
              })()}
            </div>
            <div data-wish-house-section="completed" style={{padding:"12px",background:wishColors.memories,borderRadius:18,border:"1px solid #E3D9F0"}}>
              <div style={{fontSize:15,fontWeight:950,color:C.brown,marginBottom:10}}>📖 實現的願望{memories.length>0?"（"+memories.length+"）":""}</div>
              {memories.length===0?<div style={{fontSize:12,fontWeight:850,color:C.soft}}>第一個實現的願望，會掛在這裡。</div>:<div data-wish-memory-wall style={{display:"grid",gridTemplateColumns:"repeat("+(isCompact?3:4)+",minmax(0,1fr))",gap:10}}>
                {memories.slice().reverse().map((m,i)=><div key={m.id} style={{background:"#fff",borderRadius:8,padding:"7px 6px 9px",textAlign:"center",boxShadow:"0 3px 8px rgba(90,60,120,.14)",transform:"rotate("+[-1.5,1,-.5,1.5][i%4]+"deg)"}}>
                  <div aria-hidden="true" style={{fontSize:30,lineHeight:"50px",borderRadius:5,background:"linear-gradient(#FFF6D8,#FFE9C9)"}}>{m.icon||"🌟"}</div>
                  <div style={{fontSize:12,fontWeight:900,color:C.brown,lineHeight:1.35,marginTop:6,overflowWrap:"anywhere"}}>{m.name}</div>
                  {m.completedAt&&<div style={{fontSize:11,fontWeight:800,color:C.soft,marginTop:3}}>{new Date(m.completedAt).toLocaleDateString("zh-TW")}</div>}
                </div>)}
              </div>}
            </div>
          </div>;
        })()}
      </Overlay>}


      {modal==="roomWish"&&<Overlay onClose={()=>setModal(null)}>
        {(()=>{const wish=getCurrentPersonalWish(wishes);return <div data-room-wish-modal>
          <div style={{fontSize:21,fontWeight:950,color:C.brown,textAlign:"center",marginBottom:4}}>🌟 我的願望</div>
          <div style={{fontSize:11,fontWeight:850,color:C.soft,textAlign:"center",lineHeight:1.6,marginBottom:12}}>
            寫下你想完成的願望
          </div>
          {wish&&<div style={{...bub(C.light,18),padding:"12px 13px",border:"none",marginBottom:12}}>
            <div style={{fontSize:11,fontWeight:900,color:C.soft,marginBottom:5}}>現在的願望</div>
            <div style={{display:"flex",alignItems:"center",gap:9}}>
              <span style={{fontSize:28}}>{wish.icon||wish.emoji||"🌟"}</span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:14,fontWeight:950,color:C.brown}}>{wish.name||wish.label}</div>
                <div style={{fontSize:10,fontWeight:850,color:C.soft,marginTop:2}}>
                  {wish.status===WISH_STATUS.ACTIVE?"可以在願望屋存星星"
                    :wish.status===WISH_STATUS.WAITING_PARENT_APPROVAL?"等爸爸媽媽設定目標星星"
                    :wish.status===WISH_STATUS.CHANGE_REQUESTED?"換願望的想法已送出"
                    :wish.status===WISH_STATUS.READY_FOR_PARENT?"願望已達成，等爸爸媽媽知道"
                    :wish.status===WISH_STATUS.WAITING_FULFILLMENT?"等待願望實現"
                    :"願望回憶已收好"}
                </div>
              </div>
            </div>
          </div>}
          {wish&&(wish.status===WISH_STATUS.WAITING_FULFILLMENT||wish.status===WISH_STATUS.READY_FOR_PARENT)
          ?<div data-room-wish-locked style={{...bub(C.light,18),padding:"14px 13px",border:"none",marginBottom:12,textAlign:"center",fontSize:13,fontWeight:900,color:C.brown,lineHeight:1.6}}>
            這個願望的星星已經存夠了！<br/>和家人一起實現後，就能許下一個。
          </div>
          :<div style={{...bub(C.card,18),padding:"13px",border:"none",marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:950,color:C.brown,marginBottom:10}}>
              {wish?"想換一個願望":"點一個，或自己寫"}
            </div>
            <div data-wish-ideas style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14}}>
              {WISH_IDEAS.map(([icon,label])=>{const on=nWLabel===label;return <button key={label} className="btn" aria-pressed={on} onClick={()=>{setNWLabel(label);setNWEmoji(icon);}}
                style={{...bub(on?C.yellow:C.light,16),minHeight:48,padding:"6px 10px",display:"flex",alignItems:"center",gap:8,textAlign:"left",fontSize:12,lineHeight:1.35,fontWeight:900,color:C.brown,border:"2px solid "+(on?C.orange:"transparent")}}>
                <span aria-hidden="true" style={{fontSize:22}}>{icon}</span>{label}</button>;})}
            </div>
            <div style={{display:"flex",gap:8,marginBottom:10}}>
              <input value={nWEmoji} onChange={e=>setNWEmoji(e.target.value)} maxLength={2}
                style={{...bub(C.light,14),width:48,padding:"9px 6px",fontSize:22,textAlign:"center",border:"none"}}/>
              <input value={nWLabel} onChange={e=>setNWLabel(e.target.value)} placeholder={wish?"我想換成...":"寫下你想完成的願望"} maxLength={20}
                style={{...bub(C.light,14),flex:1,padding:"10px 11px",fontSize:13,fontWeight:900,color:C.brown,border:"none"}}/>
            </div>
            <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>
              {WISH_ICONS.map(icon=><button key={icon} className="btn" onClick={()=>setNWEmoji(icon)}
                aria-label={"圖案 "+icon} style={{...bub(nWEmoji===icon?C.yellow:C.light,999),width:44,height:44,padding:0,fontSize:21,border:"none"}}>{icon}</button>)}
            </div>
            <button className="btn" disabled={!nWLabel.trim()} onClick={()=>{
              const label=nWLabel.trim();
              if(!label)return;
              if(wish)requestChangePersonalWish(wish.id,label,nWEmoji);
              else createPersonalWish(label,nWEmoji);
              setNWLabel("");setNWEmoji("🌟");setModal("wishHouse");
            }} style={{...bub(nWLabel.trim()?C.orange:"#EEE8DA",999),width:"100%",minHeight:48,padding:"11px 0",fontSize:15,fontWeight:950,color:nWLabel.trim()?"#fff":C.soft,border:"none"}}>
              {wish?"送出換願望想法":"送出願望"}
            </button>
          </div>}
          <button className="btn" onClick={()=>setModal("wishHouse")}
            style={{...bub(C.light,999),width:"100%",padding:"11px 0",fontSize:12,fontWeight:950,color:C.soft,border:"none"}}>
            去願望屋看進度
          </button>
        </div>;})()}
      </Overlay>}

      {/* SHOP MODAL */}
      {modal==="shop"&&<Overlay onClose={()=>setModal(null)} wide contentStyle={{height:isCompact?"86vh":"min(88vh,820px)",maxHeight:isCompact?"86vh":"min(88vh,820px)",overflow:"hidden",padding:"18px 16px 20px"}}>
        <div data-shop-modal data-shop-shell data-shop-shell-kind={shopTab==="room"?"furniture":shopTab==="food"||shopTab==="toy"?"supply":"styling"} style={{display:"flex",flexDirection:"column",height:"100%",minHeight:0,paddingBottom:"env(safe-area-inset-bottom)"}}>
        <div data-shop-sticky-header style={{...bub(shopTab==="room"?"linear-gradient(180deg,#F3ECFF,#FFFDF8)":shopTab==="food"||shopTab==="toy"?"linear-gradient(180deg,#FFF3CF,#FFFDF3)":"linear-gradient(180deg,#FFEAF2,#F5F0FF)",22),
          position:"relative",overflow:"hidden",padding:"15px 14px 14px",marginBottom:12,border:"1px solid rgba(116,75,35,.10)"}}>
          <div style={{position:"absolute",left:0,right:0,top:0,height:18,
            background:shopTab==="room"?"repeating-linear-gradient(90deg,#BFA8F2 0 24px,#FFFFFF 24px 48px)":shopTab==="food"||shopTab==="toy"?"repeating-linear-gradient(90deg,#F5A623 0 24px,#FFFFFF 24px 48px)":"repeating-linear-gradient(90deg,#FF9FC0 0 24px,#FFFFFF 24px 48px)",opacity:.78}}/>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginTop:10}}>
            <div>
              <div style={{fontSize:20,fontWeight:950,color:C.brown,marginBottom:3}}>{shopTab==="room"?"🏠 家具小舖":shopTab==="food"||shopTab==="toy"?"🍎 補給屋":"✨ 造型屋"}</div>
              <div style={{fontSize:11,fontWeight:850,color:C.soft}}>{shopTab==="room"?"幫房間換個樣子！":shopTab==="food"||shopTab==="toy"?"今天要帶什麼回家？":"挑一套喜歡的造型！"}</div>
            </div>
            <div style={{...bub("rgba(255,255,255,.78)",999),padding:"7px 11px",fontSize:12,fontWeight:950,color:C.brown,border:"none",whiteSpace:"nowrap"}}>⭐ {points}</div>
          </div>
          <div style={{position:"absolute",right:18,bottom:10,fontSize:shopTab==="room"?24:26,opacity:.28,pointerEvents:"none"}}>
            {shopTab==="room"?"🪑":shopTab==="food"||shopTab==="toy"?"🧺":"🪞"}
          </div>
        </div>
        {false&&shopTab==="entrance"&&<div data-shop-entrance style={{position:"relative",display:"grid",gridTemplateColumns:isTablet?"1fr 1fr":"1fr",gap:12,flex:1,alignContent:"center",
          borderRadius:28,padding:isTablet?18:12,overflow:"hidden",
          background:"linear-gradient(180deg,#DFF4FF 0%,#FFF3C5 54%,#DDF4C8 100%)"}}>
          <div style={{position:"absolute",left:"6%",top:"12%",fontSize:34,opacity:.42,pointerEvents:"none"}}>☁️</div>
          <div style={{position:"absolute",right:"8%",top:"18%",fontSize:25,opacity:.42,pointerEvents:"none"}}>✨</div>
          <div style={{position:"absolute",left:"50%",bottom:-24,transform:"translateX(-50%)",width:"120%",height:96,borderRadius:"50% 50% 0 0",
            background:"rgba(130,200,120,.30)",pointerEvents:"none"}}/>
          {[
            {icon:"🐾",title:"寵物小舖",sub:"食物、玩具，照顧今天的小夥伴",tone:"linear-gradient(180deg,#FFF3C0 0%,#FFF8DC 45%,#DDF4C8 46%,#CBE9B4 100%)",roof:"#E98A72",door:"#B98555",fn:()=>setShopTab("food")},
            {icon:"👗",title:"造型屋",sub:"小主人衣服、寵物配件都在這裡",tone:"linear-gradient(180deg,#FFE0EC 0%,#FFF5FB 45%,#E8E2FF 46%,#D8CEF8 100%)",roof:"#B88BE8",door:"#A278C4",fn:()=>setShopTab("outfit")},
          ].map(s=><button key={s.title} className="btn" onClick={s.fn}
            style={{border:"none",borderRadius:28,background:s.tone,padding:isTablet?"24px 18px":"20px 16px",
              minHeight:isTablet?190:145,boxShadow:"0 8px 0 rgba(116,75,35,.10)",color:C.brown,textAlign:"center",
              display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,position:"relative",zIndex:2}}>
            <span style={{position:"absolute",left:"10%",right:"10%",top:isTablet?20:16,height:26,borderRadius:"18px 18px 8px 8px",
              background:s.roof,boxShadow:"0 4px 0 rgba(116,75,35,.14)",border:"2px solid rgba(255,255,255,.52)"}}/>
            <span style={{position:"absolute",left:"17%",right:"17%",bottom:16,height:isTablet?78:58,borderRadius:"18px 18px 10px 10px",
              background:"rgba(255,255,255,.42)",border:"2px solid rgba(116,75,35,.10)"}}/>
            <span style={{position:"absolute",left:"50%",bottom:16,transform:"translateX(-50%)",width:isTablet?38:30,height:isTablet?50:38,
              borderRadius:"14px 14px 8px 8px",background:s.door,border:"2px solid rgba(255,255,255,.45)"}}/>
            <span style={{position:"absolute",left:"24%",bottom:isTablet?52:42,width:22,height:20,borderRadius:8,
              background:"rgba(190,232,255,.72)",border:"2px solid rgba(116,75,35,.12)"}}/>
            <span style={{position:"absolute",right:"24%",bottom:isTablet?52:42,width:22,height:20,borderRadius:8,
              background:"rgba(190,232,255,.72)",border:"2px solid rgba(116,75,35,.12)"}}/>
            <span style={{fontSize:isTablet?50:42,filter:"drop-shadow(0 5px 0 rgba(116,75,35,.10))"}}>{s.icon}</span>
            <span style={{fontSize:17,fontWeight:950}}>{s.title}</span>
            <span style={{fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.55}}>{s.sub}</span>
          </button>)}
        </div>}
        {shopTab!=="entrance"&&<>
        <button className="btn" onClick={()=>setShopTab("entrance")}
          style={{...bub(C.light,999),alignSelf:"flex-start",padding:"6px 11px",fontSize:10,fontWeight:900,color:C.soft,border:"none",marginBottom:10,display:"none"}}>
          ← 回小商店街
        </button>
        {/* Updated by Claude on 2026/06/23
            Reason: Removed "🐾 寵物" (OUTFITS) and "👕 服飾" (KID_ITEMS) shop tabs per
            requirement #3 — clothing items are de-listed this round. Shop now only
            shows 食物/玩具/房間 (food/toy/room), which are unaffected and stay stable.
            shopTab state defaults to "food" already, so removing these two tab buttons
            is safe — there's no path that lands on "outfit"/"kid" anymore. [RESOLVED]
            The closet's old openShop(()=>setShopTab("kid")) call site is now dead code
            (ClosetPage/the closet modal no longer render any button that calls it) —
            both closet UIs were rebuilt this round into a "整套造型包準備中" placeholder
            (see ClosetPage above and the LITTLE OWNER CLOSET modal further below), so
            there's no longer a dead-end "go shop for clothes" path reachable from the
            closet at all. Codex follow-up: once the PNG whole-outfit wardrobe
            (item #2 in this update) is wired up, either repoint that button to the new
            wardrobe UI, or re-add a populated KID_ITEMS-equivalent for outfit purchases. */}
        <div data-shop-category-tabs style={{display:"flex",...bub(C.light,999),padding:4,gap:3,marginBottom:10,flexShrink:0}}>
          {(shopTab==="food"||shopTab==="toy"||shopTab==="room"
            ?[["food","🍎 食物"],["toy","🎮 玩具"],["room","🏠 房間"]]
            :[["outfit","👕 主人"],["pet","🐾 寵物"]]).map(([k,l])=>(
            <button key={k} className="btn" onClick={()=>{playTap();setShopTab(k);setTimeout(()=>{if(shopGridRef.current)shopGridRef.current.scrollTop=0;},0);}}
              style={{flex:1,padding:"7px 2px",borderRadius:999,fontSize:10,fontWeight:900,color:C.brown,
                background:shopTab===k?(k==="food"?C.explore:k==="toy"?C.care:k==="room"?C.info:C.yellow):"transparent",
                boxShadow:shopTab===k?"0 3px 0 rgba(0,0,0,.08)":"none",border:"none"}}>{l}</button>))}
        </div>
        {shopTab==="pet"&&(()=>{
          const item=OUTFITS.find(o=>o.id===previewAccessory);
          const slot=item&&(item.slot||item.anchorSlot||"hat");
          const isOwn=item&&owned.indexOf(item.id)>=0;
          const isEq=item&&equipped[slot]===item.id;
          const can=item&&points>=item.price&&!item.locked&&!item.pending&&isSellableCatalogItem(item);
          return <div data-character-preview-stage data-style-house-pet-preview style={{...bub("linear-gradient(180deg,#FFF9E8,#ECF8D7)",24),padding:isTablet?"16px 18px":"13px 14px",marginBottom:12,border:"none"}}>
            <div style={{height:isTablet?285:238,display:"flex",alignItems:"center",justifyContent:"center",
              borderRadius:22,background:"linear-gradient(180deg,#DFF4FF,#FFF7DE 62%,#DDF4C8 63%)",overflow:"hidden",marginBottom:10}}>
              <PetView petType={petType} level={lv.lv} hat={equipped.hat} neck={equipped.neck} back={equipped.back} body={equipped.body} floating={equipped.floating} acc={equipped.acc} growthStage={currentGrowth.stage}
                hunger={hunger} mood={mood} isNight={isNight} size={isTablet?1.18:1.02}/>
            </div>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
              <div>
                <div style={{fontSize:14,fontWeight:950,color:C.brown}}>🐾 寵物試穿鏡</div>
                <div style={{fontSize:10,fontWeight:850,color:C.soft,lineHeight:1.55}}>
                  {item?item.label:"點下方配件先選取；按按鈕後才會穿戴。"}
                </div>
              </div>
              {item&&(isOwn?
                <button className="btn" onClick={()=>equip(item)}
                  style={{...bub(isEq?C.light:C.yellow,999),border:"none",padding:"8px 14px",fontSize:11,fontWeight:950,color:isEq?C.soft:C.brown}}>
                  {isEq?"脫下":"穿上"}
                </button>
                :<button className="btn" disabled={!can} onClick={()=>buy(item)}
                  style={{...bub(can?C.orange:C.light,999),border:"none",padding:"8px 14px",fontSize:11,fontWeight:950,color:can?"#fff":C.soft,opacity:can?1:.6}}>
                  {item.price} ⭐ 帶回家
                </button>)}
            </div>
          </div>;
        })()}
        {shopTab==="outfit"&&(()=>{
          const gender=profile&&profile.gender==="boy"?"boy":"girl";
          const list=getSellableCatalog(gender==="boy"?OUTFIT_CLOTHES_BOY:OUTFIT_CLOTHES_GIRL);
          const item=list.find(o=>o.id===previewOutfit)||list.find(o=>o.id===equipped.outfit)||list[0];
          if(!item)return null;
          const isOwn=owned.indexOf(item.id)>=0;
          const isEq=equipped.outfit===item.id;
          const can=points>=item.price&&!item.locked&&!item.pending;
          return <div data-character-preview-stage data-style-house-preview style={{...bub("linear-gradient(180deg,#FFF7F9,#FFF9E8)",24),padding:isTablet?"16px 18px":"13px 14px",marginBottom:12,border:"none"}}>
            <div style={{height:isTablet?255:210,display:"flex",alignItems:"flex-end",justifyContent:"center",
              borderRadius:22,background:"linear-gradient(180deg,#DDF4FF,#FFF7DE 62%,#E4C494 63%)",overflow:"hidden",marginBottom:10,paddingBottom:4}}>
              <ActiveKid gender={gender} outfitId={item.id} size={isTablet?1.48:1.22}/>
            </div>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
              <div>
                <div style={{fontSize:14,fontWeight:950,color:C.brown,marginBottom:3}}>{item.label}</div>
                <div style={{fontSize:10,fontWeight:850,color:C.soft,lineHeight:1.55}}>
                  {isEq?"現在穿著中":isOwn?"已在衣櫃，可以直接穿上":"先試穿，再決定是否帶回家。"}
                </div>
              </div>
              <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                {isOwn?<button className="btn" disabled={isEq} onClick={()=>equip(item)}
                  style={{...bub(isEq?C.orange:C.yellow,999),border:"none",padding:"8px 13px",fontSize:11,fontWeight:950,color:isEq?"#fff":C.brown,opacity:isEq?0.9:1}}>
                  {isEq?"✓ 穿著中":"穿上"}
                </button>:<button className="btn" disabled={!can} onClick={()=>buy(item)}
                  style={{...bub(can?C.orange:C.light,999),border:"none",padding:"8px 13px",fontSize:11,fontWeight:950,color:can?"#fff":C.soft,opacity:can?1:.6}}>
                  {item.price} ⭐ 帶回家
                </button>}
                <span style={{...bub("rgba(255,255,255,.65)",999),border:"none",padding:"8px 11px",fontSize:10,fontWeight:900,color:C.soft}}>⭐ {points}</span>
              </div>
            </div>
          </div>;
        })()}
        {shopTab==="kid"&&<div style={{display:"flex",gap:6,overflowX:"auto",padding:"1px 1px 9px",marginTop:-5}}>
          {["全部","日常","學院風","公園風","睡衣風"].map(t=><button key={t} className="btn" onClick={()=>setKidShopTheme(t)}
            style={{...bub(kidShopTheme===t?C.yellow:C.light,999),padding:"6px 12px",minWidth:"max-content",fontSize:10,fontWeight:900,
              color:C.brown,border:"none",outline:kidShopTheme===t?"2px solid "+C.butter:"none"}}>{t}</button>)}
        </div>}
        <div ref={shopGridRef} data-shop-product-grid style={{display:"grid",gridTemplateColumns:shopTab==="pet"?"repeat(3,1fr)":isTablet?"repeat(3,1fr)":"1fr 1fr",gap:10,overflowY:"auto",flex:1,minHeight:0,alignContent:"start",padding:"2px 2px 8px",WebkitOverflowScrolling:"touch"}}>
          {(shopTab==="food"?FOODS:shopTab==="toy"?TOYS:shopTab==="pet"?OUTFITS:shopTab==="outfit"?(profile&&profile.gender==="boy"?OUTFIT_CLOTHES_BOY:OUTFIT_CLOTHES_GIRL):shopTab==="kid"?KID_ITEMS:ROOMITEMS.filter(i=>i.asset))
            .filter(item=>{
              if(shopTab==="food"||shopTab==="toy")return !item.hidden;
              return isSellableCatalogItem(item);
            })
            .filter(item=>shopTab!=="kid"||kidShopTheme==="全部"||item.theme===kidShopTheme).map(item=>{
            const isOwn=owned.indexOf(item.id)>=0;
            const isEq=equipped[item.slot||item.type]===item.id;
            const slotInfo=ROOM_SLOTS.find(s=>s.id===item.slot);
            const qty=backpack[item.id]||0,can=points>=item.price&&!item.locked&&!item.pending;
            return(
              <div key={item.id} data-shop-item={item.id} onClick={()=>{
                if(shopTab==="pet"||shopTab==="outfit")playTap();
                if(shopTab==="pet")setPreviewAccessory(item.id);
                if(shopTab==="outfit")setPreviewOutfit(item.id);
              }}
                style={{...cardS(isEq?C.yellow:isOwn?C.light:C.card),
                padding:shopTab==="pet"?"9px 6px":shopTab==="outfit"?"10px 8px":"13px 10px",textAlign:"center",cursor:(shopTab==="pet"||shopTab==="outfit")?"pointer":"default"}}>
                {shopTab==="kid"?<KidItemIcon item={item} size={50}/>:shopTab==="pet"?
                  <div style={{height:isTablet?70:58,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:4}}>
                    <PetAccessoryArt item={item} size={isTablet?64:54}/>
                  </div>
                  :shopTab==="outfit"?
                  (()=>{const og=profile&&profile.gender==="boy"?"owner_boy":"owner_girl";
                    const art=IMG[og+"_"+item.id];
                    return art?<img src={art} onError={handleImgError} alt={item.label} draggable={false} style={{width:"100%",height:isTablet?110:96,objectFit:"contain",marginBottom:5}}/>
                      :<div style={{width:"100%",height:isTablet?110:96,background:"linear-gradient(135deg,#F3ECE2,#E9DECF)",borderRadius:8,
                        display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:2,marginBottom:5}}>
                        <span style={{fontSize:22,opacity:.55}}>👚</span>
                        <span style={{fontSize:8,fontWeight:800,color:"#A8957C"}}>尚未上架</span>
                      </div>;})()
                  :shopTab==="room"&&item.asset
                    ?<div style={{height:66,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:5}}>
                      <RoomItemArt item={item} thumb size={64}/>
                    </div>
                    :<div style={{fontSize:32,marginBottom:5}}>{item.emoji}</div>}
                <div style={{fontWeight:900,fontSize:12,color:C.brown,marginBottom:3}}>{item.label}</div>
                {shopTab==="kid"&&item.theme&&<div style={{...bub(item.theme==="學院風"?"#EEE3D2":item.theme==="公園風"?"#DDF3D4":item.theme==="睡衣風"?"#E6E2FF":C.light,999),
                  padding:"2px 8px",fontSize:9,fontWeight:900,color:C.soft,display:"inline-block",marginBottom:5,border:"none"}}>{item.theme}</div>}
                {/* 房間裝飾顯示位置 */}
                {shopTab==="room"&&item.type==="dc"&&slotInfo&&
                  <div style={{...bub(C.peach,999),padding:"2px 8px",fontSize:9,fontWeight:900,
                    color:C.brown,display:"inline-block",marginBottom:5,border:"none"}}>
                    📍{slotInfo.label}
                  </div>}
                {shopTab==="toy"&&<div style={{fontSize:10,color:"#9060d0",fontWeight:900,marginBottom:5}}>心情+{item.joy}</div>}
                {shopTab==="food"?<>
                  {qty>0&&<div style={{fontSize:10,color:C.soft,fontWeight:800,marginBottom:4}}>背包 x{qty}</div>}
                  <FoodEffectInfo item={item} center/>
                  <button className="btn" onClick={()=>buy(item)}
                    style={{...bub(can?C.orange:C.light),borderRadius:999,padding:"5px 14px",
                      fontSize:11,fontWeight:900,color:can?"#fff":C.soft,opacity:can?1:.6,border:"none",marginTop:5}}>{item.price}⭐ 購買</button>
                </>:shopTab==="toy"?
                  <button className="btn" onClick={()=>isOwn?playToy(item):buy(item)}
                    style={{...bub(isOwn?"#D4B0FF":can?C.orange:C.light),borderRadius:999,
                      padding:"5px 14px",fontSize:11,fontWeight:900,color:isOwn||can?"#fff":C.soft,
                      opacity:isOwn||can?1:.6,border:"none"}}>
                    {isOwn?"▶ 一起玩":item.price+"⭐"}</button>
                :isOwn?
                  <button className="btn" onClick={()=>equip(item)}
                    style={{...bub(isEq?C.orange:C.light),borderRadius:999,padding:"5px 14px",
                      fontSize:11,fontWeight:900,color:isEq?"#fff":C.soft,border:"none"}}>
                    {shopTab==="kid"?(isEq?"✓ 穿著中":"試穿"):shopTab==="outfit"?(isEq?"✓ 穿著中":"穿上"):shopTab==="pet"?(isEq?"脫下":"穿上"):(isEq?"✓ 放置中":"放進房間")}</button>
                :
                  <button className="btn" data-shop-buy-item={item.id} onClick={(e)=>{e.stopPropagation();if(!item.locked&&!item.pending)buy(item);}}
                    style={{...bub(can?C.orange:C.light),borderRadius:999,padding:"5px 14px",
                      fontSize:11,fontWeight:900,color:can&&!item.locked?"#fff":C.soft,opacity:can&&!item.locked?1:.6,border:"none"}}>
                    {item.locked||item.pending?"即將上架":item.price+" ⭐ 帶回家"}</button>}
              </div>);})}
        </div>
        {shopTab==="room"&&<div style={{fontSize:10,color:C.soft,fontWeight:800,
          textAlign:"center",marginTop:10}}>
          買了後去房間頁面點裝飾放進去，點已放置的可以移除 🏠
        </div>}
        </>}
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,
            fontSize:13,fontWeight:900,color:C.soft,marginTop:14,border:"none"}}>離開商店</button>
        </div>
      </Overlay>}

      {/* BACKPACK */}
      {modal==="pack"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:19,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:12}}>🎒 我的背包</div>
        {FOODS.filter(f=>(backpack[f.id]||0)>0).length>0&&<>
          <div style={{fontSize:11,color:C.soft,fontWeight:900,marginBottom:8}}>🍎 食物</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
            {FOODS.filter(f=>(backpack[f.id]||0)>0).map(f=>(
              <div key={f.id} style={{...bub(C.light,16),padding:"10px 6px",textAlign:"center",border:"none"}}>
                <div style={{fontSize:26}}>{f.emoji}</div>
                <div style={{fontSize:10,fontWeight:900,color:C.brown}}>{f.label}</div>
                <FoodEffectInfo item={f} center/>
                <div style={{fontSize:10,color:C.soft,fontWeight:800}}>x{backpack[f.id]}</div>
              </div>))}
          </div>
        </>}
        {TOYS.filter(t=>owned.indexOf(t.id)>=0).length>0&&<>
          <div style={{fontSize:11,color:C.soft,fontWeight:900,marginBottom:8}}>🧸 玩具</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
            {TOYS.filter(t=>owned.indexOf(t.id)>=0).map(t=><button key={t.id} className="btn" onClick={()=>playToy(t)}
              style={{...bub(C.light,16),padding:"10px 6px",textAlign:"center",border:"none"}}>
              <div style={{fontSize:24}}>{t.emoji}</div>
              <div style={{fontSize:10,fontWeight:900,color:C.brown}}>{t.label}</div>
            </button>)}
          </div>
        </>}
        {FOODS.filter(f=>(backpack[f.id]||0)>0).length===0
          &&TOYS.filter(t=>owned.indexOf(t.id)>=0).length===0&&
          <div style={{textAlign:"center",color:"#c0a080",fontWeight:800,fontSize:13,padding:16}}>背包是空的！去商店逛逛吧</div>}
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>關閉</button>
      </Overlay>}

      {/* LITTLE OWNER CLOSET */}
      {/* Updated by Claude on 2026/06/23
          Reason: Same rebuild as ClosetPage above (requirement #2, 紙娃娃式整套預覽)
          applied to this second closet entry point (opened as a modal from elsewhere,
          e.g. the room's "換裝" button) so both access points stay consistent. The
          large preview pane is unchanged (ActiveKid → real PNG owner automatically);
          the per-slot tab+grid picker is replaced with the same "整套造型包準備中"
          placeholder since KID_ITEMS is empty this round. closetTab/setClosetTab/
          equipped/setEquipped/owned/equip are all still in scope and untouched —
          only the rendered JSX below changed, so re-wiring real outfit packs later
          is a small, localized diff. */}
      {modal==="closet"&&<Overlay onClose={()=>setModal(null)} wide={isTablet}>
        {(()=>{
          const dressed=!!equipped.outfit;
          const playerGender=profile.gender||"girl";
          const closetOutfits=(playerGender==="boy"?OUTFIT_CLOTHES_BOY:OUTFIT_CLOTHES_GIRL)
            .filter(o=>owned.indexOf(o.id)>=0);
          const OutfitThumb=({outfit,height})=>{
            const art=IMG["owner_"+playerGender+"_"+outfit.id];
            return art?<img src={art} onError={handleImgError} alt={outfit.label} draggable={false}
                style={{width:"100%",height,objectFit:"contain",userSelect:"none",pointerEvents:"none"}}/>
              :<div style={{height,borderRadius:12,background:"linear-gradient(135deg,#F3ECE2,#E9DECF)",
                display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,opacity:.65}}>👚</div>;
          };
          return <>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
              <div>
                <div style={{fontSize:20,fontWeight:900,color:C.brown}}>🪞 {profile.kidName}的衣櫃</div>
                <div style={{fontSize:10,color:C.soft,fontWeight:800,marginTop:2}}>挑一套今天最喜歡的造型</div>
              </div>
              <div style={{...bub(C.yellow,999),padding:"6px 11px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>⭐ {points}</div>
            </div>

            <div style={{display:"grid",gridTemplateColumns:isTablet?"minmax(250px,.9fr) minmax(310px,1.1fr)":"1fr",gap:14,marginTop:13}}>
              <div style={{...cardS("linear-gradient(180deg,#DDF4FF 0%,#FFF7DE 63%,#E6C89D 64%,#D9B785 100%)"),
                height:isTablet?360:285,position:"relative",display:"flex",alignItems:"flex-end",justifyContent:"center",overflow:"hidden",paddingBottom:5}}>
                <div style={{position:"absolute",top:14,left:15,fontSize:25}}>🪟</div>
                <div style={{position:"absolute",top:17,right:15,fontSize:22}}>🌿</div>
                <div style={{position:"absolute",bottom:21,left:"14%",width:"72%",height:16,borderRadius:"50%",background:"rgba(91,61,34,.13)",filter:"blur(2px)"}}/>
                <div style={{position:"absolute",top:12,left:"50%",transform:"translateX(-50%)",...bub("rgba(255,255,255,.78)",999),
                  border:"none",padding:"5px 11px",fontSize:10,fontWeight:900,color:C.brown,whiteSpace:"nowrap"}}>
                  {dressed?"✨ 今日穿搭":"🌱 基本造型"}
                </div>
                <div style={{animation:"float 3.2s ease-in-out infinite",position:"relative",zIndex:2}}>
                  <ActiveKid gender={profile.gender||"girl"} outfitId={equipped.outfit} size={isTablet?1.82:1.55}/>
                </div>
              </div>

              <div style={{display:"flex",flexDirection:"column",minWidth:0}}>
                <div style={{...cardS(C.card),flex:1,padding:isTablet?15:12,minHeight:isTablet?226:190}}>
                  <div style={{fontSize:12,fontWeight:900,color:C.soft,marginBottom:9}}>👕 衣櫃收藏</div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:8,maxHeight:isTablet?280:220,overflowY:"auto",paddingRight:2}}>
                    {closetOutfits.length===0&&<div style={{gridColumn:"1 / -1",textAlign:"center",fontSize:12,fontWeight:900,color:C.soft,padding:"18px 6px"}}>還沒有衣櫃收藏。</div>}
                    {closetOutfits.map(o=>{
                      const ownedOutfit=owned.indexOf(o.id)>=0;
                      const eq=equipped.outfit===o.id;
                      return <button key={o.id} className="btn"
                        onClick={()=>setEquipped(e=>({...e,outfit:eq?undefined:o.id}))}
                        style={{...bub(eq?C.yellow:C.light,16),padding:"9px 7px",textAlign:"center",
                          border:"2px solid "+(eq?C.orange:"rgba(116,75,35,.10)"),opacity:1}}>
                        <OutfitThumb outfit={o} height={74}/>
                        <div style={{fontSize:9,fontWeight:900,color:C.brown,marginTop:3}}>{o.label}</div>
                        <div style={{fontSize:8,fontWeight:900,color:eq?"#2a8a2a":C.soft,marginTop:2}}>
                          {eq?"✓ 穿著中":"穿上"}
                        </div>
                      </button>;
                    })}
                  </div>
                </div>
                <div style={{marginTop:14}}>
                  <button className="btn" onClick={()=>setModal(null)}
                    style={{...bub(C.green),width:"100%",padding:"11px 0",borderRadius:999,fontSize:12,fontWeight:900,color:C.brown,border:"none"}}>回房間</button>
                </div>
              </div>
            </div>
          </>;
        })()}
      </Overlay>}

      {/* MOOD CALENDAR */}
      {modal==="calendar"&&<Overlay onClose={()=>setModal(null)}>
        {(()=>{
          const y=calMonth.getFullYear(),m=calMonth.getMonth();
          const first=new Date(y,m,1).getDay(),count=new Date(y,m+1,0).getDate();
          const cells=[...Array(first).fill(null),...Array.from({length:count},(_,i)=>i+1)];
          const moodEmoji=["😭","😢","😠","😌","🙂","😄","🥰"];
          const moodBg=["#DDEBFF","#E7EEFF","#FFE0D2","#E2F3E2","#FFF2BF","#FFE48A","#FFDDEB"];
          return <>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
              <button className="btn" onClick={()=>setCalMonth(new Date(y,m-1,1))} style={{...bub(C.light),width:38,height:38,borderRadius:999,fontSize:18,color:C.brown,border:"none"}}>‹</button>
              <div style={{textAlign:"center"}}><div style={{fontSize:19,fontWeight:900,color:C.brown}}>🗓️ {y}年 {m+1}月</div>
                <div style={{fontSize:10,fontWeight:800,color:C.soft}}>每天的心情，都值得被好好收藏</div></div>
              <button className="btn" onClick={()=>setCalMonth(new Date(y,m+1,1))} style={{...bub(C.light),width:38,height:38,borderRadius:999,fontSize:18,color:C.brown,border:"none"}}>›</button>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:5,marginBottom:5}}>
              {["日","一","二","三","四","五","六"].map(d=><div key={d} style={{fontSize:10,fontWeight:900,color:C.soft,textAlign:"center",padding:4}}>{d}</div>)}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:5}}>
              {cells.map((d,i)=>{
                if(!d)return <div key={"e"+i}/>;
                const dt=new Date(y,m,d),dateStr=dt.toLocaleDateString("zh-TW");
                const entry=diary.find(x=>x.date===dateStr),future=dt>new Date(new Date().setHours(23,59,59,999));
                const mi=entry?Math.max(0,Math.min(6,entry.mood)):null;
                return <button key={dateStr} className="btn" disabled={future} onClick={()=>{
                  if(future)return;setDiaryDate(dateStr);setDMood(entry?entry.mood:3);setDText(entry?entry.text||"":"");setDSaved(!!entry);setModal("diary");
                }} style={{aspectRatio:"1",borderRadius:15,border:dateStr===today?"3px solid "+C.orange:"2px solid rgba(255,255,255,.8)",
                  background:entry?moodBg[mi]:future?"#F5F1E8":C.light,opacity:future?0.38:1,
                  display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",boxShadow:entry?"0 3px 0 rgba(100,70,30,.10)":"none"}}>
                  <span style={{fontSize:9,fontWeight:900,color:C.soft}}>{d}</span>
                  <span style={{fontSize:isTablet?23:19,lineHeight:1.1}}>{entry?moodEmoji[mi]:"·"}</span>
                  {entry&&entry.text&&<span style={{fontSize:7}}>📖</span>}
                </button>;
              })}
            </div>
            <div style={{...bub(C.light,16),padding:"9px 12px",marginTop:12,fontSize:10,fontWeight:800,color:C.soft,textAlign:"center",border:"none"}}>
              已收藏 {diary.filter(x=>{const d=new Date(x.date);return d.getFullYear()===y&&d.getMonth()===m;}).length} 天心情 · 點日期查看小日記
            </div>
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,marginTop:12,border:"none"}}>關閉</button>
          </>;
        })()}
      </Overlay>}

      {/* DIARY */}
      {modal==="diary"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:19,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:4}}>📔 這天的心情</div>
        <div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:14}}>{diaryDate}</div>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:10,gap:3}}>
          {["😭","😢","😠","😌","🙂","😄","🥰"].map((e,i)=>(
            <button key={i} className="btn" onClick={()=>!dSaved&&setDMood(i)}
              style={{fontSize:isTablet?28:22,padding:6,borderRadius:14,
                background:dMood===i?C.yellow:"transparent",border:"none",
                transform:dMood===i?"scale(1.18)":"scale(1)"}}>{e}</button>))}
        </div>
        <div style={{textAlign:"center",fontSize:13,color:C.brown,fontWeight:900,marginBottom:12}}>
          {["很傷心","難過","生氣","平靜","還不錯","快樂！","幸福！"][dMood]}
        </div>
        <textarea disabled={dSaved} value={dText} onChange={e=>setDText(e.target.value)}
          placeholder="今天發生了什麼事？想說什麼都可以寫…" maxLength={200}
          style={{width:"100%",minHeight:80,...bub(C.light,16),padding:"10px 12px",
            fontSize:12,fontWeight:700,color:C.brown,resize:"none",opacity:dSaved?0.75:1,border:"none"}}/>
        {dSaved&&<div style={{...bub(C.yellow,18),padding:"10px 14px",marginTop:10,border:"none"}}>
          <div style={{fontSize:10,color:C.soft,fontWeight:900,marginBottom:3}}>🐾 {profile.petName} 說：</div>
          <div style={{fontSize:12,fontWeight:800,color:C.brown}}>
            {(diary.find(d=>d.date===diaryDate)||{}).reply}
          </div>
        </div>}
        {!dSaved
          ?<button className="btn" onClick={()=>{
            const moodKeys=["sad","sad","angry","tired","happy","happy","excited"];
            const list=EMOTION_REPLIES[moodKeys[dMood]]||EMOTION_REPLIES.happy;
            const reply=profile.petName+"說：「"+list[Math.floor(Math.random()*list.length)]+"」";
            const e={date:diaryDate,mood:dMood,text:dText.trim(),reply};
            setDiary(d=>[...d.filter(x=>x.date!==diaryDate),e]);setDSaved(true);
          }} style={{...bub(C.orange),width:"100%",padding:"13px 0",borderRadius:999,
            fontSize:14,fontWeight:900,color:"#fff",marginTop:12,border:"none",
            boxShadow:"0 5px 0 rgba(180,80,0,.2)"}}>儲存今天的心情 💛</button>
          :<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginTop:12}}>
            <button className="btn" onClick={()=>setDSaved(false)} style={{...bub(C.yellow),padding:"11px 0",borderRadius:999,fontSize:12,fontWeight:900,color:C.brown,border:"none"}}>✏️ 修改</button>
            <button className="btn" onClick={()=>setModal("calendar")} style={{...bub(C.light),padding:"11px 0",borderRadius:999,fontSize:12,fontWeight:900,color:C.soft,border:"none"}}>回到月曆</button>
          </div>}
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"11px 0",borderRadius:999,fontSize:12,fontWeight:900,color:C.soft,marginTop:8,border:"none"}}>關閉</button>
      </Overlay>}

      {modal&&modal.startsWith("eventIntro-")&&(()=>{
        const ev=OFFICIAL_EVENTS.find(e=>e.id===modal.replace("eventIntro-",""));
        if(!ev)return null;
        return <Overlay onClose={()=>{localStorage.setItem(playerStorageKey("officialEventSeen_"+ev.id),"true");setModal(null);}}>
          <div style={{textAlign:"center",padding:"6px 0"}}>
            <div style={{fontSize:52,marginBottom:8}}>🌞</div>
            <div style={{fontSize:22,fontWeight:900,color:C.brown,marginBottom:8}}>暑假開始啦！</div>
            <div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.8,marginBottom:12}}>
              歡迎來到今年的暑期挑戰！<br/>今年一起完成：
            </div>
            <div style={{...bub(C.light,18),padding:"12px 14px",fontSize:13,fontWeight:900,color:C.brown,lineHeight:1.9,border:"none",marginBottom:12}}>
              📚 閱讀 20 本<br/>⚽ 運動 20 次
            </div>
            <div style={{fontSize:13,fontWeight:900,color:C.brown,marginBottom:14}}>完成後可獲得：🍎 ×20</div>
            <button className="btn" onClick={()=>{
              localStorage.setItem(playerStorageKey("officialEventSeen_"+ev.id),"true");
              setModal("events");
            }} style={{...bub(C.orange,999),width:"100%",padding:"13px 0",fontSize:14,fontWeight:900,color:"#fff",border:"none"}}>
              開始挑戰
            </button>
          </div>
        </Overlay>;
      })()}

      {modal&&modal.startsWith("eventComplete-")&&(()=>{
        const ev=OFFICIAL_EVENTS.find(e=>e.id===modal.replace("eventComplete-",""));
        if(!ev)return null;
        return <Overlay onClose={()=>setModal(null)}>
          <div style={{textAlign:"center",padding:"8px 0"}}>
            <div style={{fontSize:48,marginBottom:8,animation:"bIn .4s"}}>🎉🎉🎉</div>
            <div style={{fontSize:22,fontWeight:900,color:C.brown,marginBottom:8}}>暑期挑戰完成！</div>
            <div style={{fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.8,marginBottom:12}}>
              你和寵物一起完成了今年的暑假挑戰！
            </div>
            <div style={{...bub(C.yellow,18),padding:"12px 14px",fontSize:15,fontWeight:900,color:C.brown,border:"none",marginBottom:14}}>
              {ev.reward.emoji} ×{ev.reward.qty} 已獲得
            </div>
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.orange,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:"#fff",border:"none"}}>太棒了！</button>
          </div>
        </Overlay>;
      })()}

      {modal==="events"&&<Overlay onClose={()=>setModal(null)} wide>
        <div style={{fontSize:20,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>🎉 活動挑戰</div>
        <div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:14}}>官方活動 · 不影響今日任務主流程</div>
        {getCurrentOrPreviewOfficialEvents().map(ev=>{
          const ep=ensureEventProgress(officialEventProgress,ev);
          const allDone=ev.missions.every(m=>(ep[m.id]&&ep[m.id].count||0)>=m.target);
          return <div key={ev.id} style={{...bub(C.light,22),padding:14,border:"none",marginBottom:12}}>
            <div style={{fontSize:18,fontWeight:900,color:C.brown,marginBottom:3}}>{ev.title}</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,marginBottom:10}}>期間：{ev.startDate.slice(5).replace("-","/")}～{ev.endDate.slice(5).replace("-","/")}</div>
            <div style={{...bub(C.yellow,16),padding:"9px 11px",fontSize:12,fontWeight:900,color:C.brown,marginBottom:12,border:"none"}}>
              🏅 完成全部挑戰　獎勵：{ev.reward.emoji} ×{ev.reward.qty}
            </div>
            {ev.missions.map(m=>{
              const p=ep[m.id]||{count:0,pending:false};
              const count=Math.min(p.count||0,m.target),done=count>=m.target;
              const pct=Math.min(100,count/m.target*100);
              return <div key={m.id} style={{...bub(done?C.green:p.pending?C.yellow:C.card,18),padding:"12px 13px",marginBottom:10,border:"none"}}>
                <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:7}}>
                  <span style={{fontSize:26}}>{m.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{fontSize:14,fontWeight:900,color:C.brown}}>{m.title}</div>
                    <div style={{fontSize:10,fontWeight:800,color:C.soft}}>目標：{m.target} {m.unit}　進度：{count} / {m.target}</div>
                  </div>
                  <span style={{fontSize:10,fontWeight:900,color:done?"#2a8a2a":p.pending?C.brown:C.soft}}>
                    {done?"已達成":p.pending?"等待家長確認":"可完成"}
                  </span>
                </div>
                <div style={{height:10,background:"rgba(0,0,0,.07)",borderRadius:99,overflow:"hidden",marginBottom:9}}>
                  <div style={{width:pct+"%",height:"100%",borderRadius:99,background:"linear-gradient(90deg,"+C.butter+","+C.orange+")"}}/>
                </div>
                {!done&&<button className="btn" disabled={p.pending} onClick={()=>{
                  setOfficialEventProgress(all=>{
                    const current={...(all[ev.id]||{})};
                    const old=current[m.id]||{count:0,pending:false};
                    current[m.id]={...old,pending:true};
                    return {...all,[ev.id]:current};
                  });
                  trackSafe("official_event_submit",{eventId:ev.id,missionId:m.id});
                  toast2("已送出，等待家長確認 💛");
                }} style={{...bub(p.pending?C.light:C.orange,999),width:"100%",padding:"9px 0",fontSize:12,fontWeight:900,
                  color:p.pending?C.soft:"#fff",border:"none",opacity:p.pending?0.75:1}}>
                  {p.pending?"等待家長確認":"✅ 我今天完成了"}
                </button>}
              </div>;
            })}
            {allDone&&<button className="btn" onClick={()=>{
              if(ep.rewardClaimed){toast2("獎勵已領取囉！");return;}
              setBackpack(b=>({...b,[ev.reward.foodId]:(b[ev.reward.foodId]||0)+ev.reward.qty}));
              setOfficialEventProgress(all=>({...all,[ev.id]:{...ep,rewardClaimed:true}}));
              toast2("暑期任務完成！獲得 "+ev.reward.emoji+" ×"+ev.reward.qty+" 🎉","#88cc88");
            }} style={{...bub(ep.rewardClaimed?C.light:C.green,999),width:"100%",padding:"10px 0",fontSize:12,fontWeight:900,color:C.brown,border:"none"}}>
              {ep.rewardClaimed?"獎勵已領取 ✓":"領取完成獎勵"}
            </button>}
          </div>;
        })}
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,marginTop:4,border:"none"}}>關閉</button>
      </Overlay>}

      {modal==="life"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:20,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>🌳 我的生活</div>
        <div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:14}}>把每天的小心情和小願望收好</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr",gap:10}}>
          <button className="btn" onClick={()=>{setModal("calendar");showJit("diary");}}
            style={{...cardS("#FFE6F0"),padding:"15px 14px",textAlign:"left",border:"none"}}>
            <div style={{fontSize:27,marginBottom:5}}>📖</div>
            <div style={{fontSize:15,fontWeight:900,color:C.brown}}>心情日記</div>
            <div style={{fontSize:11,fontWeight:800,color:C.soft,marginTop:3}}>用月曆收藏每天的心情</div>
          </button>
          <button className="btn" onClick={()=>setModal("wishHouse")}
            style={{...cardS("#F8F0FF"),padding:"15px 14px",textAlign:"left",border:"none"}}>
            <div style={{fontSize:27,marginBottom:5}}>⭐</div>
            <div style={{fontSize:15,fontWeight:900,color:C.brown}}>願望屋</div>
            <div style={{fontSize:11,fontWeight:800,color:C.soft,marginTop:3}}>{activeWish?activeWish.label:"看願望進度"}</div>
          </button>
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,marginTop:12,border:"none"}}>關閉</button>
      </Overlay>}

      {modal==="petAccessoryInfo"&&<Overlay onClose={()=>setModal(null)}>
        {(()=>{const accessoryIds=["summer_straw_hat","flower_crown","blue_bow_collar","red_bow_collar","founder_crown",NEW_YEAR_HAT_ID,FOREST_BALLOON_ID];
          const items=getOwnedCollection(OUTFITS.filter(o=>accessoryIds.includes(o.id)),owned);
          const selectedItem=items.find(o=>equipped[o.slot||o.anchorSlot||"hat"]===o.id)||items[0];
          const selectedSlot=selectedItem&&(selectedItem.slot||selectedItem.anchorSlot||"hat");
          const selectedEquipped=selectedItem&&equipped[selectedSlot]===selectedItem.id;
          return <>
            <div style={{fontSize:20,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:6}}>🐾 寵物配件</div>
            <div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",lineHeight:1.6,marginBottom:12}}>
              幫 {profile.petName} 選一個今天的小配件。
            </div>
            <div data-pet-accessory-large-preview style={{...cardS("linear-gradient(180deg,#FFF9E8,#F0FFF0)"),height:isTablet?250:205,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10}}>
              <PetView petType={petType} level={lv.lv} hunger={hunger} mood={mood} isNight={isNight} sleeping={neglect.sleeping} growthStage={currentGrowth.stage}
                hat={equipped.hat} neck={equipped.neck} back={equipped.back} body={equipped.body} floating={equipped.floating} acc={equipped.acc} size={isTablet?1.05:.92}/>
            </div>
            {selectedItem&&<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:12,flexWrap:"wrap"}}>
              <div>
                <div style={{fontSize:13,fontWeight:950,color:C.brown}}>{selectedItem.label}</div>
                <div style={{fontSize:10,fontWeight:850,color:C.soft}}>已擁有・點配件卡片可直接穿戴 / 取下</div>
              </div>
            </div>}
            {items.length===0
              ?<div style={{...bub(C.light,18),padding:"14px",fontSize:12,fontWeight:800,color:C.soft,lineHeight:1.7,textAlign:"center",border:"none",marginBottom:12}}>
                還沒有寵物配件，可以到商店看看。
              </div>
              :<div style={{display:"grid",gridTemplateColumns:isTablet?"repeat(3,1fr)":"1fr 1fr",gap:9,marginBottom:12}}>
                {items.map(item=>{
                  const slot=item.slot||item.anchorSlot||"hat";
                  const isEq=equipped[slot]===item.id;
                  return <button key={item.id} className="btn" data-pet-accessory-one-tap-toggle onClick={()=>{playTap();equip(item);}}
                    style={{...bub(isEq?C.yellow:C.light,16),padding:"10px 8px",textAlign:"center",
                      border:"2px solid "+(isEq?C.orange:"rgba(116,75,35,.10)")}}>
                    <div style={{height:54,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:4}}>
                      <PetAccessoryArt item={item} size={52}/>
                    </div>
                    <div style={{fontSize:10,fontWeight:900,color:C.brown,lineHeight:1.25}}>{item.label}</div>
                    <div style={{fontSize:9,fontWeight:900,color:isEq?"#2a8a2a":C.soft,marginTop:3}}>
                      {isEq?"✓ 穿戴中":"已擁有"}
                    </div>
                  </button>;
                })}
              </div>}
            {isNight&&<div style={{...bub("#FFF8E8",14),padding:"8px 10px",fontSize:10,fontWeight:800,color:C.soft,textAlign:"center",border:"none",marginBottom:10}}>
              晚上寵物睡覺時，配件會暫時收起來。
            </div>}
            <button className="btn" onClick={()=>setModal(null)}
              style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>回房間</button>
          </>;
        })()}
      </Overlay>}

      {modal==="wish"&&<Overlay onClose={()=>setModal(null)}>
        <div data-legacy-wish-redirect style={{textAlign:"center"}}>
          <div style={{fontSize:38,marginBottom:8}}>🌟</div>
          <div style={{fontSize:19,fontWeight:950,color:C.brown,marginBottom:6}}>願望已搬家</div>
          <div style={{fontSize:12,fontWeight:850,color:C.soft,lineHeight:1.7,marginBottom:14}}>
            寫願望在房間，存星星和看進度在願望屋。
          </div>
          <button className="btn" onClick={()=>setModal("roomWish")}
            style={{...bub(C.orange,999),width:"100%",padding:"11px 0",fontSize:13,fontWeight:950,color:"#fff",border:"none",marginBottom:8}}>去房間許願</button>
          <button className="btn" onClick={()=>setModal("wishHouse")}
            style={{...bub(C.light,999),width:"100%",padding:"11px 0",fontSize:12,fontWeight:950,color:C.soft,border:"none"}}>去願望屋</button>
        </div>
      </Overlay>}

      {helpTopic&&<Overlay onClose={()=>{setHelpTopic(null);setHelpTopicForce(false);}}>
        {helpTopic==="index"
          ?<>
            <div style={{fontSize:19,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:5}}>📖 教學小幫手</div>
            <div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:14}}>想複習哪個功能？</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {Object.keys(JIT_TUTORIALS).map(k=>{
                const h=JIT_TUTORIALS[k];
                return <button key={k} className="btn" onClick={()=>showJit(k,true)}
                  style={{...bub(C.light,18),padding:"12px 10px",border:"none",textAlign:"left"}}>
                  <div style={{fontSize:22,marginBottom:4}}>{h.icon}</div>
                  <div style={{fontSize:12,fontWeight:900,color:C.brown}}>{h.title}</div>
                </button>;
              })}
              {DEVELOPER_MODE&&<button className="btn" onClick={()=>{setHelpTopic(null);setModal("petAnchorPilot");}}
                style={{...bub("#EEF7FF",18),padding:"12px 10px",border:"2px dashed #8BC5E8",textAlign:"left"}}>
                <div style={{fontSize:22,marginBottom:4}}>🐶</div>
                <div style={{fontSize:12,fontWeight:900,color:C.brown}}>Anchor Pilot</div>
              </button>}
              {DEVELOPER_MODE&&<button className="btn" onClick={()=>{setHelpTopic(null);setModal("petAssetQa");}}
                style={{...bub("#F3FFF0",18),padding:"12px 10px",border:"2px dashed #9AD48F",textAlign:"left"}}>
                <div style={{fontSize:22,marginBottom:4}}>🔍</div>
                <div style={{fontSize:12,fontWeight:900,color:C.brown}}>Pet Asset QA</div>
              </button>}
              {DEVELOPER_MODE&&<button className="btn" onClick={()=>{setHelpTopic(null);refreshSyncDebug();setModal("syncDebug");}}
                style={{...bub("#F7FAFF",18),padding:"12px 10px",border:"2px dashed #B8C7E8",textAlign:"left"}}>
                <div style={{fontSize:22,marginBottom:4}}>🔄</div>
                <div style={{fontSize:12,fontWeight:900,color:C.brown}}>Sync Debug</div>
              </button>}
            </div>
          </>
          :(()=>{
            const h=JIT_TUTORIALS[helpTopic];
            if(!h)return null;
            return <>
              <div style={{fontSize:38,textAlign:"center",marginBottom:6}}>{h.icon}</div>
              <div style={{fontSize:20,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:12}}>{h.title}</div>
              <div style={{display:"flex",flexDirection:"column",gap:9,marginBottom:14}}>
                {h.steps.map((s,i)=><div key={s} style={{display:"flex",gap:9,alignItems:"flex-start",
                  ...bub(C.light,16),padding:"10px 12px",border:"none"}}>
                  <span style={{...bub(C.yellow,999),width:24,height:24,display:"inline-flex",alignItems:"center",justifyContent:"center",
                    fontSize:11,fontWeight:900,color:C.brown,border:"none",flexShrink:0}}>{i+1}</span>
                  <span style={{fontSize:12,fontWeight:800,color:C.brown,lineHeight:1.55}}>{s}</span>
                </div>)}
              </div>
              <button className="btn" onClick={acknowledgeJit}
                style={{...bub(C.orange),width:"100%",padding:"12px 0",borderRadius:999,
                  fontSize:13,fontWeight:900,color:"#fff",border:"none"}}>我知道了</button>
            </>;
          })()}
      </Overlay>}

      {/* CHANGE PET */}
      {false&&modal==="chpet"&&<Overlay onClose={()=>setModal(null)}>
        <div data-legacy-pet-switch-disabled/>
      </Overlay>}
      {modal==="chpet2"&&<Overlay onClose={()=>setModal(null)}>
        <div data-pet-switch-no-pin style={{fontSize:18,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:4}}>🐾 寵物夥伴</div>
        <div style={{...bub(C.yellow,16),padding:"10px 12px",marginBottom:14,textAlign:"center",border:"none"}}>
          <div style={{fontSize:12,fontWeight:900,color:C.brown}}>已擁有的寵物可以直接切換</div>
          <div style={{fontSize:10,color:C.soft,fontWeight:800,marginTop:2}}>還沒加入王國的新夥伴，才需要用 500⭐ 迎接。</div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          {PETS.map(p=>{
            const isCur=p.id===petType;
            const isOwned=ownedPets.indexOf(p.id)>=0;
            return(
              <button key={p.id} className="btn" onClick={()=>{
                if(isCur){toast2("這已經是目前的寵物！");return;}
                if(isOwned){
                  setProfile(prev=>({...prev,petType:p.id,ownedPets:Array.from(new Set([...(prev.ownedPets||[]),p.id]))}));
                  toast2("已切換成 "+p.label+"！",C.green);
                  setModal(null);
                  return;
                }
                setPetChangeCandidate(p.id);
                setModal("chpetConfirm");
              }} style={{...bub(isCur?C.yellow:C.light,20),padding:"14px 10px",textAlign:"center",
                border:"none",opacity:isCur?0.6:1}}>
                <div style={{animation:"float 3s infinite",marginBottom:6}}>
                  <PetView petType={p.id} level={1} mood={4} hunger={80} size={.42}/>
                </div>
                <div style={{fontSize:12,fontWeight:900,color:C.brown}}>{p.label}</div>
                {isCur&&<div style={{fontSize:10,color:C.soft,fontWeight:800,marginTop:2}}>目前的夥伴</div>}
                {!isCur&&isOwned&&<div style={{fontSize:10,color:"#2a8a2a",fontWeight:900,marginTop:2}}>已擁有・直接切換</div>}
                {!isCur&&!isOwned&&<div style={{fontSize:10,color:C.soft,fontWeight:800,marginTop:2}}>迎接新夥伴 500⭐</div>}
              </button>);})}
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,
            fontSize:13,fontWeight:900,color:C.soft,marginTop:14,border:"none"}}>取消</button>
      </Overlay>}
      {modal==="chpetConfirm"&&(()=>{
        const nextPet=PETS.find(p=>p.id===petChangeCandidate);
        if(!nextPet){setTimeout(()=>setModal("chpet2"),0);return null;}
        return <Overlay onClose={()=>setModal("chpet2")}>
          <div style={{fontSize:18,fontWeight:900,color:C.brown,textAlign:"center",marginBottom:8}}>要讓 {nextPet.label} 成為新的夥伴嗎？</div>
          <div style={{display:"flex",justifyContent:"center",marginBottom:10}}>
            <PetView petType={nextPet.id} level={1} mood={4} hunger={80} size={.62}/>
          </div>
          <div style={{...bub(C.light,18),padding:"12px 14px",border:"none",fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.7,marginBottom:12}}>
            這是迎接新夥伴，不是切換已擁有寵物。需要 500⭐。<br/>
            目前寵物身上的配件會先收回背包，你的收藏和遊戲進度都會保留。
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9}}>
            <button className="btn" onClick={()=>setModal("chpet2")}
              style={{...bub(C.light,999),border:"none",padding:"12px 0",fontSize:12,fontWeight:950,color:C.soft}}>再想一下</button>
            <button className="btn" disabled={points<500} onClick={()=>{
              if(points<500){toast2("星星不夠！需要500⭐","#e05060");return;}
              setPoints(p=>p-500);
              setEquipped(e=>{
                const next={...e};
                ["hat","neck","back","body","acc","petHat","petNeck","petBack","petBody","petAcc"].forEach(k=>delete next[k]);
                return next;
              });
              setProfile(p=>({...p,petType:nextPet.id,ownedPets:Array.from(new Set([...(p.ownedPets||[]),nextPet.id]))}));
              setPetChangeCandidate(null);
              setModal(null);
              toast2("🎉 新夥伴來到王國了！","#b35cf8");
            }} style={{...bub(points>=500?C.orange:C.light,999),border:"none",padding:"12px 0",fontSize:12,fontWeight:950,color:points>=500?"#fff":C.soft,opacity:points>=500?1:.58}}>
              迎接 {nextPet.label}
            </button>
          </div>
        </Overlay>;
      })()}

      {modal==="googleLogin"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:10}}>
          <div>
            <div style={{fontSize:18,fontWeight:900,color:C.brown}}>Google Login</div>
            <div style={{fontSize:11,fontWeight:800,color:C.soft,marginTop:2}}>本機資料綁定，不是雲端同步</div>
          </div>
          <button className="btn" onClick={()=>setModal(null)} aria-label="關閉 Google Login"
            style={{...bub(C.light),borderRadius:999,width:38,height:38,padding:0,fontSize:18,color:C.soft}}>×</button>
        </div>
        <div style={{...bub("#FFF8E8",18),padding:"13px 14px",border:"2px solid rgba(255,204,102,.45)",marginBottom:12}}>
          <div style={{fontSize:12,fontWeight:900,color:C.brown,lineHeight:1.7}}>
            {googleConnected?"✅ 已登入 Google":"🔐 尚未登入 Google"}<br/>
            {googleConnected?"✅ 已綁定本機資料":"本機資料仍保存在這台裝置"}<br/>
            ☁️ 尚未雲端同步
          </div>
          <div style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.6,marginTop:7}}>
            Google Login 與家長 PIN 是分開的。登出 Google 不會刪除孩子的任務、星星、寵物或房間資料。
          </div>
        </div>
        {googleConnected&&<div style={{display:"flex",gap:10,alignItems:"center",...bub("#fff",16),padding:12,marginBottom:12}}>
          <div style={{width:42,height:42,borderRadius:999,display:"grid",placeItems:"center",background:C.light,border:"2px solid rgba(116,75,35,.12)",fontWeight:900,color:C.brown}}>G</div>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:13,fontWeight:900,color:C.brown,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>Google 帳號已連結</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>已綁定本機資料（尚未雲端同步）</div>
          </div>
        </div>}
        {!googleConnected&&<div style={{display:"flex",justifyContent:"center",minHeight:46,alignItems:"center",margin:"12px 0"}}>
          {googleLoadState==="loading"&&<div style={{fontSize:12,fontWeight:900,color:C.soft}}>Supabase Google Login 載入中…</div>}
          {(googleLoadState==="idle"||googleLoadState==="ready")&&<button className="btn" onClick={startSupabaseGoogleLogin}
            style={{...bub("#fff",999),padding:"12px 18px",border:"2px solid rgba(116,75,35,.14)",fontSize:13,fontWeight:900,color:C.brown}}>
            使用 Google 登入
          </button>}
          {googleLoadState==="error"&&<div style={{fontSize:12,fontWeight:900,color:"#b45454",textAlign:"center",lineHeight:1.6}}>
            Google Login 暫時無法載入。<br/>遊戲仍可正常使用。
          </div>}
        </div>}
        {googleError&&<div style={{fontSize:10,fontWeight:800,color:"#b45454",textAlign:"center",marginBottom:10}}>{googleError}</div>}
        <div style={{display:"grid",gridTemplateColumns:googleConnected?"1fr 1fr":"1fr",gap:8,marginTop:12}}>
          {googleConnected&&<button className="btn" onClick={googleLogout}
            style={{...bub(C.peach),padding:"11px 0",borderRadius:999,border:"none",fontSize:12,fontWeight:900,color:C.brown}}>登出 Google</button>}
          <button className="btn" onClick={()=>setModal(null)}
            style={{...bub(C.light),padding:"11px 0",borderRadius:999,border:"none",fontSize:12,fontWeight:900,color:C.soft}}>回到遊戲</button>
        </div>
      </Overlay>}

      {modal==="petAnchorPilot"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:10}}>
          <div>
            <div style={{fontSize:18,fontWeight:900,color:C.brown}}>🐶 Pet Anchor Pilot</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,marginTop:2}}>Developer Mode：小狗四槽位視覺驗收，不開放正式商店</div>
          </div>
          <button className="btn" onClick={()=>setModal(null)} aria-label="關閉 Anchor Pilot"
            style={{...bub(C.light),borderRadius:999,width:38,height:38,padding:0,fontSize:18,color:C.soft}}>×</button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:isTablet?"1fr 1fr":"1fr",gap:10}}>
          {[
            {id:"room",title:"房間",bg:"linear-gradient(180deg,#FFF3DA,#F9E3BF)"},
            {id:"park",title:"公園",bg:"linear-gradient(180deg,#DDF5FF,#E8F8C8)"},
            {id:"school",title:"校園",bg:"linear-gradient(180deg,#DDF4FF,#FFF0C8)"},
            {id:"adventure_camp",title:"探險營地",bg:"linear-gradient(180deg,#FFE9B8,#D9F2C6)"}
          ].map(scene=><div key={scene.id} style={{...bub("#fff",18),padding:10,border:"2px solid rgba(116,75,35,.10)"}}>
            <div style={{fontSize:12,fontWeight:900,color:C.brown,marginBottom:7}}>{scene.title}</div>
            <div style={{height:135,borderRadius:18,background:scene.bg,position:"relative",overflow:"hidden",display:"flex",alignItems:"flex-end",justifyContent:"center",paddingBottom:8}}>
              {scene.id==="adventure_camp"&&<div style={{position:"absolute",top:18,left:"50%",transform:"translateX(-50%)",fontSize:30}}>⛺</div>}
              <PetView petType="dog" mood={4} hunger={80} size={.72} isNight={false} sleeping={false}
                hat={PET_ANCHOR_PILOT.items.head}
                neck={PET_ANCHOR_PILOT.items.neck}
                body={PET_ANCHOR_PILOT.items.body}
                back={PET_ANCHOR_PILOT.items.back}/>
            </div>
          </div>)}
        </div>
        <div style={{...bub("#FFF8E8",16),padding:"10px 12px",marginTop:12,border:"none",fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.55}}>
          測試組合：HEAD 草帽／NECK 星星領巾／BODY 橘色棋盤裙／BACK 探險背包。睡眠狀態仍由正式 Render Pipeline 隱藏不適合穿戴的配件。
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,marginTop:10,border:"none"}}>關閉</button>
      </Overlay>}

      {modal==="petAssetQa"&&<Overlay onClose={()=>setModal(null)} wide>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:10}}>
          <div>
            <div style={{fontSize:18,fontWeight:900,color:C.brown}}>🔍 Pet Asset QA Preview</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,marginTop:2}}>Developer Mode：深色／淺色／飽和色背景檢查 halo、白邊與矩形殘留</div>
          </div>
          <button className="btn" onClick={()=>setModal(null)} aria-label="關閉 Pet Asset QA"
            style={{...bub(C.light),borderRadius:999,width:38,height:38,padding:0,fontSize:18,color:C.soft}}>×</button>
        </div>
        <div data-pet-asset-qa-preview style={{maxHeight:"calc(90vh - 150px)",overflowY:"auto",paddingRight:4}}>
          {["dog","cat","fox","horse"].map(pet=><div key={pet} style={{...bub("#FFFDF7",18),padding:12,marginBottom:12,border:"2px solid rgba(116,75,35,.10)"}}>
            <div style={{fontSize:13,fontWeight:950,color:C.brown,marginBottom:8,textTransform:"capitalize"}}>{pet}</div>
            {["juvenile","growing","teen"].map(stage=><div key={stage} style={{marginBottom:10}}>
              <div style={{fontSize:11,fontWeight:900,color:C.soft,marginBottom:6}}>{stage}</div>
              <div style={{display:"grid",gridTemplateColumns:isTablet?"repeat(3,1fr)":"1fr",gap:8}}>
                {[
                  {id:"dark",label:"深色",bg:"#20304B"},
                  {id:"light",label:"淺色",bg:"#FFF8E8"},
                  {id:"saturated",label:"飽和色",bg:"linear-gradient(135deg,#1EA7FF,#FF6EA8)"}
                ].map(bg=><div key={bg.id} data-pet-asset-qa-bg={bg.id}
                  style={{borderRadius:16,background:bg.bg,minHeight:136,display:"flex",flexDirection:"column",
                    alignItems:"center",justifyContent:"center",padding:8,boxShadow:"inset 0 0 0 2px rgba(255,255,255,.28)"}}>
                  <img src={assetSrc(IMG[pet+"_"+stage+"_normal"]||IMG[pet+"_normal"])} onError={handleImgError}
                    alt={pet+" "+stage+" "+bg.label}
                    style={{width:92,height:92,objectFit:"contain",display:"block",filter:"none",opacity:1}}/>
                  <div style={{fontSize:10,fontWeight:950,color:bg.id==="light"?C.soft:"#fff",
                    textShadow:bg.id==="light"?"none":"0 1px 2px rgba(0,0,0,.35)",marginTop:4}}>
                    {bg.label}
                  </div>
                </div>)}
              </div>
            </div>)}
          </div>)}
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,marginTop:10,border:"none"}}>關閉</button>
      </Overlay>}

      {modal==="syncDebug"&&<Overlay onClose={()=>setModal(null)} wide>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:10}}>
          <div>
            <div style={{fontSize:18,fontWeight:900,color:C.brown}}>🔄 Sync Debug</div>
            <div style={{fontSize:10,fontWeight:800,color:C.soft,marginTop:2}}>Developer Mode：非破壞性同步測試，不顯示孩子日記內容</div>
          </div>
          <button className="btn" onClick={()=>setModal(null)}
            style={{...bub(C.light),borderRadius:999,width:38,height:38,padding:0,fontSize:18,color:C.soft}}>×</button>
        </div>
        {(()=>{const d=syncDebug||{};const p=d.pending||{};const sm=d.syncManager||{};const t=d.trafficSource||{};const a=d.analytics||{};const perf=d.perf&&d.perf.marks||{};const ms=(from,to)=>perf[from]!=null&&perf[to]!=null?String(Math.max(0,perf[to]-perf[from]))+"ms":"not_ready";return <div style={{display:"grid",gridTemplateColumns:isTablet?"1fr 1fr":"1fr",gap:10}}>
          {[
            ["Device ID",d.deviceId||"not_ready"],
            ["APP_ENV",d.appEnv||"unknown"],
            ["Supabase config",d.supabaseConfigured?"present":"missing"],
            ["Supabase key",d.supabaseKeyPreview||"hidden"],
            ["Auth status",d.authStatus&&d.authStatus.status||"unknown"],
            ["UI auth state",authUiState.status||"unknown"],
            ["Auth store ready",authUiState.authStoreReady?"ready":"not_ready"],
            ["Parent panel subscribed",authUiState.parentPanelSubscribed?"yes":"no"],
            ["Session present",d.authStatus&&d.authStatus.sessionPresent?"present":"missing"],
            ["Auth listener",d.authStatus&&d.authStatus.listenerStarted?"started":"not_started"],
            ["Last auth event",d.authStatus&&d.authStatus.lastAuthEvent||""],
            ["Auth expires at",d.authStatus&&d.authStatus.expiresAt||""],
            ["Auth restore",d.authStatus&&d.authStatus.authRestoreDuration!=null?String(d.authStatus.authRestoreDuration)+"ms":"not_ready"],
            ["Auth user",d.authStatus&&d.authStatus.user&&d.authStatus.user.idPreview?d.authStatus.user.idPreview:"none"],
            ["Cloud writes",d.cloudWriteEnabled?"enabled":"disabled"],
            ["Cloud account",d.cloudAccount&&d.cloudAccount.familyId?String(d.cloudAccount.familyId).slice(0,8)+"…":"none"],
            ["Active playerId",playerId||"solo"],
            ["Cloud save revision",String(d.cloudRevision||0)],
            ["Sync status",d.syncStatus||"unknown"],
            ["Pending",String(p.pending||0)],
            ["Failed",String(p.failed||0)],
            ["Conflict",String(p.conflict||0)],
            ["Repository",d.selectedRepository||sm.repository||"not_ready"],
            ["FirstSource",t.FirstSource||"unknown"],
            ["CurrentLaunch",t.CurrentLaunch||"browser"],
            ["Campaign",t.Campaign||""],
            ["Sanitized Referrer",t.Referrer||""],
            ["firstSource key",t.firstSourceKeyExists?"exists":"missing"],
            ["Source reason",t.reason||""],
            ["Analytics V2",t.version||"not_loaded"],
            ["Analytics install ID",a.analyticsInstallIdPresent?"present "+(a.analyticsInstallIdPreview||""):"missing"],
            ["Request DeviceId",a.requestDeviceIdPresent?"present":"missing"],
            ["Analytics endpoint",a.endpointUrl||"not_ready"],
            ["Analytics status",a.lastAnalyticsStatus||"idle"],
            ["Analytics response",a.lastAnalyticsResponse||""],
            ["Analytics error",a.lastAnalyticsError||""],
            ["Analytics schema",a.analyticsSchemaVersion||"not_loaded"],
            ["Perf shell",ms("app_start","app_shell_ready")],
            ["Perf local save",ms("app_start","local_save_ready")],
            ["Perf auth restore",ms("app_start","auth_restore_done")],
            ["Perf SW",ms("app_start","sw_ready")]
          ].map(([k,v])=><div key={k} style={{...bub(C.light,14),padding:"9px 10px",border:"none"}}>
            <div style={{fontSize:9,fontWeight:900,color:C.soft}}>{k}</div>
            <div style={{fontSize:12,fontWeight:900,color:C.brown,wordBreak:"break-all"}}>{v}</div>
          </div>)}
        </div>;})()}
        <div style={{...bub("#FFF8E8",16),padding:"10px 12px",marginTop:12,border:"none"}}>
          <div style={{fontSize:11,fontWeight:900,color:C.brown,marginBottom:6}}>Feature Flags</div>
          <pre style={{fontSize:10,whiteSpace:"pre-wrap",color:C.soft,fontWeight:800}}>{JSON.stringify((syncDebug&&syncDebug.featureFlags)||FEATURE_FLAGS,null,2)}</pre>
        </div>
        <div style={{...bub("#FFF8E8",16),padding:"10px 12px",marginTop:12,border:"2px solid rgba(255,204,102,.45)"}}>
          <div style={{fontSize:12,fontWeight:900,color:C.brown,marginBottom:6}}>📈 Traffic Source QA</div>
          <div style={{fontSize:10,fontWeight:800,color:C.soft,lineHeight:1.65,wordBreak:"break-all"}}>
            測試 URL：{location.href.split("#")[0]}<br/>
            預期來源：{(syncDebug&&syncDebug.trafficSource&&syncDebug.trafficSource.FirstSource)||"unknown"}<br/>
            實際來源：{(window.MaggieTrafficSource&&window.MaggieTrafficSource.getFirstSource&&window.MaggieTrafficSource.getFirstSource())||"unknown"}<br/>
            啟動方式：{(syncDebug&&syncDebug.trafficSource&&syncDebug.trafficSource.CurrentLaunch)||"browser"}
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:isTablet?"1fr 1fr 1fr":"1fr 1fr",gap:8,marginTop:12}}>
          <button className="btn" onClick={()=>setMockModeAndRefresh("mock_cloud_success")} style={{...bub(C.green),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>模擬成功</button>
          <button className="btn" onClick={()=>setMockModeAndRefresh("mock_cloud_offline")} style={{...bub(C.light),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>模擬離線</button>
          <button className="btn" onClick={()=>setMockModeAndRefresh("mock_cloud_timeout")} style={{...bub(C.yellow),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>模擬 timeout</button>
          <button className="btn" onClick={()=>setMockModeAndRefresh("mock_cloud_conflict")} style={{...bub(C.peach),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>模擬 conflict</button>
          <button className="btn" onClick={()=>setMockModeAndRefresh("mock_cloud_duplicate")} style={{...bub(C.light),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>模擬 duplicate</button>
          <button className="btn" onClick={runManualSync} style={{...bub(C.orange),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:"#fff"}}>手動 sync now</button>
          <button className="btn" onClick={runAuthSessionTest} style={{...bub(C.green),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>測 Auth Session</button>
          <button className="btn" onClick={runMigrationPlanTest} style={{...bub(C.card),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>測 Migration Plan</button>
          <button className="btn" onClick={sendTrafficSourceV2Test} style={{...bub(C.yellow),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>送 Traffic V2 測試</button>
          {DEVELOPER_MODE&&<button className="btn" onClick={resetTrafficSourceForDev} style={{...bub(C.peach),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>重設 FirstSource</button>}
          <button className="btn" onClick={refreshSyncDebug} style={{...bub(C.card),padding:"10px",border:"none",borderRadius:999,fontSize:11,fontWeight:900,color:C.brown}}>重新整理</button>
        </div>
        <button className="btn" onClick={()=>setModal(null)}
          style={{...bub(C.light),width:"100%",padding:"12px 0",borderRadius:999,fontSize:13,fontWeight:900,color:C.soft,marginTop:12,border:"none"}}>關閉</button>
      </Overlay>}

      {/* ── GLOBAL HUD ── */}
      <div data-global-hud style={{background:"linear-gradient(180deg,rgba(255,248,224,.94),rgba(255,248,224,.78))",borderBottom:"1px solid rgba(200,140,0,.10)",
        padding:isTablet?"14px 22px 12px":"calc(11px + env(safe-area-inset-top)) 14px 9px",
        display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,
        boxShadow:"0 4px 18px rgba(116,75,35,.08)",position:"sticky",top:0,zIndex:1600,
        backdropFilter:"blur(14px)"}}>
        <div style={{minWidth:0}}>
          <div style={{display:"flex",alignItems:"center",gap:7,minWidth:0}}>
            <div style={{fontSize:fs(isWide?18:16),fontWeight:950,color:C.brown,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
              嗨，{profile.kidName}！🌸
            </div>
          </div>
          {tab==="home"&&<div style={{fontSize:fs(10),color:C.soft,fontWeight:800,marginTop:1}}>
            {new Date().toLocaleDateString("zh-TW",{month:"long",day:"numeric",weekday:"long"})}
          </div>}
        </div>
        <div style={{display:"flex",gap:isTablet?8:6,alignItems:"center",position:"relative",zIndex:1601,flexShrink:0}}>
          <div style={{...bub("rgba(255,229,102,.88)"),borderRadius:999,padding:isTablet?"8px 16px":"7px 10px",
            fontSize:isTablet?18:15,fontWeight:900,color:C.brown,
            boxShadow:"0 4px 0 rgba(180,120,0,.14)"}}>
            ⭐ {points}
          </div>
          <div style={{...bub("rgba(255,253,245,.76)"),borderRadius:999,padding:isTablet?"8px 14px":"7px 10px",
            fontSize:isTablet?16:14,fontWeight:900,color:C.brown,border:"2px solid rgba(116,75,35,.10)"}}>
            🔑 {adventureKeys.length}
          </div>
          <button className="btn" onClick={()=>{playTap();setSoundOpen(o=>!o);}}
            aria-label={cloudWaiting?"設定，雲端備份需要家長處理":"設定"}
            data-top-settings-button
            style={{...bub("rgba(255,253,245,.82)"),position:"relative",borderRadius:999,padding:isTablet?"8px 12px":"7px 9px",
              fontSize:isTablet?16:14,fontWeight:900,color:C.brown,border:"2px solid rgba(116,75,35,.10)"}}>
            ⚙️
            {cloudWaiting&&<span data-cloud-waiting-dot style={{position:"absolute",right:-2,top:-2,width:13,height:13,borderRadius:999,background:"#FF7A8A",border:"2px solid #fff"}}/>}
          </button>
          {soundOpen&&<div data-settings-menu style={{position:"absolute",right:0,top:"calc(100% + 8px)",width:220,
            ...bub("rgba(255,253,245,.97)",22),padding:12,border:"2px solid rgba(116,75,35,.10)",
            boxShadow:"0 12px 28px rgba(80,50,20,.16)"}}>
            {cloudWaiting&&<button className="btn" data-cloud-waiting-row onClick={()=>{playTap();setSoundOpen(false);openParentBackup();}}
              style={{...bub("#FFE3E3",18),width:"100%",minHeight:48,padding:"9px 12px",fontSize:12,fontWeight:950,color:C.brown,border:"none",marginBottom:8,
                display:"flex",justifyContent:"space-between",alignItems:"center",textAlign:"left",lineHeight:1.45}}>
              <span>☁️ 還沒備份好<br/>請家長看一下</span><span>›</span>
            </button>}
            {onSwitch&&<button className="btn" onClick={()=>{playTap();saveSnapshot();setSoundOpen(false);onSwitch();}}
              data-settings-switch-player
              style={{...bub(C.light,999),width:"100%",padding:"9px 12px",fontSize:12,fontWeight:950,color:C.brown,border:"none",marginBottom:8,
                display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span>👤 切換小主人</span><span>›</span>
            </button>}
            <button className="btn" onClick={()=>{playTap();toggleMusic();}}
              style={{...bub(musicOn?C.yellow:C.light,999),width:"100%",padding:"9px 12px",fontSize:12,fontWeight:950,color:C.brown,border:"none",marginBottom:8,
                display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span>🎵 音樂</span><span>{musicOn?"ON":"OFF"}</span>
            </button>
            <button className="btn" onClick={()=>{playTap();setSoundOpen(false);showJit("events",true);}}
              data-settings-help
              style={{...bub(C.light,999),width:"100%",padding:"9px 12px",fontSize:12,fontWeight:950,color:C.brown,border:"none",
                display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span>📖 Help</span><span>›</span>
            </button>
          </div>}
        </div>
      </div>

      {allDoneCelebrate&&<div style={{position:"fixed",left:"50%",top:"22%",transform:"translateX(-50%)",zIndex:3000,
        ...bub(C.yellow,24),padding:"14px 18px",fontSize:16,fontWeight:900,color:C.brown,textAlign:"center",
        animation:"bIn .35s ease-out",border:"none",boxShadow:"0 10px 28px rgba(80,50,20,.16)"}}>
        <div style={{fontSize:30,marginBottom:4}}>✨💛⭐</div>
        今天完成所有小約定！
      </div>}

      {/* ══════════ CLOSET ══════════ */}
      {tab==="closet"&&<ClosetPage profile={profile} points={points} isTablet={isTablet}
        closetTab={closetTab} setClosetTab={setClosetTab} equipped={equipped} setEquipped={setEquipped}
        owned={owned} equip={equip} openShop={()=>{setShopTab("outfit");setModal("shop");}} setTab={setTab}/>}

      {/* ══════════ HOME ══════════ */}
      {tab==="home"&&(
        <div style={{padding:isTablet?"18px 22px 0":px+"px "+px+"px 0",
          display:"flex",flexDirection:"column",gap:isTablet?12:9,
          maxWidth:shellMax,margin:"0 auto"}}>

          {/* HOME SCENE */}
          <WorldSceneFrame sceneRef={homeSceneRef} isTablet={isTablet} isMedium={isMedium} isWide={isWide}
            backgroundImage={IMG.home_garden} backgroundPosition={isWide?"center center":"center bottom"}
            style={{border:"3px solid rgba(245,166,35,.20)"}} onSceneClick={e=>tapOwnerToWalk("home",e)}>
            <div data-home-time-overlay={worldTimePhase} style={{position:"absolute",inset:0,
              background:(WORLD_TIME_VISUALS[worldTimePhase]||WORLD_TIME_VISUALS.day).homeOverlay,
              pointerEvents:"none",zIndex:1,mixBlendMode:worldTimePhase==="night"?"multiply":"normal"}}/>
            {worldTimePhase==="night"&&<>
              <div data-home-night-window-glow style={{position:"absolute",right:"13%",top:"27%",width:"18%",height:"18%",borderRadius:"45%",
                background:"radial-gradient(circle,rgba(255,211,122,.42),rgba(255,211,122,.12) 48%,rgba(255,211,122,0) 72%)",filter:"blur(5px)",zIndex:2,pointerEvents:"none"}}/>
              <div style={{position:"absolute",left:"13%",top:"7%",fontSize:18,opacity:.78,zIndex:2,pointerEvents:"none"}}>🌙</div>
              <div style={{position:"absolute",left:"23%",top:"13%",fontSize:10,opacity:.7,zIndex:2,pointerEvents:"none"}}>✦</div>
            </>}
            <PlayerPetStage profile={profile} equipped={equipped} petType={petType} level={lv.lv}
              hunger={hunger} mood={mood} isNight={isNight} sleeping={neglect.sleeping} dirty={neglect.dirty}
              petAction={petAction} speech={speech||(neglect.sleeping?SLEEPING_PET_HINT:hunger<=10?"肚子有點空空的～":"今天精神很好！")} ballVisible={ballVisible} ballX={ballX}
              layoutMode={layoutMode} variant="home" ownerPosition={homeOwnerPos} ownerMoveMs={ownerMoveMs} growthStage={currentGrowth.stage}
              onKidClick={()=>{}}
              onPetClick={reactToPetClick}/>
          </WorldSceneFrame>

          <PetStatusPanel petMood={petMood} hunger={hunger} isTablet={isTablet}/>

          {(neglect.roomMess||neglect.needsBath)&&<button className="btn" onClick={()=>goTab("room")}
            style={{...bub(neglect.level>=7?"#FFE1D6":neglect.level>=5?"#FFF0D5":"#FFF6D5",18),padding:"9px 12px",width:"100%",
              display:"flex",alignItems:"center",gap:10,textAlign:"left",border:"none"}}>
            <span style={{fontSize:21}}>{neglect.roomMess?(neglect.level===3?"🍂":"🧹"):"🛁"}</span>
            <div style={{flex:1}}><div style={{fontSize:12,fontWeight:900,color:C.brown}}>
              {neglect.roomMess?(neglect.level===3?"房間裡有一些落葉":"房間需要整理一下"):profile.petName+"想洗個香香的澡"}
            </div></div>
          </button>}

          {/* WEEKEND BANNER */}
          {officialEventsEnabled&&isWeekend&&<div style={{...cardS("linear-gradient(135deg,rgba(255,248,216,.92),rgba(255,234,168,.72))"),
            padding:"8px 11px",display:"flex",alignItems:"center",gap:9,cursor:"pointer",
            boxShadow:"0 4px 0 rgba(116,75,35,.06)",border:"2px solid rgba(255,255,255,.68)"}}
            onClick={()=>goTab("tasks")}>
            <span style={{fontSize:19}}>🎉</span>
            <div style={{flex:1}}>
              <div style={{fontSize:fs(11),fontWeight:900,color:C.brown}}>週末冒險來了！</div>
              <div style={{fontSize:fs(10),color:C.soft,fontWeight:800,marginTop:2}}>
                來完成 Maggie 阿姨的冒險任務
              </div>
            </div>
          </div>}

          {previewEvent&&<button className="btn" onClick={()=>setModal("events")}
            style={{...cardS("linear-gradient(135deg,#FFF8D8,#FFE9A8)"),
              padding:"9px 12px",display:"flex",alignItems:"center",gap:10,textAlign:"left",border:"none",width:"100%"}}>
            <span style={{fontSize:22}}>🌞</span>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:fs(12),fontWeight:900,color:C.brown}}>特別任務</div>
              <div style={{fontSize:fs(10),color:C.soft,fontWeight:800,marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                {previewEvent.title.replace("🌞 ","")}
              </div>
            </div>
            <span style={{fontSize:fs(10),fontWeight:900,color:C.orange}}>查看 →</span>
          </button>}

          {/* TASK PROGRESS - quick */}
          <button className="btn" onClick={()=>goTab("tasks")} style={{
            ...cardS("linear-gradient(135deg,#FFFDF5,#FFF0B8)"),padding:isTablet?"16px 20px":"13px 15px",
            textAlign:"left",border:"2px solid rgba(255,205,90,.52)",width:"100%",display:"block",
            boxShadow:"0 8px 0 rgba(245,166,35,.13)"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
              <div style={{fontSize:fs(15),fontWeight:950,color:C.brown}}>✅ 今日任務</div>
              <div style={{...bub(C.yellow),borderRadius:999,padding:"3px 12px",
                fontSize:fs(12),fontWeight:900,color:C.brown}}>{doneToday}/{tasks.length}</div>
            </div>
            <div style={{position:"relative",background:"rgba(0,0,0,.07)",borderRadius:99,height:isTablet?14:10,overflow:"hidden",marginBottom:5}}>
              <div style={{position:"absolute",left:0,top:0,width:(doneToday/Math.max(1,tasks.length)*100)+"%",height:"100%",borderRadius:99,
                background:C.butter,opacity:.75,transition:"width .5s"}}/>
              <div style={{position:"absolute",left:0,top:0,width:(approved/Math.max(1,tasks.length)*100)+"%",height:"100%",borderRadius:99,
                background:"linear-gradient(90deg,"+C.butter+","+C.orange+")",transition:"width .5s"}}/>
            </div>
            <div style={{fontSize:fs(10),color:C.soft,fontWeight:800}}>{todayTaskHint}</div>
          </button>

          <div data-home-quick-actions style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:isTablet?12:9}}>
            <button className="btn" onClick={()=>{playTap();setSelectedMapDestination("forest");setCurrentMapLocation("home");setTab("map");}}
              style={{...bub("rgba(235,250,224,.92)",20),padding:isTablet?"12px 14px":"10px 11px",display:"flex",alignItems:"center",gap:9,textAlign:"left",border:"none"}}>
              <span style={{fontSize:isTablet?24:21}}>🌲</span>
              <span style={{flex:1,minWidth:0}}>
                <span style={{display:"block",fontSize:fs(12),fontWeight:950,color:C.brown}}>去探險</span>
                <span style={{display:"block",fontSize:fs(9),fontWeight:850,color:C.soft,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>到森林入口</span>
              </span>
            </button>
            <button className="btn" onClick={()=>{playTap();setModal("pack");}}
              style={{...bub("rgba(255,248,216,.92)",20),padding:isTablet?"12px 14px":"10px 11px",display:"flex",alignItems:"center",gap:9,textAlign:"left",border:"none"}}>
              <span style={{fontSize:isTablet?24:21}}>🎒</span>
              <span style={{flex:1,minWidth:0}}>
                <span style={{display:"block",fontSize:fs(12),fontWeight:950,color:C.brown}}>我的背包</span>
                <span style={{display:"block",fontSize:fs(9),fontWeight:850,color:C.soft,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>食物和玩具</span>
              </span>
            </button>
          </div>

        </div>
      )}

      {/* ══════════ TASKS ══════════ */}
      {tab==="tasks"&&(
        <div style={{padding:isTablet?"18px 22px 0":px+"px "+px+"px 0",
          maxWidth:isTablet?720:480,margin:"0 auto"}}>
          {/* summary */}
          <div style={{...cardS(C.light),padding:isTablet?"16px 20px":"12px 14px",marginBottom:isTablet?16:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
              <div style={{fontSize:fs(15),fontWeight:900,color:C.brown}}>今日任務清單</div>
              <div style={{...bub(C.yellow),borderRadius:999,padding:"4px 14px",
                fontSize:fs(13),fontWeight:900,color:C.brown}}>
                {tasks.filter(h=>!!checked["ok-"+today+"-"+h.id]).reduce((a,h)=>a+h.pts,0)}/100⭐
              </div>
            </div>
            <div style={{background:"rgba(0,0,0,.07)",borderRadius:99,height:isTablet?16:13,overflow:"hidden",marginBottom:6}}>
              <div style={{
                width:(tasks.reduce((a,h)=>a+h.pts,0)>0
                  ?tasks.filter(h=>!!checked["ok-"+today+"-"+h.id]).reduce((a,h)=>a+h.pts,0)/tasks.reduce((a,h)=>a+h.pts,0)*100
                  :0)+"%",
                height:"100%",borderRadius:99,
                background:"linear-gradient(90deg,"+C.butter+","+C.orange+")",transition:"width .6s",
              }}/>
            </div>
            <div style={{fontSize:fs(10),color:C.soft,fontWeight:800,textAlign:"center"}}>
              {approvalMode==="trust"?"信任模式：打勾後星星立刻存入！⭐":"陪伴模式：完成後等爸媽陪伴確認，星星就會存入！⭐"}
            </div>
          </div>

          {officialEventsEnabled&&getCurrentOrPreviewOfficialEvents().length>0&&<div style={{...cardS("linear-gradient(135deg,#FFF8D8,#FFE9A8)"),
            padding:isTablet?"14px 18px":"12px 14px",marginBottom:isTablet?16:12}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
              <span style={{fontSize:24}}>🌞</span>
              <div style={{flex:1}}>
                <div style={{fontSize:fs(14),fontWeight:900,color:C.brown}}>特別任務</div>
                <div style={{fontSize:fs(10),color:C.soft,fontWeight:800,marginTop:2}}>期間限定活動，和每日任務分開計算</div>
              </div>
              <button className="btn" onClick={()=>setModal("events")}
                style={{...bub(C.orange,999),border:"none",padding:"7px 12px",fontSize:fs(10),fontWeight:900,color:"#fff"}}>
                查看
              </button>
            </div>
            {getCurrentOrPreviewOfficialEvents().slice(0,1).map(ev=>{
              const ep=ensureEventProgress(officialEventProgress,ev);
              const total=ev.missions.reduce((a,m)=>a+m.target,0);
              const done=ev.missions.reduce((a,m)=>a+Math.min((ep[m.id]&&ep[m.id].count)||0,m.target),0);
              return <div key={ev.id} style={{fontSize:fs(11),fontWeight:900,color:C.brown}}>
                {ev.title.replace("🌞 ","")}　{done}/{total}
              </div>;
            })}
          </div>}

          <div style={{display:"grid",gridTemplateColumns:isTablet?"1fr 1fr":"1fr",gap:isTablet?12:8}}>
            {tasks.map(h=>{
              const kk="kid-"+today+"-"+h.id,ka="ok-"+today+"-"+h.id;
              const kDone=!!checked[kk],appr=!!checked[ka];
              return(
                <button key={h.id} className="btn"
                  onClick={()=>{if(appr)return;
                    const now=!kDone;
                    if(now&&approvalMode==="trust"){
                      setChecked(c=>({...c,[kk]:true,[ka]:true}));
                      grantStarsOnce(ka,h.pts,"complete_task",{task:h.id,taskLabel:h.label,mode:"trust"});toast2("完成！星星已存入 🌟","#88cc88");Audio.approve();
                    }else{
                      setChecked(c=>({...c,[kk]:now}));
                      if(now){toast2("記錄完成！等爸媽陪伴確認 💛");Audio.check();}
                    }}}
                  style={{...bub(appr?C.yellow:kDone?C.light:C.card),
                    display:"flex",alignItems:"center",gap:isTablet?14:10,
                    padding:isTablet?"15px 17px":"12px 13px",
                    borderRadius:22,textAlign:"left",
                    outline:appr?"3px solid "+C.butter:kDone?"2px solid rgba(255,200,100,.4)":"none"}}>
                  <div style={{...bub(appr?C.butter:kDone?C.yellow:C.light),
                    width:isTablet?50:42,height:isTablet?50:42,borderRadius:999,
                    display:"flex",alignItems:"center",justifyContent:"center",
                    fontSize:isTablet?26:20,flexShrink:0,border:"none"}}>
                    {h.icon}
                  </div>
                  <span style={{flex:1,fontSize:fs(13),fontWeight:900,color:C.brown}}>{h.label}</span>
                  {appr&&<span style={{fontSize:fs(10),color:C.brown,fontWeight:900}}>✓已確認</span>}
                  <span style={{...bub(appr?C.orange:C.peach),borderRadius:999,
                    padding:isTablet?"4px 12px":"3px 9px",fontSize:fs(11),fontWeight:900,color:C.brown,border:"none"}}>
                    +{h.pts}⭐
                  </span>
                  <div style={{...bub(appr?"#4CAF50":kDone?"#A5D6A7":C.card),
                    width:isTablet?34:28,height:isTablet?34:28,borderRadius:999,
                    display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,border:"none"}}>
                    {(kDone||appr)&&<span style={{color:"#fff",fontWeight:900,
                      fontSize:isTablet?18:14}}>✓</span>}
                  </div>
                </button>);})}
          </div>

          {/* bonus tasks */}
          {bonusTasks.filter(t=>!t.ok).length>0&&<>
            <div style={{...bub(C.peach),borderRadius:999,padding:"4px 14px",
              display:"inline-flex",alignItems:"center",marginTop:14,marginBottom:10}}>
              <span style={{fontSize:fs(13),fontWeight:900,color:C.brown}}>⭐ 挑戰任務</span>
            </div>
            {bonusTasks.filter(t=>!t.ok).map(t=>(
              <button key={t.id} className="btn"
                onClick={()=>{if(t.done||t.ok)return;
                  setBonusTasks(ts=>ts.map(b=>b.id===t.id?{...b,done:true}:b));
                  toast2("完成！等爸媽陪伴確認 🌟","#88cc88");}}
                style={{...bub(t.done?C.green:C.card),display:"flex",alignItems:"center",gap:12,
                  width:"100%",padding:"13px 14px",marginBottom:8,borderRadius:22,textAlign:"left"}}>
                <div style={{...bub(t.done?C.butter:C.light),width:42,height:42,borderRadius:999,
                  display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,flexShrink:0,border:"none"}}>
                  ⭐
                </div>
                <span style={{flex:1,fontSize:fs(13),fontWeight:900,color:C.brown}}>{t.label}</span>
                <span style={{...bub(C.peach),borderRadius:999,padding:"3px 9px",
                  fontSize:fs(11),fontWeight:900,color:C.brown,border:"none"}}>+{t.pts}⭐</span>
                <div style={{...bub(t.done?C.butter:C.card),width:28,height:28,borderRadius:999,
                  display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,border:"none"}}>
                  {t.done&&<span style={{color:C.brown,fontWeight:900,fontSize:15}}>✓</span>}
                </div>
              </button>))}
          </>}

          {approved>0&&<div style={{...bub(C.yellow,20),padding:"11px 14px",
            textAlign:"center",marginTop:isTablet?14:10,border:"none"}}>
            <div style={{fontSize:fs(13),fontWeight:900,color:C.brown,marginBottom:3}}>
              太棒了！完成 {approved} 件任務 🎉
            </div>
            <div style={{fontSize:fs(10),color:C.soft,fontWeight:800}}>{approvalMode==="trust"?"星星已經存入囉！":"等待爸媽 💛 陪伴確認，星星就會存入！"}</div>
          </div>}

          {/* WEEKEND TASKS */}
          {officialEventsEnabled&&isWeekend&&<>
            <div style={{...cardS("linear-gradient(135deg,#FFF3C0,#FFE566)"),
              padding:"12px 16px",marginTop:14,display:"flex",alignItems:"center",gap:10}}>
              <span style={{fontSize:24}}>🎉</span>
              <div>
                <div style={{fontSize:fs(15),fontWeight:900,color:C.brown}}>週末特別任務</div>
                <div style={{fontSize:fs(10),color:C.soft,fontWeight:800,marginTop:2}}>完成後等爸媽陪伴確認，賺更多星星！</div>
              </div>
            </div>
            {[...WEEKEND_TASKS,...bonusTasks.filter(t=>t.isWeekend&&!t.ok)].map(t=>{
              const isBonus=!!t.isWeekend;
              const kk="wkid-"+today+"-"+t.id;
              const ka="wkok-"+today+"-"+t.id;
              const kDone=!!checked[kk],appr=!!checked[ka];
              return(
                <button key={t.id} className="btn"
                  onClick={()=>{if(appr)return;
                    const now=!kDone;
                    if(now&&approvalMode==="trust"){
                      setChecked(c=>({...c,[kk]:true,[ka]:true}));
                      grantStarsOnce(ka,t.pts,"complete_task",{task:t.id,taskLabel:t.label,mode:"trust_weekend"});toast2("週末任務完成！星星已存入 🌟","#88cc88");Audio.approve();
                    }else{
                      setChecked(c=>({...c,[kk]:now}));
                      if(now){toast2("週末小約定記錄完成！等爸媽陪伴確認 🎉","#FFB830");Audio.check();}
                    }}}
                  style={{...bub(appr?C.yellow:kDone?C.light:C.card),
                    display:"flex",alignItems:"center",gap:isTablet?14:10,
                    width:"100%",
                    padding:isTablet?"15px 17px":"12px 13px",
                    borderRadius:22,textAlign:"left",marginTop:8,
                    outline:appr?"3px solid "+C.butter:kDone?"2px solid rgba(255,200,100,.4)":"none"}}>
                  <div style={{...bub(appr?C.butter:kDone?C.yellow:"#FFF3C0"),
                    width:isTablet?50:42,height:isTablet?50:42,borderRadius:999,
                    display:"flex",alignItems:"center",justifyContent:"center",
                    fontSize:isTablet?26:20,flexShrink:0,border:"none"}}>
                    {t.icon}
                  </div>
                  <span style={{flex:1,fontSize:fs(13),fontWeight:900,color:C.brown}}>{t.label}</span>
                  {appr&&<span style={{fontSize:fs(10),color:C.brown,fontWeight:900}}>✓已確認</span>}
                  <span style={{...bub(appr?C.orange:"#FFE566"),borderRadius:999,
                    padding:isTablet?"4px 12px":"3px 9px",fontSize:fs(11),fontWeight:900,color:C.brown,border:"none"}}>
                    +{t.pts}⭐
                  </span>
                  <div style={{...bub(appr?"#4CAF50":kDone?"#A5D6A7":C.card),
                    width:isTablet?34:28,height:isTablet?34:28,borderRadius:999,
                    display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,border:"none"}}>
                    {(kDone||appr)&&<span style={{color:"#fff",fontWeight:900,
                      fontSize:isTablet?18:14}}>✓</span>}
                  </div>
                </button>);
            })}
          </>}
        </div>
      )}

      {/* ══════════ MAP ══════════ */}
      {tab==="map"&&(
        <WorldMapExplorer destinations={WORLD_DESTINATIONS} currentMapLocation={currentMapLocation}
          selectedDestinationId={selectedMapDestination}
          profile={profile} equipped={equipped} petType={petType} lv={lv} currentGrowth={currentGrowth}
          hunger={hunger} mood={mood} isNight={isNight} neglect={neglect}
          isWide={isWide} isTablet={isTablet} worldTimePhase={worldTimePhase}
          onLaunch={(dest)=>{
            playTap();
            setSelectedMapDestination(dest.id);
            if(dest.status!=="active"){toast2("這裡正在準備中 🌱",C.yellow);return;}
            if(dest.previewOnly)return;
            openMapLocation(dest.id);
          }}/>
      )}

      {/* ══════════ FOREST SCENE ══════════ */}
      {tab==="forest"&&(
        <div data-forest-scene-page style={{display:"flex",flexDirection:"column",maxWidth:isWide?980:isTablet?720:480,margin:"0 auto"}}>
          <WorldSceneFrame isTablet={isTablet} isMedium={isMedium} isWide={isWide}
            backgroundImage={IMG.mystery_forest_bg} backgroundColor="#77B86E" backgroundPosition="center center"
            style={{margin:isTablet?"14px 22px 0":"10px 14px 0",border:"3px solid rgba(80,130,70,.14)"}}>
            <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,250,225,.10) 62%,rgba(50,90,45,.06))",pointerEvents:"none"}}/>
            <button className="btn" onClick={()=>{playTap();setTab("map");}}
              style={{position:"absolute",top:10,left:12,zIndex:14,...bub("rgba(255,255,255,.86)",999),
                padding:"7px 11px",fontSize:10,fontWeight:950,color:C.brown,border:"none"}}>
              ← 回地圖
            </button>
            <div style={{position:"absolute",right:12,top:10,zIndex:14,...bub("rgba(255,253,245,.88)",999),
              padding:"7px 12px",fontSize:11,fontWeight:950,color:C.brown,border:"none"}}>
              🔑 {adventureKeys.length} / {ADVENTURE_KEY_MAX}
            </div>
            <div onPointerDown={startForestKidDrag} onPointerMove={moveForestKidDrag} onPointerUp={endForestKidDrag} onPointerCancel={endForestKidDrag}
              style={{position:"absolute",left:"24%",marginLeft:forestKidPan,bottom:isTablet?42:36,zIndex:7,
                touchAction:"none",cursor:"grab",transition:forestKidDragRef.current?"none":"margin-left .18s ease"}}>
              <OwnerImg gender={profile.gender||"girl"} outfitId={equipped.outfit} size={isTablet?1.22:1.08}/>
            </div>
            <div style={{position:"absolute",left:isTablet?"43%":"45%",bottom:isTablet?40:36,zIndex:8}}>
              <PetView petType={petType} level={lv.lv} hat={equipped.hat} neck={equipped.neck} back={equipped.back} floating={equipped.floating} acc={equipped.acc}
                growthStage={currentGrowth.stage} hunger={hunger} mood={mood} isNight={false} sleeping={neglect.sleeping} size={isTablet?.98:.78}/>
            </div>
          </WorldSceneFrame>
          <div style={{margin:isTablet?"10px 22px 0":"8px 14px 0"}}>
            {!isAdventureOpenNow()
              ?<div data-forest-rest-message style={{...bub("rgba(255,253,245,.94)",18),padding:"10px 12px",
                fontSize:12,fontWeight:900,color:C.brown,lineHeight:1.55,textAlign:"center",border:"none",whiteSpace:"pre-line"}}>
                {adventureRestMessage()}
              </div>
              :<button className="btn" onClick={()=>{playTap();startMysteryForest();}}
                disabled={adventureStarting||adventureKeys.length===0}
                data-forest-entrance-cta
                style={{position:"relative",width:"100%",padding:isTablet?"14px 16px":"12px 12px",
                  borderRadius:18,border:"3px solid rgba(112,72,34,.18)",
                  background:adventureKeys.length>0
                    ?"linear-gradient(180deg,#FFE7A6,#C98943 58%,#9B5E2D)"
                    :"linear-gradient(180deg,#F7E9C7,#C8B083)",
                  boxShadow:"0 6px 0 rgba(77,45,24,.16), inset 0 4px 0 rgba(255,255,255,.32)",
                  color:adventureKeys.length>0?"#fff":C.soft,textShadow:adventureKeys.length>0?"0 2px 0 rgba(80,45,15,.25)":"none",
                  fontWeight:950,opacity:adventureStarting?.68:1}}>
                <span style={{position:"absolute",left:12,top:-9,fontSize:20}}>✨</span>
                <span style={{display:"block",fontSize:isTablet?15:13,letterSpacing:.3}}>進入森林探險</span>
                <span style={{display:"block",fontSize:isTablet?11:10,marginTop:3,opacity:.92}}>🔑 需要 1 把鑰匙</span>
                {adventureKeys.length===0&&<span style={{display:"block",fontSize:10,marginTop:6,opacity:.88}}>完成小約定，明天回來可以拿神秘鑰匙</span>}
              </button>}
          </div>
          <div style={{margin:isTablet?"10px 22px 0":"8px 14px 0"}}>
            <PetStatusPanel petMood={petMood} hunger={hunger} isTablet={isTablet}/>
          </div>
        </div>
      )}

      {/* ══════════ PARK ══════════ */}
      {tab==="park"&&(
        <div style={{display:"flex",flexDirection:"column",maxWidth:isTablet?720:480,margin:"0 auto"}}>
          {/* Updated by Claude on 2026/06/23
              Reason: Replaced weather click-cycle background (sunny/cloudy/rainbow) with
              automatic day/night scene based on isNight (real device time, 19:00 cutoff).
              [RESOLVED] The real hand-drawn park_day/park_night WebP backgrounds are now
              wired in via the IMG map above — backgroundColor is kept as a matching
              fallback while the image decodes (or if an IMG lookup ever returns
              undefined). Removed: cloud drift decorations, rainbow easter-egg, weather
              toggle icon, and the CSS-drawn ground hill/path/stars/big trees that would
              have doubled up on top of the new artwork (see the next comment further
              down). Kept: grass tufts + flowers (clickable game elements via
              pickFlower), ball/bath interactions, pet+kid drag, hunger badge — all
              unaffected by this change. */}
          <WorldSceneFrame isTablet={isTablet} isMedium={isMedium} isWide={isWide}
            backgroundImage={activeOutingScene==="adventure_camp"?null:(activeOutingScene==="school"?IMG.school_day:(isNight?IMG.park_night:IMG.park_day))}
            onSceneClick={activeOutingScene==="adventure_camp"?undefined:(e)=>tapOwnerToWalk("park",e)}
            backgroundColor={activeOutingScene==="adventure_camp"?"#F8E3B4":activeOutingScene==="school"?(isNight?"#273659":"#BFE7FF"):(isNight?"#1B2A52":"#8ED5F4")}
            backgroundPosition="center bottom"
            style={{margin:isTablet?"14px 22px 0":"10px 14px 0",
              backgroundImage:activeOutingScene==="adventure_camp"?"linear-gradient(180deg,#FBE8B8 0%,#F6D39A 48%,#DFA65F 100%)":undefined,
              border:"3px solid rgba(80,130,70,.14)",transition:"background 1.2s ease"}}>
            <button className="btn" onClick={()=>setTab("map")}
              style={{position:"absolute",top:10,left:12,zIndex:12,...bub("rgba(255,255,255,.86)",999),
                padding:"6px 10px",fontSize:10,fontWeight:900,color:C.brown,border:"none"}}>
              ← 回地圖
            </button>
            {/* Updated by Claude on 2026/06/23
                Reason: Removed the CSS-drawn ground hill, path/walkway shape, twinkle
                stars, and the two big 🌳/🌲 emoji trees — the new park_day/park_night
                PNG art already has its own grass field, side trees, and (at night) a
                starry sky baked in, so these would have doubled up on top of it.
                Kept: the sun/moon corner badge (small UI indicator, doesn't overlap the
                artwork), grass tufts and flowers (these are the clickable interactive
                game elements via pickFlower, not just decoration), and all pet/kid
                drag + ball/bath interactions — fully unaffected by this change. */}
            <div data-park-time-overlay={worldTimePhase} style={{position:"absolute",inset:0,
              background:(WORLD_TIME_VISUALS[worldTimePhase]||WORLD_TIME_VISUALS.day).parkOverlay,
              zIndex:1,pointerEvents:"none",mixBlendMode:worldTimePhase==="night"?"multiply":"normal"}}/>
            {worldTimePhase==="night"&&<div style={{position:"absolute",right:"9%",top:"10%",fontSize:18,opacity:.75,zIndex:2,pointerEvents:"none"}}>🌙</div>}
            <div style={{position:"absolute",top:11,left:"50%",transform:"translateX(-50%)",zIndex:9,
              display:"flex",alignItems:"center",gap:7,...bub("rgba(255,255,255,.82)",999),padding:"4px 8px",border:"none"}}>
              <button className="btn" onClick={()=>switchOutingScene(-1)} disabled={OUTING_SCENES.filter(s=>!s.locked).length<2}
                style={{border:"none",background:"transparent",fontSize:14,fontWeight:900,color:C.brown,opacity:(OUTING_SCENES.filter(s=>!s.locked).length<2)?0.35:1}}>◀︎</button>
              <span style={{fontSize:10,fontWeight:900,color:C.brown,minWidth:58,textAlign:"center"}}>📍 {currentOuting.label}</span>
              <button className="btn" onClick={()=>switchOutingScene(1)} disabled={OUTING_SCENES.filter(s=>!s.locked).length<2}
                style={{border:"none",background:"transparent",fontSize:14,fontWeight:900,color:C.brown,opacity:(OUTING_SCENES.filter(s=>!s.locked).length<2)?0.35:1}}>▶︎</button>
            </div>
            {/* day/night indicator - decorative only, no click action (was the weather toggle button) */}
            <div style={{position:"absolute",top:10,right:14,fontSize:isTablet?40:32,pointerEvents:"none"}}>
              {isNight?"🌙":"☀️"}
            </div>
            {activeOutingScene==="adventure_camp"&&<div style={{position:"absolute",inset:0,zIndex:2,pointerEvents:"none",
              color:C.brown,fontWeight:900,textShadow:"0 2px 0 rgba(255,255,255,.65)"}}>
              <div style={{position:"absolute",top:"12%",left:"50%",transform:"translateX(-50%)",fontSize:isTablet?72:58}}>⛺</div>
              <div style={{position:"absolute",left:"7%",top:"18%",...bub("rgba(255,255,255,.78)",18),padding:"8px 10px",
                fontSize:11,lineHeight:1.45,textAlign:"center",border:"none",maxWidth:150}}>
                <div>⛺ 探險營地</div>
                <div style={{color:C.soft,fontSize:10}}>{isAdventureOpenNow()?"現在可以準備出發":"現在只能看看營地"}</div>
              </div>
              <div style={{position:"absolute",right:"8%",bottom:"25%",textAlign:"center"}}>
                <div style={{...bub(C.yellow,999),padding:"5px 12px",fontSize:12,border:"none",marginBottom:6}}>🗝️ {adventureKeys.length} / {ADVENTURE_KEY_MAX}</div>
                <button className="btn" disabled={!isAdventureOpenNow()||adventureKeys.length===0}
                  onClick={e=>{e.stopPropagation();showCoachHint("adventure_chest",isAdventureOpenNow()&&adventureKeys.length>0?"寶箱需要 1 把神秘鑰匙。\n完成森林小遊戲後，食物會放進背包。":isAdventureOpenNow()?"沒有鑰匙時，先完成今天的小約定吧！":adventureRestMessage());}}
                  style={{...bub(isAdventureOpenNow()&&adventureKeys.length>0?C.orange:C.card,20),padding:"12px 16px",border:"none",
                    fontSize:14,fontWeight:900,color:isAdventureOpenNow()&&adventureKeys.length>0?"#fff":C.soft,opacity:isAdventureOpenNow()&&adventureKeys.length>0?1:.78,
                    pointerEvents:"auto"}}>
                  🎁 寶箱
                </button>
              </div>
              <div style={{position:"absolute",left:"50%",bottom:"7%",transform:"translateX(-50%)",display:"flex",gap:7,
                width:"min(360px,86%)",justifyContent:"center",pointerEvents:"auto"}}>
                <button className="btn"
                  onClick={e=>{e.stopPropagation();setModal("forestEntrance");}}
                  style={{...bub(C.yellow,999),padding:isTablet?"10px 18px":"9px 14px",
                    border:"none",fontSize:isTablet?13:12,fontWeight:950,color:C.brown,
                    boxShadow:"0 5px 0 rgba(116,75,35,.10)"}}>
                  🌲 去神秘森林看看
                </button>
              </div>
              {!isAdventureOpenNow()&&<div style={{position:"absolute",left:"50%",bottom:"7%",transform:"translateX(-50%)",
                ...bub("rgba(255,255,255,.9)",18),padding:"9px 12px",fontSize:11,lineHeight:1.5,textAlign:"center",whiteSpace:"pre-line",border:"none",zIndex:4}}>
                {adventureRestMessage()}
              </div>}
            </div>}
            {[15,30,55,72,88].map((l,i)=>(
              <div key={i} style={{position:"absolute",bottom:"17%",left:l+"%",
                fontSize:isTablet?20:16,animation:"gWave "+(1.5+i*.2)+"s ease-in-out infinite",
                animationDelay:i*.15+"s",opacity:isNight?0.6:1}}>🌿</div>))}
            {flowers.map(f=>(
              f.visible&&<div key={f.id} data-no-walk style={{position:"absolute",bottom:"15%",left:f.x+"%",
                fontSize:isTablet?22:17,cursor:"pointer",opacity:isNight?0.7:1}}
                onClick={(e)=>{e.stopPropagation();pickFlower(f.id);}}>{f.emoji}</div>))}
            {ballVisible&&<div style={{position:"absolute",bottom:"24%",left:ballX+"%",
              fontSize:22,transition:"left 1.5s ease-in-out"}}>🎾</div>}
            {bathing&&[0,1,2,3].map(i=>(
              <div key={i} style={{position:"absolute",
                left:(horseX-8+i*7)+"%",bottom:(30+i*9)+"%",
                marginLeft:parkPetPan,fontSize:isTablet?18:13,animation:"hUp "+(0.9+i*.2)+"s "+(i*.15)+"s infinite"}}>🫧</div>))}
            <PlayerPetStage profile={profile} equipped={equipped} petType={petType} level={lv.lv}
              hunger={hunger} mood={mood} isNight={isNight} sleeping={neglect.sleeping} dirty={neglect.dirty}
              petAction={running?"walk":petAction} feedItem={feedItem} actionText={actionText} speech={speech||(neglect.sleeping?SLEEPING_PET_HINT:"")}
              ballVisible={ballVisible} ballX={ballX} layoutMode={layoutMode} variant="park"
              ownerPosition={parkOwnerPos} ownerMoveMs={ownerMoveMs} petLeftOverride={horseX+"%"} growthStage={currentGrowth.stage}
              onKidClick={()=>{}}
              onPetClick={reactToPetClick}/>
            <div style={{display:"none",position:"absolute",top:10,left:12}}>
              <div style={{...bub("rgba(255,255,255,.75)"),borderRadius:999,
                padding:"5px 10px",display:"inline-flex",alignItems:"center",gap:6,border:"none"}}>
                <span style={{fontSize:13}}>🍽️</span>
                <div style={{width:80,background:"rgba(0,0,0,.1)",borderRadius:99,height:9,overflow:"hidden"}}>
                  <div style={{width:hunger+"%",height:"100%",borderRadius:99,
                    background:hunger>50?"#88dd88":hunger>25?C.orange:"#ff6060",transition:"width .5s"}}/>
                </div>
                <span style={{fontSize:10,fontWeight:900,
                  color:hunger>50?"#2a6a2a":hunger>25?"#7a4000":"#cc0000"}}>{hunger}%</span>
              </div>
            </div>
            {hunger<30&&<div style={{position:"absolute",bottom:"54%",left:Math.min(horseX+6,80)+"%",
              ...bub("#fff"),borderRadius:14,padding:"5px 10px",fontSize:11,fontWeight:900,
              color:"#e05060",whiteSpace:"nowrap",border:"none"}}>{HMSG[0]}</div>}
          </WorldSceneFrame>
          <div style={{margin:isTablet?"10px 22px 0":"8px 14px 0"}}>
            <PetStatusPanel petMood={petMood} hunger={hunger} isTablet={isTablet}/>
          </div>
          <div style={{padding:isTablet?"10px 22px 0":"8px 14px 0",
            display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
            <button className="btn" onClick={runPet}
              style={{padding:"12px 0",borderRadius:999,...bub(C.green),
                fontSize:fs(12),fontWeight:900,color:C.brown,border:"none"}}>🏃 奔跑</button>
            <button className="btn" onClick={throwBall}
              style={{padding:"12px 0",borderRadius:999,...bub(C.blue),
                fontSize:fs(12),fontWeight:900,color:C.brown,border:"none"}}>🎾 丟球</button>
            <button className="btn" onClick={bathPet} disabled={bathing}
              style={{padding:"12px 0",borderRadius:999,...bub(bathing?"#A5D6E8":C.peach),
                fontSize:fs(12),fontWeight:900,color:C.brown,border:"none",opacity:bathing?0.7:1}}>
              {bathing?"🛁洗中":"🛁洗澡"}</button>
          </div>
          <div style={{padding:isTablet?"8px 22px 0":"7px 14px 0"}}>
            <button className="btn" onClick={()=>setShowFood(f=>!f)}
              style={{width:"100%",padding:"12px 0",borderRadius:999,...bub(C.yellow),
                fontSize:fs(13),fontWeight:900,color:C.brown,border:"none",position:"relative"}}>
              🍎 餵食
              {FOODS.filter(f=>(backpack[f.id]||0)>0).reduce((a,f)=>a+(backpack[f.id]||0),0)>0&&
                <span style={{...bub(C.orange),position:"absolute",top:-4,right:-4,
                  borderRadius:999,width:18,height:18,fontSize:10,fontWeight:900,color:"#fff",
                  display:"flex",alignItems:"center",justifyContent:"center",border:"none"}}>
                  {FOODS.filter(f=>(backpack[f.id]||0)>0).reduce((a,f)=>a+(backpack[f.id]||0),0)}
                </span>}
            </button>
          </div>
          {showFood&&<div style={{margin:isTablet?"8px 22px 0":"7px 14px 0",
            ...cardS(C.card),padding:12,animation:"bIn .3s"}}>
            {FOODS.filter(f=>(backpack[f.id]||0)>0).length===0
              ?<div style={{textAlign:"center",color:"#c0a080",fontWeight:800,fontSize:12,padding:8}}>
                背包裡沒有食物！去商店買吧</div>
              :<div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                {FOODS.filter(f=>(backpack[f.id]||0)>0).map(f=>(
                  <button key={f.id} className="btn" onClick={()=>{feedPet(f);setShowFood(false);}}
                    style={{...bub(C.light),borderRadius:14,padding:"9px 5px",textAlign:"center",border:"none"}}>
                    <div style={{fontSize:22}}>{f.emoji}</div>
                    <div style={{fontSize:9,fontWeight:900,color:C.brown}}>{f.label}</div>
                    <FoodEffectInfo item={f} center/>
                    <div style={{fontSize:9,color:C.soft,fontWeight:800}}>x{backpack[f.id]}</div>
                  </button>))}
              </div>}
          </div>}
        </div>
      )}
      {/* ══════════ ROOM ══════════ */}
      {tab==="room"&&(
        <div data-room-editing={roomEdit?"true":"false"} style={{padding:isTablet?"14px 22px 0":"10px 14px 0",
          maxWidth:isTablet?720:480,margin:"0 auto"}}>
          {/* room scene - position based */}
          <WorldSceneFrame sceneRef={roomSceneRef} isTablet={isTablet} isMedium={isMedium} isWide={isWide}
            backgroundImage={IMG.room_bedroom_sunny} backgroundPosition="center"
            backgroundColor={(wp&&wp.bg)||"#FFF2C2"} style={{marginBottom:10}} onSceneClick={e=>tapOwnerToWalk("room",e)}>
            <div data-room-furniture-layer-contract={Object.keys(ROOM_FURNITURE_LAYER_CONTRACT).join(",")} style={{display:"none"}}/>
            <div data-room-time-overlay={worldTimePhase} style={{position:"absolute",inset:0,zIndex:1,pointerEvents:"none",
              background:(WORLD_TIME_VISUALS[worldTimePhase]||WORLD_TIME_VISUALS.day).roomOverlay,
              mixBlendMode:worldTimePhase==="night"?"multiply":"normal"}}/>
            {worldTimePhase==="night"&&<>
              <div style={{position:"absolute",left:"10%",right:"8%",bottom:"5%",height:"42%",zIndex:2,pointerEvents:"none",
                background:"radial-gradient(ellipse at center,rgba(255,214,126,.24),rgba(255,214,126,.08) 45%,rgba(255,214,126,0) 72%)"}}/>
              <div style={{position:"absolute",left:"7%",top:"9%",width:"22%",height:"20%",zIndex:2,pointerEvents:"none",
                borderRadius:"45%",background:"rgba(62,93,150,.18)",filter:"blur(10px)"}}/>
            </>}
            <div style={{display:"none",position:"absolute",inset:"0 0 36%",background:"linear-gradient(120deg,rgba(255,255,255,.22),transparent 60%)"}}/>
            <div style={{display:"none",position:"absolute",left:0,right:0,bottom:0,height:"36%",borderTop:"4px solid rgba(135,83,35,.18)",
              background:"repeating-linear-gradient(90deg,#DFAE72 0,#DFAE72 42px,#D49B60 43px,#D49B60 46px)"}}/>
            <div style={{display:"none",position:"absolute",left:"50%",bottom:18,transform:"translateX(-50%)",width:"52%",height:68,
              borderRadius:"50%",background:"radial-gradient(ellipse,#FFF1A8,#F2C96F)",border:"3px solid rgba(180,115,35,.18)"}}/>
            {neglect.roomMess&&neglect.level===3&&[
              {l:"12%",b:20,r:-18},{l:"28%",b:46,r:12},{l:"67%",b:28,r:-8},{l:"82%",b:58,r:18}
            ].map((v,i)=><span key={i} style={{position:"absolute",left:v.l,bottom:v.b,fontSize:22,transform:"rotate("+v.r+"deg)",zIndex:7}}>🍂</span>)}
            {neglect.roomMess&&neglect.level>=5&&[
              {l:"8%",b:18,s:34},{l:"26%",b:62,s:26},{l:"48%",b:22,s:38},{l:"70%",b:70,s:30},{l:"84%",b:30,s:34}
            ].map((v,i)=><span key={i} style={{position:"absolute",left:v.l,bottom:v.b,fontSize:v.s,opacity:.48,zIndex:7,filter:"grayscale(1)"}}>☁️</span>)}
            <div style={{position:"absolute",top:13,left:15,right:15,zIndex:20,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{...bub("rgba(255,255,255,.82)",999),padding:"5px 12px",fontSize:11,color:C.brown,fontWeight:900,border:"none"}}>
                🏡 {profile.petName}的小房間
              </div>
              <button className="btn" onClick={()=>setRoomEdit(v=>{const next=!v;if(!next)setRoomDecorDrawerOpen(false);return next;})} style={{...bub(roomEdit?C.orange:"rgba(255,255,255,.94)",999),
                minHeight:44,padding:"10px 15px",fontSize:13,fontWeight:900,color:roomEdit?"#fff":C.brown,border:"2px solid rgba(245,166,35,.22)"}}>
                {roomEdit?"✓ 完成布置":"🏠 布置房間"}
              </button>
            </div>

            {/* daylight window and ambient details */}
            <div style={{display:"none",position:"absolute",top:62,left:"50%",transform:"translateX(-50%)",width:82,height:58,
              border:"7px solid #E4B86E",borderRadius:14,background:"linear-gradient(#AEE4FF 0 60%,#A9D97D 60%)",
              boxShadow:"inset 0 0 0 2px rgba(255,255,255,.7)"}}>
              <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:3,background:"#E4B86E"}}/>
              <div style={{position:"absolute",top:"50%",left:0,right:0,height:3,background:"#E4B86E"}}/>
            </div>

            {(()=>{const promise=NEW_YEAR_PROMISES.find(n=>n.id===profile.newYearPromise2027);
              if(!promise)return null;
              return <button className="btn" data-new-year-card={promise.id} aria-label={"2027 小約定："+promise.label} disabled={roomEdit}
                onClick={e=>{e.stopPropagation();setNewYearGiftStep("choose");setModal("newYearGift");}}
                style={{position:"absolute",left:"50%",top:"19%",transform:"translateX(-50%) rotate(-2deg)",zIndex:3,minWidth:64,minHeight:60,padding:"5px 7px 6px",
                  borderRadius:10,background:"#FFFDF4",border:"2px solid #E7C173",boxShadow:"0 3px 5px rgba(116,75,35,.18)",textAlign:"center"}}>
                <span style={{display:"block",fontSize:9,fontWeight:900,color:"#B27A1E"}}>⭐ 2027</span>
                <span style={{display:"block",fontSize:20,lineHeight:1.2}}>{promise.icon}</span>
                <span style={{display:"block",fontSize:10,fontWeight:900,color:C.brown,whiteSpace:"nowrap"}}>{promise.label}</span>
              </button>;})()}

            {/* Wall 4, rugs 5, large furniture 7, small decor 8, owner 9, pet 10.
                Existing slots still control ownership/replacement; visual kind controls layering. */}
            {ROOM_SLOTS.map(slot=>{
              const item=ROOMITEMS.find(r=>!r.locked&&r.id===equipped[slot.id]);
              if(!item&&!roomEdit)return null;
              const kind=item&&item.roomVisual&&item.roomVisual.kind;
              const layer=kind==="floor"?"floorFurnitureLayer":kind==="large"?"largeFurnitureLayer":kind==="small"?"smallDecorLayer":slot.id[0]==="t"?"wallLayer":"smallDecorLayer";
              return <div key={slot.id} data-room-furniture={item&&item.id} data-room-furniture-layer={layer} style={{position:"absolute",...getRoomSlotPos(slot.id,item),zIndex:ROOM_FURNITURE_LAYER_CONTRACT[layer].zIndex,width:item&&item.asset?(isTablet?112:92):(item?64:54),height:item&&item.asset?(isTablet?112:92):(item?64:54)}}><button aria-label={item?item.label:slot.label} className="btn" onClick={()=>{
                if(roomDecorClickGuardRef.current)return;
                if(roomEdit&&item){setSelectedRoomDecor(selectedRoomDecor===item.id?null:item.id);return;}
                else if(item){const fa=FURNITURE_ACTIONS[item.id];
                  if(fa){startPetAction(fa.action,fa.text,fa.x,4500);Audio.pat();}
                  else toast2(item.emoji+" "+item.label+"，房間變得更可愛了！");}
              }} onPointerDown={e=>item&&startRoomDecorDrag(e,slot.id,item)}
                onPointerMove={moveRoomDecorDrag}
                onPointerUp={endRoomDecorDrag}
                onPointerCancel={endRoomDecorDrag}
                style={{position:"relative",
                width:item&&item.asset?(isTablet?112:92):(item?64:54),height:item&&item.asset?(isTablet?112:92):(item?64:54),borderRadius:17,border:roomEdit?"2px dashed rgba(116,75,35,.35)":"none",
                background:roomEdit?(selectedRoomDecor===item?.id?"rgba(255,230,102,.55)":"rgba(255,255,255,.42)"):"transparent",boxShadow:"none",touchAction:roomEdit?"none":"auto",
                display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
                {item?<RoomFurnitureArt item={item} isCompact={isCompact} isNight={isNight}/>:<span style={{fontSize:18,color:C.soft,fontWeight:900}}>＋</span>}
              </button>
                  {item&&roomEdit&&selectedRoomDecor===item.id&&<button aria-label={"收回"+item.label} className="btn" onClick={e=>{e.stopPropagation();setEquipped(eq=>({...eq,[slot.id]:undefined}));setSelectedRoomDecor(null);}}
                    style={{position:"absolute",top:-12,right:-10,...bub(C.red,999),minWidth:44,minHeight:44,padding:"5px 8px",fontSize:10,fontWeight:900,color:"#c03030",border:"none",zIndex:20}}>
                    收回
                  </button>}
              </div>;
            })}

            <PlayerPetStage profile={profile} equipped={equipped} petType={petType} level={lv.lv}
              hunger={hunger} mood={mood} isNight={isNight} sleeping={neglect.sleeping} dirty={neglect.dirty}
              petAction={petAction} feedItem={feedItem} actionText={actionText} speech={speech||(neglect.sleeping?SLEEPING_PET_HINT:"")}
              layoutMode={layoutMode} variant="room" ownerPosition={roomOwnerPos} ownerMoveMs={ownerMoveMs} petLeftOverride={petRoomX+"%"} growthStage={currentGrowth.stage}
              onKidClick={()=>{}}
              onPetClick={reactToPetClick}/>
            {bathing&&[0,1,2,3].map(i=><div key={i} style={{position:"absolute",left:"calc("+petRoomX+"% + "+(i*24-36)+"px)",bottom:(14+i%2*10)+"%",zIndex:14,
              pointerEvents:"none",fontSize:isTablet?26:20,animation:"hUp "+(0.9+i*.2)+"s "+(i*.15)+"s infinite"}}>🫧</div>)}
            {poops.map((p,i)=><button key={p.key} className="btn" aria-label="清理便便" style={{position:"absolute",left:(56+i*34),bottom:18,zIndex:15,
              fontSize:22,background:"transparent",border:"none",boxShadow:"none"}} onClick={()=>{setPoops(ps=>ps.filter(x=>x.key!==p.key));setPetMood(m=>Math.min(100,m+10));Audio.clean();toast2("清乾淨了！🧹 +心情","#88cc88");}}>💩</button>)}
            {neglect.roomMess?<button className="btn" onClick={()=>{
              setNeglect(n=>({...n,roomMess:false,cost:0,level:n.needsBath?n.level:0}));Audio.clean();
              toast2(neglect.needsBath?"房間乾淨了！再幫"+profile.petName+"洗個澡吧 🛁":"房間恢復乾淨了！✨","#88cc88");
            }} style={{position:"absolute",right:10,bottom:8,zIndex:25,...bub(C.green,999),minHeight:44,padding:"7px 15px",
              fontSize:13,fontWeight:900,color:C.brown,border:"none"}}>
              🧹 一起整理
            </button>:neglect.needsBath||bathing?<button className="btn" data-room-bath onClick={bathPet} disabled={bathing}
              style={{position:"absolute",right:10,bottom:8,zIndex:25,...bub(bathing?"#A5D6E8":C.blue,999),minHeight:44,padding:"7px 15px",
              fontSize:13,fontWeight:900,color:C.brown,border:"none"}}>
              {bathing?"🫧 洗香香中":"🛁 幫牠洗澡"}
            </button>:<div style={{position:"absolute",right:12,bottom:9,fontSize:8,fontWeight:900,color:"rgba(80,45,15,.55)"}}>可以用下方工具照顧牠 💛</div>}
          </WorldSceneFrame>

          <div style={{marginBottom:10}}>
            <PetStatusPanel petMood={petMood} hunger={hunger}
              isTablet={isTablet}/>
          </div>

          <div style={{marginBottom:10}}>
            <button className="btn" onClick={()=>setShowFood(f=>!f)}
              style={{width:"100%",padding:isTablet?"12px 0":"11px 0",borderRadius:999,...bub(C.yellow),
                fontSize:isTablet?14:13,fontWeight:900,color:C.brown,border:"none",position:"relative"}}>
              🍎 餵食
              {FOODS.filter(f=>(backpack[f.id]||0)>0).reduce((a,f)=>a+(backpack[f.id]||0),0)>0&&
                <span style={{...bub(C.orange),position:"absolute",top:-4,right:-4,
                  borderRadius:999,width:18,height:18,fontSize:10,fontWeight:900,color:"#fff",
                  display:"flex",alignItems:"center",justifyContent:"center",border:"none"}}>
                  {FOODS.filter(f=>(backpack[f.id]||0)>0).reduce((a,f)=>a+(backpack[f.id]||0),0)}
                </span>}
            </button>
            {showFood&&<div style={{...cardS(C.card),padding:12,marginTop:8,animation:"bIn .3s"}}>
              {FOODS.filter(f=>(backpack[f.id]||0)>0).length===0
                ?<div style={{textAlign:"center",color:"#c0a080",fontWeight:800,fontSize:12,padding:8}}>
                  目前沒有食物，可以到商店買一點給寵物 💛
                </div>
                :<div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                  {FOODS.filter(f=>(backpack[f.id]||0)>0)
                    .sort((a,b)=>(b.id===pendingFeedItem?1:0)-(a.id===pendingFeedItem?1:0)).map(f=>(
                    <button key={f.id} className="btn" onClick={()=>{feedPet(f);setShowFood(false);}}
                    style={{...bub(f.id===pendingFeedItem?C.yellow:C.light),borderRadius:14,padding:"9px 5px",textAlign:"center",
                      border:f.id===pendingFeedItem?"2px solid "+C.orange:"none"}}>
                      <div style={{fontSize:22}}>{f.emoji}</div>
                      <div style={{fontSize:9,fontWeight:900,color:C.brown}}>{f.label}</div>
                      <FoodEffectInfo item={f} center/>
                      <div style={{fontSize:9,color:C.soft,fontWeight:800}}>x{backpack[f.id]}</div>
                      {f.id===pendingFeedItem&&<div style={{fontSize:9,color:C.brown,fontWeight:950,marginTop:3}}>餵給牠吃</div>}
                    </button>))}
                </div>}
            </div>}
          </div>

          <div style={{marginBottom:10}}>
            {[
              {title:"生活工具",items:[
                {icon:"📚",label:"書桌",sub:"抽紙條",fn:()=>{showJit("desk");openDeskSuggestion();}},
                {icon:"⏳",label:"專注",sub:"選時間",fn:()=>{showJit("focus");showRoomToolHint("focus","選一段時間，陪自己完成一件事情。");setModal("focus");}},
                {icon:"📔",label:"日記",sub:"寫心情",fn:()=>{setModal("calendar");showJit("diary");}},
                {icon:"🌟",label:activeWish?"願望":"許願",sub:activeWish?"修改願望":"寫下願望",fn:()=>{showJit("wish");setModal("roomWish");}},
              ]},
              {title:"收藏管理",items:[
                {icon:"👕",label:"衣櫃",sub:"換衣服",fn:()=>setModal("closet")},
                {icon:"🐾",label:"寵物配件",sub:"選配件",fn:()=>setModal("petAccessoryInfo")},
                {icon:"🎒",label:"背包",sub:"食物玩具",fn:()=>setModal("pack")},
              ]},
            ].map(section=>(
              <div key={section.title} style={{marginBottom:10}}>
                <div style={{fontSize:10,fontWeight:900,color:C.soft,margin:"0 0 6px 3px"}}>{section.title}</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat("+section.items.length+",1fr)",gap:8}}>
                  {section.items.map(a=>(
                    <button key={a.label} className="btn" onClick={a.fn}
                      style={{...bub(C.card,18),padding:isTablet?"11px 6px":"9px 4px",textAlign:"center",
                        border:"2px solid rgba(116,75,35,.10)",boxShadow:"0 3px 0 rgba(116,75,35,.06)"}}>
                      <div style={{fontSize:isTablet?24:21,marginBottom:3}}>{a.icon}</div>
                      <div style={{fontSize:isTablet?12:10,fontWeight:900,color:C.brown}}>{a.label}</div>
                      <div style={{fontSize:isTablet?9:7,fontWeight:800,color:C.soft,marginTop:2,lineHeight:1.25}}>{a.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{...cardS((wp&&wp.bg)||"linear-gradient(135deg,#FFFDE8,#FFF0C0)"),
            padding:14,marginBottom:10,position:"relative",minHeight:isTablet?320:260,display:"none"}}>
            <div style={{fontSize:11,color:C.soft,fontWeight:800,textAlign:"center",marginBottom:8}}>
              {profile.petName}的小房間 ✨
            </div>

            {/* 房間佈局 - 3欄 */}
            <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:8,alignItems:"center"}}>

              {/* 左欄 */}
              <div style={{display:"flex",flexDirection:"column",gap:8,alignItems:"flex-end"}}>
                {["tl","ml","bl"].map(slotId=>{
                  const item=ROOMITEMS.find(r=>r.id===equipped[slotId]);
                  const slotInfo=ROOM_SLOTS.find(s=>s.id===slotId);
                  return(
                    <div key={slotId} style={{
                      width:isTablet?64:50,height:isTablet?64:50,
                      background:"rgba(255,255,255,.35)",borderRadius:16,
                      display:"flex",flexDirection:"column",alignItems:"center",
                      justifyContent:"center",border:"2px dashed rgba(200,150,80,.3)",
                      cursor:item?"pointer":"default",
                      boxShadow:item?"0 3px 0 rgba(0,0,0,.08)":"none",
                      transition:"all .2s"}}
                      onClick={()=>{if(item)setEquipped(e=>({...e,[slotId]:undefined}));}}>
                      {item
                        ?<>
                          <span style={{fontSize:isTablet?28:22}}>{item.emoji}</span>
                          <span style={{fontSize:7,color:C.brown,fontWeight:900,marginTop:1}}>{item.label}</span>
                        </>
                        :<span style={{fontSize:10,color:"rgba(150,100,50,.4)",fontWeight:800}}>{slotInfo.label}</span>}
                    </div>);})}
              </div>

              {/* 中間 - 寵物 */}
              <div style={{textAlign:"center"}}>
                {poops.map((p,i)=>(
                  <span key={p.key} style={{fontSize:isTablet?22:18,cursor:"pointer",
                    display:"inline-block",margin:"0 2px"}}
                    onClick={()=>{setPoops(ps=>ps.filter(x=>x.key!==p.key));
                      setPetMood(m=>Math.min(100,m+10));Audio.clean();
                      toast2("清乾淨了！🧹 +心情","#88cc88");}}>💩</span>))}
                <div style={{position:"relative",display:"inline-block",cursor:"default"}}>
                  {speech&&<div style={{...bub(C.card),position:"absolute",top:-52,left:"50%",
                    transform:"translateX(-50%)",borderRadius:16,padding:"7px 13px",
                    fontSize:11,fontWeight:900,color:C.brown,whiteSpace:"nowrap",
                    animation:"bIn .3s",zIndex:10,border:"none",
                    boxShadow:"0 4px 12px rgba(0,0,0,.12)"}}>
                    {speech}
                    <div style={{position:"absolute",bottom:-7,left:"50%",transform:"translateX(-50%)",
                      width:0,height:0,borderLeft:"7px solid transparent",
                      borderRight:"7px solid transparent",borderTop:"7px solid #fff"}}/>
                  </div>}
                  <PetView petType={petType} level={lv.lv} hat={equipped.hat} neck={equipped.neck} back={equipped.back} body={equipped.body} floating={equipped.floating} acc={equipped.acc} growthStage={currentGrowth.stage}
                    hunger={hunger} mood={mood} eating={toyPlaying!==null} isNight={isNight} sleeping={neglect.sleeping} size={isTablet?0.72:0.58}/>
                </div>
                {toyPlaying&&<div style={{fontSize:24,animation:"float .5s infinite"}}>
                  {(TOYS.find(t=>t.id===toyPlaying)||{}).emoji}
                </div>}
                <div style={{fontSize:9,color:C.soft,fontWeight:800,marginTop:2}}>可以用下方工具照顧牠 💛</div>
              </div>

              {/* 右欄 */}
              <div style={{display:"flex",flexDirection:"column",gap:8,alignItems:"flex-start"}}>
                {["tr","mr","br"].map(slotId=>{
                  const item=ROOMITEMS.find(r=>r.id===equipped[slotId]);
                  const slotInfo=ROOM_SLOTS.find(s=>s.id===slotId);
                  return(
                    <div key={slotId} style={{
                      width:isTablet?64:50,height:isTablet?64:50,
                      background:"rgba(255,255,255,.35)",borderRadius:16,
                      display:"flex",flexDirection:"column",alignItems:"center",
                      justifyContent:"center",border:"2px dashed rgba(200,150,80,.3)",
                      cursor:item?"pointer":"default",
                      boxShadow:item?"0 3px 0 rgba(0,0,0,.08)":"none",
                      transition:"all .2s"}}
                      onClick={()=>{if(item)setEquipped(e=>({...e,[slotId]:undefined}));}}>
                      {item
                        ?<>
                          <span style={{fontSize:isTablet?28:22}}>{item.emoji}</span>
                          <span style={{fontSize:7,color:C.brown,fontWeight:900,marginTop:1}}>{item.label}</span>
                        </>
                        :<span style={{fontSize:10,color:"rgba(150,100,50,.4)",fontWeight:800}}>{slotInfo.label}</span>}
                    </div>);})}
              </div>
            </div>
          </div>

          {/* 玩具互動 */}
          {TOYS.filter(t=>owned.indexOf(t.id)>=0).length>0&&(
            <div style={{...cardS(C.card),padding:12,marginBottom:10}}>
              <div style={{fontSize:11,color:C.soft,fontWeight:900,marginBottom:8}}>玩具互動 🎮</div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {TOYS.filter(t=>owned.indexOf(t.id)>=0).map(t=>(
                  <button key={t.id} className="btn" onClick={()=>playToy(t)}
                    style={{...bub(toyPlaying===t.id?C.yellow:C.light),borderRadius:16,
                      padding:"8px 12px",fontSize:isTablet?13:11,fontWeight:900,color:C.brown,border:"none"}}>
                    {t.emoji} {t.label}
                  </button>))}
              </div>
            </div>)}

          {/* 換裝配件 */}
          {false&&OUTFITS.filter(o=>owned.indexOf(o.id)>=0).length>0&&(
            <div style={{...cardS(C.card),padding:12,marginBottom:10}}>
              <div style={{fontSize:11,color:C.soft,fontWeight:900,marginBottom:8}}>👗 換裝配件</div>
              <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                {OUTFITS.filter(o=>owned.indexOf(o.id)>=0).map(o=>{
                  const isEq=equipped[o.slot]===o.id;
                  return(
                    <button key={o.id} className="btn"
                      onClick={()=>setEquipped(e=>({...e,[o.slot]:e[o.slot]===o.id?undefined:o.id}))}
                      style={{...bub(isEq?C.yellow:C.light),borderRadius:14,padding:"8px 10px",
                        textAlign:"center",outline:isEq?"3px solid "+C.butter:"none",border:"none"}}>
                      <div style={{fontSize:22}}>{o.emoji}</div>
                      <div style={{fontSize:9,fontWeight:900,color:C.brown}}>{o.label}</div>
                      {isEq&&<div style={{fontSize:8,color:C.soft,fontWeight:900}}>穿戴中</div>}
                    </button>);})}
              </div>
            </div>)}

          {/* 我的裝飾儲藏間 */}
          {roomEdit&&ROOMITEMS.filter(i=>!i.locked&&owned.indexOf(i.id)>=0).length>0&&roomDecorDrawerOpen&&(
            <div style={{position:"fixed",left:"50%",bottom:isTablet?88:76,transform:"translateX(-50%)",
              width:"min(728px,calc(100vw - 20px))",maxHeight:"42vh",overflowY:"auto",zIndex:2600,
              ...cardS("rgba(255,255,255,.96)"),padding:12,border:"2px solid rgba(245,166,35,.24)",
              boxShadow:"0 -8px 28px rgba(80,50,20,.14)"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:10}}>
                <div>
                  <div style={{fontSize:14,fontWeight:900,color:C.brown}}>🏠 我的裝飾</div>
                  <div style={{fontSize:10,fontWeight:800,color:C.soft}}>點一下放進房間，放好後可拖動位置</div>
                </div>
                <button className="btn" onClick={()=>{setRoomEdit(false);setRoomDecorDrawerOpen(false);}}
                  style={{...bub(C.orange,999),minHeight:44,padding:"10px 14px",fontSize:12,fontWeight:900,color:"#fff",border:"none"}}>
                  ✓ 完成布置
                </button>
              </div>
              <div data-room-decor-category-tabs style={{display:"flex",gap:6,overflowX:"auto",paddingBottom:7,marginBottom:6}}>
                {[
                  ["all","全部"],["wp","壁紙"],["tl","左上"],["ml","左中"],["bl","左下"],["tr","右上"],["mr","右中"],["br","右下"],["rug","地毯"]
                ].map(([k,label])=><button key={k} className="btn" onClick={()=>setRoomDecorCategory(k)}
                  style={{...bub(roomDecorCategory===k?C.yellow:C.light,999),padding:"6px 10px",fontSize:10,fontWeight:950,color:C.brown,border:"none",whiteSpace:"nowrap"}}>{label}</button>)}
              </div>
              <div style={{display:"flex",gap:8,overflowX:"auto",paddingBottom:4}}>
                {ROOMITEMS.filter(i=>!i.locked&&i.type==="wp"&&owned.indexOf(i.id)>=0&&(roomDecorCategory==="all"||roomDecorCategory==="wp")).map(d=>{
                  const isEq=equipped.wp===d.id;
                  return <button key={d.id} className="btn" onClick={()=>setEquipped(e=>({...e,wp:isEq?undefined:d.id}))}
                    style={{...bub(isEq?C.yellow:C.light,16),padding:"9px 12px",minWidth:86,textAlign:"center",border:"none"}}>
                    <div style={{fontSize:22}}>{d.emoji}</div>
                    <div style={{fontSize:9,fontWeight:900,color:C.brown}}>{d.label}</div>
                    <div style={{fontSize:8,color:isEq?"#2a8a2a":C.soft,fontWeight:900}}>{isEq?"✓ 已放入":"放進房間"}</div>
                  </button>;
                })}
                {ROOMITEMS.filter(i=>!i.locked&&i.type==="dc"&&owned.indexOf(i.id)>=0&&(roomDecorCategory==="all"||roomDecorCategory===i.slot)).map(d=>{
                  const isPlaced=equipped[d.slot]===d.id;
                  return <button key={d.id} className="btn" onClick={()=>{
                    if(isPlaced){setSelectedRoomDecor(d.id);return;}
                    setEquipped(e=>({...e,[d.slot]:d.id}));
                    if(d.roomVisual&&!roomDecorPos[d.id]&&!roomDecorPos[d.slot])setRoomDecorPos(pos=>({...pos,[d.id]:{...d.roomVisual.defaultPosition}}));
                    setSelectedRoomDecor(d.id);toast2(d.emoji+" "+d.label+"放進房間了！","#88cc88");
                  }} style={{...bub(isPlaced?C.yellow:C.light,16),padding:"9px 10px",minWidth:86,textAlign:"center",border:"none",
                    outline:isPlaced?"3px solid "+C.butter:"none"}}>
                    <div style={{height:38,display:"flex",alignItems:"center",justifyContent:"center"}}><RoomItemArt item={d} thumb size={d.asset?38:34}/></div>
                    <div style={{fontSize:9,fontWeight:900,color:C.brown,marginTop:2}}>{d.label}</div>
                    <div style={{fontSize:8,color:isPlaced?"#2a8a2a":C.soft,fontWeight:900}}>{isPlaced?"✓ 已放入":"放進房間"}</div>
                  </button>;
                })}
              </div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginTop:10}}>
                <button className="btn" onClick={()=>{
                  if(confirm("要恢復所有裝飾的預設位置嗎？\n不會清除已購買或已放置的裝飾。"))setRoomDecorPos({});
                }} style={{...bub(C.light,999),minHeight:36,padding:"8px 12px",fontSize:11,fontWeight:900,color:C.soft,border:"none"}}>
                  恢復預設位置
                </button>
                <button className="btn" onClick={()=>setRoomDecorDrawerOpen(false)}
                  style={{...bub(C.card,999),minHeight:36,padding:"8px 12px",fontSize:11,fontWeight:900,color:C.brown,border:"none"}}>
                  收合
                </button>
              </div>
            </div>)}
          {roomEdit&&!roomDecorDrawerOpen&&<button className="btn" onClick={()=>setRoomDecorDrawerOpen(true)}
            style={{position:"fixed",left:"50%",bottom:isTablet?92:82,transform:"translateX(-50%)",zIndex:2600,
              ...bub(C.yellow,999),minHeight:44,padding:"10px 18px",fontSize:13,fontWeight:900,color:C.brown,border:"none"}}>
            🏠 打開我的裝飾
          </button>}
          {false&&roomEdit&&ROOMITEMS.filter(i=>!i.locked&&owned.indexOf(i.id)>=0).length>0&&(
            <div style={{...cardS(C.card),padding:12,marginBottom:10}}>
              {/* header */}
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
                <div style={{...bub(C.yellow,999),padding:"4px 12px",border:"none"}}>
                  <span style={{fontSize:12,fontWeight:900,color:C.brown}}>🏠 我的裝飾</span>
                </div>
                <div style={{fontSize:10,color:C.soft,fontWeight:800}}>
                  點裝飾放入房間，再點移除
                </div>
              </div>

              {/* 壁紙區 */}
              {ROOMITEMS.filter(i=>!i.locked&&i.type==="wp"&&owned.indexOf(i.id)>=0).length>0&&<>
                <div style={{fontSize:10,color:C.soft,fontWeight:900,marginBottom:7}}>🖼️ 壁紙</div>
                <div style={{display:"flex",gap:7,flexWrap:"wrap",marginBottom:12}}>
                  {ROOMITEMS.filter(i=>!i.locked&&i.type==="wp"&&owned.indexOf(i.id)>=0).map(d=>{
                    const isEq=equipped.wp===d.id;
                    return(
                      <button key={d.id} className="btn"
                        onClick={()=>setEquipped(e=>({...e,wp:isEq?undefined:d.id}))}
                        style={{...bub(isEq?C.yellow:C.light),borderRadius:14,
                          padding:"8px 12px",textAlign:"center",border:"none",
                          outline:isEq?"3px solid "+C.butter:"none",minWidth:64}}>
                        <div style={{fontSize:22}}>{d.emoji}</div>
                        <div style={{fontSize:9,fontWeight:900,color:C.brown}}>{d.label}</div>
                        {isEq
                          ?<div style={{fontSize:8,color:"#2a8a2a",fontWeight:900}}>✓ 已放入</div>
                          :<div style={{fontSize:8,color:C.soft,fontWeight:800}}>放進房間</div>}
                      </button>);})}
                </div>
              </>}

              {/* 位置裝飾區 - 按slot分組 */}
              {ROOM_SLOTS.map(slot=>{
                const slotItems=ROOMITEMS.filter(r=>!r.locked&&r.type==="dc"&&r.slot===slot.id&&owned.indexOf(r.id)>=0);
                if(slotItems.length===0)return null;
                const placed=ROOMITEMS.find(r=>!r.locked&&r.id===equipped[slot.id]);
                return(
                  <div key={slot.id} style={{marginBottom:12}}>
                    <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:7}}>
                      <div style={{fontSize:10,color:C.soft,fontWeight:900}}>📍{slot.label}</div>
                      {placed
                        ?<span style={{...bub(C.green,999),padding:"1px 8px",fontSize:9,
                          fontWeight:900,color:"#1a6a1a",border:"none"}}>
                          {placed.emoji} 已放置
                        </span>
                        :<span style={{...bub(C.light,999),padding:"1px 8px",fontSize:9,
                          fontWeight:800,color:C.soft,border:"none"}}>空位
                        </span>}
                    </div>
                    <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                      {slotItems.map(d=>{
                        const isPlaced=equipped[slot.id]===d.id;
                        return(
                          <button key={d.id} className="btn"
                            onClick={()=>{
                              setEquipped(e=>({...e,[slot.id]:isPlaced?undefined:d.id}));
                              if(!isPlaced)toast2(d.emoji+" "+d.label+"放進房間了！","#88cc88");
                            }}
                            style={{...bub(isPlaced?C.yellow:C.light),borderRadius:14,
                              padding:"9px 11px",textAlign:"center",border:"none",
                              outline:isPlaced?"3px solid "+C.butter:"none",minWidth:60}}>
                            <div style={{height:34,display:"flex",alignItems:"center",justifyContent:"center"}}>
                              <RoomItemArt item={d} thumb size={d.asset?36:34}/>
                            </div>
                            <div style={{fontSize:9,fontWeight:900,color:C.brown,marginTop:2}}>{d.label}</div>
                            {isPlaced
                              ?<div style={{fontSize:8,color:"#2a8a2a",fontWeight:900}}>✓ 放置中</div>
                              :<div style={{fontSize:8,color:C.soft,fontWeight:800}}>點擊放入</div>}
                          </button>);})}
                    </div>
                  </div>);})}
            </div>)}

          {/* 還沒有任何裝飾 */}
          {roomEdit&&ROOMITEMS.filter(i=>!i.locked&&owned.indexOf(i.id)>=0).length===0&&(
            <div style={{...cardS(C.light),padding:"18px 14px",textAlign:"center",marginBottom:10}}>
              <div style={{fontSize:32,marginBottom:8}}>🏠</div>
              <div style={{fontSize:13,fontWeight:900,color:C.brown,marginBottom:4}}>還沒有裝飾</div>
              <div style={{fontSize:11,color:C.soft,fontWeight:800}}>可以從底部「商店」購買裝飾後再回來佈置。</div>
            </div>)}
        </div>
      )}

      {/* ══════════ WISH ══════════ */}
      {false&&tab==="wish"&&(
        <div style={{padding:isTablet?"14px 22px 0":"10px 14px 0",
          maxWidth:isTablet?720:480,margin:"0 auto"}}>

          {/* star jar + points */}
          <div style={{...cardS(C.light),padding:"16px",marginBottom:12,
            display:"flex",alignItems:"center",justifyContent:"space-around"}}>
            <div style={{textAlign:"center"}}>
              <StarJar stars={wishHouseStars} size={isTablet?1.3:1}/>
              <div style={{fontSize:fs(10),color:C.soft,fontWeight:800,marginTop:4}}>我的星星罐</div>
            </div>
            <div style={{textAlign:"center"}}>
              <div style={{fontSize:fs(28),fontWeight:900,color:C.brown}}>⭐{points}</div>
              <div style={{fontSize:fs(11),color:C.soft,fontWeight:800}}>累積星星</div>
              {activeWish&&<div style={{fontSize:fs(10),color:points>=Number(activeWish.targetStars||activeWish.pts||0)?"#2a8a2a":"#d04040",
                fontWeight:900,marginTop:6}}>
                目標：{activeWish.label}<br/>
                {points>=Number(activeWish.targetStars||activeWish.pts||0)?"夠了！可以申請！":"還差"+(Number(activeWish.targetStars||activeWish.pts||0)-points)+"⭐"}
              </div>}
            </div>
          </div>

          {/* add wish */}
          <div style={{...cardS(C.card),padding:"14px 16px",marginBottom:12}}>
            <div style={{fontSize:fs(13),fontWeight:900,color:C.brown,marginBottom:10}}>✨ 許一個新願望</div>
            <div style={{display:"flex",gap:8,marginBottom:10}}>
              <input style={{...bub(C.light),borderRadius:16,padding:"9px 10px",
                width:46,fontSize:22,textAlign:"center",border:"none",flexShrink:0}}
                value={nWEmoji} onChange={e=>setNWEmoji(e.target.value)} maxLength={2}/>
              <input style={{...bub(C.light),borderRadius:16,padding:"9px 12px",flex:1,
                fontSize:fs(13),fontWeight:800,color:C.brown,border:"none"}}
                placeholder="我的願望是…" value={nWLabel} onChange={e=>setNWLabel(e.target.value)} maxLength={20}/>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
              <span style={{fontSize:fs(12),color:C.soft,fontWeight:800}}>我覺得需要：</span>
              {WISH_STAR_OPTIONS.map(v=><button key={v} className="btn" onClick={()=>setNWPts(v)}
                style={{...bub(nWPts===v?C.yellow:C.light,999),padding:"5px 9px",fontSize:fs(11),fontWeight:900,color:C.brown,border:"none"}}>
                {v}⭐
              </button>)}
              <button className="btn" onClick={()=>{
                if(!nWLabel.trim())return;
                createPersonalWish(nWLabel,nWEmoji);
                setNWLabel("");setNWEmoji("🌟");setNWPts(100);
              }} style={{...bub(C.orange),marginLeft:"auto",borderRadius:999,
                padding:"8px 16px",fontSize:fs(12),fontWeight:900,color:"#fff",border:"none",
                boxShadow:"0 4px 0 rgba(180,80,0,.2)"}}>送出！</button>
            </div>
          </div>

          {/* wish list - active */}
          {wishes.filter(w=>w.status===WISH_STATUS.ACTIVE).length>0&&<>
            <div style={{...bub(C.yellow),borderRadius:999,padding:"3px 14px",
              display:"inline-block",marginBottom:10}}>
              <span style={{fontSize:fs(12),fontWeight:900,color:C.brown}}>🌟 進行中的願望</span>
            </div>
            {wishes.filter(w=>w.status===WISH_STATUS.ACTIVE).map(w=>(
              <div key={w.id} style={{...cardS(C.card),padding:"13px 15px",marginBottom:9,
                display:"flex",alignItems:"center",gap:12}}>
                <span style={{fontSize:26}}>{w.emoji||"🌟"}</span>
                <div style={{flex:1}}>
                  <div style={{fontWeight:900,fontSize:fs(13),color:C.brown}}>{w.label}</div>
                  <div style={{marginTop:6,background:"rgba(0,0,0,.07)",borderRadius:99,height:9,overflow:"hidden"}}>
                    <div style={{width:Math.min(100,(Number(w.savingsStars||0)/Math.max(1,Number(w.targetStars||w.pts||1))*100))+"%",height:"100%",borderRadius:99,
                      background:"linear-gradient(90deg,"+C.butter+","+C.orange+")",transition:"width .5s"}}/>
                  </div>
                  <div style={{fontSize:fs(10),color:Number(w.savingsStars||0)>=Number(w.targetStars||w.pts||0)?"#2a8a2a":"#d04040",fontWeight:800,marginTop:3}}>
                    {w.savingsStars||0}⭐ / {w.targetStars||w.pts}⭐ {Number(w.savingsStars||0)>=Number(w.targetStars||w.pts||0)?"✓ 夠了！":""}</div>
                </div>
                {Number(w.savingsStars||0)>=Number(w.targetStars||w.pts||0)&&(
                  <button className="btn" onClick={()=>{
                    setWishes(ws=>normalizeWishesV13(ws).map(x=>x.id===w.id?{...x,status:WISH_STATUS.READY_FOR_PARENT}:x));
                    toast2("告訴爸爸媽媽願望已經存滿了 🌠","#b35cf8");
                  }} style={{...bub(C.orange),borderRadius:999,padding:"8px 13px",
                    fontSize:fs(11),fontWeight:900,color:"#fff",border:"none"}}>申請！</button>)}
              </div>))}
          </>}

          {/* pending */}
          {wishes.filter(w=>w.status===WISH_STATUS.READY_FOR_PARENT||w.status===WISH_STATUS.WAITING_PARENT_APPROVAL||w.status===WISH_STATUS.CHANGE_REQUESTED).length>0&&<>
            <div style={{...bub(C.peach),borderRadius:999,padding:"3px 14px",
              display:"inline-block",marginBottom:10,marginTop:4}}>
              <span style={{fontSize:fs(12),fontWeight:900,color:C.brown}}>⏳ 等待爸媽確認</span>
            </div>
            {wishes.filter(w=>w.status===WISH_STATUS.READY_FOR_PARENT||w.status===WISH_STATUS.WAITING_PARENT_APPROVAL||w.status===WISH_STATUS.CHANGE_REQUESTED).map(w=>(
              <div key={w.id} style={{...cardS(C.peach),padding:"12px 15px",marginBottom:8,
                display:"flex",alignItems:"center",gap:12}}>
                <span style={{fontSize:24}}>{w.emoji||"🌟"}</span>
                <div style={{flex:1}}>
                  <div style={{fontWeight:900,fontSize:fs(12),color:C.brown}}>{w.label}</div>
                  <div style={{fontSize:fs(10),color:C.soft,fontWeight:800}}>等爸媽設定星星並陪伴確認…</div>
                </div>
                <span style={{fontSize:20}}>⏳</span>
              </div>))}
          </>}

          {/* done */}
          {wishes.filter(w=>w.status===WISH_STATUS.COMPLETED).length>0&&<>
            <div style={{...bub(C.green),borderRadius:999,padding:"3px 14px",
              display:"inline-block",marginBottom:10,marginTop:4}}>
              <span style={{fontSize:fs(12),fontWeight:900,color:C.brown}}>🎉 已實現的願望</span>
            </div>
            {wishes.filter(w=>w.status===WISH_STATUS.COMPLETED).map(w=>(
              <div key={w.id} style={{...cardS(C.green),padding:"12px 15px",marginBottom:8,
                display:"flex",alignItems:"center",gap:12,opacity:.8}}>
                <span style={{fontSize:24}}>{w.emoji||"🌟"}</span>
                <div style={{flex:1}}>
                  <div style={{fontWeight:900,fontSize:fs(12),color:C.brown}}>{w.label}</div>
                  <div style={{fontSize:fs(10),color:"#2a8a2a",fontWeight:800}}>願望成真了！🎉</div>
                </div>
                <span style={{fontSize:20}}>✅</span>
              </div>))}
          </>}

          {wishes.length===0&&<div style={{textAlign:"center",padding:30}}>
            <div style={{fontSize:40,marginBottom:10}}>🌟</div>
            <div style={{fontSize:fs(14),fontWeight:900,color:C.brown,marginBottom:6}}>還沒有願望</div>
            <div style={{fontSize:fs(11),color:C.soft,fontWeight:800}}>許一個願望，努力存星星吧！</div>
          </div>}
        </div>
      )}

      {/* ══════════ PHONE ══════════ */}
      {modal==="phone"&&(
        <div data-phone-overlay onClick={()=>{setPhoneItemDetail(null);setPhoneAchievementDetail(null);setModal(null);}}
          style={{position:"fixed",inset:0,zIndex:80,background:"rgba(58,42,28,.28)",
            backdropFilter:"blur(4px)",display:"flex",alignItems:"flex-end",justifyContent:"center",
            padding:"0 14px calc(env(safe-area-inset-bottom, 0px) + 14px)"}}>
          <div data-phone-device onClick={e=>e.stopPropagation()}
            style={{width:"min(460px,92vw)",maxHeight:"min(760px,90vh)",borderRadius:38,padding:"14px 14px 18px",
              background:"linear-gradient(180deg,#FFF8EA,#F9E7C7)",border:"4px solid rgba(116,75,35,.16)",
              boxShadow:"0 24px 60px rgba(58,42,28,.25), inset 0 0 0 2px rgba(255,255,255,.55)",
              animation:"slideUp .24s ease-out"}}>
            <div style={{height:18,display:"flex",justifyContent:"center",alignItems:"center",position:"relative",marginBottom:8}}>
              <div style={{width:74,height:6,borderRadius:999,background:"rgba(116,75,35,.20)"}}/>
              <button className="btn" onClick={()=>{setPhoneItemDetail(null);setPhoneAchievementDetail(null);setModal(null);}} aria-label="關閉手機"
                style={{position:"absolute",right:0,top:-9,width:38,height:38,borderRadius:999,
                  border:"none",background:"rgba(255,255,255,.76)",color:C.brown,fontWeight:950,fontSize:18}}>×</button>
            </div>
            <div style={{borderRadius:28,background:"linear-gradient(180deg,#DFF4FF 0%,#FFF3C5 54%,#DDF4C8 100%)",
              padding:"16px 14px 18px",boxShadow:"inset 0 0 0 2px rgba(255,210,140,.22)",position:"relative",overflow:"hidden",
              minHeight:"min(610px,76vh)",display:"flex",flexDirection:"column"}}>
              <div style={{position:"absolute",left:18,top:46,fontSize:24,opacity:.38,pointerEvents:"none"}}>☁️</div>
              <div style={{position:"absolute",right:20,top:76,fontSize:18,opacity:.42,pointerEvents:"none"}}>✨</div>
              <div style={{position:"absolute",left:"50%",bottom:-16,transform:"translateX(-50%)",width:"120%",height:64,
                background:"rgba(140,205,120,.28)",borderRadius:"50% 50% 0 0",pointerEvents:"none"}}/>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                {phoneScreen==="home"
                  ?<div style={{display:"flex",gap:5}}>
                    <span style={{width:8,height:8,borderRadius:999,background:"#FFB3C6",display:"block"}}/>
                    <span style={{width:8,height:8,borderRadius:999,background:"#FFE566",display:"block"}}/>
                    <span style={{width:8,height:8,borderRadius:999,background:"#B7E4C7",display:"block"}}/>
                  </div>
                  :<button className="btn" onClick={()=>{playTap();setPhoneItemDetail(null);setPhoneAchievementDetail(null);setPhoneScreen("home");}}
                    style={{...bub("rgba(255,255,255,.68)",999),border:"none",padding:"7px 11px",fontSize:12,fontWeight:950,color:C.brown}}>
                    ‹ 返回
                  </button>}
                <div style={{fontSize:phoneScreen==="home"?24:15,fontWeight:950,color:C.brown}}>
                  {phoneScreen==="home"?"📱":phoneScreen==="pack"?"🎒 背包":phoneScreen==="achievements"?"🏅 成就":phoneScreen==="owner"?"👧 小主人":phoneScreen==="pet"?"🐾 寵物":phoneScreen==="settings"?"⚙️ 家長設定":"❓ 教學"}
                </div>
              </div>
              <div style={{position:"relative",zIndex:2,flex:1,overflowY:"auto",paddingRight:2}}>
                {phoneScreen==="home"&&<div data-phone-app-grid style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}>
                  {[
                    {icon:"🎒",label:"背包",tone:"#FFE9A8",screen:"pack",dot:false},
                    {icon:"🏅",label:"成就",tone:"#FFE0EC",screen:"achievements",dot:achievements.length>0},
                    {icon:"👧",label:"小主人",tone:"#DDF4FF",screen:"owner",dot:false},
                    {icon:"🐾",label:"寵物",tone:"#DDF7E5",screen:"pet",dot:false},
                    {icon:"⚙️",label:"家長設定",tone:"#E8E2FF",screen:"settings",dot:cloudWaiting},
                    {icon:"❓",label:"教學",tone:"#FFF6D5",screen:"tutorial",dot:false},
                  ].map(a=><button key={a.label} className="btn" onClick={()=>{playTap();setPhoneItemDetail(null);setPhoneAchievementDetail(null);setPhoneScreen(a.screen);}}
                    style={{border:"none",borderRadius:24,background:"rgba(255,255,255,.46)",padding:"12px 8px",
                      minHeight:92,boxShadow:"none",display:"flex",flexDirection:"column",
                      alignItems:"center",justifyContent:"center",gap:7,color:C.brown}}>
                    <span style={{width:54,height:54,borderRadius:18,background:a.tone,display:"flex",alignItems:"center",justifyContent:"center",
                      fontSize:30,boxShadow:"0 6px 0 rgba(116,75,35,.10)",position:"relative"}}>
                      {a.icon}
                      {a.dot&&<span style={{position:"absolute",right:-1,top:-1,width:12,height:12,borderRadius:999,background:"#FF7A8A",
                        border:"2px solid #fff",boxShadow:"0 2px 0 rgba(116,75,35,.10)"}}/>}
                    </span>
                    <span style={{fontSize:fs(12),fontWeight:950,lineHeight:1.25}}>{a.label}</span>
                  </button>)}
                </div>}

                {phoneScreen==="pack"&&<div>
                  {phoneItemDetail?(()=>{
                    const item=phoneItemDetail.type==="food"
                      ?FOODS.find(f=>f.id===phoneItemDetail.id)
                      :TOYS.find(t=>t.id===phoneItemDetail.id);
                    if(!item){setTimeout(()=>setPhoneItemDetail(null),0);return null;}
                    const qty=phoneItemDetail.type==="food"?(backpack[item.id]||0):(owned.indexOf(item.id)>=0?1:0);
                    return <div style={{...bub("rgba(255,255,255,.58)",22),padding:"16px 14px",border:"none",textAlign:"center"}}>
                      <div style={{fontSize:46,marginBottom:6}}>{item.emoji}</div>
                      <div style={{fontSize:17,fontWeight:950,color:C.brown,marginBottom:5}}>{item.label}</div>
                      {phoneItemDetail.type==="food"
                        ?<><FoodEffectInfo item={item} center/><div style={{fontSize:11,fontWeight:900,color:C.soft,marginTop:4}}>背包 x{qty}</div></>
                        :<div style={{fontSize:11,fontWeight:900,color:"#9060d0",marginTop:4}}>❤️ 心情 +{item.joy}</div>}
                      <div style={{fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.7,margin:"12px 0"}}>
                        {phoneItemDetail.type==="food"
                          ?"帶到房間後，再按「餵給牠吃」才會使用。"
                          :"玩具可以陪寵物玩一下，完整玩具互動留到下一版慢慢補。"}
                      </div>
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                        <button className="btn" onClick={()=>{playTap();setPhoneItemDetail(null);}}
                          style={{...bub(C.light,999),border:"none",padding:"11px 0",fontSize:12,fontWeight:950,color:C.soft}}>回背包</button>
                        {phoneItemDetail.type==="food"
                          ?<button className="btn" disabled={qty<=0} onClick={()=>{
                            if(qty<=0)return;
                            setPendingFeedItem(item.id);
                            setShowFood(true);
                            setTab("room");
                            setPhoneItemDetail(null);
                            setModal(null);
                            toast2("已帶到房間，準備餵給牠吃 🍎",C.yellow);
                          }} style={{...bub(qty>0?C.orange:C.light,999),border:"none",padding:"11px 0",fontSize:12,fontWeight:950,color:qty>0?"#fff":C.soft,opacity:qty>0?1:.55}}>
                            帶去餵寵物
                          </button>
                          :<button className="btn" onClick={()=>playToy(item)}
                            style={{...bub("#D4B0FF",999),border:"none",padding:"11px 0",fontSize:12,fontWeight:950,color:"#fff"}}>
                            一起玩
                          </button>}
                      </div>
                    </div>;
                  })():<>
                    {FOODS.filter(f=>(backpack[f.id]||0)>0).length>0&&<>
                      <div style={{fontSize:11,color:C.soft,fontWeight:900,marginBottom:8}}>🍎 食物</div>
                      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
                        {FOODS.filter(f=>(backpack[f.id]||0)>0).map(f=><button key={f.id} className="btn" onClick={()=>setPhoneItemDetail({type:"food",id:f.id})}
                          style={{...bub("rgba(255,255,255,.56)",16),padding:"9px 5px",textAlign:"center",border:"none"}}>
                          <div style={{fontSize:24}}>{f.emoji}</div><div style={{fontSize:10,fontWeight:900,color:C.brown}}>{f.label}</div>
                          <FoodEffectInfo item={f} center/><div style={{fontSize:10,color:C.soft,fontWeight:800}}>x{backpack[f.id]}</div>
                        </button>)}
                      </div>
                    </>}
                    {TOYS.filter(t=>owned.indexOf(t.id)>=0).length>0&&<>
                      <div style={{fontSize:11,color:C.soft,fontWeight:900,marginBottom:8}}>🧸 玩具</div>
                      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                        {TOYS.filter(t=>owned.indexOf(t.id)>=0).map(t=><button key={t.id} className="btn" onClick={()=>setPhoneItemDetail({type:"toy",id:t.id})}
                          style={{...bub("rgba(255,255,255,.56)",16),padding:"9px 5px",textAlign:"center",border:"none"}}>
                          <div style={{fontSize:24}}>{t.emoji}</div><div style={{fontSize:10,fontWeight:900,color:C.brown}}>{t.label}</div>
                          <div style={{fontSize:9,color:"#9060d0",fontWeight:900}}>心情 +{t.joy}</div>
                        </button>)}
                      </div>
                    </>}
                    {FOODS.filter(f=>(backpack[f.id]||0)>0).length===0&&TOYS.filter(t=>owned.indexOf(t.id)>=0).length===0&&
                      <div style={{textAlign:"center",color:C.soft,fontWeight:900,fontSize:13,padding:20}}>背包是空的，之後可以把食物和玩具收在這裡 🎒</div>}
                  </>}
                </div>}

                {phoneScreen==="achievements"&&<div>
                  {phoneAchievementDetail?(()=>{
                    const a=ACHIEVEMENTS.find(x=>x.id===phoneAchievementDetail);
                    const unlocked=a&&achievements.indexOf(a.id)>=0;
                    if(!a){setTimeout(()=>setPhoneAchievementDetail(null),0);return null;}
                    return <div style={{...bub("rgba(255,255,255,.58)",22),padding:"16px 14px",border:"none",textAlign:"center"}}>
                      <div style={{fontSize:48,marginBottom:6,filter:unlocked?"none":"grayscale(1)",opacity:unlocked?1:.42}}>{unlocked?a.icon:"🔒"}</div>
                      <div style={{fontSize:17,fontWeight:950,color:C.brown,marginBottom:6}}>{unlocked?a.label:"還沒解鎖"}</div>
                      <div style={{fontSize:11,fontWeight:850,color:C.soft,lineHeight:1.7,marginBottom:14}}>
                        {unlocked?(a.desc||"這是一段被收藏起來的小成就。"):"繼續陪寵物完成每天的小約定，之後就有機會收集到。"}
                      </div>
                      <button className="btn" onClick={()=>{playTap();setPhoneAchievementDetail(null);}}
                        style={{...bub(C.light,999),width:"100%",border:"none",padding:"11px 0",fontSize:12,fontWeight:950,color:C.soft}}>回成就收藏</button>
                    </div>;
                  })():<>
                    <div style={{...bub("rgba(255,255,255,.52)",18),padding:"10px 12px",fontSize:12,fontWeight:900,color:C.brown,marginBottom:10,border:"none"}}>
                      已收集 {achievements.length} / {ACHIEVEMENTS.length}
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
                      {ACHIEVEMENTS.map(a=>{
                        const unlocked=achievements.indexOf(a.id)>=0;
                        return <button key={a.id} className="btn" onClick={()=>setPhoneAchievementDetail(a.id)}
                          style={{...bub(unlocked?C.yellow:"rgba(255,255,255,.42)",15),aspectRatio:"1",border:"none",opacity:unlocked?1:.58,
                          display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,position:"relative",filter:unlocked?"none":"grayscale(1)"}}>
                          {unlocked?a.icon:"🏅"}{!unlocked&&<span style={{position:"absolute",right:4,bottom:3,fontSize:9}}>🔒</span>}
                        </button>;
                      })}
                    </div>
                  </>}
                </div>}

                {phoneScreen==="owner"&&<div style={{textAlign:"center"}}>
                  <div style={{height:190,display:"flex",alignItems:"flex-end",justifyContent:"center",marginBottom:10}}>
                    <ActiveKid gender={profile.gender||"girl"} outfitId={equipped.outfit} size={1.08}/>
                  </div>
                  <div style={{fontSize:16,fontWeight:950,color:C.brown,marginBottom:4}}>{profile.kidName}</div>
                  <div style={{fontSize:11,fontWeight:850,color:C.soft,marginBottom:12}}>切換小主人請使用右上角設定</div>
                </div>}

                {phoneScreen==="pet"&&<div style={{textAlign:"center"}}>
                  <div style={{height:185,display:"flex",alignItems:"flex-end",justifyContent:"center",marginBottom:10}}>
                    <PetView petType={petType} mood={mood} hunger={hunger} size={1.05} isNight={false} sleeping={false}
                      hat={equipped.hat||equipped.petHat} neck={equipped.neck||equipped.petNeck} body={equipped.body||equipped.petBody} back={equipped.back||equipped.petBack} floating={equipped.floating}/>
                  </div>
                  <div style={{fontSize:16,fontWeight:950,color:C.brown,marginBottom:4}}>{profile.petName}</div>
                  <div style={{fontSize:11,fontWeight:850,color:C.soft,marginBottom:12}}>已擁有的寵物可直接切換；新夥伴需要迎接</div>
                  <button className="btn" onClick={()=>{setModal("chpet2");}}
                    style={{...bub(C.orange,999),border:"none",padding:"12px 18px",fontSize:13,fontWeight:950,color:"#fff"}}>
                    切換寵物
                  </button>
                </div>}

                {phoneScreen==="settings"&&<div>
                  <div style={{...bub("rgba(255,255,255,.52)",18),padding:"12px",marginBottom:10,border:"none"}}>
                    <div style={{fontSize:13,fontWeight:950,color:C.brown}}>帳號與家長功能</div>
                    <div style={{fontSize:10,fontWeight:850,color:C.soft,marginTop:3}}>
                      Google：{googleConnected?"已連結":"尚未連結"}　Cloud Save：{cloudSaveState&&cloudSaveState.status?cloudSaveState.status:"local-only"}
                    </div>
                  </div>
                  <button className="btn" onClick={()=>{setParentInitialTab("reset");setModal("parent");}}
                    style={{...bub(C.orange,999),width:"100%",border:"none",padding:"12px 0",fontSize:13,fontWeight:950,color:"#fff"}}>
                    開啟家長設定
                  </button>
                </div>}

                {phoneScreen==="tutorial"&&<div>
                  {Object.keys(JIT_TUTORIALS).map(k=>{
                    const h=JIT_TUTORIALS[k];
                    return <button key={k} className="btn" onClick={()=>{setHelpTopicForce(true);setHelpTopic(k);}}
                      style={{...bub("rgba(255,255,255,.52)",16),width:"100%",padding:"11px 12px",marginBottom:8,border:"none",
                        display:"flex",alignItems:"center",gap:10,textAlign:"left"}}>
                      <span style={{fontSize:20}}>{h.icon}</span>
                      <span style={{fontSize:12,fontWeight:950,color:C.brown}}>{h.title}</span>
                    </button>;
                  })}
                </div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {modal==="phoneAchievements"&&<Overlay onClose={()=>setModal(null)}>
        <div style={{fontSize:42,textAlign:"center",marginBottom:8}}>🏅</div>
        {Sh("成就")}
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:14}}>
          {ACHIEVEMENTS.map(a=>{
            const unlocked=achievements.indexOf(a.id)>=0;
            return <button key={a.id} className="btn" onClick={()=>setModal("ach-"+a.id)}
              style={{...bub(unlocked?C.yellow:"#F0E8D0",15),aspectRatio:"1",border:"none",opacity:unlocked?1:.38,
                display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,position:"relative"}}>
              {a.icon}
              {!unlocked&&<span style={{position:"absolute",right:4,bottom:3,fontSize:9}}>🔒</span>}
            </button>;
          })}
        </div>
        <button className="btn" onClick={()=>setModal("phone")}
          style={{...bub(C.light,999),width:"100%",padding:"12px 0",fontSize:13,fontWeight:900,color:C.soft,border:"none"}}>
          回手機
        </button>
      </Overlay>}

      {/* ══════════ NAV ══════════ */}
      <div data-bottom-navigation style={{position:"fixed",bottom:"calc(env(safe-area-inset-bottom, 0px) + 12px)",left:0,right:0,maxWidth:768,margin:"0 auto",
        background:"rgba(255,251,240,.97)",backdropFilter:"blur(14px)",
        borderTop:"2px solid rgba(255,210,140,.28)",
        display:"flex",padding:isTablet?"6px 16px":"4px 8px",
        paddingBottom:isTablet?6:5,gap:4,
        height:isTablet?84:70,alignItems:"center"}}>
        {NAVS.map(n=>(
          <button key={n.k} className="btn" onClick={()=>{
            playTap();
            if(n.k==="phone"){
              setPhoneScreen("home");
              setModal("phone");
              return;
            }
            goTab(n.k);
          }}
            style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",
              justifyContent:"center",gap:2,
              padding:isTablet?"10px 0":"7px 0",
              ...bub((tab===n.k||(n.k==="map"&&(tab==="park"||tab==="forest"||modal==="shop"||modal==="mysteryForest"||modal==="forestSudoku"))||(n.k==="phone"&&(modal==="phone"||modal==="phoneAchievements")))?C.yellow:"transparent"),
              borderRadius:(tab===n.k||(n.k==="map"&&(tab==="park"||tab==="forest"||modal==="shop"||modal==="mysteryForest"||modal==="forestSudoku"))||(n.k==="phone"&&(modal==="phone"||modal==="phoneAchievements")))?999:0,
              boxShadow:(tab===n.k||(n.k==="map"&&(tab==="park"||tab==="forest"||modal==="shop"||modal==="mysteryForest"||modal==="forestSudoku"))||(n.k==="phone"&&(modal==="phone"||modal==="phoneAchievements")))?"0 4px 0 rgba(0,0,0,.08)":"none",
              border:"none",color:C.brown,
              fontSize:isTablet?12:9,fontWeight:900,
              margin:(tab===n.k||(n.k==="map"&&(tab==="park"||tab==="forest"||modal==="shop"||modal==="mysteryForest"||modal==="forestSudoku"))||(n.k==="phone"&&(modal==="phone"||modal==="phoneAchievements")))?"2px 2px":"0",
              minHeight:isTablet?60:48}}>
            <span style={{fontSize:isTablet?26:20}}>{n.icon}</span>
            {n.l}
          </button>))}
      </div>
    </div>);
}

class AppErrorBoundary extends React.Component{
  constructor(props){
    super(props);
    this.state={hasError:false};
  }
  static getDerivedStateFromError(){
    return {hasError:true};
  }
  componentDidCatch(error,info){
    console.error("[Boot] react_fatal", error, info);
  }
  render(){
    if(this.state.hasError){
      return <div style={{minHeight:"100vh",background:"#FFFBF0",display:"flex",alignItems:"center",justifyContent:"center",
        padding:24,fontFamily:"'Nunito',system-ui,sans-serif",color:"#6B4E2E"}}>
        <div style={{maxWidth:360,width:"100%",borderRadius:28,background:"rgba(255,255,255,.88)",
          boxShadow:"0 12px 30px rgba(116,75,35,.14)",padding:22,textAlign:"center"}}>
          <div style={{fontSize:40,marginBottom:8}}>🏡</div>
          <div style={{fontSize:18,fontWeight:950,marginBottom:8}}>載入遇到問題</div>
          <div style={{fontSize:13,fontWeight:800,opacity:.75,lineHeight:1.6,marginBottom:16}}>
            本機資料仍安全保留。請重新整理一次，回到寵物習慣王國。
          </div>
          <button className="btn" onClick={()=>window.location.reload()}
            style={{border:"none",borderRadius:999,background:"#F5A623",color:"#fff",fontWeight:950,
              padding:"12px 22px",boxShadow:"0 5px 0 rgba(116,75,35,.14)"}}>
            重新整理
          </button>
        </div>
      </div>;
    }
    return this.props.children;
  }
}

const root=ReactDOM.createRoot(document.getElementById("root"));
root.render(React.createElement(AppErrorBoundary,null,React.createElement(FamilyRoot)));
