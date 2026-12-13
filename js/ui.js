// Local decorative SVG icons; controls retain their visible text and accessible names.
const paths = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  'traffic-data': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>',
  intersection: '<path d="M8 3v5H3m13-5v5h5M8 21v-5H3m13 5v-5h5M12 3v3m0 12v3M3 12h3m12 0h3"/>',
  simulation: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
  optimizer: '<path d="m14 3-9 11h6l-1 7 9-11h-6Z"/>',
  analytics: '<path d="M4 3v17h17M8 15v-4m5 4V7m5 8V4"/>',
  schedule: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h1m6 0h1m-8 3h1"/>',
  reports: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 13h8m-8 4h6"/>',
  help: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  settings: '<path d="M4 7h8m4 0h4M4 17h3m4 0h9"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  print: '<path d="M7 8V3h10v5M6 17H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><path d="M7 14h10v7H7Zm10-3h1"/>',
  play: '<path d="m7 4 13 8-13 8Z"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};

export function uiIcon(name) {
  const path = paths[name];
  return path ? `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>` : '';
}

const actionIcons = {
  advanced: 'settings', 'run-day': 'schedule', 'run-hour': 'optimizer',
  'sim-start': 'play', 'sim-pause': 'pause', 'sim-reset': 'reset',
  'sim-baseline': 'reset', 'sim-optimized': 'optimizer',
  'add-observation': 'add', 'delete-observation': 'trash',
  'save-observation': 'check', 'save-intersection': 'check', 'save-advanced': 'check',
  apply: 'check', discard: 'reset', cancel: 'close', 'close-modal': 'close',
  'view-computation': 'analytics', 'replay-day': 'play', 'test-run': 'check',
  template: 'download', print: 'print', 'commit-csv': 'check', 'commit-json': 'check'
};

export function decorateActions(root) {
  if (!root) return;
  for (const button of root.querySelectorAll('.btn')) {
    if (button.querySelector('.ui-icon')) continue;
    const action = button.dataset.action || '';
    const name = actionIcons[action] || (action.startsWith('export-') ? 'download'
      : action.startsWith('import-') ? 'upload' : button.dataset.route);
    if (name) button.insertAdjacentHTML('afterbegin', uiIcon(name));
  }
}
