# TrafficOptima implementation plan

## Scope and implementation
Build the requested browser-only application using semantic HTML, CSS, and vanilla JavaScript ES modules. All state stays in memory; no backend, database, authentication, cookies, or browser persistence. A clearly marked synthetic demo profile supplies reproducible sample data. Users can enter hourly observations, import/export CSV and versioned JSON, configure a validated four-way straight-through model, optimize one hour or a daily schedule, inspect simulations and comparisons, and print reports.

Separate raw observations, validation, signal equations, deterministic queue simulation, exhaustive integer search, SVG charts, Canvas rendering, and data IO into `js/` modules. Optimization runs in a local Web Worker with progress and cancellation; an async cooperative fallback remains available. The supported geometry is an isolated four-way junction with compatible N/S and E/W straight-through phases. T-junction selection explains that turning geometry is not supported. Search findings are explicitly bounded to the chosen ranges, objective and assumptions.

## Project structure
- `index.html`: accessible app shell, sidebar navigation, page root and dialogs.
- `css/styles.css`: blueprint palette, responsive layout, accessible controls and print presentation.
- `js/app.js`: routing, in-memory state, rendering and event delegation.
- `js/store.js`, `validation.js`, `traffic-model.js`: profiles, observations, data normalization and validation.
- `js/signals.js`, `simulator.js`, `optimizer.js`, `optimizer.worker.js`: timing equations, reproducible engine, Webster seed, bounded grid search and background progress/cancel.
- `js/renderer.js`, `charts.js`: Canvas 2D junction and accessible SVG/chart data tables.
- `js/io.js`: safe CSV/JSON import/export and print helpers.
- `tests/`: deterministic browser-run fixtures; `public/manus-routes.json`: declared page routes.
- `README.md`: static serving, usage, formulas and model limitations.

## Design
Use the supplied blueprint as the primary visual system: precise public-service operations dashboard, 240px navy rail (#142C43), 64px top bar, 24px page padding, calm slate (#F1F5F9) background, white bordered cards, saturated blue actions (#2563EB), and signal colors only for actual states. The screen structure favors four compact KPI cards over a two-column workspace, with the junction canvas paired with its computed timing summary. On narrow screens the rail becomes a drawer and data tables scroll within their panels.

Core principles: transparent computation, operational clarity, restrained color, and responsive accessibility. Signature details: compact phase-state badges, clearly marked synthetic-data chips, and blue computed-result accents. Use system Segoe UI/Arial with tabular numerals, visible focus rings, text alternatives for charts, reduced-motion support, and print-specific report styling. Brand mark: a simple four-quadrant junction glyph framed by a blue square beside the TrafficOptima wordmark. Brand essence: a transparent local traffic-timing workbench; precise, calm, candid. Voice is direct and explicit: “Run the selected hour” and “Best feasible plan in the tested range.”

## Runtime and dependencies
The app is static and dependency-free. A platform-managed foreground static development server serves the project on port 3000. No remote fonts, imagery, CDN, or network requests are used by app code. All export files are explicitly downloaded by the user.
