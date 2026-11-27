# Quantum Lab Simulator — Frontend (Phase 2)

React + TypeScript workstation for the FastAPI state-vector quantum simulator in
`../backend`. Every number shown in the UI comes from a real HTTP response or
from the user's own circuit; there are no mocked status values, fake results or
placeholder actions.

---

## 1. Requirements

- Node.js 20+ and npm 10+
- The backend running at `http://127.0.0.1:8000` (see `../README.md`)

Start the backend from the repository root:

```powershell
cd backend
..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

> On Windows use `npm.cmd` if PowerShell blocks the `.ps1` shims.

## 2. Setup and scripts

```powershell
cd frontend
npm.cmd install
npm.cmd run dev        # http://localhost:5173
```

Open **http://localhost:5173** (not `127.0.0.1:5173`): the backend CORS allow-list
contains `localhost:5173`.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on `127.0.0.1:5173` |
| `npm run build` | `tsc -b` then production bundle in `dist/` |
| `npm run preview` | Serve the production bundle on `127.0.0.1:4173` |
| `npm run typecheck` | Strict project type check (`tsc -b`) |
| `npm run lint` | ESLint (typescript-eslint + react-hooks) |
| `npm run test` | Vitest suite (61 tests, 5 files) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run generate:types` | Regenerate `src/types/openapi.ts` from `openapi.json` |

### API base URL

`VITE_API_BASE_URL` (see `.env.development` / `.env.example`) seeds the initial
connection target. The value can be changed at runtime in **Settings → API Base
URL**; it is persisted in `localStorage` and probed against `GET /api/health`
before background polling restarts. A failed probe reports `LINK OFFLINE` and
never fabricates an online state.

### Regenerating types

`openapi.json` is a captured copy of the live FastAPI document. To refresh it
and the generated types:

```powershell
Invoke-WebRequest http://127.0.0.1:8000/openapi.json -OutFile openapi.json
npm.cmd run generate:types
```

`src/types/openapi.ts` is generated — never hand-edit it. Add readable aliases in
`src/types/api.ts` and app-level types in `src/types/domain.ts`.

---

## 3. Architecture

```
src/
  components/
    circuit/    CircuitGrid, GatePalette, CircuitToolbar, PlacementDialog
    layout/     AppShell, TopBar, Sidebar, Inspector, ConsoleDock, PageHeader
    ui/         Button, Field, Panel, Tabs, Dialog, Badge, Stat, ToastHost, …
  data/         algorithm presets and JSON examples
  features/
    simulation/ RunControls + useSimulationRunner (all execute/measure/step calls)
  hooks/        TanStack Query hooks (health, gates, connection state)
  pages/        Dashboard, Circuit Workspace, Code Editor, Results, Algorithms,
                Documentation, Settings, NotFound
  services/
    api/        Axios client, endpoints, normalised ApiError
    monaco.ts   locally bundled Monaco workers, theme, JSON schema
    queryClient.ts
  store/        Zustand stores (circuit, settings, simulation, console, ui, toasts)
  types/        OpenAPI-generated types + domain types
  utils/        basis, circuit parsing/validation, results, formatting, angles
  test/         Vitest suites and fixtures
```

**Layering.** Presentation components never call Axios directly. Simulation calls
go through `useSimulationRunner` → `services/api` → the Axios client; parsing and
validation live in `utils/circuit.ts`; result shaping lives in `utils/results.ts`.
Stores hold state only.

**State.**
- `circuit` (persisted): circuit drafts, active circuit, gate placement state.
- `settings` (persisted): base URL, table density, page size, motion, console
  behaviour.
- `simulation` (run config + history persisted, last result in memory): shots,
  seed, noise configuration, step index, stored execute/measure/step response.
- `console`, `ui`, `toasts`: transient session state.

**Data fetching.** TanStack Query polls `GET /api/health` and `GET /api/gates`
silently in the background; the gate catalogue is the single source of truth for
palette entries, arity, parameter names and JSON-schema validation. Query keys
and intervals are defined in `src/hooks/useBackend.ts`.

**Routing.** `/`, `/circuit`, `/editor`, `/results`, `/algorithms`, `/docs`,
`/settings`, plus a not-found page. The Monaco editor route is lazy-loaded so the
editor bundle is only fetched when needed.

---

## 4. Backend contract used

| Method | Path | Use |
| --- | --- | --- |
| `GET` | `/` | Service discovery (documentation page) |
| `GET` | `/api/health` | Link status, version, Python/NumPy, limits |
| `GET` | `/api/gates` | Gate catalogue, arity, parameters, matrices |
| `POST` | `/api/circuit/execute` | Final state, probabilities, optional per-gate trace |
| `POST` | `/api/circuit/measure` | Sampled counts + ideal distribution |
| `POST` | `/api/circuit/step` | State after a prefix of the operation list |

Limits mirrored in `src/utils/circuit.ts`: 12 qubits, 500 operations, 100,000
shots. Domain errors arrive as HTTP 422 with `{ detail, error_type }` and are
surfaced verbatim (plus a readable fallback) by `ApiError`.

Supported gates: `I, X, Y, Z, H, S, T, RX, RY, RZ, CNOT, CZ, SWAP`.

### Basis and ordering conventions

- The state-vector index is **little-endian**: qubit 0 is the least significant
  bit (`index = Σ bit_i · 2^i`).
- API bit strings are printed **most significant qubit first**, so for two qubits
  the label `10` means q1 = 1, q0 = 0. The UI shows both the label and the index.
- For `CNOT` and `CZ`, `qubits[0]` is the **control** and `qubits[1]` is the
  **target**. The grid renders `q0 → q1` accordingly.
- Operations form a flat list applied in order; the workspace renders each
  operation as a column and appends new operations at the end.

These rules are also shown in the right-hand inspector and the Results page so
the convention is visible where the numbers are read.

---

## 5. Feature notes

- **Dashboard** — live link/telemetry, engine capabilities, gate catalogue,
  active-circuit summary, quick run.
- **Circuit Workspace** — gate palette from the live catalogue, click-to-place on
  wires (control first, then target for 2-qubit gates), manual placement dialog,
  qubit/operation management, validation, JSON editor shortcut.
- **Code Editor** — Monaco with a JSON schema generated from the live gate
  catalogue, local workers (no CDN), apply/import/execute/measure actions.
- **Simulation Results** — Recharts distribution and ideal-vs-observed charts,
  state-vector table, measurement table, execution trace, JSON export.
- **Simulation controls** — Run, Step forward/back, Measure, Reset; shots, seed,
  intermediate-state capture, noise model/target/probability, readout error;
  `Ctrl+Enter` run and `Ctrl+Shift+Enter` measure.
- **Algorithms** — six executable presets (Bell, GHZ, uniform superposition,
  Deutsch–Jozsa, Grover, rotation probe); execute here or load into the workspace.
- **Documentation** — endpoints, gate table, conventions and limits read live
  from the running service.
- **Settings** — base-URL probe, table density, result page size, reduced motion,
  console behaviour, local data reset.

Monaco is bundled locally with Vite workers (`?worker`); the JSON language
service is configured with the gate-derived schema and `qls-dark` theme. The
production build emits a large editor chunk (~2.9 MB) by design; it is loaded
lazily.

---

## 6. Verification

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build
```

Current status: typecheck and lint clean, **61/61 tests pass**, production build
succeeds. Tests cover basis conversion, angle/format helpers, circuit
parsing/validation/normalisation, presets and result shaping (see `src/test/`).

Live checks performed against the running backend:

- Dashboard telemetry and gate catalogue.
- Bell pair execute (`|00⟩`/`|11⟩` at 50%) and measure (1,024 shots → `00`/`11`).
- Step forward 1 → 2 and reset.
- Gate placement (`H` on q1) and 3-operation circuit.
- Seeded measurement reproducibility (seed `42`, 512 shots → identical counts on
  repeat) and depolarizing noise execution (`NOISE · DEPOLARIZING`).
- Intermediate-state trace (3 states) after enabling intermediate capture.
- Monaco editor loads, validates the Bell document and executes it.
- Grover preset → `|11⟩` 100%.
- Settings probe to an unreachable host reports offline, then restores online.

## 7. Known limitations

- **OpenQASM is not implemented.** The editor accepts the backend's JSON circuit
  contract only; there is no OpenQASM import/export.
- No authentication or multi-user projects: "project" is a local circuit
  selector, persisted in `localStorage`.
- Noise is sampled per trajectory by the backend; the UI displays the returned
  pure state, not a density matrix.
- No WebSocket streaming yet; long circuits use the synchronous HTTP endpoints.
