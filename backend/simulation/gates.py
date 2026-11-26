"""Quantum gate definitions and per-operation validation.

This module is the single source of truth for the gates supported by the
simulator.  Each gate is described by a :class:`GateSpec` that records how
many qubits it acts on, the names of its real parameters and a builder that
returns its unitary as a ``complex128`` NumPy array.

Conventions
-----------
* A single-qubit basis is ordered ``(|0>, |1>)``.
* A two-qubit matrix uses the basis ``(|00>, |01>, |10>, |11>)`` where the
  **first** qubit of the operation is the most significant bit.  For
  ``CNOT``/``CZ`` the first qubit is therefore the control and the second
  the target; for ``SWAP`` the order is irrelevant because the matrix is
  symmetric.
* Rotation angles are in radians.
* Every matrix is verified to be unitary when this module is imported, so a
  typo in a gate definition fails fast at start-up instead of producing
  silently wrong physics.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Callable, Final, Sequence

import numpy as np
from numpy.typing import NDArray

from simulation.errors import GateValidationError

__all__ = [
    "ComplexMatrix",
    "GateSpec",
    "GATE_REGISTRY",
    "GATE_ORDER",
    "normalize_gate_name",
    "get_gate",
    "build_gate_matrix",
    "validate_operation",
    "list_gate_specs",
]

ComplexMatrix = NDArray[np.complex128]
ParamBuilder = Callable[[tuple[float, ...]], ComplexMatrix]

_SQRT1_2: Final[float] = 1.0 / math.sqrt(2.0)


# ---------------------------------------------------------------------------
# Gate matrices
# ---------------------------------------------------------------------------

_I = np.eye(2, dtype=np.complex128)
_X = np.array([[0.0, 1.0], [1.0, 0.0]], dtype=np.complex128)
_Y = np.array([[0.0, -1.0j], [1.0j, 0.0]], dtype=np.complex128)
_Z = np.array([[1.0, 0.0], [0.0, -1.0]], dtype=np.complex128)
_H = np.array([[_SQRT1_2, _SQRT1_2], [_SQRT1_2, -_SQRT1_2]], dtype=np.complex128)
_S = np.array([[1.0, 0.0], [0.0, 1.0j]], dtype=np.complex128)
_T = np.array([[1.0, 0.0], [0.0, np.exp(1.0j * np.pi / 4.0)]], dtype=np.complex128)

# Basis |00>, |01>, |10>, |11>; first qubit = most significant bit.
_CNOT = np.array(
    [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
        [0.0, 0.0, 1.0, 0.0],
    ],
    dtype=np.complex128,
)
_CZ = np.diag([1.0, 1.0, 1.0, -1.0]).astype(np.complex128)
_SWAP = np.array(
    [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ],
    dtype=np.complex128,
)


def _fixed(matrix: ComplexMatrix) -> ParamBuilder:
    """Return a builder that yields a copy of ``matrix`` for every call."""

    def build(_params: tuple[float, ...]) -> ComplexMatrix:
        return matrix.copy()

    return build


def _rx(theta: float) -> ComplexMatrix:
    """Return ``RX(theta) = cos(theta/2) I - i sin(theta/2) X``."""
    cos, sin = math.cos(theta / 2.0), math.sin(theta / 2.0)
    return np.array(
        [[cos, -1.0j * sin], [-1.0j * sin, cos]],
        dtype=np.complex128,
    )


def _ry(theta: float) -> ComplexMatrix:
    """Return ``RY(theta) = cos(theta/2) I - i sin(theta/2) Y``."""
    cos, sin = math.cos(theta / 2.0), math.sin(theta / 2.0)
    return np.array([[cos, -sin], [sin, cos]], dtype=np.complex128)


def _rz(theta: float) -> ComplexMatrix:
    """Return ``RZ(theta) = diag(exp(-i theta/2), exp(+i theta/2))``."""
    return np.array(
        [
            [np.exp(-0.5j * theta), 0.0],
            [0.0, np.exp(0.5j * theta)],
        ],
        dtype=np.complex128,
    )


def _rotation(builder: Callable[[float], ComplexMatrix]) -> ParamBuilder:
    """Adapt a single-angle builder to the generic builder signature."""

    def build(params: tuple[float, ...]) -> ComplexMatrix:
        return builder(params[0])

    return build


# ---------------------------------------------------------------------------
# Gate registry
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class GateSpec:
    """Static description of one quantum gate.

    Attributes:
        name: Canonical (upper-case) gate name used in the registry.
        num_qubits: Number of qubits the gate acts on.
        param_names: Names of the real parameters, empty for fixed gates.
        description: Human readable summary exposed by ``GET /api/gates``.
        builder: Callable that turns validated parameters into a matrix.
    """

    name: str
    num_qubits: int
    param_names: tuple[str, ...]
    description: str
    builder: ParamBuilder = field(repr=False, compare=False)

    @property
    def num_params(self) -> int:
        """Number of real parameters accepted by the gate."""
        return len(self.param_names)

    def matrix(self, params: Sequence[float] = ()) -> ComplexMatrix:
        """Build and validate the unitary matrix for ``params``.

        Args:
            params: Rotation angles in radians.  Must be empty for fixed
                gates and contain exactly one finite value for ``RX``/``RY``/
                ``RZ``.

        Raises:
            GateValidationError: If the parameter count is wrong or a value
                is NaN/infinite.
        """
        values = tuple(float(value) for value in params)
        if len(values) != self.num_params:
            expected = ", ".join(self.param_names) or "no parameters"
            raise GateValidationError(
                f"Gate {self.name} expects {self.num_params} parameter(s) "
                f"({expected}) but received {len(values)}"
            )
        if not all(math.isfinite(value) for value in values):
            raise GateValidationError(
                f"Gate {self.name} received a non-finite parameter: {values!r}"
            )
        matrix = np.asarray(self.builder(values), dtype=np.complex128)
        dimension = 1 << self.num_qubits
        if matrix.shape != (dimension, dimension):
            raise RuntimeError(
                f"Gate {self.name} built a matrix of shape {matrix.shape}, "
                f"expected {(dimension, dimension)}"
            )
        return matrix


GATE_ORDER: Final[tuple[str, ...]] = (
    "I",
    "X",
    "Y",
    "Z",
    "H",
    "S",
    "T",
    "RX",
    "RY",
    "RZ",
    "CNOT",
    "CZ",
    "SWAP",
)


def _build_registry() -> dict[str, GateSpec]:
    specs = (
        GateSpec("I", 1, (), "Identity: leaves the qubit unchanged.", _fixed(_I)),
        GateSpec("X", 1, (), "Pauli-X (bit flip): |0> <-> |1>.", _fixed(_X)),
        GateSpec("Y", 1, (), "Pauli-Y: bit and phase flip.", _fixed(_Y)),
        GateSpec("Z", 1, (), "Pauli-Z (phase flip): |1> -> -|1>.", _fixed(_Z)),
        GateSpec(
            "H",
            1,
            (),
            "Hadamard: maps |0> to (|0>+|1>)/sqrt(2).",
            _fixed(_H),
        ),
        GateSpec("S", 1, (), "Phase gate: diag(1, i).", _fixed(_S)),
        GateSpec(
            "T",
            1,
            (),
            "pi/8 phase gate: diag(1, exp(i*pi/4)).",
            _fixed(_T),
        ),
        GateSpec(
            "RX",
            1,
            ("theta",),
            "Rotation around the X axis by theta radians.",
            _rotation(_rx),
        ),
        GateSpec(
            "RY",
            1,
            ("theta",),
            "Rotation around the Y axis by theta radians.",
            _rotation(_ry),
        ),
        GateSpec(
            "RZ",
            1,
            ("theta",),
            "Rotation around the Z axis by theta radians.",
            _rotation(_rz),
        ),
        GateSpec(
            "CNOT",
            2,
            (),
            "Controlled-X: flips the target when the control is |1>.",
            _fixed(_CNOT),
        ),
        GateSpec(
            "CZ",
            2,
            (),
            "Controlled-Z: applies a -1 phase when both qubits are |1>.",
            _fixed(_CZ),
        ),
        GateSpec("SWAP", 2, (), "Exchanges the states of two qubits.", _fixed(_SWAP)),
    )
    return {spec.name: spec for spec in specs}


GATE_REGISTRY: Final[dict[str, GateSpec]] = _build_registry()


def list_gate_specs() -> list[GateSpec]:
    """Return gate specs in the canonical presentation order."""
    return [GATE_REGISTRY[name] for name in GATE_ORDER]


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------


def normalize_gate_name(name: str) -> str:
    """Normalise a user supplied gate name (trimmed, upper-case).

    The API is deliberately case-insensitive so that a React frontend can
    send ``"h"`` or ``"cnot"`` without surprises.
    """
    if not isinstance(name, str):
        raise GateValidationError(
            f"Gate name must be a string, received {type(name).__name__}"
        )
    normalized = name.strip().upper()
    if not normalized:
        raise GateValidationError("Gate name must not be empty")
    return normalized


def get_gate(name: str) -> GateSpec:
    """Look up a gate by name.

    Raises:
        GateValidationError: If the gate is not supported.
    """
    normalized = normalize_gate_name(name)
    try:
        return GATE_REGISTRY[normalized]
    except KeyError:
        supported = ", ".join(GATE_ORDER)
        raise GateValidationError(
            f"Unsupported gate '{name}'. Supported gates: {supported}"
        ) from None


def build_gate_matrix(name: str, params: Sequence[float] = ()) -> ComplexMatrix:
    """Build the matrix for ``name`` with ``params`` (see :meth:`GateSpec.matrix`)."""
    return get_gate(name).matrix(params)


def validate_operation(
    gate_name: str,
    qubits: Sequence[int],
    params: Sequence[float],
    num_qubits: int,
) -> tuple[GateSpec, tuple[int, ...], tuple[float, ...]]:
    """Validate a single gate application against a circuit width.

    Checks the gate name, the number of qubits, integer/range/uniqueness of
    every qubit index, and the number/finiteness of parameters.

    Returns:
        The resolved :class:`GateSpec` together with normalised qubit indices
        and float parameters.

    Raises:
        GateValidationError: If any part of the operation is invalid.
    """
    spec = get_gate(gate_name)
    indices = tuple(qubits)
    if len(indices) != spec.num_qubits:
        raise GateValidationError(
            f"Gate {spec.name} acts on {spec.num_qubits} qubit(s) but "
            f"{len(indices)} qubit index/indices were provided: {indices!r}"
        )
    for index in indices:
        if isinstance(index, bool) or not isinstance(index, (int, np.integer)):
            raise GateValidationError(
                f"Qubit indices must be integers, received {index!r}"
            )
        if index < 0 or index >= num_qubits:
            raise GateValidationError(
                f"Qubit index {index} is out of range for a {num_qubits}-qubit "
                f"circuit (valid indices: 0..{num_qubits - 1})"
            )
    if len(set(indices)) != len(indices):
        if spec.name in {"CNOT", "CZ"}:
            raise GateValidationError(
                f"Gate {spec.name} requires distinct control and target qubits, "
                f"received {indices!r}"
            )
        raise GateValidationError(
            f"Gate {spec.name} received the same qubit more than once: {indices!r}"
        )
    values = tuple(float(value) for value in params)
    if len(values) != spec.num_params:
        expected = ", ".join(spec.param_names) or "no parameters"
        raise GateValidationError(
            f"Gate {spec.name} expects {spec.num_params} parameter(s) "
            f"({expected}) but received {len(values)}"
        )
    if not all(math.isfinite(value) for value in values):
        raise GateValidationError(
            f"Gate {spec.name} received non-finite parameter(s): {values!r}"
        )
    return spec, tuple(int(index) for index in indices), values


def _assert_unitary(name: str, matrix: ComplexMatrix, atol: float = 1e-12) -> None:
    """Fail fast if a gate matrix is not unitary."""
    identity = np.eye(matrix.shape[0], dtype=np.complex128)
    if not np.allclose(matrix.conj().T @ matrix, identity, atol=atol, rtol=0.0):
        raise RuntimeError(f"Gate {name} is not unitary; check its definition")


def _verify_registry() -> None:
    """Verify every gate with a representative parameter value at import time."""
    for spec in GATE_REGISTRY.values():
        _assert_unitary(spec.name, spec.matrix(tuple(0.37 for _ in spec.param_names)))


_verify_registry()
