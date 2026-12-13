import { isPlanFeasible, planFromGreens } from './signals.js';
import { normalizeHour } from './traffic-model.js';
import { buildArrivalTrace, simulatePlan } from './simulator.js?v=arrival-start-2';

export function compareCandidates(a,b){
  const maxWait=x=>Math.max(...Object.values(x.metrics.approaches).map(v=>v.longestWait||0));
  return a.metrics.totalWaitingSeconds-b.metrics.totalWaitingSeconds || a.metrics.residual-b.metrics.residual || maxWait(a)-maxWait(b) || b.metrics.served-a.metrics.served || a.metrics.feasibility.cycle-b.metrics.feasibility.cycle || a.plan.greenA-b.plan.greenA || a.plan.greenB-b.plan.greenB;
}
const yieldControl=()=>new Promise(resolve=>setTimeout(resolve,0));
export async function optimizeHour({observation,intersection,constraints,baseline,horizon=3600,seed=271828,assumptions={allowDefault:false},runId='run',progress=()=>{},cancelled=()=>false}){
  const normalized=normalizeHour(observation,intersection,{...assumptions,constraints});
  const adjusted={...observation,approaches:Object.fromEntries(Object.entries(observation.approaches).map(([k,v])=>[k,{...v,lanes:intersection.approaches[k]?.lanes||v.lanes||1}]))};
  const trace=buildArrivalTrace(adjusted,horizon,seed);
  const step=Number(constraints.candidateStep)||1,min=Number(constraints.minGreen),max=Number(constraints.maxGreen),values=[];
  for(let n=min;n<=max;n+=step)values.push(n);
  const rawCandidateCount=values.length**2;let tested=0,rejected=0,feasible=0,best=null;const top=[];
  const baselinePlan=baseline||{greenA:42,greenB:30,yellowA:constraints.yellowA,yellowB:constraints.yellowB,allRedA:constraints.allRedA,allRedB:constraints.allRedB};let baselineMetrics=null;
  try{if(isPlanFeasible(baselinePlan,constraints).feasible)baselineMetrics=simulatePlan({plan:baselinePlan,trace,normalized,constraints,runId:`${runId}-baseline`});}catch{}
  const yieldEvery=Math.max(1,Math.floor(rawCandidateCount/100));
  for(let i=0;i<values.length;i++)for(let j=0;j<values.length;j++){
    if(cancelled())return{status:'cancelled',runId,rawCandidateCount,tested,rejected,feasible,baselineMetrics};
    const plan=planFromGreens(values[i],values[j],constraints);tested++;
    const check=isPlanFeasible(plan,constraints);if(!check.feasible)rejected++;
    else{feasible++;const metrics=simulatePlan({plan,trace,normalized,constraints,runId:`${runId}-${values[i]}-${values[j]}`});const item={plan,metrics,feasibility:check};if(!best||compareCandidates(item,best)<0)best=item;top.push(item);if(top.length>12){top.sort(compareCandidates);top.length=8;}}
    if(tested%yieldEvery===0||tested===rawCandidateCount){progress({tested,rejected,feasible,rawCandidateCount,percent:tested/rawCandidateCount*100});await yieldControl();}
  }
  top.sort(compareCandidates);const topFive=top.slice(0,5);let baselineChange=null;
  if(baselineMetrics&&best?.metrics.averageAccruedDelay!==null&&baselineMetrics.averageAccruedDelay!==null&&baselineMetrics.averageAccruedDelay!==0)baselineChange=(baselineMetrics.averageAccruedDelay-best.metrics.averageAccruedDelay)/baselineMetrics.averageAccruedDelay*100;
  const oversaturated=Object.values(normalized.rows).some(r=>r.vOverC>=1)||Object.values(best?.metrics.approaches||{}).some(a=>a.residual>0);
  return{status:best?'completed':'no-feasible-plan',runId,bestPlan:best?.plan||null,plan:best?.plan||null,metrics:best?.metrics||null,baseline:baselinePlan,baselineMetrics,baselineChangePercent:baselineChange,topCandidates:topFive.map(x=>({plan:x.plan,metrics:x.metrics})),search:{rawCandidateCount,tested,rejected,feasible,greenMin:min,greenMax:max,step,objective:'Lexicographic: lowest accumulated waiting; lowest residual; lower maximum directional wait; higher served; shorter cycle; smaller green A.',scope:`Best feasible plan within the configured search range, a ${horizon}-second observation/simulation horizon, deterministic arrival trace, and stated model assumptions.`},normalized:{rows:normalized.rows,yA:normalized.yA,yB:normalized.yB,Y:normalized.Y,L:normalized.L,webster:normalized.webster,websterNote:normalized.websterNote,warnings:normalized.warnings,assumption:normalized.assumption},warnings:[...normalized.warnings,...(oversaturated?['Oversaturation advisory: v/c ≥ 1 or residual queue remains; this model does not guarantee congestion removal.']:[]),...(feasible===0?['No feasible plan under current constraints.']:[])],seed,horizon,computedAt:new Date().toISOString(),modelVersion:'TrafficOptima-engine-1.0'};
}
export async function optimizeDay({observations,intersection,constraints,baseline,horizon=3600,seed=271828,assumptions={allowDefault:false},runId='day-run',progress=()=>{},cancelled=()=>{},skipMissing=false}){
  const results=Array(24).fill(null);let completed=0;
  for(let h=0;h<24;h++){
    if(cancelled())return{status:'cancelled',results,completed,runId};
    if(!observations[h]){if(!skipMissing)return{status:'missing-hours',missingHour:h,results,completed,runId};continue;}
    const result=await optimizeHour({observation:observations[h],intersection,constraints,baseline,horizon,seed:seed+h,assumptions,runId:`${runId}-${h}`,progress:p=>progress({...p,hour:h,completedHours:completed,totalHours:24}),cancelled});
    if(result.status==='cancelled')return{status:'cancelled',results,completed,runId};results[h]=result;completed++;progress({hour:h,completedHours:completed,totalHours:24,percent:completed/24*100,phase:'hour-complete'});
  }
  return{status:'completed',results,completed,runId,computedAt:new Date().toISOString(),scope:'Each hour optimized independently; daily continuous replay is a separate comparison, not a globally optimized day.'};
}
