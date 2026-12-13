import { queuedVehicleCountAt, APPROACH_TRAVEL_SECONDS } from './simulator.js?v=arrival-start-2';
import { approachCycleSeconds, approachPhaseAt, nextApproachGreen, signalDisplayForApproach } from './signals.js?v=exclusive-approach-rotation-2';
import { chooseVehicleMovement, cornerTurnDurations, destinationApproach, destinationLanePoint, turnPathAroundCorner, turnPathThroughCenter } from './vehicle-routing.js';

let frame = null;
let activeCanvas = null;
let activeOptions = null;
let startAt = 0;
let startElapsed = 0;
let resizeObserver = null;

const palette = ['#3b82f6', '#f59e0b', '#ef6b73', '#a78bfa', '#14b8a6'];

function drawCar(ctx, x, y, heading, color, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(15,23,42,.25)';
  ctx.beginPath(); ctx.roundRect(-6, -11, 12, 23, 4); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-7, -13, 14, 24, 4); ctx.fill();
  ctx.fillStyle = '#dbeafe';
  ctx.beginPath(); ctx.roundRect(-4.5, -8, 9, 6, 2); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-5, 8, 2, 2); ctx.fillRect(3, 8, 2, 2);
  ctx.restore();
}

function bezierPoint(points, t) {
  const u = 1 - t;
  return {
    x: u ** 3 * points[0].x + 3 * u ** 2 * t * points[1].x + 3 * u * t ** 2 * points[2].x + t ** 3 * points[3].x,
    y: u ** 3 * points[0].y + 3 * u ** 2 * t * points[1].y + 3 * u * t ** 2 * points[2].y + t ** 3 * points[3].y
  };
}

function bezierTangent(points, t) {
  const u = 1 - t;
  return {
    x: 3 * u ** 2 * (points[1].x - points[0].x) + 6 * u * t * (points[2].x - points[1].x) + 3 * t ** 2 * (points[3].x - points[2].x),
    y: 3 * u ** 2 * (points[1].y - points[0].y) + 6 * u * t * (points[2].y - points[1].y) + 3 * t ** 2 * (points[3].y - points[2].y)
  };
}

function bezierLength(points) {
  let length = 0;
  let previous = points[0];
  for (let step = 1; step <= 16; step++) {
    const point = bezierPoint(points, step / 16);
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    previous = point;
  }
  return length;
}

function paint(canvas, options, elapsed) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width, h = rect.height, cx = w / 2, cy = h / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#dce8d6'; ctx.fillRect(0, 0, w, h);
  const roadW = Math.min(w * .32, 260), roadH = Math.min(h * .36, 190);
  ctx.fillStyle = '#414b57';
  ctx.fillRect(cx - roadW / 2, 0, roadW, h);
  ctx.fillRect(0, cy - roadH / 2, w, roadH);
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2; ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(cx, 0); ctx.lineTo(cx, cy - roadH / 2);
  ctx.moveTo(cx, cy + roadH / 2); ctx.lineTo(cx, h);
  ctx.moveTo(0, cy); ctx.lineTo(cx - roadW / 2, cy);
  ctx.moveTo(cx + roadW / 2, cy); ctx.lineTo(w, cy);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 4;
  for (const [x1, y1, x2, y2] of [[cx-roadW/2,cy-roadH/2,cx+roadW/2,cy-roadH/2],[cx-roadW/2,cy+roadH/2,cx+roadW/2,cy+roadH/2]]) {
    ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
  }
  ctx.font = '700 12px Segoe UI,Arial'; ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.shadowColor = 'rgba(15,23,42,.8)'; ctx.shadowBlur = 3;
  ctx.fillText('NORTH', cx, 15); ctx.fillText('SOUTH', cx, h - 7);
  ctx.fillText('WEST', 18, cy - 10); ctx.fillText('EAST', w - 19, cy - 10); ctx.shadowBlur = 0;

  const cycleLength = options.plan ? approachCycleSeconds(options.plan) : 0;
  const phase = options.plan ? approachPhaseAt(elapsed, options.plan, options.startupLoss ?? 2) : { approach: null, state: 'STOP', remaining: 0 };
  const heads = [['north',cx-roadW*.27,cy-roadH*.62],['south',cx+roadW*.27,cy+roadH*.62],['west',cx-roadW*.63,cy+roadH*.24],['east',cx+roadW*.63,cy-roadH/2+17]];
  function signalCountdown(approach) {
    if (phase.approach === approach && ['GO','YELLOW'].includes(phase.state)) return phase.remaining;
    const start = (time, targetApproach) => nextApproachGreen(time, options.plan, targetApproach, 0, options.startupLoss ?? 2);
    let wait = (start(elapsed, approach) - elapsed + cycleLength) % cycleLength;
    if (wait < 0.01) wait = cycleLength;
    return wait;
  }
  for (const [approach, x, y] of heads) {
    const display = signalDisplayForApproach(phase, approach);
    const go = display === 'GO';
    const yellow = display === 'YELLOW';
    const red = display === 'STOP';
    ctx.fillStyle = '#142c43'; ctx.beginPath(); ctx.roundRect(x-9,y-17,18,38,6); ctx.fill();
    ctx.fillStyle = go ? '#22c55e' : '#334155'; ctx.beginPath(); ctx.arc(x,y-8,4,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = yellow ? '#fbbf24' : '#334155'; ctx.shadowColor = yellow ? '#fbbf24' : 'transparent'; ctx.shadowBlur = yellow ? 9 : 0; ctx.beginPath(); ctx.arc(x,y+1,4.5,0,Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = red ? '#ef4444' : '#334155'; ctx.beginPath(); ctx.arc(x,y+10,4,0,Math.PI*2); ctx.fill();
    const timer = `${Math.ceil(signalCountdown(approach))}s`;
    ctx.font = '700 10px Segoe UI,Arial'; ctx.textAlign = 'center';
    const timerWidth = ctx.measureText(timer).width + 10;
    ctx.fillStyle = 'rgba(20,44,67,.88)'; ctx.beginPath(); ctx.roundRect(x-timerWidth/2,y+23,timerWidth,16,5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(timer, x, y+35);
  }

  // Live vehicles use the simulator's exact arrival and departure events so
  // stopped cars on the canvas match the queue counts shown beside it.
  const approaches = [
    { id:'north', orientation:'vertical', heading:Math.PI, x:cx-roadW*.12, line:cy-roadH/2-18, dir:1, far:h },
    { id:'south', orientation:'vertical', heading:0, x:cx+roadW*.12, line:cy+roadH/2+18, dir:-1, far:0 },
    { id:'west', orientation:'horizontal', heading:Math.PI/2, y:cy+roadH*.12, line:cx-roadW/2-18, dir:1, far:w },
    { id:'east', orientation:'horizontal', heading:-Math.PI/2, y:cy-roadH*.12, line:cx+roadW/2+18, dir:-1, far:0 }
  ];
  const approachSeconds = APPROACH_TRAVEL_SECONDS;
  const crossSeconds = 5.5;
  const liveQueueCounts = {};
  for (let aIndex=0; aIndex<approaches.length; aIndex++) {
    const a=approaches[aIndex];
    if (!options.running) {
      const waiting=Math.min(8,Math.max(0,Number(options.queues?.[a.id]||0)));
      for(let i=0;i<waiting;i++){
        const back=10+i*28;
        const x=a.orientation==='vertical'?a.x:a.line-a.dir*back;
        const y=a.orientation==='vertical'?a.line-a.dir*back:a.y;
        drawCar(ctx,x,y,a.heading,palette[(aIndex+i)%palette.length],.9);
      }
      continue;
    }

    const source=options.vehicleTimeline?.[a.id]||[];
    const trips=source.map((vehicle,index)=>({
      ...vehicle,
      sequence:vehicle.sequence??index,
      spawn:vehicle.initial?-approachSeconds:Math.max(0,vehicle.arrival-approachSeconds),
      approachDuration:vehicle.initial?approachSeconds:Math.max(0.001,vehicle.arrival-Math.max(0,vehicle.arrival-approachSeconds)),
      depart:vehicle.departure??Infinity,
      movement:chooseVehicleMovement(a.id,vehicle.id),
      approach:a.id
    }));
    const waitingTrips=trips.filter(trip=>elapsed>=trip.arrival&&elapsed<trip.depart)
      .sort((x,y)=>x.arrival-y.arrival||x.sequence-y.sequence);
    const fifoSlot=new Map(waitingTrips.map((trip,index)=>[trip,index]));
    liveQueueCounts[a.id]=queuedVehicleCountAt(source,elapsed);

    for(const trip of trips){
      let position=null;
      if(elapsed>=trip.spawn&&elapsed<trip.arrival){
        const from=a.orientation==='vertical'?(a.dir>0?0:h):(a.dir>0?0:w);
        const queueAhead=trips.filter(other=>other!==trip&&
          (other.arrival<trip.arrival||(other.arrival===trip.arrival&&other.sequence<trip.sequence))&&
          other.depart>trip.arrival).length;
        const queueTail=a.line-a.dir*(10+queueAhead*28);
        const t=Math.max(0,Math.min(1,(elapsed-trip.spawn)/trip.approachDuration));
        position=from+(queueTail-from)*t;
      }else if(elapsed>=trip.arrival&&elapsed<trip.depart){
        const slot=fifoSlot.get(trip);
        if(slot!==undefined)position=a.line-a.dir*(10+slot*28);
      }else if(elapsed>=trip.depart&&elapsed<=trip.depart+crossSeconds){
        const t=Math.max(0,Math.min(1,(elapsed-trip.depart)/crossSeconds));
        if(trip.movement==='straight'){
          position=a.line+(a.far-a.line)*t;
        }else{
          const start=a.orientation==='vertical'?{x:a.x,y:a.line}:{x:a.line,y:a.y};
          const incoming=a.orientation==='vertical'?{x:0,y:a.dir}:{x:a.dir,y:0};
          const exit=destinationLanePoint(destinationApproach(a.id,trip.movement),{cx,cy,roadW,roadH,width:w,height:h},trip.movement);
          const radius=trip.movement==='left'?Math.min(roadW,roadH)*.3:Math.min(20,Math.min(roadW,roadH)*.1);
          const waypoint=trip.movement==='left'?{x:cx,y:cy}:a.orientation==='vertical'?{x:start.x,y:exit.y}:{x:exit.x,y:start.y};
          const turnDuration=Math.min(.8,Math.max(.45,(Math.PI*radius/2)/40));
          const segments=trip.movement==='left'
            ?turnPathThroughCenter(start,exit,waypoint,incoming,radius)
            :turnPathAroundCorner(start,exit,waypoint,incoming,radius,{totalSeconds:crossSeconds,arcSeconds:turnDuration});
          const lengths=segments.map(bezierLength);
          const durations=trip.movement==='left'
            ?lengths.map(length=>crossSeconds*length/lengths.reduce((sum,value)=>sum+value,0))
            :cornerTurnDurations(lengths,crossSeconds,turnDuration);
          const timeOnPath=t*crossSeconds;
          let segmentIndex=0,segmentStart=0;
          while(segmentIndex<durations.length-1&&timeOnPath>segmentStart+durations[segmentIndex]){
            segmentStart+=durations[segmentIndex];
            segmentIndex++;
          }
          const segmentT=Math.max(0,Math.min(1,(timeOnPath-segmentStart)/durations[segmentIndex]));
          const points=segments[segmentIndex];
          const point=bezierPoint(points,segmentT);
          const tangent=bezierTangent(points,segmentT);
          position=a.orientation==='vertical'?point.y:point.x;
          trip.position=point;
          trip.heading=Math.atan2(tangent.x,-tangent.y);
        }
      }
      if(position===null)continue;
      const x=trip.position?.x??(a.orientation==='vertical'?a.x:position);
      const y=trip.position?.y??(a.orientation==='vertical'?position:a.y);
      drawCar(ctx,x,y,trip.heading??a.heading,palette[(aIndex+Math.abs(trip.id))%palette.length],.95);
      trip.position=null;
      trip.heading=null;
    }
  }

  if(options.running&&options.onQueueCounts)options.onQueueCounts(liveQueueCounts);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(12,h-34,Math.min(220,w-24),24,7); ctx.fill();
  ctx.fillStyle = '#172b42'; ctx.textAlign = 'left'; ctx.font = '600 11px Segoe UI,Arial';
  const phaseLabel=phase.approach?`${phase.approach.toUpperCase()} · ${phase.state}`:`ALL DIRECTIONS STOP · ${phase.state}`;
  ctx.fillText(`${phaseLabel}  ·  ${Math.ceil(phase.remaining)}s`,21,h-18);
}

function animate(now) {
  if (!frame || !activeCanvas || !activeOptions) return;
  const elapsed = activeOptions.running
    ? startElapsed + (now - startAt) / 1000 * (activeOptions.speed || 1)
    : activeOptions.elapsed || 0;
  paint(activeCanvas, activeOptions, elapsed);
  frame = requestAnimationFrame(animate);
}

function redrawAfterResize() {
  if (!activeCanvas || !activeOptions || frame) return;
  paint(activeCanvas, activeOptions, activeOptions.elapsed || 0);
}

function observeCanvasSize(canvas) {
  if (resizeObserver) resizeObserver.disconnect();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(redrawAfterResize);
    resizeObserver.observe(canvas);
  }
}

window.addEventListener('resize', redrawAfterResize);
document.addEventListener('fullscreenchange', redrawAfterResize);

export function renderJunction(canvas, options = {}) {
  if (!canvas) return;
  if (canvas !== activeCanvas) stopRenderer();
  activeCanvas = canvas;
  activeOptions = { ...options };
  observeCanvasSize(canvas);
  if (options.running && !options.reduced) {
    startAt = performance.now();
    startElapsed = options.elapsed || 0;
    if (!frame) {
      frame = requestAnimationFrame(animate);
    }
  } else {
    stopRenderer();
    activeCanvas = canvas;
    activeOptions = { ...options };
    paint(canvas, activeOptions, options.elapsed || 0);
    observeCanvasSize(canvas);
  }
}

export function stopRenderer() {
  if (frame) cancelAnimationFrame(frame);
  frame = null;
  if (resizeObserver) resizeObserver.disconnect();
  resizeObserver = null;
  activeCanvas = null;
  activeOptions = null;
}
