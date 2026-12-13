export const APPROACHES=[{id:'north',label:'North',phase:'A'},{id:'south',label:'South',phase:'A'},{id:'east',label:'East',phase:'B'},{id:'west',label:'West',phase:'B'}];
export const DAY_TYPES=['School day','Non-school weekday','Saturday','Sunday','Holiday'];
export const DEFAULT_CONSTRAINTS=Object.freeze({minGreen:15,maxGreen:120,maxCycle:180,maxRed:150,yellowA:1,yellowB:1,allRedA:1,allRedB:1,startupLoss:2,minPedestrian:0,candidateStep:1});
export const BASELINE=Object.freeze({greenA:42,greenB:30,yellowA:1,yellowB:1,allRedA:1,allRedB:1});
const ARRIVAL_PRESETS={
  'School day':[
    [16,14,11,9],[12,11,9,8],[9,8,7,6],[9,8,7,6],[19,16,14,11],[112,97,83,68],
    [363,316,269,222],[508,443,377,312],[459,400,340,281],[347,302,258,213],[338,294,251,207],[353,308,262,217],
    [388,338,287,237],[329,286,244,201],[338,294,251,207],[388,338,287,237],[434,378,322,266],[499,435,370,306],
    [412,359,306,253],[279,243,207,171],[192,167,143,118],[121,105,90,74],[68,59,51,42],[37,32,28,23]
  ],
  'Non-school weekday':[
    [16,14,11,9],[12,11,9,8],[9,8,7,6],[9,8,7,6],[19,16,14,11],[93,81,69,57],
    [273,238,202,167],[406,354,301,249],[391,340,290,239],[332,289,246,203],[338,294,251,207],[335,292,248,205],
    [369,321,274,226],[313,273,232,192],[322,281,239,198],[347,302,258,213],[391,340,290,239],[425,370,315,260],
    [369,321,274,226],[267,232,198,163],[192,167,143,118],[121,105,90,74],[68,59,51,42],[37,32,28,23]
  ],
  Saturday:[
    [22,19,16,13],[16,14,11,9],[12,11,9,8],[12,11,9,8],[19,16,14,11],[68,59,51,42],
    [171,149,126,104],[242,211,179,148],[291,254,216,179],[313,273,232,192],[335,292,248,205],[329,286,244,201],
    [378,329,281,232],[338,294,251,207],[338,294,251,207],[369,321,274,226],[388,338,287,237],[347,302,258,213],
    [301,262,223,184],[236,205,175,144],[174,151,129,106],[115,100,85,70],[68,59,51,42],[37,32,28,23]
  ],
  Sunday:[
    [16,14,11,9],[12,11,9,8],[9,8,7,6],[9,8,7,6],[16,14,11,9],[62,54,46,38],
    [192,167,143,118],[313,273,232,192],[347,302,258,213],[313,273,232,192],[304,265,225,186],[329,286,244,201],
    [397,346,294,243],[338,294,251,207],[319,278,237,196],[326,284,241,199],[313,273,232,192],[397,346,294,243],
    [313,273,232,192],[217,189,161,133],[149,130,110,91],[96,84,71,59],[59,51,44,36],[31,27,23,19]
  ],
  Holiday:[
    [16,14,11,9],[9,8,7,6],[9,8,7,6],[9,8,7,6],[16,14,11,9],[53,46,39,32],
    [164,143,122,101],[267,232,198,163],[295,257,218,180],[267,232,198,163],[260,227,193,160],[279,243,207,171],
    [338,294,251,207],[288,251,214,177],[273,238,202,167],[276,240,205,169],[267,232,198,163],[338,294,251,207],
    [267,232,198,163],[186,162,138,114],[127,111,94,78],[84,73,62,51],[50,43,37,30],[28,24,21,17]
  ]
};
export function demoHour(hour,dayType='School day'){const arrivals=ARRIVAL_PRESETS[dayType]?.[hour];if(!arrivals)throw new RangeError(`No default arrival preset exists for ${dayType} at hour ${hour}.`);return{hour,observedSeconds:3600,source:'Synthetic demonstration',date:'',approaches:Object.fromEntries(APPROACHES.map((a,i)=>[a.id,{initialQueue:2,arrivals:arrivals[i],departures:null,redArrivals:null,greenArrivals:null,clearanceArrivals:null,lanes:1,headwaySeconds:2,headwaySource:'Assumption: 2.0 s/vehicle/lane',redSeconds:35,greenSeconds:42,yellowSeconds:3}]))};}
const freshProfile=(dayType,id)=>({id,name:dayType==='School day'?'Weekday / School day':dayType,dayType,isDemo:true,observations:Array.from({length:24},(_,h)=>demoHour(h,dayType)),plans:Array(24).fill(null),results:Array(24).fill(null),stale:false});
export function makeDemoState(){const profiles=DAY_TYPES.map((day,i)=>freshProfile(day,['demo-school','demo-weekday','demo-saturday','demo-sunday','demo-holiday'][i]));const active=profiles[0];return{profileName:active.name,dayType:active.dayType,profileId:active.id,isDemo:true,profiles,intersection:{type:'four-way',rightHandTraffic:true,movements:'straight-through',approaches:Object.fromEntries(APPROACHES.map(a=>[a.id,{lanes:1,laneStorage:50}]))},constraints:{...DEFAULT_CONSTRAINTS},baseline:{...BASELINE},observations:structuredClone(active.observations),plans:Array(24).fill(null),results:Array(24).fill(null),stale:false,activeHour:7,appliedPlan:null,runs:[],simulation:{running:false,paused:false,elapsed:0,seed:271828,speed:1,mode:'optimized',snapshot:null},createdAt:new Date().toISOString(),revision:1};}
let state=makeDemoState();const listeners=new Set();
export function getState(){return state;}export function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}function notify(){for(const fn of listeners)fn(state);}
function saveActiveProfile(next){if(!next.profiles)return;const i=next.profiles.findIndex(p=>p.id===next.profileId);if(i>=0)next.profiles[i]={...next.profiles[i],name:next.profileName,dayType:next.dayType,isDemo:next.isDemo,observations:structuredClone(next.observations),plans:structuredClone(next.plans),results:structuredClone(next.results),stale:next.stale};}
function notifyAndSave(next){saveActiveProfile(next);state=next;notify();}
export function update(mutator,{stale=true}={}){const next=structuredClone(state);mutator(next);next.revision++;if(stale){next.stale=true;next.results=next.results.map(r=>r?{...r,status:'stale'}:null);}notifyAndSave(next);return state;}
export function setState(next){notifyAndSave(next);}
export function setHour(hour){if(Number.isInteger(hour)&&hour>=0&&hour<24){state.activeHour=hour;notify();}}
export function activateProfile(dayType){if(dayType===state.dayType)return;const next=structuredClone(state);saveActiveProfile(next);const p=next.profiles?.find(x=>x.dayType===dayType);if(!p)return;next.profileName=p.name;next.dayType=p.dayType;next.profileId=p.id;next.isDemo=p.isDemo;next.observations=structuredClone(p.observations);next.plans=structuredClone(p.plans);next.results=structuredClone(p.results);next.stale=p.stale;next.appliedPlan=null;next.simulation={running:false,paused:false,elapsed:0,seed:271828,speed:1,mode:'optimized',snapshot:null};next.revision++;state=next;notify();}
export function resetState(){state=makeDemoState();notify();}
export function replaceFromImport(imported){state=imported;state.revision=(state.revision||0)+1;if(!Array.isArray(state.profiles))state.profiles=[];saveActiveProfile(state);notify();}
export function saveObservation(hour,record){return update(s=>{s.observations[hour]=structuredClone(record);s.isDemo=false;s.observations[hour].source||='User-entered observation';s.appliedPlan=null;s.simulation={...s.simulation,running:false,paused:false,elapsed:0,snapshot:null,planKey:null,observationKey:null,mode:'baseline',planHour:null};});}
export function updateConstraints(values){return update(s=>{s.constraints={...s.constraints,...values};});}
export function markComputed(hour,result){const next=structuredClone(state);next.results[hour]={...result,status:'current'};next.plans[hour]=result.plan;next.stale=next.results.some(r=>r?.status==='stale');next.revision++;notifyAndSave(next);}
export function setAllComputed(results){const next=structuredClone(state);next.results=results;next.plans=results.map(r=>r?.plan||null);next.stale=next.results.some(r=>r?.status==='stale');next.revision++;notifyAndSave(next);}
export function setAppliedPlan(plan){const prior=state.simulation;state.appliedPlan=structuredClone(plan);state.simulation={running:false,paused:false,elapsed:0,seed:prior.seed??271828,speed:prior.speed??1,horizon:prior.horizon,mode:'optimized',planHour:state.activeHour,snapshot:null};notify();}
export function setSimulation(patch){state.simulation={...state.simulation,...patch};notify();}
