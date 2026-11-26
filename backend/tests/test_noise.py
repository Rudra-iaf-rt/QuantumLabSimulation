"""Tests for the stochastic noise channels."""

from __future__ import annotations

import numpy as np
import pytest

from simulation.engine import Circuit, Operation, execute
from simulation.errors import SimulationError
from simulation.noise import NoiseModel


def test_noise_model_rejects_probability_outside_unit_interval():
    with pytest.raises(SimulationError, match="between 0 and 1"):
        NoiseModel(probability=1.5)


def test_noise_model_rejects_unknown_kind():
    with pytest.raises(SimulationError, match="Unsupported noise model"):
        NoiseModel(kind="gremlins")  # type: ignore[arg-type]


def test_noise_model_rejects_unknown_target_selection():
    with pytest.raises(SimulationError, match="apply_to"):
        NoiseModel(apply_to="three_qubit")  # type: ignore[arg-type]


def test_zero_probability_noise_is_a_no_op():
    circuit = Circuit(1, (Operation("X", (0,)),))
    clean = execute(circuit)
    noisy = execute(
        circuit,
        noise=NoiseModel(probability=0.0),
        rng=np.random.default_rng(0),
    )
    assert np.allclose(clean.final_state.amplitudes, noisy.final_state.amplitudes)
    assert noisy.noise_applied is False


def test_bit_flip_with_probability_one_flips_the_qubit():
    circuit = Circuit(1, (Operation("I", (0,)),))
    result = execute(
        circuit,
        noise=NoiseModel(kind="bit_flip", probability=1.0),
        rng=np.random.default_rng(0),
    )
    assert result.final_state.probability_of(1) == pytest.approx(1.0)
    assert result.noise_applied is True


def test_phase_flip_leaves_zero_state_unchanged():
    circuit = Circuit(1, (Operation("I", (0,)),))
    result = execute(
        circuit,
        noise=NoiseModel(kind="phase_flip", probability=1.0),
        rng=np.random.default_rng(0),
    )
    assert result.final_state.probability_of(0) == pytest.approx(1.0)


def test_amplitude_damping_fully_damps_the_excited_state():
    circuit = Circuit(1, (Operation("X", (0,)),))
    result = execute(
        circuit,
        noise=NoiseModel(kind="amplitude_damping", probability=1.0),
        rng=np.random.default_rng(0),
    )
    assert result.final_state.probability_of(0) == pytest.approx(1.0)


def test_apply_to_single_qubit_skips_two_qubit_gates():
    # X(0) -> |01>; noise flips qubit 0 back to 0; CNOT(0,1) does nothing.
    circuit = Circuit(
        2, (Operation("X", (0,)), Operation("CNOT", (0, 1)))
    )
    result = execute(
        circuit,
        noise=NoiseModel(
            kind="bit_flip", probability=1.0, apply_to="single_qubit"
        ),
        rng=np.random.default_rng(0),
    )
    assert result.final_state.probability_of(0) == pytest.approx(1.0)


def test_two_qubit_noise_hits_both_qubits():
    # |00> -> CNOT -> |00>; bit flips on both qubits -> |11> (index 3).
    circuit = Circuit(2, (Operation("CNOT", (0, 1)),))
    result = execute(
        circuit,
        noise=NoiseModel(
            kind="bit_flip", probability=1.0, apply_to="two_qubit"
        ),
        rng=np.random.default_rng(0),
    )
    assert result.final_state.probability_of(3) == pytest.approx(1.0)


def test_depolarizing_noise_preserves_state_norm():
    circuit = Circuit(1, (Operation("H", (0,)),))
    result = execute(
        circuit,
        noise=NoiseModel(kind="depolarizing", probability=1.0),
        rng=np.random.default_rng(2),
    )
    assert result.final_state.norm == pytest.approx(1.0, abs=1e-12)
    # H|0> is |+>; X/Y leave it unchanged and Z maps it to |->, so either way
    # the marginal probability of measuring 0 stays 0.5.
    assert result.final_state.probability_of(0) == pytest.approx(0.5)
