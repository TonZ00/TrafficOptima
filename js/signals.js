export function cycleSeconds(plan){return approachCycleSeconds(plan)}
export function timingSummary(plan){const cycle=cycleSeconds(plan);return{cycle,redA:cycle-Number(plan.greenA)/2-Number(plan.yellowA),redB:cycle-Number(plan.greenB)/2-Number(plan.yellowB)}}
export function phaseAt(time,plan,startupLoss=0){return approachPhaseAt(time,plan,startupLoss)}
export function signalDisplayForGroup(phase,group){if(phase.group!==group)return'STOP';if(phase.state==='YELLOW')return'YELLOW';if(phase.state==='GO')return'GO';return'STOP'}

const APPROACH_ORDER=['north','south','east','west'];
const APPROACH_GROUP={north:'A',south:'A',east:'B',west:'B'};
export function approachCycleSeconds(plan){return Number(plan.greenA)+Number(plan.greenB)+2*(Number(plan.yellowA)+Number(plan.allRedA)+Number(plan.yellowB)+Number(plan.allRedB))}
export function approachGreenWindow(plan,approach){
  if(!APPROACH_GROUP[approach])throw new Error(`Unknown approach: ${approach}`);
  let start=0;
  for(const id of APPROACH_ORDER){
    const currentGroup=APPROACH_GROUP[id],green=Number(plan[currentGroup==='A'?'greenA':'greenB'])/2;
    const yellow=Number(plan[currentGroup==='A'?'yellowA':'yellowB']),allRed=Number(plan[currentGroup==='A'?'allRedA':'allRedB']);
    if(id===approach)return{start,duration:green,yellow,allRed,group:currentGroup};
    start+=green+yellow+allRed;
  }
}
export function approachPhaseAt(time,plan,startupLoss=0){
  const cycle=approachCycleSeconds(plan);
  if(!cycle)return{phase:'NORTH_GREEN',approach:'north',group:'A',state:'GO',remaining:0,cycleIndex:0};
  const cycleIndex=Math.floor(time/cycle),t=((time%cycle)+cycle)%cycle;
  let start=0;
  for(const approach of APPROACH_ORDER){
    const {duration,yellow,allRed,group}=approachGreenWindow(plan,approach);
    if(t<start+duration){const offset=t-start;return{phase:`${approach.toUpperCase()}_GREEN`,approach,group,state:offset<startupLoss?'STARTUP':'GO',remaining:start+duration-t,cycleIndex};}
    start+=duration;
    if(t<start+yellow)return{phase:`${approach.toUpperCase()}_YELLOW`,approach,group,state:'YELLOW',remaining:start+yellow-t,cycleIndex};
    start+=yellow;
    if(t<start+allRed)return{phase:`ALL_RED_AFTER_${approach.toUpperCase()}`,approach:null,group:'all',state:'ALL_RED',remaining:start+allRed-t,cycleIndex};
    start+=allRed;
  }
  return{phase:'NORTH_GREEN',approach:'north',group:'A',state:'GO',remaining:0,cycleIndex};
}
export function nextApproachGreen(time,plan,approach,requiredSeconds=0,startupLoss=0){
  const cycle=approachCycleSeconds(plan),window=approachGreenWindow(plan,approach);
  if(!cycle)return time;
  let start=Math.floor((time-window.start)/cycle)*cycle+window.start;
  let depart=Math.max(time,start+startupLoss);
  if(depart+requiredSeconds>start+window.duration+1e-9){start+=cycle;depart=start+startupLoss;}
  return depart;
}
export function signalDisplayForApproach(phase,approach){if(phase.approach!==approach)return'STOP';if(phase.state==='YELLOW')return'YELLOW';if(phase.state==='GO')return'GO';return'STOP'}
export function isGreenFor(approach,time,plan){const p=approachPhaseAt(time,plan);return p.approach===approach&&p.state==='GO'}
export function isPlanFeasible(plan,c){const{cycle,redA,redB}=timingSummary(plan),issues=[];if(plan.greenA/2<c.minGreen||plan.greenA/2>c.maxGreen)issues.push('North and South green outside configured bounds.');if(plan.greenB/2<c.minGreen||plan.greenB/2>c.maxGreen)issues.push('East and West green outside configured bounds.');if(cycle>c.maxCycle)issues.push(`Four-approach cycle ${cycle}s exceeds ${c.maxCycle}s maximum.`);if(redA>c.maxRed||redB>c.maxRed)issues.push('Derived STOP exceeds maximum red.');if(plan.greenA/2<c.minPedestrian||plan.greenB/2<c.minPedestrian)issues.push('Green is below configured pedestrian minimum.');return{feasible:issues.length===0,cycle,redA,redB,issues}}
export function planFromGreens(greenA,greenB,c){return{greenA:Number(greenA)*2,greenB:Number(greenB)*2,yellowA:Number(c.yellowA),yellowB:Number(c.yellowB),allRedA:Number(c.allRedA),allRedB:Number(c.allRedB)}}
