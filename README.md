# Quantum Lab Simulator — Phase 1 Backend

A modular **state-vector quantum circuit simulator** exposed as a FastAPI
service. It implements the physics directly with complex NumPy arrays (no
Qiskit), validates every request, and returns intermediate states,
probability distributions and measurement counts suitable for a React
visualisation frontend.

**Status:** Phase 1 complete — 120 automated tests pass and every endpoint
has been exercised against a live Uvicorn server.

---

## 1. Architecture

```
QuantumLabSimulation/
├── .venv/                     # local virtual environment (not committed)
├── .gitignore
├── README.md
└── backend/
    ├── main.py                # FastAPI app, CORS, error handlers, /, /api/health
    ├── requirements.txt
    ├── pytest.ini             # test discovery + import path
    ├── models/
    │   ├── __init__.py
    │   └── schemas.py         # Pydantic request/response contracts
    ├── routers/
    │   ├── __init__.py
    │   └── circuit.py         # /api/gates, /api/circuit/{execute,measure,step}
    ├── simulation/
    │   ├── __init__.py
    │   ├── errors.py          # SimulationError hierarchy -> HTTP 422
    │   ├── gates.py           # gate registry, unitaries, per-gate validation
    │   ├── engine.py          # StateVector, Circuit, gate application, stepping
    │   ├── measurement.py     # shot sampling, counts, readout error
    │   └── noise.py           # stochastic Pauli / amplitude-damping channels
    └── tests/
        ├── test_gates.py
        ├── test_engine.py
        ├── test_measurement.py
        ├── test_noise.py
        └── test_api.py
```

Dependency direction is strictly one-way:

```
main.py ──> routers ──> models
                 └───> simulation ──> gates / engine / noise / measurement
```

`main.py` contains no physics, and the simulation package knows nothing about
HTTP or Pydantic.

### Basis-state convention (important)

* A circuit with `n` qubits has a state vector of `2**n` complex amplitudes.
* **Qubit 0 is the least significant bit** of the basis index:
  `b_q = (i >> q) & 1`. This matches Qiskit.
* For 2 qubits: `index 0 = |00>`, `1 = |01>`, `2 = |10>`, `3 = |11>`.
* API bit strings are written **most-significant qubit first**:
  `index 2 -> "10"`. So in `"01"` the rightmost character is qubit 0.
* Gate matrices use the operation's first qubit as the most significant bit
  of the matrix index. For `CNOT`/`CZ`, `qubits[0]` is the control and
  `qubits[1]` the target.

Gate application reshapes the state into an `n`-dimensional tensor, moves the
target axes to the front, applies the `2^k × 2^k` matrix, and transposes back.
This is `O(2^n)` per gate and never materialises the full `2^n × 2^n` operator.

---

## 2. Supported gates

| Gate | Qubits | Parameters | Matrix / action |
|------|--------|------------|-----------------|
| `I` | 1 | — | identity |
| `X` | 1 | — | Pauli-X (bit flip) |
| `Y` | 1 | — | Pauli-Y |
| `Z` | 1 | — | Pauli-Z (phase flip) |
| `H` | 1 | — | `1/√2 [[1,1],[1,-1]]` |
| `S` | 1 | — | `diag(1, i)` |
| `T` | 1 | — | `diag(1, e^{iπ/4})` |
| `RX` | 1 | `theta` | `cos(θ/2)I − i sin(θ/2)X` |
| `RY` | 1 | `theta` | `cos(θ/2)I − i sin(θ/2)Y` |
| `RZ` | 1 | `theta` | `diag(e^{−iθ/2}, e^{iθ/2})` |
| `CNOT` | 2 | — | control = first qubit, target = second |
| `CZ` | 2 | — | `diag(1,1,1,−1)` |
| `SWAP` | 2 | — | exchanges the two qubits |

Gate names are trimmed and case-insensitive (`"cnot"` works). Rotation angles
are in radians. All matrices are verified to be unitary at import time.

---

## 3. Setup

Requires **Python 3.11+** (developed and tested on 3.12.10).

### Windows PowerShell

```powershell
cd D:\Projects\QuantumLabSimulation
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt

cd backend
uvicorn main:app --reload --port 8000
```

### macOS / Linux

```bash
cd QuantumLabSimulation
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt

cd backend
uvicorn main:app --reload --port 8000
```

Then open:

* Swagger UI: <http://127.0.0.1:8000/docs>
* ReDoc: <http://127.0.0.1:8000/redoc>
* OpenAPI JSON: <http://127.0.0.1:8000/openapi.json>

> The app uses absolute imports (`from simulation...`, `from models...`), so
> run `uvicorn` **from the `backend/` directory** (or set `PYTHONPATH=backend`).

CORS is pre-configured for the React dev server. Override the allowed origins
with a comma-separated environment variable:

```powershell
$env:CORS_ORIGINS = "http://localhost:5173,https://my-frontend.example"
```

---

## 4. API

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/` | service discovery |
| `GET` | `/api/health` | health, versions, simulator limits |
| `GET` | `/api/gates` | gate catalogue with matrices |
| `POST` | `/api/circuit/execute` | run a circuit, return final state |
| `POST` | `/api/circuit/measure` | run a circuit, sample measurement counts |
| `POST` | `/api/circuit/step` | apply the first `step` operations only |

All errors caused by invalid input return **HTTP 422** with:

```json
{
  "detail": "Invalid operation at index 0 (FOO on qubits (0,)): Unsupported gate 'FOO'. Supported gates: I, X, Y, Z, H, S, T, RX, RY, RZ, CNOT, CZ, SWAP",
  "error_type": "CircuitValidationError"
}
```

Pydantic body errors additionally include an `errors` array.

### 4.1 Execute a Bell circuit

```bash
curl -X POST http://127.0.0.1:8000/api/circuit/execute \
  -H "Content-Type: application/json" \
  -d '{
    "circuit": {
      "name": "Bell pair",
      "num_qubits": 2,
      "operations": [
        {"gate": "H",   "qubits": [0]},
        {"gate": "CNOT","qubits": [0, 1]}
      ]
    },
    "include_intermediate": false
  }'
```

Response (trimmed):

```json
{
  "num_qubits": 2,
  "operations_applied": 2,
  "final_state": {
    "num_qubits": 2,
    "amplitudes": [[0.707106781187, 0.0], [0.0, 0.0], [0.0, 0.0], [0.707106781187, 0.0]],
    "probabilities": [
      {"state": "00", "index": 0, "probability": 0.5},
      {"state": "11", "index": 3, "probability": 0.5}
    ],
    "norm": 1.0
  },
  "intermediate_states": [],
  "noise_applied": false,
  "execution_time_ms": 0.412
}
```

Set `"include_intermediate": true` to receive one `IntermediateState` per gate
(each contains the step index, gate, qubits and full `StateInfo`). The total
number of returned amplitudes is capped at 50,000; oversized requests get a
422 that asks you to reduce the circuit or disable the flag.

### 4.2 Measure a Bell circuit

```bash
curl -X POST http://127.0.0.1:8000/api/circuit/measure \
  -H "Content-Type: application/json" \
  -d '{
    "circuit": {
      "num_qubits": 2,
      "operations": [
        {"gate": "H",    "qubits": [0]},
        {"gate": "CNOT", "qubits": [0, 1]}
      ]
    },
    "shots": 4000,
    "seed": 2024
  }'
```

Observed response:

```json
{
  "num_qubits": 2,
  "shots": 4000,
  "counts": {"11": 2010, "00": 1990},
  "probabilities": [
    {"state": "00", "index": 0, "probability": 0.5},
    {"state": "11", "index": 3, "probability": 0.5}
  ],
  "empirical_probabilities": [
    {"state": "11", "index": 3, "probability": 0.5025},
    {"state": "00", "index": 0, "probability": 0.4975}
  ],
  "most_frequent": "11",
  "noise_applied": false,
  "readout_error": 0.0,
  "execution_time_ms": 2.11
}
```

`counts` never contains `01` or `10` for this circuit.

### 4.3 Step through a circuit

```bash
curl -X POST http://127.0.0.1:8000/api/circuit/step \
  -H "Content-Type: application/json" \
  -d '{
    "circuit": {
      "num_qubits": 2,
      "operations": [
        {"gate": "H",    "qubits": [0]},
        {"gate": "CNOT", "qubits": [0, 1]}
      ]
    },
    "step": 1
  }'
```

Returns the state after `H` (`00`/`01` at 0.5 each), the operation that was
just applied (`H`) and the next one (`CNOT`). `step=0` returns `|00>`.

### 4.4 Noise (optional)

Add a `noise` block to execute/measure/step:

```json
{
  "model": "depolarizing",
  "probability": 0.01,
  "apply_to": "all",
  "readout_error": 0.0
}
```

| Field | Values | Meaning |
|-------|--------|---------|
| `model` | `depolarizing`, `bit_flip`, `phase_flip`, `amplitude_damping` | channel applied after each gate |
| `probability` | `0.0 … 1.0` | error probability per gate and affected qubit |
| `apply_to` | `all`, `single_qubit`, `two_qubit` | which gates receive noise |
| `readout_error` | `0.0 … 0.5` | per-qubit bit flip after measurement (measure endpoint) |

Because the simulator tracks a pure state, noise is sampled as a **quantum
trajectory**: one execute call returns one stochastic run. The measure
endpoint re-runs the circuit once per shot when state noise is non-zero, so
the returned counts are the correctly averaged distribution. The
`probabilities` field is always the ideal, noise-free distribution; `counts`
and `empirical_probabilities` reflect the noisy run.

---

## 5. Validation and limits

* Gate name must exist; qubit counts must match the gate arity.
* Qubit indices must be integers inside `0..n-1`; duplicates are rejected
  (with a specific message for control/target collisions).
* Rotation gates require exactly one finite parameter; fixed gates require
  none. `NaN`/`inf` are rejected.
* Every state is checked for normalisation after each gate; non-unitary
  operators are refused.
* Circuit-level limits (also exposed by `/api/health`):

| Limit | Value |
|-------|-------|
| Qubits per circuit | 12 |
| Operations per circuit | 500 |
| Shots per measurement | 100,000 |
| Intermediate amplitudes per response | 50,000 |
| Noisy sampling budget (`shots × gates × 2^n`) | 20,000,000 |

---

## 6. Tests

```powershell
cd backend
python -m pytest -v
```

Current result:

```
120 passed in 5.62s
```

The suite covers every mandatory case:

* initial one-qubit state is `|0>`;
* `X|0> = |1>`;
* `H|0>` gives probabilities `0.5 / 0.5`;
* `H·H|0> = |0>`;
* Bell circuit produces `(|00> + |11>)/√2`;
* Bell measurement yields only `00`/`11` in approximately equal counts;
* invalid gate names, qubit indices and shot counts are rejected (422 over
  HTTP, domain exceptions in the engine).

Additional coverage includes basis-ordering (little-endian) checks, CNOT
control/target direction, CZ/SWAP/rotation behaviour, normalization, stepping,
intermediate snapshots, every noise channel, readout error, reproducible
seeding, CORS preflight, OpenAPI availability and error shapes.

---

## 7. Design decisions worth knowing

* **No Qiskit / no dense operator matrices.** Gates are applied as local
  tensor contractions, keeping memory at `O(2^n)`.
* **Two validation layers.** Pydantic enforces structure and ranges; the
  simulation package enforces physics (gate names, arity, qubit ranges,
  finite parameters, normalisation). Domain errors are converted to 422 in
  one place (`main.py`), so routers stay thin.
* **Immutability where it matters.** `Operation` and `Circuit` are frozen
  dataclasses; a `Circuit` cannot exist in an invalid state.
* **Deterministic JSON.** Amplitudes/probabilities are rounded to 12 decimal
  places, distributions are sorted, and counts are ordered by frequency.
  Negative zero is normalised to `0.0`.
* **Reproducibility.** `seed` seeds a `numpy.random.default_rng` per request.

---

## 8. Handover to Phase 2 (React + TypeScript)

* CORS already allows `http://localhost:5173`, `:3000` and `:4173`.
* Response shapes are stable and flat enough to feed a histogram/bloch-sphere
  UI directly. `amplitudes` uses `[real, imag]` pairs; `probabilities` already
  includes the basis label and integer index.
* Suggested next steps: generate TypeScript types from
  `/openapi.json` (e.g. `openapi-typescript`), add WebSocket streaming for
  long circuits, and add density-matrix support if mixed-state noise averages
  must be returned as a state rather than sampled trajectories.
