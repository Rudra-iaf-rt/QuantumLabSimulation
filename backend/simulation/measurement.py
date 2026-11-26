"""Computational-basis measurement and shot sampling.

Bit strings are rendered **most-significant qubit first**: for ``n`` qubits
the label of basis index ``i`` is ``format(i, f"0{n}b")``.  Qubit ``n-1`` is
therefore the leftmost character and qubit ``0`` the rightmost one, matching
the little-endian state-vector convention documented in
:mod:`simulation.engine`.

Examples for two qubits::

    index 0 -> "00"    index 1 -> "01" (qubit 0 = 1)
    index 2 -> "10"    index 3 -> "11"
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

import numpy as np

from simulation.engine import (
    MAX_NOISY_SAMPLING_WORK,
    MAX_SHOTS,
    Circuit,
    StateVector,
    execute,
)
from simulation.errors import MeasurementError
from simulation.noise import NoiseModel

__all__ = [
    "MeasurementResult",
    "format_basis_state",
    "probability_distribution",
    "sample_counts",
    "measure_state",
    "simulate_measurement",
]


@dataclass(frozen=True)
class MeasurementResult:
    """Result of sampling a circuit or state in the computational basis."""

    num_qubits: int
    shots: int
    counts: dict[str, int]
    probabilities: list[tuple[str, float]]
    empirical_probabilities: list[tuple[str, float]]
    most_frequent: str | None


def format_basis_state(index: int, num_qubits: int) -> str:
    """Render basis index ``index`` as a bit string of length ``num_qubits``.

    Raises:
        MeasurementError: If ``index`` is outside ``[0, 2**num_qubits)``.
    """
    if index < 0 or index >= (1 << num_qubits):
        raise MeasurementError(
            f"Basis index {index} is out of range for {num_qubits} qubit(s)"
        )
    return format(index, f"0{num_qubits}b")


def probability_distribution(
    probabilities: Sequence[float] | np.ndarray,
    num_qubits: int,
    threshold: float = 1e-12,
) -> list[tuple[str, float]]:
    """Convert an amplitude-squared array into sorted ``(bitstring, p)`` pairs.

    Only states with probability greater than ``threshold`` are included;
    the list is sorted by descending probability (ties by bit string) so API
    responses are stable and frontends can render a histogram directly.

    Raises:
        MeasurementError: If the array shape does not match ``num_qubits``.
    """
    values = np.asarray(probabilities, dtype=np.float64)
    dimension = 1 << num_qubits
    if values.shape != (dimension,):
        raise MeasurementError(
            f"Probability array must have shape ({dimension},), "
            f"received {values.shape}"
        )
    if not np.all(np.isfinite(values)):
        raise MeasurementError("Probability array contains non-finite values")
    entries = [
        (format_basis_state(index, num_qubits), float(probability))
        for index, probability in enumerate(values)
        if probability > threshold
    ]
    entries.sort(key=lambda item: (-item[1], item[0]))
    return entries


def _apply_readout_error(
    indices: np.ndarray,
    num_qubits: int,
    readout_error: float,
    rng: np.random.Generator,
) -> np.ndarray:
    """Flip each measured bit independently with probability ``readout_error``."""
    bit_positions = np.arange(num_qubits, dtype=np.int64)
    bits = (indices[:, None] >> bit_positions) & 1
    flips = rng.random(bits.shape) < readout_error
    bits ^= flips.astype(np.int64)
    return bits @ (np.int64(1) << bit_positions)


def _validate_shots(shots: int) -> int:
    if isinstance(shots, bool) or not isinstance(shots, (int, np.integer)):
        raise MeasurementError(
            f"shots must be an integer, received {type(shots).__name__}"
        )
    value = int(shots)
    if not 1 <= value <= MAX_SHOTS:
        raise MeasurementError(
            f"shots must be between 1 and {MAX_SHOTS}, received {value}"
        )
    return value


def sample_counts(
    probabilities: Sequence[float] | np.ndarray,
    num_qubits: int,
    shots: int,
    rng: np.random.Generator | None = None,
    readout_error: float = 0.0,
) -> dict[str, int]:
    """Draw ``shots`` samples from a basis probability distribution.

    Args:
        probabilities: Length ``2**num_qubits`` array of probabilities.
        num_qubits: Circuit width used to render bit strings.
        shots: Number of samples, between 1 and ``MAX_SHOTS``.
        rng: Optional NumPy generator for reproducibility.
        readout_error: Per-qubit bit-flip probability applied after sampling,
            in ``[0, 0.5]``.

    Returns:
        Mapping from bit string to count, omitting states with zero counts.

    Raises:
        MeasurementError: For invalid shots, probabilities or readout error.
    """
    shot_count = _validate_shots(shots)
    if not math.isfinite(readout_error) or not 0.0 <= readout_error <= 0.5:
        raise MeasurementError(
            "readout_error must be a finite number between 0 and 0.5, "
            f"received {readout_error!r}"
        )
    values = np.asarray(probabilities, dtype=np.float64)
    dimension = 1 << num_qubits
    if values.shape != (dimension,):
        raise MeasurementError(
            f"Probability array must have shape ({dimension},), "
            f"received {values.shape}"
        )
    if not np.all(np.isfinite(values)) or np.any(values < 0.0):
        raise MeasurementError(
            "Probabilities must be finite and non-negative"
        )
    total = float(values.sum())
    if not math.isclose(total, 1.0, abs_tol=1e-6, rel_tol=0.0):
        raise MeasurementError(
            f"Probabilities must sum to 1 (sum={total:.12g})"
        )
    generator = rng if rng is not None else np.random.default_rng()
    values = values / total

    indices = generator.choice(dimension, size=shot_count, p=values)
    if readout_error > 0.0:
        indices = _apply_readout_error(
            indices, num_qubits, readout_error, generator
        )
    tally = np.bincount(indices, minlength=dimension)
    return {
        format_basis_state(index, num_qubits): int(count)
        for index, count in enumerate(tally)
        if count > 0
    }


def _empirical_distribution(
    counts: dict[str, int], shots: int
) -> list[tuple[str, float]]:
    entries = [(label, count / shots) for label, count in counts.items()]
    entries.sort(key=lambda item: (-item[1], item[0]))
    return entries


def _most_frequent(counts: dict[str, int]) -> str | None:
    if not counts:
        return None
    return min(counts.items(), key=lambda item: (-item[1], item[0]))[0]


def measure_state(
    state: StateVector,
    shots: int,
    rng: np.random.Generator | None = None,
    readout_error: float = 0.0,
) -> MeasurementResult:
    """Sample a single state vector in the computational basis."""
    shot_count = _validate_shots(shots)
    counts = sample_counts(
        state.probabilities(),
        state.num_qubits,
        shot_count,
        rng=rng,
        readout_error=readout_error,
    )
    return MeasurementResult(
        num_qubits=state.num_qubits,
        shots=shot_count,
        counts=counts,
        probabilities=probability_distribution(
            state.probabilities(), state.num_qubits
        ),
        empirical_probabilities=_empirical_distribution(counts, shot_count),
        most_frequent=_most_frequent(counts),
    )


def simulate_measurement(
    circuit: Circuit,
    shots: int,
    *,
    noise: NoiseModel | None = None,
    rng: np.random.Generator | None = None,
    readout_error: float = 0.0,
) -> MeasurementResult:
    """Execute ``circuit`` and sample ``shots`` measurement outcomes.

    Without state noise the circuit is executed once and all shots are drawn
    from its final distribution.  With a non-zero noise model every shot is a
    fresh quantum trajectory, which is the statistically correct way to
    average stochastic noise over a pure-state simulator.

    The ``probabilities`` field always contains the ideal (noise-free)
    distribution, while ``counts`` reflect both state noise and readout error.

    Raises:
        MeasurementError: If shots/readout error are invalid or a noisy run
            would exceed the sampling budget.
    """
    shot_count = _validate_shots(shots)
    generator = rng if rng is not None else np.random.default_rng()
    if not math.isfinite(readout_error) or not 0.0 <= readout_error <= 0.5:
        raise MeasurementError(
            "readout_error must be a finite number between 0 and 0.5, "
            f"received {readout_error!r}"
        )

    ideal = execute(circuit)
    ideal_probabilities = ideal.final_state.probabilities()
    noisy = noise is not None and noise.probability > 0.0

    if not noisy:
        counts = sample_counts(
            ideal_probabilities,
            circuit.num_qubits,
            shot_count,
            rng=generator,
            readout_error=readout_error,
        )
    else:
        assert noise is not None  # narrowed for type checkers
        work = (
            shot_count
            * max(len(circuit.operations), 1)
            * (1 << circuit.num_qubits)
        )
        if work > MAX_NOISY_SAMPLING_WORK:
            raise MeasurementError(
                "This noisy measurement is too large to sample shot by shot "
                f"(estimated work={work}, limit={MAX_NOISY_SAMPLING_WORK}). "
                "Reduce shots, circuit width or gate count."
            )
        counts = {}
        for _ in range(shot_count):
            trajectory = execute(circuit, noise=noise, rng=generator)
            index = int(
                generator.choice(
                    trajectory.final_state.dimension,
                    p=trajectory.final_state.probabilities(),
                )
            )
            if readout_error > 0.0:
                index = int(
                    _apply_readout_error(
                        np.array([index], dtype=np.int64),
                        circuit.num_qubits,
                        readout_error,
                        generator,
                    )[0]
                )
            label = format_basis_state(index, circuit.num_qubits)
            counts[label] = counts.get(label, 0) + 1

    return MeasurementResult(
        num_qubits=circuit.num_qubits,
        shots=shot_count,
        counts=counts,
        probabilities=probability_distribution(
            ideal_probabilities, circuit.num_qubits
        ),
        empirical_probabilities=_empirical_distribution(counts, shot_count),
        most_frequent=_most_frequent(counts),
    )
