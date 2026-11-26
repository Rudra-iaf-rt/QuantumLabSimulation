"""State-vector quantum circuit simulator built on complex NumPy arrays.

Basis-state ordering (little-endian: qubit 0 is the least significant bit)
---------------------------------------------------------------------------
A circuit with ``n`` qubits is described by a state vector of ``2**n``
complex amplitudes.  The amplitude at index ``i`` belongs to the
computational basis state ``|b_{n-1} ... b_1 b_0>`` where
``b_q = (i >> q) & 1`` is the value of qubit ``q``.  Qubit 0 is therefore
the *least significant* bit of the index (the same convention as Qiskit).

For ``n = 2``::

    index 0 -> |00>   (qubit0=0, qubit1=0)
    index 1 -> |01>   (qubit0=1, qubit1=0)
    index 2 -> |10>   (qubit0=0, qubit1=1)
    index 3 -> |11>   (qubit0=1, qubit1=1)

Human-readable bit strings (used by measurement and the REST API) are written
most-significant-qubit first, so index 2 renders as ``"10"``.

Gate application
----------------
A ``k``-qubit gate is applied by reshaping the state into an ``n``-dimensional
tensor of shape ``(2, 2, ..., 2)`` (axis ``n-1-q`` corresponds to qubit ``q``),
moving the target axes to the front, applying the ``2**k x 2**k`` matrix and
transposing back.  This costs ``O(2**n)`` per gate, never materialises the
full ``2**n x 2**n`` operator and keeps the tensor-product structure implicit
and exact.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Sequence

import numpy as np

from simulation import noise as noise_module
from simulation.errors import (
    CircuitValidationError,
    GateValidationError,
    SimulationError,
)
from simulation.gates import ComplexMatrix, validate_operation

__all__ = [
    "MIN_QUBITS",
    "MAX_QUBITS",
    "MAX_OPERATIONS",
    "MAX_SHOTS",
    "MAX_INTERMEDIATE_AMPLITUDES",
    "MAX_NOISY_SAMPLING_WORK",
    "Operation",
    "Circuit",
    "StateVector",
    "ExecutionSnapshot",
    "ExecutionResult",
    "execute",
    "ensure_intermediate_capture_allowed",
]

#: Smallest circuit width accepted by the simulator.
MIN_QUBITS = 1
#: Largest circuit width accepted by the simulator (2**12 = 4096 amplitudes).
MAX_QUBITS = 12
#: Maximum number of gate operations in one circuit.
MAX_OPERATIONS = 500
#: Maximum number of measurement shots per request.
MAX_SHOTS = 100_000
#: Cap on ``2**num_qubits * num_operations`` when per-gate states are returned.
MAX_INTERMEDIATE_AMPLITUDES = 50_000
#: Cap on ``shots * operations * 2**num_qubits`` for noisy trajectory sampling.
MAX_NOISY_SAMPLING_WORK = 20_000_000


def _normalise_qubit_indices(
    qubits: Sequence[int], num_qubits: int
) -> tuple[int, ...]:
    """Validate target indices and return them as a tuple of plain ints."""
    indices: list[int] = []
    for qubit in qubits:
        if isinstance(qubit, bool) or not isinstance(qubit, (int, np.integer)):
            raise SimulationError(
                f"Qubit indices must be integers, received {qubit!r}"
            )
        index = int(qubit)
        if index < 0 or index >= num_qubits:
            raise SimulationError(
                f"Qubit index {index} is out of range for a "
                f"{num_qubits}-qubit state"
            )
        indices.append(index)
    if len(set(indices)) != len(indices):
        raise SimulationError(
            f"Duplicate target qubits are not allowed: {tuple(indices)!r}"
        )
    return tuple(indices)


def _validate_num_qubits(num_qubits: int) -> None:
    if isinstance(num_qubits, bool) or not isinstance(num_qubits, (int, np.integer)):
        raise CircuitValidationError(
            f"num_qubits must be an integer, received {type(num_qubits).__name__}"
        )
    if not MIN_QUBITS <= int(num_qubits) <= MAX_QUBITS:
        raise CircuitValidationError(
            f"num_qubits must be between {MIN_QUBITS} and {MAX_QUBITS}, "
            f"received {num_qubits}"
        )


@dataclass(frozen=True)
class Operation:
    """One gate applied to specific qubits.

    Attributes:
        gate: Gate name (case-insensitive, e.g. ``"H"`` or ``"cnot"``).
        qubits: Qubit indices.  For ``CNOT``/``CZ`` the first entry is the
            control and the second the target.
        params: Rotation angles in radians (only for ``RX``/``RY``/``RZ``).
    """

    gate: str
    qubits: tuple[int, ...]
    params: tuple[float, ...] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, "gate", str(self.gate))
        object.__setattr__(self, "qubits", tuple(self.qubits))
        object.__setattr__(self, "params", tuple(self.params))


@dataclass(frozen=True)
class Circuit:
    """A validated quantum circuit.

    Construction validates the width, the operation count and every gate
    application, so an instance of this class is always executable.

    Raises:
        CircuitValidationError: If the circuit is malformed or too large.
        GateValidationError: If a single operation is invalid (wrapped into a
            :class:`CircuitValidationError` that names the offending index).
    """

    num_qubits: int
    operations: tuple[Operation, ...] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, "operations", tuple(self.operations))
        _validate_num_qubits(self.num_qubits)
        if len(self.operations) > MAX_OPERATIONS:
            raise CircuitValidationError(
                f"A circuit may contain at most {MAX_OPERATIONS} operations, "
                f"received {len(self.operations)}"
            )
        for position, operation in enumerate(self.operations):
            if not isinstance(operation, Operation):
                raise CircuitValidationError(
                    f"Operation {position} is not an Operation instance: "
                    f"{operation!r}"
                )
            try:
                validate_operation(
                    operation.gate,
                    operation.qubits,
                    operation.params,
                    self.num_qubits,
                )
            except GateValidationError as exc:
                raise CircuitValidationError(
                    f"Invalid operation at index {position} "
                    f"({operation.gate} on qubits {operation.qubits}): {exc}"
                ) from exc


class StateVector:
    """A normalised complex state vector for ``num_qubits`` qubits.

    The amplitude at index ``i`` corresponds to the basis state whose qubit
    ``q`` has value ``(i >> q) & 1`` (little-endian, see module docstring).
    """

    def __init__(
        self,
        num_qubits: int,
        amplitudes: Sequence[complex] | np.ndarray | None = None,
    ) -> None:
        _validate_num_qubits(num_qubits)
        self._num_qubits = int(num_qubits)
        dimension = 1 << self._num_qubits
        if amplitudes is None:
            state = np.zeros(dimension, dtype=np.complex128)
            state[0] = 1.0 + 0.0j
        else:
            state = np.asarray(amplitudes, dtype=np.complex128)
            if state.shape != (dimension,):
                raise SimulationError(
                    f"State vector for {self._num_qubits} qubit(s) must have "
                    f"shape ({dimension},), received {state.shape}"
                )
            if not np.all(np.isfinite(state)):
                raise SimulationError("State amplitudes must all be finite")
            norm = float(np.linalg.norm(state))
            if not math.isclose(norm, 1.0, abs_tol=1e-9, rel_tol=0.0):
                raise SimulationError(
                    f"State vector must be normalised (norm={norm:.12g}, "
                    "expected 1.0)"
                )
            state = state.copy()
        self._state = state

    # -- read-only access ---------------------------------------------------

    @property
    def num_qubits(self) -> int:
        """Number of qubits in the state."""
        return self._num_qubits

    @property
    def dimension(self) -> int:
        """Number of amplitudes (``2**num_qubits``)."""
        return int(self._state.size)

    @property
    def amplitudes(self) -> np.ndarray:
        """A defensive copy of the complex amplitude array."""
        return self._state.copy()

    @property
    def norm(self) -> float:
        """Euclidean norm of the state vector (should stay 1.0)."""
        return float(np.linalg.norm(self._state))

    # -- operations ---------------------------------------------------------

    def apply_operation(self, operation: Operation) -> None:
        """Validate and apply one gate operation in place.

        Raises:
            GateValidationError: If the gate or its arguments are invalid.
            SimulationError: If the gate matrix is non-unitary or the state
                loses normalisation.
        """
        spec, qubits, params = validate_operation(
            operation.gate, operation.qubits, operation.params, self._num_qubits
        )
        self.apply_matrix(spec.matrix(params), qubits)

    def apply_matrix(
        self, matrix: ComplexMatrix, qubits: Sequence[int]
    ) -> None:
        """Apply a unitary ``2**k x 2**k`` matrix to ``k`` target qubits.

        ``qubits[0]`` is the most significant bit of the matrix index, which
        matches the gate definitions in :mod:`simulation.gates`.

        Raises:
            SimulationError: If the matrix is not unitary, has the wrong
                shape, or the resulting state is not normalised.
        """
        indices = _normalise_qubit_indices(qubits, self._num_qubits)
        dimension = 1 << len(indices)
        candidate = np.asarray(matrix, dtype=np.complex128)
        if candidate.shape != (dimension, dimension):
            raise SimulationError(
                f"A {len(indices)}-qubit gate needs a "
                f"{(dimension, dimension)} matrix, received {candidate.shape}"
            )
        identity = np.eye(dimension, dtype=np.complex128)
        if not np.allclose(
            candidate.conj().T @ candidate, identity, atol=1e-9, rtol=0.0
        ):
            raise SimulationError(
                "Refusing to apply a non-unitary gate matrix; the state vector "
                "would no longer represent a physical pure state"
            )
        self.apply_local_operator(candidate, indices)
        self._ensure_normalized()

    def apply_local_operator(
        self,
        matrix: ComplexMatrix,
        qubits: Sequence[int],
        *,
        normalize: bool = False,
    ) -> None:
        """Apply an arbitrary local operator, possibly non-unitary.

        This is the primitive used by the noise module for Kraus operators.
        Qubit indices and the matrix shape are validated, but unitarity is not
        required.  Set ``normalize=True`` to renormalise the state afterwards
        (needed after a non-unitary Kraus operator).

        Raises:
            SimulationError: If indices or the matrix shape are invalid, or if
                renormalisation is requested for a zero-norm state.
        """
        indices = _normalise_qubit_indices(qubits, self._num_qubits)
        if not indices:
            raise SimulationError("At least one target qubit is required")
        k = len(indices)
        dimension = 1 << k
        operator = np.asarray(matrix, dtype=np.complex128)
        if operator.shape != (dimension, dimension):
            raise SimulationError(
                f"Operator shape {operator.shape} does not match "
                f"{k} target qubit(s); expected {(dimension, dimension)}"
            )

        n = self._num_qubits
        tensor = self._state.reshape((2,) * n)
        # Axis ``n - 1 - q`` of the tensor represents qubit ``q``.
        target_axes = [n - 1 - index for index in indices]
        permutation = target_axes + [
            axis for axis in range(n) if axis not in target_axes
        ]
        inverse = np.argsort(permutation)
        front = tensor.transpose(permutation).reshape(dimension, -1)
        updated = operator @ front
        self._state = (
            updated.reshape((2,) * n).transpose(inverse).reshape(-1)
        )
        if normalize:
            self.normalize()

    def normalize(self) -> None:
        """Rescale the state to unit norm in place.

        Raises:
            SimulationError: If the norm is numerically zero.
        """
        norm = float(np.linalg.norm(self._state))
        if norm < 1e-12:
            raise SimulationError(
                "Cannot normalise a state vector with (near) zero norm"
            )
        self._state = self._state / norm

    def _ensure_normalized(self) -> None:
        norm_squared = float(np.vdot(self._state, self._state).real)
        if not math.isclose(norm_squared, 1.0, abs_tol=1e-8, rel_tol=0.0):
            raise SimulationError(
                "State vector lost normalisation after gate application "
                f"(|psi|^2={norm_squared:.12g})"
            )

    # -- measurement helpers ------------------------------------------------

    def probabilities(self) -> np.ndarray:
        """Return the computational-basis probability for every index."""
        return np.abs(self._state) ** 2

    def probability_of(self, index: int) -> float:
        """Probability of one computational basis state (by integer index)."""
        if not 0 <= index < self.dimension:
            raise SimulationError(
                f"Basis index {index} is out of range for a "
                f"{self._num_qubits}-qubit state"
            )
        return float(abs(self._state[index]) ** 2)

    def qubit_probability(self, qubit: int, value: int = 1) -> float:
        """Marginal probability that ``qubit`` equals ``value`` (0 or 1)."""
        if not 0 <= qubit < self._num_qubits:
            raise SimulationError(
                f"Qubit index {qubit} is out of range for a "
                f"{self._num_qubits}-qubit state"
            )
        if value not in (0, 1):
            raise SimulationError(f"Qubit value must be 0 or 1, received {value}")
        bits = (np.arange(self.dimension) >> qubit) & 1
        return float(self.probabilities()[bits == value].sum())

    def copy(self) -> "StateVector":
        """Return an independent copy of this state."""
        return StateVector(self._num_qubits, self._state)

    def __repr__(self) -> str:
        return (
            f"StateVector(num_qubits={self._num_qubits}, "
            f"norm={self.norm:.6f})"
        )


@dataclass
class ExecutionSnapshot:
    """The state immediately after operation ``step`` was applied."""

    step: int
    operation: Operation
    state: StateVector


@dataclass
class ExecutionResult:
    """Outcome of executing (part of) a circuit."""

    circuit: Circuit
    final_state: StateVector
    operations_applied: int
    noise_applied: bool
    snapshots: list[ExecutionSnapshot] = field(default_factory=list)


def ensure_intermediate_capture_allowed(
    num_qubits: int, num_operations: int
) -> None:
    """Reject requests whose intermediate states would be unreasonably large.

    Raises:
        CircuitValidationError: If ``2**num_qubits * num_operations`` exceeds
            :data:`MAX_INTERMEDIATE_AMPLITUDES`.
    """
    work = (1 << num_qubits) * max(num_operations, 1)
    if work > MAX_INTERMEDIATE_AMPLITUDES:
        raise CircuitValidationError(
            "Returning a state after every gate would produce "
            f"{work} amplitudes, above the limit of "
            f"{MAX_INTERMEDIATE_AMPLITUDES}. Reduce the circuit width or "
            "operation count, or set include_intermediate=false."
        )


def execute(
    circuit: Circuit,
    *,
    limit: int | None = None,
    noise: noise_module.NoiseModel | None = None,
    rng: np.random.Generator | None = None,
    capture_intermediate: bool = False,
) -> ExecutionResult:
    """Execute a circuit gate by gate and return the final state.

    Args:
        circuit: Validated circuit to run.
        limit: Apply only the first ``limit`` operations (used by the
            ``/api/circuit/step`` endpoint).  ``None`` means all operations.
        noise: Optional stochastic noise model applied after every operation.
        rng: NumPy generator used for noise sampling.  A fresh generator is
            created when omitted.
        capture_intermediate: When true, keep a snapshot of the state after
            every applied operation.

    Returns:
        An :class:`ExecutionResult` with the final state and, optionally, one
        snapshot per gate.

    Raises:
        CircuitValidationError: If ``limit`` is out of range.
        SimulationError: If a gate application breaks normalisation.
    """
    if limit is None:
        limit = len(circuit.operations)
    if isinstance(limit, bool) or not isinstance(limit, (int, np.integer)):
        raise CircuitValidationError("limit must be an integer")
    if not 0 <= limit <= len(circuit.operations):
        raise CircuitValidationError(
            f"limit must be between 0 and {len(circuit.operations)} for this "
            f"circuit, received {limit}"
        )
    if capture_intermediate:
        ensure_intermediate_capture_allowed(circuit.num_qubits, int(limit))

    state = StateVector(circuit.num_qubits)
    snapshots: list[ExecutionSnapshot] = []
    noisy = noise is not None and noise.probability > 0.0
    if noisy and rng is None:
        rng = np.random.default_rng()

    for position in range(int(limit)):
        operation = circuit.operations[position]
        state.apply_operation(operation)
        if noisy and noise is not None and rng is not None:
            noise_module.apply_noise(state, operation, noise, rng)
        if capture_intermediate:
            snapshots.append(
                ExecutionSnapshot(
                    step=position,
                    operation=operation,
                    state=state.copy(),
                )
            )

    return ExecutionResult(
        circuit=circuit,
        final_state=state,
        operations_applied=int(limit),
        noise_applied=noisy,
        snapshots=snapshots,
    )
