"""Pydantic request/response models for the Quantum Lab Simulator API.

The schemas are the API contract consumed by the future React frontend.
Structural validation (types, ranges, unknown fields) happens here; physical
validation (gate names, qubit ranges, parameter finiteness, circuit size)
happens in :mod:`simulation` and is mapped to HTTP 422 by the application.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from simulation.engine import MAX_OPERATIONS, MAX_QUBITS, MAX_SHOTS

MAX_SEED = 2**32 - 1


# ---------------------------------------------------------------------------
# Shared / domain payloads
# ---------------------------------------------------------------------------


class GateOperation(BaseModel):
    """A single gate applied to specific qubits."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {"gate": "CNOT", "qubits": [0, 1], "params": []}
        },
    )

    gate: str = Field(
        ...,
        min_length=1,
        max_length=16,
        description="Gate name, case-insensitive (e.g. 'H', 'rx', 'CNOT').",
    )
    qubits: list[int] = Field(
        default_factory=list,
        max_length=3,
        description=(
            "Qubit indices. For CNOT/CZ the first entry is the control and "
            "the second the target. Qubit 0 is the least significant bit of "
            "the state-vector index."
        ),
    )
    params: list[float] = Field(
        default_factory=list,
        max_length=4,
        description="Rotation angle(s) in radians; only RX/RY/RZ accept one.",
    )

    @field_validator("gate")
    @classmethod
    def _strip_gate(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("gate must not be blank")
        return stripped


class CircuitDefinition(BaseModel):
    """A circuit to execute: a width plus an ordered list of operations."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "name": "Bell pair",
                "num_qubits": 2,
                "operations": [
                    {"gate": "H", "qubits": [0], "params": []},
                    {"gate": "CNOT", "qubits": [0, 1], "params": []},
                ],
            }
        },
    )

    name: str | None = Field(
        default=None, max_length=100, description="Optional circuit label."
    )
    num_qubits: int = Field(
        default=1,
        ge=1,
        le=MAX_QUBITS,
        description=f"Number of qubits (1..{MAX_QUBITS}).",
    )
    operations: list[GateOperation] = Field(
        default_factory=list,
        max_length=MAX_OPERATIONS,
        description="Operations applied in list order, starting from |0...0>.",
    )


class NoiseConfig(BaseModel):
    """Optional noise configuration for execute/measure/step requests."""

    model_config = ConfigDict(extra="forbid")

    model: Literal[
        "depolarizing", "bit_flip", "phase_flip", "amplitude_damping"
    ] = Field(
        default="depolarizing",
        description="Stochastic noise channel applied after each gate.",
    )
    probability: float = Field(
        default=0.01,
        ge=0.0,
        le=1.0,
        description="Error probability per gate and affected qubit.",
    )
    apply_to: Literal["all", "single_qubit", "two_qubit"] = Field(
        default="all",
        description="Restrict noise to one-, two- or all-qubit gates.",
    )
    readout_error: float = Field(
        default=0.0,
        ge=0.0,
        le=0.5,
        description=(
            "Per-qubit bit-flip probability applied after measurement. Only "
            "used by /api/circuit/measure."
        ),
    )


# ---------------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------------


class ExecuteRequest(BaseModel):
    """Run a circuit and return its final state (optionally per gate)."""

    model_config = ConfigDict(extra="forbid")

    circuit: CircuitDefinition
    include_intermediate: bool = Field(
        default=False,
        description=(
            "Return the state after every gate. Capped by an internal budget "
            "to keep responses small."
        ),
    )
    noise: NoiseConfig | None = Field(
        default=None, description="Optional stochastic noise model."
    )
    seed: int | None = Field(
        default=None,
        ge=0,
        le=MAX_SEED,
        description="Seed for reproducible noise sampling.",
    )


class MeasureRequest(BaseModel):
    """Run a circuit and sample measurement outcomes."""

    model_config = ConfigDict(extra="forbid")

    circuit: CircuitDefinition
    shots: int = Field(
        default=1024,
        ge=1,
        le=MAX_SHOTS,
        description=f"Number of measurement shots (1..{MAX_SHOTS}).",
    )
    noise: NoiseConfig | None = Field(
        default=None,
        description=(
            "Optional noise model. With non-zero state noise each shot is a "
            "fresh quantum trajectory."
        ),
    )
    seed: int | None = Field(
        default=None, ge=0, le=MAX_SEED, description="Seed for reproducible sampling."
    )


class StepRequest(BaseModel):
    """Apply the first ``step`` operations and return the intermediate state."""

    model_config = ConfigDict(extra="forbid")

    circuit: CircuitDefinition
    step: int = Field(
        ...,
        ge=0,
        description="Number of operations to apply (0 = initial |0...0>).",
    )
    noise: NoiseConfig | None = Field(default=None)
    seed: int | None = Field(default=None, ge=0, le=MAX_SEED)


# ---------------------------------------------------------------------------
# Responses
# ---------------------------------------------------------------------------


class BasisStateProbability(BaseModel):
    """Probability of one computational basis state."""

    state: str = Field(..., description="Bit string, most significant qubit first.")
    index: int = Field(..., description="Integer index into the state vector.")
    probability: float = Field(..., ge=0.0, le=1.0)


class StateInfo(BaseModel):
    """Serialisable snapshot of a quantum state."""

    num_qubits: int
    amplitudes: list[list[float]] = Field(
        ...,
        description="Complex amplitudes as [real, imaginary] pairs, index 0 first.",
    )
    probabilities: list[BasisStateProbability] = Field(
        ...,
        description="Non-zero basis-state probabilities, sorted descending.",
    )
    norm: float = Field(..., description="Euclidean norm (1.0 for pure states).")


class IntermediateState(BaseModel):
    """State snapshot captured after one gate."""

    step: int = Field(..., description="Zero-based index of the applied operation.")
    gate: str
    qubits: list[int]
    params: list[float]
    state: StateInfo


class ExecuteResponse(BaseModel):
    """Final state of an executed circuit."""

    num_qubits: int
    operations_applied: int
    final_state: StateInfo
    intermediate_states: list[IntermediateState] = Field(
        default_factory=list,
        description="Present only when include_intermediate was requested.",
    )
    noise_applied: bool
    execution_time_ms: float


class StepResponse(BaseModel):
    """State after applying a prefix of the circuit."""

    num_qubits: int
    step: int
    operations_applied: int
    applied_operation: GateOperation | None = Field(
        default=None, description="Operation at step-1, or null for step 0."
    )
    next_operation: GateOperation | None = Field(
        default=None, description="Operation that would run next, or null."
    )
    state: StateInfo
    noise_applied: bool


class MeasureResponse(BaseModel):
    """Sampled measurement counts plus the ideal distribution."""

    num_qubits: int
    shots: int
    counts: dict[str, int] = Field(
        ..., description="Bit string -> count, sorted by descending count."
    )
    probabilities: list[BasisStateProbability] = Field(
        ..., description="Ideal (noise-free) distribution of the circuit."
    )
    empirical_probabilities: list[BasisStateProbability] = Field(
        ..., description="Frequencies observed in this measurement run."
    )
    most_frequent: str | None
    noise_applied: bool
    readout_error: float
    execution_time_ms: float


class GateInfo(BaseModel):
    """Metadata for one supported gate."""

    name: str
    num_qubits: int
    num_params: int
    param_names: list[str]
    description: str
    matrix: list[list[list[float]]] | None = Field(
        default=None,
        description=(
            "Unitary as rows of [real, imaginary] pairs. Null for parametric "
            "gates (RX/RY/RZ), whose matrix depends on the angle."
        ),
    )


class GatesResponse(BaseModel):
    """Catalogue of supported gates."""

    count: int
    gates: list[GateInfo]


class HealthResponse(BaseModel):
    """Liveness and capability information."""

    status: Literal["ok"]
    service: str
    version: str
    python_version: str
    numpy_version: str
    max_qubits: int
    max_operations: int
    max_shots: int


class RootResponse(BaseModel):
    """Service discovery payload."""

    name: str
    version: str
    description: str
    docs_url: str
    openapi_url: str
    endpoints: list[str]


class ErrorResponse(BaseModel):
    """Shape of a domain error returned with HTTP 422."""

    detail: str
    error_type: str
