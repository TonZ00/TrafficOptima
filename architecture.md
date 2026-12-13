# Architecture and design

TrafficOptima is a static, client-side HTML5/CSS3/Vanilla JavaScript application served as ES modules. It has no backend or persistent data store; application state and calculations live in JavaScript memory, with explicit local import/export.

`store.js` owns application state and defaults; `traffic-model.js` normalizes observations; `signals.js` handles phase and timing equations; `simulator.js` builds deterministic arrivals, simulates queues, and can optionally return per-vehicle arrival/departure events; `optimizer.js` ranks feasible plans using the simulator; `renderer.js` paints the intersection and animates those same events during live playback; `app.js` connects controls, statistics, and canvas. Optimizer candidate runs omit the optional event timeline to avoid excess allocation. Tests run under Node via `npm test`.

Visual design follows the existing approved TrafficOptima interface: compact navy/slate navigation and canvas, blue primary actions, legible cards, responsive layouts, and restrained motion. The live canvas is an explanatory cartoon intersection, not a calibrated traffic engineering tool.
