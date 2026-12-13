const DIRECTIONS = [
  { id: 'north', label: 'North', green: 'greenA', yellow: 'yellowA', allRed: 'allRedA', red: 'redA' },
  { id: 'south', label: 'South', green: 'greenA', yellow: 'yellowA', allRed: 'allRedA', red: 'redA' },
  { id: 'east', label: 'East', green: 'greenB', yellow: 'yellowB', allRed: 'allRedB', red: 'redB' },
  { id: 'west', label: 'West', green: 'greenB', yellow: 'yellowB', allRed: 'allRedB', red: 'redB' }
];

export function directionalTimingRows(plan, timing) {
  if (!plan || !timing) return [];
  return DIRECTIONS.map(({ id, label, green, yellow, allRed, red }) => ({
    id,
    label,
    goSeconds: Number(plan[green]) / 2,
    stopSeconds: timing[red],
    yellowSeconds: Number(plan[yellow]),
    allRedSeconds: Number(plan[allRed]),
    cycleSeconds: timing.cycle
  }));
}

export const REPORT_METRICS = [
  { key: 'averageAccruedDelay', label: 'Average accrued delay', unit: 's/vehicle' },
  { key: 'totalWaitingSeconds', label: 'Total accrued waiting', unit: 'vehicle-seconds' },
  { key: 'maximumQueue', label: 'Maximum queue', unit: 'vehicles' },
  { key: 'served', label: 'Vehicles served', unit: 'vehicles' },
  { key: 'residual', label: 'End-of-window residual queue', unit: 'vehicles' }
];

export function comparisonRows(result) {
  const baseline = result?.baselineMetrics;
  const optimized = result?.metrics;
  const stale = result?.status === 'stale';
  return REPORT_METRICS.map(({ key, label, unit }) => {
    const baselineValue = baseline?.[key] ?? null;
    const optimizedValue = optimized?.[key] ?? null;
    return {
      key, label, unit, baselineValue, optimizedValue,
      change: stale || baselineValue === null || optimizedValue === null ? null : optimizedValue - baselineValue,
      stale
    };
  });
}
