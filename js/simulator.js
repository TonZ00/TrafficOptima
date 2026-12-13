import { timingSummary, isPlanFeasible, approachCycleSeconds, approachGreenWindow } from './signals.js';
import { APPROACHES } from './store.js';

const CROSSING_CLEAR_SECONDS = 5.5;
export const APPROACH_TRAVEL_SECONDS = 4.5;

export function queuedVehicleCountAt(timeline, elapsed) {
  if (!Array.isArray(timeline)) return 0;
  return timeline.reduce((count, vehicle) => count + (
    vehicle.arrival <= elapsed && (vehicle.departure === null || vehicle.departure > elapsed) ? 1 : 0
  ), 0);
}

function greenSlot(earliest, approach, plan, startupLoss, headway) {
  const cycle = approachCycleSeconds(plan);
  const window = approachGreenWindow(plan, approach);
  if (cycle <= 0) return Infinity;
  let index = Math.max(0, Math.floor((earliest - window.start) / cycle));
  for (let tries = 0; tries < 3; tries++, index++) {
    const start = index * cycle + window.start;
    const time = Math.max(earliest, start + startupLoss + headway);
    if (time + CROSSING_CLEAR_SECONDS <= start + window.duration + 1e-9) return time;
  }
  return Infinity;
}

function queueStats(arrivals, departures, horizon, cycle = Infinity) {
  const events = [];
  for (const t of arrivals) if (t < horizon) events.push({ t, delta: 1, order: 0 });
  for (const t of departures) if (t < horizon) events.push({ t, delta: -1, order: 1 });
  events.sort((a, b) => a.t - b.t || a.order - b.order);
  let q = 0, max = 0, area = 0, last = 0, idx = 0;
  const sample = [];
  for (let mark = 0; mark <= horizon; mark += 60) {
    while (idx < events.length && events[idx].t <= mark) {
      const e = events[idx++];
      area += q * (e.t - last);
      last = e.t;
      q += e.delta;
      max = Math.max(max, q);
    }
    sample.push({ time: mark, queue: q });
  }
  while (idx < events.length) {
    const e = events[idx++];
    area += q * (e.t - last);
    last = e.t;
    q += e.delta;
    max = Math.max(max, q);
  }
  area += q * (horizon - last);
  let cycleQ = 0, cycleIndex = 0, cyclesWithResidual = 0;
  if (Number.isFinite(cycle) && cycle > 0) {
    for (let time = 0; time < horizon; time += cycle) {
      while (cycleIndex < events.length && events[cycleIndex].t <= time) cycleQ += events[cycleIndex++].delta;
      if (cycleQ > 0) cyclesWithResidual++;
    }
  }
  return { max, area, remaining: arrivals.length - departures.length, sample, cyclesWithResidual };
}

export function buildArrivalTrace(observation, horizon = 3600, seed = 271828) {
  const lanes = {};
  for (const a of APPROACHES) {
    const d = observation.approaches[a.id];
    const n = Math.max(0, Math.round(Number(d.arrivals) * horizon / Number(observation.observedSeconds || horizon)));
    const laneCount = Math.max(1, Number(d.lanes) || 1);
    const arrivalOffset = n ? Math.min(APPROACH_TRAVEL_SECONDS, horizon / (2 * n)) : 0;
    const initialCount = Math.max(0, Number(d.initialQueue || 0));
    const ages = Array.isArray(d.initialWaits) ? d.initialWaits.slice(0, initialCount) : Array(initialCount).fill(0);
    while (ages.length < initialCount) ages.push(0);
    lanes[a.id] = Array.from({ length: laneCount }, (_, lane) => ({
      initial: Math.floor(initialCount / laneCount) + (lane < initialCount % laneCount ? 1 : 0),
      initialWaits: ages.filter((_, i) => i % laneCount === lane),
      arrivals: Array.from({ length: Math.ceil(n / laneCount) }, (_, i) => {
        const index = i * laneCount + lane;
        return arrivalOffset + index * (horizon - arrivalOffset) / Math.max(n, 1);
      }).filter(t => t < horizon)
    }));
  }
  return {
    horizon, seed, lanes,
    arrivalsTotal: Object.values(lanes).flat().reduce((sum, lane) => sum + lane.initial + lane.arrivals.length, 0)
  };
}

/**
 * Simulate a deterministic trace. Set includeVehicleTimeline only for live playback;
 * optimizer candidate scoring omits it to keep the bounded grid search lightweight.
 */
export function simulatePlan({ plan, trace, normalized, constraints, runId = 'run', sampleInterval = 60, includeVehicleTimeline = false }) {
  const t0 = performance.now(), horizon = trace.horizon, feasibility = isPlanFeasible(plan, constraints);
  if (!feasibility.feasible) throw new Error(feasibility.issues.join(' '));

  const approaches = {}, directionSeries = {}, residualWaits = {};
  const vehicleTimeline = includeVehicleTimeline ? Object.fromEntries(APPROACHES.map(a => [a.id, []])) : null;
  let totalWaitingSeconds = 0, served = 0, totalInitial = 0, totalArrivals = 0, longest = 0, cyclesWithResidual = 0;

  for (const a of APPROACHES) {
    const d = normalized.rows[a.id], laneTraces = trace.lanes[a.id], headway = Number(d.headwaySeconds);
    const approachArrivals = [], approachDepartures = [], remainingAges = [];
    let accrued = 0, servedWait = 0, servedCount = 0, approachLongest = 0;

    for (let laneIndex = 0; laneIndex < laneTraces.length; laneIndex++) {
      const lane = laneTraces[laneIndex];
      const vehicles = [
        ...lane.initialWaits.map((age, index) => ({ at: 0, prior: Math.max(0, Number(age) || 0), initial: true, id: -lane.initialWaits.length + index })),
        ...lane.arrivals.map((at, index) => ({ at, prior: 0, initial: false, id: index }))
      ].sort((x, y) => x.at - y.at || Number(y.initial) - Number(x.initial) || x.id - y.id);
      const departures = [];
      let lastDeparture = -Infinity, blocked = false;

      for (const vehicle of vehicles) {
        const arrival = vehicle.at, prior = vehicle.prior;
        approachArrivals.push(arrival);
        let displayedDeparture = null;

        if (blocked) {
          const pendingWait = prior + Math.max(0, horizon - arrival);
          remainingAges.push(pendingWait);
          accrued += pendingWait;
          approachLongest = Math.max(approachLongest, pendingWait);
        } else {
          const earliest = Math.max(arrival + headway, lastDeparture + headway);
          const departure = greenSlot(earliest, a.id, plan, constraints.startupLoss, headway);
          if (departure < horizon - 1e-9) {
            departures.push(departure);
            lastDeparture = departure;
            displayedDeparture = departure;
            servedCount++;
            servedWait += departure - arrival + prior;
          } else {
            blocked = true;
            lastDeparture = Infinity;
            if (departure >= horizon) remainingAges.push(prior + Math.max(0, horizon - arrival));
          }
          const residence = Math.max(0, Math.min(departure, horizon) - arrival);
          accrued += prior + residence;
          approachLongest = Math.max(approachLongest, prior + residence);
        }

        if (includeVehicleTimeline) {
          vehicleTimeline[a.id].push({
            id: vehicle.id + laneIndex * 100000,
            lane: laneIndex,
            laneCount: laneTraces.length,
            initial: vehicle.initial,
            arrival,
            departure: displayedDeparture
          });
        }
      }
      for (const time of departures) approachDepartures.push(time);
    }

    const stats = queueStats(approachArrivals, approachDepartures, horizon, feasibility.cycle);
    const initial = laneTraces.reduce((sum, lane) => sum + lane.initial, 0);
    const arrivals = approachArrivals.length - initial;
    const approachGreen = Number(a.phase === 'A' ? plan.greenA : plan.greenB) / 2;
    const effectiveGreen = Math.max(0, approachGreen - Number(constraints.startupLoss) - CROSSING_CLEAR_SECONDS);
    const vOverC = d.demandPerLane / (d.saturationPerLane * (effectiveGreen / feasibility.cycle || 0));
    cyclesWithResidual += stats.cyclesWithResidual;
    const interval = Math.max(1, Math.round(sampleInterval / 60));
    directionSeries[a.id] = stats.sample.filter((_, i) => i % interval === 0);
    residualWaits[a.id] = remainingAges;
    approaches[a.id] = {
      arrivals, initial, served: servedCount, residual: stats.remaining, currentQueue: stats.remaining,
      meanQueue: stats.area / horizon, maxQueue: stats.max, waitingSeconds: accrued,
      servedMeanWait: servedCount ? servedWait / servedCount : null,
      longestWait: approachLongest, vOverC, capacitySource: d.capacitySource
    };
    totalWaitingSeconds += accrued;
    served += servedCount;
    totalInitial += initial;
    totalArrivals += arrivals;
    longest = Math.max(longest, approachLongest);
  }

  if (includeVehicleTimeline) {
    for (const a of APPROACHES) {
      vehicleTimeline[a.id].sort((x, y) => x.arrival - y.arrival || Number(y.initial) - Number(x.initial) || x.lane - y.lane || x.id - y.id);
      vehicleTimeline[a.id].forEach((vehicle, sequence) => { vehicle.sequence = sequence; });
    }
  }

  const totalDemand = totalInitial + totalArrivals, residual = Object.values(approaches).reduce((sum, approach) => sum + approach.residual, 0), maximumQueue = Math.max(0, ...Object.values(approaches).map(x => x.maxQueue));
  const result = {
    runId, plan, feasibility, totalWaitingSeconds,
    averageAccruedDelay: totalDemand ? totalWaitingSeconds / totalDemand : null,
    servedMeanWait: Object.values(approaches).reduce((sum, a) => sum + (a.servedMeanWait || 0) * a.served, 0) / (served || 1),
    arrivals: totalArrivals, initialVehicles: totalInitial, served, residual,
    throughputPerHour: served * 3600 / horizon, averageQueue: totalWaitingSeconds / horizon,
    maximumQueue, longestAccruedWait: longest, cyclesComplete: Math.floor(horizon / feasibility.cycle),
    cyclesWithResidual, approaches, directionSeries, residualWaits, elapsedSeconds: horizon,
    seed: trace.seed, calculationMs: performance.now() - t0, conservation: totalDemand === served + residual
  };
  if (includeVehicleTimeline) result.vehicleTimeline = vehicleTimeline;
  return result;
}
