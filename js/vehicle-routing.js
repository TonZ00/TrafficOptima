const MOVEMENTS = ['straight', 'left', 'right'];
const PERMUTATIONS = [
  ['straight', 'left', 'right'], ['straight', 'right', 'left'],
  ['left', 'straight', 'right'], ['left', 'right', 'straight'],
  ['right', 'straight', 'left'], ['right', 'left', 'straight']
];

const EXIT_BY_MOVEMENT = {
  north: { straight: 'south', left: 'east', right: 'west' },
  south: { straight: 'north', left: 'west', right: 'east' },
  west: { straight: 'east', left: 'north', right: 'south' },
  east: { straight: 'west', left: 'south', right: 'north' }
};

export function chooseVehicleMovement(approachId, vehicleId) {
  const approachSeed = { north: 1, south: 2, west: 3, east: 4 }[approachId];
  if (!approachSeed) throw new Error(`Unknown approach: ${approachId}`);
  const index = Math.abs(Math.trunc(vehicleId));
  let hash = Math.imul(Math.floor(index / 3) + 1, 0x9e3779b1)
    ^ Math.imul(approachSeed, 0x85ebca6b);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return PERMUTATIONS[(hash >>> 0) % PERMUTATIONS.length][index % 3];
}

export function destinationApproach(approachId, movement) {
  const destination = EXIT_BY_MOVEMENT[approachId]?.[movement];
  if (!destination) throw new Error(`Unknown movement ${movement} from ${approachId}`);
  return destination;
}

export function destinationLanePoint(destination, { cx, cy, roadW, roadH, width, height }, movement = 'straight') {
  const laneOffset = movement === 'right' ? 0.36 : 0.12;
  switch (destination) {
    case 'north': return { x: cx + roadW * laneOffset, y: 0, dx: 0, dy: -1 };
    case 'south': return { x: cx - roadW * laneOffset, y: height, dx: 0, dy: 1 };
    case 'east': return { x: width, y: cy + roadH * laneOffset, dx: 1, dy: 0 };
    case 'west': return { x: 0, y: cy - roadH * laneOffset, dx: -1, dy: 0 };
    default: throw new Error(`Unknown destination approach: ${destination}`);
  }
}

function turnPathViaPoint(start, exit, waypoint, incoming, radius) {
  const outgoing = { x: exit.dx, y: exit.dy };
  const bend = { x: incoming.x + outgoing.x, y: incoming.y + outgoing.y };
  const bendLength = Math.hypot(bend.x, bend.y);
  if (!bendLength) throw new Error('Turn path cannot reverse direction');
  const middle = { x: bend.x / bendLength, y: bend.y / bendLength };
  const scale = Math.max(0, radius);
  return [
    [start,
      { x: start.x + incoming.x * scale, y: start.y + incoming.y * scale },
      { x: waypoint.x - middle.x * scale, y: waypoint.y - middle.y * scale },
      waypoint],
    [waypoint,
      { x: waypoint.x + middle.x * scale, y: waypoint.y + middle.y * scale },
      { x: exit.x - outgoing.x * scale, y: exit.y - outgoing.y * scale },
      { x: exit.x, y: exit.y }]
  ];
}

export function turnPathThroughCenter(start, exit, center, incoming, radius) {
  return turnPathViaPoint(start, exit, center, incoming, radius);
}

export function turnPathAroundCorner(start, exit, corner, incoming, radius, { totalSeconds = 5.5, arcSeconds = 0.7 } = {}) {
  const outgoing = { x: exit.dx, y: exit.dy };
  const scale = Math.max(1, radius);
  const arcStart = { x: corner.x - incoming.x * scale, y: corner.y - incoming.y * scale };
  const arcEnd = { x: corner.x + outgoing.x * scale, y: corner.y + outgoing.y * scale };
  const k = 0.5522847498;
  const entryLength = Math.hypot(arcStart.x - start.x, arcStart.y - start.y);
  const exitLength = Math.hypot(exit.x - arcEnd.x, exit.y - arcEnd.y);
  const straightSeconds = Math.max(0, totalSeconds - arcSeconds);
  const entrySeconds = straightSeconds * entryLength / Math.max(1e-9, entryLength + exitLength);
  const exitSeconds = straightSeconds - entrySeconds;
  const joinSpeed = 3 * k * scale / Math.max(1e-9, arcSeconds);
  const line = (from, to, direction, length, duration, startsFromRest, endsAtEdge) => {
    const joinHandle = Math.min(length / 3, joinSpeed * duration / 3);
    return [from,
      { x: from.x + direction.x * (startsFromRest ? 0 : joinHandle), y: from.y + direction.y * (startsFromRest ? 0 : joinHandle) },
      { x: to.x - direction.x * (endsAtEdge ? 0 : joinHandle), y: to.y - direction.y * (endsAtEdge ? 0 : joinHandle) },
      to];
  };
  const arc = [arcStart,
    { x: arcStart.x + incoming.x * scale * k, y: arcStart.y + incoming.y * scale * k },
    { x: arcEnd.x - outgoing.x * scale * k, y: arcEnd.y - outgoing.y * scale * k },
    arcEnd];
  return [
    line(start, arcStart, incoming, entryLength, entrySeconds, true, false),
    arc,
    line(arcEnd, { x: exit.x, y: exit.y }, outgoing, exitLength, exitSeconds, false, true)
  ];
}

export function cornerTurnDurations(lengths, totalSeconds, arcSeconds) {
  if (lengths.length !== 3 || lengths.some(length => !Number.isFinite(length) || length < 0)
    || !Number.isFinite(totalSeconds) || totalSeconds <= 0 || !Number.isFinite(arcSeconds) || arcSeconds < 0) {
    throw new Error('Invalid corner-turn timing values');
  }
  const arcDuration = Math.min(totalSeconds, arcSeconds);
  const straightLength = lengths[0] + lengths[2];
  const beforeRatio = straightLength ? lengths[0] / straightLength : 0.5;
  const straightDuration = totalSeconds - arcDuration;
  return [straightDuration * beforeRatio, arcDuration, straightDuration * (1 - beforeRatio)];
}

export function scheduleConflictFreeJourneys(journeys, nextGreen, crossingSeconds, serviceGap = 1.8, clearance = 0.3) {
  const ordered = [...journeys].sort((a, b) => a.atLine - b.atLine || a.approach.localeCompare(b.approach) || a.id - b.id);
  const lastByApproach = new Map();
  for (const journey of ordered) {
    let earliest = Math.max(journey.atLine, (lastByApproach.get(journey.approach) ?? -Infinity) + serviceGap);
    journey.depart = nextGreen(earliest, journey.group, crossingSeconds, journey.approach);
    lastByApproach.set(journey.approach, journey.depart);
  }
  return [...journeys];
}
