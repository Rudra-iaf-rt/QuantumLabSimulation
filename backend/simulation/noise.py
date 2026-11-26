"""Stochastic noise channels for the state-vector simulator.

The simulator tracks a pure state, so noise is implemented with a
**quantum-trajectory (Monte-Carlo wave function)** approach:

* Pauli channels (``depolarizing``, ``bit_flip``, ``phase_flip``) are
  sampled as random unitary Pauli operators applied with the configured
  probability.
* ``amplitude_damping`` uses the standard Kraus operators
  ``K0 = diag(1, sqrt(1-gamma))`` and ``K1 = sqrt(gamma) |0><1|``.  At each
  step a jump is sampled with probability ``gamma * P(qubit = 1)``; the
  selected operator is applied and the state is renormalised.

Consequently, *one* execution with noise returns *one* stochastic trajectory.
To obtain the noise-averaged distribution, the measurement endpoint re-runs
the circuit once per shot when a non-zero noise model is supplied.  The
unitary gates themselves are never approximated.

Readout (measurement) errors are handled separately in
:mod:`simulation.measurement`, because they occur after the state evolution.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import TYPE_CHECKING, Final, Literal

import numpy as np

from simulation.errors import SimulationError

if TYPE_CHECKING:  # pragma: no cover - typing only
    from simulation.engine import Operation, StateVector

__all__ = [
    "NoiseKind",
    "NoiseApplyTo",
    "NoiseModel",
    "apply_noise",
    "SUPPORTED_NOISE_MODELS",
]

NoiseKind = Literal[
    "depolarizing", "bit_flip", "phase_flip", "amplitude_damping"
]
NoiseApplyTo = Literal["all", "single_qubit", "two_qubit"]

SUPPORTED_NOISE_MODELS: Final[tuple[str, ...]] = (
    "depolarizing",
    "bit_flip",
    "phase_flip",
    "amplitude_damping",
)

_PAULIS: Final[dict[str, np.ndarray]] = {
    "X": np.array([[0.0, 1.0], [1.0, 0.0]], dtype=np.complex128),
    "Y": np.array([[0.0, -1.0j], [1.0j, 0.0]], dtype=np.complex128),
    "Z": np.array([[1.0, 0.0], [0.0, -1.0]], dtype=np.complex128),
}
#: |0><1|: maps |1> to |0> and annihilates |0> (amplitude damping jump).
_SIGMA_MINUS: Final[np.ndarray] = np.array(
    [[0.0, 1.0], [0.0, 0.0]], dtype=np.complex128
)


@dataclass(frozen=True)
class NoiseModel:
    """Validated description of a noise channel.

    Attributes:
        kind: Noise model name.
        probability: Error probability per gate and per affected qubit, in
            ``[0, 1]``.  ``0`` disables state noise.
        apply_to: Which operations receive noise: all gates, only
            single-qubit gates, or only two-qubit gates.
    """

    kind: NoiseKind = "depolarizing"
    probability: float = 0.0
    apply_to: NoiseApplyTo = "all"

    def __post_init__(self) -> None:
        if self.kind not in SUPPORTED_NOISE_MODELS:
            raise SimulationError(
                f"Unsupported noise model '{self.kind}'. Supported models: "
                f"{', '.join(SUPPORTED_NOISE_MODELS)}"
            )
        if (
            isinstance(self.probability, bool)
            or not isinstance(self.probability, (int, float, np.floating))
            or not math.isfinite(float(self.probability))
            or not 0.0 <= float(self.probability) <= 1.0
        ):
            raise SimulationError(
                "Noise probability must be a finite number between 0 and 1, "
                f"received {self.probability!r}"
            )
        if self.apply_to not in ("all", "single_qubit", "two_qubit"):
            raise SimulationError(
                "apply_to must be 'all', 'single_qubit' or 'two_qubit', "
                f"received {self.apply_to!r}"
            )


def _select_qubits(
    operation: "Operation", model: NoiseModel
) -> tuple[int, ...]:
    """Return the qubits of ``operation`` that should receive noise."""
    if model.apply_to == "single_qubit" and len(operation.qubits) != 1:
        return ()
    if model.apply_to == "two_qubit" and len(operation.qubits) != 2:
        return ()
    return operation.qubits


def _random_pauli(model: NoiseModel, rng: np.random.Generator) -> np.ndarray:
    """Pick the Pauli operator for one error event."""
    if model.kind == "bit_flip":
        return _PAULIS["X"]
    if model.kind == "phase_flip":
        return _PAULIS["Z"]
    # Depolarising: X, Y and Z are equally likely.
    return _PAULIS[("X", "Y", "Z")[int(rng.integers(0, 3))]]


def _amplitude_damping(
    state: "StateVector",
    qubit: int,
    gamma: float,
    rng: np.random.Generator,
) -> None:
    """Apply one amplitude-damping trajectory step to ``qubit``."""
    excited_probability = state.qubit_probability(qubit, 1)
    if rng.random() < gamma * excited_probability:
        state.apply_local_operator(_SIGMA_MINUS, (qubit,), normalize=True)
        return
    no_jump = np.array(
        [[1.0, 0.0], [0.0, math.sqrt(max(0.0, 1.0 - gamma))]],
        dtype=np.complex128,
    )
    state.apply_local_operator(no_jump, (qubit,), normalize=True)


def apply_noise(
    state: "StateVector",
    operation: "Operation",
    model: NoiseModel,
    rng: np.random.Generator,
) -> None:
    """Apply one noise event per affected qubit, in place.

    Args:
        state: State to modify.
        operation: Gate that was just applied; its qubits are the noise
            targets.
        model: Validated noise configuration.
        rng: Random generator used to sample errors.

    Raises:
        SimulationError: If the probability is outside ``[0, 1]`` or the
            channel cannot be applied to the state.
    """
    if model.probability <= 0.0:
        return
    for qubit in _select_qubits(operation, model):
        if model.kind == "amplitude_damping":
            _amplitude_damping(state, qubit, float(model.probability), rng)
            continue
        if rng.random() < model.probability:
            state.apply_local_operator(_random_pauli(model, rng), (qubit,))
