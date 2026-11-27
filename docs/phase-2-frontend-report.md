# Phase 2 — Frontend Milestone Report

**Project:** QuantumLabSimulation
**Scope:** React + TypeScript workstation for the existing FastAPI state-vector simulator
**Status:** Complete — typecheck, lint, 61/61 tests and production build pass; live-backend verification done
**Backend:** unchanged (its 120 tests remain green)

---

## 1. What was delivered

| Milestone | Result |
| --- | --- |
| 2.1 Project setup | Vite + React 19 + TypeScript 5.9 (strict), Tailwind 3.4, Zustand 5, TanStack Query 5, Axios, Recharts 3, Monaco 0.58, React Router 7; `openapi-typescript` types generated from the live document |
| 2.2 Design system and shell | CSS-variable graphite/cyan tokens, typography, density modes; top bar, responsive sidebar, right inspector, bottom execution console, toasts, error boundary |
| 2.3 Dashboard | Live health/telemetry, capability limits, gate catalogue, active circuit summary, quick run |
| 2.4 Backend integration | Typed Axios client with transport logging, normalised `ApiError`, silent background health/gate polling, runtime base-URL switch with real probe |
| 2.5 Circuit workspace | Catalogue-driven palette, click-to-place (control → target), placement dialog, qubit/operation management, validation, depth/limit reporting |
| 2.6 Code editor | Monaco JSON editor bundled locally, live gate-derived schema, validation, apply/import/execute/measure |
| 2.7 Results | Recharts distribution and ideal-vs-observed charts, state-vector and measurement tables, execution trace, JSON export |
| 2.8 Simulation controls | Run / Step forward / Step back / Measure / Reset; shots, seed, intermediate states, noise model/target/probability, readout error, keyboard shortcuts |
| 2.9 Tests and quality | 5 Vitest suites (61 tests), ESLint clean, strict typecheck clean, production build verified |

Also included: six executable algorithm presets, a live-contract documentation
page, settings with connection probe and local-data controls, and a not-found
route.

## 2. Contract fidelity

- Types are generated from the captured `openapi.json`; the gate catalogue drives
  the palette, arity, parameters and JSON schema.
- Limits mirrored in the client: 12 qubits, 500 operations, 100,000 shots.
- HTTP 422 `{ detail, error_type }` is preserved and shown with a readable
  fallback; network and timeout failures are distinguished.
- No fabricated connection state: the UI only reports `online` after a real
  `/api/health` response and shows the measured round-trip.
- Basis rules are documented in-product: little-endian state index, MSB-first bit
  strings, `CNOT`/`CZ` control = `qubits[0]`, target = `qubits[1]`.

## 3. Verification evidence

Commands (from `frontend/`):

```
npm.cmd run typecheck   → clean
npm.cmd run lint        → clean
npm.cmd run test        → 61 passed (5 files)
npm.cmd run build       → success (Monaco lazy chunk ~2.9 MB, expected)
```

Live checks against `http://127.0.0.1:8000`:

- Health: `status ok`, version 1.0.0, Python 3.12.10, NumPy 2.5.5.
- Gate catalogue: 13 gates rendered with descriptions and matrices.
- Bell pair execute: `|00⟩` 50%, `|11⟩` 50%, norm 1, entropy 1 bit.
- Bell pair measure, 1,024 shots: counts `00: 521`, `11: 503`; ideal 50/50 shown
  alongside observed frequencies.
- Step forward 1 → 2 and Reset (clears result and step position, circuit kept).
- Gate placement: `H` appended on q1; validation stayed ready; 3 operations.
- Seeded reproducibility: seed `42`, 512 shots → identical counts on repeat
  (`134/130/129/119`).
- Noise: depolarizing at 20% executes; results header shows
  `NOISE · DEPOLARIZING`.
- Intermediate states: 3-state trace with per-step leading outcome.
- Code editor: Monaco loads, validates the Bell document, executes successfully.
- Algorithms: Grover preset → `|11⟩` 100%, entropy 0.
- Settings: probe to `http://127.0.0.1:8999` reports `LINK OFFLINE` / probe
  failed; restoring `http://127.0.0.1:8000` returns `LINK ONLINE`.

## 4. Known constraints

- **OpenQASM is not implemented** — the editor is JSON-only, matching the backend
  contract.
- The inspector and sidebar are hidden below `xl`/`lg` breakpoints by design; the
  inspector is available through the top-bar toggle at smaller widths.
- Monaco's first dev-mode load takes a few seconds; the production bundle serves
  it as a lazy chunk.
- Noise results are single sampled trajectories (the backend returns pure states),
  not density matrices.
- "Projects" are local circuit drafts in `localStorage`; there is no server-side
  project store or authentication.

## 5. How to run

```powershell
# backend (repo root)
cd backend
..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000

# frontend
cd frontend
npm.cmd install
npm.cmd run dev
# open http://localhost:5173
```

See `frontend/README.md` for architecture, scripts, conventions and the full
verification checklist.

## 6. Repository state

Frontend sources, configs, tests and documentation are added but **not committed**.
The backend and its tests were not modified.
