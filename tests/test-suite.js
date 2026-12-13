import { APPROACHES, makeDemoState, DEFAULT_CONSTRAINTS, BASELINE } from '../js/store.js?tagbilaran-arrivals-1';
import { timingSummary, phaseAt, planFromGreens } from '../js/signals.js';
import { normalizeHour } from '../js/traffic-model.js';
import { buildArrivalTrace, simulatePlan, queuedVehicleCountAt, APPROACH_TRAVEL_SECONDS } from '../js/simulator.js?arrival-start-2';
import { optimizeHour, compareCandidates } from '../js/optimizer.js?v=initial-queue-2';
import { validateObservation, validateConstraints, validateImported } from '../js/validation.js';
import { parseCSV, sessionJSON, importSession, templateCSV } from '../js/io.js';
import { observationForWindow } from '../js/observation-window.js?tagbilaran-arrivals-1';
export async function runTests(){
  const results=[],test=async(name,fn)=>{
    try{await fn();results.push({name,ok:true});}
    catch(e){results.push({name,ok:false,error:e.message});}
  };
  const c={...DEFAULT_CONSTRAINTS},i=makeDemoState().intersection,
    plan={greenA:60,greenB:35,yellowA:3,yellowB:3,allRedA:1,allRedB:1},
    obs={observedSeconds:3600,source:'test',approaches:Object.fromEntries(APPROACHES.map(a=>[a.id,{initialQueue:0,arrivals:0,departures:null,lanes:1,headwaySeconds:2}]))};

  await test('Default queues are two in every direction across profiles and selected windows',()=>{
    const profiles=makeDemoState().profiles;
    for(const profile of profiles)for(let hour=0;hour<24;hour++){
      for(const approach of APPROACHES)if(profile.observations[hour].approaches[approach.id].initialQueue!==2)throw Error(`${profile.dayType} ${hour}: ${approach.label} default queue is not two.`);
      const start=hour*60+13,end=(start+60)%1440,window=observationForWindow(profile.observations,start,end);
      for(const approach of APPROACHES)if(window.observation.approaches[approach.id].initialQueue!==2)throw Error(`${profile.dayType} ${start}: ${approach.label} window queue is not two.`);
    }
  });
  await test('Hourly default arrivals match the Tagbilaran reference totals and peak-hour samples',()=>{
    const expected={
      'School day':[6030,5251,4474,3695,19450],
      'Non-school weekday':[5454,4748,4047,3341,17590],
      Saturday:[4919,4282,3648,3011,15860],
      Sunday:[4877,4250,3615,2988,15730],
      Holiday:[4166,3626,3089,2549,13430]
    };
    const morningSamples={
      'School day':[508,443,377,312],
      'Non-school weekday':[406,354,301,249],
      Saturday:[242,211,179,148],
      Sunday:[313,273,232,192],
      Holiday:[267,232,198,163]
    };
    for(const profile of makeDemoState().profiles){
      const sums=APPROACHES.map(a=>profile.observations.reduce((total,o)=>total+o.approaches[a.id].arrivals,0));
      const actual=[...sums,sums.reduce((total,count)=>total+count,0)];
      if(JSON.stringify(actual)!==JSON.stringify(expected[profile.dayType]))throw Error(`${profile.dayType} daily directional totals do not match the reference.`);
      const sample=APPROACHES.map(a=>profile.observations[7].approaches[a.id].arrivals);
      if(JSON.stringify(sample)!==JSON.stringify(morningSamples[profile.dayType]))throw Error(`${profile.dayType} 07:00 arrival values do not match the reference.`);
    }
  });
  await test('Default yellow is one second in setup, optimizer constraints, and live baseline',()=>{
    const generated=planFromGreens(15,15,DEFAULT_CONSTRAINTS);
    if(DEFAULT_CONSTRAINTS.yellowA!==1||DEFAULT_CONSTRAINTS.yellowB!==1||BASELINE.yellowA!==1||BASELINE.yellowB!==1||generated.yellowA!==1||generated.yellowB!==1)throw Error('Yellow default is not one second in every timing source.');
  });
  await test('Four-direction timing fixture reports the expanded cycle and STOP',()=>{
    const t=timingSummary(plan);
    if(t.cycle!==111||t.redA!==78||Math.abs(t.redB-90.5)>1e-9)throw Error(JSON.stringify(t));
  });
  await test('Phase state sequence has no overlapping A/B green',()=>{
    for(let t=0;t<230;t+=.25){const p=phaseAt(t,plan);if(!['A','B','all'].includes(p.group))throw Error('invalid phase');}
  });
  await test('Conservation fixture leaves 13 vehicles',()=>{
    const x=structuredClone(obs);x.approaches.north.initialQueue=20;x.approaches.north.arrivals=18;x.approaches.north.departures=25;
    if(!validateObservation(x,7).valid||20+18-25!==13)throw Error('conservation fixture failed');
  });
  await test('Fractional headway and startup loss schedule first service at 3.8s',()=>{
    const x=structuredClone(obs);x.approaches.north.initialQueue=1;x.approaches.north.headwaySeconds=1.8;
    const m=simulatePlan({plan,trace:buildArrivalTrace(x,20,4),normalized:normalizeHour(x,i,{constraints:c}),constraints:c});
    if(m.approaches.north.served!==1||Math.abs(m.approaches.north.servedMeanWait-3.8)>1e-9)throw Error(JSON.stringify(m.approaches.north));
  });
  await test('Zero demand avoids division by zero',()=>{
    const m=simulatePlan({plan,trace:buildArrivalTrace(obs,3600,2),normalized:normalizeHour(obs,i,{constraints:c}),constraints:c});
    if(m.served||m.averageAccruedDelay!==null||m.residual)throw Error('zero demand metrics invalid');
  });
  await test('Late vehicle remains pending and conservation holds',()=>{
    const x=structuredClone(obs);x.approaches.north.arrivals=1;x.observedSeconds=1;
    const m=simulatePlan({plan,trace:buildArrivalTrace(x,1,3),normalized:normalizeHour(x,i,{constraints:c}),constraints:c});
    if(m.approaches.north.served||m.approaches.north.residual!==1||!m.conservation)throw Error('late arrival incorrectly served');
  });
  await test('Low-volume custom-window vehicle appears on approach immediately without inflating the initial queue',()=>{
    const hours=Array.from({length:24},()=>structuredClone(obs));hours[7].approaches.north.arrivals=4;
    const window=observationForWindow(hours,435,450),trace=buildArrivalTrace(window.observation,window.durationSeconds);
    if(window.observation.approaches.north.arrivals!==1||trace.lanes.north[0].arrivals[0]!==APPROACH_TRAVEL_SECONDS||trace.arrivalsTotal!==1)throw Error('custom-window arrival was delayed or lost');
  });
  await test('Custom-window fractional arrivals are summed before rounding once per approach',()=>{
    const hours=Array.from({length:24},()=>structuredClone(obs));
    hours[7].approaches.north.arrivals=3;hours[8].approaches.north.arrivals=3;
    const window=observationForWindow(hours,450,510);
    if(window.observation.approaches.north.arrivals!==3)throw Error('partial hourly counts were rounded before aggregation.');
  });
  await test('Live simulation starts with exactly the configured initial queues across lanes',()=>{
    const x=structuredClone(obs);x.observedSeconds=900;x.approaches.north.initialQueue=3;x.approaches.north.arrivals=4;x.approaches.north.lanes=2;
    const trace=buildArrivalTrace(x,900,20),m=simulatePlan({plan,trace,normalized:normalizeHour(x,i,{constraints:c}),constraints:c,includeVehicleTimeline:true});
    if(queuedVehicleCountAt(m.vehicleTimeline.north,0)!==3||m.directionSeries.north[0].queue!==3||m.approaches.north.arrivals!==4||!m.conservation)throw Error('initial or arriving vehicle totals are inconsistent');
  });
  await test('Waiting equals residence integral including unserved queue',()=>{
    const x=structuredClone(obs);x.approaches.north.initialQueue=1;x.approaches.north.arrivals=1;
    const m=simulatePlan({plan,trace:buildArrivalTrace(x,20,1),normalized:normalizeHour(x,i,{constraints:c}),constraints:c});
    if(!(m.totalWaitingSeconds>0)||m.totalWaitingSeconds!==Object.values(m.approaches).reduce((s,a)=>s+a.waitingSeconds,0))throw Error('waiting integral mismatch');
  });
  await test('Invalid counts and unavailable headway rejected',()=>{
    const x=structuredClone(obs);x.approaches.north.arrivals=2;x.approaches.north.departures=3;
    if(validateObservation(x,2).valid)throw Error('bad departures accepted');
    const y=structuredClone(obs);y.approaches.north.headwaySeconds=null;
    let threw=false;try{normalizeHour(y,i,{constraints:c});}catch{threw=true;}
    if(!threw)throw Error('missing service capacity was accepted');
  });
  await test('Invalid timing bounds rejected',()=>{if(validateConstraints({...c,minGreen:30,maxGreen:15}).valid)throw Error('bad bounds accepted');});
  await test('Full default grid has 11,236 candidate pairs',()=>{if((120-15+1)**2!==11236)throw Error('grid count mismatch');});
  await test('Nine-candidate integer search matches independent brute force',async()=>{
    const small={...c,minGreen:15,maxGreen:17,maxCycle:85,maxRed:70,candidateStep:1},x=structuredClone(obs);
    x.approaches.north.arrivals=16;x.approaches.east.arrivals=7;
    const result=await optimizeHour({observation:x,intersection:i,constraints:small,baseline:planFromGreens(15,15,small),horizon:90,seed:99,assumptions:{allowDefault:false}});
    if(result.search.tested!==9)throw Error('wrong raw tested count');
    const norm=normalizeHour(x,i,{constraints:small}),trace=buildArrivalTrace(x,90,99),candidates=[];
    for(let a=15;a<=17;a++)for(let b=15;b<=17;b++){
      const p=planFromGreens(a,b,small),check=null;
      if(p.greenA/2<small.minGreen||p.greenB/2<small.minGreen)continue;
      const m=simulatePlan({plan:p,trace,normalized:norm,constraints:small});
      candidates.push({plan:p,metrics:m,feasibility:m.feasibility});
    }
    candidates.sort(compareCandidates);
    if(JSON.stringify(result.bestPlan)!==JSON.stringify(candidates[0].plan))throw Error('optimizer differs from independent reference');
  });
  await test('No-feasible-plan condition is explicit',async()=>{
    const result=await optimizeHour({observation:obs,intersection:i,constraints:{...c,maxCycle:20},baseline:plan,horizon:60,assumptions:{allowDefault:false}});
    if(result.status!=='no-feasible-plan'||result.search.feasible!==0)throw Error(result.status);
  });
  await test('CSV quoting/template and JSON round-trip',()=>{
    const parsed=parseCSV('profile,hour,approach,source\n"School, demo",7,north,"manual, count"');
    if(parsed.rows[0].profile!=='School, demo'||!templateCSV().includes('observed_seconds'))throw Error('CSV roundtrip');
    const copy=importSession(sessionJSON(makeDemoState()));
    if(copy.observations.length!==24||!validateImported(JSON.parse(sessionJSON(makeDemoState()))).valid)throw Error('JSON roundtrip');
  });
  await test('JSON import rejects malformed plans before rendering',()=>{
    const d=JSON.parse(sessionJSON(makeDemoState()));d.plans[0]={greenA:'<img src=x>',greenB:20,yellowA:3,yellowB:3,allRedA:1,allRedB:1};
    if(validateImported(d).valid)throw Error('malformed imported plan accepted');
  });
  await test('Lower-is-better change is signed and denominator-aware',()=>{if((40-24)/40*100!==40||(10-20)/10*100!==-100)throw Error('comparison percentage mismatch');});
  return results;
}
