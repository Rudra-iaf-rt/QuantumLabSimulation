"""Tests for the state-vector engine and circuit validation."""

from __future__ import annotations

import numpy as np
import pytest

from simulation.engine import (
    Circuit,
    Operation,
    StateVector,
    execute,
)
from simulation.errors import (
    CircuitValidationError,
    SimulationError,
)


def build_circuit(num_qubits: int, *operations: tuple) -> Circuit:
    """Small helper: ``build_circuit(2, ("H", (0,)), ("CNOT", (0, 1)))``."""
    return Circuit(
        num_qubits,
        tuple(Operation(gate, qubits, *rest) for gate, qubits, *rest in operations),
    )


# ---------------------------------------------------------------------------
# Mandatory behaviour
# ---------------------------------------------------------------------------


def test_initial_state_of_one_qubit_is_zero():
    state = StateVector(1)
    assert np.allclose(state.amplitudes, [1.0, 0.0])
    assert state.probability_of(0) == pytest.approx(1.0)
    assert state.probability_of(1) == pytest.approx(0.0)


def test_empty_circuit_stays_in_zero_state():
    result = execute(build_circuit(1))
    assert result.operations_applied == 0
    assert result.final_state.probability_of(0) == pytest.approx(1.0)


def test_x_gate_maps_zero_to_one():
    result = execute(build_circuit(1, ("X", (0,))))
    assert np.allclose(result.final_state.amplitudes, [0.0, 1.0])


def test_hadamard_gives_equal_probabilities():
    result = execute(build_circuit(1, ("H", (0,))))
    assert np.allclose(result.final_state.probabilities(), [0.5, 0.5])


def test_hadamard_twice_returns_zero_state():
    result = execute(build_circuit(1, ("H", (0,)), ("H", (0,))))
    assert np.allclose(result.final_state.amplitudes, [1.0, 0.0], atol=1e-12)


def test_bell_circuit_produces_maximally_entangled_state():
    result = execute(build_circuit(2, ("H", (0,)), ("CNOT", (0, 1))))
    expected = np.array([1, 0, 0, 1], dtype=np.complex128) / np.sqrt(2.0)
    assert np.allclose(result.final_state.amplitudes, expected, atol=1e-12)
    assert result.final_state.probability_of(0) == pytest.approx(0.5)
    assert result.final_state.probability_of(3) == pytest.approx(0.5)
    assert result.final_state.probability_of(1) == pytest.approx(0.0)
    assert result.final_state.probability_of(2) == pytest.approx(0.0)


# ---------------------------------------------------------------------------
# Basis ordering and multi-qubit gates
# ---------------------------------------------------------------------------


def test_qubit_zero_is_least_significant_bit():
    # X on qubit 1 of a 2-qubit register gives |10>, i.e. index 2.
    result = execute(build_circuit(2, ("X", (1,))))
    assert np.allclose(result.final_state.amplitudes, [0, 0, 1, 0])
    assert result.final_state.probability_of(2) == pytest.approx(1.0)


def test_cnot_flips_target_when_control_is_one():
    # X(0) gives |01>; control 0 is set, so target 1 flips -> |11> (index 3).
    result = execute(build_circuit(2, ("X", (0,)), ("CNOT", (0, 1))))
    assert result.final_state.probability_of(3) == pytest.approx(1.0)


def test_cnot_does_not_flip_when_control_is_zero():
    # X(1) gives |10>; control 0 is clear, so the state is unchanged.
    result = execute(build_circuit(2, ("X", (1,)), ("CNOT", (0, 1))))
    assert result.final_state.probability_of(2) == pytest.approx(1.0)


def test_cnot_with_high_control_and_low_target():
    # X(0) gives |01>: control qubit 1 is clear -> no flip.
    unchanged = execute(build_circuit(2, ("X", (0,)), ("CNOT", (1, 0))))
    assert unchanged.final_state.probability_of(1) == pytest.approx(1.0)
    # X(1) gives |10>: control qubit 1 is set -> target qubit 0 flips -> |11>.
    flipped = execute(build_circuit(2, ("X", (1,)), ("CNOT", (1, 0))))
    assert flipped.final_state.probability_of(3) == pytest.approx(1.0)


def test_cz_applies_minus_phase_only_to_eleven():
    circuit = build_circuit(
        2, ("H", (0,)), ("H", (1,)), ("CZ", (0, 1))
    )
    amplitudes = execute(circuit).final_state.amplitudes
    assert amplitudes[0] == pytest.approx(0.5)
    assert amplitudes[1] == pytest.approx(0.5)
    assert amplitudes[2] == pytest.approx(0.5)
    assert amplitudes[3] == pytest.approx(-0.5)


def test_swap_exchanges_two_qubits():
    result = execute(build_circuit(2, ("X", (0,)), ("SWAP", (0, 1))))
    assert result.final_state.probability_of(2) == pytest.approx(1.0)


def test_rotation_gates_produce_expected_amplitudes():
    result = execute(build_circuit(1, ("RX", (0,), (np.pi,))))
    assert np.allclose(result.final_state.amplitudes, [0.0, -1.0j], atol=1e-12)

    result = execute(build_circuit(1, ("RY", (0,), (np.pi,))))
    assert np.allclose(result.final_state.amplitudes, [0.0, 1.0], atol=1e-12)


def test_state_stays_normalised_after_many_gates():
    operations = tuple(("H", (q,)) for q in range(5))
    operations += tuple(("CNOT", (q, q + 1)) for q in range(4))
    operations += (("RZ", (2,), (0.7,)), ("T", (3,)))
    result = execute(build_circuit(5, *operations))
    assert result.final_state.norm == pytest.approx(1.0, abs=1e-12)
    assert result.final_state.probabilities().sum() == pytest.approx(
        1.0, abs=1e-12
    )


# ---------------------------------------------------------------------------
# Stepping and intermediate states
# ---------------------------------------------------------------------------


def test_execute_limit_returns_prefix_state():
    circuit = build_circuit(2, ("H", (0,)), ("CNOT", (0, 1)))
    result = execute(circuit, limit=1)
    assert result.operations_applied == 1
    assert np.allclose(
        result.final_state.amplitudes, [np.sqrt(0.5), np.sqrt(0.5), 0, 0]
    )


def test_capture_intermediate_returns_one_snapshot_per_gate():
    circuit = build_circuit(2, ("H", (0,)), ("CNOT", (0, 1)), ("Z", (1,)))
    result = execute(circuit, capture_intermediate=True)
    assert [snapshot.step for snapshot in result.snapshots] == [0, 1, 2]
    assert [snapshot.operation.gate for snapshot in result.snapshots] == [
        "H",
        "CNOT",
        "Z",
    ]
    assert result.snapshots[0].state.probability_of(0) == pytest.approx(0.5)
    assert result.snapshots[-1].state.probability_of(3) == pytest.approx(0.5)


def test_intermediate_capture_budget_is_enforced():
    circuit = build_circuit(12, *[("H", (0,)) for _ in range(20)])
    with pytest.raises(CircuitValidationError, match="above the limit"):
        execute(circuit, capture_intermediate=True)


def test_execute_limit_out_of_range_is_rejected():
    with pytest.raises(CircuitValidationError, match="limit must be between"):
        execute(build_circuit(1), limit=1)


# ---------------------------------------------------------------------------
# Validation and defensive behaviour
# ---------------------------------------------------------------------------


def test_circuit_rejects_unknown_gate():
    with pytest.raises(
        CircuitValidationError, match=r"Invalid operation at index 1"
    ):
        build_circuit(1, ("H", (0,)), ("FOO", (0,)))


def test_circuit_rejects_out_of_range_qubit():
    with pytest.raises(CircuitValidationError, match="out of range"):
        build_circuit(1, ("X", (1,)))


def test_circuit_rejects_duplicate_control_and_target():
    with pytest.raises(
        CircuitValidationError, match="distinct control and target"
    ):
        build_circuit(2, ("CNOT", (1, 1)))


def test_circuit_rejects_too_many_qubits():
    with pytest.raises(CircuitValidationError, match="between 1 and"):
        Circuit(13)


def test_circuit_rejects_zero_qubits():
    with pytest.raises(CircuitValidationError, match="between 1 and"):
        Circuit(0)


def test_circuit_rejects_too_many_operations():
    with pytest.raises(CircuitValidationError, match="at most"):
        Circuit(1, tuple(Operation("X", (0,)) for _ in range(501)))


def test_state_vector_rejects_unnormalised_amplitudes():
    with pytest.raises(SimulationError, match="normalised"):
        StateVector(1, [1.0, 1.0])


def test_state_vector_rejects_wrong_length():
    with pytest.raises(SimulationError, match="must have shape"):
        StateVector(2, [1.0, 0.0])


def test_apply_matrix_rejects_non_unitary_operator():
    state = StateVector(1)
    with pytest.raises(SimulationError, match="non-unitary"):
        state.apply_matrix(np.array([[1.0, 0.0], [0.0, 2.0]]), (0,))


def test_apply_matrix_rejects_non_integer_qubit_index():
    state = StateVector(2)
    with pytest.raises(SimulationError, match="must be integers"):
        state.apply_matrix(np.eye(2, dtype=np.complex128), (0.5,))  # type: ignore[arg-type]


def test_probability_of_rejects_out_of_range_index():
    with pytest.raises(SimulationError, match="out of range"):
        StateVector(1).probability_of(2)


def test_qubit_probability_requires_binary_value():
    with pytest.raises(SimulationError, match="must be 0 or 1"):
        StateVector(1).qubit_probability(0, 2)
