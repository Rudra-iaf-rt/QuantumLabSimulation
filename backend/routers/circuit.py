"""REST endpoints for gate discovery, execution, stepping and measurement.

All routes are mounted under ``/api`` by :mod:`main`.  The router is a thin
translation layer: it converts Pydantic payloads into validated simulator
objects, calls :mod:`simulation`, and serialises the result.  No physics lives
here.
"""

from __future__ import annotations

import time

import numpy as np
from fastapi import APIRouter

from models.schemas import (
    BasisStateProbability,
    CircuitDefinition,
    ErrorResponse,
    ExecuteRequest,
    ExecuteResponse,
    GateInfo,
    GateOperation,
    GatesResponse,
    IntermediateState,
    MeasureRequest,
    MeasureResponse,
    NoiseConfig,
    StateInfo,
    StepRequest,
    StepResponse,
)
from simulation.engine import (
    Circuit,
    Operation,
    StateVector,
    ensure_intermediate_capture_allowed,
    execute,
)
from simulation.errors import CircuitValidationError
from simulation.gates import list_gate_specs
from simulation.measurement import (
    probability_distribution,
    simulate_measurement,
)
from simulation.noise import NoiseModel

router = APIRouter(tags=["Quantum Circuit"])

_ROUND_DIGITS = 12

_ERROR_RESPONSES = {
    422: {
        "model": ErrorResponse,
        "description": "Invalid circuit, gate, qubit index or numeric parameter.",
    }
}


# ---------------------------------------------------------------------------
# Conversion helpers
# ---------------------------------------------------------------------------


def _clean(value: float, digits: int = _ROUND_DIGITS) -> float:
    """Round for stable JSON output and normalise negative zero."""
    rounded = round(float(value), digits)
    return 0.0 if rounded == 0.0 else rounded


def _probability(value: float) -> float:
    """Clamp a computed probability into [0, 1] for response validation."""
    return _clean(min(1.0, max(0.0, float(value))))


def _elapsed_ms(started: float) -> float:
    return round((time.perf_counter() - started) * 1000.0, 3)


def _to_domain_circuit(definition: CircuitDefinition) -> Circuit:
    return Circuit(
        num_qubits=definition.num_qubits,
        operations=tuple(
            Operation(
                gate=operation.gate,
                qubits=tuple(operation.qubits),
                params=tuple(operation.params),
            )
            for operation in definition.operations
        ),
    )


def _to_domain_noise(config: NoiseConfig | None) -> NoiseModel | None:
    if config is None:
        return None
    return NoiseModel(
        kind=config.model,
        probability=config.probability,
        apply_to=config.apply_to,
    )


def _basis_probabilities(state: StateVector) -> list[BasisStateProbability]:
    return [
        BasisStateProbability(
            state=label,
            index=int(label, 2),
            probability=_probability(probability),
        )
        for label, probability in probability_distribution(
            state.probabilities(), state.num_qubits
        )
    ]


def _state_info(state: StateVector) -> StateInfo:
    return StateInfo(
        num_qubits=state.num_qubits,
        amplitudes=[
            [_clean(amplitude.real), _clean(amplitude.imag)]
            for amplitude in state.amplitudes
        ],
        probabilities=_basis_probabilities(state),
        norm=_clean(state.norm),
    )


def _operation_schema(operation: Operation | None) -> GateOperation | None:
    if operation is None:
        return None
    return GateOperation(
        gate=operation.gate,
        qubits=list(operation.qubits),
        params=list(operation.params),
    )


def _noise_is_active(model: NoiseModel | None) -> bool:
    return model is not None and model.probability > 0.0


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@router.get(
    "/gates",
    response_model=GatesResponse,
    summary="List supported gates",
    description=(
        "Return metadata for every gate the simulator implements, including "
        "arity, parameter names and the fixed unitary matrix where applicable."
    ),
)
def get_gates() -> GatesResponse:
    """Return the gate catalogue used by the frontend palette."""
    gates: list[GateInfo] = []
    for spec in list_gate_specs():
        matrix = None
        if spec.num_params == 0:
            matrix = [
                [
                    [_clean(value.real), _clean(value.imag)]
                    for value in row
                ]
                for row in spec.matrix()
            ]
        gates.append(
            GateInfo(
                name=spec.name,
                num_qubits=spec.num_qubits,
                num_params=spec.num_params,
                param_names=list(spec.param_names),
                description=spec.description,
                matrix=matrix,
            )
        )
    return GatesResponse(count=len(gates), gates=gates)


@router.post(
    "/circuit/execute",
    response_model=ExecuteResponse,
    summary="Execute a circuit",
    description=(
        "Apply every operation in order to |0...0> and return the final state "
        "vector, its basis-state probabilities and (optionally) the state "
        "after each individual gate."
    ),
    responses=_ERROR_RESPONSES,
)
def execute_circuit(payload: ExecuteRequest) -> ExecuteResponse:
    """Run a full circuit and serialise the resulting state."""
    started = time.perf_counter()
    circuit = _to_domain_circuit(payload.circuit)
    if payload.include_intermediate:
        ensure_intermediate_capture_allowed(
            circuit.num_qubits, len(circuit.operations)
        )
    noise_model = _to_domain_noise(payload.noise)
    result = execute(
        circuit,
        noise=noise_model,
        rng=np.random.default_rng(payload.seed),
        capture_intermediate=payload.include_intermediate,
    )
    intermediate = [
        IntermediateState(
            step=snapshot.step,
            gate=snapshot.operation.gate,
            qubits=list(snapshot.operation.qubits),
            params=list(snapshot.operation.params),
            state=_state_info(snapshot.state),
        )
        for snapshot in result.snapshots
    ]
    return ExecuteResponse(
        num_qubits=circuit.num_qubits,
        operations_applied=result.operations_applied,
        final_state=_state_info(result.final_state),
        intermediate_states=intermediate,
        noise_applied=result.noise_applied,
        execution_time_ms=_elapsed_ms(started),
    )


@router.post(
    "/circuit/measure",
    response_model=MeasureResponse,
    summary="Measure a circuit",
    description=(
        "Execute the circuit and draw `shots` samples from the computational-"
        "basis distribution. Returns counts, the ideal distribution and the "
        "observed frequencies. With non-zero state noise each shot is a fresh "
        "quantum trajectory; readout error is applied per measured qubit."
    ),
    responses=_ERROR_RESPONSES,
)
def measure_circuit(payload: MeasureRequest) -> MeasureResponse:
    """Sample measurement outcomes for a circuit."""
    started = time.perf_counter()
    circuit = _to_domain_circuit(payload.circuit)
    noise_model = _to_domain_noise(payload.noise)
    readout_error = payload.noise.readout_error if payload.noise else 0.0
    result = simulate_measurement(
        circuit,
        shots=payload.shots,
        noise=noise_model,
        rng=np.random.default_rng(payload.seed),
        readout_error=readout_error,
    )
    counts = dict(
        sorted(result.counts.items(), key=lambda item: (-item[1], item[0]))
    )
    return MeasureResponse(
        num_qubits=result.num_qubits,
        shots=result.shots,
        counts=counts,
        probabilities=[
            BasisStateProbability(
                state=label, index=int(label, 2), probability=_probability(p)
            )
            for label, p in result.probabilities
        ],
        empirical_probabilities=[
            BasisStateProbability(
                state=label, index=int(label, 2), probability=_probability(p)
            )
            for label, p in result.empirical_probabilities
        ],
        most_frequent=result.most_frequent,
        noise_applied=_noise_is_active(noise_model),
        readout_error=readout_error,
        execution_time_ms=_elapsed_ms(started),
    )


@router.post(
    "/circuit/step",
    response_model=StepResponse,
    summary="Step through a circuit",
    description=(
        "Apply only the first `step` operations and return the resulting "
        "state, the operation that was applied last and the operation that "
        "would run next. `step=0` returns the initial |0...0> state."
    ),
    responses=_ERROR_RESPONSES,
)
def step_circuit(payload: StepRequest) -> StepResponse:
    """Execute a prefix of a circuit for gate-by-gate debugging."""
    circuit = _to_domain_circuit(payload.circuit)
    total = len(circuit.operations)
    if payload.step > total:
        raise CircuitValidationError(
            f"step {payload.step} is out of range: the circuit contains "
            f"{total} operation(s), so step must be between 0 and {total}"
        )
    noise_model = _to_domain_noise(payload.noise)
    result = execute(
        circuit,
        limit=payload.step,
        noise=noise_model,
        rng=np.random.default_rng(payload.seed),
    )
    applied = circuit.operations[payload.step - 1] if payload.step > 0 else None
    upcoming = circuit.operations[payload.step] if payload.step < total else None
    return StepResponse(
        num_qubits=circuit.num_qubits,
        step=payload.step,
        operations_applied=result.operations_applied,
        applied_operation=_operation_schema(applied),
        next_operation=_operation_schema(upcoming),
        state=_state_info(result.final_state),
        noise_applied=result.noise_applied,
    )
