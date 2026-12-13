# Product requirements

TrafficOptima is a browser-only traffic signal timing workbench built with HTML, CSS, and vanilla JavaScript. It must keep user data in memory unless explicitly exported; do not add a backend, database, authentication, telemetry, or browser persistence.

The implemented intersection is a four-way N/S and E/W junction with exclusive North, South, East, and West signal phases and yellow/all-red clearance. The deterministic simulation uses reproducible arrivals, FIFO queues, fractional service headways, startup loss, complete-window queue-delay accounting, and residual queues. Playback speed changes presentation only; it must not change model totals.

**Live queue consistency:** the live canvas and the Live Traffic Statistics cards must be derived from the same per-vehicle arrival and departure events for the selected observation interval and plan. At any playback time, each direction's displayed queue count must equal the number of visible vehicles that have reached that approach's queue and have not yet departed. Do not generate an independent fixed-rate traffic stream for live playback. Preserve animated edge-to-queue arrivals, FIFO ordering, movement routing, the existing lane assignments, and canvas readability.

Optimized and baseline comparisons use the same deterministic trace and horizon. Optimization is bounded to its stated search range and educational assumptions, not a field-approved signal plan. Preserve responsive layout, accessible labels, clear metric units, and the existing local-only workflow.
