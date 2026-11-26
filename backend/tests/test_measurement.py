"""Tests for computational-basis measurement, sampling and readout error."""

from __future__ import annotations

import numpy as np
import pytest

from simulation.engine import Circuit, Operation, StateVector
from simulation.errors import MeasurementError
from simulation.measurement import (
    format_basis_state,
    measure_state,
    probability_distribution,
    sample_counts,
    simulate_measurement,
)
from simulation.noise import NoiseModel


def bell_circuit() -> Circuit:
    return Circuit(
        2,
        (Operation("H", (0,)), Operation("CNOT", (0, 1))),
    )


def test_format_basis_state_is_most_significant_qubit_first():
    assert format_basis_state(0, 2) == "00"
    assert format_basis_state(1, 2) == "01"
    assert format_basis_state(2, 2) == "10"
    assert format_basis_state(3, 2) == "11"
    assert format_basis_state(0, 3) == "000"


def test_format_basis_state_rejects_out_of_range_index():
    with pytest.raises(MeasurementError, match="out of range"):
        format_basis_state(4, 2)


def test_deterministic_zero_state_always_measures_zero():
    result = simulate_measurement(
        Circuit(1), shots=100, rng=np.random.default_rng(1)
    )
    assert result.counts == {"0": 100}
    assert result.most_frequent == "0"


def test_bell_measurement_only_produces_00_and_11():
    result = simulate_measurement(
        bell_circuit(), shots=4000, rng=np.random.default_rng(42)
    )
    assert set(result.counts) == {"00", "11"}
    assert sum(result.counts.values()) == 4000
    # Standard deviation for 4000 fair shots is ~32; 400 is >12 sigma.
    assert abs(result.counts["00"] - result.counts["11"]) < 400


def test_ideal_probabilities_are_reported_for_bell_state():
    result = simulate_measurement(
        bell_circuit(), shots=10, rng=np.random.default_rng(0)
    )
    assert dict(result.probabilities) == pytest.approx(
        {"00": 0.5, "11": 0.5}
    )
    assert result.empirical_probabilities[0][0] in {"00", "11"}


def test_measurement_is_reproducible_with_a_seed():
    first = simulate_measurement(
        bell_circuit(), shots=500, rng=np.random.default_rng(7)
    )
    second = simulate_measurement(
        bell_circuit(), shots=500, rng=np.random.default_rng(7)
    )
    assert first.counts == second.counts


@pytest.mark.parametrize("shots", [0, -1, 100_001])
def test_invalid_shot_counts_are_rejected(shots):
    with pytest.raises(MeasurementError, match="between 1"):
        simulate_measurement(Circuit(1), shots=shots)


def test_sample_counts_rejects_unnormalised_distribution():
    with pytest.raises(MeasurementError, match="sum to 1"):
        sample_counts([0.5, 0.2], 1, 10, np.random.default_rng(0))


def test_sample_counts_rejects_negative_probabilities():
    with pytest.raises(MeasurementError, match="non-negative"):
        sample_counts([1.2, -0.2], 1, 10, np.random.default_rng(0))


def test_probability_distribution_is_sorted_and_filtered():
    entries = probability_distribution([0.0, 0.25, 0.75, 0.0], 2)
    assert entries == [("10", 0.75), ("01", 0.25)]


def test_readout_error_randomises_outcomes():
    result = measure_state(
        StateVector(1),
        shots=2000,
        rng=np.random.default_rng(11),
        readout_error=0.5,
    )
    assert set(result.counts) == {"0", "1"}
    assert 800 < result.counts["0"] < 1200


def test_invalid_readout_error_is_rejected():
    with pytest.raises(MeasurementError, match="readout_error"):
        measure_state(StateVector(1), shots=10, readout_error=0.75)


def test_noisy_measurement_uses_one_trajectory_per_shot():
    noise = NoiseModel(kind="bit_flip", probability=1.0)
    circuit = Circuit(1, (Operation("I", (0,)),))
    result = simulate_measurement(
        circuit, shots=20, noise=noise, rng=np.random.default_rng(5)
    )
    assert result.counts == {"1": 20}
    # The ideal distribution is still reported without noise.
    assert dict(result.probabilities) == pytest.approx({"0": 1.0})


def test_noisy_measurement_rejects_oversized_runs():
    circuit = Circuit(12, tuple(Operation("X", (q,)) for q in range(12)))
    with pytest.raises(MeasurementError, match="too large"):
        simulate_measurement(
            circuit,
            shots=1000,
            noise=NoiseModel(probability=0.1),
            rng=np.random.default_rng(0),
        )
