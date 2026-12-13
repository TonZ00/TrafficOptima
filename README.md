# TrafficOptima

TrafficOptima is a static, browser-only traffic signal timing workbench. It computes integer-second GO and derived STOP durations for two nonconflicting straight-through phases at an isolated four-way junction. All data stays in JavaScript memory until a user explicitly exports it. There is no backend, database, login, cookie, browser storage, telemetry, remote font, or CDN dependency.

## Run locally

Serve this folder with any static HTTP server that supports ES modules. For example, with Python 3:

```sh
python3 -m http.server 3000
```

Then open `http://localhost:3000`. In the managed preview workspace, the declared development command starts this static server on port 3000. No package installation is required.

## Use

The app opens with a clearly labelled synthetic weekday demonstration. Its default initial queue is two vehicles on every approach across all profiles and observation windows; newly added observations use the same default. Hourly synthetic arrivals follow the supplied Tagbilaran reference tables for five profiles; partial-hour windows prorate the overlapping hourly counts and round once per approach. These are estimated simulation inputs, not verified measured averages or official counts. Choose an hour, edit approach observations in Traffic Data, and save the observation before optimizing. A missing observation stays missing; demo values are not silently used after deletion. Use the optimizer to compute a selected hour or the 24 hourly plans, inspect the bounded-search details, and explicitly apply a plan to simulation. The schedule, analytics and report pages show results from completed calculations. Import/export use explicit local files.

## Model

For two phases A (north/south) and B (east/west), `C = GA + YA + RA + GB + YB + RB`, `STOP_A = C − GA − YA`, and `STOP_B = C − GB − YB`. Yellow is displayed separately and contributes to the other phase's STOP. The engine has deterministic evenly spaced arrivals; new vehicles appear on the approach at interval start and join the queue after up to 4.5 seconds, keeping the observed initial queue distinct. It also uses FIFO queues, arrivals-first ties, fractional headway times, phase-specific startup loss, and residual-queue accounting. Average accrued delay is queue residence time accumulated over the full horizon divided by initial plus new vehicles. The service headway defaults in the synthetic fixture to a documented 2 s/vehicle/lane assumption; this is not a measured saturation rate.

Optimization uses the Webster equation only as an explanatory seed, then enumerates configured integer green durations. It ranks feasible plans by accrued waiting, residual vehicles, maximum directional wait, vehicles served, cycle length, then green A. “Best” means best within the displayed search range, horizon, objective and model assumptions, not a universal or field-approved optimum.

The T-junction choice is intentionally blocked because no compatible turning-path geometry is included. Pedestrian phases, turning movements, field controller integration, adaptive control, and network coordination are out of scope. Educational timing values are not official standards. A responsible traffic authority must independently validate any real-world signal plan.

## Tests

Open **Help & Guide → Test runner** or use `tests/runner.html` to execute deterministic signal-equation, FIFO/conservation, delay-integral, fractional headway, optimizer grid, stable tie-break and import validation fixtures. The app does not run external requests after the static source files load.
