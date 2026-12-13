import { APPROACHES } from './store.js';

export function formatMinuteOfDay(value) {
  const minute = ((Math.trunc(Number(value) || 0) % 1440) + 1440) % 1440;
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function formatSimulationProgressLabel(startMinute, endMinute, elapsedSeconds, phaseLabel) {
  const start = Number(startMinute), end = Number(endMinute);
  const overnight = end <= start ? ' (+1 day)' : '';
  const elapsed = Math.max(0, Math.round(Number(elapsedSeconds) || 0));
  return `${formatMinuteOfDay(start)}–${formatMinuteOfDay(end)}${overnight} · ${elapsed}s · ${phaseLabel}`;
}

export function parseTimeInput(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ''));
  if (!match) throw new Error('Enter a valid 24-hour time.');
  const hour = Number(match[1]), minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error('Enter a valid 24-hour time.');
  return hour * 60 + minute;
}

/** Combine constant-within-hour flow rates over a custom interval.
 * If end <= start, the end is interpreted as the following day.
 */
export function observationForWindow(observations, startMinute, endMinute) {
  if (!Array.isArray(observations) || observations.length !== 24) throw new Error('Hourly observations are unavailable.');
  const start = Number(startMinute), end = Number(endMinute);
  if (!Number.isInteger(start) || start < 0 || start >= 1440 || !Number.isInteger(end) || end < 0 || end >= 1440) throw new Error('Choose valid start and end times.');
  const endAbs = end <= start ? end + 1440 : end;
  const durationSeconds = (endAbs - start) * 60;
  const firstHour = Math.floor(start / 60);
  const exact = observations.find(o => o?.observationWindow?.startMinute === start && o.observationWindow.endMinute === end);
  if (exact) {
    const observation = structuredClone(exact);
    observation.hour = firstHour;
    observation.observedSeconds = durationSeconds;
    return { observation, startMinute: start, endMinute: end, durationSeconds, wrapsMidnight: end <= start };
  }
  const first = observations[firstHour];
  if (!first) throw new Error(`No observation is available for ${formatMinuteOfDay(firstHour * 60)}–${formatMinuteOfDay(firstHour * 60 + 60)}.`);
  const rows = Object.fromEntries(APPROACHES.map(a => [a.id, {
    ...structuredClone(first.approaches[a.id]),
    initialQueue: Number(first.approaches[a.id]?.initialQueue || 0),
    initialWaits: structuredClone(first.approaches[a.id]?.initialWaits || []),
    arrivals: 0,
    headwaySeconds: 0,
    headwaySource: 'Window-weighted observed service rate'
  }]));
  const serviceSeconds = Object.fromEntries(APPROACHES.map(a => [a.id, 0]));
  let cursor = start;
  while (cursor < endAbs) {
    const hour = Math.floor(cursor / 60) % 24;
    const segmentEnd = Math.min(endAbs, (Math.floor(cursor / 60) + 1) * 60);
    const overlapSeconds = (segmentEnd - cursor) * 60;
    const observation = observations[hour];
    if (!observation) throw new Error(`No observation is available for ${formatMinuteOfDay(hour * 60)}–${formatMinuteOfDay(hour * 60 + 60)}.`);
    if (observation.observationWindow) throw new Error(`This observation covers a custom interval. Select its exact saved start/end time (${formatMinuteOfDay(observation.observationWindow.startMinute)}–${formatMinuteOfDay(observation.observationWindow.endMinute)}).`);
    const sourceSeconds = Number(observation.observedSeconds);
    if (!(sourceSeconds > 0)) throw new Error(`Observation duration is invalid for ${formatMinuteOfDay(hour * 60)}.`);
    for (const a of APPROACHES) {
      const source = observation.approaches[a.id];
      if (!source) throw new Error(`Missing ${a.label} data for ${formatMinuteOfDay(hour * 60)}.`);
      rows[a.id].arrivals += Number(source.arrivals || 0) * overlapSeconds / sourceSeconds;
      const headway = Number(source.headwaySeconds);
      if (headway > 0) serviceSeconds[a.id] += overlapSeconds / headway;
      else serviceSeconds[a.id] = NaN;
    }
    cursor = segmentEnd;
  }
  for (const a of APPROACHES) {
    rows[a.id].arrivals = Math.round(rows[a.id].arrivals);
    rows[a.id].headwaySeconds = Number.isFinite(serviceSeconds[a.id]) && serviceSeconds[a.id] > 0
      ? durationSeconds / serviceSeconds[a.id]
      : null;
  }
  return {
    observation: {
      hour: firstHour,
      observedSeconds: durationSeconds,
      source: `Time-window aggregate ${formatMinuteOfDay(start)}–${formatMinuteOfDay(end)}`,
      date: first.date || '',
      approaches: rows
    },
    startMinute: start,
    endMinute: end,
    durationSeconds,
    wrapsMidnight: end <= start
  };
}
